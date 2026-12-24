"use client";

import { LogOut, Menu, SlidersHorizontal, User, Vote } from "lucide-react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Who is signed in, sign out, and for staff a switch between the student and
 * staff sides. On phones it also holds the header's links.
 */
export function AccountMenu({
	side,
	links = [],
}: {
	/** The side of the app this menu is shown on */
	side: "student" | "staff";
	links?: { href: string; label: string }[];
}) {
	const { data: session } = useSession();
	const user = session?.user;
	const isStaff = user?.role === "ADMIN" || user?.role === "CRO";
	const name = user?.name || user?.email;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				{side === "staff" ? (
					<Button variant="ghost" className="max-w-full justify-start px-3">
						<User aria-hidden="true" />
						<span className="truncate">{name ?? "Account"}</span>
					</Button>
				) : (
					<Button variant="ghost" className={cn(!user && "md:hidden")}>
						<User aria-hidden="true" className="hidden md:block" />
						<span className="hidden max-w-48 truncate md:block">{name}</span>
						<Menu aria-hidden="true" className="md:hidden" />
						<span className="md:sr-only">Menu</span>
					</Button>
				)}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-64">
				{links.map((link) => (
					<DropdownMenuItem key={link.href} asChild className="md:hidden">
						<Link href={link.href}>{link.label}</Link>
					</DropdownMenuItem>
				))}
				{user && (
					<>
						{links.length > 0 && (
							<DropdownMenuSeparator className="md:hidden" />
						)}
						<DropdownMenuLabel className="break-words">
							{name}
							{user.name && (
								<span className="block font-normal text-muted-foreground">
									{user.email}
								</span>
							)}
						</DropdownMenuLabel>
						{isStaff && (
							<DropdownMenuItem asChild>
								{side === "student" ? (
									<Link href="/admin">
										<SlidersHorizontal aria-hidden="true" />
										Run elections
									</Link>
								) : (
									<Link href="/dashboard">
										<Vote aria-hidden="true" />
										Student view
									</Link>
								)}
							</DropdownMenuItem>
						)}
						<DropdownMenuItem onSelect={() => signOut({ callbackUrl: "/" })}>
							<LogOut aria-hidden="true" />
							Sign out
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
