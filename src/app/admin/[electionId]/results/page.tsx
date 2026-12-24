"use client";

import { Download, Eye, Lock } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Columns } from "@/components/layouts/columns";
import { Page } from "@/components/layouts/page";
import { RecordDrawDialog } from "@/components/results/record-draw-dialog";
import { ResultsTable } from "@/components/results/results-table";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, Loading } from "@/components/ui/message";
import { formatSpokenInAppTz } from "@/lib/datetime";
import { downloadText } from "@/lib/download";
import { formatCount, formatPercent } from "@/lib/format";
import type { BallotResult } from "@/lib/results/calculator";
import { describeOutcome } from "@/lib/results/outcome";
import { cn } from "@/lib/utils";
import { api, type RouterOutputs } from "@/trpc/react";

type Results = RouterOutputs["results"]["getElectionResults"];

/** Check the count, finalize it, then publish it */
export default function StaffResultsPage() {
	const { electionId } = useParams<{ electionId: string }>();
	const { data: results, error } = api.results.getElectionResults.useQuery({
		electionId,
	});

	if (!results) {
		return (
			<Page title="Results">
				{error ? (
					<Empty>Couldn't load results. {error.message}</Empty>
				) : (
					<Loading>Loading results…</Loading>
				)}
			</Page>
		);
	}

	const turnout = `${formatCount(results.totalVoted)} of ${formatCount(results.totalEligibleVoters)} students voted (${formatPercent(results.turnoutPercentage)}).`;

	if (results.endTime > new Date()) {
		return (
			<Page title="Results" description={results.electionName}>
				<Alert title="Results are hidden until voting closes">
					<p>
						Vote counts and winners will show here after voting closes{" "}
						{formatSpokenInAppTz(results.endTime)}, so nothing can influence the
						vote. So far {turnout}
					</p>
				</Alert>
			</Page>
		);
	}

	return (
		<Page
			title="Results"
			description={
				<>
					<p>{results.electionName}</p>
					<p>Voting closed. {turnout}</p>
				</>
			}
			badges={
				results.isPublished ? (
					<Badge variant="success">
						<Eye aria-hidden="true" />
						Published
					</Badge>
				) : results.isFinalized ? (
					<Badge>
						<Lock aria-hidden="true" />
						Finalized
					</Badge>
				) : (
					<Badge variant="warning">Not finalized</Badge>
				)
			}
			actions={
				<>
					<ExportMenu electionId={electionId} />
					<NextStep electionId={electionId} results={results} />
				</>
			}
		>
			<ResultsStatus results={results} />
			{results.ballots.length === 0 ? (
				<Empty>This election has no ballots.</Empty>
			) : (
				<BallotResults electionId={electionId} results={results} />
			)}
		</Page>
	);
}

/** Where the results are on the way to being public */
function ResultsStatus({ results }: { results: Results }) {
	if (results.isPublished) {
		return (
			<Alert variant="success" title="Results are public">
				{results.publishedAt && (
					<p>Published {formatSpokenInAppTz(results.publishedAt)}</p>
				)}
			</Alert>
		);
	}
	return results.isFinalized ? (
		<Alert title="Ready to publish">
			<p>The results are finalized. Students see nothing until you publish.</p>
		</Alert>
	) : (
		<Alert title="Check the count, then finalize it">
			<p>
				Once finalized, results cannot be changed. Students see nothing until
				you publish.
			</p>
		</Alert>
	);
}

