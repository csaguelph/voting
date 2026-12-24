import type * as React from "react";

import { cn } from "@/lib/utils";

/** A bordered surface. It owns the padding, so its contents never set any. */
function Card({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card"
			className={cn(
				"flex min-w-0 flex-col gap-4 rounded-lg border bg-card p-4 text-card-foreground sm:p-5",
				className,
			)}
			{...props}
		/>
	);
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-header"
			className={cn(
				"flex flex-wrap items-start justify-between gap-x-4 gap-y-2",
				className,
			)}
			{...props}
		/>
	);
}

/** The card's heading. Pass `as` when it isn't directly under the page title. */
function CardTitle({
	as: Heading = "h2",
	className,
	...props
}: React.ComponentProps<"h2"> & { as?: "h2" | "h3" }) {
	return (
		<Heading
			data-slot="card-title"
			className={cn("min-w-0 text-lg leading-snug font-semibold", className)}
			{...props}
		/>
	);
}

function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
	return (
		<p
			data-slot="card-description"
			className={cn("basis-full text-muted-foreground", className)}
			{...props}
		/>
	);
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="card-content"
			className={cn("min-w-0 space-y-4", className)}
			{...props}
		/>
	);
}

export { Card, CardContent, CardDescription, CardHeader, CardTitle };
