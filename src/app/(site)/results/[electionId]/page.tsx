"use client";

import { useParams } from "next/navigation";
import { useState } from "react";

import { CandidateStatusBadge } from "@/components/candidate-status-badge";
import { Page } from "@/components/layouts/page";
import { ResultsTable } from "@/components/results/results-table";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { DefinitionList } from "@/components/ui/definition-list";
import { Loading } from "@/components/ui/message";
import { Stat, Stats } from "@/components/ui/stats";
import { formatSpokenInAppTz } from "@/lib/datetime";
import { formatCount, formatPercent } from "@/lib/format";
import { api } from "@/trpc/react";

/** An election's results, public once an admin publishes them */
export default function PublicResultsPage() {
	const { electionId } = useParams<{ electionId: string }>();
	const [showCharts, setShowCharts] = useState(false);
	const {
		data: results,
		isLoading,
		error,
	} = api.results.getElectionResults.useQuery({ electionId });

	if (isLoading) {
		return (
			<Page title="Election results">
				<Loading>Loading results…</Loading>
			</Page>
		);
	}

	if (!results) {
		return (
			<Page
				width="narrow"
				title="Results not available"
				description={error?.message ?? "Results have not been published yet."}
			/>
		);
	}

	return (
		<Page
			title={results.electionName}
			description={
				results.publishedAt
					? `Unofficial election results, published ${formatSpokenInAppTz(results.publishedAt)}`
					: "Unofficial election results"
			}
			actions={
				<Button
					variant="outline"
					aria-pressed={showCharts}
					onClick={() => setShowCharts(!showCharts)}
				>
					Show charts
				</Button>
			}
		>
			<Alert title="These results are unofficial">
				<p>
					They will be deemed official after approval by the CSA Board of
					Directors at the next board meeting.
				</p>
			</Alert>

			<Stats>
				<Stat
					label="Voter turnout"
					value={formatPercent(results.turnoutPercentage)}
					detail={`${formatCount(results.totalVoted)} of ${formatCount(results.totalEligibleVoters)} students`}
				/>
				<Stat
					label="Ballots"
					value={results.ballots.length}
					detail="Positions and referendums"
				/>
				<Stat
					label="Votes cast"
					value={formatCount(
						results.ballots.reduce((sum, b) => sum + b.totalVotes, 0),
					)}
					detail="Across all ballots"
				/>
			</Stats>

			{results.ballots.map((ballot) => (
				<ResultsTable
					key={ballot.ballotId}
					ballot={ballot}
					showCharts={showCharts}
				/>
			))}

			{results.withdrawalsAndDisqualifications?.length > 0 && (
				<Card>
					<CardTitle>Withdrawals and disqualifications</CardTitle>
					<p className="max-w-prose text-muted-foreground">
						These candidates withdrew or were disqualified. They remain on the
						ballot, and votes for them count toward quorum only. On ranked
						choice ballots, votes flow to the voter's next choice.
					</p>
					<ul className="divide-y">
						{results.withdrawalsAndDisqualifications.map((w) => (
							<li key={`${w.ballotId}-${w.candidateId}`} className="py-3">
								<div className="flex flex-wrap items-center gap-2">
									<span className="font-semibold">{w.candidateName}</span>
									<CandidateStatusBadge status={w.status} />
									<span className="text-muted-foreground">{w.ballotTitle}</span>
								</div>
								{w.statusReason && (
									<p className="text-muted-foreground">{w.statusReason}</p>
								)}
							</li>
						))}
					</ul>
				</Card>
			)}

			<Card>
				<CardTitle>Transparency and verification</CardTitle>
				<p className="max-w-prose">
					The CSA Voting Platform is committed to transparency and
					verifiability. All votes are anonymously recorded and can be verified
					using cryptographic hashes.
				</p>
				<DefinitionList
					items={[
						{
							term: "Data integrity",
							text: "All votes are cryptographically hashed and stored immutably. No votes can be modified after casting.",
						},
						{
							term: "Voter anonymity",
							text: "Vote records are completely anonymous. There is no way to link a vote to a specific voter's identity.",
						},
					]}
				/>
				<p className="text-muted-foreground">
					For questions about these results, please contact the Chief Returning
					Officer (CRO) at the Central Student Association.
				</p>
			</Card>
		</Page>
	);
}
