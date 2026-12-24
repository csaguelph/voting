"use client";

import { BallotForm } from "@/components/admin/ballot-form";
import { BallotReorder } from "@/components/admin/ballot-reorder";
import { CandidateForm } from "@/components/admin/candidate-form";
import { CandidateStatusDialog } from "@/components/admin/candidate-status-dialog";
import { WordCount } from "@/components/admin/word-count";
import { CandidateStatusBadge } from "@/components/candidate-status-badge";
import { Page } from "@/components/layouts/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Empty, Loading } from "@/components/ui/message";
import { collegeName } from "@/lib/constants/colleges";
import { plural } from "@/lib/format";
import { BALLOT_TYPE_LABELS } from "@/lib/voting/ballot";
import { previewStatement } from "@/lib/voting/statement";
import { api, type RouterOutputs } from "@/trpc/react";

type Ballot = RouterOutputs["ballot"]["getByElection"][number];
type Candidate = Ballot["candidates"][number];

/** The ballots page: create, edit, delete and order ballots and candidates */
export function BallotsManager({
	electionId,
	electionName,
}: {
	electionId: string;
	electionName: string;
}) {
	const { data: ballots, error } = api.ballot.getByElection.useQuery({
		electionId,
	});

	return (
		<Page
			title="Ballots"
			description={electionName}
			actions={
				<BallotForm
					electionId={electionId}
					trigger={<Button>Create ballot</Button>}
				/>
			}
		>
			{error ? (
				<Empty>Couldn't load ballots. {error.message}</Empty>
			) : !ballots ? (
				<Loading>Loading ballots…</Loading>
			) : ballots.length === 0 ? (
				<Empty>
					No ballots yet. Create your first ballot to start adding candidates.
				</Empty>
			) : (
				<>
					{ballots.map((ballot) => (
						<BallotCard key={ballot.id} ballot={ballot} />
					))}
					{ballots.length > 1 && (
						<BallotReorder electionId={electionId} ballots={ballots} />
					)}
				</>
			)}
		</Page>
	);
}

function BallotCard({ ballot }: { ballot: Ballot }) {
	const { electionId } = ballot;
	const utils = api.useUtils();
	const deleteBallot = api.ballot.delete.useMutation({
		onSuccess: () => utils.ballot.getByElection.invalidate({ electionId }),
	});
	const votes = ballot._count.votes;

	return (
		<Card>
			<CardHeader>
				<div className="min-w-0 flex-1 basis-60 space-y-2">
					<CardTitle>{ballot.title}</CardTitle>
					<div className="flex flex-wrap gap-2">
						<Badge>{BALLOT_TYPE_LABELS[ballot.type]}</Badge>
						{ballot.college && <Badge>{collegeName(ballot.college)}</Badge>}
					</div>
				</div>
				<div className="flex flex-wrap gap-2">
					<BallotForm
						electionId={electionId}
						ballot={ballot}
						trigger={
							<Button variant="outline" aria-label={`Edit ${ballot.title}`}>
								Edit
							</Button>
						}
					/>
					<ConfirmDialog
						trigger={
							<Button variant="outline" aria-label={`Delete ${ballot.title}`}>
								Delete
							</Button>
						}
						title={`Delete ${ballot.title}?`}
						description="This ballot will be deleted. This cannot be undone."
						confirmLabel="Delete ballot"
						destructive
						onConfirm={() => deleteBallot.mutateAsync({ id: ballot.id })}
					/>
				</div>
				<CardDescription>
					{ballot.type !== "REFERENDUM" &&
						`${plural(ballot.seatsAvailable, "seat")}, `}
					{plural(votes, "vote")}
				</CardDescription>
			</CardHeader>
			{ballot.type === "REFERENDUM" ? (
				<ReferendumDetails ballot={ballot} />
			) : (
				<Candidates ballot={ballot} />
			)}
		</Card>
	);
}

function ReferendumDetails({ ballot }: { ballot: Ballot }) {
	return (
		<div className="max-w-prose space-y-3 whitespace-pre-wrap">
			{ballot.question && <p className="font-semibold">{ballot.question}</p>}
			{ballot.preamble && <p>{ballot.preamble}</p>}
			{ballot.sponsor && (
				<p className="text-muted-foreground">Sponsored by {ballot.sponsor}</p>
			)}
			<p className="text-muted-foreground">
				Voters answer Yes or No, so there are no candidates to add.
			</p>
		</div>
	);
}

function Candidates({ ballot }: { ballot: Ballot }) {
	return (
		<>
			{ballot.candidates.length === 0 ? (
				<p className="text-muted-foreground">No candidates yet</p>
			) : (
				<ul className="divide-y border-y">
					{ballot.candidates.map((candidate) => (
						<CandidateRow
							key={candidate.id}
							electionId={ballot.electionId}
							candidate={candidate}
						/>
					))}
				</ul>
			)}
			<CandidateForm
				electionId={ballot.electionId}
				ballotId={ballot.id}
				trigger={
					<Button
						variant="outline"
						className="self-start"
						aria-label={`Add candidate to ${ballot.title}`}
					>
						Add candidate
					</Button>
				}
			/>
		</>
	);
}

function CandidateRow({
	electionId,
	candidate,
}: {
	electionId: string;
	candidate: Candidate;
}) {
	const utils = api.useUtils();
	const deleteCandidate = api.ballot.deleteCandidate.useMutation({
		onSuccess: () => utils.ballot.getByElection.invalidate({ electionId }),
	});
	const { name, statement } = candidate;

	return (
		<li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-3">
			<div className="min-w-0 flex-1 basis-72 space-y-1">
				<div className="flex flex-wrap items-center gap-2">
					<p className="font-semibold">{name}</p>
					<CandidateStatusBadge status={candidate.status} />
				</div>
				{candidate.statusReason && <p>{candidate.statusReason}</p>}
				{statement ? (
					<>
						<p className="text-muted-foreground">
							{previewStatement(statement).text}
						</p>
						<WordCount text={statement} />
					</>
				) : (
					<p className="text-muted-foreground">No statement</p>
				)}
			</div>
			<div className="flex flex-wrap gap-2">
				<CandidateForm
					electionId={electionId}
					ballotId={candidate.ballotId}
					candidate={candidate}
					trigger={
						<Button variant="outline" aria-label={`Edit ${name}`}>
							Edit
						</Button>
					}
				/>
				<CandidateStatusDialog
					electionId={electionId}
					candidate={candidate}
					trigger={
						<Button variant="outline" aria-label={`Set status for ${name}`}>
							Status
						</Button>
					}
				/>
				<ConfirmDialog
					trigger={
						<Button variant="outline" aria-label={`Delete ${name}`}>
							Delete
						</Button>
					}
					title={`Delete ${name}?`}
					description="This candidate will be removed from the ballot. This cannot be undone."
					confirmLabel="Delete candidate"
					destructive
					onConfirm={() => deleteCandidate.mutateAsync({ id: candidate.id })}
				/>
			</div>
		</li>
	);
}
