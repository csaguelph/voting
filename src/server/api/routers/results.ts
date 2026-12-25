import { Prisma, type PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { assertElectionNotDeleted, notDeleted } from "@/lib/elections/queries";
import { invalidateCachedResults } from "@/lib/results/invalidate";
import {
	getCachedElectionResults,
	invalidateElectionResults,
	setCachedElectionResults,
} from "@/lib/results/results-cache";
import type { ElectionResults } from "../../../lib/results/calculator";
import { calculateElectionResults } from "../../../lib/results/calculator";
import { fetchElectionForResults } from "../../../lib/results/fetch-election-for-results";
import {
	createSummaryReport,
	formatResultsAsCSV,
	formatResultsAsJSON,
} from "../../../lib/results/formatter";
import {
	adminProcedure,
	createTRPCRouter,
	croProcedure,
	publicProcedure,
} from "../trpc";

/**
 * Fetch an election and calculate its results from the database (uncached)
 */
async function computeElectionResults(db: PrismaClient, electionId: string) {
	const data = await fetchElectionForResults(db, electionId);
	if (!data) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Election not found",
		});
	}
	const {
		election,
		ballots,
		eligibleVotersCount,
		votedCount,
		collegeEligibleMap,
		collegeVotedMap,
	} = data;

	let settings = await db.globalSettings.findUnique({
		where: { id: "global" },
	});
	if (!settings) {
		settings = await db.globalSettings.create({
			data: {
				id: "global",
				executiveQuorum: 10,
				directorQuorum: 10,
				referendumQuorum: 20,
			},
		});
	}

	const results = calculateElectionResults(
		election,
		ballots,
		eligibleVotersCount,
		votedCount,
		{
			executiveQuorum: settings.executiveQuorum,
			directorQuorum: settings.directorQuorum,
			referendumQuorum: settings.referendumQuorum,
		},
		collegeEligibleMap,
		collegeVotedMap,
	);
	return { election, results };
}

type ComputedElectionResults = Awaited<
	ReturnType<typeof computeElectionResults>
>;

type CachedResultsPayload = ElectionResults & {
	startTime: Date;
	endTime: Date;
	// Deleted elections' results are kept, but only admins see them
	isDeleted: boolean;
};

function buildCachedResultsPayload(
	election: ComputedElectionResults["election"],
	results: ElectionResults,
): CachedResultsPayload {
	return {
		...results,
		startTime: election.startTime,
		endTime: election.endTime,
		isDeleted: election.deletedAt !== null,
	};
}

type InFlightComputation = {
	promise: Promise<ComputedElectionResults>;
	cacheWriteStarted: boolean;
};

/**
 * Coalesce concurrent cache-miss computations for the same (electionId, cacheVersion)
 * so a burst of visitors shares a single DB calculation instead of stampeding Postgres.
 * Keyed by version so requests observing a newer version (e.g. after a disqualification
 * bumps the version) never share an in-flight computation started under an older version.
 */
const inFlightComputations = new Map<string, InFlightComputation>();

function computeElectionResultsSingleFlight(
	db: PrismaClient,
	electionId: string,
	cacheVersion: string | null,
): InFlightComputation {
	if (cacheVersion === null) {
		return {
			promise: computeElectionResults(db, electionId),
			cacheWriteStarted: false,
		};
	}

	const key = `${electionId}:${cacheVersion}`;
	const existing = inFlightComputations.get(key);
	if (existing) {
		return existing;
	}

	const entry: InFlightComputation = {
		promise: computeElectionResults(db, electionId).finally(() => {
			if (inFlightComputations.get(key) === entry) {
				inFlightComputations.delete(key);
			}
		}),
		cacheWriteStarted: false,
	};
	inFlightComputations.set(key, entry);
	return entry;
}

