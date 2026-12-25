"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LabelledField } from "@/components/ui/labelled-field";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { COLLEGES, collegeName } from "@/lib/constants/colleges";
import {
	IMPORT_CHUNK_SIZE,
	type ImportProgress,
	type ImportSummaryData,
	importVotersInChunks,
} from "@/lib/csv/chunk-import";
import {
	getCSVStats,
	getPreviewRows,
	type ParseResult,
	parseCSVFromFile,
} from "@/lib/csv/parser";
import { downloadText } from "@/lib/download";
import { formatCount, plural } from "@/lib/format";
import { api, type RouterOutputs } from "@/trpc/react";

const ERRORS_SHOWN = 20;

/** Have the browser ask before closing or reloading the tab */
const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();

interface ImportFailureState {
	message: string;
	imported: number;
	total: number;
}

/**
 * Add voters from a CSV file. Every row is checked in the browser first, and
 * nothing is saved unless they all pass. Handles 30,000+ rows by uploading in
 * sequential chunks.
 */
export function CSVUpload({ electionId }: { electionId: string }) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [checking, setChecking] = useState(false);
	const [importing, setImporting] = useState(false);
	const [importProgress, setImportProgress] = useState<ImportProgress | null>(
		null,
	);
	const [importSummary, setImportSummary] = useState<ImportSummaryData | null>(
		null,
	);
	const [importError, setImportError] = useState<ImportFailureState | null>(
		null,
	);
	const [result, setResult] = useState<ParseResult | null>(null);
	const [readError, setReadError] = useState<string | null>(null);
	const router = useRouter();
	const utils = api.useUtils();

	const importVoters = api.admin.importVoters.useMutation();

	const refreshVoterViews = async () => {
		await Promise.all([
			utils.admin.getVoters.invalidate({ electionId }),
			utils.admin.getMonitoringData.invalidate({ electionId }),
		]);
		router.refresh();
	};

	const checkFile = async (file: File | undefined) => {
		importVoters.reset();
		setResult(null);
		setReadError(null);
		setImportSummary(null);
		setImportError(null);
		setImportProgress(null);
		if (!file) return;
		setChecking(true);
		try {
			setResult(await parseCSVFromFile(file));
		} catch (error) {
			setReadError(
				error instanceof Error ? error.message : "Couldn't read the file",
			);
		} finally {
			setChecking(false);
		}
	};

	const handleImport = async () => {
		if (importing || !result?.validation.valid) return;
		setImporting(true);
		setImportSummary(null);
		setImportError(null);
		setImportProgress({ done: 0, total: result.data.length });
		// The upload runs in this tab, so closing it would leave the rest of the
		// voters out. Not an effect: the import carries on if the admin follows a
		// link to another page, and the warning has to as well.
		window.addEventListener("beforeunload", askBeforeLeaving);

		try {
			const outcome = await importVotersInChunks({
				electionId,
				voters: result.data,
				replaceExisting: false,
				sendChunk: (input) => importVoters.mutateAsync(input),
				onProgress: setImportProgress,
			});

			if (outcome.ok) {
				setImportSummary(outcome.summary);
				// Keep the success message, but don't offer the same file again
				setResult(null);
				if (inputRef.current) inputRef.current.value = "";
				await refreshVoterViews();
			} else {
				setImportError({
					message: outcome.error.message,
					imported: outcome.imported,
					total: outcome.total,
				});
				if (outcome.completedChunks > 0) {
					await refreshVoterViews();
				}
			}
		} finally {
			window.removeEventListener("beforeunload", askBeforeLeaving);
			setImporting(false);
			setImportProgress(null);
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>Import eligible voters</CardTitle>
				<CardDescription>
					Every row is checked before anything is saved.
				</CardDescription>
			</CardHeader>
			<LabelledField
				label="CSV file"
				hint={`Columns: studentId, firstName, lastName, email, college. Colleges use their codes: ${COLLEGES.join(", ")}. Up to 10 MB.`}
			>
				{(control) => (
					<Input
						{...control}
						ref={inputRef}
						type="file"
						accept=".csv,text/csv"
						disabled={checking || importing}
						onChange={(e) => void checkFile(e.target.files?.[0])}
					/>
				)}
			</LabelledField>

			<div role="status" className="space-y-4 empty:hidden">
				{checking && <p>Checking the file…</p>}
				{importing && (
					<p>
						{importProgress && importProgress.total > IMPORT_CHUNK_SIZE
							? `Importing ${formatCount(importProgress.done)} of ${plural(importProgress.total, "voter")}…`
							: "Importing voters…"}
					</p>
				)}
				{!importing && importSummary && <ImportSummary {...importSummary} />}
			</div>
			{!importing && (readError || importError) && (
				<Alert
					variant="destructive"
					role="alert"
					title={
						importError && importError.imported > 0
							? "Import stopped partway through"
							: "Nothing was imported"
					}
				>
					{importError && importError.imported > 0 ? (
						<>
							<p>
								Imported {formatCount(importError.imported)} of{" "}
								{plural(importError.total, "voter")} before the import failed.
								Import the file again to add the rest.
							</p>
							<p>{importError.message}</p>
						</>
					) : (
						<p>{readError ?? importError?.message}</p>
					)}
				</Alert>
			)}
			{result &&
				(result.validation.valid ? (
					<ValidFile
						result={result}
						importing={importing}
						onImport={() => void handleImport()}
					/>
				) : (
					<FileErrors validation={result.validation} />
				))}
		</Card>
	);
}

