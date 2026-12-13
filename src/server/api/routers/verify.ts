import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { verifyVoteHash } from "@/lib/voting/hash";
import {
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
} from "@/server/api/trpc";

/**
 * Verification router
 * Anyone can check that a vote hash exists in the database, which provides
 * transparency without revealing voter identity. Checking that a hash is
 * your own vote, and unchanged, requires signing in.
 */
export const verifyRouter = createTRPCRouter({
	/**
	 * Verify a single vote hash
	 * Returns whether the hash exists and when it was recorded
	 */
	verifyHash: publicProcedure
		.input(z.object({ voteHash: z.string() }))
		.query(async ({ ctx, input }) => {
			const vote = await ctx.db.vote.findUnique({
				where: { voteHash: input.voteHash },
				select: {
					id: true,
					timestamp: true,
					electionId: true,
					election: {
						select: {
							name: true,
							startTime: true,
							endTime: true,
						},
					},
				},
			});

			if (!vote) {
				return {
					exists: false,
					message: "This vote hash was not found in our records",
				};
			}

			return {
				exists: true,
				timestamp: vote.timestamp,
				election: {
					id: vote.electionId,
					name: vote.election.name,
					startTime: vote.election.startTime,
					endTime: vote.election.endTime,
				},
				message: "This vote was successfully recorded and counted",
			};
		}),

	/**
	 * Verify multiple vote hashes at once
	 * Useful for batch verification
	 */
	verifyBatch: publicProcedure
		.input(
			z.object({
				voteHashes: z.array(z.string()).max(100), // Limit to 100 at a time
			}),
		)
		.query(async ({ ctx, input }) => {
			const votes = await ctx.db.vote.findMany({
				where: {
					voteHash: {
						in: input.voteHashes,
					},
				},
				select: {
					voteHash: true,
					timestamp: true,
					electionId: true,
					election: {
						select: {
							name: true,
						},
					},
				},
			});

			const results = input.voteHashes.map((hash) => {
				const vote = votes.find((v) => v.voteHash === hash);

				if (!vote) {
					return {
						voteHash: hash,
						exists: false,
						message: "Not found",
					};
				}

				return {
					voteHash: hash,
					exists: true,
					timestamp: vote.timestamp,
					election: {
						id: vote.electionId,
						name: vote.election.name,
					},
					message: "Verified",
				};
			});

			return {
				total: input.voteHashes.length,
				verified: results.filter((r) => r.exists).length,
				notFound: results.filter((r) => !r.exists).length,
				results,
			};
		}),

	/**
	 * Check that a vote hash is one the signed-in voter cast, and that the
	 * stored vote still matches it (tamper detection).
	 *
	 * A vote hash covers the voter's student ID, which isn't stored with the
	 * vote, so only the voter can recompute it. The student ID comes from the
	 * voter roll, never from the caller: checking someone else's hash with
	 * your own ID simply doesn't match, and that must not read as tampering.
	 */
	verifyVoteIntegrity: protectedProcedure
		.input(z.object({ voteHash: z.string().max(128) }))
		.query(async ({ ctx, input }) => {
			const email = ctx.session.user.email;
			if (!email) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "User email not found",
				});
			}

			const vote = await ctx.db.vote.findUnique({
				where: { voteHash: input.voteHash },
				select: {
					electionId: true,
					ballotId: true,
					voteData: true,
					voteHash: true,
					timestamp: true,
					election: { select: { name: true } },
					ballot: { select: { title: true } },
				},
			});

			if (!vote) {
				return {
					exists: false as const,
					status: "NOT_FOUND" as const,
					message: "Vote hash not found in our records",
				};
			}

			const found = {
				exists: true as const,
				election: vote.election.name,
				ballot: vote.ballot.title,
				timestamp: vote.timestamp,
			};
			const notYours = {
				...found,
				isValid: false,
				status: "NOT_YOUR_VOTE" as const,
				message:
					"This hash is a recorded vote, but it doesn't match a vote you cast. Check that you copied it from your own receipt.",
			};

			const voter = await ctx.db.eligibleVoter.findUnique({
				where: {
					electionId_email: { electionId: vote.electionId, email },
				},
				select: { id: true, studentId: true, hasVoted: true, votedAt: true },
			});
			if (!voter?.hasVoted || !voter.votedAt) {
				return notYours;
			}

			const castByVoter = (v: {
				ballotId: string;
				voteData: unknown;
				voteHash: string;
				timestamp: Date;
			}) =>
				verifyVoteHash(v.voteHash, {
					electionId: vote.electionId,
					ballotId: v.ballotId,
					voteData: v.voteData,
					voterId: voter.studentId,
					timestamp: v.timestamp,
				});

			if (castByVoter(vote)) {
				return {
					...found,
					isValid: true,
					status: "VERIFIED" as const,
					message:
						"✓ Vote integrity verified: this is a vote you cast, and it hasn't been changed since.",
				};
			}

			// The hash doesn't match this voter's ID. Usually that's because it's
			// someone else's vote. It can only be this voter's vote, changed after
			// it was cast, if all of these hold:
			// - it was recorded at the moment they voted (every vote in a
			//   submission is stamped with the voter's votedAt)
			// - they voted on this ballot, per their votes.cast audit entry
			// - no vote on this ballot recorded at that moment matches their ID
			//   (another voter can submit in the same millisecond)
			if (vote.timestamp.getTime() !== voter.votedAt.getTime()) {
				return notYours;
			}

			const castEntry = await ctx.db.auditLog.findFirst({
				where: {
					electionId: vote.electionId,
					action: "votes.cast",
					details: { path: ["voterId"], equals: voter.id },
				},
				select: { details: true },
			});
			const details = castEntry?.details as { ballotIds?: unknown } | undefined;
			const votedOnBallot =
				Array.isArray(details?.ballotIds) &&
				details.ballotIds.includes(vote.ballotId);
			if (!votedOnBallot) {
				return notYours;
			}

			const sameMoment = await ctx.db.vote.findMany({
				where: {
					electionId: vote.electionId,
					ballotId: vote.ballotId,
					timestamp: voter.votedAt,
				},
				select: {
					ballotId: true,
					voteData: true,
					voteHash: true,
					timestamp: true,
				},
			});
			if (sameMoment.some(castByVoter)) {
				return notYours;
			}

			return {
				...found,
				isValid: false,
				status: "MISMATCH" as const,
				message:
					"⚠️ Possible tampering: you voted on this ballot, but your vote no longer matches the hash it was recorded with, so it may have been changed after you cast it. Please report this to the Chief Returning Officer.",
			};
		}),

	/**
	 * Get election verification statistics
	 * Shows total votes, verification rate, etc.
	 */
	getElectionStats: publicProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const election = await ctx.db.election.findUnique({
				where: { id: input.electionId },
				include: {
					_count: {
						select: {
							votes: true,
							eligibleVoters: true,
							ballots: true,
						},
					},
				},
			});

			if (!election) {
				return null;
			}

			// Count voters who have voted
			const votedCount = await ctx.db.eligibleVoter.count({
				where: {
					electionId: input.electionId,
					hasVoted: true,
				},
			});

			// Calculate turnout
			const totalEligible = election._count.eligibleVoters;
			const turnoutPercentage =
				totalEligible > 0 ? (votedCount / totalEligible) * 100 : 0;

			return {
				election: {
					id: election.id,
					name: election.name,
					startTime: election.startTime,
					endTime: election.endTime,
					isActive: election.isActive,
				},
				statistics: {
					totalEligibleVoters: totalEligible,
					totalVoted: votedCount,
					turnoutPercentage: Math.round(turnoutPercentage * 100) / 100,
					totalVotes: election._count.votes,
					totalBallots: election._count.ballots,
				},
			};
		}),
});
