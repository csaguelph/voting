import { z } from "zod";

/** A voter's answer to one ballot, as the vote API takes it */
export const markSchema = z.discriminatedUnion("type", [
	z.object({ type: z.literal("YES") }),
	z.object({ type: z.literal("NO") }),
	z.object({ type: z.literal("ABSTAIN") }),
	/** Candidate IDs, favourite first */
	z.object({ type: z.literal("RANKED"), rankings: z.array(z.string()).min(1) }),
]);

export type Mark = z.infer<typeof markSchema>;

/** Every answer so far, by ballot ID. Ballots left blank have no
 * entry, and are recorded as abstaining on submission. */
export type Marks = Readonly<Record<string, Mark>>;

const marksSchema = z.record(z.string(), markSchema);

/** Read marks saved in the browser; anything unreadable counts as none */
export function parseMarks(saved: string | null | undefined): Marks {
	if (!saved) return {};
	try {
		return marksSchema.safeParse(JSON.parse(saved)).data ?? {};
	} catch {
		return {};
	}
}

/**
 * Tap a candidate: an unranked one becomes the next choice, and a ranked one
 * comes off, with the rest closing up. No one left ranked means no answer.
 */
export function tapCandidate(
	mark: Mark | undefined,
	candidateId: string,
): Mark | undefined {
	const rankings = mark?.type === "RANKED" ? mark.rankings : [];
	const next = rankings.includes(candidateId)
		? rankings.filter((id) => id !== candidateId)
		: [...rankings, candidateId];
	return next.length > 0 ? { type: "RANKED", rankings: next } : undefined;
}

const ORDINALS = new Intl.PluralRules("en-CA", { type: "ordinal" });
const SUFFIXES: Partial<Record<Intl.LDMLPluralRule, string>> = {
	one: "st",
	two: "nd",
	few: "rd",
};

/** 1 → "1st" */
export function ordinal(n: number): string {
	return `${n}${SUFFIXES[ORDINALS.select(n)] ?? "th"}`;
}
