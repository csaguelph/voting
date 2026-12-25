import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { isValidCollege } from "@/lib/constants/colleges";
import { assertElectionNotDeleted, notDeleted } from "@/lib/elections/queries";
import { invalidateCachedResults } from "@/lib/results/invalidate";
import { invalidateCachedBallots } from "@/lib/voting/ballots-cache";
import {
	adminProcedure,
	createTRPCRouter,
	protectedProcedure,
} from "@/server/api/trpc";

/**
 * Ballot router
 * Handles ballot and candidate management
 */
export const ballotRouter = createTRPCRouter({
	/**
	 * Get all ballots for an election (with candidates)
	 */
	getByElection: protectedProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			return ctx.db.ballot.findMany({
				where: { electionId: input.electionId, election: notDeleted },
				include: {
					candidates: {
						orderBy: { createdAt: "asc" },
					},
					_count: {
						select: { votes: true },
					},
				},
				orderBy: [{ order: "asc" }, { createdAt: "asc" }],
			});
		}),

	/**
	 * Get a single ballot by ID (with candidates)
	 */
	getById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			const ballot = await ctx.db.ballot.findFirst({
				where: { id: input.id, election: notDeleted },
				include: {
					candidates: {
						orderBy: { createdAt: "asc" },
					},
					election: {
						select: {
							id: true,
							name: true,
						},
					},
				},
			});

			if (!ballot) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Ballot not found",
				});
			}

			return ballot;
		}),

	/**
	 * Create a new ballot (admin only)
	 */
	create: adminProcedure
		.input(
			z.object({
				electionId: z.string(),
				title: z.string().min(1, "Title is required"),
				type: z.enum(["EXECUTIVE", "DIRECTOR", "REFERENDUM"]),
				college: z.string().optional(),
				seatsAvailable: z.number().int().min(1).default(1),
				// Referendum fields
				preamble: z.string().optional(),
				question: z.string().optional(),
				sponsor: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertElectionNotDeleted(ctx.db, input.electionId);

			// Validate college for DIRECTOR ballots
			if (input.type === "DIRECTOR") {
				if (!input.college) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "College is required for DIRECTOR ballots",
					});
				}

				if (!isValidCollege(input.college)) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Invalid college code",
					});
				}
			}

			// Validate referendum fields
			if (input.type === "REFERENDUM") {
				if (!input.question) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Question is required for REFERENDUM ballots",
					});
				}
			}

			// Create ballot and audit log atomically so cache invalidation always
			// follows a committed change
			const ballot = await ctx.db.$transaction(async (tx) => {
				const created = await tx.ballot.create({
					data: {
						electionId: input.electionId,
						title: input.title,
						type: input.type,
						college: input.type === "DIRECTOR" ? input.college : null,
						seatsAvailable: input.seatsAvailable,
						preamble: input.type === "REFERENDUM" ? input.preamble : null,
						question: input.type === "REFERENDUM" ? input.question : null,
						sponsor: input.type === "REFERENDUM" ? input.sponsor : null,
					},
					include: {
						candidates: true,
					},
				});

				await tx.auditLog.create({
					data: {
						electionId: input.electionId,
						action: "ballot.created",
						details: {
							ballotId: created.id,
							title: created.title,
							type: created.type,
							college: created.college,
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});

				return created;
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(input.electionId),
				invalidateCachedBallots(input.electionId),
			]);

			return ballot;
		}),

	/**
	 * Update a ballot (admin only)
	 */
	update: adminProcedure
		.input(
			z.object({
				id: z.string(),
				title: z.string().min(1, "Title is required").optional(),
				college: z.string().optional(),
				seatsAvailable: z.number().int().min(1).optional(),
				// Referendum fields
				preamble: z.string().optional(),
				question: z.string().optional(),
				sponsor: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const existingBallot = await ctx.db.ballot.findUnique({
				where: { id: input.id },
			});

			if (!existingBallot) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Ballot not found",
				});
			}
			await assertElectionNotDeleted(ctx.db, existingBallot.electionId);

			// Validate college if updating DIRECTOR ballot
			if (existingBallot.type === "DIRECTOR" && input.college) {
				if (!isValidCollege(input.college)) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Invalid college code",
					});
				}
			}

			// Validate referendum fields if updating REFERENDUM ballot
			if (
				existingBallot.type === "REFERENDUM" &&
				input.question !== undefined
			) {
				if (!input.question || input.question.trim() === "") {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Question cannot be empty for REFERENDUM ballots",
					});
				}
			}

			const ballot = await ctx.db.$transaction(async (tx) => {
				const updated = await tx.ballot.update({
					where: { id: input.id },
					data: {
						title: input.title,
						college:
							existingBallot.type === "DIRECTOR" ? input.college : undefined,
						seatsAvailable: input.seatsAvailable,
						preamble:
							existingBallot.type === "REFERENDUM" ? input.preamble : undefined,
						question:
							existingBallot.type === "REFERENDUM" ? input.question : undefined,
						sponsor:
							existingBallot.type === "REFERENDUM" ? input.sponsor : undefined,
					},
					include: {
						candidates: {
							orderBy: { createdAt: "asc" },
						},
					},
				});

				await tx.auditLog.create({
					data: {
						electionId: existingBallot.electionId,
						action: "ballot.updated",
						details: {
							ballotId: updated.id,
							changes: {
								title: input.title,
								college: input.college,
							},
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});

				return updated;
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(existingBallot.electionId),
				invalidateCachedBallots(existingBallot.electionId),
			]);

			return ballot;
		}),

	/**
	 * Delete a ballot (admin only)
	 * Prevents deletion if votes exist
	 */
	delete: adminProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const ballot = await ctx.db.ballot.findUnique({
				where: { id: input.id },
			});

			if (!ballot) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Ballot not found",
				});
			}
			await assertElectionNotDeleted(ctx.db, ballot.electionId);

			await ctx.db.$transaction(async (tx) => {
				// Deleting a ballot deletes its votes. castVotes holds a share lock
				// on the election while recording, so take the exclusive lock before
				// counting: votes in progress are then counted too.
				await tx.$queryRaw`SELECT 1 FROM elections WHERE id = ${ballot.electionId} FOR UPDATE`;
				const voteCount = await tx.vote.count({
					where: { ballotId: ballot.id },
				});
				if (voteCount > 0) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: `Cannot delete ballot with ${voteCount} existing votes`,
					});
				}

				await tx.ballot.delete({
					where: { id: input.id },
				});

				await tx.auditLog.create({
					data: {
						electionId: ballot.electionId,
						action: "ballot.deleted",
						details: {
							ballotId: ballot.id,
							title: ballot.title,
							type: ballot.type,
							college: ballot.college,
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(ballot.electionId),
				invalidateCachedBallots(ballot.electionId),
			]);

			return { success: true };
		}),

	/**
	 * Add a candidate to a ballot (admin only)
	 */
	addCandidate: adminProcedure
		.input(
			z.object({
				ballotId: z.string(),
				name: z.string().min(1, "Name is required"),
				statement: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const ballot = await ctx.db.ballot.findUnique({
				where: { id: input.ballotId },
				select: {
					id: true,
					electionId: true,
				},
			});

			if (!ballot) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Ballot not found",
				});
			}
			await assertElectionNotDeleted(ctx.db, ballot.electionId);

			const candidate = await ctx.db.$transaction(async (tx) => {
				const created = await tx.candidate.create({
					data: {
						ballotId: input.ballotId,
						name: input.name,
						statement: input.statement,
					},
				});

				await tx.auditLog.create({
					data: {
						electionId: ballot.electionId,
						action: "candidate.added",
						details: {
							candidateId: created.id,
							ballotId: input.ballotId,
							name: created.name,
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});

				return created;
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(ballot.electionId),
				invalidateCachedBallots(ballot.electionId),
			]);

			return candidate;
		}),

	/**
	 * Update a candidate (admin only)
	 */
	updateCandidate: adminProcedure
		.input(
			z.object({
				id: z.string(),
				name: z.string().min(1, "Name is required").optional(),
				statement: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const existingCandidate = await ctx.db.candidate.findUnique({
				where: { id: input.id },
				include: {
					ballot: {
						select: {
							electionId: true,
						},
					},
				},
			});

			if (!existingCandidate) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Candidate not found",
				});
			}
			await assertElectionNotDeleted(
				ctx.db,
				existingCandidate.ballot.electionId,
			);

			const candidate = await ctx.db.$transaction(async (tx) => {
				const updated = await tx.candidate.update({
					where: { id: input.id },
					data: {
						name: input.name,
						statement: input.statement,
					},
				});

				await tx.auditLog.create({
					data: {
						electionId: existingCandidate.ballot.electionId,
						action: "candidate.updated",
						details: {
							candidateId: updated.id,
							changes: {
								name: input.name,
								statement: input.statement,
							},
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});

				return updated;
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(existingCandidate.ballot.electionId),
				invalidateCachedBallots(existingCandidate.ballot.electionId),
			]);

			return candidate;
		}),

	/**
	 * Set candidate withdrawal/disqualification status (admin only)
	 * Votes for withdrawn/disqualified candidates count for quorum only; RCV flows to next choice.
	 */
	setCandidateStatus: adminProcedure
		.input(
			z.object({
				id: z.string(),
				status: z.enum(["ACTIVE", "WITHDRAWN", "DISQUALIFIED"]),
				statusReason: z.string().trim().max(500).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const existingCandidate = await ctx.db.candidate.findUnique({
				where: { id: input.id },
				include: {
					ballot: {
						select: {
							electionId: true,
						},
					},
				},
			});

			if (!existingCandidate) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Candidate not found",
				});
			}
			await assertElectionNotDeleted(
				ctx.db,
				existingCandidate.ballot.electionId,
			);

			const candidate = await ctx.db.$transaction(async (tx) => {
				const updated = await tx.candidate.update({
					where: { id: input.id },
					data: {
						status: input.status,
						statusReason:
							input.status === "ACTIVE"
								? null
								: input.statusReason !== undefined
									? input.statusReason
									: null,
					},
				});

				await tx.auditLog.create({
					data: {
						electionId: existingCandidate.ballot.electionId,
						action: "candidate.status_updated",
						details: {
							candidateId: updated.id,
							name: updated.name,
							status: updated.status,
							statusReason: updated.statusReason,
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});

				return updated;
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(existingCandidate.ballot.electionId),
				invalidateCachedBallots(existingCandidate.ballot.electionId),
			]);

			return candidate;
		}),

	/**
	 * Delete a candidate (admin only)
	 * Prevents deletion if votes exist
	 */
	deleteCandidate: adminProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const candidate = await ctx.db.candidate.findUnique({
				where: { id: input.id },
				include: {
					ballot: {
						select: {
							electionId: true,
							election: { select: { startTime: true } },
						},
					},
				},
			});

			if (!candidate) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Candidate not found",
				});
			}
			await assertElectionNotDeleted(ctx.db, candidate.ballot.electionId);

			// Once voting has opened, a vote being submitted could still rank this
			// candidate after the check below, so withdrawal is the only option
			if (candidate.ballot.election.startTime <= new Date()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						"Candidates can't be deleted once voting has opened. Withdraw them instead.",
				});
			}

			// Check for votes that include this candidate in rankings
			const votesWithCandidate = await ctx.db.vote.findMany({
				where: {
					ballotId: candidate.ballotId,
				},
			});

			// Check if any vote includes this candidate in their rankings
			const hasVotes = votesWithCandidate.some((vote) => {
				const voteData = vote.voteData as { type: string; rankings?: string[] };
				return voteData.rankings?.includes(candidate.id) ?? false;
			});

			if (hasVotes) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Cannot delete candidate with existing votes",
				});
			}

			await ctx.db.$transaction(async (tx) => {
				await tx.candidate.delete({
					where: { id: input.id },
				});

				await tx.auditLog.create({
					data: {
						electionId: candidate.ballot.electionId,
						action: "candidate.deleted",
						details: {
							candidateId: candidate.id,
							name: candidate.name,
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(candidate.ballot.electionId),
				invalidateCachedBallots(candidate.ballot.electionId),
			]);

			return { success: true };
		}),

	/**
	 * Reorder ballots for an election
	 * Updates the order field for multiple ballots
	 */
	reorder: adminProcedure
		.input(
			z.object({
				electionId: z.string(),
				ballotOrders: z.array(
					z.object({
						id: z.string(),
						order: z.number(),
					}),
				),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertElectionNotDeleted(ctx.db, input.electionId);

			// Update all ballot orders and write the audit entry atomically. Only
			// this election's ballots may be reordered: anything else rolls the
			// whole change back, so another (possibly deleted) election's ballots
			// stay as they were.
			await ctx.db.$transaction(async (tx) => {
				for (const ballot of input.ballotOrders) {
					const { count } = await tx.ballot.updateMany({
						where: { id: ballot.id, electionId: input.electionId },
						data: { order: ballot.order },
					});
					if (count === 0) {
						throw new TRPCError({
							code: "BAD_REQUEST",
							message: "One of these ballots isn't in this election",
						});
					}
				}

				await tx.auditLog.create({
					data: {
						electionId: input.electionId,
						action: "ballots.reordered",
						details: {
							ballotCount: input.ballotOrders.length,
							userId: ctx.session.user.id,
							userEmail: ctx.session.user.email,
						},
					},
				});
			});

			// Results and voting pages cache ballot and candidate details
			await Promise.all([
				invalidateCachedResults(input.electionId),
				invalidateCachedBallots(input.electionId),
			]);

			return { success: true };
		}),
});
