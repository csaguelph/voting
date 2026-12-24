"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import type { ReactNode } from "react";

import { AccountMenu } from "@/components/layouts/account-menu";
import { Brand } from "@/components/layouts/brand";
import { Footer } from "@/components/layouts/footer";
import { Frame } from "@/components/layouts/frame";
import { NavLink } from "@/components/layouts/nav-link";
import { SkipLink } from "@/components/layouts/skip-link";
import { Button } from "@/components/ui/button";

const LINKS = [
	{ href: "/dashboard", label: "My elections" },
	{ href: "/verify", label: "Check my vote" },
	{ href: "/about", label: "How it works" },
];

/** Header and footer around every page outside the staff area */
export function SiteShell({ children }: { children: ReactNode }) {
	const { status } = useSession();

	return (
		<div className="flex min-h-dvh flex-col">
			<SkipLink />
			<header className="border-b-2 border-foreground bg-card print:hidden">
				<Frame className="flex items-center justify-between gap-4 py-2">
					<div className="flex min-w-0 items-center gap-6">
						<Brand href={status === "authenticated" ? "/dashboard" : "/"} />
						<nav aria-label="Main" className="hidden gap-1 md:flex">
							{LINKS.map((link) => (
								<NavLink key={link.href} href={link.href}>
									{link.label}
								</NavLink>
							))}
						</nav>
					</div>
					<div className="flex items-center gap-1">
						{status === "unauthenticated" && (
							<Button asChild>
								<Link href="/auth/signin">Sign in</Link>
							</Button>
						)}
						<AccountMenu side="student" links={LINKS} />
					</div>
				</Frame>
			</header>
			<main id="main" tabIndex={-1} className="flex-1 outline-none">
				{children}
			</main>
			<Footer />
		</div>
	);
}
