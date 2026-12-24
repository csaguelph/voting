import { redirect } from "next/navigation";

import { auth } from "@/server/auth";
import { api } from "@/trpc/server";
import { ReviewForm } from "./review-form";

export default async function ReviewVotePage({
	params,
}: {
	params: Promise<{ electionId: string }>;
}) {
	const session = await auth();
	const { electionId } = await params;

	if (!session?.user?.email) {
		redirect(`/auth/signin?callbackUrl=/vote/${electionId}/review`);
	}

	const eligibility = await api.vote
		.checkEligibility({ electionId })
		.catch((error: unknown) => {
			console.error("Error loading review page:", error);
			return null;
		});

	// The ballot page explains why someone can't vote, and asks for the
	// student ID first
	if (
		!eligibility?.eligible ||
		!eligibility.identity?.confirmed ||
		!eligibility.ballots
	) {
		redirect(`/vote/${electionId}`);
	}

	return <ReviewForm electionId={electionId} ballots={eligibility.ballots} />;
}
