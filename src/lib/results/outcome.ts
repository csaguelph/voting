import type { BallotResult } from "./calculator";

/** What a ballot decided, in a few words, e.g. "Jane Smith wins" */
export function describeOutcome(ballot: BallotResult): string {
	if (!ballot.hasReachedQuorum) return "Quorum not met";
	if (ballot.pendingTieBreak) return "Tie to be decided by lot";
	if (ballot.referendum) {
		if (ballot.referendum.isTied) return "Tied";
		return ballot.referendum.passed ? "Passed" : "Defeated";
	}
	const candidates = ballot.candidates ?? [];
	if (candidates.some((c) => c.isTied)) return "Tied";
	const winners = candidates.filter((c) => c.isWinner);
	if (winners.length === 0) return "No winner";
	return winners.length === 1
		? `${winners[0]?.name} wins`
		: `${winners.length} winners`;
}
