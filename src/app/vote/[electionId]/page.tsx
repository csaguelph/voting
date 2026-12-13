import Link from "next/link";
import { redirect } from "next/navigation";
import { formatInAppTz } from "@/lib/datetime";
import { VoteErrorCode } from "@/lib/voting/validator";
import { auth } from "@/server/auth";
import { api } from "@/trpc/server";
import { BeforeYouVote } from "./before-you-vote";
import { VotingInterface } from "./voting-interface";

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

	try {
		// Check eligibility and get ballots
		const eligibility = await api.vote.checkEligibility({ electionId });

		if (!eligibility.eligible) {
			return (
				<div className="container mx-auto max-w-2xl py-12">
					<div className="border-destructive/50 bg-destructive/10 rounded-lg border p-6">
						<h2 className="text-destructive text-xl font-semibold">
							{eligibility.errorCode === VoteErrorCode.ELECTION_NOT_ACTIVE
								? "Voting Paused"
								: "Not Eligible to Vote"}
						</h2>
						<p className="text-muted-foreground mt-2">
							{eligibility.reason ||
								"You are not eligible to vote in this election."}
						</p>
						{eligibility.hasVoted && eligibility.votedAt && (
							<p className="text-muted-foreground mt-4 text-sm">
								You voted on {formatInAppTz(new Date(eligibility.votedAt))}
							</p>
						)}
						{eligibility.hasVoted && (
							<p className="mt-4 text-sm">
								Didn't vote, or someone else filled out your ballot?{" "}
								<Link
									href={`/vote/${electionId}/report?from=already-voted`}
									className="font-medium underline underline-offset-4"
								>
									Report it to the CRO…
								</Link>
							</p>
						)}
					</div>
				</div>
			);
		}

		if (!eligibility.ballots || !eligibility.voter || !eligibility.identity) {
			throw new Error("Missing ballots or voter data");
		}

		// Check if there are no eligible ballots
		if (eligibility.ballots.length === 0) {
			return (
				<div className="container mx-auto max-w-2xl py-12">
					<div className="rounded-lg border border-blue-500/50 bg-blue-50 p-6">
						<h2 className="text-xl font-semibold text-blue-900">
							No Ballots Available
						</h2>
						<p className="mt-2 text-blue-800">
							You are eligible to vote in this election, but there are currently
							no ballots available for you to vote on.
						</p>
						<p className="mt-4 text-sm text-blue-700">This may occur if:</p>
						<ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-blue-700">
							<li>
								The only ballots are for a different college (e.g., Director
								positions for other colleges)
							</li>
							<li>No ballots have been created yet for this election</li>
							<li>All ballots have been removed by administrators</li>
						</ul>
						<p className="mt-4 text-sm text-blue-700">
							If you believe this is an error, please contact the election
							administrators.
						</p>
					</div>
				</div>
			);
		}

		if (!eligibility.identity.confirmed) {
			return (
				<BeforeYouVote
					electionId={electionId}
					voterName={`${eligibility.voter.firstName} ${eligibility.voter.lastName}`}
					lockedUntil={eligibility.identity.lockedUntil}
				/>
			);
		}

		return (
			<VotingInterface
				electionId={electionId}
				ballots={eligibility.ballots}
				voter={eligibility.voter}
			/>
		);
	} catch (error) {
		console.error("Error loading voting page:", error);
		return (
			<div className="container mx-auto max-w-2xl py-12">
				<div className="border-destructive/50 bg-destructive/10 rounded-lg border p-6">
					<h2 className="text-destructive text-xl font-semibold">
						Error Loading Election
					</h2>
					<p className="text-muted-foreground mt-2">
						Unable to load election information. Please try again later.
					</p>
				</div>
			</div>
		);
	}
}
