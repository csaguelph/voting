import { Check, CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { CandidateStatusBadge } from "@/components/candidate-status-badge";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Bars } from "@/components/ui/bars";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { collegeName } from "@/lib/constants/colleges";
import { formatCount, formatPercent, percentOf, plural } from "@/lib/format";
import type {
	BallotResult,
	CandidateResult,
	ReferendumResult,
} from "@/lib/results/calculator";
import { describeTieBreaks } from "@/lib/results/formatter";

/**
 * One ballot's result. Below quorum the public sees only that quorum wasn't
 * met; staff see the counts too.
 */
export function ResultsTable({
	ballot,
	isAdmin = false,
	showCharts = false,
	tieBreakAction,
}: {
	ballot: BallotResult;
	isAdmin?: boolean;
	showCharts?: boolean;
	/** Shown in the pending-tie notice, e.g. the CRO's "record draw" button */
	tieBreakAction?: ReactNode;
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{ballot.ballotTitle}</CardTitle>
				{ballot.hasReachedQuorum ? (
					<Badge variant="success">
						<Check aria-hidden="true" />
						Quorum reached
					</Badge>
				) : (
					<Badge variant="warning">
						<CircleAlert aria-hidden="true" />
						Quorum not met
					</Badge>
				)}
			</CardHeader>
			<Turnout ballot={ballot} />
			{!ballot.hasReachedQuorum && isAdmin && (
				<Alert title="Only staff can see these counts">
					<p>The public will only see that quorum was not met.</p>
				</Alert>
			)}
			{(ballot.hasReachedQuorum || isAdmin) &&
				(ballot.referendum ? (
					<ReferendumResults referendum={ballot.referendum} />
				) : ballot.candidates ? (
					<>
						<CandidateResults ballot={ballot} candidates={ballot.candidates} />
						{showCharts && (
							<CandidateBars ballot={ballot} candidates={ballot.candidates} />
						)}
						<TieBreakNotes ballot={ballot} action={tieBreakAction} />
					</>
				) : (
					<p className="text-muted-foreground">No results available</p>
				))}
		</Card>
	);
}

function Turnout({ ballot }: { ballot: BallotResult }) {
	const { eligibleVoters, participatedCount, quorumThreshold } = ballot;
	const voters = ballot.college
		? `${collegeName(ballot.college)} students`
		: "students";
	if (eligibleVoters === 0) {
		return (
			<p className="text-muted-foreground">
				No eligible voters, so quorum does not apply.
			</p>
		);
	}
	return (
		<p className="text-muted-foreground tabular-nums">
			{formatCount(participatedCount)} of {formatCount(eligibleVoters)} {voters}{" "}
			voted ({formatPercent(percentOf(participatedCount, eligibleVoters))}).
			Quorum is {ballot.quorumPercentage}%, or{" "}
			{plural(quorumThreshold, "student")}.
		</p>
	);
}

function ReferendumResults({ referendum }: { referendum: ReferendumResult }) {
	return (
		<>
			{referendum.isTied ? (
				<Alert variant="warning" title="Tied result">
					<p>This referendum resulted in a tie and requires manual review.</p>
				</Alert>
			) : (
				<Badge variant={referendum.passed ? "success" : "destructive"}>
					{referendum.passed ? "Passed" : "Defeated"}
				</Badge>
			)}
			<Bars
				max={referendum.yes + referendum.no}
				items={[
					{
						id: "yes",
						label: "Yes",
						value: referendum.yes,
						text: `${formatCount(referendum.yes)} (${formatPercent(referendum.yesPercentage)})`,
					},
					{
						id: "no",
						label: "No",
						value: referendum.no,
						text: `${formatCount(referendum.no)} (${formatPercent(referendum.noPercentage)})`,
					},
				]}
			/>
		</>
	);
}

/** Seats are filled by points when a ballot has more than one */
const usesPoints = (ballot: BallotResult) =>
	ballot.seatsAvailable > 1 &&
	(ballot.candidates ?? []).some((c) => c.score !== undefined);

const isRunning = (candidate: CandidateResult) =>
	!candidate.status || candidate.status === "ACTIVE";

