import { collegeName } from "@/lib/constants/colleges";
import { plural } from "@/lib/format";

export type BallotType = "EXECUTIVE" | "DIRECTOR" | "REFERENDUM";

export const BALLOT_TYPE_LABELS: Record<BallotType, string> = {
	EXECUTIVE: "Executive",
	DIRECTOR: "Director",
	REFERENDUM: "Referendum",
};

/** One line on what a ballot decides and who votes on it */
export function describeBallot(ballot: {
	type: BallotType;
	college: string | null;
	seatsAvailable: number;
	candidateCount: number;
}): string {
	const voters = ballot.college
		? `Only ${collegeName(ballot.college)} students vote on this.`
		: "All students vote on this.";
	if (ballot.type === "REFERENDUM") return `Referendum. ${voters}`;
	const seats = `${plural(ballot.seatsAvailable, "seat")}.`;
	const field = ballot.candidateCount === 1 ? "One candidate is running. " : "";
	return `${seats} ${field}${voters}`;
}
