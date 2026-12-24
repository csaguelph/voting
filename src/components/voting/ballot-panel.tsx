import { X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The black part of the paper ballot, as a list of rows */
export function BallotPanel({
	as: List = "ul",
	className,
	...props
}: Omit<ComponentProps<"ul">, "ref"> & { as?: "ul" | "ol" }) {
	return (
		<List
			className={cn(
				"bg-ballot text-ballot-foreground [&_:focus-visible]:-outline-offset-4 [&_:focus-visible]:outline-ballot-focus [&>li+li]:border-t [&>li+li]:border-ballot-line",
				className,
			)}
			{...props}
		/>
	);
}

/**
 * The white circle voters mark: a number for a ranking, an X for a single
 * choice, or empty. Decorative, so say the same thing in text beside it.
 */
export function BallotCircle({
	rank,
	marked = false,
}: {
	rank?: number;
	marked?: boolean;
}) {
	return (
		<span
			aria-hidden="true"
			className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-lg font-bold text-ballot-mark group-hover:ring-4 group-hover:ring-ballot-focus"
		>
			{rank ?? (marked && <X className="size-7 stroke-3" />)}
		</span>
	);
}

/** A row of the ballot that is marked by tapping anywhere on it */
export function BallotMarkButton({
	rank,
	marked,
	onClick,
	children,
}: {
	rank?: number;
	marked: boolean;
	onClick: () => void;
	children: ReactNode;
}) {
	return (
		<button
			type="button"
			aria-pressed={marked}
			onClick={onClick}
			className="group flex min-h-17 w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
		>
			<span className="min-w-0">{children}</span>
			<BallotCircle rank={rank} marked={marked} />
		</button>
	);
}
