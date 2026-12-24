/** The elections office's limit. The CRO checks it; the app only warns. */
export const STATEMENT_WORD_LIMIT = 250;

/** Characters of each statement shown before opening it */
export const PREVIEW_LENGTH = 68;

/** Words in a statement, counted the way a word processor does */
export function countWords(text: string): number {
	return text.split(/\s+/).filter(Boolean).length;
}

/**
 * The start of a statement, cut at the same length for every candidate so no
 * one gets more space, and at a word boundary. Short statements are shown
 * whole.
 */
export function previewStatement(statement: string): {
	text: string;
	isWhole: boolean;
} {
	const text = statement.replace(/\s+/g, " ").trim();
	const characters = [...text];
	if (characters.length <= PREVIEW_LENGTH) return { text, isWhole: true };
	const start = characters.slice(0, PREVIEW_LENGTH).join("");
	const endsOnWord = characters[PREVIEW_LENGTH] === " ";
	const words = endsOnWord ? start : start.replace(/\s+\S*$/u, "");
	const cut = words.replace(/[\s,.;:]+$/u, "");
	return { text: `${cut}…`, isWhole: false };
}
