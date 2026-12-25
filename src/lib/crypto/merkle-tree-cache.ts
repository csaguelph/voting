import type { MerkleTree } from "merkletreejs";

export const MERKLE_TREE_CACHE_MAX_ENTRIES = 4;
export const MERKLE_TREE_CACHE_TTL_MS = 5 * 60 * 1000;

export function merkleTreeCacheKey(
	electionId: string,
	published: { merkleRoot: string; merkleTreeVoteCount: number | null },
): string {
	return `${electionId}:${published.merkleRoot}:${published.merkleTreeVoteCount}`;
}

interface CacheEntry<T> {
	value: T;
	expiresAt: number;
}

export interface MerkleTreeCacheOptions {
	maxEntries?: number;
	ttlMs?: number;
	now?: () => number;
}

/**
 * Bounded LRU + TTL cache with in-flight promise deduplication.
 *
 * Used to avoid rebuilding ~600k SHA-256 hashes on every proof request for
 * the same published election, while capping memory usage and letting
 * concurrent requests share a single rebuild.
 */
export class MerkleTreeCache<T = MerkleTree> {
	private readonly maxEntries: number;
	private readonly ttlMs: number;
	private readonly now: () => number;
	private readonly entries = new Map<string, CacheEntry<T>>();
	private readonly inFlight = new Map<string, Promise<T>>();
	private generation = 0;

	constructor(options: MerkleTreeCacheOptions = {}) {
		this.maxEntries = options.maxEntries ?? MERKLE_TREE_CACHE_MAX_ENTRIES;
		this.ttlMs = options.ttlMs ?? MERKLE_TREE_CACHE_TTL_MS;
		this.now = options.now ?? Date.now;
	}

	get size(): number {
		return this.entries.size;
	}

	get(key: string): T | undefined {
		const entry = this.entries.get(key);
		if (!entry) {
			return undefined;
		}
		if (this.now() >= entry.expiresAt) {
			this.entries.delete(key);
			return undefined;
		}
		// Refresh LRU recency
		this.entries.delete(key);
		this.entries.set(key, entry);
		return entry.value;
	}

	set(key: string, value: T): void {
		if (this.maxEntries <= 0 || this.ttlMs <= 0) {
			return;
		}
		const currentTime = this.now();
		this.pruneExpired(currentTime);
		this.entries.delete(key);
		while (this.entries.size >= this.maxEntries) {
			const oldestKey = this.entries.keys().next().value;
			if (oldestKey === undefined) break;
			this.entries.delete(oldestKey);
		}
		this.entries.set(key, {
			value,
			expiresAt: currentTime + this.ttlMs,
		});
	}

	/**
	 * Return a cached value if fresh, join an in-flight build for the same key,
	 * or invoke `build` and cache the result only if it resolves.
	 */
	getOrBuild(key: string, build: () => Promise<T>): Promise<T> {
		const cached = this.get(key);
		if (cached !== undefined) {
			return Promise.resolve(cached);
		}

		const existing = this.inFlight.get(key);
		if (existing) {
			return existing;
		}

		const gen = this.generation;
		const promise = (async () => {
			const value = await build();
			if (this.generation === gen) {
				this.set(key, value);
			}
			return value;
		})().finally(() => {
			if (this.inFlight.get(key) === promise) {
				this.inFlight.delete(key);
			}
		});

		this.inFlight.set(key, promise);
		return promise;
	}

	clear(): void {
		this.generation += 1;
		this.entries.clear();
		this.inFlight.clear();
	}

	private pruneExpired(currentTime: number): void {
		for (const [key, entry] of this.entries) {
			if (currentTime >= entry.expiresAt) {
				this.entries.delete(key);
			}
		}
	}
}
