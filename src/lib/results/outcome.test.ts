import { describe, expect, it } from "vitest";
import type { BallotResult, CandidateResult } from "./calculator";
import { describeOutcome } from "./outcome";

const candidate = (
	name: string,
	result: Partial<CandidateResult> = {},
): CandidateResult => ({
	candidateId: name,
	name,
	votes: 0,
	percentage: 0,
	isWinner: false,
	isTied: false,
	...result,
});

const ballot = (result: Partial<BallotResult>): BallotResult => ({
	ballotId: "b",
	ballotTitle: "President",
	ballotType: "EXECUTIVE",
	seatsAvailable: 1,
	totalVotes: 10,
	totalCountedVotes: 10,
	eligibleVoters: 20,
	participatedCount: 10,
	quorumThreshold: 2,
	quorumPercentage: 10,
	hasReachedQuorum: true,
	...result,
});

const referendum = { yes: 1, no: 1, yesPercentage: 50, noPercentage: 50 };

describe("describeOutcome", () => {
	it.each([
		[
			"names a single winner",
			{ candidates: [candidate("Ada", { isWinner: true }), candidate("Bo")] },
			"Ada wins",
		],
		[
			"counts the winners of several seats",
			{
				candidates: [
					candidate("Ada", { isWinner: true }),
					candidate("Bo", { isWinner: true }),
				],
			},
			"2 winners",
		],
		[
			"says when a sole candidate was voted down",
			{ candidates: [candidate("Ada")] },
			"No winner",
		],
		[
			"never names a winner below quorum",
			{
				hasReachedQuorum: false,
				candidates: [candidate("Ada", { isWinner: true })],
			},
			"Quorum not met",
		],
		[
			"waits for a draw by lot",
			{
				candidates: [candidate("Ada", { isTied: true })],
				pendingTieBreak: {
					kind: "SEAT" as const,
					round: 0,
					candidateIds: ["Ada", "Bo"],
					select: 1,
				},
			},
			"Tie to be decided by lot",
		],
		[
			"does not call a tied referendum defeated",
			{
				referendum: {
					...referendum,
					totalVotes: 2,
					passed: false,
					isTied: true,
				},
			},
			"Tied",
		],
	])("%s", (_name, result, expected) => {
		expect(describeOutcome(ballot(result))).toBe(expected);
	});
});
