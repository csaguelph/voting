import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";
import { invalidateElectionResults } from "@/lib/results/results-cache";
import { db } from "@/server/db";
import { anonymous, signedInAs } from "@/test/integration/caller";
import {
	createBallot,
	createElection,
	enrollVoter,
} from "@/test/integration/fixtures";

const HOUR = 60 * 60 * 1000;

/**
 * An election with a full history: created and set up by an admin, a student
 * voted and filed a report, voting ended, results were published and the
 * Merkle tree generated. Then an admin deletes it.
 */
async function deletedElection() {
	const { caller: admin, user: adminUser } = await signedInAs("ADMIN");
	const election = await admin.admin.createElection({
		name: "Spring",
		startTime: new Date(Date.now() - HOUR),
		endTime: new Date(Date.now() + HOUR),
	});
	const ballot = await createBallot(election.id, {
		title: "President",
		candidates: ["Ada", "Bob"],
	});
	const voter = await enrollVoter(election.id, {
		email: "student@uoguelph.ca",
		studentId: "1234567",
	});
	const { caller: student } = await signedInAs(
		"STUDENT",
		"student@uoguelph.ca",
	);
	const cast = await student.vote.castVotes({
		electionId: election.id,
		votes: [
			{
				ballotId: ballot.id,
				voteData: {
					type: "RANKED",
					rankings: [ballot.candidates[0]?.id ?? ""],
				},
			},
		],
		report: { reason: "PRESSURED", details: "" },
	});
	const voteHash = cast.votes[0]?.voteHash ?? "";

	await db.election.update({
		where: { id: election.id },
		data: { endTime: new Date(Date.now() - 1000) },
	});
	await admin.results.finalizeResults({ electionId: election.id });
	await admin.results.publishResults({ electionId: election.id });
	await admin.proof.generateMerkleTree({ electionId: election.id });

	const before = await counts(election.id);
	await admin.admin.deleteElection({ id: election.id });

	return {
		admin,
		adminUser,
		student,
		election,
		ballot,
		voter,
		voteHash,
		before,
	};
}

async function counts(electionId: string) {
	const where = { electionId };
	return {
		ballots: await db.ballot.count({ where }),
		candidates: await db.candidate.count({ where: { ballot: where } }),
		votes: await db.vote.count({ where }),
		voters: await db.eligibleVoter.count({ where }),
		auditLogs: await db.auditLog.count({ where }),
		reports: await db.voterReport.count({ where }),
	};
}

async function expectCode(promise: Promise<unknown>, code: TRPCError["code"]) {
	const error = await promise.then(
		() => null,
		(e: unknown) => e,
	);
	expect(error, `expected ${code}`).toBeInstanceOf(TRPCError);
	expect((error as TRPCError).code).toBe(code);
}

describe("admin.deleteElection", () => {
	it("marks the election deleted, keeping every row that belongs to it", async () => {
		const ctx = await deletedElection();

		const row = await db.election.findUniqueOrThrow({
			where: { id: ctx.election.id },
		});
		expect(row.deletedAt).not.toBeNull();
		expect(row.deletedById).toBe(ctx.adminUser.id);
		expect(row.deletedByEmail).toBe(ctx.adminUser.email);
		// Voting stops, in case it was still open
		expect(row.isActive).toBe(false);
		// Published results and the Merkle root are untouched
		expect(row).toMatchObject({ isFinalized: true, isPublished: true });
		expect(row.merkleRoot).not.toBeNull();

		const after = await counts(ctx.election.id);
		expect(ctx.before).toMatchObject({ votes: 1, voters: 1, reports: 1 });
		// Everything kept, plus the deletion's own audit entry
		expect(after).toEqual({
			...ctx.before,
			auditLogs: ctx.before.auditLogs + 1,
		});
	});

	it("audit-logs who deleted it and what it held", async () => {
		const ctx = await deletedElection();
		const entry = await db.auditLog.findFirstOrThrow({
			where: { electionId: ctx.election.id, action: "ELECTION_DELETE" },
		});
		expect(entry.details).toMatchObject({
			performedBy: ctx.adminUser.id,
			performedByEmail: ctx.adminUser.email,
			electionName: "Spring",
			ballotCount: 1,
			voteCount: 1,
			voterCount: 1,
		});
	});

	it("can't delete the same election twice", async () => {
		const ctx = await deletedElection();
		await expectCode(
			ctx.admin.admin.deleteElection({ id: ctx.election.id }),
			"NOT_FOUND",
		);
		expect(
			await db.auditLog.count({
				where: { electionId: ctx.election.id, action: "ELECTION_DELETE" },
			}),
		).toBe(1);
	});

	it("leaves other elections alone", async () => {
		const ctx = await deletedElection();
		const other = await createElection({ name: "Other" });
		const listed = await ctx.admin.admin.getAllElections();
		expect(listed.map((e) => e.id)).toEqual([other.id]);
	});

	it("can't be undone by a hard delete wiping the history", async () => {
		// The foreign keys restrict, so the database refuses outright
		const ctx = await deletedElection();
		await expect(
			db.election.delete({ where: { id: ctx.election.id } }),
		).rejects.toThrow();
		expect(await counts(ctx.election.id)).toEqual({
			...ctx.before,
			auditLogs: ctx.before.auditLogs + 1,
		});
	});
});

