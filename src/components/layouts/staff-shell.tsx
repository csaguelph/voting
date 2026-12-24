"use client";

import {
	Activity,
	ChartColumn,
	FileText,
	Flag,
	Layers,
	ListChecks,
	Lock,
	Menu,
	Settings,
	Users,
	X,
} from "lucide-react";
import { useParams } from "next/navigation";
import { type ReactNode, useState } from "react";

import { AccountMenu } from "@/components/layouts/account-menu";
import { Brand } from "@/components/layouts/brand";
import { NavLink } from "@/components/layouts/nav-link";
import { SkipLink } from "@/components/layouts/skip-link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";

/**
 * The staff area: a sidebar beside every page. While an election is open, its
 * own pages are listed first. On phones the sidebar opens from a menu button.
 */
export function StaffShell({
	isCRO,
	openReports,
	children,
}: {
	isCRO: boolean;
	openReports: number;
	children: ReactNode;
}) {
	const { electionId } = useParams<{ electionId?: string }>();
	const [open, setOpen] = useState(false);
	const { data: elections } = api.admin.getAllElections.useQuery(undefined, {
		enabled: Boolean(electionId),
	});
	const election = elections?.find((e) => e.id === electionId);

	return (
		<div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
			<SkipLink />
			<div className="border-b bg-card px-4 py-2 lg:border-r lg:border-b-0 print:hidden">
				<div className="lg:sticky lg:top-2">
					<div className="flex items-center justify-between gap-2">
						<Brand href="/admin" />
						<Button
							variant="ghost"
							className="lg:hidden"
							aria-expanded={open}
							aria-controls="staff-nav"
							onClick={() => setOpen(!open)}
						>
							{open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
							Menu
						</Button>
					</div>
					<nav
						id="staff-nav"
						aria-label="Staff"
						className={cn("space-y-4 py-3 lg:block", !open && "hidden")}
					>
						{electionId && (
							<NavGroup title={election?.name ?? "This election"}>
								<NavLink
									href={`/admin/${electionId}`}
									exact
									onClick={() => setOpen(false)}
								>
									<Activity aria-hidden="true" />
									Overview
								</NavLink>
								<NavLink
									href={`/admin/${electionId}/ballots`}
									onClick={() => setOpen(false)}
								>
									<ListChecks aria-hidden="true" />
									Ballots
								</NavLink>
								<NavLink
									href={`/admin/${electionId}/voters`}
									onClick={() => setOpen(false)}
								>
									<Users aria-hidden="true" />
									Voters
								</NavLink>
								<NavLink
									href={`/admin/${electionId}/results`}
									onClick={() => setOpen(false)}
								>
									<ChartColumn aria-hidden="true" />
									Results
								</NavLink>
								{isCRO && (
									<NavLink
										href={`/admin/${electionId}/proof`}
										onClick={() => setOpen(false)}
									>
										<Lock aria-hidden="true" />
										Vote proof
									</NavLink>
								)}
							</NavGroup>
						)}
						<NavGroup title="All elections">
							<NavLink href="/admin" exact onClick={() => setOpen(false)}>
								<Layers aria-hidden="true" />
								Elections
							</NavLink>
							{/* Reports name the voter, so only the CRO sees them */}
							{isCRO && (
								<NavLink href="/admin/reports" onClick={() => setOpen(false)}>
									<Flag aria-hidden="true" />
									Reports{openReports > 0 && ` (${openReports} open)`}
								</NavLink>
							)}
							<NavLink href="/admin/audit" onClick={() => setOpen(false)}>
								<FileText aria-hidden="true" />
								Audit log
							</NavLink>
							<NavLink href="/admin/settings" onClick={() => setOpen(false)}>
								<Settings aria-hidden="true" />
								Quorum settings
							</NavLink>
						</NavGroup>
						<div className="border-t pt-3">
							<AccountMenu side="staff" />
						</div>
					</nav>
				</div>
			</div>
			<main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
				{children}
			</main>
		</div>
	);
}

function NavGroup({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div>
			<p className="px-3 pb-1 text-sm break-words text-muted-foreground">
				{title}
			</p>
			<div className="space-y-0.5">{children}</div>
		</div>
	);
}
