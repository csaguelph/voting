import type { PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import type { MerkleTree } from "merkletreejs";
import { buildMerkleTree, getMerkleRoot } from "@/lib/crypto/merkle";
import {
	MerkleTreeCache,
	merkleTreeCacheKey,
} from "@/lib/crypto/merkle-tree-cache";

export const TREE_VOTE_HASH_CHUNK_SIZE = 5_000;

export type VoteHashReader = Pick<PrismaClient, "vote">;

export const publishedTreeCache = new MerkleTreeCache<MerkleTree>();

/**
 * Vote hashes in the order an election's Merkle tree is built from. Vote
 * timestamps aren't unique, so id breaks ties; ordering by timestamp alone
 * lets the database return ties in a different order later (e.g. after a
 * table rewrite), and a rebuilt tree would no longer match the published
 * root. `limit` restricts the tree to the votes it was originally built from.
 *
 * Fetches in keyset-paginated chunks ordered by `(timestamp ASC, id ASC)` so
 * large elections (300k+ votes) stay well under Prisma's response size limits.
 */
export async function getTreeVoteHashes(
	db: VoteHashReader,
	electionId: string,
	limit?: number | null,
	chunkSize = TREE_VOTE_HASH_CHUNK_SIZE,
): Promise<string[]> {
	if (limit != null && limit <= 0) {
		return [];
	}

	const hashes: string[] = [];
	let cursor: { timestamp: Date; id: string } | null = null;

	while (true) {
		const remaining = limit != null ? limit - hashes.length : chunkSize;
		if (remaining <= 0) {
			break;
		}
		const take = Math.min(chunkSize, remaining);

		const batch: Array<{ id: string; timestamp: Date; voteHash: string }> =
			await db.vote.findMany({
				where: cursor
					? {
							electionId,
							timestamp: { gte: cursor.timestamp },
							OR: [
								{ timestamp: { gt: cursor.timestamp } },
								{ timestamp: cursor.timestamp, id: { gt: cursor.id } },
							],
						}
					: { electionId },
				select: { id: true, timestamp: true, voteHash: true },
				orderBy: [{ timestamp: "asc" }, { id: "asc" }],
				take,
			});

		for (const row of batch) {
			hashes.push(row.voteHash);
		}

		if (batch.length < take) {
			break;
		}

		const last = batch[batch.length - 1];
		if (!last) {
			break;
		}
		cursor = { timestamp: last.timestamp, id: last.id };
	}

	return hashes;
}

/**
 * Rebuild an election's published Merkle tree, reusing a bounded in-memory
 * cache across proof requests and deduplicating concurrent rebuilds.
 *
 * Refuses if the rebuilt tree no longer matches the stored root, so proofs
 * are never issued against a different root than the one that was published.
 * The cache is populated only after that root check succeeds, never during
 * `generateMerkleTree`, and is never consulted by `getTreeStats` (which checks
 * database integrity live).
 */
export async function rebuildPublishedTree(
	db: VoteHashReader,
	electionId: string,
	published: { merkleRoot: string; merkleTreeVoteCount: number | null },
	cache: MerkleTreeCache<MerkleTree> = publishedTreeCache,
): Promise<MerkleTree> {
	const key = merkleTreeCacheKey(electionId, published);
	return cache.getOrBuild(key, async () => {
		const voteHashes = await getTreeVoteHashes(
			db,
			electionId,
			published.merkleTreeVoteCount,
		);
		if (voteHashes.length === 0) {
			throw new TRPCError({
				code: "INTERNAL_SERVER_ERROR",
				message:
					"The election's votes no longer match its published Merkle root",
			});
		}
		const tree = buildMerkleTree(voteHashes);
		if (getMerkleRoot(tree) !== published.merkleRoot) {
			throw new TRPCError({
				code: "INTERNAL_SERVER_ERROR",
				message:
					"The election's votes no longer match its published Merkle root",
			});
		}
		return tree;
	});
}
