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
		// Find elections where user is an eligible voter (omit encrypted studentId
		// so past elections aren't decrypted unnecessarily)
		const eligibleVoters = await ctx.db.eligibleVoter.findMany({
			where: { email: ctx.session.user.email ?? "", election: notDeleted },
			select: {
				id: true,
				college: true,
				firstName: true,
				lastName: true,
				hasVoted: true,
				votedAt: true,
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
		if (!mostRecentVoter) {
			return [];
		}

		const latestVoterStudentId = await ctx.db.eligibleVoter.findUnique({
			where: { id: mostRecentVoter.id },
			select: { studentId: true },
		});
		const studentIdEnding = latestVoterStudentId?.studentId.slice(-3) ?? "";

		return eligibleVoters.map((ev) => ({
			...ev.election,
			// Only the questions that will be on this voter's ballot
			ballots: ev.election.ballots.filter((ballot) =>
				isOnVotersBallot(ballot, ev.college),
			),
			hasVoted: ev.hasVoted,
			votedAt: ev.votedAt,
			// Use consistent student info from most recent record
			studentIdEnding,
			college: mostRecentVoter.college,
			firstName: mostRecentVoter.firstName,
			lastName: mostRecentVoter.lastName,
		}));
	}),
});
