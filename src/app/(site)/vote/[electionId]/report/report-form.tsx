"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Page } from "@/components/layouts/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ComplaintLink } from "@/components/voting/complaint-link";
import {
	type ReportDraft,
	ReportFields,
} from "@/components/voting/report-fields";
import {
	type PageReportSource,
	type ReportInput,
	reportError,
} from "@/lib/reports";
import { api } from "@/trpc/react";

export function ReportForm({
	electionId,
	electionName,
	source,
	defaultReason,
}: {
	electionId: string;
	electionName: string;
	source: PageReportSource;
	defaultReason: string;
}) {
	const [report, setReport] = useState<ReportDraft>({
		reason: defaultReason,
		details: "",
	});
	const [fieldError, setFieldError] =
		useState<ReturnType<typeof reportError>>(null);
	const reasonRef = useRef<HTMLSelectElement>(null);
	const detailsRef = useRef<HTMLTextAreaElement>(null);
	const sentRef = useRef<HTMLHeadingElement>(null);

	const fileReport = api.report.file.useMutation();
	const sent = fileReport.isSuccess;

	useEffect(() => {
		if (sent) sentRef.current?.focus();
	}, [sent]);

	// Warn before leaving with a report typed but not sent
	const dirty =
		!sent && (report.reason !== defaultReason || report.details.trim() !== "");
	useEffect(() => {
		if (!dirty) return;
		// Closing the tab or reloading
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		// In-app links (Next.js navigates without unloading the page). Runs in
		// the capture phase, before the link's own handler.
		const confirmLeave = (e: MouseEvent) => {
			if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
				return; // Opens elsewhere, e.g. a new tab
			}
			const link = (e.target as Element | null)?.closest("a[href]");
			if (!link || link.getAttribute("target") === "_blank") return;
			if (!window.confirm("Leave without sending your report to the CRO?")) {
				e.preventDefault();
				e.stopPropagation();
			}
		};
		window.addEventListener("beforeunload", warn);
		document.addEventListener("click", confirmLeave, true);
		return () => {
			window.removeEventListener("beforeunload", warn);
			document.removeEventListener("click", confirmLeave, true);
		};
	}, [dirty]);

	const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const problem = reportError(report);
		setFieldError(problem);
		if (problem) {
			(problem.field === "reason" ? reasonRef : detailsRef).current?.focus();
			return;
		}
		fileReport.mutate({
			electionId,
			source,
			report: {
				reason: report.reason as ReportInput["reason"],
				details: report.details.trim(),
			},
		});
	};

	if (sent) {
		return (
			<Page width="narrow" title="Report sent" titleRef={sentRef}>
				<Card>
					<p>
						Thank you. The Chief Returning Officer will follow up with you at{" "}
						<strong className="font-semibold break-all">
							{fileReport.data.email}
						</strong>
						.
					</p>
					<Button asChild variant="outline" className="self-start">
						<Link href="/dashboard">Back to my elections</Link>
					</Button>
				</Card>
			</Page>
		);
	}

	return (
		<Page
			width="narrow"
			title="Report a problem to the CRO"
			description={electionName}
		>
			<p>
				Tell the Chief Returning Officer (CRO) if someone else voted for you,
				asked for your phone or login, or pressured you while you voted. They
				will see your name and email with this report, may link your ballot to
				you while they investigate, and will follow up with you.
			</p>
			<p>
				To report a candidate or volunteer for breaking other campaign rules,
				use the elections complaint form at <ComplaintLink />
			</p>

			<Card>
				<form onSubmit={handleSubmit} noValidate className="space-y-4">
					<ReportFields
						idPrefix="report"
						value={report}
						onChange={(value) => {
							setReport(value);
							if (fieldError) setFieldError(reportError(value));
						}}
						error={fieldError}
						reasonRef={reasonRef}
						detailsRef={detailsRef}
					/>

					{fileReport.isError && (
						<Alert variant="destructive" role="alert">
							<p>{fileReport.error.message}</p>
						</Alert>
					)}

					<div className="flex flex-wrap gap-3">
						<Button type="submit" disabled={fileReport.isPending}>
							{fileReport.isPending ? "Sending…" : "Send report"}
						</Button>
						<Button asChild variant="outline">
							<Link href="/dashboard">Cancel</Link>
						</Button>
					</div>
				</form>
			</Card>
		</Page>
	);
}
