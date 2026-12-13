import { Activity, Calendar, FileText, Users, Vote } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ExtendDeadlineDialog } from "@/components/admin/extend-deadline-dialog";
import { MonitoringDashboard } from "@/components/admin/monitoring-dashboard";
import { VotingPauseToggle } from "@/components/admin/voting-pause-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requireAdmin } from "@/lib/auth/permissions";
import { formatInAppTz } from "@/lib/datetime";
import { api } from "@/trpc/server";

interface PageProps {
	params: Promise<{ electionId: string }>;
}

/**
 * Election Management Page
 * Central hub for managing a specific election
 * Protected: Requires ADMIN or CRO role
 */
export default async function ElectionManagementPage({ params }: PageProps) {
	await requireAdmin();

	const { electionId } = await params;

	// Fetch election details
	const election = await api.election.getById({ id: electionId });

	if (!election) {
		notFound();
	}

	// Fetch voter statistics
	const stats = await api.admin.getVoterStats({ electionId });

	const now = new Date();
	const hasStarted = new Date(election.startTime) <= now;
	const hasEnded = new Date(election.endTime) <= now;
	const isLive = hasStarted && !hasEnded;

	return (
		<div>
			{/* Header */}
			<div className="mb-8">
				<div className="mb-4 flex items-center gap-2">
					<Button variant="ghost" size="sm" asChild className="text-gray-700">
						<Link href="/admin">← Back to Dashboard</Link>
					</Button>
				</div>
				<div className="flex items-start justify-between">
					<div className="flex-1">
						<h1 className="mb-2 text-4xl font-bold text-gray-900">
							{election.name}
						</h1>
						<p className="text-gray-600">
							{election.description || "No description provided"}
						</p>
					</div>
					<div className="flex flex-wrap items-start justify-end gap-2">
						{!election.isActive && (
							<Badge variant="destructive" className="h-fit">
								Voting Paused
							</Badge>
						)}
						{isLive && election.isActive && (
							<Badge variant="default" className="h-fit bg-green-700">
								Live
							</Badge>
						)}
						{hasEnded && (
							<Badge variant="secondary" className="h-fit">
								Ended
							</Badge>
						)}
						{!hasEnded && (
							<VotingPauseToggle
								electionId={electionId}
								isActive={election.isActive}
							/>
						)}
					</div>
				</div>
			</div>

			{/* Quick Stats */}
			<div className="mb-8 grid gap-4 md:grid-cols-4">
				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center gap-2">
							<Calendar className="h-4 w-4" />
							Start Time
						</CardDescription>
					</CardHeader>
					<CardContent>
						<p className="font-medium text-gray-900">
							{formatInAppTz(new Date(election.startTime))}
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center gap-2">
							<Calendar className="h-4 w-4" />
							End Time
						</CardDescription>
					</CardHeader>
					<CardContent>
						<p className="font-medium text-gray-900">
							{formatInAppTz(new Date(election.endTime))}
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center gap-2">
							<Users className="h-4 w-4" />
							Voter Turnout
						</CardDescription>
					</CardHeader>
					<CardContent>
						<p className="text-2xl font-bold text-blue-600">
							{stats.turnoutPercentage.toFixed(1)}%
						</p>
						<p className="text-xs text-gray-600">
							{stats.totalVoted} / {stats.totalVoters}
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader className="pb-2">
						<CardDescription className="flex items-center gap-2">
							<Vote className="h-4 w-4" />
							Ballots
						</CardDescription>
					</CardHeader>
					<CardContent>
						<p className="text-2xl font-bold text-gray-900">
							{election.ballots.length}
						</p>
						<p className="text-xs text-gray-600">
							{election.ballots.reduce(
								(sum, b) => sum + b.candidates.length,
								0,
							)}{" "}
							candidates
						</p>
					</CardContent>
				</Card>
			</div>

			{/* Main Content - Tabs */}
			<Tabs
				defaultValue={isLive ? "monitoring" : "overview"}
				className="space-y-6"
			>
				<TabsList>
					{isLive && (
						<TabsTrigger value="monitoring">
							<Activity className="mr-2 h-4 w-4" />
							Live Monitoring
						</TabsTrigger>
					)}
					<TabsTrigger value="overview">Overview</TabsTrigger>
					<TabsTrigger value="voters">Voters ({stats.totalVoters})</TabsTrigger>
					<TabsTrigger value="ballots">
						Ballots ({election.ballots.length})
					</TabsTrigger>
					<TabsTrigger value="results">Results</TabsTrigger>
					<TabsTrigger value="proof">Proof</TabsTrigger>
				</TabsList>

				{/* Live Monitoring Tab - Only visible when election is active */}
				{isLive && (
					<TabsContent value="monitoring" className="space-y-6">
						<div className="flex justify-end">
							<ExtendDeadlineDialog
								electionId={electionId}
								currentEndTime={election.endTime}
							/>
						</div>
						<MonitoringDashboard electionId={electionId} />
					</TabsContent>
				)}

				{/* Overview Tab */}
				<TabsContent value="overview" className="space-y-6">
					<Card>
						<CardHeader>
							<CardTitle>Election Details</CardTitle>
						</CardHeader>
						<CardContent className="space-y-4">
							<div>
								<p className="mb-1 text-sm font-medium text-gray-600">Status</p>
								<p className="text-gray-900">
									{!hasStarted
										? "Not Started"
										: hasEnded
											? "Completed"
											: "In Progress"}
								</p>
							</div>
							<div>
								<p className="mb-1 text-sm font-medium text-gray-600">
									Duration
								</p>
								<p className="text-gray-900">
									{formatInAppTz(new Date(election.startTime), {
										year: "numeric",
										month: "2-digit",
										day: "2-digit",
									})}{" "}
									–{" "}
									{formatInAppTz(new Date(election.endTime), {
										year: "numeric",
										month: "2-digit",
										day: "2-digit",
									})}
								</p>
							</div>
							<div>
								<p className="mb-1 text-sm font-medium text-gray-600">
									Created
								</p>
								<p className="text-gray-900">
									{formatInAppTz(new Date(election.createdAt))}
								</p>
							</div>
						</CardContent>
					</Card>

					<Card>
						<CardHeader>
							<CardTitle>Quick Actions</CardTitle>
							<CardDescription>
								Common tasks for managing this election
							</CardDescription>
						</CardHeader>
						<CardContent className="grid gap-4 md:grid-cols-2">
							<Button asChild>
								<Link href={`/admin/${electionId}/voters`}>
									<Users className="mr-2 h-4 w-4" />
									Manage Voters
								</Link>
							</Button>
							<Button variant="outline" asChild>
								<Link href={`/admin/${electionId}/ballots`}>
									<Vote className="mr-2 h-4 w-4" />
									Manage Ballots
								</Link>
							</Button>
							<Button variant="outline" disabled>
								<FileText className="mr-2 h-4 w-4" />
								View Audit Log
							</Button>
							<Button variant="outline" disabled>
								<FileText className="mr-2 h-4 w-4" />
								Export Results
							</Button>
						</CardContent>
					</Card>
				</TabsContent>

				{/* Voters Tab */}
				<TabsContent value="voters" className="space-y-6">
					<div className="mb-4">
						<Button asChild>
							<Link href={`/admin/${electionId}/voters`}>
								<Users className="mr-2 h-4 w-4" />
								Go to Voter Management
							</Link>
						</Button>
					</div>

					<div>
						<h3 className="mb-4 text-lg font-semibold text-gray-900">
							Eligible Voters by College
						</h3>
						<div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6">
							{stats.byCollege.map((college) => (
								<Card key={college.college}>
									<CardHeader className="pb-2">
										<CardTitle className="text-base">
											{college.college}
										</CardTitle>
									</CardHeader>
									<CardContent>
										<p className="text-3xl font-bold text-gray-900">
											{college.totalVoters}
										</p>
										<p className="text-sm text-gray-600">Eligible Voters</p>
									</CardContent>
								</Card>
							))}
						</div>
					</div>
				</TabsContent>

				{/* Ballots Tab */}
				<TabsContent value="ballots">
					<div className="mb-4">
						<Button asChild>
							<Link href={`/admin/${electionId}/ballots`}>
								<Vote className="mr-2 h-4 w-4" />
								Go to Ballot Management
							</Link>
						</Button>
					</div>

					<Card>
						<CardHeader>
							<CardTitle>Ballots & Candidates</CardTitle>
							<CardDescription>
								Manage ballot types and candidates for this election
							</CardDescription>
						</CardHeader>
						<CardContent>
							{election.ballots.length === 0 ? (
								<div className="py-8 text-center">
									<p className="mb-4 text-gray-600">
										No ballots created yet. Create your first ballot to start
										adding candidates.
									</p>
									<Button asChild>
										<Link href={`/admin/${electionId}/ballots`}>
											<Vote className="mr-2 h-4 w-4" />
											Create First Ballot
										</Link>
									</Button>
								</div>
							) : (
								<div className="space-y-4">
									{election.ballots.map((ballot) => (
										<div
											key={ballot.id}
											className="flex items-center justify-between rounded-lg border p-4"
										>
											<div>
												<p className="font-medium">{ballot.title}</p>
												<p className="text-sm text-gray-600">
													{ballot.type}
													{ballot.college && ` - ${ballot.college}`} •{" "}
													{ballot.candidates.length} candidate
													{ballot.candidates.length !== 1 ? "s" : ""}
												</p>
											</div>
											<Button variant="outline" size="sm" asChild>
												<Link href={`/admin/${electionId}/ballots`}>
													Manage
												</Link>
											</Button>
										</div>
									))}
								</div>
							)}
						</CardContent>
					</Card>
				</TabsContent>

				{/* Results Tab */}
				<TabsContent value="results">
					<div className="mb-4">
						<Button asChild>
							<Link href={`/admin/${electionId}/results`}>
								<FileText className="mr-2 h-4 w-4" />
								Go to Results Page
							</Link>
						</Button>
					</div>

					<Card>
						<CardHeader>
							<CardTitle>Election Results</CardTitle>
							<CardDescription>
								View comprehensive results, finalize, and publish election
								outcomes
							</CardDescription>
						</CardHeader>
						<CardContent className="space-y-4">
							<div className="rounded-lg border p-4">
								<h4 className="mb-2 font-medium">Quick Stats</h4>
								<div className="grid gap-4 md:grid-cols-3">
									<div>
										<p className="text-sm text-gray-600">Total Votes Cast</p>
										<p className="text-2xl font-bold">{stats.totalVoted}</p>
									</div>
									<div>
										<p className="text-sm text-gray-600">Turnout</p>
										<p className="text-2xl font-bold">
											{stats.turnoutPercentage.toFixed(1)}%
										</p>
									</div>
									<div>
										<p className="text-sm text-gray-600">Total Ballots</p>
										<p className="text-2xl font-bold">
											{election.ballots.length}
										</p>
									</div>
								</div>
							</div>
							<p className="text-sm text-gray-600">
								View detailed results for each ballot, export data, and manage
								publication status on the full results page.
							</p>
						</CardContent>
					</Card>
				</TabsContent>

				{/* Proof Tab */}
				<TabsContent value="proof">
					<div className="mb-4">
						<Button asChild>
							<Link href={`/admin/${electionId}/proof`}>
								<FileText className="mr-2 h-4 w-4" />
								Go to Proof Generation Page
							</Link>
						</Button>
					</div>

					<Card>
						<CardHeader>
							<CardTitle>Cryptographic Proof</CardTitle>
							<CardDescription>
								Generate Merkle tree for vote verification
							</CardDescription>
						</CardHeader>
						<CardContent className="space-y-4">
							<p className="text-sm text-gray-600">
								Generate a cryptographic Merkle tree to enable voters to verify
								their votes were included in the final count. This provides
								mathematical proof of vote inclusion without revealing vote
								content.
							</p>
							<div className="rounded-lg border bg-blue-50 p-4">
								<h4 className="mb-2 font-medium text-blue-900">
									When to Generate
								</h4>
								<p className="text-sm text-blue-800">
									Generate the Merkle tree after the election has ended and all
									votes are final. This is typically done before or after
									finalizing results. Once generated, the tree cannot be
									regenerated to maintain integrity.
								</p>
							</div>
						</CardContent>
					</Card>
				</TabsContent>
			</Tabs>
		</div>
	);
}
