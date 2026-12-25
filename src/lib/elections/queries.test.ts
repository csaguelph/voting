import { describe, expect, it } from "vitest";
import { aggregateVoterTurnout } from "./queries";

describe("aggregateVoterTurnout", () => {
	it("returns zeros and empty collections when there are no voters", () => {
		const result = aggregateVoterTurnout([]);

		expect(result.totalEligibleVoters).toBe(0);
		expect(result.totalVoted).toBe(0);
		expect(result.totalNotVoted).toBe(0);
		expect(result.turnoutPercentage).toBe(0);
		expect(result.collegeData).toEqual([]);
		expect(result.byCollege).toEqual([]);
		expect(result.collegeEligibleMap.size).toBe(0);
		expect(result.votedByCanonicalCollege.size).toBe(0);
	});

	it("aggregates totals, per-college stats, and percentages across voted and unvoted groups", () => {
		const result = aggregateVoterTurnout([
			{ college: "COE", hasVoted: false, _count: 75 },
			{ college: "COE", hasVoted: true, _count: 25 },
			{ college: "CBS", hasVoted: false, _count: 50 },
			{ college: "OVC", hasVoted: true, _count: 10 },
		]);

		expect(result.totalEligibleVoters).toBe(160);
		expect(result.totalVoted).toBe(35);
		expect(result.totalNotVoted).toBe(125);
		expect(result.turnoutPercentage).toBeCloseTo((35 / 160) * 100);

		expect(result.collegeData).toEqual([
			{ college: "COE", eligible: 100, voted: 25, turnoutPercentage: 25 },
			{ college: "CBS", eligible: 50, voted: 0, turnoutPercentage: 0 },
			{ college: "OVC", eligible: 10, voted: 10, turnoutPercentage: 100 },
		]);

		expect(result.byCollege).toEqual([
			{ college: "COE", totalVoters: 100, totalVoted: 25 },
			{ college: "CBS", totalVoters: 50, totalVoted: 0 },
			{ college: "OVC", totalVoters: 10, totalVoted: 10 },
		]);

		expect(result.collegeEligibleMap).toEqual(
			new Map([
				["COE", 100],
				["CBS", 50],
				["OVC", 10],
			]),
		);
		expect(result.votedByCanonicalCollege).toEqual(
			new Map([
				["COE", 25],
				["OVC", 10],
			]),
		);
	});

	it("merges raw college variants into canonical college maps while keeping raw entries in college breakdowns", () => {
		const result = aggregateVoterTurnout([
			{ college: "Lang", hasVoted: false, _count: 14 },
			{ college: "Lang", hasVoted: true, _count: 6 },
			{ college: "LANG", hasVoted: false, _count: 6 },
			{ college: "LANG", hasVoted: true, _count: 4 },
			{ college: " lang ", hasVoted: true, _count: 2 },
		]);

		expect(result.totalEligibleVoters).toBe(32);
		expect(result.totalVoted).toBe(12);
		expect(result.totalNotVoted).toBe(20);
		expect(result.turnoutPercentage).toBeCloseTo(37.5);

		expect(result.collegeData).toEqual([
			{ college: "Lang", eligible: 20, voted: 6, turnoutPercentage: 30 },
			{ college: "LANG", eligible: 10, voted: 4, turnoutPercentage: 40 },
			{ college: " lang ", eligible: 2, voted: 2, turnoutPercentage: 100 },
		]);

		expect(result.byCollege).toEqual([
			{ college: "Lang", totalVoters: 20, totalVoted: 6 },
			{ college: "LANG", totalVoters: 10, totalVoted: 4 },
			{ college: " lang ", totalVoters: 2, totalVoted: 2 },
		]);

		expect(result.collegeEligibleMap).toEqual(new Map([["Lang", 32]]));
		expect(result.votedByCanonicalCollege).toEqual(new Map([["Lang", 12]]));
	});

	it("preserves unknown college codes as fallback keys in canonical maps", () => {
		const result = aggregateVoterTurnout([
			{ college: "UNKNOWN", hasVoted: false, _count: 3 },
			{ college: "UNKNOWN", hasVoted: true, _count: 1 },
		]);

		expect(result.collegeEligibleMap).toEqual(new Map([["UNKNOWN", 4]]));
		expect(result.votedByCanonicalCollege).toEqual(new Map([["UNKNOWN", 1]]));
		expect(result.collegeData).toEqual([
			{ college: "UNKNOWN", eligible: 4, voted: 1, turnoutPercentage: 25 },
		]);
		expect(result.byCollege).toEqual([
			{ college: "UNKNOWN", totalVoters: 4, totalVoted: 1 },
		]);
	});
});
