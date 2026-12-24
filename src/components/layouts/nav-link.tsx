"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** A link in the header or sidebar that shows when its page is open */
export function NavLink({
	href,
	exact = false,
	className,
	...props
}: Omit<ComponentProps<typeof Link>, "href"> & {
	href: string;
	/** Match this page only, not the pages under it */
	exact?: boolean;
}) {
	const pathname = usePathname();
	const current =
		pathname === href || (!exact && pathname.startsWith(`${href}/`));

	return (
		<Link
			href={href}
			aria-current={current ? "page" : undefined}
			className={cn(
				"flex min-h-11 items-center gap-2.5 rounded-md px-3 font-medium hover:bg-muted aria-[current=page]:bg-accent [&_svg]:size-4 [&_svg]:shrink-0",
				className,
			)}
			{...props}
		/>
	);
}
