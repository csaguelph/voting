import Link from "next/link";
import { redirect } from "next/navigation";

import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatSpokenInAppTz } from "@/lib/datetime";
import { VoteErrorCode } from "@/lib/voting/validator";
import { auth } from "@/server/auth";
import { api } from "@/trpc/server";
import { BallotForm } from "./ballot-form";
import { BeforeYouVote } from "./before-you-vote";

export default async function VotePage({
	params,
}: {
	params: Promise<{ electionId: string }>;
}) {
	const session = await auth();
	const { electionId } = await params;

	if (!session?.user?.email) {
		redirect(`/auth/signin?callbackUrl=/vote/${electionId}`);
	}

	const eligibility = await api.vote
		.checkEligibility({ electionId })
		.catch((error: unknown) => {
			console.error("Error loading voting page:", error);
			return null;
		});

	if (!eligibility) {
		return (
			<CannotVote title="We couldn't load this election">
				<p>Please try again in a few minutes.</p>
			</CannotVote>
		);
	}

	if (!eligibility.eligible) {
		return (
			<CannotVote
				title={
					eligibility.errorCode === VoteErrorCode.ELECTION_NOT_ACTIVE
						? "Voting is paused"
						: eligibility.hasVoted
							? "You have already voted"
							: "You can't vote in this election"
				}
			>
				<p>
					{eligibility.reason ||
						"You are not eligible to vote in this election."}
				</p>
				{eligibility.hasVoted && eligibility.votedAt && (
					<p>You voted on {formatSpokenInAppTz(eligibility.votedAt)}</p>
				)}
				{eligibility.hasVoted && (
					<p>
						Didn't vote, or someone else filled out your ballot?{" "}
						<Link
							href={`/vote/${electionId}/report?from=already-voted`}
							className="font-medium text-primary underline underline-offset-4"
						>
							Report it to the CRO
						</Link>
					</p>
				)}
			</CannotVote>
		);
	}

	const { ballots, voter, identity } = eligibility;
	if (!ballots || !voter || !identity) {
		throw new Error("Missing ballots or voter data");
	}

	if (ballots.length === 0) {
		return (
			<CannotVote title="There is nothing to vote on yet">
				<p>
					You are on the voters list, but this election has no ballots for you.
					They may not be ready yet, or they may all be for other colleges.
				</p>
				<p>
					If you think this is a mistake, contact the Chief Returning Officer.
				</p>
			</CannotVote>
		);
	}

	if (!identity.confirmed) {
		return (
			<BeforeYouVote
				electionId={electionId}
				voterName={`${voter.firstName} ${voter.lastName}`}
				lockedUntil={identity.lockedUntil}
			/>
		);
	}

	return <BallotForm electionId={electionId} ballots={ballots} voter={voter} />;
}

/** Why the ballot isn't shown, and a way back */
function CannotVote({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<Page width="narrow" title={title}>
			<Card>
				{children}
				<Button asChild variant="outline" className="self-start">
					<Link href="/dashboard">Back to my elections</Link>
				</Button>
			</Card>
		</Page>
	);
}
