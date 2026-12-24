import { notFound } from "next/navigation";

import { Page } from "@/components/layouts/page";
import { Card, CardTitle } from "@/components/ui/card";
import { DefinitionList } from "@/components/ui/definition-list";
import { requireCRO } from "@/lib/auth/permissions";
import { api } from "@/trpc/server";
import { MerkleTree } from "./merkle-tree";

const EXPLANATIONS = [
	{
		term: "What is a Merkle tree?",
		text: "A Merkle tree is a cryptographic data structure that allows efficient and secure verification of large data sets. Each vote hash becomes a leaf in the tree, and hashes are combined in pairs up to a single root hash.",
	},
	{
		term: "How do voters use it?",
		text: "Voters can use their vote hash to generate a Merkle proof, which proves their vote was included in the tree without revealing what they voted for.",
	},
	{
		term: "When should I generate it?",
		text: "After the election has ended and all votes are final, either before or after finalizing results. It can only be done once. Any change to even a single vote would completely change the root hash, making tampering immediately detectable.",
	},
];

/** Proof that every vote was counted. Only the CRO can generate it. */
export default async function ProofPage({
	params,
}: {
	params: Promise<{ electionId: string }>;
}) {
	await requireCRO();
	const { electionId } = await params;
	const election = await api.election.getById({ id: electionId });
	if (!election) notFound();

	return (
		<Page title="Vote proof" description={election.name}>
			<MerkleTree electionId={electionId} />
			<Card>
				<CardTitle>How it works</CardTitle>
				<DefinitionList items={EXPLANATIONS} />
			</Card>
		</Page>
	);
}
