"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { api } from "@/trpc/react";

type OrderedBallot = { id: string; title: string };

/** Change the order of an election's ballots, one step at a time */
export function BallotReorder({
	electionId,
	ballots: savedBallots,
}: {
	electionId: string;
	ballots: OrderedBallot[];
}) {
	// The new order, until it's saved
	const [draft, setDraft] = useState<OrderedBallot[] | null>(null);
	const ballots = draft ?? savedBallots;
	const utils = api.useUtils();
	const reorder = api.ballot.reorder.useMutation({
		onSuccess: async () => {
			await utils.ballot.getByElection.invalidate({ electionId });
			setDraft(null);
		},
	});

	const move = (index: number, by: -1 | 1) => {
		const next = [...ballots];
		const [ballot] = next.splice(index, 1);
		if (!ballot) return;
		next.splice(index + by, 0, ballot);
		setDraft(next);
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>Reorder ballots</CardTitle>
				<CardDescription>
					Change the order ballots are listed in
				</CardDescription>
			</CardHeader>
			<ol className="divide-y">
				{ballots.map((ballot, index) => (
					<li
						key={ballot.id}
						className="flex items-center justify-between gap-3 py-2"
					>
						<span className="min-w-0">
							{index + 1}. {ballot.title}
						</span>
						<span className="flex shrink-0 gap-2">
							<Button
								variant="outline"
								size="icon"
								aria-label={`Move ${ballot.title} up`}
								// Not `disabled`, which would drop keyboard focus at the ends
								aria-disabled={index === 0}
								className="aria-disabled:opacity-40"
								onClick={() => index > 0 && move(index, -1)}
							>
								<ArrowUp aria-hidden="true" />
							</Button>
							<Button
								variant="outline"
								size="icon"
								aria-label={`Move ${ballot.title} down`}
								aria-disabled={index === ballots.length - 1}
								className="aria-disabled:opacity-40"
								onClick={() => index < ballots.length - 1 && move(index, 1)}
							>
								<ArrowDown aria-hidden="true" />
							</Button>
						</span>
					</li>
				))}
			</ol>
			{draft && (
				<div className="flex flex-wrap gap-2">
					<Button
						disabled={reorder.isPending}
						onClick={() =>
							reorder.mutate({
								electionId,
								ballotOrders: draft.map(({ id }, order) => ({ id, order })),
							})
						}
					>
						{reorder.isPending ? "Saving…" : "Save order"}
					</Button>
					<Button
						variant="outline"
						disabled={reorder.isPending}
						onClick={() => setDraft(null)}
					>
						Reset
					</Button>
				</div>
			)}
			{reorder.error && (
				<Alert variant="destructive" role="alert">
					<p>Couldn't save the order. {reorder.error.message}</p>
				</Alert>
			)}
		</Card>
	);
}
