import { Suspense } from "react";

import { Page } from "@/components/layouts/page";
import { Alert } from "@/components/ui/alert";
import { Card, CardTitle } from "@/components/ui/card";
import { DefinitionList } from "@/components/ui/definition-list";
import { Loading } from "@/components/ui/message";
import { ProofVerificationForm } from "./proof-form";

export const metadata = {
	title: "Merkle Proof Verification | CSA Voting",
	description:
		"Generate and verify cryptographic Merkle proofs for vote inclusion",
};

const PARTS = [
	{
		term: "Merkle tree",
		text: "All vote hashes are organized into a binary tree structure. Each parent node is the hash of its two children, creating a single root hash at the top.",
	},
	{
		term: "Proof path",
		text: "To prove a vote is in the tree, you only need the sibling hashes along the path from your vote to the root. This is much smaller than the full tree.",
	},
	{
		term: "Verification",
		text: "By hashing your vote with the proof path hashes, you can recalculate the root. If it matches the official Merkle root, your vote was included.",
	},
	{
		term: "Privacy",
		text: "The proof only proves inclusion. It doesn't reveal who you voted for. Only you have your specific vote hash, maintaining anonymity.",
	},
];

export default function ProofPage() {
	return (
		<Page
			width="narrow"
			back={{ href: "/verify", label: "Back to vote verification" }}
			title="Merkle Proof Verification"
			description="Merkle proofs provide mathematical certainty that your vote was included in the election without revealing how you voted. Generate a proof for your vote hash to verify inclusion."
		>
			<Suspense fallback={<Loading>Loading elections…</Loading>}>
				<ProofVerificationForm />
			</Suspense>

			<Card>
				<CardTitle>How Merkle proofs work</CardTitle>
				<DefinitionList items={PARTS} />
				<Alert title="Why this matters">
					<p>
						Merkle proofs provide mathematical certainty that every vote was
						counted, without requiring trust in the election administrators.
						Anyone can independently verify the proof.
					</p>
				</Alert>
			</Card>
		</Page>
	);
}
