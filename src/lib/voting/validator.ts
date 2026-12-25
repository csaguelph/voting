import type { BallotType, Prisma, PrismaClient } from "@prisma/client";

import { getCanonicalCollege } from "@/lib/constants/colleges";
import {
	getCachedElectionBallots,
	setCachedElectionBallots,
} from "@/lib/voting/ballots-cache";

/**
 * Validation errors for voting
 */
export class VoteValidationError extends Error {
	constructor(
		message: string,
		public code: VoteErrorCode,
	) {
		super(message);
		this.name = "VoteValidationError";
	}
}

export enum VoteErrorCode {
	NOT_ELIGIBLE = "NOT_ELIGIBLE",
	ALREADY_VOTED = "ALREADY_VOTED",
	ELECTION_NOT_ACTIVE = "ELECTION_NOT_ACTIVE",
	ELECTION_NOT_STARTED = "ELECTION_NOT_STARTED",
	ELECTION_ENDED = "ELECTION_ENDED",
	BALLOT_NOT_FOUND = "BALLOT_NOT_FOUND",
	CANDIDATE_NOT_FOUND = "CANDIDATE_NOT_FOUND",
	INVALID_COLLEGE = "INVALID_COLLEGE",
	MISSING_BALLOTS = "MISSING_BALLOTS",
	DUPLICATE_BALLOT = "DUPLICATE_BALLOT",
	INVALID_VOTE = "INVALID_VOTE",
}

type EligibleVoterWithElection = Prisma.EligibleVoterGetPayload<{
	include: { election: true };
}>;

type EligibleVoterWithoutStudentId = Prisma.EligibleVoterGetPayload<{
	include: { election: true };
	omit: { studentId: true; studentIdHash: true };
}>;

type VoterEligibilityResult<T> = {
	eligible: boolean;
	voter?: T;
	error?: VoteValidationError;
};

/**
 * Check if a voter is eligible for an election.
 * Omits the encrypted `studentId` by default to avoid unnecessary AES
 * decryption; pass `{ includeStudentId: true }` when the caller needs it.
 */
export async function checkVoterEligibility(
	db: PrismaClient,
	electionId: string,
	voterEmail: string,
	options: { includeStudentId: true },
): Promise<VoterEligibilityResult<EligibleVoterWithElection>>;
export async function checkVoterEligibility(
	db: PrismaClient,
	electionId: string,
	voterEmail: string,
	options?: { includeStudentId?: false },
): Promise<VoterEligibilityResult<EligibleVoterWithoutStudentId>>;
export async function checkVoterEligibility(
	db: PrismaClient,
	electionId: string,
	voterEmail: string,
	options?: { includeStudentId?: boolean },
): Promise<
	VoterEligibilityResult<
		EligibleVoterWithElection | EligibleVoterWithoutStudentId
	>
> {
	// Find the voter record
	const where = {
		electionId_email: {
			electionId,
			email: voterEmail,
		},
	};
	const voter = options?.includeStudentId
		? await db.eligibleVoter.findUnique({
				where,
				include: {
					election: true,
				},
			})
		: await db.eligibleVoter.findUnique({
				where,
				omit: {
					studentId: true,
					studentIdHash: true,
				},
				include: {
					election: true,
				},
			});

	// Not registered for this election, or the election was deleted
	if (!voter || voter.election.deletedAt) {
		return {
			eligible: false,
			error: new VoteValidationError(
				"You are not registered to vote in this election",
				VoteErrorCode.NOT_ELIGIBLE,
			),
		};
	}

	// Already voted
	if (voter.hasVoted) {
		return {
			eligible: false,
			voter,
			error: new VoteValidationError(
				"You have already voted in this election",
				VoteErrorCode.ALREADY_VOTED,
			),
		};
	}

	const election = voter.election;

	// Admins can pause voting (e.g. if a problem is found mid-vote)
	if (!election.isActive) {
		return {
			eligible: false,
			voter,
			error: new VoteValidationError(
				"Voting in this election is paused. Please check back later.",
				VoteErrorCode.ELECTION_NOT_ACTIVE,
			),
		};
	}

	// Check election time window
	const now = new Date();

	if (now < election.startTime) {
		return {
			eligible: false,
			voter,
			error: new VoteValidationError(
				"This election has not started yet",
				VoteErrorCode.ELECTION_NOT_STARTED,
			),
		};
	}

	if (now > election.endTime) {
		return {
			eligible: false,
			voter,
			error: new VoteValidationError(
				"This election has ended",
				VoteErrorCode.ELECTION_ENDED,
			),
		};
	}

	return {
		eligible: true,
		voter,
	};
}

export type CastVoteData =
	| { type: "YES" }
	| { type: "NO" }
	| { type: "ABSTAIN" }
	| { type: "RANKED"; rankings: string[] };

type BallotSelection = { ballotId: string; voteData: CastVoteData };

/**
 * Check that a submission only votes on ballots this voter may vote on, at
 * most once each, with a vote of the right kind for each ballot:
 * - any ballot accepts ABSTAIN
 * - referendums and single-candidate ballots accept YES or NO
 * - multi-candidate ballots accept a ranking of that ballot's candidates,
 *   with no repeats (withdrawn candidates may be ranked; counting skips them)
 *
 * A ballot left blank counts as abstaining. Returns a vote for every ballot the
 * voter may vote on, in ballot order, or the first problem found.
 *
 * Reads the ballots from Postgres, not the cache: a voter only gets one
 * submission, so it can't be checked against ballots that may be out of date.
 */
