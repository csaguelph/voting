"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/message";
import { useSessionItem } from "@/hooks/use-session-item";
import { formatInAppTz, formatSpokenInAppTz } from "@/lib/datetime";
import { downloadText } from "@/lib/download";
import { parseReceipt, type Receipt, receiptKey } from "@/lib/voting/receipt";

function receiptText({ votedAt, votes }: Receipt) {
	return [
		"CSA VOTING RECEIPT",
		"",
		`Submitted: ${formatInAppTz(new Date(votedAt))}`,
		`Questions answered: ${votes.length}`,
		"",
		"VERIFICATION CODES",
		...votes.flatMap((vote) => ["", vote.title, vote.voteHash]),
		"",
		"Keep this receipt. After voting closes, enter these codes under",
		'"Check my vote" to confirm that your ballot was counted.',
	].join("\n");
}

export function ReceiptView({ electionId }: { electionId: string }) {
	const saved = useSessionItem(receiptKey(electionId));
	const receipt = useMemo(() => (saved ? parseReceipt(saved) : null), [saved]);

	return (
		<Page
			width="narrow"
			title="Your ballot is in"
			description={
				receipt
					? `Received ${formatSpokenInAppTz(new Date(receipt.votedAt))} You're done.`
					: "You're done."
			}
		>
			{saved === undefined ? (
				<Loading>Loading your receipt…</Loading>
			) : receipt ? (
				<Card className="border-t-3 border-dashed border-t-input">
					<CardTitle>Keep your receipt</CardTitle>
					<p>
						These codes prove your ballot was counted, without showing how you
						voted. This is the only time we can show them.
					</p>
					<dl className="space-y-3">
						{receipt.votes.map((vote) => (
							<div key={vote.ballotId}>
								<dt className="font-semibold">{vote.title}</dt>
								<dd className="font-mono text-sm break-all">{vote.voteHash}</dd>
							</div>
						))}
					</dl>
					<div className="space-y-2 print:hidden">
						<Button
							size="lg"
							className="w-full"
							onClick={() =>
								downloadText(
									receiptText(receipt),
									`vote-receipt-${electionId}.txt`,
								)
							}
						>
							<Download aria-hidden="true" />
							Save my receipt
						</Button>
						<div className="flex flex-wrap gap-x-6">
							<Button variant="link" size="inline" onClick={() => print()}>
								Print it instead
							</Button>
							<Button asChild variant="link" size="inline">
								<Link href="/verify">Check my vote</Link>
							</Button>
						</div>
					</div>
				</Card>
			) : (
				<Card>
					<CardTitle>Your receipt can't be shown again</CardTitle>
					<p>
						The codes that prove your ballot was counted are only shown once,
						right after voting. Your vote is recorded either way.
					</p>
				</Card>
			)}

			<Card className="print:hidden">
				<CardTitle>Did someone else fill this out?</CardTitle>
				{receipt?.reported ? (
					<p>
						You reported this ballot to the Chief Returning Officer (CRO).
						They'll follow up with you.
					</p>
				) : (
					<p>
						Only you may fill out your ballot. If someone else did, or pressured
						you, tell the Chief Returning Officer (CRO). They will email you
						back.
					</p>
				)}
				<Button asChild variant="outline" className="self-start">
					<Link href={`/vote/${electionId}/report?from=receipt`}>
						{receipt?.reported ? "Report something else" : "Report this ballot"}
					</Link>
				</Button>
			</Card>
		</Page>
	);
}
