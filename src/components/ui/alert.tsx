import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

const alertVariants = cva(
	"min-w-0 space-y-2 rounded-r-lg border-l-4 px-4 py-3",
	{
		variants: {
			variant: {
				info: "border-primary bg-accent",
				success: "border-success bg-success-muted",
				warning: "border-warning bg-warning-muted",
				destructive: "border-destructive bg-destructive-muted",
			},
		},
		defaultVariants: {
			variant: "info",
		},
	},
);

/**
 * A notice that stands out from the page. It isn't announced by default: pass
 * `role="alert"` or `role="status"` when it appears in response to an action.
 */
function Alert({
	className,
	variant,
	title,
	children,
	...props
}: Omit<React.ComponentProps<"div">, "title"> &
	VariantProps<typeof alertVariants> & { title?: React.ReactNode }) {
	return (
		<div
			data-slot="alert"
			className={cn(alertVariants({ variant }), className)}
			{...props}
		>
			{title && <p className="font-semibold">{title}</p>}
			{children}
		</div>
	);
}

export { Alert };
