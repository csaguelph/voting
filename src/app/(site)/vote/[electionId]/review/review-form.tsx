"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { Page } from "@/components/layouts/page";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Loading } from "@/components/ui/message";
import { BallotCircle, BallotPanel } from "@/components/voting/ballot-panel";
import {
	type Ballot,
	questionAnchor,
} from "@/components/voting/ballot-question";
import {
	EMPTY_REPORT,
	type ReportDraft,
	ReportFields,
} from "@/components/voting/report-fields";
import { useMarks } from "@/hooks/use-marks";
import { setSessionItem } from "@/hooks/use-session-item";
import { plural } from "@/lib/format";
import { type ReportInput, reportError } from "@/lib/reports";
import type { Mark } from "@/lib/voting/marks";
import { type Receipt, receiptKey } from "@/lib/voting/receipt";
import { api } from "@/trpc/react";

/** The last look at the ballot before it's submitted */
export function ReviewForm({
	electionId,
	ballots,
}: {
	electionId: string;
	ballots: Ballot[];
}) {
	const router = useRouter();
	const { marks, ready, clearMarks } = useMarks();
	// An optional report to the CRO, sent with the ballot
	const [reporting, setReporting] = useState(false);
	const [report, setReport] = useState<ReportDraft>(EMPTY_REPORT);
	const [reportProblem, setReportProblem] =
		useState<ReturnType<typeof reportError>>(null);
	const reasonRef = useRef<HTMLSelectElement>(null);
	const detailsRef = useRef<HTMLTextAreaElement>(null);

	const castVotes = api.vote.castVotes.useMutation({
		onSuccess: (data) => {
			const receipt: Receipt = {
				votedAt: data.votedAt.toISOString(),
				votes: data.votes.map(({ ballotId, voteHash }) => ({
					ballotId,
					title: ballots.find((b) => b.id === ballotId)?.title ?? "Ballot",
					voteHash,
				})),
				reported: data.reported,
			};
			setSessionItem(receiptKey(electionId), JSON.stringify(receipt));
			router.push(`/vote/${electionId}/receipt`);
			clearMarks();
		},
	});

	const votes = ballots.flatMap((ballot) => {
		const mark = marks[ballot.id];
		return mark ? [{ ballotId: ballot.id, voteData: mark }] : [];
	});
	const blank = ballots.length - votes.length;
	// Stay on "Submitting" while the receipt opens
	const submitting = castVotes.isPending || castVotes.isSuccess;

	const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (reporting) {
			const problem = reportError(report);
			setReportProblem(problem);
			if (problem) {
				(problem.field === "reason" ? reasonRef : detailsRef).current?.focus();
				return;
			}
		}
		castVotes.mutate({
			electionId,
			votes,
			report: reporting
				? {
						reason: report.reason as ReportInput["reason"],
						details: report.details.trim(),
					}
				: undefined,
		});
	};

	return (
		<Page
			width="narrow"
			back={{ href: `/vote/${electionId}`, label: "Back to my ballot" }}
			title="Check your ballot"
			description="Nothing is sent until you submit. After that you can't change it."
		>
			{!ready || castVotes.isSuccess ? (
				<Loading>
					{castVotes.isSuccess
						? "Opening your receipt…"
						: "Loading your ballot…"}
				</Loading>
			) : (
				<>
					{blank > 0 && (
						<Alert
							variant="warning"
							title={
								votes.length === 0
									? "Your whole ballot is blank"
									: `You left ${plural(blank, "question")} blank`
							}
						>
							<p>
								If you submit now, we'll record that you abstained on{" "}
								{blank === 1 ? "it" : "them"}.
							</p>
						</Alert>
					)}

					{ballots.map((ballot) => (
						<Answer
							key={ballot.id}
							ballot={ballot}
							mark={marks[ballot.id]}
							changeHref={`/vote/${electionId}#${questionAnchor(ballot.id)}`}
						/>
					))}

					<Card>
						<form onSubmit={handleSubmit} noValidate className="space-y-4">
							<p className="font-semibold">
								By submitting, you confirm that you filled this ballot out
								yourself.
							</p>
							<label
								htmlFor="report-ballot"
								className="flex min-h-11 cursor-pointer items-center gap-3"
							>
								<Checkbox
									id="report-ballot"
									checked={reporting}
									onCheckedChange={(checked) => {
										setReporting(checked === true);
										setReportProblem(null);
									}}
								/>
								Someone else filled it out, or pressured me. Report this ballot
								to the CRO.
							</label>
							{reporting && (
								<>
									<p>
										The Chief Returning Officer (CRO) will see your name and
										email with this report, and may link this ballot to you
										while they investigate. They'll follow up with you.
									</p>
									<ReportFields
										idPrefix="submit-report"
										value={report}
										onChange={(value) => {
											setReport(value);
											if (reportProblem) setReportProblem(reportError(value));
										}}
										error={reportProblem}
										reasonRef={reasonRef}
										detailsRef={detailsRef}
									/>
								</>
							)}
							{castVotes.isError && (
								<Alert variant="destructive" role="alert">
									<p>{castVotes.error.message}</p>
									{/* The student ID confirmation expired while they were
									    voting. Their marks are kept for when they return. */}
									{castVotes.error.data?.code === "PRECONDITION_FAILED" && (
										<Link
											href={`/vote/${electionId}`}
											className="font-medium underline underline-offset-4"
										>
											Confirm your student ID
										</Link>
									)}
								</Alert>
							)}
							<Button
								type="submit"
								size="lg"
								className="w-full"
								disabled={submitting}
							>
								{submitting ? "Submitting…" : "Submit my ballot"}
							</Button>
						</form>
					</Card>
				</>
			)}
		</Page>
	);
}

/** One question, with the answer shown as it was marked */
function Answer({
	ballot,
	mark,
	changeHref,
}: {
	ballot: Ballot;
	mark: Mark | undefined;
	changeHref: string;
}) {
	return (
		<section aria-label={ballot.title}>
			<Card>
				<CardHeader className="flex-nowrap items-center">
					<CardTitle>{ballot.title}</CardTitle>
					<Button asChild variant="link" size="inline">
						<Link href={changeHref}>
							{mark ? "Change" : "Answer"}
							<span className="sr-only"> {ballot.title}</span>
						</Link>
					</Button>
				</CardHeader>
				{!mark ? (
					<Badge variant="warning">
						<TriangleAlert aria-hidden="true" />
						Left blank
					</Badge>
				) : (
					<BallotPanel as={mark.type === "RANKED" ? "ol" : "ul"}>
						{mark.type === "RANKED" ? (
							mark.rankings.map((id, index) => (
								<li key={id} className="flex items-center gap-3 px-4 py-2">
									<BallotCircle rank={index + 1} />
									<span className="min-w-0 font-semibold">
										{ballot.candidates.find((c) => c.id === id)?.name}
									</span>
								</li>
							))
						) : (
							<li className="flex items-center gap-3 px-4 py-2">
								<BallotCircle marked />
								<span className="font-semibold">
									{{ YES: "Yes", NO: "No", ABSTAIN: "Abstain" }[mark.type]}
								</span>
							</li>
						)}
					</BallotPanel>
				)}
			</Card>
		</section>
	);
}
