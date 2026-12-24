"use client";

import { Toaster as Sonner } from "sonner";

/** Brief messages in the corner after an action, sent with `toast()` */
export function Toaster() {
	return (
		<Sonner
			theme="light"
			style={
				{
					"--normal-bg": "var(--color-popover)",
					"--normal-text": "var(--color-popover-foreground)",
					"--normal-border": "var(--color-border)",
					"--border-radius": "var(--radius-lg)",
				} as React.CSSProperties
			}
		/>
	);
}
