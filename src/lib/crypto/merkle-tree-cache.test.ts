import { describe, expect, it, vi } from "vitest";
import { MerkleTreeCache, merkleTreeCacheKey } from "./merkle-tree-cache";

describe("merkleTreeCacheKey", () => {
	it("distinguishes electionId, merkleRoot, and merkleTreeVoteCount", () => {
		const base = merkleTreeCacheKey("e1", {
			merkleRoot: "root-a",
			merkleTreeVoteCount: 100,
		});
		expect(base).toBe("e1:root-a:100");
		expect(
			merkleTreeCacheKey("e2", {
				merkleRoot: "root-a",
				merkleTreeVoteCount: 100,
			}),
		).not.toBe(base);
		expect(
			merkleTreeCacheKey("e1", {
				merkleRoot: "root-b",
				merkleTreeVoteCount: 100,
			}),
		).not.toBe(base);
		expect(
			merkleTreeCacheKey("e1", {
				merkleRoot: "root-a",
				merkleTreeVoteCount: null,
			}),
		).not.toBe(base);
	});
});

describe("MerkleTreeCache", () => {
	it("reuses a cached value until TTL expires", async () => {
		let now = 1_000;
		const cache = new MerkleTreeCache<string>({
			maxEntries: 4,
			ttlMs: 5_000,
			now: () => now,
		});
		const build = vi.fn(async () => `tree@${now}`);

		expect(await cache.getOrBuild("k1", build)).toBe("tree@1000");
		now = 5_999;
		expect(await cache.getOrBuild("k1", build)).toBe("tree@1000");
		expect(build).toHaveBeenCalledTimes(1);

		// At exact expiration, rebuilds
		now = 6_000;
		expect(await cache.getOrBuild("k1", build)).toBe("tree@6000");
		expect(build).toHaveBeenCalledTimes(2);
	});

	it("evicts the least-recently-used entry when exceeding maxEntries", async () => {
		const cache = new MerkleTreeCache<string>({ maxEntries: 2, ttlMs: 60_000 });
		const buildA = vi.fn(async () => "A");
		const buildB = vi.fn(async () => "B");
		const buildC = vi.fn(async () => "C");

		await cache.getOrBuild("a", buildA);
		await cache.getOrBuild("b", buildB);
		// Touch "a" so "b" becomes least recently used
		expect(await cache.getOrBuild("a", buildA)).toBe("A");
		await cache.getOrBuild("c", buildC);

		expect(cache.size).toBe(2);
		// "a" is still cached
		expect(await cache.getOrBuild("a", buildA)).toBe("A");
		expect(buildA).toHaveBeenCalledTimes(1);
		// "b" was evicted and must be rebuilt
		expect(await cache.getOrBuild("b", buildB)).toBe("B");
		expect(buildB).toHaveBeenCalledTimes(2);
	});

	it("deduplicates concurrent in-flight builds for the same key", async () => {
		const cache = new MerkleTreeCache<string>();
		let resolveBuild!: (value: string) => void;
		const build = vi.fn(
			() =>
				new Promise<string>((resolve) => {
					resolveBuild = resolve;
				}),
		);

		const p1 = cache.getOrBuild("k1", build);
		const p2 = cache.getOrBuild("k1", build);
		const p3 = cache.getOrBuild("k1", build);

		expect(build).toHaveBeenCalledTimes(1);
		resolveBuild("shared-tree");
		expect(await Promise.all([p1, p2, p3])).toEqual([
			"shared-tree",
			"shared-tree",
			"shared-tree",
		]);
		// Subsequent call hits the cache
		expect(await cache.getOrBuild("k1", build)).toBe("shared-tree");
		expect(build).toHaveBeenCalledTimes(1);
	});

	it("does not cache failed builds and allows subsequent retries", async () => {
		const cache = new MerkleTreeCache<string>();
		const failing = vi.fn(async () => {
			throw new Error("root mismatch");
		});

		await expect(cache.getOrBuild("k1", failing)).rejects.toThrow(
			"root mismatch",
		);
		expect(cache.size).toBe(0);

		const succeeding = vi.fn(async () => "recovered");
		expect(await cache.getOrBuild("k1", succeeding)).toBe("recovered");
		expect(succeeding).toHaveBeenCalledTimes(1);
	});

	it("ignores stale in-flight completions after clear()", async () => {
		const cache = new MerkleTreeCache<string>();
		let resolveBuild!: (value: string) => void;
		const first = cache.getOrBuild(
			"k1",
			() =>
				new Promise<string>((resolve) => {
					resolveBuild = resolve;
				}),
		);

		cache.clear();
		resolveBuild("stale");
		expect(await first).toBe("stale");
		expect(cache.size).toBe(0);
	});
});
