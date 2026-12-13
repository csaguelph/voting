"use client";

import { Calendar, Plus, Settings, Trash2, Users, Vote } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";

import { ElectionForm } from "@/components/admin/election-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { formatDateInAppTz } from "@/lib/datetime";
import { api } from "@/trpc/react";

export default function AdminDashboardPage() {
	const router = useRouter();
	const { data: session, status } = useSession();
	const [isCreateOpen, setIsCreateOpen] = useState(false);

	// Check authentication
	useEffect(() => {
		if (status === "unauthenticated") {
			router.push("/auth/signin");
		} else if (
			status === "authenticated" &&
			session.user.role !== "ADMIN" &&
			session.user.role !== "CRO"
		) {
			router.push("/dashboard");
		}
	}, [status, session, router]);

	const utils = api.useUtils();
	const { data: elections, isLoading } = api.admin.getAllElections.useQuery(
		undefined,
		{
			enabled: status === "authenticated",
		},
	);

	const createMutation = api.admin.createElection.useMutation({
		onSuccess: () => {
			void utils.admin.getAllElections.invalidate();
			setIsCreateOpen(false);
		},
	});

	const deleteMutation = api.admin.deleteElection.useMutation({
		onSuccess: () => {
			void utils.admin.getAllElections.invalidate();
		},
	});

	const handleCreate = (data: {
		name: string;
		description?: string;
		startTime: Date;
		endTime: Date;
		isActive?: boolean;
	}) => {
		createMutation.mutate(data);
	};

	const handleDelete = (id: string, electionName: string, votes: number) => {
		const message = [
			`Delete "${electionName}"?`,
			"It will disappear from the dashboard and voting in it will stop. It can't be edited afterwards.",
			`Its ${votes} vote(s), voters list, ballots and audit log are kept for the record.`,
		].join("\n\n");
		if (confirm(message)) {
			deleteMutation.mutate({ id });
		}
	};

	// Show loading while checking auth
	if (status === "loading") {
		return (
			<div className="flex items-center justify-center py-12">
				<p className="text-gray-600">Loading...</p>
			</div>
		);
	}

	// Don't render if not authenticated or not admin
	if (
		!session ||
		(session.user.role !== "ADMIN" && session.user.role !== "CRO")
	) {
		return null;
	}

	return (
		<div>
			{/* Header */}
			<div className="mb-8 flex items-center justify-between">
				<div>
					<h1 className="text-4xl font-bold text-gray-900">Elections</h1>
					<p className="text-gray-600">Manage elections, voters, and ballots</p>
				</div>

				<Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
					<DialogTrigger asChild>
						<Button>
							<Plus className="mr-2 h-4 w-4" />
							Create Election
						</Button>
					</DialogTrigger>
					<ElectionForm
						mode="create"
						onSubmit={handleCreate}
						onCancel={() => setIsCreateOpen(false)}
						isSubmitting={createMutation.isPending}
					/>
				</Dialog>
			</div>

			{/* Elections Grid */}
			{isLoading ? (
				<div className="text-center text-gray-600">Loading elections...</div>
			) : elections && elections.length > 0 ? (
				<div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
					{elections.map((election) => (
						<Card key={election.id}>
							<CardHeader>
								<div className="flex items-start justify-between">
									<div className="flex-1">
										<CardTitle className="mb-1">{election.name}</CardTitle>
										<CardDescription className="line-clamp-2">
											{election.description || "No description"}
										</CardDescription>
									</div>
									{!election.isActive && (
										<Badge variant="destructive" className="ml-2">
											Voting Paused
										</Badge>
									)}
								</div>
							</CardHeader>
							<CardContent>
								<div className="mb-4 space-y-2 text-sm">
									<div className="flex items-center gap-2 text-gray-600">
										<Calendar className="h-4 w-4" />
										<span>
											{formatDateInAppTz(new Date(election.startTime))} –{" "}
											{formatDateInAppTz(new Date(election.endTime))}
										</span>
									</div>
									<div className="flex items-center gap-2 text-gray-600">
										<Users className="h-4 w-4" />
										<span>{election._count.eligibleVoters} voters</span>
									</div>
									<div className="flex items-center gap-2 text-gray-600">
										<Vote className="h-4 w-4" />
										<span>
											{election._count.ballots} ballots, {election._count.votes}{" "}
											votes
										</span>
									</div>
								</div>

								<div className="flex gap-2">
									<Button asChild className="flex-1" size="sm">
										<Link href={`/admin/${election.id}`}>
											<Settings className="mr-2 h-4 w-4" />
											Manage
										</Link>
									</Button>
									<Button
										variant="outline"
										size="sm"
										onClick={() =>
											handleDelete(
												election.id,
												election.name,
												election._count.votes,
											)
										}
										disabled={deleteMutation.isPending}
										aria-label={`Delete ${election.name}`}
									>
										<Trash2 className="h-4 w-4" aria-hidden="true" />
									</Button>
								</div>
							</CardContent>
						</Card>
					))}
				</div>
			) : (
				<Card className="p-12 text-center">
					<p className="mb-4 text-gray-600">
						No elections yet. Create your first election to get started.
					</p>
					<Button onClick={() => setIsCreateOpen(true)}>
						<Plus className="mr-2 h-4 w-4" />
						Create Election
					</Button>
				</Card>
			)}
		</div>
	);
}
