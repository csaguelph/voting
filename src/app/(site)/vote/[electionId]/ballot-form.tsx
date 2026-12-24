"use client";

import Link from "next/link";
import { useMemo } from "react";

import { Frame } from "@/components/layouts/frame";
import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import {
	type Ballot,
	BallotQuestion,
} from "@/components/voting/ballot-question";
import { useMarks } from "@/hooks/use-marks";
import { shuffleForVoter } from "@/lib/voting/candidate-order";

/** The whole ballot on one page, like a paper one */
export function BallotForm({
	electionId,
	ballots,
	voter,
}: {
	electionId: string;
	ballots: Ballot[];
	voter: { id: string; firstName: string; lastName: string };
}) {
	const { marks, setMark } = useMarks();
	const questions = useMemo(
		() =>
			ballots.map((ballot) => ({
				...ballot,
				candidates: shuffleForVoter(
					ballot.candidates,
					`${voter.id}:${ballot.id}`,
				),
			})),
		[ballots, voter.id],
	);
	const answered = ballots.filter((b) => marks[b.id]).length;

	return (
		<>
			<Page
				width="narrow"
				title="Mark your ballot"
				description={`Voting as ${voter.firstName} ${voter.lastName}. You can change any mark until you submit.`}
			>
				{questions.map((ballot, index) => (
					<BallotQuestion
						key={ballot.id}
						number={index + 1}
						ballot={ballot}
						mark={marks[ballot.id]}
						onMark={(mark) => setMark(ballot.id, mark)}
					/>
				))}
			</Page>
			{/* On a very short screen, such as a phone zoomed to 200%, a sticky
			    bar would cover the ballot, so it stays at the end of the page */}
			<div className="bottom-0 z-20 border-t-2 border-foreground bg-card [@media(min-height:30rem)]:sticky">
				<Frame
					width="narrow"
					className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
				>
					<p role="status" className="font-semibold tabular-nums">
						{answered} of {ballots.length} answered
					</p>
					<Button asChild size="lg">
						<Link href={`/vote/${electionId}/review`}>Review my ballot</Link>
					</Button>
				</Frame>
			</div>
		</>
	);
}
