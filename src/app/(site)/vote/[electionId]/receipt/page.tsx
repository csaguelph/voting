import { redirect } from "next/navigation";

import { auth } from "@/server/auth";
import { api } from "@/trpc/server";
import { ReceiptView } from "./receipt-view";

export default async function ReceiptPage({
	params,
}: {
	params: Promise<{ electionId: string }>;
}) {
	const session = await auth();
	const { electionId } = await params;

	if (!session?.user?.email) {
		redirect(`/auth/signin?callbackUrl=/vote/${electionId}/receipt`);
	}

	// Only voters have a receipt. The codes themselves are never fetched: they
	// were kept in the browser tab when the ballot was submitted.
	const { hasVoted } = await api.voter.checkEligibility({ electionId });
	if (!hasVoted) {
		redirect(`/vote/${electionId}`);
	}

	return <ReceiptView electionId={electionId} />;
}
