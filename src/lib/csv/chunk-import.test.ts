import { describe, expect, it, vi } from "vitest";
import {
	type ChunkedImportInput,
	chunkVoters,
	IMPORT_CHUNK_SIZE,
	type ImportProgress,
	type ImportSummaryData,
	importVotersInChunks,
} from "./chunk-import";
import type { CSVRow } from "./validation";

function makeVoters(count: number): CSVRow[] {
	return Array.from({ length: count }, (_, i) => ({
		studentId: String(1_000_000 + i),
		firstName: `First${i}`,
		lastName: `Last${i}`,
		email: `student${i}@uoguelph.ca`,
		college: "COE",
	}));
}

describe("chunkVoters", () => {
	it("returns an empty array for empty input", () => {
		expect(chunkVoters([], 2000)).toEqual([]);
	});

	it("splits rows into evenly sized chunks with a trailing remainder", () => {
		const voters = makeVoters(5);
		const chunks = chunkVoters(voters, 2);

		expect(chunks).toHaveLength(3);
		expect(chunks.map((chunk) => chunk.length)).toEqual([2, 2, 1]);
		expect(chunks.flat()).toEqual(voters);
	});

	it("defaults to IMPORT_CHUNK_SIZE", () => {
		const voters = makeVoters(IMPORT_CHUNK_SIZE * 2 + 10);
		const chunks = chunkVoters(voters);

		expect(chunks.map((chunk) => chunk.length)).toEqual([
			IMPORT_CHUNK_SIZE,
			IMPORT_CHUNK_SIZE,
			10,
		]);
	});

	it("rejects invalid chunk sizes", () => {
		expect(() => chunkVoters(makeVoters(1), 0)).toThrow(RangeError);
		expect(() => chunkVoters(makeVoters(1), -5)).toThrow(RangeError);
		expect(() => chunkVoters(makeVoters(1), 1.5)).toThrow(RangeError);
	});
});

describe("importVotersInChunks", () => {
	it("sends chunks sequentially, aggregates totals and errors, and reports progress", async () => {
		const voters = makeVoters(5);
		const calls: ChunkedImportInput[] = [];
		const progressEvents: ImportProgress[] = [];
		let inFlight = 0;
		let maxInFlight = 0;

		const outcome = await importVotersInChunks({
			electionId: "election-1",
			voters,
			replaceExisting: false,
			chunkSize: 2,
			onProgress: (progress) => progressEvents.push(progress),
			sendChunk: async (input) => {
				inFlight += 1;
				maxInFlight = Math.max(maxInFlight, inFlight);
				calls.push(input);
				await Promise.resolve();
				inFlight -= 1;

				// Simulate 1 duplicate in chunk 1 and 1 DB error in chunk 2
				if (calls.length === 2) {
					return {
						success: true,
						imported: 1,
						total: input.voters.length,
						errors: [],
					};
				}
				if (calls.length === 3) {
					return {
						success: true,
						imported: 0,
						total: input.voters.length,
						errors: [
							{
								studentId: input.voters[0]?.studentId ?? "",
								error: "Database insert failed",
							},
						],
					};
				}
				return {
					success: true,
					imported: input.voters.length,
					total: input.voters.length,
					errors: [],
				};
			},
		});

		expect(maxInFlight).toBe(1);
		expect(calls).toHaveLength(3);
		expect(calls.map((c) => c.voters.length)).toEqual([2, 2, 1]);
		expect(calls.every((c) => c.replaceExisting === false)).toBe(true);
		expect(progressEvents).toEqual([
			{ done: 0, total: 5 },
			{ done: 2, total: 5 },
			{ done: 4, total: 5 },
			{ done: 5, total: 5 },
		]);
		expect(outcome).toEqual({
			ok: true,
			summary: {
				success: true,
				imported: 3,
				total: 5,
				errors: [
					{
						studentId: "1000004",
						error: "Database insert failed",
					},
				],
			},
		});
	});

	it("only passes replaceExisting on the first chunk", async () => {
		const calls: ChunkedImportInput[] = [];
		const outcome = await importVotersInChunks({
			electionId: "election-1",
			voters: makeVoters(5),
			replaceExisting: true,
			chunkSize: 2,
			sendChunk: async (input) => {
				calls.push(input);
				return {
					success: true,
					imported: input.voters.length,
					total: input.voters.length,
					errors: [],
				};
			},
		});

		expect(outcome.ok).toBe(true);
		expect(calls.map((c) => c.replaceExisting)).toEqual([true, false, false]);
	});

	it("reports partial progress when a later chunk fails", async () => {
		const sendChunk = vi
			.fn<(input: ChunkedImportInput) => Promise<ImportSummaryData>>()
			.mockResolvedValueOnce({
				success: true,
				imported: 2,
				total: 2,
				errors: [],
			})
			.mockRejectedValueOnce(new Error("Request timed out"));

		const outcome = await importVotersInChunks({
			electionId: "election-1",
			voters: makeVoters(5),
			chunkSize: 2,
			sendChunk,
		});

		expect(sendChunk).toHaveBeenCalledTimes(2);
		expect(outcome).toEqual({
			ok: false,
			error: expect.objectContaining({ message: "Request timed out" }),
			imported: 2,
			processed: 2,
			total: 5,
			completedChunks: 1,
			errors: [],
		});
	});

	it("handles an empty voter list without sending a request when replaceExisting is false", async () => {
		const sendChunk = vi.fn();
		const outcome = await importVotersInChunks({
			electionId: "election-1",
			voters: [],
			replaceExisting: false,
			sendChunk,
		});

		expect(sendChunk).not.toHaveBeenCalled();
		expect(outcome).toEqual({
			ok: true,
			summary: {
				success: true,
				imported: 0,
				total: 0,
				errors: [],
			},
		});
	});
});
