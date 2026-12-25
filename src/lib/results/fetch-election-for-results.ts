import type {
	Ballot,
	Candidate,
	Prisma,
	PrismaClient,
	TieBreakDraw,
} from "@prisma/client";

import { getCanonicalCollege } from "@/lib/constants/colleges";
import type { VoteForResults } from "./calculator";

export type ElectionForResults = {
	id: string;
	name: string;
	startTime: Date;
	endTime: Date;
	isFinalized: boolean;
	isPublished: boolean;
	finalizedAt: Date | null;
	publishedAt: Date | null;
	tieBreakRule: "LEGACY" | "AUSTRALIAN";
	deletedAt: Date | null;
};

export type BallotWithCandidatesAndVotes = Ballot & {
	candidates: Candidate[];
	votes: VoteForResults[];
	tieBreakDraws: TieBreakDraw[];
};

export type FetchElectionForResultsResult = {
	election: ElectionForResults;
	ballots: BallotWithCandidatesAndVotes[];
	eligibleVotersCount: number;
	votedCount: number;
	collegeEligibleMap: Map<string, number>;
	collegeVotedMap: Map<string, number>;
};

/**
 * Fetches election data needed for results calculation by aggregating identical
 * votes in Postgres (`GROUP BY "ballotId", "voteData"`) and consolidating
 * overall + per-college turnout into a single `eligibleVoter.groupBy` query.
 *
 * Only the distinct `(ballotId, voteData)` patterns with their counts are
 * transferred instead of streaming every raw vote row.
 */
export async function fetchElectionForResults(
	db: PrismaClient,
	electionId: string,
): Promise<FetchElectionForResultsResult | null> {
	const election = await db.election.findUnique({
		where: { id: electionId },
		select: {
			id: true,
			name: true,
			startTime: true,
			endTime: true,
			isFinalized: true,
			finalizedAt: true,
			isPublished: true,
			publishedAt: true,
			tieBreakRule: true,
			deletedAt: true,
		},
	});

	if (!election) {
		return null;
	}

	const [voterCounts, ballots, aggregatedVotes] = await Promise.all([
		db.eligibleVoter.groupBy({
			by: ["college", "hasVoted"],
			where: { electionId },
			_count: { id: true },
		}),
		db.ballot.findMany({
			where: { electionId },
			include: { candidates: true, tieBreakDraws: true },
			orderBy: { order: "asc" },
		}),
		db.$queryRaw<
			Array<{
				ballotId: string;
				voteData: Prisma.JsonValue;
				count: number;
			}>
		>`
			SELECT "ballotId", "voteData", COUNT(*)::int AS count
			FROM votes
			WHERE "electionId" = ${electionId}
			GROUP BY "ballotId", "voteData"
		`,
	]);

	let eligibleVotersCount = 0;
	let votedCount = 0;
	const collegeEligibleMap = new Map<string, number>();
	const collegeVotedMap = new Map<string, number>();
	for (const row of voterCounts) {
		const count = row._count.id;
		const collegeKey = getCanonicalCollege(row.college) ?? row.college;
		eligibleVotersCount += count;
		collegeEligibleMap.set(
			collegeKey,
			(collegeEligibleMap.get(collegeKey) ?? 0) + count,
		);
		if (row.hasVoted) {
			votedCount += count;
			collegeVotedMap.set(
				collegeKey,
				(collegeVotedMap.get(collegeKey) ?? 0) + count,
			);
		}
	}

	const votesByBallotId = new Map<string, VoteForResults[]>();
	for (const ballot of ballots) {
		votesByBallotId.set(ballot.id, []);
	}
	for (const row of aggregatedVotes) {
		const list = votesByBallotId.get(row.ballotId);
		if (list) {
			list.push({
				voteData: row.voteData,
				count: Number(row.count),
			});
		}
	}

	const ballotsWithVotes: BallotWithCandidatesAndVotes[] = ballots.map(
		(ballot) => ({
			...ballot,
			votes: votesByBallotId.get(ballot.id) ?? [],
		}),
	);

	return {
		election,
		ballots: ballotsWithVotes,
		eligibleVotersCount,
		votedCount,
		collegeEligibleMap,
		collegeVotedMap,
	};
}
