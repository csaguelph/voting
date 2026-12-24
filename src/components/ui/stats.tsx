import type { ReactNode } from "react";

/** The page's headline figures, in one row that wraps on small screens */
export function Stats({ children }: { children: ReactNode }) {
	return (
		<dl className="grid grid-cols-[repeat(auto-fit,minmax(min(10rem,100%),1fr))] gap-4 rounded-lg border bg-card p-4 sm:p-5">
			{children}
		</dl>
	);
}

export function Stat({
	label,
	value,
	detail,
}: {
	label: string;
	value: ReactNode;
	detail?: ReactNode;
}) {
	return (
		<div className="min-w-0">
			<dt className="text-sm text-muted-foreground">{label}</dt>
			<dd className="text-2xl font-semibold tabular-nums">{value}</dd>
			{detail && <dd className="text-sm text-muted-foreground">{detail}</dd>}
		</div>
	);
}
