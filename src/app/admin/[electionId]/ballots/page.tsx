import { notFound } from "next/navigation";

import { BallotsManager } from "@/components/admin/ballots-manager";
import { requireAdmin } from "@/lib/auth/permissions";
import { api } from "@/trpc/server";

/** An election's ballots and the candidates on them */
export default async function BallotsPage({
	params,
}: {
	params: Promise<{ electionId: string }>;
}) {
	await requireAdmin();
	const { electionId } = await params;
	const election = await api.election.getById({ id: electionId });
	if (!election) notFound();

	return (
		<BallotsManager electionId={electionId} electionName={election.name} />
	);
}
