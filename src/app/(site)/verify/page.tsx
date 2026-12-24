import Link from "next/link";

import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { DefinitionList } from "@/components/ui/definition-list";
import { VerificationForm } from "@/components/verify/verification-form";

export const metadata = {
	title: "Verify Your Vote | CSA Voting",
	description:
		"Verify that your vote was counted in the CSA election using your vote hash",
};

const STEPS = [
	{
		term: "1. Receive your hash",
		text: "When you vote, you receive a unique cryptographic hash for each ballot. Save this hash in your receipt.",
	},
	{
		term: "2. Enter your hash",
		text: "Copy and paste your vote hash into the verification form above. You can verify one or multiple hashes at once.",
	},
	{
		term: "3. Check status",
		text: "The system will confirm whether your hash exists in our database and when it was recorded.",
	},
	{
		term: "4. Vote confirmed",
		text: "If your hash is found, your vote was successfully counted in the election. Your anonymity is preserved.",
	},
];

const QUESTIONS = [
	{
		term: "What if I lost my vote hash?",
		text: "Vote hashes are only shown immediately after voting. If you didn't save your receipt, you can still confirm that you voted by checking your voting status in your dashboard, but you won't be able to verify individual vote hashes.",
	},
	{
		term: "Does verification reveal who I voted for?",
		text: "No. The verification system only confirms that your vote hash exists in our database. It does not reveal which candidate you voted for or link your identity to any specific vote.",
	},
	{
		term: "What if my hash is not found?",
		text: "If your hash is not found, double-check that you copied it correctly. If the problem persists, contact the Chief Returning Officer. Your vote may not have been recorded due to a technical issue.",
	},
	{
		term: "Can I verify someone else's vote?",
		text: "Yes, anyone can verify any vote hash. However, you need the exact hash to verify a vote. Hashes are unique and cannot be guessed, ensuring privacy while maintaining transparency.",
	},
];

export default function VerifyPage() {
	return (
		<Page
			width="narrow"
			title="Vote Verification Portal"
			description="Enter your vote hash to verify that your vote was recorded in our system. Your vote remains anonymous. We only confirm that the hash exists."
		>
			<VerificationForm />

			<Card>
				<CardTitle>Advanced: Merkle proof verification</CardTitle>
				<p>
					For maximum security and transparency, you can generate a Merkle proof
					that mathematically proves your vote was included in the election
					without revealing how you voted.
				</p>
				<Button asChild variant="outline" className="self-start">
					<Link href="/verify/proof">Generate Merkle proof</Link>
				</Button>
			</Card>

			<Card>
				<CardTitle>How vote verification works</CardTitle>
				<DefinitionList items={STEPS} />
				<CardTitle as="h3">Privacy and security</CardTitle>
				<ul className="list-disc space-y-1 pl-5 text-muted-foreground">
					<li>Your vote hash does not reveal who you voted for</li>
					<li>Only you have access to your specific vote hash</li>
					<li>Verification confirms your vote was counted, not who won</li>
					<li>
						Vote hashes are deterministic: any tampering with vote data will
						invalidate the hash
					</li>
					<li>
						Merkle tree proofs provide cryptographic proof of vote inclusion
					</li>
				</ul>
			</Card>

			<Card>
				<CardTitle>Frequently asked questions</CardTitle>
				<DefinitionList items={QUESTIONS} />
			</Card>
		</Page>
	);
}