/** Finalize, then publish. Published results can be taken down again. */
function NextStep({
	electionId,
	results,
}: {
	electionId: string;
	results: Results;
}) {
	const utils = api.useUtils();
	const done = (message: string) => async () => {
		await utils.results.getElectionResults.invalidate({ electionId });
		toast.success(message);
	};
	const finalize = api.results.finalizeResults.useMutation({
		onSuccess: done("Results finalized"),
	});
	const publish = api.results.publishResults.useMutation({
		onSuccess: done("Results published"),
	});
	const unpublish = api.results.unpublishResults.useMutation({
		onSuccess: done("Results unpublished"),
	});

	if (!results.isFinalized) {
		return (
			<ConfirmDialog
				key="finalize"
				trigger={
					<Button>
						<Lock aria-hidden="true" />
						Finalize results
					</Button>
				}
				title="Finalize results?"
				description="This will lock the results and prevent any further changes. This action cannot be undone. Make sure you have reviewed all results carefully before proceeding."
				confirmLabel="Finalize results"
				onConfirm={() => finalize.mutateAsync({ electionId })}
			/>
		);
	}
	return results.isPublished ? (
		<ConfirmDialog
			key="unpublish"
			trigger={<Button variant="outline">Unpublish results</Button>}
			title="Unpublish results?"
			description="This will hide the results from public view. Only admins will be able to see the results. You can publish them again later."
			confirmLabel="Unpublish results"
			destructive
			onConfirm={() => unpublish.mutateAsync({ electionId })}
		/>
	) : (
		<ConfirmDialog
			key="publish"
			trigger={
				<Button>
					<Eye aria-hidden="true" />
					Publish results
				</Button>
			}
			title="Publish results?"
			description="This will make the results visible to the public. All voters will be able to see the election outcomes. You can unpublish later if needed."
			confirmLabel="Publish results"
			onConfirm={() => publish.mutateAsync({ electionId })}
		/>
	);
}

function ExportMenu({ electionId }: { electionId: string }) {
	const { client } = api.useUtils();
	const input = { electionId };

	const save = async (
		load: () => Promise<{ content: string; filename: string; type?: string }>,
	) => {
		try {
			const { content, filename, type } = await load();
			downloadText(content, filename, type);
		} catch (error) {
			toast.error("Couldn't export the results", {
				description: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant="outline">
					<Download aria-hidden="true" />
					Export
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem
					onSelect={() =>
						save(async () => {
							const { csv, filename } =
								await client.results.exportResultsCSV.query(input);
							return { content: csv, filename, type: "text/csv" };
						})
					}
				>
					Spreadsheet (CSV)
				</DropdownMenuItem>
				<DropdownMenuItem
					onSelect={() =>
						save(async () => {
							const { json, filename } =
								await client.results.exportResultsJSON.query(input);
							return { content: json, filename, type: "application/json" };
						})
					}
				>
					Data (JSON)
				</DropdownMenuItem>
				<DropdownMenuItem
					onSelect={() =>
						save(async () => {
							const { report, filename } =
								await client.results.generateSummaryReport.query(input);
							return { content: report, filename };
						})
					}
				>
					Summary report
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** A list of ballots beside the result of the chosen one */
function BallotResults({
	electionId,
	results,
}: {
	electionId: string;
	results: Results;
}) {
	const [selectedId, setSelectedId] = useState<string>();
	const selected =
		results.ballots.find((b) => b.ballotId === selectedId) ??
		results.ballots[0];

	return (
		<Columns
			asideFirst
			aside={
				<nav aria-label="Ballots">
					<Card className="gap-1 p-2 sm:p-2">
						{results.ballots.map((ballot) => (
							<BallotButton
								key={ballot.ballotId}
								ballot={ballot}
								selected={ballot === selected}
								onClick={() => setSelectedId(ballot.ballotId)}
							/>
						))}
					</Card>
				</nav>
			}
		>
			{selected && (
				<ResultsTable
					ballot={selected}
					isAdmin
					showCharts
					tieBreakAction={
						selected.pendingTieBreak &&
						(results.canDecideTies ? (
							<RecordDrawDialog
								key={selected.ballotId}
								electionId={electionId}
								ballot={{
									...selected,
									pendingTieBreak: selected.pendingTieBreak,
								}}
							/>
						) : (
							<p className="font-semibold">Only the CRO can record the draw.</p>
						))
					}
				/>
			)}
		</Columns>
	);
}

function BallotButton({
	ballot,
	selected,
	onClick,
}: {
	ballot: BallotResult;
	selected: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			aria-current={selected}
			onClick={onClick}
			className={cn(
				"min-h-11 rounded-md border-l-4 px-3 py-2 text-left",
				selected
					? "border-primary bg-accent"
					: "border-transparent hover:bg-muted",
			)}
		>
			<span className="block font-semibold">{ballot.ballotTitle}</span>
			<span className="block text-muted-foreground">
				{describeOutcome(ballot)}
			</span>
		</button>
	);
}
