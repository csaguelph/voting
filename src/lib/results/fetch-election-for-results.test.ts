import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { fetchElectionForResults } from "./fetch-election-for-results";

const epoch = new Date("2026-01-01T00:00:00Z");

describe("fetchElectionForResults", () => {
	it("returns null when the election does not exist", async () => {
		const db = {
			election: { findUnique: vi.fn().mockResolvedValue(null) },
			eligibleVoter: { groupBy: vi.fn() },
			ballot: { findMany: vi.fn() },
			$queryRaw: vi.fn(),
		} as unknown as PrismaClient;

		const result = await fetchElectionForResults(db, "missing");

		expect(result).toBeNull();
		expect(db.eligibleVoter.groupBy).not.toHaveBeenCalled();
		expect(db.ballot.findMany).not.toHaveBeenCalled();
		expect(db.$queryRaw).not.toHaveBeenCalled();
	});

	it("aggregates votes via SQL and consolidates turnout and college maps in one groupBy", async () => {
		const election = {
			id: "e1",
			name: "2026 General",
			startTime: epoch,
			endTime: epoch,
			isFinalized: false,
			finalizedAt: null,
			isPublished: false,
			publishedAt: null,
			tieBreakRule: "AUSTRALIAN" as const,
			deletedAt: null,
		};

		const ballots = [
			{
				id: "b1",
				electionId: "e1",
				title: "President",
				type: "EXECUTIVE",
				college: null,
				seatsAvailable: 1,
				order: 0,
				preamble: null,
				question: null,
				sponsor: null,
				createdAt: epoch,
				updatedAt: epoch,
				candidates: [],
				tieBreakDraws: [],
			},
			{
				id: "b2",
				electionId: "e1",
				title: "Referendum",
				type: "REFERENDUM",
				college: null,
				seatsAvailable: 1,
				order: 1,
				preamble: null,
				question: null,
				sponsor: null,
				createdAt: epoch,
				updatedAt: epoch,
				candidates: [],
				tieBreakDraws: [],
			},
		];

		const db = {
			election: { findUnique: vi.fn().mockResolvedValue(election) },
			eligibleVoter: {
				groupBy: vi.fn().mockResolvedValue([
					{ college: "Lang", hasVoted: true, _count: { id: 10 } },
					{ college: "LANG", hasVoted: false, _count: { id: 5 } },
					{ college: "COE", hasVoted: true, _count: { id: 20 } },
					{ college: "COE", hasVoted: false, _count: { id: 30 } },
					{ college: "COA", hasVoted: false, _count: { id: 15 } },
				]),
			},
			ballot: { findMany: vi.fn().mockResolvedValue(ballots) },
			$queryRaw: vi.fn().mockResolvedValue([
				{
					ballotId: "b1",
					voteData: { type: "RANKED", rankings: ["c1", "c2"] },
					count: 18,
				},
				{
					ballotId: "b1",
					voteData: { type: "RANKED", rankings: ["c2"] },
					count: 12,
				},
				{
					ballotId: "unknown-ballot",
					voteData: { type: "YES" },
					count: 3,
				},
			]),
		} as unknown as PrismaClient;

		const result = await fetchElectionForResults(db, "e1");

		expect(result).not.toBeNull();
		expect(db.eligibleVoter.groupBy).toHaveBeenCalledTimes(1);
		expect(db.eligibleVoter.groupBy).toHaveBeenCalledWith({
			by: ["college", "hasVoted"],
			where: { electionId: "e1" },
			_count: { id: true },
		});
		expect(db.$queryRaw).toHaveBeenCalledTimes(1);

		expect(result?.eligibleVotersCount).toBe(80);
		expect(result?.votedCount).toBe(30);
		expect(result?.collegeEligibleMap).toEqual(
			new Map([
				["Lang", 15],
				["COE", 50],
				["COA", 15],
			]),
		);
		expect(result?.collegeVotedMap).toEqual(
			new Map([
				["Lang", 10],
				["COE", 20],
			]),
		);
		expect(result?.ballots[0]?.votes).toEqual([
			{ voteData: { type: "RANKED", rankings: ["c1", "c2"] }, count: 18 },
			{ voteData: { type: "RANKED", rankings: ["c2"] }, count: 12 },
		]);
		expect(result?.ballots[1]?.votes).toEqual([]);
	});
});
