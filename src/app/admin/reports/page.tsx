import { Mail } from "lucide-react";
import Link from "next/link";

import { Page } from "@/components/layouts/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Empty } from "@/components/ui/message";
import { Pagination } from "@/components/ui/pagination";
import { requireCRO } from "@/lib/auth/permissions";
import { formatInAppTz } from "@/lib/datetime";
import { REPORT_REASON_LABELS, REPORT_SOURCE_LABELS } from "@/lib/reports";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/server";
import { ReportStatusButton } from "./report-status-button";

const FILTERS = [
	{
		value: "open",
		label: "Open",
		status: "OPEN",
		empty: "No open reports.",
	},
	{
		value: "resolved",
		label: "Resolved",
		status: "RESOLVED",
		empty: "No resolved reports yet.",
	},
	{ value: "all", label: "All", status: undefined, empty: "No reports yet." },
] as const;

/**
 * Voters' reports about their own ballots (e.g. someone else voted for them),
 * for the CRO to follow up on. CRO only: reports name the voter.
 */
export default async function ReportsPage({
	searchParams,
}: {
	searchParams: Promise<{ status?: string; page?: string }>;
}) {
	await requireCRO();
	const { status, page: pageParam } = await searchParams;
	const filter = FILTERS.find((f) => f.value === status) ?? FILTERS[0];
	// 1-based in the URL
	const page = Math.max(1, Math.floor(Number(pageParam)) || 1);
	const { reports, total, openCount, pageSize } = await api.report.list({
		status: filter.status,
		page: page - 1,
	});
	const pageHref = (n: number) =>
		`/admin/reports?status=${filter.value}${n > 1 ? `&page=${n}` : ""}`;

	return (
		<Page
			title="Reports"
			description="Students reporting a problem with their own ballot, such as someone else voting for them. Follow up with each student by email. Reports are for investigation only and never change the count."
		>
			<nav aria-label="Filter reports" className="flex flex-wrap gap-2">
				{FILTERS.map((f) => (
					<Button
						key={f.value}
						asChild
						variant={f === filter ? "default" : "outline"}
					>
						<Link
							href={`/admin/reports?status=${f.value}`}
							aria-current={f === filter ? "page" : undefined}
						>
							{f.label}
							{f.value === "open" && ` (${openCount})`}
						</Link>
					</Button>
				))}
			</nav>

			{reports.length > 0 ? (
				<>
					<ul className="space-y-4">
						{reports.map((report) => (
							<li key={report.id}>
								<ReportCard report={report} />
							</li>
						))}
					</ul>
					<Pagination
						page={page}
						pageSize={pageSize}
						total={total}
						noun="reports"
						hrefFor={pageHref}
					/>
				</>
			) : page > 1 ? (
				<Empty
					action={
						<Button asChild variant="outline">
							<Link href={pageHref(1)}>Go to the first page</Link>
						</Button>
					}
				>
					No reports on this page.
				</Empty>
			) : (
				<Empty>{filter.empty}</Empty>
			)}
		</Page>
	);
}

function ReportCard({
	report,
}: {
	report: RouterOutputs["report"]["list"]["reports"][number];
}) {
	const isOpen = report.status === "OPEN";
	return (
		<Card>
			<CardHeader>
				<CardTitle>{REPORT_REASON_LABELS[report.reason]}</CardTitle>
				<Badge variant={isOpen ? "warning" : "success"}>
					{isOpen ? "Open" : "Resolved"}
				</Badge>
				<CardDescription>
					{formatInAppTz(report.createdAt)}, {report.election.name},{" "}
					{REPORT_SOURCE_LABELS[report.source]}
				</CardDescription>
			</CardHeader>
			<div className="flex flex-wrap items-center gap-x-4">
				<span className="font-semibold">{report.voterName}</span>
				<Button asChild variant="link" size="inline" className="min-w-0">
					<a href={`mailto:${report.voterEmail}`}>
						<Mail aria-hidden="true" />
						<span className="min-w-0 break-all">{report.voterEmail}</span>
					</a>
				</Button>
			</div>
			{report.details ? (
				<p className="rounded-md bg-muted p-3 whitespace-pre-wrap">
					{report.details}
				</p>
			) : (
				<p className="text-muted-foreground">No details given.</p>
			)}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<ReportStatusButton id={report.id} status={report.status} />
				{report.resolvedAt && !isOpen && (
					<p className="text-muted-foreground">
						Resolved {formatInAppTz(report.resolvedAt)}
						{report.resolvedByEmail && ` by ${report.resolvedByEmail}`}
					</p>
				)}
			</div>
		</Card>
	);
}
