import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

/** Shown while something loads. Plain text: nothing spins or shimmers. */
export function Loading({ children }: { children: ReactNode }) {
	return (
		<p role="status" className="py-8 text-center text-muted-foreground">
			{children}
		</p>
	);
}

/** Shown in place of a list with nothing in it */
export function Empty({
	children,
	action,
}: {
	children: ReactNode;
	action?: ReactNode;
}) {
	return (
		<Card className="items-center py-10 text-center sm:py-10">
			<p className="text-muted-foreground">{children}</p>
			{action}
		</Card>
	);
}
