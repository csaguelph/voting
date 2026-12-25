import type { PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchElectionForResultsResult } from "@/lib/results/fetch-election-for-results";

vi.mock("@/server/auth", () => ({ auth: vi.fn(async () => null) }));
vi.mock("@/server/db", () => ({ db: {} }));

const cacheMocks = vi.hoisted(() => ({
	getCachedElectionResults: vi.fn(),
	setCachedElectionResults: vi.fn(),
	invalidateElectionResults: vi.fn(),
}));

const fetchMocks = vi.hoisted(() => ({
	fetchElectionForResults: vi.fn(),
}));

const queryMocks = vi.hoisted(() => ({
	assertElectionNotDeleted: vi.fn(),
	notDeleted: { deletedAt: null },
}));

vi.mock("@/lib/results/results-cache", () => cacheMocks);
vi.mock("@/lib/results/fetch-election-for-results", () => fetchMocks);
vi.mock("@/lib/elections/queries", () => queryMocks);

const { createCallerFactory } = await import("@/server/api/trpc");
const { resultsRouter } = await import("./results");

const createResultsCaller = createCallerFactory(resultsRouter);

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

function makeFetchedElection(
	overrides: Partial<FetchElectionForResultsResult["election"]> = {},
): FetchElectionForResultsResult {
	const now = new Date("2026-03-01T12:00:00Z");
	return {
		election: {
			id: "election-1",
			name: "Spring Election",
			startTime: new Date("2026-02-28T12:00:00Z"),
			endTime: new Date("2026-03-01T11:00:00Z"),
			isFinalized: true,
			isPublished: true,
			finalizedAt: now,
			publishedAt: now,
			tieBreakRule: "AUSTRALIAN",
			deletedAt: null,
			...overrides,
		},
		ballots: [],
		eligibleVotersCount: 100,
		votedCount: 40,
		collegeEligibleMap: new Map(),
		collegeVotedMap: new Map(),
	};
}

function makeMockDb() {
	const db = {
		election: {
			findUnique: vi.fn(),
			findFirst: vi.fn(),
			update: vi.fn(),
		},
		globalSettings: {
			findUnique: vi.fn(async () => ({
				id: "global",
				executiveQuorum: 10,
				directorQuorum: 10,
				referendumQuorum: 20,
			})),
			create: vi.fn(),
		},
		auditLog: {
			create: vi.fn(async () => ({ id: "audit-1" })),
		},
	};
	return {
		...db,
		$transaction: vi.fn((run: (tx: typeof db) => Promise<unknown>) => run(db)),
	};
}

