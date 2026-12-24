import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
	"inline-flex w-fit items-center gap-1.5 rounded-sm px-2 py-0.5 text-sm font-semibold [&>svg]:size-4 [&>svg]:shrink-0",
	{
		variants: {
			variant: {
				neutral: "bg-muted text-foreground",
				success: "bg-success-muted text-success",
				warning: "bg-warning-muted text-warning",
				destructive: "bg-destructive-muted text-destructive",
			},
		},
		defaultVariants: {
			variant: "neutral",
		},
	},
);

/** A short status, such as "Voted" or "Quorum not met" */
function Badge({
	className,
	variant,
	...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
	return (
		<span
			data-slot="badge"
			className={cn(badgeVariants({ variant }), className)}
			{...props}
		/>
	);
}

export { Badge };
