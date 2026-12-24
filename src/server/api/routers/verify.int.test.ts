import { TRPCError } from "@trpc/server";
import { describe, expect, it } from "vitest";
import { generateVoteHash } from "@/lib/voting/hash";
import { db } from "@/server/db";
import { anonymous, signedInAs } from "@/test/integration/caller";
import {
	createBallot,
	createElection,
	enrollVoter,
} from "@/test/integration/fixtures";

/**
 * An open election with a referendum and a ranked ballot, and two students on
 * the roll. Alice has voted on both ballots; Bob hasn't voted yet.
 */
async function setup() {
	const election = await createElection();
	const referendum = await createBallot(election.id, { type: "REFERENDUM" });
	const president = await createBallot(election.id, {
		title: "President",
		candidates: ["Ada", "Bob"],
	});

	await enrollVoter(election.id, {
		email: "alice@uoguelph.ca",
		studentId: "1111111",
	});
	await enrollVoter(election.id, {
		email: "bob@uoguelph.ca",
		studentId: "2222222",
	});
	const alice = (await signedInAs("STUDENT", "alice@uoguelph.ca")).caller;
	const bob = (await signedInAs("STUDENT", "bob@uoguelph.ca")).caller;

	const cast = await alice.vote.castVotes({
		electionId: election.id,
		votes: [
			{ ballotId: referendum.id, voteData: { type: "YES" } },
			{
				ballotId: president.id,
				voteData: {
					type: "RANKED",
					rankings: president.candidates.map((c) => c.id),
				},
			},
		],
	});
	const hashOf = (ballotId: string) =>
		cast.votes.find((v) => v.ballotId === ballotId)?.voteHash ?? "";

	return {
		election,
		referendum,
		president,
		alice,
		bob,
		referendumHash: hashOf(referendum.id),
		presidentHash: hashOf(president.id),
	};
}

describe("verify.verifyVoteIntegrity", () => {
	it("confirms each of the voter's own votes", async () => {
		const ctx = await setup();
		for (const voteHash of [ctx.referendumHash, ctx.presidentHash]) {
			const result = await ctx.alice.verify.verifyVoteIntegrity({ voteHash });
			expect(result).toMatchObject({
				exists: true,
				status: "VERIFIED",
				isValid: true,
				election: ctx.election.name,
			});
		}
	});

	// #157: checking an untampered vote as someone else used to report
	// "TAMPERING DETECTED"
	describe("never reports tampering for an untampered vote", () => {
		it("checked by another voter on the roll who hasn't voted", async () => {
			const ctx = await setup();
			const result = await ctx.bob.verify.verifyVoteIntegrity({
				voteHash: ctx.referendumHash,
			});
			expect(result).toMatchObject({
				exists: true,
				status: "NOT_YOUR_VOTE",
				isValid: false,
			});
			expect(result.message).not.toMatch(/tamper/i);
			expect(result.message).toMatch(/doesn't match a vote you cast/);
		});

		it("checked by another voter who has also voted", async () => {
			const ctx = await setup();
			await ctx.bob.vote.castVotes({
				electionId: ctx.election.id,
				votes: [{ ballotId: ctx.referendum.id, voteData: { type: "NO" } }],
			});
			const result = await ctx.bob.verify.verifyVoteIntegrity({
				voteHash: ctx.referendumHash,
			});
			expect(result).toMatchObject({ status: "NOT_YOUR_VOTE" });
		});

		it("checked by another voter who voted in the same millisecond", async () => {
			// Votes are told apart by voter and timestamp; a shared timestamp
			// must not make someone else's vote look like a tampered one of yours
			const ctx = await setup();
			await ctx.bob.vote.castVotes({
				electionId: ctx.election.id,
				votes: [{ ballotId: ctx.referendum.id, voteData: { type: "NO" } }],
			});
			const alicesVote = await db.vote.findUniqueOrThrow({
				where: { voteHash: ctx.referendumHash },
			});
			const bobsVote = await db.vote.findFirstOrThrow({
				where: {
					ballotId: ctx.referendum.id,
					voteHash: { not: ctx.referendumHash },
				},
			});
			// Re-stamp Bob's submission (vote, voter and its hash) to Alice's moment
			await db.vote.update({
				where: { id: bobsVote.id },
				data: {
					timestamp: alicesVote.timestamp,
					voteHash: generateVoteHash({
						electionId: ctx.election.id,
						ballotId: ctx.referendum.id,
						voteData: bobsVote.voteData,
						voterId: "2222222",
						timestamp: alicesVote.timestamp,
					}),
				},
			});
			await db.eligibleVoter.updateMany({
				where: { email: "bob@uoguelph.ca" },
				data: { votedAt: alicesVote.timestamp },
			});

			const result = await ctx.bob.verify.verifyVoteIntegrity({
				voteHash: ctx.referendumHash,
			});
			expect(result).toMatchObject({ status: "NOT_YOUR_VOTE" });
		});

		it("checked by a student who isn't on this election's roll", async () => {
			const ctx = await setup();
			const { caller } = await signedInAs("STUDENT", "carol@uoguelph.ca");
			const result = await caller.verify.verifyVoteIntegrity({
				voteHash: ctx.presidentHash,
			});
			expect(result).toMatchObject({ status: "NOT_YOUR_VOTE" });
		});
	});

	it("reports possible tampering when the voter's own vote was changed", async () => {
		const ctx = await setup();
		await db.vote.update({
			where: { voteHash: ctx.referendumHash },
			data: { voteData: { type: "NO" } },
		});
		const result = await ctx.alice.verify.verifyVoteIntegrity({
			voteHash: ctx.referendumHash,
		});
		expect(result).toMatchObject({
			exists: true,
			status: "MISMATCH",
			isValid: false,
		});
		expect(result.message).toMatch(/Possible tampering/);

		// The voter's other vote is still intact
		const other = await ctx.alice.verify.verifyVoteIntegrity({
			voteHash: ctx.presidentHash,
		});
		expect(other).toMatchObject({ status: "VERIFIED" });
	});

	it("reports a hash that isn't recorded as not found", async () => {
		const ctx = await setup();
		const result = await ctx.alice.verify.verifyVoteIntegrity({
			voteHash: "0".repeat(64),
		});
		expect(result).toMatchObject({ exists: false, status: "NOT_FOUND" });
	});

	it("requires signing in, and takes no student ID from the caller", async () => {
		const ctx = await setup();
		const error = await anonymous()
			.verify.verifyVoteIntegrity({ voteHash: ctx.referendumHash })
			.catch((e: unknown) => e);
		expect(error).toBeInstanceOf(TRPCError);
		expect((error as TRPCError).code).toBe("UNAUTHORIZED");

		// A student ID in the input is ignored: Bob can't check as Alice
		const result = await ctx.bob.verify.verifyVoteIntegrity({
			voteHash: ctx.referendumHash,
			voterId: "1111111",
		} as { voteHash: string });
		expect(result).toMatchObject({ status: "NOT_YOUR_VOTE" });
	});
});

describe("verify.verifyHash", () => {
	it("stays public", async () => {
		const ctx = await setup();
		const result = await anonymous().verify.verifyHash({
			voteHash: ctx.referendumHash,
		});
		expect(result).toMatchObject({ exists: true });
	});
});
