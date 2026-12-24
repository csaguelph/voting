"use client";

import { ChevronUp } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { previewStatement } from "@/lib/voting/statement";

const TONES = {
	/** Inside a <BallotPanel> */
	ballot: { quiet: "text-ballot-muted", header: "bg-ballot", link: "" },
	/** On a white card */
	paper: {
		quiet: "text-muted-foreground",
		header: "bg-card",
		link: "text-primary",
	},
};

/**
 * A candidate's name and statement. Everyone gets a preview of the same
 * length, then the full text on request, on white because 250 words of white
 * on black is tiring to read. While it's open, the header (the name, and the
 * circle to mark) stays in view, so voters can mark without scrolling back.
 */
export function CandidateEntry({
	name,
	statement,
	header,
	open,
	onOpenChange,
	tone,
}: {
	name: string;
	statement: string | null;
	header: ReactNode;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	tone: keyof typeof TONES;
}) {
	const entry = useRef<HTMLDivElement>(null);
	const toggle = useRef<HTMLButtonElement>(null);
	const id = useId();
	const { quiet, header: headerColour, link } = TONES[tone];
	const preview = statement?.trim() ? previewStatement(statement) : null;
	const linkClass = cn(
		"flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left font-semibold underline underline-offset-4",
		link,
	);

	const closeFromBottom = () => {
		onOpenChange(false);
		// Once the text is gone, bring the voter back to this candidate
		requestAnimationFrame(() => {
			const top = entry.current?.getBoundingClientRect().top ?? 0;
			if (top < 0) entry.current?.scrollIntoView();
			toggle.current?.focus({ preventScroll: true });
		});
	};

	return (
		<div ref={entry} className="scroll-mt-0">
			<div className={cn(headerColour, open && "sticky top-0 z-10")}>
				{header}
			</div>
			{!open && (
				<p
					className={cn("px-4", quiet, (!preview || preview.isWhole) && "pb-3")}
				>
					{preview ? preview.text : "No statement provided"}
				</p>
			)}
			{preview && !preview.isWhole && (
				<>
					<button
						ref={toggle}
						type="button"
						aria-expanded={open}
						aria-controls={id}
						onClick={() => onOpenChange(!open)}
						className={linkClass}
					>
						{open ? "Close statement" : "Read full statement"}
						<span className="sr-only"> from {name}</span>
					</button>
					<div id={id} hidden={!open}>
						<p className="border-x border-ballot bg-card px-4 py-4 leading-relaxed whitespace-pre-line text-card-foreground">
							{statement}
						</p>
						<button
							type="button"
							onClick={closeFromBottom}
							className={linkClass}
						>
							<ChevronUp className="size-5 shrink-0" aria-hidden="true" />
							Close and go back to {name}
						</button>
					</div>
				</>
			)}
		</div>
	);
}