export async function completeBallotSelections(
	db: PrismaClient,
	electionId: string,
	voterCollege: string,
	votes: BallotSelection[],
): Promise<BallotSelection[] | VoteValidationError> {
	const electionBallots = await db.ballot.findMany({
		where: { electionId },
		select: {
			id: true,
			title: true,
			type: true,
			college: true,
			candidates: { select: { id: true } },
		},
		orderBy: BALLOT_ORDER,
	});
	const eligibleBallots = electionBallots.filter((ballot) =>
		isOnVotersBallot(ballot, voterCollege),
	);
	const ballotsById = new Map(eligibleBallots.map((b) => [b.id, b]));
	const selections = new Map<string, CastVoteData>();

	for (const { ballotId, voteData } of votes) {
		const ballot = ballotsById.get(ballotId);
		if (!ballot) {
			return new VoteValidationError(
				"One of these ballots isn't available to you in this election",
				VoteErrorCode.BALLOT_NOT_FOUND,
			);
		}
		if (selections.has(ballotId)) {
			return new VoteValidationError(
				`"${ballot.title}" was voted on more than once`,
				VoteErrorCode.DUPLICATE_BALLOT,
			);
		}
		selections.set(ballotId, voteData);

		if (voteData.type === "ABSTAIN") continue;

		const isYesNo =
			ballot.type === "REFERENDUM" || ballot.candidates.length === 1;
		if (voteData.type === "YES" || voteData.type === "NO") {
			if (!isYesNo) {
				return new VoteValidationError(
					`"${ballot.title}" needs a ranking, not a YES/NO vote`,
					VoteErrorCode.INVALID_VOTE,
				);
			}
			continue;
		}

		// RANKED
		if (isYesNo || ballot.candidates.length === 0) {
			return new VoteValidationError(
				`"${ballot.title}" doesn't accept a ranking`,
				VoteErrorCode.INVALID_VOTE,
			);
		}
		if (voteData.rankings.length === 0) {
			return new VoteValidationError(
				`Rank at least one candidate on "${ballot.title}", or abstain`,
				VoteErrorCode.INVALID_VOTE,
			);
		}
		const candidateIds = new Set(ballot.candidates.map((c) => c.id));
		if (!voteData.rankings.every((id) => candidateIds.has(id))) {
			return new VoteValidationError(
				`A ranked candidate isn't on "${ballot.title}"`,
				VoteErrorCode.CANDIDATE_NOT_FOUND,
			);
		}
		if (new Set(voteData.rankings).size !== voteData.rankings.length) {
			return new VoteValidationError(
				`A candidate was ranked more than once on "${ballot.title}"`,
				VoteErrorCode.INVALID_VOTE,
			);
		}
	}

	return eligibleBallots.map(({ id }) => ({
		ballotId: id,
		voteData: selections.get(id) ?? { type: "ABSTAIN" },
	}));
}

/** The order of questions on the ballot: executive, director, referendum */
export const BALLOT_ORDER = [
	{ type: "asc" },
	{ createdAt: "asc" },
] satisfies Prisma.BallotOrderByWithRelationInput[];

/**
 * Whether a voter from this college votes on a ballot: director ballots are
 * for one college only. The same rule as `getEligibleBallots`, for ballots
 * that are already loaded.
 */
export function isOnVotersBallot(
	ballot: { type: BallotType; college: string | null },
	voterCollege: string,
): boolean {
	return (
		ballot.type !== "DIRECTOR" ||
		ballot.college === (getCanonicalCollege(voterCollege) ?? voterCollege)
	);
}

export type ElectionBallotWithCandidates = Prisma.BallotGetPayload<{
	include: { candidates: true };
}>;

/**
 * Get eligible ballots to show a voter. Submissions are checked by
 * `completeBallotSelections`, which doesn't use the cache.
 * Reads all ballots+candidates for the election from Upstash Redis (falling
 * back to Postgres on a cache miss or Redis outage) and filters to this
 * voter's college in memory.
 */
export async function getEligibleBallots(
	db: PrismaClient,
	electionId: string,
	voterCollege: string,
): Promise<ElectionBallotWithCandidates[]> {
	let cached: ElectionBallotWithCandidates[] | null = null;
	let cacheVersion: string | null = null;
	try {
		const read =
			await getCachedElectionBallots<ElectionBallotWithCandidates[]>(
				electionId,
			);
		cached = read.value;
		cacheVersion = read.version;
	} catch (err) {
		console.error("[ballots-cache] getCachedElectionBallots failed:", err);
	}

	if (cached !== null) {
		return cached.filter((ballot) => isOnVotersBallot(ballot, voterCollege));
	}

	const allBallots = await db.ballot.findMany({
		where: { electionId },
		include: {
			candidates: {
				orderBy: { createdAt: "asc" },
			},
		},
		orderBy: BALLOT_ORDER,
	});

	if (cacheVersion !== null) {
		try {
			await setCachedElectionBallots(electionId, cacheVersion, allBallots);
		} catch (err) {
			console.error("[ballots-cache] setCachedElectionBallots failed:", err);
		}
	}

	return allBallots.filter((ballot) => isOnVotersBallot(ballot, voterCollege));
}
