"use client";

import { Check } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
	BallotMarkButton,
	BallotPanel,
} from "@/components/voting/ballot-panel";
import { CandidateEntry } from "@/components/voting/candidate-entry";
import { type BallotType, describeBallot } from "@/lib/voting/ballot";
import { type Mark, ordinal, tapCandidate } from "@/lib/voting/marks";
import { previewStatement } from "@/lib/voting/statement";

export interface Candidate {
	id: string;
	name: string;
	statement: string | null;
}

export interface Ballot {
	id: string;
	title: string;
	type: BallotType;
	college: string | null;
	seatsAvailable: number;
	preamble: string | null;
	question: string | null;
	sponsor: string | null;
	candidates: Candidate[];
}

interface QuestionProps {
	ballot: Ballot;
	mark: Mark | undefined;
	onMark: (mark: Mark | undefined) => void;
}

/** One question on the ballot, with the way to answer that its type needs */
export function BallotQuestion({
	number,
	...props
}: QuestionProps & { number: number }) {
	const { ballot, mark, onMark } = props;
	const headingId = useId();
	const abstaining = mark?.type === "ABSTAIN";

	return (
		<section
			id={questionAnchor(ballot.id)}
			aria-labelledby={headingId}
			className="scroll-mt-4"
		>
			<Card>
				<div>
					<h2 id={headingId} className="text-xl leading-snug font-semibold">
						{number}. {ballot.title}
					</h2>
					<p className="text-muted-foreground">
						{describeBallot({
							...ballot,
							candidateCount: ballot.candidates.length,
						})}
					</p>
				</div>
				{ballot.type === "REFERENDUM" ? (
					<Referendum {...props} />
				) : ballot.candidates.length === 1 ? (
					<SingleCandidate {...props} />
				) : (
					<RankedCandidates {...props} />
				)}
				<Button
					variant="outline"
					className="w-full"
					aria-pressed={abstaining}
					onClick={() => onMark(abstaining ? undefined : { type: "ABSTAIN" })}
				>
					{abstaining && <Check aria-hidden="true" />}
					Abstain from this question
				</Button>
			</Card>
		</section>
	);
}

/** Where the review page's "Change" links lead */
export function questionAnchor(ballotId: string) {
	return `question-${ballotId}`;
}

/** Tap candidates in order of preference; the circles number themselves */
function RankedCandidates({ ballot, mark, onMark }: QuestionProps) {
	const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
	const [announcement, setAnnouncement] = useState("");
	const { candidates } = ballot;
	const rankings = mark?.type === "RANKED" ? mark.rankings : [];

	const openable = candidates.filter(
		(c) => c.statement?.trim() && !previewStatement(c.statement).isWhole,
	);
	const allOpen = openable.every((c) => openIds.has(c.id));

	const setOpen = (id: string, open: boolean) => {
		const next = new Set(openIds);
		if (open) next.add(id);
		else next.delete(id);
		setOpenIds(next);
	};

	const tap = (candidate: Candidate) => {
		const next = tapCandidate(mark, candidate.id);
		onMark(next);
		const position =
			next?.type === "RANKED" ? next.rankings.indexOf(candidate.id) + 1 : 0;
		setAnnouncement(
			position
				? `${candidate.name} is your ${ordinal(position)} choice`
				: `${candidate.name} is off your ballot`,
		);
	};

	return (
		<>
			<p>
				Tap your favourite, then your next choice. Tap again to take a number
				off. You don't have to rank everyone.
			</p>
			{openable.length > 1 && (
				<Button
					variant="outline"
					className="w-full"
					onClick={() =>
						setOpenIds(new Set(allOpen ? [] : openable.map((c) => c.id)))
					}
				>
					{allOpen
						? "Close all statements"
						: `Open all ${openable.length} statements`}
				</Button>
			)}
			<BallotPanel aria-label="Candidates">
				{candidates.map((candidate) => {
					const position = rankings.indexOf(candidate.id) + 1;
					return (
						<li key={candidate.id}>
							<CandidateEntry
								tone="ballot"
								name={candidate.name}
								statement={candidate.statement}
								open={openIds.has(candidate.id)}
								onOpenChange={(open) => setOpen(candidate.id, open)}
								header={
									<BallotMarkButton
										rank={position || undefined}
										marked={position > 0}
										onClick={() => tap(candidate)}
									>
										<span className="text-lg font-semibold">
											{candidate.name}
										</span>
										<span className="sr-only">
											{position
												? `your ${ordinal(position)} choice`
												: "not ranked"}
										</span>
									</BallotMarkButton>
								}
							/>
						</li>
					);
				})}
			</BallotPanel>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="font-semibold">Your order</p>
					{rankings.length > 0 ? (
						<ol aria-label="Your order" className="list-inside list-decimal">
							{rankings.map((id) => (
								<li key={id}>{candidates.find((c) => c.id === id)?.name}</li>
							))}
						</ol>
					) : (
						<p>
							{mark?.type === "ABSTAIN"
								? "You are abstaining"
								: "Nobody ranked yet"}
						</p>
					)}
				</div>
				{rankings.length > 0 && (
					<Button
						variant="link"
						size="inline"
						onClick={() => {
							onMark(undefined);
							setAnnouncement("All numbers cleared");
						}}
					>
						Start over<span className="sr-only"> on {ballot.title}</span>
					</Button>
				)}
			</div>
			<p role="status" className="sr-only">
				{announcement}
			</p>
		</>
	);
}

/** One candidate running: support them, or vote no confidence */
function SingleCandidate(props: QuestionProps) {
	const { ballot } = props;
	const [open, setOpen] = useState(false);
	const candidate = ballot.candidates[0];
	if (!candidate) return null;

	return (
		<>
			<p className="font-semibold">
				Do you support {candidate.name} for {ballot.title}?
			</p>
			<div className="border border-input">
				<CandidateEntry
					tone="paper"
					name={candidate.name}
					statement={candidate.statement}
					open={open}
					onOpenChange={setOpen}
					header={
						<p className="px-4 pt-3 pb-1 text-lg font-semibold">
							{candidate.name}
						</p>
					}
				/>
			</div>
			<YesNo
				{...props}
				yes="I support this candidate"
				no="Vote of no confidence"
			/>
		</>
	);
}

function Referendum(props: QuestionProps) {
	const { preamble, question, sponsor } = props.ballot;
	return (
		<>
			{preamble && <p className="whitespace-pre-wrap">{preamble}</p>}
			{question && (
				<p className="font-semibold whitespace-pre-wrap">{question}</p>
			)}
			{sponsor && (
				<p className="text-muted-foreground">Sponsored by {sponsor}</p>
			)}
			<YesNo
				{...props}
				yes="I support this proposal"
				no="I oppose this proposal"
			/>
		</>
	);
}

function YesNo({
	mark,
	onMark,
	yes,
	no,
}: QuestionProps & { yes: ReactNode; no: ReactNode }) {
	const option = (type: "YES" | "NO", label: string, meaning: ReactNode) => (
		<li>
			<BallotMarkButton
				marked={mark?.type === type}
				onClick={() => onMark(mark?.type === type ? undefined : { type })}
			>
				<span className="block text-lg font-semibold">{label}</span>
				<span className="block text-ballot-muted">{meaning}</span>
			</BallotMarkButton>
		</li>
	);

	return (
		<BallotPanel aria-label="Your answer">
			{option("YES", "Yes", yes)}
			{option("NO", "No", no)}
		</BallotPanel>
	);
}
