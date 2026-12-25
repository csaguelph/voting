import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { describe, expect, it, vi } from "vitest";
import { buildMerkleTree, getMerkleRoot } from "@/lib/crypto/merkle";
import { MerkleTreeCache } from "@/lib/crypto/merkle-tree-cache";
import {
	getTreeVoteHashes,
	rebuildPublishedTree,
	type VoteHashReader,
} from "./proof-tree";

interface FakeVoteRow {
	id: string;
	electionId: string;
	timestamp: Date;
	voteHash: string;
}

const makeHash = (label: string) =>
	createHash("sha256").update(label).digest("hex");

/**
 * In-memory simulation of Prisma's `vote.findMany` supporting the exact
 * keyset filter + `(timestamp ASC, id ASC)` ordering used by `getTreeVoteHashes`.
 */
function createFakeDb(rows: FakeVoteRow[]) {
	const findMany = vi.fn(
		async (args: {
			where: {
				electionId: string;
				timestamp?: { gte?: Date };
				OR?: Array<
					{ timestamp: { gt: Date } } | { timestamp: Date; id: { gt: string } }
				>;
			};
			orderBy: Array<{ timestamp?: "asc"; id?: "asc" }>;
			take?: number;
		}) => {
			let filtered = rows.filter((r) => r.electionId === args.where.electionId);

			const gte = args.where.timestamp?.gte;
			if (gte) {
				filtered = filtered.filter(
					(r) => r.timestamp.getTime() >= gte.getTime(),
				);
			}

			if (args.where.OR) {
				filtered = filtered.filter((r) =>
					args.where.OR?.some((branch) => {
						if ("id" in branch) {
							return (
								r.timestamp.getTime() === branch.timestamp.getTime() &&
								r.id > branch.id.gt
							);
						}
						return r.timestamp.getTime() > branch.timestamp.gt.getTime();
					}),
				);
			}

			filtered.sort((a, b) => {
				const timeDiff = a.timestamp.getTime() - b.timestamp.getTime();
				if (timeDiff !== 0) return timeDiff;
				return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
			});

			const sliced =
				args.take !== undefined ? filtered.slice(0, args.take) : filtered;
			return sliced.map((r) => ({
				id: r.id,
				timestamp: r.timestamp,
				voteHash: r.voteHash,
			}));
		},
	);

	return {
		db: { vote: { findMany } } as unknown as VoteHashReader,
		findMany,
	};
}

describe("getTreeVoteHashes", () => {
	it("paginates across multiple chunks preserving (timestamp ASC, id ASC) order with timestamp ties", async () => {
		const t1 = new Date("2026-03-01T15:00:00.000Z");
		const t2 = new Date("2026-03-01T15:00:01.000Z");
		const t3 = new Date("2026-03-01T15:00:02.000Z");

		// Stored intentionally out of order, with ties spanning chunk boundaries
		const rows: FakeVoteRow[] = [
			{ id: "v05", electionId: "e1", timestamp: t1, voteHash: makeHash("5") },
			{ id: "v02", electionId: "e1", timestamp: t1, voteHash: makeHash("2") },
			{ id: "v07", electionId: "e1", timestamp: t2, voteHash: makeHash("7") },
			{ id: "v01", electionId: "e1", timestamp: t1, voteHash: makeHash("1") },
			{ id: "v04", electionId: "e1", timestamp: t1, voteHash: makeHash("4") },
			{ id: "v06", electionId: "e1", timestamp: t2, voteHash: makeHash("6") },
			{ id: "v03", electionId: "e1", timestamp: t1, voteHash: makeHash("3") },
			{ id: "v08", electionId: "e1", timestamp: t3, voteHash: makeHash("8") },
			// Different election should be ignored
			{
				id: "v00",
				electionId: "other",
				timestamp: t1,
				voteHash: makeHash("x"),
			},
		];

		const { db, findMany } = createFakeDb(rows);
		const result = await getTreeVoteHashes(db, "e1", null, 3);

		expect(result).toEqual([
			makeHash("1"),
			makeHash("2"),
			makeHash("3"),
			makeHash("4"),
			makeHash("5"),
			makeHash("6"),
			makeHash("7"),
			makeHash("8"),
		]);
		// 8 rows with chunkSize=3 -> 3 queries (3, 3, 2)
		expect(findMany).toHaveBeenCalledTimes(3);
	});

	it("handles all rows sharing the exact same timestamp across chunks", async () => {
		const sameTime = new Date("2026-03-01T15:00:00.000Z");
		const rows: FakeVoteRow[] = Array.from({ length: 10 }, (_, i) => ({
			id: `v${String(i).padStart(2, "0")}`,
			electionId: "e1",
			timestamp: sameTime,
			voteHash: makeHash(`same-${i}`),
		}));

		const { db, findMany } = createFakeDb(rows);
		const result = await getTreeVoteHashes(db, "e1", undefined, 4);

		expect(result).toEqual(rows.map((r) => r.voteHash));
		expect(findMany).toHaveBeenCalledTimes(3);
	});

	it("stops immediately once limit is reached without an extra query", async () => {
		const t = new Date("2026-03-01T15:00:00.000Z");
		const rows: FakeVoteRow[] = Array.from({ length: 10 }, (_, i) => ({
			id: `v${String(i).padStart(2, "0")}`,
			electionId: "e1",
			timestamp: new Date(t.getTime() + i),
			voteHash: makeHash(`lim-${i}`),
		}));

		const { db, findMany } = createFakeDb(rows);
		// Exact multiple of chunkSize
		const exact = await getTreeVoteHashes(db, "e1", 6, 3);
		expect(exact).toEqual(rows.slice(0, 6).map((r) => r.voteHash));
		expect(findMany).toHaveBeenCalledTimes(2);

		findMany.mockClear();
		// Non-multiple of chunkSize
		const partial = await getTreeVoteHashes(db, "e1", 5, 3);
		expect(partial).toEqual(rows.slice(0, 5).map((r) => r.voteHash));
		expect(findMany).toHaveBeenCalledTimes(2);
		expect(findMany.mock.calls[1]?.[0]?.take).toBe(2);
	});

	it("returns [] without querying when limit is 0", async () => {
		const { db, findMany } = createFakeDb([]);
		expect(await getTreeVoteHashes(db, "e1", 0, 3)).toEqual([]);
		expect(findMany).not.toHaveBeenCalled();
	});
});