function callerWith(
	db: ReturnType<typeof makeMockDb>,
	role?: "ADMIN" | "CRO" | "STUDENT",
) {
	const session = role
		? {
				user: {
					id: `user-${role.toLowerCase()}`,
					email: `${role.toLowerCase()}@uoguelph.ca`,
					name: role,
					role,
				},
				expires: new Date(Date.now() + 3600_000).toISOString(),
			}
		: null;
	return createResultsCaller({
		db: db as unknown as PrismaClient,
		headers: new Headers(),
		getSession: async () => session,
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	vi.spyOn(console, "log").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("resultsRouter.getElectionResults single-flight deduplication", () => {
	it("coalesces concurrent cache misses for the same election and cache version", async () => {
		const db = makeMockDb();
		const gate = deferred<FetchElectionForResultsResult>();
		cacheMocks.getCachedElectionResults.mockResolvedValue({
			value: null,
			version: "0.1",
		});
		cacheMocks.setCachedElectionResults.mockResolvedValue(undefined);
		fetchMocks.fetchElectionForResults.mockReturnValue(gate.promise);

		const c1 = callerWith(db).getElectionResults({ electionId: "election-1" });
		const c2 = callerWith(db).getElectionResults({ electionId: "election-1" });
		const c3 = callerWith(db).getElectionResults({ electionId: "election-1" });

		// Allow all three calls to pass the cache read and join the single flight
		await vi.waitFor(() => {
			expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(1);
		});

		gate.resolve(makeFetchedElection());
		const [r1, r2, r3] = await Promise.all([c1, c2, c3]);

		expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(1);
		expect(cacheMocks.setCachedElectionResults).toHaveBeenCalledTimes(1);
		expect(r1.totalVoted).toBe(40);
		expect(r2.totalVoted).toBe(40);
		expect(r3.totalVoted).toBe(40);
	});

	it("still enforces per-caller authorization and caches once for an authorized caller", async () => {
		const db = makeMockDb();
		const gate = deferred<FetchElectionForResultsResult>();
		cacheMocks.getCachedElectionResults.mockResolvedValue({
			value: null,
			version: "0.2",
		});
		cacheMocks.setCachedElectionResults.mockResolvedValue(undefined);
		fetchMocks.fetchElectionForResults.mockReturnValue(gate.promise);

		const anonCall = callerWith(db).getElectionResults({
			electionId: "election-1",
		});
		const adminCall = callerWith(db, "ADMIN").getElectionResults({
			electionId: "election-1",
		});

		await vi.waitFor(() => {
			expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(1);
		});

		gate.resolve(
			makeFetchedElection({ isPublished: false, publishedAt: null }),
		);

		const [anonResult, adminResult] = await Promise.allSettled([
			anonCall,
			adminCall,
		]);
		expect(anonResult.status).toBe("rejected");
		expect((anonResult as PromiseRejectedResult).reason).toBeInstanceOf(
			TRPCError,
		);
		expect(
			((anonResult as PromiseRejectedResult).reason as TRPCError).code,
		).toBe("FORBIDDEN");
		expect(adminResult.status).toBe("fulfilled");
		expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(1);
		expect(cacheMocks.setCachedElectionResults).toHaveBeenCalledTimes(1);
	});

	it("does not coalesce requests observing different cache versions", async () => {
		const db = makeMockDb();
		const oldGate = deferred<FetchElectionForResultsResult>();
		const newGate = deferred<FetchElectionForResultsResult>();

		cacheMocks.getCachedElectionResults
			.mockResolvedValueOnce({ value: null, version: "0.1" })
			.mockResolvedValueOnce({ value: null, version: "0.2" });
		cacheMocks.setCachedElectionResults.mockResolvedValue(undefined);
		fetchMocks.fetchElectionForResults
			.mockReturnValueOnce(oldGate.promise)
			.mockReturnValueOnce(newGate.promise);

		const oldReq = callerWith(db).getElectionResults({
			electionId: "election-1",
		});
		await vi.waitFor(() => {
			expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(1);
		});

		// A concurrent request after an invalidation sees version 0.2 and must compute fresh
		const newReq = callerWith(db).getElectionResults({
			electionId: "election-1",
		});
		await vi.waitFor(() => {
			expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(2);
		});

		oldGate.resolve(makeFetchedElection({ name: "Old Snapshot" }));
		newGate.resolve(makeFetchedElection({ name: "Fresh Snapshot" }));

		const [oldRes, newRes] = await Promise.all([oldReq, newReq]);
		expect(oldRes.electionName).toBe("Old Snapshot");
		expect(newRes.electionName).toBe("Fresh Snapshot");
		expect(cacheMocks.setCachedElectionResults).toHaveBeenCalledWith(
			"election-1",
			"0.1",
			expect.objectContaining({ electionName: "Old Snapshot" }),
			{ isFinalized: true, isPublished: true },
		);
		expect(cacheMocks.setCachedElectionResults).toHaveBeenCalledWith(
			"election-1",
			"0.2",
			expect.objectContaining({ electionName: "Fresh Snapshot" }),
			{ isFinalized: true, isPublished: true },
		);
	});

	it("cleans up the in-flight entry after a failure so retries compute again", async () => {
		const db = makeMockDb();
		cacheMocks.getCachedElectionResults.mockResolvedValue({
			value: null,
			version: "0.3",
		});
		cacheMocks.setCachedElectionResults.mockResolvedValue(undefined);
		fetchMocks.fetchElectionForResults
			.mockRejectedValueOnce(new Error("transient DB error"))
			.mockResolvedValueOnce(makeFetchedElection());

		await expect(
			callerWith(db).getElectionResults({ electionId: "election-1" }),
		).rejects.toThrow("transient DB error");

		const retry = await callerWith(db).getElectionResults({
			electionId: "election-1",
		});
		expect(retry.totalVoted).toBe(40);
		expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(2);
	});

	it("does not coalesce when Redis read fails (cacheVersion is null)", async () => {
		const db = makeMockDb();
		const g1 = deferred<FetchElectionForResultsResult>();
		const g2 = deferred<FetchElectionForResultsResult>();
		cacheMocks.getCachedElectionResults.mockRejectedValue(
			new Error("Redis unavailable"),
		);
		fetchMocks.fetchElectionForResults
			.mockReturnValueOnce(g1.promise)
			.mockReturnValueOnce(g2.promise);

		const r1 = callerWith(db).getElectionResults({ electionId: "election-1" });
		const r2 = callerWith(db).getElectionResults({ electionId: "election-1" });

		await vi.waitFor(() => {
			expect(fetchMocks.fetchElectionForResults).toHaveBeenCalledTimes(2);
		});

		g1.resolve(makeFetchedElection());
		g2.resolve(makeFetchedElection());
		await Promise.all([r1, r2]);
		expect(cacheMocks.setCachedElectionResults).not.toHaveBeenCalled();
	});
});

describe("resultsRouter.getElectionResults cache-hit liveness check", () => {
	const cachedPayload = {
		electionId: "election-1",
		electionName: "Spring Election",
		isFinalized: true,
		isPublished: true,
		finalizedAt: new Date("2026-03-01T12:00:00Z"),
		publishedAt: new Date("2026-03-01T12:00:00Z"),
		totalEligibleVoters: 100,
		totalVoted: 40,
		turnoutPercentage: 40,
		ballots: [],
		withdrawalsAndDisqualifications: [],
		startTime: new Date("2026-02-28T12:00:00Z"),
		endTime: new Date("2026-03-01T11:00:00Z"),
		isDeleted: false,
	};

	it("uses a primary-key findUnique check for non-admin cache hits and rejects deleted elections", async () => {
		const db = makeMockDb();
		cacheMocks.getCachedElectionResults.mockResolvedValue({
			value: cachedPayload,
			version: "0.1",
		});

		db.election.findUnique.mockResolvedValueOnce({ deletedAt: null });
		const ok = await callerWith(db).getElectionResults({
			electionId: "election-1",
		});
		expect(ok.electionName).toBe("Spring Election");
		expect(db.election.findUnique).toHaveBeenCalledWith({
			where: { id: "election-1" },
			select: { deletedAt: true },
		});
		expect(db.election.findFirst).not.toHaveBeenCalled();

		db.election.findUnique.mockResolvedValueOnce({
			deletedAt: new Date("2026-03-02T00:00:00Z"),
		});
		await expect(
			callerWith(db).getElectionResults({ electionId: "election-1" }),
		).rejects.toMatchObject({ code: "NOT_FOUND" });
	});

	it("skips the DB liveness check on cache hits for admins", async () => {
		const db = makeMockDb();
		cacheMocks.getCachedElectionResults.mockResolvedValue({
			value: cachedPayload,
			version: "0.1",
		});

		const res = await callerWith(db, "ADMIN").getElectionResults({
			electionId: "election-1",
		});
		expect(res.isAdmin).toBe(true);
		expect(db.election.findUnique).not.toHaveBeenCalled();
	});
});

describe("resultsRouter.publishResults cache pre-warming", () => {
	function setupPublishableDb() {
		const db = makeMockDb();
		const now = new Date("2026-03-01T12:00:00Z");
		db.election.findFirst.mockResolvedValue({
			id: "election-1",
			name: "Spring Election",
			isFinalized: true,
			isPublished: false,
			deletedAt: null,
		});
		db.election.update.mockResolvedValue({
			id: "election-1",
			name: "Spring Election",
			isFinalized: true,
			isPublished: true,
			publishedAt: now,
		});
		return db;
	}

	it("invalidates then pre-warms Redis with published results and 24h TTL options", async () => {
		const db = setupPublishableDb();
		cacheMocks.invalidateElectionResults.mockResolvedValue(undefined);
		cacheMocks.getCachedElectionResults.mockResolvedValue({
			value: null,
			version: "0.2",
		});
		cacheMocks.setCachedElectionResults.mockResolvedValue(undefined);
		fetchMocks.fetchElectionForResults.mockResolvedValue(makeFetchedElection());

		const updated = await callerWith(db, "ADMIN").publishResults({
			electionId: "election-1",
		});

		expect(updated.isPublished).toBe(true);
		expect(cacheMocks.invalidateElectionResults).toHaveBeenCalledWith(
			"election-1",
		);
		expect(cacheMocks.getCachedElectionResults).toHaveBeenCalledWith(
			"election-1",
		);
		expect(cacheMocks.setCachedElectionResults).toHaveBeenCalledWith(
			"election-1",
			"0.2",
			expect.objectContaining({
				electionId: "election-1",
				isFinalized: true,
				isPublished: true,
				isDeleted: false,
			}),
			{ isFinalized: true, isPublished: true },
		);
		expect(db.auditLog.create).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({ action: "results.published" }),
			}),
		);
	});

	it("still publishes and audit-logs when cache pre-warming fails", async () => {
		const db = setupPublishableDb();
		cacheMocks.invalidateElectionResults.mockResolvedValue(undefined);
		cacheMocks.getCachedElectionResults.mockRejectedValue(
			new Error("Redis timeout"),
		);

		const updated = await callerWith(db, "ADMIN").publishResults({
			electionId: "election-1",
		});

		expect(updated.isPublished).toBe(true);
		expect(cacheMocks.setCachedElectionResults).not.toHaveBeenCalled();
		expect(db.auditLog.create).toHaveBeenCalledTimes(1);
	});

	it("skips pre-warming and still publishes when invalidation fails", async () => {
		const db = setupPublishableDb();
		cacheMocks.invalidateElectionResults.mockRejectedValue(
			new Error("Redis unavailable"),
		);

		const updated = await callerWith(db, "ADMIN").publishResults({
			electionId: "election-1",
		});

		expect(updated.isPublished).toBe(true);
		expect(cacheMocks.getCachedElectionResults).not.toHaveBeenCalled();
		expect(fetchMocks.fetchElectionForResults).not.toHaveBeenCalled();
		expect(cacheMocks.setCachedElectionResults).not.toHaveBeenCalled();
		expect(db.auditLog.create).toHaveBeenCalledTimes(1);
	});
});