/** Voters already on the list are skipped, and a batch can fail to save */
function ImportSummary({
	imported,
	total,
	errors,
}: RouterOutputs["admin"]["importVoters"]) {
	const failed = errors.length > 0;
	return (
		<Alert variant={failed ? "destructive" : "success"}>
			<p>
				Imported {formatCount(imported)} of {plural(total, "voter")}.
				{failed
					? " Some could not be saved. Import the file again to add them."
					: imported < total && " The rest were already on the list."}
			</p>
		</Alert>
	);
}

function FileErrors({ validation }: { validation: ParseResult["validation"] }) {
	const { errors, rowCount } = validation;
	// Row 0 is a problem with the file as a whole, such as its headers
	const lines = [
		...new Set(
			errors.map(
				(e) => `${e.row > 0 ? `Row ${e.row}, ` : ""}${e.field}: ${e.message}`,
			),
		),
	];
	return (
		<Alert
			variant="warning"
			role="alert"
			title={`${plural(errors.length, "problem")} in ${plural(rowCount, "row")}. Fix the file and choose it again.`}
		>
			<ul className="list-disc space-y-1 pl-5">
				{lines.slice(0, ERRORS_SHOWN).map((line) => (
					<li key={line}>{line}</li>
				))}
			</ul>
			{lines.length > ERRORS_SHOWN && (
				<>
					<p>and {formatCount(lines.length - ERRORS_SHOWN)} more.</p>
					<Button
						variant="outline"
						onClick={() =>
							downloadText(lines.join("\n"), "voter-file-problems.txt")
						}
					>
						Download the full list
					</Button>
				</>
			)}
		</Alert>
	);
}

function ValidFile({
	result,
	importing,
	onImport,
}: {
	result: ParseResult;
	importing: boolean;
	onImport: () => void;
}) {
	const { totalRows, colleges } = getCSVStats(result.data);
	const preview = getPreviewRows(result.data, 5);
	return (
		<>
			<p>
				All {formatCount(totalRows)} rows are valid.{" "}
				{Object.entries(colleges)
					.map(
						([college, count]) =>
							`${collegeName(college)}: ${formatCount(count)}`,
					)
					.join(", ")}
			</p>
			<Table caption={`First ${preview.length} rows of the file`}>
				<TableHeader>
					<TableRow>
						<TableHead>Name</TableHead>
						<TableHead>Student ID</TableHead>
						<TableHead>Email</TableHead>
						<TableHead>College</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{preview.map((row) => (
						<TableRow key={row.studentId}>
							<TableHead scope="row">
								{row.firstName} {row.lastName}
							</TableHead>
							<TableCell label="Student ID">{row.studentId}</TableCell>
							<TableCell className="break-all">{row.email}</TableCell>
							<TableCell label="College">{collegeName(row.college)}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
			<Button onClick={onImport} disabled={importing} className="self-start">
				Import {plural(totalRows, "voter")}
			</Button>
		</>
	);
}
