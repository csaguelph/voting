import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
	values: new Map<string, string>(),
	ttls: new Map<string, number>(),
	failNext: null as Error | null,
}));

// Minimal in-memory Redis with the commands the ballots cache uses
vi.mock("@upstash/redis", () => ({
	Redis: class {
		async eval(_script: string, keys: string[], args: string[]) {
			if (store.failNext) {
				const err = store.failNext;
				store.failNext = null;
				throw err;
			}
			const [versionKey] = keys;
			const [prefix] = args;
			const version = (versionKey ? store.values.get(versionKey) : null) ?? "0";
			const raw = store.values.get(`${prefix ?? ""}${version}`) ?? null;
			return [version, raw];
		}
		async set(key: string, value: string, opts: { ex: number }) {
			if (store.failNext) {
				const err = store.failNext;
				store.failNext = null;
				throw err;
			}
			store.values.set(key, value);
			store.ttls.set(key, opts.ex);
			return "OK";
		}
		async incr(key: string) {
			if (store.failNext) {
				const err = store.failNext;
				store.failNext = null;
				throw err;
			}
			const next = Number(store.values.get(key) ?? 0) + 1;
			store.values.set(key, String(next));
			return next;
		}
	},
}));

const {
	getCachedElectionBallots,
	invalidateCachedBallots,
	invalidateElectionBallots,
	setCachedElectionBallots,
} = await import("./ballots-cache");

/** Simulate a request: read the cache, then cache freshly fetched ballots */
async function cacheFresh(electionId: string, value: unknown) {
	const { version } = await getCachedElectionBallots(electionId);
	await setCachedElectionBallots(electionId, version, value);
}

beforeEach(() => {
	store.values.clear();
	store.ttls.clear();
	store.failNext = null;
	vi.restoreAllMocks();
});

describe("ballots cache", () => {
	it("returns cached ballots until invalidated", async () => {
		expect((await getCachedElectionBallots("e1")).value).toBeNull();
		await cacheFresh("e1", [{ id: "b1", title: "President" }]);
		expect((await getCachedElectionBallots("e1")).value).toEqual([
			{ id: "b1", title: "President" },
		]);

		await invalidateElectionBallots("e1");
		expect((await getCachedElectionBallots("e1")).value).toBeNull();
	});

	it("round-trips Dates through superjson", async () => {
		const value = [
			{
				id: "b1",
				createdAt: new Date("2026-03-01T15:00:00Z"),
				candidates: [{ id: "c1", createdAt: new Date("2026-03-01T15:01:00Z") }],
			},
		];
		await cacheFresh("e1", value);
		expect((await getCachedElectionBallots("e1")).value).toEqual(value);
	});

	it("doesn't let a request that started before an invalidation re-cache stale ballots", async () => {
		// A request reads the cache (miss) and starts reading from Postgres
		const { version } = await getCachedElectionBallots("e1");
		// Meanwhile an admin updates a ballot and invalidates the cache
		await invalidateElectionBallots("e1");
		// The slow request finishes with ballots read before the change
		await setCachedElectionBallots("e1", version, [{ id: "b1", title: "Old" }]);

		expect((await getCachedElectionBallots("e1")).value).toBeNull();
		await cacheFresh("e1", [{ id: "b1", title: "New" }]);
		expect((await getCachedElectionBallots("e1")).value).toEqual([
			{ id: "b1", title: "New" },
		]);
	});

	it("invalidates one election without affecting others", async () => {
		await cacheFresh("e1", ["one"]);
		await cacheFresh("e2", ["two"]);
		await invalidateElectionBallots("e1");
		expect((await getCachedElectionBallots("e1")).value).toBeNull();
		expect((await getCachedElectionBallots("e2")).value).toEqual(["two"]);
	});

	it("caches ballots with a 5-minute TTL", async () => {
		const { version } = await getCachedElectionBallots("e1");
		await setCachedElectionBallots("e1", version, ["ballot"]);
		expect(store.ttls.get(`election-ballots:e1:${version}`)).toBe(300);
	});

	it("swallows and logs Redis errors in invalidateCachedBallots", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		store.failNext = new Error("Redis unavailable");

		await expect(invalidateCachedBallots("e1")).resolves.toBeUndefined();
		expect(errorSpy).toHaveBeenCalledWith(
			"[ballots-cache] invalidateElectionBallots failed:",
			expect.any(Error),
		);
	});
});
