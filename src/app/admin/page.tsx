"use client";

import Link from "next/link";

import { CreateElectionDialog } from "@/components/admin/election-form";
import { ElectionStatusBadge } from "@/components/election-status-badge";
import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Empty, Loading } from "@/components/ui/message";
import { formatDateInAppTz } from "@/lib/datetime";
import { formatCount, plural } from "@/lib/format";
import { api } from "@/trpc/react";

/** Every election, with the way in to manage each one */
export default function ElectionsPage() {
	const utils = api.useUtils();
	const { data: elections, error } = api.admin.getAllElections.useQuery();
	const deleteElection = api.admin.deleteElection.useMutation({
		onSuccess: () => utils.admin.getAllElections.invalidate(),
	});

	return (
		<Page
			title="Elections"
			description="Manage elections, voters, and ballots"
			actions={<CreateElectionDialog />}
		>
			{error ? (
				<Empty>Couldn't load elections. {error.message}</Empty>
			) : !elections ? (
				<Loading>Loading elections…</Loading>
			) : elections.length === 0 ? (
				<Empty>
					No elections yet. Create your first election to get started.
				</Empty>
			) : (
				<ul className="grid grid-cols-[repeat(auto-fill,minmax(min(20rem,100%),1fr))] gap-4">
					{elections.map((election) => (
						<li key={election.id} className="flex">
							<Card className="flex-1">
								<CardHeader>
									<CardTitle>{election.name}</CardTitle>
									<ElectionStatusBadge {...election} />
									{election.description && (
										<CardDescription className="line-clamp-2">
											{election.description}
										</CardDescription>
									)}
								</CardHeader>
								<p className="tabular-nums">
									{formatDateInAppTz(election.startTime)} to{" "}
									{formatDateInAppTz(election.endTime)}
									<br />
									{plural(election._count.eligibleVoters, "voter")},{" "}
									{plural(election._count.ballots, "ballot")},{" "}
									{plural(election._count.votes, "vote")}
								</p>
								<div className="mt-auto flex flex-wrap gap-2">
									<Button asChild className="flex-1">
										<Link href={`/admin/${election.id}`}>
											Manage<span className="sr-only"> {election.name}</span>
										</Link>
									</Button>
									<ConfirmDialog
										trigger={
											<Button
												variant="outline"
												aria-label={`Delete ${election.name}`}
											>
												Delete
											</Button>
										}
										title={`Delete "${election.name}"?`}
										description={`It will disappear from this page and voting in it will stop. It can't be edited afterwards. Its votes (${formatCount(election._count.votes)}), voters list, ballots and audit log are kept for the record.`}
										confirmLabel="Delete election"
										destructive
										onConfirm={() =>
											deleteElection.mutateAsync({ id: election.id })
										}
									/>
								</div>
							</Card>
						</li>
					))}
				</ul>
			)}
		</Page>
	);
}
