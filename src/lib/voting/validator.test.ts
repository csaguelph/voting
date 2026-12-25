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
const { checkVoterEligibility, getEligibleBallots, VoteErrorCode } =
	await import("./validator");

function makeElection(overrides: Record<string, unknown> = {}) {
	const now = Date.now();
	return {
		id: "election-1",
		name: "Spring Election",
		isActive: true,
		startTime: new Date(now - 60_000),
		endTime: new Date(now + 60_000),
		deletedAt: null,
		...overrides,
	};
}

function makeMockVoterDb(voter: Record<string, unknown> | null) {
	const findUnique = vi.fn().mockResolvedValue(voter);
	return {
		db: { eligibleVoter: { findUnique } } as unknown as PrismaClient,
		findUnique,
	};
}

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

function makeFakeBallotDb(ballots: ElectionBallotWithCandidates[]) {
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

describe("checkVoterEligibility", () => {
	it("omits studentId and studentIdHash by default to avoid decryption", async () => {
		const voter = {
			id: "voter-1",
			electionId: "election-1",
			email: "ada@uoguelph.ca",
			hasVoted: false,
			election: makeElection(),
		};
		const { db, findUnique } = makeMockVoterDb(voter);

		const result = await checkVoterEligibility(
			db,
			"election-1",
			"ada@uoguelph.ca",
		);

		expect(result.eligible).toBe(true);
		expect(result.voter).toBe(voter);
		expect(findUnique).toHaveBeenCalledWith({
			where: {
				electionId_email: {
					electionId: "election-1",
					email: "ada@uoguelph.ca",
				},
			},
			omit: {
				studentId: true,
				studentIdHash: true,
			},
			include: {
				election: true,
			},
		});
	});

	it("includes studentId when includeStudentId is true", async () => {
		const voter = {
			id: "voter-1",
			electionId: "election-1",
			email: "ada@uoguelph.ca",
			studentId: "1234567",
			hasVoted: false,
			election: makeElection(),
		};
		const { db, findUnique } = makeMockVoterDb(voter);

		const result = await checkVoterEligibility(
			db,
			"election-1",
			"ada@uoguelph.ca",
			{ includeStudentId: true },
		);

		expect(result.eligible).toBe(true);
		expect(result.voter?.studentId).toBe("1234567");
		expect(findUnique).toHaveBeenCalledWith({
			where: {
				electionId_email: {
					electionId: "election-1",
					email: "ada@uoguelph.ca",
				},
			},
			include: {
				election: true,
			},
		});
	});

	it("rejects missing voters and deleted elections", async () => {
		const missing = makeMockVoterDb(null);
		const missingResult = await checkVoterEligibility(
			missing.db,
			"election-1",
			"missing@uoguelph.ca",
		);
		expect(missingResult.eligible).toBe(false);
		expect(missingResult.error?.code).toBe(VoteErrorCode.NOT_ELIGIBLE);

		const deleted = makeMockVoterDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ deletedAt: new Date() }),
		});
		const deletedResult = await checkVoterEligibility(
			deleted.db,
			"election-1",
			"ada@uoguelph.ca",
		);
		expect(deletedResult.eligible).toBe(false);
		expect(deletedResult.error?.code).toBe(VoteErrorCode.NOT_ELIGIBLE);
	});

	it("rejects voters who have already voted or outside active window", async () => {
		const voted = makeMockVoterDb({
			id: "voter-1",
			hasVoted: true,
			election: makeElection(),
		});
		expect(
			(await checkVoterEligibility(voted.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ALREADY_VOTED);

		const paused = makeMockVoterDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ isActive: false }),
		});
		expect(
			(await checkVoterEligibility(paused.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ELECTION_NOT_ACTIVE);

		const future = makeMockVoterDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ startTime: new Date(Date.now() + 60_000) }),
		});
		expect(
			(await checkVoterEligibility(future.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ELECTION_NOT_STARTED);

		const past = makeMockVoterDb({
			id: "voter-1",
			hasVoted: false,
			election: makeElection({ endTime: new Date(Date.now() - 1_000) }),
		});
		expect(
			(await checkVoterEligibility(past.db, "election-1", "ada@uoguelph.ca"))
				.error?.code,
		).toBe(VoteErrorCode.ELECTION_ENDED);
	});
});

describe("getEligibleBallots", () => {
	const electionBallots = [
		makeBallot({ id: "exec", type: "EXECUTIVE" }),
		makeBallot({ id: "coe-dir", type: "DIRECTOR", college: "COE" }),
		makeBallot({ id: "cbs-dir", type: "DIRECTOR", college: "CBS" }),
		makeBallot({ id: "ref", type: "REFERENDUM" }),
	];

	it("caches all election ballots on miss and filters per voter college in memory", async () => {
		const { db, findMany } = makeFakeBallotDb(electionBallots);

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
		const { db, findMany } = makeFakeBallotDb(electionBallots);

		await getEligibleBallots(db, "e1", "COE");
		expect(findMany).toHaveBeenCalledTimes(1);

		await invalidateElectionBallots("e1");

		await getEligibleBallots(db, "e1", "COE");
		expect(findMany).toHaveBeenCalledTimes(2);
	});

	it("caches an empty ballot list without hitting DB again", async () => {
		const { db, findMany } = makeFakeBallotDb([]);

		expect(await getEligibleBallots(db, "e1", "COE")).toEqual([]);
		expect(await getEligibleBallots(db, "e1", "CBS")).toEqual([]);
		expect(findMany).toHaveBeenCalledTimes(1);
	});

	it("falls back to DB when Redis read fails and skips writing without a version", async () => {
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const { db, findMany } = makeFakeBallotDb(electionBallots);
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
		const { db, findMany } = makeFakeBallotDb(electionBallots);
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
