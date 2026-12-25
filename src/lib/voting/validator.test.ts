import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { checkVoterEligibility, VoteErrorCode } from "./validator";

function makeElection(overrides: Record<string, unknown> = {}) {
	const now = Date.now();
	return {
		id: "election-1",
		name: "Spring Election",
		isActive: true,
		startTime: new Date(now - 60_000),
		endTime: new Date(now + 60_000),
		deletedAt: null,
		...overrides,
	};
}

function makeMockDb(voter: Record<string, unknown> | null) {
	const findUnique = vi.fn().mockResolvedValue(voter);
	return {
		db: { eligibleVoter: { findUnique } } as unknown as PrismaClient,
		findUnique,
	};
}

describe("checkVoterEligibility", () => {
	it("omits studentId and studentIdHash by default to avoid decryption", async () => {
		const voter = {
			id: "voter-1",
			electionId: "election-1",
			email: "ada@uoguelph.ca",
			hasVoted: false,
			election: makeElection(),
		};
		const { db, findUnique } = makeMockDb(voter);

		const result = await checkVoterEligibility(
			db,
			"election-1",
			"ada@uoguelph.ca",
		);

		expect(result.eligible).toBe(true);
		expect(result.voter).toBe(voter);
		expect(findUnique).toHaveBeenCalledWith({
			where: {
				electionId_email: {
					electionId: "election-1",
					email: "ada@uoguelph.ca",
				},
			},
			omit: {
				studentId: true,
				studentIdHash: true,
			},
			include: {
				election: true,
			},
		});
	});

	it("includes studentId when includeStudentId is true", async () => {
		const voter = {
			id: "voter-1",
			electionId: "election-1",
			email: "ada@uoguelph.ca",
			studentId: "1234567",
			hasVoted: false,
			election: makeElection(),
		};
		const { db, findUnique } = makeMockDb(voter);

		const result = await checkVoterEligibility(
			db,
			"election-1",
			"ada@uoguelph.ca",
			{ includeStudentId: true },
		);

		expect(result.eligible).toBe(true);
		expect(result.voter?.studentId).toBe("1234567");
		expect(findUnique).toHaveBeenCalledWith({
			where: {
				electionId_email: {
					electionId: "election-1",
					email: "ada@uoguelph.ca",
				},
			},
			include: {
				election: true,
			},
		});
	});

	it("rejects missing voters and deleted elections", async () => {
		const missing = makeMockDb(null);
		const missingResult = await checkVoterEligibility(
			missing.db,
			"election-1",
			"missing@uoguelph.ca",
		);
		expect(missingResult.eligible).toBe(false);
		expect(missingResult.error?.code).toBe(VoteErrorCode.NOT_ELIGIBLE);

		const deleted = makeMockDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ deletedAt: new Date() }),
		});
		const deletedResult = await checkVoterEligibility(
			deleted.db,
			"election-1",
			"ada@uoguelph.ca",
		);
		expect(deletedResult.eligible).toBe(false);
		expect(deletedResult.error?.code).toBe(VoteErrorCode.NOT_ELIGIBLE);
	});

	it("rejects voters who have already voted or outside active window", async () => {
		const voted = makeMockDb({
			id: "voter-1",
			hasVoted: true,
			election: makeElection(),
		});
		expect(
			(await checkVoterEligibility(voted.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ALREADY_VOTED);

		const paused = makeMockDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ isActive: false }),
		});
		expect(
			(await checkVoterEligibility(paused.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ELECTION_NOT_ACTIVE);

		const future = makeMockDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ startTime: new Date(Date.now() + 60_000) }),
		});
		expect(
			(await checkVoterEligibility(future.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ELECTION_NOT_STARTED);

		const past = makeMockDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ endTime: new Date(Date.now() - 1_000) }),
		});
		expect(
			(await checkVoterEligibility(past.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ELECTION_ENDED);
	});
});
