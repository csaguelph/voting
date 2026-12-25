import type { Prisma, PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";

import { getCanonicalCollege } from "@/lib/constants/colleges";

/**
 * Elections that haven't been deleted. Deleting an election only marks it
 * (see admin.deleteElection): everything that belongs to it is kept for the
 * record. Listings, voting and public pages leave deleted elections out.
 */
export const notDeleted = {
	deletedAt: null,
} satisfies Prisma.ElectionWhereInput;

/**
 * Throw NOT_FOUND unless the election exists and hasn't been deleted. Call it
 * before changing an election or anything in it: a deleted election is kept
 * read-only, so its history stays as it was.
 */
export async function assertElectionNotDeleted(
	db: Pick<PrismaClient, "election">,
	electionId: string,
): Promise<void> {
	const election = await db.election.findFirst({
		where: { id: electionId, ...notDeleted },
		select: { id: true },
	});
	if (!election) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Election not found" });
	}
}

/**
 * Build a map of canonical college -> eligible voter count for an election.
 * Sums counts when multiple raw college values map to the same canonical (e.g. "Lang" / "LANG").
 */
export async function buildCollegeEligibleMap(
	db: PrismaClient,
	electionId: string,
): Promise<Map<string, number>> {
	const collegeStats = await db.eligibleVoter.groupBy({
		by: ["college"],
		where: { electionId },
		_count: true,
	});
	const map = new Map<string, number>();
	for (const c of collegeStats) {
		const key = getCanonicalCollege(c.college) ?? c.college;
		map.set(key, (map.get(key) ?? 0) + c._count);
	}
	return map;
}

/**
 * Build a map of canonical college -> participated count (hasVoted) for an election.
 * Used for turnout-based quorum. Sums counts when multiple raw college values map to the same canonical.
 */
export async function buildCollegeVotedMap(
	db: PrismaClient,
	electionId: string,
): Promise<Map<string, number>> {
	const votedByCollege = await db.eligibleVoter.groupBy({
		by: ["college"],
		where: { electionId, hasVoted: true },
		_count: true,
	});
	const map = new Map<string, number>();
	for (const v of votedByCollege) {
		const key = getCanonicalCollege(v.college) ?? v.college;
		map.set(key, (map.get(key) ?? 0) + v._count);
	}
	return map;
}

export interface VoterCollegeGroupRow {
	college: string;
	hasVoted: boolean;
	_count: number;
}

export interface AggregatedVoterTurnout {
	totalEligibleVoters: number;
	totalVoted: number;
	totalNotVoted: number;
	turnoutPercentage: number;
	collegeData: Array<{
		college: string;
		eligible: number;
		voted: number;
		turnoutPercentage: number;
	}>;
	byCollege: Array<{
		college: string;
		totalVoters: number;
		totalVoted: number;
	}>;
	collegeEligibleMap: Map<string, number>;
	votedByCanonicalCollege: Map<string, number>;
}

/**
 * Derive total turnout, per-college breakdowns, and canonical college maps
 * from a single `eligibleVoter.groupBy({ by: ["college", "hasVoted"], _count: true })`
 * result. Preserves raw college keys in `collegeData`/`byCollege` and sums
 * raw variants under their canonical college in `collegeEligibleMap` and
 * `votedByCanonicalCollege`.
 */
export function aggregateVoterTurnout(
	rows: ReadonlyArray<VoterCollegeGroupRow>,
): AggregatedVoterTurnout {
	let totalEligibleVoters = 0;
	let totalVoted = 0;
	const rawByCollege = new Map<string, { eligible: number; voted: number }>();
	const collegeEligibleMap = new Map<string, number>();
	const votedByCanonicalCollege = new Map<string, number>();

	for (const row of rows) {
		const count = row._count;
		totalEligibleVoters += count;
		if (row.hasVoted) {
			totalVoted += count;
		}

		const raw = rawByCollege.get(row.college) ?? { eligible: 0, voted: 0 };
		raw.eligible += count;
		if (row.hasVoted) {
			raw.voted += count;
		}
		rawByCollege.set(row.college, raw);

		const canonical = getCanonicalCollege(row.college) ?? row.college;
		collegeEligibleMap.set(
			canonical,
			(collegeEligibleMap.get(canonical) ?? 0) + count,
		);
		if (row.hasVoted) {
			votedByCanonicalCollege.set(
				canonical,
				(votedByCanonicalCollege.get(canonical) ?? 0) + count,
			);
		}
	}

	const collegeData = Array.from(
		rawByCollege,
		([college, { eligible, voted }]) => ({
			college,
			eligible,
			voted,
			turnoutPercentage: eligible > 0 ? (voted / eligible) * 100 : 0,
		}),
	);

	const byCollege = Array.from(
		rawByCollege,
		([college, { eligible, voted }]) => ({
			college,
			totalVoters: eligible,
			totalVoted: voted,
		}),
	);

	return {
		totalEligibleVoters,
		totalVoted,
		totalNotVoted: totalEligibleVoters - totalVoted,
		turnoutPercentage:
			totalEligibleVoters > 0 ? (totalVoted / totalEligibleVoters) * 100 : 0,
		collegeData,
		byCollege,
		collegeEligibleMap,
		votedByCanonicalCollege,
	};
}
