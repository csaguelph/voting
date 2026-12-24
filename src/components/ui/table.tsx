import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * A table that turns into a labelled list when its container is narrow, so
 * nothing scrolls sideways on a phone. Give each number or status cell a
 * `label` (its column heading) to show in that layout.
 */
function Table({
	caption,
	className,
	...props
}: React.ComponentProps<"table"> & {
	/** Names the table for screen readers */
	caption: string;
}) {
	return (
		<div className="@container min-w-0">
			<table
				data-slot="table"
				className={cn("w-full @max-xl:block", className)}
				{...props}
			>
				<caption className="sr-only">{caption}</caption>
				{props.children}
			</table>
		</div>
	);
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
	return (
		<thead
			data-slot="table-header"
			className={cn("text-muted-foreground @max-xl:sr-only", className)}
			{...props}
		/>
	);
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
	return (
		<tbody
			data-slot="table-body"
			className={cn("@max-xl:block", className)}
			{...props}
		/>
	);
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
	return (
		<tr
			data-slot="table-row"
			className={cn(
				"border-t @max-xl:block @max-xl:py-3 [thead_&]:border-t-0",
				className,
			)}
			{...props}
		/>
	);
}

/** A column heading, or a row heading with `scope="row"` */
function TableHead({
	className,
	scope = "col",
	numeric,
	...props
}: React.ComponentProps<"th"> & { numeric?: boolean }) {
	return (
		<th
			data-slot="table-head"
			scope={scope}
			className={cn(
				"py-2.5 pr-4 align-top font-semibold last:pr-0",
				scope === "col" && "text-sm font-medium",
				numeric ? "text-right" : "text-left",
				"@max-xl:block @max-xl:py-0.5 @max-xl:pr-0",
				className,
			)}
			{...props}
		/>
	);
}

function TableCell({
	className,
	label,
	numeric,
	children,
	...props
}: React.ComponentProps<"td"> & { label?: string; numeric?: boolean }) {
	return (
		<td
			data-slot="table-cell"
			className={cn(
				"py-2.5 pr-4 align-top last:pr-0",
				numeric && "text-right tabular-nums",
				"@max-xl:block @max-xl:py-0.5 @max-xl:pr-0 @max-xl:text-left",
				className,
			)}
			{...props}
		>
			{label && (
				<span className="hidden text-muted-foreground @max-xl:inline">
					{label}:{" "}
				</span>
			)}
			{children}
		</td>
	);
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
