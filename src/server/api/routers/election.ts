import { z } from "zod";

import { notDeleted } from "@/lib/elections/queries";
import { BALLOT_ORDER, isOnVotersBallot } from "@/lib/voting/validator";
import {
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
} from "@/server/api/trpc";

/**
 * Election router
 * Handles election CRUD operations and queries
 */
export const electionRouter = createTRPCRouter({
	/**
	 * Get all elections (public)
	 */
	getAll: publicProcedure.query(async ({ ctx }) => {
		return ctx.db.election.findMany({
			where: notDeleted,
			orderBy: { startTime: "desc" },
			include: {
				ballots: {
					include: {
						candidates: true,
					},
				},
			},
		});
	}),

	/**
	 * Get active elections
	 */
	getActive: publicProcedure.query(async ({ ctx }) => {
		const now = new Date();
		return ctx.db.election.findMany({
			where: {
				...notDeleted,
				isActive: true,
				startTime: { lte: now },
				endTime: { gte: now },
			},
			include: {
				ballots: {
					include: {
						candidates: true,
					},
				},
			},
		});
	}),

	/**
	 * Get election by ID
	 */
	getById: publicProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			return ctx.db.election.findFirst({
				where: { id: input.id, ...notDeleted },
				include: {
					ballots: {
						include: {
							candidates: true,
						},
					},
				},
			});
		}),

	/**
	 * Get elections for authenticated user
	 */
	getMyElections: protectedProcedure.query(async ({ ctx }) => {
		// Find elections where user is an eligible voter
		const eligibleVoters = await ctx.db.eligibleVoter.findMany({
			where: { email: ctx.session.user.email ?? "", election: notDeleted },
			include: {
				election: {
					include: {
						ballots: {
							orderBy: BALLOT_ORDER,
							select: {
								id: true,
								title: true,
								type: true,
								college: true,
								seatsAvailable: true,
								_count: { select: { candidates: true } },
							},
						},
					},
				},
			},
			orderBy: {
				createdAt: "desc", // Order by most recently created
			},
		});

		// Get student info from the most recent eligible voter record. Only the
		// end of the student ID is shown: voters type it to open their ballot,
		// so whoever is holding their phone shouldn't be able to read it here.
		const mostRecentVoter = eligibleVoters[0];
		const studentInfo = mostRecentVoter
			? {
					studentIdEnding: mostRecentVoter.studentId.slice(-3),
					college: mostRecentVoter.college,
					firstName: mostRecentVoter.firstName,
					lastName: mostRecentVoter.lastName,
				}
			: null;

		return eligibleVoters.map((ev) => ({
			...ev.election,
			// Only the questions that will be on this voter's ballot
			ballots: ev.election.ballots.filter((ballot) =>
				isOnVotersBallot(ballot, ev.college),
			),
			hasVoted: ev.hasVoted,
			votedAt: ev.votedAt,
			// Use consistent student info from most recent record
			studentIdEnding: studentInfo?.studentIdEnding ?? ev.studentId.slice(-3),
			college: studentInfo?.college ?? ev.college,
			firstName: studentInfo?.firstName ?? ev.firstName,
			lastName: studentInfo?.lastName ?? ev.lastName,
		}));
	}),
});