describe("a deleted election", () => {
	it("is left out of every listing", async () => {
		const ctx = await deletedElection();
		const visible = await createElection({ name: "Visible" });
		await enrollVoter(visible.id, { email: "student@uoguelph.ca" });

		const ids = (elections: { id: string }[]) => elections.map((e) => e.id);
		expect(ids(await anonymous().election.getAll())).toEqual([visible.id]);
		expect(ids(await anonymous().election.getActive())).toEqual([visible.id]);
		expect(ids(await ctx.admin.admin.getAllElections())).toEqual([visible.id]);
		expect(ids(await ctx.student.election.getMyElections())).toEqual([
			visible.id,
		]);
		expect(
			(await ctx.student.vote.getVotingStatus()).map((s) => s.election.id),
		).toEqual([visible.id]);
		expect(ids(await anonymous().proof.getRecentElections())).toEqual([]);
	});

	it("can't be looked up by id on normal pages", async () => {
		const ctx = await deletedElection();
		expect(
			await anonymous().election.getById({ id: ctx.election.id }),
		).toBeNull();
		expect(
			await ctx.admin.ballot.getByElection({ electionId: ctx.election.id }),
		).toEqual([]);
		await expectCode(
			ctx.admin.ballot.getById({ id: ctx.ballot.id }),
			"NOT_FOUND",
		);
		await expectCode(
			anonymous().results.getResultsStatus({ electionId: ctx.election.id }),
			"NOT_FOUND",
		);
	});

	it("can't be voted in or reported on", async () => {
		const ctx = await deletedElection();
		// Reopen the window and voting, and add a voter who hasn't voted yet
		await db.election.update({
			where: { id: ctx.election.id },
			data: {
				endTime: new Date(Date.now() + HOUR),
				isActive: true,
				merkleRoot: null,
			},
		});
		await enrollVoter(ctx.election.id, { email: "late@uoguelph.ca" });
		const { caller: late } = await signedInAs("STUDENT", "late@uoguelph.ca");

		const eligibility = await late.vote.checkEligibility({
			electionId: ctx.election.id,
		});
		expect(eligibility.eligible).toBe(false);
		await expectCode(
			late.vote.castVotes({
				electionId: ctx.election.id,
				votes: [{ ballotId: ctx.ballot.id, voteData: { type: "ABSTAIN" } }],
			}),
			"FORBIDDEN",
		);
		await expectCode(
			late.vote.getBallots({ electionId: ctx.election.id }),
			"FORBIDDEN",
		);
		await expectCode(
			ctx.student.vote.getReceipt({ electionId: ctx.election.id }),
			"NOT_FOUND",
		);
		await expectCode(
			ctx.student.report.file({
				electionId: ctx.election.id,
				source: "DASHBOARD",
				report: { reason: "PRESSURED", details: "" },
			}),
			"FORBIDDEN",
		);
		expect(
			await db.vote.count({ where: { electionId: ctx.election.id } }),
		).toBe(1);
	});

	it("can't be changed", async () => {
		const ctx = await deletedElection();
		const id = ctx.election.id;
		const candidateId = ctx.ballot.candidates[0]?.id ?? "";
		const attempts: Array<[string, () => Promise<unknown>]> = [
			[
				"admin.updateElection",
				() => ctx.admin.admin.updateElection({ id, name: "X" }),
			],
			[
				"admin.importVoters",
				() =>
					ctx.admin.admin.importVoters({
						electionId: id,
						voters: [
							{
								studentId: "7777777",
								firstName: "New",
								lastName: "Voter",
								email: "new@uoguelph.ca",
								college: "COE",
							},
						],
					}),
			],
			[
				"admin.deleteAllVoters",
				() => ctx.admin.admin.deleteAllVoters({ electionId: id }),
			],
			[
				"admin.updateElectionEndTime",
				() =>
					ctx.admin.admin.updateElectionEndTime({
						electionId: id,
						endTime: new Date(Date.now() + 10 * HOUR),
					}),
			],
			[
				"ballot.create",
				() =>
					ctx.admin.ballot.create({
						electionId: id,
						title: "New",
						type: "EXECUTIVE",
					}),
			],
			[
				"ballot.update",
				() => ctx.admin.ballot.update({ id: ctx.ballot.id, title: "X" }),
			],
			["ballot.delete", () => ctx.admin.ballot.delete({ id: ctx.ballot.id })],
			[
				"ballot.addCandidate",
				() =>
					ctx.admin.ballot.addCandidate({
						ballotId: ctx.ballot.id,
						name: "Cy",
					}),
			],
			[
				"ballot.updateCandidate",
				() => ctx.admin.ballot.updateCandidate({ id: candidateId, name: "X" }),
			],
			[
				"ballot.setCandidateStatus",
				() =>
					ctx.admin.ballot.setCandidateStatus({
						id: candidateId,
						status: "WITHDRAWN",
					}),
			],
			[
				"ballot.deleteCandidate",
				() => ctx.admin.ballot.deleteCandidate({ id: candidateId }),
			],
			[
				"ballot.reorder",
				() =>
					ctx.admin.ballot.reorder({
						electionId: id,
						ballotOrders: [{ id: ctx.ballot.id, order: 5 }],
					}),
			],
			[
				"results.unpublishResults",
				() => ctx.admin.results.unpublishResults({ electionId: id }),
			],
			[
				"results.finalizeResults",
				() => ctx.admin.results.finalizeResults({ electionId: id }),
			],
			[
				"results.publishResults",
				() => ctx.admin.results.publishResults({ electionId: id }),
			],
			[
				"proof.generateMerkleTree",
				() => ctx.admin.proof.generateMerkleTree({ electionId: id }),
			],
		];

		const before = await db.auditLog.count({ where: { electionId: id } });
		for (const [path, attempt] of attempts) {
			const error = await attempt().then(
				() => null,
				(e: unknown) => e,
			);
			expect((error as TRPCError | null)?.code, path).toBe("NOT_FOUND");
		}
		expect(await db.auditLog.count({ where: { electionId: id } })).toBe(before);
		expect(await counts(id)).toEqual({ ...ctx.before, auditLogs: before });
		const row = await db.election.findUniqueOrThrow({ where: { id } });
		expect(row).toMatchObject({ name: "Spring", isPublished: true });
	});

	it("keeps its audit log readable, including the deletion", async () => {
		const ctx = await deletedElection();
		const { logs } = await ctx.admin.audit.getAuditLogs({
			electionId: ctx.election.id,
		});
		expect(logs.map((l) => l.action)).toEqual(
			expect.arrayContaining([
				"ELECTION_CREATE",
				"votes.cast",
				"merkle_tree.generated",
				"ELECTION_DELETE",
			]),
		);
		expect(logs[0]?.election?.deletedAt).not.toBeNull();

		// The audit page can still filter by it
		const options = await ctx.admin.audit.getElections();
		expect(options).toEqual([
			expect.objectContaining({ id: ctx.election.id, name: "Spring" }),
		]);
		expect(options[0]?.deletedAt).not.toBeNull();

		const csv = await ctx.admin.audit.exportAuditLogs({
			electionId: ctx.election.id,
		});
		expect(JSON.stringify(csv)).toContain("Spring (deleted)");
	});

	it("keeps its results readable by admins, but not the public", async () => {
		const ctx = await deletedElection();
		const results = await ctx.admin.results.getElectionResults({
			electionId: ctx.election.id,
		});
		expect(results.isDeleted).toBe(true);
		expect(results.ballots).toHaveLength(1);

		// Even though they were published before it was deleted
		await expectCode(
			anonymous().results.getElectionResults({ electionId: ctx.election.id }),
			"NOT_FOUND",
		);
		await expectCode(
			ctx.student.results.getElectionResults({ electionId: ctx.election.id }),
			"NOT_FOUND",
		);
	});

	it("keeps its results private even if the results cache wasn't cleared", async () => {
		// Results published and cached before the deletion, and Redis fails
		// to drop them when the election is deleted
		const ctx = await deletedElection();
		await db.election.update({
			where: { id: ctx.election.id },
			data: { deletedAt: null, deletedById: null, deletedByEmail: null },
		});
		const published = await anonymous().results.getElectionResults({
			electionId: ctx.election.id,
		});
		expect(published.isDeleted).toBe(false);

		vi.mocked(invalidateElectionResults).mockRejectedValueOnce(
			new Error("Redis unavailable"),
		);
		vi.spyOn(console, "error").mockImplementation(() => {});
		await ctx.admin.admin.deleteElection({ id: ctx.election.id });

		await expectCode(
			anonymous().results.getElectionResults({ electionId: ctx.election.id }),
			"NOT_FOUND",
		);
	});

	it("can't have its ballots reordered through another election", async () => {
		const ctx = await deletedElection();
		const live = await createElection({ name: "Live" });
		await expectCode(
			ctx.admin.ballot.reorder({
				electionId: live.id,
				ballotOrders: [{ id: ctx.ballot.id, order: 9 }],
			}),
			"BAD_REQUEST",
		);
		const ballot = await db.ballot.findUniqueOrThrow({
			where: { id: ctx.ballot.id },
		});
		expect(ballot.order).toBe(ctx.ballot.order);
		expect(await db.auditLog.count({ where: { electionId: live.id } })).toBe(0);
	});

	it("keeps vote receipts and Merkle proofs checkable", async () => {
		// A deleted election mustn't make a voter's receipt look forged
		const ctx = await deletedElection();
		expect(
			await anonymous().verify.verifyHash({ voteHash: ctx.voteHash }),
		).toMatchObject({ exists: true });
		const proof = await anonymous().proof.generateProof({
			electionId: ctx.election.id,
			voteHash: ctx.voteHash,
		});
		expect(proof).toBeTruthy();
		expect(
			await anonymous().proof.getMerkleTreeInfo({
				electionId: ctx.election.id,
			}),
		).toMatchObject({ hasMerkleTree: true });
	});
});
