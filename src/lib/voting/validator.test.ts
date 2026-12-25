import type { PrismaClient } from "@prisma/client";
import superjson from "superjson";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ElectionBallotWithCandidates } from "./validator";

const cacheState = vi.hoisted(() => ({
	entries: new Map<string, string>(),
	versions: new Map<string, number>(),
	getError: null as Error | null,
	setError: null as Error | null,
}));

vi.mock("./ballots-cache", () => ({
	getCachedElectionBallots: vi.fn(async (electionId: string) => {
		if (cacheState.getError) {
			const err = cacheState.getError;
			cacheState.getError = null;
			throw err;
		}
		const version = String(cacheState.versions.get(electionId) ?? 0);
		const raw = cacheState.entries.get(`${electionId}:${version}`);
		return { value: raw == null ? null : superjson.parse(raw), version };
	}),
	setCachedElectionBallots: vi.fn(
		async (electionId: string, version: string, value: unknown) => {
			if (cacheState.setError) {
				const err = cacheState.setError;
				cacheState.setError = null;
				throw err;
			}
			cacheState.entries.set(
				`${electionId}:${version}`,
				superjson.stringify(value),
			);
		},
	),
	invalidateElectionBallots: vi.fn(async (electionId: string) => {
		cacheState.versions.set(
			electionId,
			(cacheState.versions.get(electionId) ?? 0) + 1,
		);
	}),
}));

const {
	getCachedElectionBallots,
	invalidateElectionBallots,
	setCachedElectionBallots,
} = await import("./ballots-cache");
const { getEligibleBallots } = await import("./validator");

function makeBallot(
	overrides: Partial<ElectionBallotWithCandidates> & {
		id: string;
		type: ElectionBallotWithCandidates["type"];
	},
): ElectionBallotWithCandidates {
	const now = new Date("2026-03-01T12:00:00Z");
	return {
		electionId: "e1",
		title: overrides.id,
		college: null,
		seatsAvailable: 1,
		order: 0,
		preamble: null,
		question: null,
		sponsor: null,
		createdAt: now,
		updatedAt: now,
		candidates: [],
		...overrides,
	};
}

function makeFakeDb(ballots: ElectionBallotWithCandidates[]) {
	const findMany = vi.fn(async () => ballots);
	return {
		db: { ballot: { findMany } } as unknown as PrismaClient,
		findMany,
	};
}

beforeEach(() => {
	cacheState.entries.clear();
	cacheState.versions.clear();
	cacheState.getError = null;
	cacheState.setError = null;
	vi.clearAllMocks();
});

describe("getEligibleBallots", () => {
	const electionBallots = [
		makeBallot({ id: "exec", type: "EXECUTIVE" }),
		makeBallot({ id: "coe-dir", type: "DIRECTOR", college: "COE" }),
		makeBallot({ id: "cbs-dir", type: "DIRECTOR", college: "CBS" }),
		makeBallot({ id: "ref", type: "REFERENDUM" }),
	];

	it("caches all election ballots on miss and filters per voter college in memory", async () => {
		const { db, findMany } = makeFakeDb(electionBallots);

		const coeBallots = await getEligibleBallots(db, "e1", "COE");
		expect(coeBallots.map((b) => b.id)).toEqual(["exec", "coe-dir", "ref"]);
		expect(findMany).toHaveBeenCalledTimes(1);
		expect(setCachedElectionBallots).toHaveBeenCalledWith(
			"e1",
			"0",
			electionBallots,
		);

		// A voter from a different college hits the same cache without querying DB
		const cbsBallots = await getEligibleBallots(db, "e1", "cbs");
		expect(cbsBallots.map((b) => b.id)).toEqual(["exec", "cbs-dir", "ref"]);
		expect(findMany).toHaveBeenCalledTimes(1);
	});

	it("refetches from DB after the ballots cache is invalidated", async () => {
		const { db, findMany } = makeFakeDb(electionBallots);

		await getEligibleBallots(db, "e1", "COE");
		expect(findMany).toHaveBeenCalledTimes(1);

		await invalidateElectionBallots("e1");

		await getEligibleBallots(db, "e1", "COE");
		expect(findMany).toHaveBeenCalledTimes(2);
	});

	it("caches an empty ballot list without hitting DB again", async () => {
		const { db, findMany } = makeFakeDb([]);

		expect(await getEligibleBallots(db, "e1", "COE")).toEqual([]);
		expect(await getEligibleBallots(db, "e1", "CBS")).toEqual([]);
		expect(findMany).toHaveBeenCalledTimes(1);
	});

	it("falls back to DB when Redis read fails and skips writing without a version", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const { db, findMany } = makeFakeDb(electionBallots);
		cacheState.getError = new Error("Redis read failed");

		const result = await getEligibleBallots(db, "e1", "COE");
		expect(result.map((b) => b.id)).toEqual(["exec", "coe-dir", "ref"]);
		expect(getCachedElectionBallots).toHaveBeenCalledTimes(1);
		expect(findMany).toHaveBeenCalledTimes(1);
		expect(setCachedElectionBallots).not.toHaveBeenCalled();
		expect(errorSpy).toHaveBeenCalledWith(
			"[ballots-cache] getCachedElectionBallots failed:",
			expect.any(Error),
		);
		errorSpy.mockRestore();
	});

	it("returns DB ballots even when writing to Redis fails", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const { db, findMany } = makeFakeDb(electionBallots);
		cacheState.setError = new Error("Redis write failed");

		const result = await getEligibleBallots(db, "e1", "COE");
		expect(result.map((b) => b.id)).toEqual(["exec", "coe-dir", "ref"]);
		expect(findMany).toHaveBeenCalledTimes(1);
		expect(setCachedElectionBallots).toHaveBeenCalledTimes(1);
		expect(errorSpy).toHaveBeenCalledWith(
			"[ballots-cache] setCachedElectionBallots failed:",
			expect.any(Error),
		);
		errorSpy.mockRestore();
	});
});
