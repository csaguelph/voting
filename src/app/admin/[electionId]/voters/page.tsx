import { notFound } from "next/navigation";

import { CSVUpload } from "@/components/admin/csv-upload";
import { VoterTable } from "@/components/admin/voter-table";
import { Page } from "@/components/layouts/page";
import { Card, CardTitle } from "@/components/ui/card";
import { Stat, Stats } from "@/components/ui/stats";
import { requireAdmin } from "@/lib/auth/permissions";
import { formatCount, formatPercent } from "@/lib/format";
import { api } from "@/trpc/server";

/** An election's voters list, and importing more voters from a file */
export default async function VotersPage({
	params,
}: {
	params: Promise<{ electionId: string }>;
}) {
	await requireAdmin();
	const { electionId } = await params;
	const [election, stats] = await Promise.all([
		api.election.getById({ id: electionId }),
		api.admin.getVoterStats({ electionId }),
	]);
	if (!election) notFound();

	return (
		<Page title="Voters" description={election.name}>
			<Stats>
				<Stat label="Total voters" value={formatCount(stats.totalVoters)} />
				<Stat label="Voted" value={formatCount(stats.totalVoted)} />
				<Stat label="Not yet" value={formatCount(stats.totalNotVoted)} />
				<Stat label="Turnout" value={formatPercent(stats.turnoutPercentage)} />
			</Stats>
			<Card>
				<CardTitle>Voters list</CardTitle>
				<VoterTable electionId={electionId} />
			</Card>
			<CSVUpload electionId={electionId} />
		</Page>
	);
}
