import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A main column with a smaller one beside it, stacked when there's no room */
export function Columns({
	children,
	aside,
	asideFirst = false,
}: {
	children: ReactNode;
	aside: ReactNode;
	/** Puts the smaller column first, e.g. a list that picks what's shown */
	asideFirst?: boolean;
}) {
	const side = <div className="min-w-0 space-y-6">{aside}</div>;
	return (
		<div className="@container">
			<div
				className={cn(
					"grid items-start gap-6",
					asideFirst
						? "@4xl:grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)]"
						: "@4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]",
				)}
			>
				{asideFirst && side}
				<div className="min-w-0 space-y-6">{children}</div>
				{!asideFirst && side}
			</div>
		</div>
	);
}
