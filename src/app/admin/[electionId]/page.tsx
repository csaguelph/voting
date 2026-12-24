import Link from "next/link";
import { notFound } from "next/navigation";

import { ExtendDeadlineDialog } from "@/components/admin/extend-deadline-dialog";
import { MonitoringDashboard } from "@/components/admin/monitoring-dashboard";
import { VotingPauseToggle } from "@/components/admin/voting-pause-toggle";
import { ElectionStatusBadge } from "@/components/election-status-badge";
import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth/permissions";
import { formatSpokenInAppTz } from "@/lib/datetime";
import { REPORT_REASON_LABELS } from "@/lib/reports";
import { api } from "@/trpc/server";

/** An election's overview: how voting is going, and what needs doing */
export default async function ElectionOverviewPage({
	params,
}: {
	params: Promise<{ electionId: string }>;
}) {
	const session = await requireAdmin();
	const { electionId } = await params;
	const election = await api.election.getById({ id: electionId });
	if (!election) notFound();

	const now = new Date();
	const hasEnded = election.endTime <= now;
	const isLive = election.startTime <= now && !hasEnded;

	return (
		<Page
			title={election.name}
			badges={<ElectionStatusBadge {...election} />}
			description={election.description}
			actions={
				!hasEnded && (
					<>
						<VotingPauseToggle
							electionId={electionId}
							isActive={election.isActive}
						/>
						{isLive && (
							<ExtendDeadlineDialog
								electionId={electionId}
								currentEndTime={election.endTime}
							/>
						)}
					</>
				)
			}
		>
			<MonitoringDashboard
				electionId={electionId}
				startTime={election.startTime}
				endTime={election.endTime}
				needsAttention={
					// Reports name the voter, so only the CRO sees them
					session.user.role === "CRO" && <OpenReports electionId={electionId} />
				}
			/>
		</Page>
	);
}

/** The latest open reports about this election */
async function OpenReports({ electionId }: { electionId: string }) {
	const { reports, openCount } = await api.report.list({
		electionId,
		status: "OPEN",
	});
	return (
		<Card>
			<CardTitle>Needs attention</CardTitle>
			{openCount === 0 ? (
				<p className="text-muted-foreground">No open reports from voters.</p>
			) : (
				<>
					<ul className="divide-y">
						{reports.slice(0, 3).map((report) => (
							<li key={report.id} className="py-2">
								<p className="font-semibold">
									{REPORT_REASON_LABELS[report.reason]}
								</p>
								<p className="text-muted-foreground">
									Reported {formatSpokenInAppTz(report.createdAt)}
								</p>
							</li>
						))}
					</ul>
					<Button asChild variant="outline" className="self-start">
						<Link href="/admin/reports">Open reports ({openCount})</Link>
					</Button>
				</>
			)}
		</Card>
	);
}
