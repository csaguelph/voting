/**
 * Server-side cache for an election's ballots and candidates (Upstash Redis).
 * Avoids re-fetching the same ballots, candidates, and candidate statements
 * from Postgres on every voter page load. For display only: submitted votes are
 * checked against Postgres.
 *
 * Entries are versioned. Invalidating bumps a version number instead of
 * deleting the entry, and ballots are written under the version that was
 * current when the request started. A request that read the database before
 * an admin edit but finishes after its invalidation therefore writes to a key
 * that nothing reads any more, instead of putting stale ballots back in the
 * cache.
 */

import { Redis } from "@upstash/redis";
import superjson from "superjson";

import { env } from "@/env";

const CACHE_TTL_SEC = 5 * 60; // 5 minutes
const KEY_PREFIX = "election-ballots:";
const VERSION_PREFIX = "election-ballots-version:";

const redis = new Redis({
	url: env.UPSTASH_REDIS_REST_URL,
	token: env.UPSTASH_REDIS_REST_TOKEN,
	automaticDeserialization: false,
});

const ballotsKey = (electionId: string, version: string) =>
	`${KEY_PREFIX}${electionId}:${version}`;

/**
 * Atomically read the per-election version key and fetch the versioned
 * ballots payload in a single Redis round-trip instead of two sequential
 * HTTP calls.
 */
const GET_CACHED_BALLOTS_SCRIPT = `
local electionVersion = redis.call("GET", KEYS[1]) or "0"
local raw = redis.call("GET", ARGV[1] .. electionVersion)
return { electionVersion, raw }
`;

/**
 * Read cached ballots for an election. Returns the current cache version too:
 * pass it to setCachedElectionBallots when caching ballots fetched after this
 * read.
 */
export async function getCachedElectionBallots<T>(
	electionId: string,
): Promise<{ value: T | null; version: string }> {
	const [version, raw] = await redis.eval<[string], [string, string | null]>(
		GET_CACHED_BALLOTS_SCRIPT,
		[VERSION_PREFIX + electionId],
		[`${KEY_PREFIX}${electionId}:`],
	);
	return {
		value: typeof raw === "string" ? superjson.parse<T>(raw) : null,
		version,
	};
}

/** Cache ballots fetched after reading `version` from getCachedElectionBallots */
export async function setCachedElectionBallots<T>(
	electionId: string,
	version: string,
	value: T,
): Promise<void> {
	await redis.set(ballotsKey(electionId, version), superjson.stringify(value), {
		ex: CACHE_TTL_SEC,
	});
}

export async function invalidateElectionBallots(
	electionId: string,
): Promise<void> {
	await redis.incr(VERSION_PREFIX + electionId);
}

/**
 * Drop an election's cached ballots after a ballot/candidate change or
 * election deletion. Cache errors are logged rather than thrown, so a Redis
 * outage can't block the change itself (the stale entry then expires on its
 * own).
 */
export async function invalidateCachedBallots(
	electionId: string,
): Promise<void> {
	try {
		await invalidateElectionBallots(electionId);
	} catch (err) {
		console.error("[ballots-cache] invalidateElectionBallots failed:", err);
	}
}
