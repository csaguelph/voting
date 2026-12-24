import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const frameVariants = cva("mx-auto w-full px-4 sm:px-6", {
	variants: {
		width: {
			narrow: "max-w-narrow",
			wide: "max-w-wide",
		},
	},
	defaultVariants: { width: "wide" },
});

export type FrameWidth = VariantProps<typeof frameVariants>["width"];

/**
 * Centres content and sets its width and side margins. The header, footer and
 * every page use it, so their edges always line up. Pages should use <Page>.
 */
export function Frame({
	width,
	className,
	...props
}: ComponentProps<"div"> & { width?: FrameWidth }) {
	return <div className={cn(frameVariants({ width }), className)} {...props} />;
}
