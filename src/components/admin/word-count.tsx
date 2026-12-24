import { TriangleAlert } from "lucide-react";
import { plural } from "@/lib/format";

import { countWords, STATEMENT_WORD_LIMIT } from "@/lib/voting/statement";

/** A statement's length, with a warning over the limit. It never blocks. */
export function WordCount({ text }: { text: string }) {
	const words = countWords(text);
	const over = words - STATEMENT_WORD_LIMIT;
	return over > 0 ? (
		<p className="flex items-start gap-1.5 text-sm font-semibold text-warning">
			<TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			{words} words, {over} over the {STATEMENT_WORD_LIMIT} limit
		</p>
	) : (
		<p className="text-sm text-muted-foreground">
			{plural(words, "word")} of {STATEMENT_WORD_LIMIT}
		</p>
	);
}
