import type { ReactNode } from "react";

/**
 * A bar chart as a list: each row has a label and the figure in text above
 * its bar, so it reads the same without seeing the bars and long names fit.
 */
export function Bars({
	items,
	max = Math.max(...items.map((item) => item.value), 0),
}: {
	items: readonly {
		id: string;
		label: ReactNode;
		value: number;
		/** The figure to show, e.g. "312 of 2,140" */
		text: ReactNode;
	}[];
	/** The value that fills the row. Defaults to the largest one. */
	max?: number;
}) {
	return (
		<ul className="space-y-3">
			{items.map((item) => (
				<li key={item.id}>
					<div className="flex items-baseline justify-between gap-3">
						<span className="min-w-0">{item.label}</span>
						<span className="shrink-0 text-right tabular-nums">
							{item.text}
						</span>
					</div>
					<div aria-hidden="true" className="mt-1 h-2.5 rounded-sm bg-muted">
						<div
							className="h-full rounded-sm bg-primary"
							style={{
								width: `${max > 0 ? Math.min((item.value / max) * 100, 100) : 0}%`,
							}}
						/>
					</div>
				</li>
			))}
		</ul>
	);
}
