import type { ReactNode } from "react";

/** Terms, steps or questions, each with an explanation under it */
export function DefinitionList({
	items,
}: {
	items: readonly { term: string; text: ReactNode }[];
}) {
	return (
		<dl className="space-y-4">
			{items.map(({ term, text }) => (
				<div key={term}>
					<dt className="font-semibold">{term}</dt>
					<dd className="text-muted-foreground">{text}</dd>
				</div>
			))}
		</dl>
	);
}
