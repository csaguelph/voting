"use client";

import { Check, Clock } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Columns } from "@/components/layouts/columns";
import { Badge } from "@/components/ui/badge";
import { Bars } from "@/components/ui/bars";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Empty, Loading } from "@/components/ui/message";
import { Stat, Stats } from "@/components/ui/stats";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { collegeName } from "@/lib/constants/colleges";
import {
	formatDateForInput,
	formatDateInAppTz,
	formatSpokenInAppTz,
	formatTimeInAppTz,
	formatTimeLeft,
} from "@/lib/datetime";
import { formatCount, formatPercent, plural } from "@/lib/format";
import { api, type RouterOutputs } from "@/trpc/react";

type BallotQuorum =
	RouterOutputs["admin"]["getMonitoringData"]["ballotStats"][number];

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/**
 * Turnout and quorum, refreshed every 30 seconds until a minute after voting
 * closes, then every 5 minutes
 */
export function MonitoringDashboard({
	electionId,
	startTime,
	endTime,
	needsAttention,
}: {
	electionId: string;
	startTime: Date;
	endTime: Date;
	needsAttention?: ReactNode;
}) {
	const { data, error } = api.admin.getMonitoringData.useQuery(
		{ electionId },
		{
			// Votes submitted just before the deadline can be saved shortly after
			// it, hence the extra minute. The slow refresh after that picks up a
			// deadline extended from another computer.
			refetchInterval: (query) => {
				const latest = query.state.data;
				if (!latest) return 30 * SECOND;
				const closedFor =
					latest.lastUpdated.getTime() - latest.endTime.getTime();
				return closedFor <= MINUTE ? 30 * SECOND : 5 * MINUTE;
			},
		},
	);

	if (!data) {
		return error ? (
			<Empty>Couldn't load turnout. {error.message}</Empty>
		) : (
			<Loading>Loading turnout…</Loading>
		);
	}

	const now = data.lastUpdated;
	const currentEndTime = data.endTime ?? endTime;
	const votedOn = (date: Date) =>
		data.votedByDay.find(({ day }) => day === formatDateForInput(date))
			?.voted ?? 0;
	const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
	const reached = data.ballotStats.filter((b) => b.hasReachedQuorum).length;
	const short = data.ballotStats.length - reached;
	const [deadlineLabel, deadline] =
		startTime > now
			? (["Opens in", startTime] as const)
			: (["Closes in", currentEndTime] as const);

	return (
		<>
			<Stats>
				<Stat
					label="Turnout"
					value={formatPercent(data.turnoutPercentage)}
					detail={`${formatCount(data.totalVoted)} of ${formatCount(data.totalEligibleVoters)} students`}
				/>
				<Stat
					label="Voted today"
					value={formatCount(votedOn(now))}
					detail={`${formatCount(votedOn(yesterday))} yesterday`}
				/>
				<Stat
					label="Quorum reached"
					value={`${reached} of ${data.ballotStats.length}`}
					detail={
						short === 0
							? "No ballots short"
							: `${plural(short, "ballot")} still short`
					}
				/>
				{currentEndTime > now ? (
					<Stat
						label={deadlineLabel}
						value={formatTimeLeft(deadline.getTime() - now.getTime())}
						detail={formatSpokenInAppTz(deadline)}
					/>
				) : (
					<Stat
						label="Voting"
						value="Closed"
						detail={formatSpokenInAppTz(currentEndTime)}
					/>
				)}
			</Stats>

			<Columns
				aside={
					<>
						{needsAttention}
						{data.votedByDay.length > 0 && (
							<Card>
								<CardTitle>Students who voted, by day</CardTitle>
								<Bars
									items={data.votedByDay.map(({ day, voted }) => ({
										id: day,
										// Midday, so the date is the same in every time zone
										label: formatDateInAppTz(new Date(`${day}T17:00:00Z`), {
											weekday: "short",
											year: undefined,
											month: "short",
											day: "numeric",
										}),
										value: voted,
										text: formatCount(voted),
									}))}
								/>
							</Card>
						)}
					</>
				}
			>
				{data.totalEligibleVoters === 0 && (
					<Empty
						action={
							<Button asChild>
								<Link href={`/admin/${electionId}/voters`}>Import voters</Link>
							</Button>
						}
					>
						There are no voters yet, so no one can vote.
					</Empty>
				)}
				{data.ballotStats.length === 0 ? (
					<Empty
						action={
							<Button asChild>
								<Link href={`/admin/${electionId}/ballots`}>
									Set up ballots
								</Link>
							</Button>
						}
					>
						There are no ballots yet.
					</Empty>
				) : (
					<Card>
						<CardTitle>Quorum, furthest behind first</CardTitle>
						<QuorumTable ballots={data.ballotStats} />
					</Card>
				)}
				{data.collegeData.length > 0 && (
					<Card>
						<CardTitle>Turnout by college</CardTitle>
						<Bars
							max={100}
							items={[...data.collegeData]
								.sort((a, b) => b.turnoutPercentage - a.turnoutPercentage)
								.map((college) => ({
									id: college.college,
									label: collegeName(college.college),
									value: college.turnoutPercentage,
									text: (
										<>
											<span className="text-sm text-muted-foreground">
												{formatCount(college.voted)} of{" "}
												{formatCount(college.eligible)}
											</span>{" "}
											{formatPercent(college.turnoutPercentage)}
										</>
									),
								}))}
						/>
					</Card>
				)}
			</Columns>

			<p className="text-sm text-muted-foreground">
				Updated at {formatTimeInAppTz(now)}.
				{currentEndTime >= now
					? " Refreshes every 30 seconds."
					: " Voting has closed."}
			</p>
		</>
	);
}

/** Voters a ballot still needs to reach quorum */
const shortBy = (ballot: BallotQuorum) =>
	ballot.hasReachedQuorum
		? 0
		: Math.max(0, ballot.quorumThreshold - ballot.participatedCount);

function QuorumTable({ ballots }: { ballots: BallotQuorum[] }) {
	return (
		<Table caption="Quorum by ballot">
			<TableHeader>
				<TableRow>
					<TableHead>Ballot</TableHead>
					<TableHead numeric>Students voted</TableHead>
					<TableHead numeric>Needed</TableHead>
					<TableHead>Quorum</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{[...ballots]
					.sort((a, b) => shortBy(b) - shortBy(a))
					.map((ballot) => (
						<TableRow key={ballot.id}>
							<TableHead scope="row">
								{ballot.title}
								<span className="block text-sm font-normal text-muted-foreground">
									{ballot.college
										? `${collegeName(ballot.college)} students`
										: "All students"}
									, {ballot.quorumPercentage}%
								</span>
							</TableHead>
							<TableCell numeric label="Students voted">
								{formatCount(ballot.participatedCount)}
							</TableCell>
							<TableCell numeric label="Needed">
								{formatCount(ballot.quorumThreshold)}
							</TableCell>
							<TableCell className="whitespace-nowrap">
								{ballot.hasReachedQuorum ? (
									<Badge variant="success">
										<Check aria-hidden="true" />
										Reached
									</Badge>
								) : ballot.eligibleVoters === 0 ? (
									<Badge>No eligible voters</Badge>
								) : (
									<Badge variant="warning">
										<Clock aria-hidden="true" />
										{formatCount(shortBy(ballot))} more needed
									</Badge>
								)}
							</TableCell>
						</TableRow>
					))}
			</TableBody>
		</Table>
	);
}
