import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode, Ref } from "react";

import { Frame, type FrameWidth } from "@/components/layouts/frame";
import { Button } from "@/components/ui/button";

interface PageProps {
	title: ReactNode;
	description?: ReactNode;
	/** Statuses shown beside the title */
	badges?: ReactNode;
	/** Buttons that act on the whole page */
	actions?: ReactNode;
	/** A link up to the parent page */
	back?: { href: string; label: string };
	/** "narrow" for reading and voting, "wide" for tables and grids */
	width?: FrameWidth;
	/** To move focus to the title when the page changes in place */
	titleRef?: Ref<HTMLHeadingElement>;
	children?: ReactNode;
}

/**
 * The frame of every screen: width, margins, title and the space between
 * sections. Screens put their sections in it and set none of those themselves.
 */
export function Page({
	title,
	description,
	badges,
	actions,
	back,
	width,
	titleRef,
	children,
}: PageProps) {
	return (
		<Frame width={width} className="space-y-6 py-6 sm:py-8">
			<header className="space-y-2">
				{back && (
					<Button asChild variant="link" size="inline" className="print:hidden">
						<Link href={back.href}>
							<ChevronLeft aria-hidden="true" />
							{back.label}
						</Link>
					</Button>
				)}
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="min-w-0 flex-1 basis-80 space-y-2">
						<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
							<h1
								ref={titleRef}
								tabIndex={titleRef ? -1 : undefined}
								className="min-w-0 text-3xl leading-tight font-semibold text-balance"
							>
								{title}
							</h1>
							{badges}
						</div>
						{description && (
							<div className="max-w-prose text-muted-foreground">
								{description}
							</div>
						)}
					</div>
					{actions && (
						<div className="flex flex-wrap gap-2 print:hidden">{actions}</div>
					)}
				</div>
			</header>
			{children}
		</Frame>
	);
}