describe("rebuildPublishedTree", () => {
	const t = new Date("2026-03-01T15:00:00.000Z");
	const makeRows = (hashes: string[]): FakeVoteRow[] =>
		hashes.map((voteHash, i) => ({
			id: `v${String(i).padStart(2, "0")}`,
			electionId: "e1",
			timestamp: new Date(t.getTime() + i),
			voteHash,
		}));

	it("caches a verified tree and reuses it on subsequent calls", async () => {
		const voteHashes = [makeHash("a"), makeHash("b"), makeHash("c")];
		const merkleRoot = getMerkleRoot(buildMerkleTree(voteHashes));
		const { db, findMany } = createFakeDb(makeRows(voteHashes));
		const cache = new MerkleTreeCache();

		const first = await rebuildPublishedTree(
			db,
			"e1",
			{ merkleRoot, merkleTreeVoteCount: 3 },
			cache,
		);
		const second = await rebuildPublishedTree(
			db,
			"e1",
			{ merkleRoot, merkleTreeVoteCount: 3 },
			cache,
		);

		expect(first).toBe(second);
		expect(getMerkleRoot(first)).toBe(merkleRoot);
		expect(findMany).toHaveBeenCalledTimes(1);
		expect(cache.size).toBe(1);
	});

	it("deduplicates concurrent rebuilds for the same election", async () => {
		const voteHashes = [makeHash("a"), makeHash("b"), makeHash("c")];
		const merkleRoot = getMerkleRoot(buildMerkleTree(voteHashes));
		const { db, findMany } = createFakeDb(makeRows(voteHashes));
		const cache = new MerkleTreeCache();

		const [t1, t2, t3] = await Promise.all([
			rebuildPublishedTree(
				db,
				"e1",
				{ merkleRoot, merkleTreeVoteCount: 3 },
				cache,
			),
			rebuildPublishedTree(
				db,
				"e1",
				{ merkleRoot, merkleTreeVoteCount: 3 },
				cache,
			),
			rebuildPublishedTree(
				db,
				"e1",
				{ merkleRoot, merkleTreeVoteCount: 3 },
				cache,
			),
		]);

		expect(t1).toBe(t2);
		expect(t2).toBe(t3);
		expect(findMany).toHaveBeenCalledTimes(1);
	});

	it("refuses tampered votes and never caches a mismatched tree", async () => {
		const original = [makeHash("a"), makeHash("b"), makeHash("c")];
		const merkleRoot = getMerkleRoot(buildMerkleTree(original));
		const tampered = [makeHash("a"), makeHash("b"), makeHash("e")];
		const { db, findMany } = createFakeDb(makeRows(tampered));
		const cache = new MerkleTreeCache();

		const err = await rebuildPublishedTree(
			db,
			"e1",
			{ merkleRoot, merkleTreeVoteCount: 3 },
			cache,
		).catch((e: unknown) => e);

		expect(err).toBeInstanceOf(TRPCError);
		expect((err as TRPCError).message).toMatch(/published Merkle root/);
		expect(cache.size).toBe(0);
		expect(findMany).toHaveBeenCalledTimes(1);
	});

	it("refuses when all votes are missing without caching", async () => {
		const { db } = createFakeDb([]);
		const cache = new MerkleTreeCache();

		const err = await rebuildPublishedTree(
			db,
			"e1",
			{ merkleRoot: makeHash("expected"), merkleTreeVoteCount: 3 },
			cache,
		).catch((e: unknown) => e);

		expect(err).toBeInstanceOf(TRPCError);
		expect((err as TRPCError).message).toMatch(/published Merkle root/);
		expect(cache.size).toBe(0);
	});
});
