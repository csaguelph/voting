import type { CSVRow } from "./validation";

/**
 * Maximum number of voters sent per `admin.importVoters` request.
 * Keeps each request body well under Vercel's 4.5 MB limit (~400 KB) and
 * bounds server work to two 1,000-row Prisma `createMany` batches per call.
 */
export const IMPORT_CHUNK_SIZE = 2000;

export interface ImportChunkError {
	studentId: string;
	error: string;
}

export interface ImportSummaryData {
	success: boolean;
	imported: number;
	total: number;
	errors: ImportChunkError[];
}

export interface ImportProgress {
	done: number;
	total: number;
}

export interface ChunkedImportInput {
	electionId: string;
	voters: CSVRow[];
	replaceExisting: boolean;
}

export interface ChunkedImportOptions {
	electionId: string;
	voters: readonly CSVRow[];
	replaceExisting?: boolean;
	chunkSize?: number;
	sendChunk: (input: ChunkedImportInput) => Promise<ImportSummaryData>;
	onProgress?: (progress: ImportProgress) => void;
}

export type ChunkedImportOutcome =
	| {
			ok: true;
			summary: ImportSummaryData;
	  }
	| {
			ok: false;
			error: Error;
			imported: number;
			processed: number;
			total: number;
			completedChunks: number;
			errors: ImportChunkError[];
	  };

/**
 * Split a list of rows into sequential chunks of at most `chunkSize` items.
 */
export function chunkVoters<T>(
	voters: readonly T[],
	chunkSize = IMPORT_CHUNK_SIZE,
): T[][] {
	if (!Number.isInteger(chunkSize) || chunkSize < 1) {
		throw new RangeError("chunkSize must be a positive integer");
	}
	const chunks: T[][] = [];
	for (let i = 0; i < voters.length; i += chunkSize) {
		chunks.push(voters.slice(i, i + chunkSize));
	}
	return chunks;
}

/**
 * Send voter rows to `admin.importVoters` in sequential chunks, aggregating
 * totals and errors across chunks and reporting progress after each chunk.
 *
 * When `replaceExisting` is true, it is only passed on the first chunk so
 * subsequent chunks append rather than wiping earlier chunks.
 */
export async function importVotersInChunks({
	electionId,
	voters,
	replaceExisting = false,
	chunkSize = IMPORT_CHUNK_SIZE,
	sendChunk,
	onProgress,
}: ChunkedImportOptions): Promise<ChunkedImportOutcome> {
	const chunks = chunkVoters(voters, chunkSize);
	const total = voters.length;

	if (chunks.length === 0) {
		if (!replaceExisting) {
			return {
				ok: true,
				summary: {
					success: true,
					imported: 0,
					total: 0,
					errors: [],
				},
			};
		}

		try {
			const summary = await sendChunk({
				electionId,
				voters: [],
				replaceExisting: true,
			});
			return { ok: true, summary };
		} catch (error) {
			return {
				ok: false,
				error:
					error instanceof Error ? error : new Error("Failed to import voters"),
				imported: 0,
				processed: 0,
				total: 0,
				completedChunks: 0,
				errors: [],
			};
		}
	}

	let imported = 0;
	let processed = 0;
	let completedChunks = 0;
	const errors: ImportChunkError[] = [];

	onProgress?.({ done: 0, total });

	for (const [index, chunk] of chunks.entries()) {
		try {
			const result = await sendChunk({
				electionId,
				voters: chunk,
				replaceExisting: replaceExisting && index === 0,
			});
			imported += result.imported;
			processed += chunk.length;
			completedChunks += 1;
			if (result.errors.length > 0) {
				errors.push(...result.errors);
			}
			onProgress?.({ done: processed, total });
		} catch (error) {
			return {
				ok: false,
				error:
					error instanceof Error ? error : new Error("Failed to import voters"),
				imported,
				processed,
				total,
				completedChunks,
				errors,
			};
		}
	}

	return {
		ok: true,
		summary: {
			success: true,
			imported,
			total,
			errors,
		},
	};
}
