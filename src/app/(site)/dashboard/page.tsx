import { Check, Clock, Pause } from "lucide-react";
import Link from "next/link";
import { Page } from "@/components/layouts/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty } from "@/components/ui/message";
import { requireAuth } from "@/lib/auth/permissions";
import { collegeName } from "@/lib/constants/colleges";
import { formatSpokenInAppTz } from "@/lib/datetime";
import { plural } from "@/lib/format";
import { describeBallot } from "@/lib/voting/ballot";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/server";

type MyElection = RouterOutputs["election"]["getMyElections"][number];

/** A student's elections: what they can vote on now, and what's over */
export default async function DashboardPage() {
	const session = await requireAuth();
	const elections = await api.election.getMyElections();

	const now = new Date();
	const current = elections.filter((e) => e.endTime >= now);
	const past = elections.filter((e) => e.endTime < now);
	const student = elections[0];

	return (
		<Page
			width="narrow"
			title="My elections"
			description={
				student ? (
					<p>
						Signed in as {student.firstName} {student.lastName},{" "}
						{collegeName(student.college)}, student ID ending in{" "}
						{student.studentIdEnding}.
					</p>
				) : (
					<p>Signed in as {session.user.name ?? session.user.email}.</p>
				)
			}
		>
			{current.length === 0 ? (
				<Empty>There is no election open for you right now.</Empty>
			) : (
				current.map((election) => (
					<CurrentElection
						key={election.id}
						election={election}
						hasOpened={election.startTime <= now}
					/>
				))
			)}

			{past.length > 0 && (
				<Card>
					<CardTitle>Past elections</CardTitle>
					<ul className="divide-y">
						{past.map((election) => (
							<PastElection key={election.id} election={election} />
						))}
					</ul>
				</Card>
			)}
		</Page>
	);
}

function CurrentElection({
	election,
	hasOpened,
}: {
	election: MyElection;
	hasOpened: boolean;
}) {
	const { ballots } = election;
	const canVote = hasOpened && election.isActive && !election.hasVoted;

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-xl">{election.name}</CardTitle>
				{election.hasVoted ? (
					<Badge variant="success">
						<Check aria-hidden="true" />
						You voted
					</Badge>
				) : !election.isActive ? (
					<Badge variant="warning">
						<Pause aria-hidden="true" />
						Voting paused
					</Badge>
				) : !hasOpened ? (
					<Badge>
						<Clock aria-hidden="true" />
						Not open yet
					</Badge>
				) : null}
			</CardHeader>
			<p>
				{hasOpened ? "Voting closes " : "Voting opens "}
				<strong className="font-semibold">
					{formatSpokenInAppTz(
						hasOpened ? election.endTime : election.startTime,
					)}
				</strong>
			</p>
			{!election.hasVoted && ballots.length > 0 && (
				<div>
					<p className="pb-3 font-semibold">
						Your ballot has {plural(ballots.length, "question")}
					</p>
					<ol className="divide-y border-y">
						{ballots.map((ballot, index) => (
							<li key={ballot.id} className="py-2">
								<p className="font-semibold">
									{index + 1}. {ballot.title}
								</p>
								<p className="text-muted-foreground">
									{describeBallot({
										...ballot,
										candidateCount: ballot._count.candidates,
									})}
								</p>
							</li>
						))}
					</ol>
				</div>
			)}
			{canVote && (
				<Button asChild size="lg" className="w-full">
					<Link href={`/vote/${election.id}`}>
						Get my ballot
						<span className="sr-only"> for {election.name}</span>
					</Link>
				</Button>
			)}
			{!election.isActive && !election.hasVoted && (
				<p>Voting is paused. Please check back later.</p>
			)}
			<div className="flex flex-wrap gap-x-6">
				{election.hasVoted && (
					<Button asChild variant="link" size="inline">
						<Link href="/verify">Check my vote</Link>
					</Button>
				)}
				{hasOpened && (
					<Button asChild variant="link" size="inline">
						<Link href={`/vote/${election.id}/report?from=dashboard`}>
							Report a problem to the CRO
						</Link>
					</Button>
				)}
			</div>
		</Card>
	);
}

function PastElection({ election }: { election: MyElection }) {
	return (
		<li className="flex flex-wrap items-center justify-between gap-x-6 py-2">
			<div className="min-w-0">
				<p className="font-semibold">{election.name}</p>
				<p className="text-muted-foreground">
					{election.hasVoted ? "You voted" : "You did not vote"}
				</p>
			</div>
			<div className="flex flex-wrap gap-x-6">
				{election.isPublished && (
					<Button asChild variant="link" size="inline">
						<Link href={`/results/${election.id}`}>
							See results<span className="sr-only"> of {election.name}</span>
						</Link>
					</Button>
				)}
				{election.hasVoted && (
					<Button asChild variant="link" size="inline">
						<Link href="/verify">
							Check my vote<span className="sr-only"> in {election.name}</span>
						</Link>
					</Button>
				)}
			</div>
		</li>
	);
}