function CandidateResults({
	ballot,
	candidates,
}: {
	ballot: BallotResult;
	candidates: CandidateResult[];
}) {
	const points = usesPoints(ballot);
	const runningCount = candidates.filter(isRunning).length;
	const rounds = ballot.rankedChoiceDetails?.rounds ?? [];
	const countLabel = points
		? "Points"
		: rounds.length > 1
			? "First choices"
			: "Votes";
	// The first round is already shown as first choices
	const laterRounds = rounds.slice(1);

	return (
		<>
			<Table caption={`${ballot.ballotTitle} results`}>
				<TableHeader>
					<TableRow>
						<TableHead>Candidate</TableHead>
						<TableHead numeric>{countLabel}</TableHead>
						<TableHead numeric>Percentage</TableHead>
						{laterRounds.map(({ round }) => (
							<TableHead key={round} numeric>
								Round {round}
							</TableHead>
						))}
						<TableHead>Result</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{candidates.map((candidate) => {
						const running = isRunning(candidate);
						return (
							<TableRow key={candidate.candidateId}>
								<TableHead scope="row">{candidate.name}</TableHead>
								<TableCell numeric label={countLabel}>
									{running
										? formatCount(
												points ? (candidate.score ?? 0) : candidate.votes,
											)
										: "Not counted"}
								</TableCell>
								<TableCell numeric label="Percentage">
									{running
										? formatPercent(candidate.percentage)
										: "Not counted"}
								</TableCell>
								{laterRounds.map(({ round, voteCounts }) => {
									const count = voteCounts[candidate.candidateId];
									return (
										<TableCell key={round} numeric label={`Round ${round}`}>
											{count === undefined ? "Out" : formatCount(count)}
										</TableCell>
									);
								})}
								<TableCell>
									<CandidateOutcome candidate={candidate} />
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
			{points && (
				<p className="text-muted-foreground">
					{ballot.seatsAvailable} seats available. A 1st choice is worth{" "}
					{plural(runningCount, "point")}, and each choice after it one point
					less.
				</p>
			)}
		</>
	);
}

function CandidateOutcome({ candidate }: { candidate: CandidateResult }) {
	if (!isRunning(candidate)) {
		return <CandidateStatusBadge status={candidate.status} />;
	}
	if (candidate.isTied) return <Badge variant="warning">Tied</Badge>;
	return candidate.isWinner ? (
		<Badge variant="success">
			<Check aria-hidden="true" />
			Winner
		</Badge>
	) : null;
}

function CandidateBars({
	ballot,
	candidates,
}: {
	ballot: BallotResult;
	candidates: CandidateResult[];
}) {
	const points = usesPoints(ballot);
	return (
		<section
			aria-label={`${ballot.ballotTitle} chart`}
			className="space-y-3 border-t pt-4"
		>
			<h3 className="font-semibold">{points ? "Points" : "First choices"}</h3>
			<Bars
				items={candidates.filter(isRunning).map((candidate) => {
					const value = points ? (candidate.score ?? 0) : candidate.votes;
					return {
						id: candidate.candidateId,
						label: candidate.name,
						value,
						text: formatCount(value),
					};
				})}
			/>
		</section>
	);
}

function TieBreakNotes({
	ballot,
	action,
}: {
	ballot: BallotResult;
	action?: ReactNode;
}) {
	const pending = ballot.pendingTieBreak;
	const resolved = describeTieBreaks({ ...ballot, pendingTieBreak: undefined });

	const names = (ballot.candidates ?? [])
		.filter((c) => pending?.candidateIds.includes(c.candidateId))
		.map((c) => c.name);
	const where =
		pending?.kind === "EXCLUSION"
			? `for exclusion in round ${pending.round}`
			: pending && pending.select > 1
				? `for the last ${pending.select} seats`
				: "for the last seat";

	return (
		<>
			{pending && (
				<Alert role="status" variant="warning" title="Tie to be decided by lot">
					<p>
						{names.join(", ")} are tied {where}, and no earlier count separates
						them. Under CSA's tie-break rule the CRO decides this by lot before
						results are finalized.
					</p>
					{action}
				</Alert>
			)}
			{resolved.length > 0 && (
				<div className="space-y-1">
					<h3 className="font-semibold">How ties were broken</h3>
					<ul className="list-disc space-y-1 pl-5 text-muted-foreground">
						{resolved.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ul>
				</div>
			)}
		</>
	);
}
