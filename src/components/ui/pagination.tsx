import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format";

type PaginationProps = {
	/** The current page, counting from 1 */
	page: number;
	pageSize: number;
	total: number;
	/** What is being paged through, e.g. "voters" */
	noun: string;
} & (
	| { onPageChange: (page: number) => void; hrefFor?: never }
	/** For server-rendered pages, whose page number is in the URL */
	| { hrefFor: (page: number) => string; onPageChange?: never }
);

/** "Showing 1 to 50 of 120 voters", with Previous and Next when needed */
export function Pagination({
	page,
	pageSize,
	total,
	noun,
	onPageChange,
	hrefFor,
}: PaginationProps) {
	if (total === 0) return null;
	const pageCount = Math.ceil(total / pageSize);

	const step = (label: string, target: number) => {
		const available = target >= 1 && target <= pageCount;
		return hrefFor && available ? (
			<Button asChild variant="outline">
				<Link href={hrefFor(target)}>{label}</Link>
			</Button>
		) : (
			<Button
				variant="outline"
				disabled={!available}
				onClick={() => onPageChange?.(target)}
			>
				{label}
			</Button>
		);
	};

	return (
		<nav
			aria-label={`Pages of ${noun}`}
			className="flex flex-wrap items-center justify-between gap-3"
		>
			<p className="text-muted-foreground tabular-nums">
				Showing {formatCount((page - 1) * pageSize + 1)} to{" "}
				{formatCount(Math.min(page * pageSize, total))} of {formatCount(total)}{" "}
				{noun}
			</p>
			{pageCount > 1 && (
				<div className="flex gap-2">
					{step("Previous", page - 1)}
					{step("Next", page + 1)}
				</div>
			)}
		</nav>
	);
}