export const resultsRouter = createTRPCRouter({
	/**
	 * Get election results
	 * Admin can always see results, public can only see published results
	 */
	getElectionResults: publicProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const session = await ctx.getSession();
			const isAdmin =
				session?.user.role === "ADMIN" || session?.user.role === "CRO";
			// Only the CRO records draws by lot (see recordTieBreakDraw)
			const canDecideTies = session?.user.role === "CRO";

			let cached: CachedResultsPayload | null = null;
			// Cache version seen before reading the database; results computed
			// below are cached under it (see results-cache.ts)
			let cacheVersion: string | null = null;
			try {
				const read = await getCachedElectionResults<CachedResultsPayload>(
					input.electionId,
				);
				cached = read.value;
				cacheVersion = read.version;
			} catch (err) {
				console.error("[results-cache] getCachedElectionResults failed:", err);
			}
			if (cached) {
				// The cache is cleared on a best-effort basis, so it can hold
				// results from before the election was deleted. Ask the database
				// whether the public may still see them (PK lookup).
				if (!isAdmin) {
					const election = await ctx.db.election.findUnique({
						where: { id: input.electionId },
						select: { deletedAt: true },
					});
					if (!election || election.deletedAt !== null) {
						throw new TRPCError({
							code: "NOT_FOUND",
							message: "Election not found",
						});
					}
				}
				const canView = isAdmin || cached.isPublished;
				if (!canView) {
					throw new TRPCError({
						code: "FORBIDDEN",
						message: "Results are not yet published",
					});
				}
				return { ...cached, isAdmin, canDecideTies };
			}

			// Cache miss or Redis error: single-flight DB fetch and compute per cache version
			const computation = computeElectionResultsSingleFlight(
				ctx.db,
				input.electionId,
				cacheVersion,
			);
			const { election, results } = await computation.promise;
			if (election.deletedAt && !isAdmin) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}
			const canView = isAdmin || election.isPublished;
			if (!canView) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Results are not yet published",
				});
			}

			const payload = buildCachedResultsPayload(election, results);
			if (cacheVersion !== null && !computation.cacheWriteStarted) {
				computation.cacheWriteStarted = true;
				try {
					await setCachedElectionResults(
						input.electionId,
						cacheVersion,
						payload,
						{
							isFinalized: election.isFinalized,
							isPublished: election.isPublished,
						},
					);
				} catch (err) {
					console.error(
						"[results-cache] setCachedElectionResults failed:",
						err,
					);
				}
			}

			return { ...payload, isAdmin, canDecideTies };
		}),

	/**
	 * Get results status (without full results)
	 */
	getResultsStatus: publicProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const election = await ctx.db.election.findFirst({
				where: { id: input.electionId, ...notDeleted },
				select: {
					id: true,
					name: true,
					isFinalized: true,
					finalizedAt: true,
					isPublished: true,
					publishedAt: true,
					endTime: true,
				},
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			return election;
		}),

	/**
	 * Finalize results (admin only)
	 * Locks results and prevents further changes
	 */
	finalizeResults: adminProcedure
		.input(z.object({ electionId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const election = await ctx.db.election.findFirst({
				where: { id: input.electionId, ...notDeleted },
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			if (election.isFinalized) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Results are already finalized",
				});
			}

			// Check if election has ended
			if (new Date() < election.endTime) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Cannot finalize results before election ends",
				});
			}

			// Every tie must be decided before results are final
			const { results } = await computeElectionResults(
				ctx.db,
				input.electionId,
			);
			const tied = results.ballots.find((b) => b.pendingTieBreak);
			if (tied) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: `The tie on "${tied.ballotTitle}" must be decided by lot before results can be finalized`,
				});
			}

			// Finalize the election
			const updated = await ctx.db.election.update({
				where: { id: input.electionId },
				data: {
					isFinalized: true,
					finalizedAt: new Date(),
				},
			});

			try {
				await invalidateElectionResults(input.electionId);
			} catch (err) {
				console.error("[results-cache] invalidateElectionResults failed:", err);
			}

			// Create audit log
			await ctx.db.auditLog.create({
				data: {
					electionId: input.electionId,
					action: "results.finalized",
					details: {
						finalizedBy: ctx.session.user.email,
						finalizedAt: updated.finalizedAt,
					},
				},
			});

			return updated;
		}),

	/**
	 * Publish results (admin only)
	 * Makes results visible to the public
	 */
	publishResults: adminProcedure
		.input(z.object({ electionId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const election = await ctx.db.election.findFirst({
				where: { id: input.electionId, ...notDeleted },
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			if (!election.isFinalized) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Results must be finalized before publishing",
				});
			}

			if (election.isPublished) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Results are already published",
				});
			}

			// Publish the results and write the audit entry together or not at
			// all, so the cache is always cleared once results are published
			const updated = await ctx.db.$transaction(async (tx) => {
				const published = await tx.election.update({
					where: { id: input.electionId },
					data: {
						isPublished: true,
						publishedAt: new Date(),
					},
				});
				await tx.auditLog.create({
					data: {
						electionId: input.electionId,
						action: "results.published",
						details: {
							publishedBy: ctx.session.user.email,
							publishedAt: published.publishedAt,
						},
					},
				});
				return published;
			});

			let invalidated = false;
			try {
				await invalidateElectionResults(input.electionId);
				invalidated = true;
			} catch (err) {
				console.error("[results-cache] invalidateElectionResults failed:", err);
			}

			// Pre-warm the cache under the freshly bumped version so the first wave
			// of public visitors hits Redis instead of computing from Postgres.
			if (invalidated) {
				try {
					const read = await getCachedElectionResults<CachedResultsPayload>(
						input.electionId,
					);
					if (read.value === null) {
						const computation = computeElectionResultsSingleFlight(
							ctx.db,
							input.electionId,
							read.version,
						);
						const { election: freshElection, results } =
							await computation.promise;
						if (!computation.cacheWriteStarted) {
							computation.cacheWriteStarted = true;
							await setCachedElectionResults(
								input.electionId,
								read.version,
								buildCachedResultsPayload(freshElection, results),
								{
									isFinalized: true,
									isPublished: true,
								},
							);
						}
					}
				} catch (err) {
					console.error("[results-cache] pre-warm on publish failed:", err);
				}
			}

			return updated;
		}),

	/**
	 * Unpublish results (admin only)
	 * Hides results from public view
	 */
	unpublishResults: adminProcedure
		.input(z.object({ electionId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const election = await ctx.db.election.findFirst({
				where: { id: input.electionId, ...notDeleted },
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			if (!election.isPublished) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Results are not published",
				});
			}

			// Unpublish the results
			const updated = await ctx.db.election.update({
				where: { id: input.electionId },
				data: {
					isPublished: false,
					publishedAt: null,
				},
			});

			try {
				await invalidateElectionResults(input.electionId);
			} catch (err) {
				console.error("[results-cache] invalidateElectionResults failed:", err);
			}

			// Create audit log
			await ctx.db.auditLog.create({
				data: {
					electionId: input.electionId,
					action: "results.unpublished",
					details: {
						unpublishedBy: ctx.session.user.email,
						unpublishedAt: new Date(),
					},
				},
			});

			return updated;
		}),

	/**
	 * Export results as CSV (admin only)
	 */
	/**
	 * Record the outcome of a draw by lot for a tie that no count separates
	 * (Australian rule). CRO only, after voting closes and before finalizing.
	 * The tie itself is worked out on the server from the current results.
	 */
	recordTieBreakDraw: croProcedure
		.input(
			z.object({
				electionId: z.string(),
				ballotId: z.string(),
				selectedCandidateIds: z.array(z.string()).min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await assertElectionNotDeleted(ctx.db, input.electionId);

			const { election, results } = await computeElectionResults(
				ctx.db,
				input.electionId,
			);
			if (election.endTime > new Date()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Ties can only be decided by lot once voting has closed",
				});
			}
			if (election.isFinalized) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Results are already finalized",
				});
			}

			const ballot = results.ballots.find((b) => b.ballotId === input.ballotId);
			if (!ballot) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Ballot not found in this election",
				});
			}
			const pending = ballot.pendingTieBreak;
			if (!pending) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "This ballot has no tie waiting to be decided by lot",
				});
			}
			const selected = [...new Set(input.selectedCandidateIds)];
			if (
				selected.length !== pending.select ||
				!selected.every((id) => pending.candidateIds.includes(id))
			) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: `Choose ${pending.select} of the tied candidates`,
				});
			}

			// The draw and its audit entry are saved together or not at all
			try {
				await ctx.db.$transaction(async (tx) => {
					await tx.tieBreakDraw.create({
						data: {
							ballotId: input.ballotId,
							kind: pending.kind,
							round: pending.round,
							candidateIds: pending.candidateIds,
							selectedCandidateIds: selected,
							decidedById: ctx.session.user.id,
							decidedByEmail: ctx.session.user.email,
						},
					});
					await tx.auditLog.create({
						data: {
							electionId: input.electionId,
							action: "results.tie_break_drawn",
							details: {
								ballotId: input.ballotId,
								ballotTitle: ballot.ballotTitle,
								kind: pending.kind,
								round: pending.round,
								candidateIds: pending.candidateIds,
								selectedCandidateIds: selected,
								drawnBy: ctx.session.user.email,
							},
						},
					});
				});
			} catch (error) {
				if (
					error instanceof Prisma.PrismaClientKnownRequestError &&
					error.code === "P2002"
				) {
					throw new TRPCError({
						code: "CONFLICT",
						message: "This tie has already been decided",
					});
				}
				throw error;
			}
			await invalidateCachedResults(input.electionId);

			const { results: updated } = await computeElectionResults(
				ctx.db,
				input.electionId,
			);
			return updated.ballots.find((b) => b.ballotId === input.ballotId);
		}),

	exportResultsCSV: adminProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const { election, results } = await computeElectionResults(
				ctx.db,
				input.electionId,
			);

			// Format as CSV
			const csv = formatResultsAsCSV(results);

			// Create audit log
			await ctx.db.auditLog.create({
				data: {
					electionId: input.electionId,
					action: "results.exported",
					details: {
						exportedBy: ctx.session.user.email,
						format: "csv",
						exportedAt: new Date(),
					},
				},
			});

			return {
				csv,
				filename: `election-results-${election.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().split("T")[0]}.csv`,
			};
		}),

	/**
	 * Export results as JSON (admin only)
	 */
	exportResultsJSON: adminProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const { election, results } = await computeElectionResults(
				ctx.db,
				input.electionId,
			);

			// Format as JSON
			const json = formatResultsAsJSON(results);

			// Create audit log
			await ctx.db.auditLog.create({
				data: {
					electionId: input.electionId,
					action: "results.exported",
					details: {
						exportedBy: ctx.session.user.email,
						format: "json",
						exportedAt: new Date(),
					},
				},
			});

			return {
				json,
				filename: `election-results-${election.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().split("T")[0]}.json`,
			};
		}),

	/**
	 * Generate summary report (admin only)
	 */
	generateSummaryReport: adminProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const { election, results } = await computeElectionResults(
				ctx.db,
				input.electionId,
			);

			// Generate summary report
			const report = createSummaryReport(results);

			return {
				report,
				filename: `election-summary-${election.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().split("T")[0]}.txt`,
			};
		}),
});
