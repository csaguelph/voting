import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
	"inline-flex items-center justify-center gap-2 rounded-md border border-transparent text-center font-semibold transition-colors disabled:pointer-events-none disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary-hover",
				destructive:
					"bg-destructive text-destructive-foreground hover:bg-destructive-hover",
				outline: "border-input bg-card text-foreground hover:bg-muted",
				ghost: "hover:bg-muted",
				link: "text-primary underline underline-offset-4 hover:decoration-2",
			},
			// Heights are minimums, so labels can wrap at large text sizes
			size: {
				default: "min-h-11 px-4 py-2",
				sm: "min-h-9 px-3 py-1 text-sm",
				lg: "min-h-13 px-6 py-3",
				icon: "size-11 shrink-0",
				/** Sits in a line of text: no padding of its own */
				inline: "min-h-11 text-left",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

function Button({
	className,
	variant,
	size,
	asChild = false,
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	}) {
	const Comp = asChild ? Slot : "button";

	return (
		<Comp
			data-slot="button"
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
