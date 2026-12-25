import type { Prisma } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
	batchGenerateMerkleProofs,
	buildMerkleTree,
	generateElectionMerkleTree,
	generateMerkleProof,
	getMerkleTreeStats,
	type MerkleProofData,
	verifyMerkleProof,
} from "@/lib/crypto/merkle";
import { notDeleted } from "@/lib/elections/queries";
import {
	getTreeVoteHashes,
	rebuildPublishedTree,
} from "@/server/api/routers/proof-tree";
import {
	adminProcedure,
	createTRPCRouter,
	publicProcedure,
} from "@/server/api/trpc";

/**
 * Proof router
 * Handles Merkle tree generation and proof verification
 * for cryptographic vote inclusion verification
 */
export const proofRouter = createTRPCRouter({
	/**
	 * Generate Merkle tree for an election (Admin only)
	 * Creates a Merkle tree from all votes and stores the root in the database
	 */
	generateMerkleTree: adminProcedure
		.input(z.object({ electionId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			// Get the election
			const election = await ctx.db.election.findFirst({
				where: { id: input.electionId, ...notDeleted },
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			// A root published mid-election would leave out every later vote
			if (election.endTime > new Date()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						"The Merkle tree can only be generated once voting has closed",
				});
			}

			// Lock the election row before reading votes. castVotes holds a share
			// lock on it while recording, so this waits for votes already in
			// progress, and any that arrive afterwards see the published root and
			// are refused.
			const publishTree = async (tx: Prisma.TransactionClient) => {
				const [locked] = await tx.$queryRaw<{ merkleRoot: string | null }[]>`
					SELECT "merkleRoot" FROM elections
					WHERE id = ${input.electionId}
					FOR UPDATE`;

				if (locked?.merkleRoot) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message:
							"Merkle tree already generated for this election. Cannot regenerate to maintain integrity.",
					});
				}

				const voteHashes = await getTreeVoteHashes(tx, input.electionId);
				if (voteHashes.length === 0) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Cannot generate Merkle tree for election with no votes",
					});
				}

				const { root, totalVotes, treeDepth } =
					generateElectionMerkleTree(voteHashes);
				const updatedElection = await tx.election.update({
					where: { id: input.electionId },
					data: {
						merkleRoot: root,
						merkleTreeGeneratedAt: new Date(),
						merkleTreeVoteCount: totalVotes,
					},
				});

				return {
					root,
					totalVotes,
					treeDepth,
					generatedAt: updatedElection.merkleTreeGeneratedAt,
				};
			};
			// Reading and hashing every vote of a large election can take longer
			// than Prisma's default limit of 5 seconds
			const published = await ctx.db.$transaction(publishTree, {
				timeout: 60_000,
			});

			await ctx.db.auditLog.create({
				data: {
					electionId: input.electionId,
					action: "merkle_tree.generated",
					details: {
						merkleRoot: published.root,
						voteCount: published.totalVotes,
						treeDepth: published.treeDepth,
						generatedBy: ctx.session.user.email,
						timestamp: new Date().toISOString(),
					},
				},
			});

			return {
				success: true,
				merkleRoot: published.root,
				voteCount: published.totalVotes,
				treeDepth: published.treeDepth,
				generatedAt: published.generatedAt,
			};
		}),

	/**
	 * Get recent elections with Merkle trees (Public)
	 */
	getRecentElections: publicProcedure.query(async ({ ctx }) => {
		const oneYearAgo = new Date();
		oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

		const elections = await ctx.db.election.findMany({
			where: {
				...notDeleted,
				endTime: {
					gte: oneYearAgo,
				},
				merkleRoot: {
					not: null,
				},
			},
			select: {
				id: true,
				name: true,
				startTime: true,
				endTime: true,
				merkleRoot: true,
				merkleTreeGeneratedAt: true,
				merkleTreeVoteCount: true,
			},
			orderBy: {
				endTime: "desc",
			},
		});

		return elections.map((election) => ({
			id: election.id,
			name: election.name,
			startTime: election.startTime,
			endTime: election.endTime,
			hasMerkleTree: true,
			merkleTreeGeneratedAt: election.merkleTreeGeneratedAt,
			voteCount: election.merkleTreeVoteCount,
		}));
	}),

	/**
	 * Get Merkle tree information for an election (Public)
	 */
	getMerkleTreeInfo: publicProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const election = await ctx.db.election.findUnique({
				where: { id: input.electionId },
				select: {
					id: true,
					name: true,
					merkleRoot: true,
					merkleTreeGeneratedAt: true,
					merkleTreeVoteCount: true,
					isFinalized: true,
					finalizedAt: true,
				},
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			return {
				electionId: election.id,
				electionName: election.name,
				hasMerkleTree: !!election.merkleRoot,
				merkleRoot: election.merkleRoot,
				generatedAt: election.merkleTreeGeneratedAt,
				voteCount: election.merkleTreeVoteCount,
				isFinalized: election.isFinalized,
				finalizedAt: election.finalizedAt,
			};
		}),

	/**
	 * Generate proof for a specific vote hash (Public)
	 * Anyone can generate a proof for any vote hash
	 */
	generateProof: publicProcedure
		.input(z.object({ electionId: z.string(), voteHash: z.string() }))
		.query(async ({ ctx, input }) => {
			// Get election and verify Merkle tree exists
			const election = await ctx.db.election.findUnique({
				where: { id: input.electionId },
				select: { merkleRoot: true, merkleTreeVoteCount: true },
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			if (!election.merkleRoot) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Merkle tree not yet generated for this election",
				});
			}

			// Verify the vote hash exists
			const vote = await ctx.db.vote.findUnique({
				where: { voteHash: input.voteHash },
				select: {
					id: true,
					voteHash: true,
					electionId: true,
					timestamp: true,
				},
			});

			if (!vote) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Vote hash not found",
				});
			}

			if (vote.electionId !== input.electionId) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Vote hash does not belong to this election",
				});
			}

			const tree = await rebuildPublishedTree(ctx.db, input.electionId, {
				merkleRoot: election.merkleRoot,
				merkleTreeVoteCount: election.merkleTreeVoteCount,
			});
			const proof = generateMerkleProof(tree, input.voteHash);

			if (!proof) {
				// Cast after the tree was generated (e.g. a deadline extension)
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "This vote isn't included in the election's Merkle tree",
				});
			}

			return {
				proof,
				voteTimestamp: vote.timestamp,
				electionId: input.electionId,
			};
		}),

	/**
	 * Batch generate proofs for multiple vote hashes (Public)
	 */
	batchGenerateProofs: publicProcedure
		.input(
			z.object({
				electionId: z.string(),
				voteHashes: z.array(z.string()).max(100),
			}),
		)
		.query(async ({ ctx, input }) => {
			// Get election and verify Merkle tree exists
			const election = await ctx.db.election.findUnique({
				where: { id: input.electionId },
				select: { merkleRoot: true, merkleTreeVoteCount: true },
			});

			if (!election) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Election not found",
				});
			}

			if (!election.merkleRoot) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Merkle tree not yet generated for this election",
				});
			}

			const tree = await rebuildPublishedTree(ctx.db, input.electionId, {
				merkleRoot: election.merkleRoot,
				merkleTreeVoteCount: election.merkleTreeVoteCount,
			});

			// Generate proofs for requested hashes
			const proofs = batchGenerateMerkleProofs(tree, input.voteHashes);

			// Match proofs with timestamps
			const requestedVotes = await ctx.db.vote.findMany({
				where: {
					electionId: input.electionId,
					voteHash: { in: input.voteHashes },
				},
				select: { voteHash: true, timestamp: true },
			});
			const results = proofs.map((proof, index) => {
				const hash = input.voteHashes[index];
				const vote = requestedVotes.find((v) => v.voteHash === hash);
				return {
					voteHash: hash,
					proof,
					timestamp: vote?.timestamp,
					found: !!proof,
				};
			});

			return {
				electionId: input.electionId,
				total: results.length,
				found: results.filter((r) => r.found).length,
				notFound: results.filter((r) => !r.found).length,
				results,
			};
		}),

	/**
	 * Verify a Merkle proof (Public)
	 */
	verifyProof: publicProcedure
		.input(
			z.object({
				proof: z.object({
					leaf: z.string(),
					proof: z.array(z.string()),
					root: z.string(),
					position: z.enum(["left", "right"]),
					positions: z.array(z.number()),
				}),
			}),
		)
		.query(async ({ input }) => {
			try {
				const isValid = verifyMerkleProof(input.proof as MerkleProofData);

				return {
					valid: isValid,
					message: isValid
						? "Proof is valid - vote was included in the Merkle tree"
						: "Proof is invalid - vote may not have been included",
				};
			} catch (error) {
				console.error("Error verifying Merkle proof:", error);
				return {
					valid: false,
					message: "Error verifying proof",
				};
			}
		}),

	/**
	 * Get Merkle tree statistics (Public)
	 */
	getTreeStats: publicProcedure
		.input(z.object({ electionId: z.string() }))
		.query(async ({ ctx, input }) => {
			const election = await ctx.db.election.findUnique({
				where: { id: input.electionId },
				select: {
					merkleRoot: true,
					merkleTreeVoteCount: true,
					merkleTreeGeneratedAt: true,
				},
			});

			if (!election?.merkleRoot) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Merkle tree not found for this election",
				});
			}

			// Rebuild the tree from the votes it was generated from, to compare roots
			const tree = buildMerkleTree(
				await getTreeVoteHashes(
					ctx.db,
					input.electionId,
					election.merkleTreeVoteCount,
				),
			);
			const stats = getMerkleTreeStats(tree);

			return {
				...stats,
				storedRoot: election.merkleRoot,
				voteCount: election.merkleTreeVoteCount,
				generatedAt: election.merkleTreeGeneratedAt,
				rootMatches: stats.root === election.merkleRoot,
			};
		}),
});
