"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { LabelledField } from "@/components/ui/labelled-field";
import { Empty, Loading } from "@/components/ui/message";
import { NativeSelect } from "@/components/ui/native-select";
import { Pagination } from "@/components/ui/pagination";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { COLLEGES, collegeName } from "@/lib/constants/colleges";
import { api } from "@/trpc/react";

const PAGE_SIZE = 50;

/** Everyone who can vote in an election, with search and filters */
export function VoterTable({ electionId }: { electionId: string }) {
	const [page, setPage] = useState(1);
	const [search, setSearch] = useState("");
	const [debouncedSearch, setDebouncedSearch] = useState("");
	const [college, setCollege] = useState("");
	const [status, setStatus] = useState<"" | "voted" | "not-yet">("");

	// Search once typing pauses
	useEffect(() => {
		const timer = setTimeout(() => {
			setDebouncedSearch(search);
			setPage(1);
		}, 300);
		return () => clearTimeout(timer);
	}, [search]);

	const { data, error } = api.admin.getVoters.useQuery(
		{
			electionId,
			page,
			pageSize: PAGE_SIZE,
			search: debouncedSearch || undefined,
			college: college || undefined,
			hasVoted: status === "" ? undefined : status === "voted",
		},
		// Keep the current rows up while the next page loads
		{ placeholderData: (previous) => previous },
	);

	return (
		<>
			<div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
				<LabelledField label="Search name or email">
					{(control) => (
						<Input
							{...control}
							type="search"
							value={search}
							onChange={(e) => setSearch(e.target.value)}
						/>
					)}
				</LabelledField>
				<LabelledField label="College">
					{(control) => (
						<NativeSelect
							{...control}
							value={college}
							onChange={(e) => {
								setCollege(e.target.value);
								setPage(1);
							}}
						>
							<option value="">All colleges</option>
							{COLLEGES.map((code) => (
								<option key={code} value={code}>
									{collegeName(code)}
								</option>
							))}
						</NativeSelect>
					)}
				</LabelledField>
				<LabelledField label="Status">
					{(control) => (
						<NativeSelect
							{...control}
							value={status}
							onChange={(e) => {
								setStatus(e.target.value as typeof status);
								setPage(1);
							}}
						>
							<option value="">Any</option>
							<option value="voted">Voted</option>
							<option value="not-yet">Not yet</option>
						</NativeSelect>
					)}
				</LabelledField>
			</div>

			{error ? (
				<Empty>Couldn't load voters. {error.message}</Empty>
			) : !data ? (
				<Loading>Loading voters…</Loading>
			) : data.voters.length === 0 ? (
				<Empty>No voters found.</Empty>
			) : (
				<Table caption="Voters">
					<TableHeader>
						<TableRow>
							<TableHead>Name</TableHead>
							<TableHead>Email</TableHead>
							<TableHead>College</TableHead>
							<TableHead>Status</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{data.voters.map((voter) => (
							<TableRow key={voter.id}>
								<TableHead scope="row">
									{voter.firstName} {voter.lastName}
								</TableHead>
								<TableCell className="break-all">{voter.email}</TableCell>
								<TableCell label="College">
									{collegeName(voter.college)}
								</TableCell>
								<TableCell>
									{voter.hasVoted ? (
										<Badge variant="success">
											<Check aria-hidden="true" />
											Voted
										</Badge>
									) : (
										<span className="text-muted-foreground">Not yet</span>
									)}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			)}
			{data && (
				<Pagination
					page={page}
					pageSize={PAGE_SIZE}
					total={data.pagination.total}
					noun="voters"
					onPageChange={setPage}
				/>
			)}
		</>
	);
}
