"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AuditLogTable } from "@/components/admin/audit-log-table";
import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LabelledField } from "@/components/ui/labelled-field";
import { Empty, Loading } from "@/components/ui/message";
import { NativeSelect } from "@/components/ui/native-select";
import { Pagination } from "@/components/ui/pagination";
import { downloadText } from "@/lib/download";
import { api } from "@/trpc/react";

const PAGE_SIZE = 50;
const NO_FILTERS = { electionId: "", action: "", search: "" };

/** Every recorded action in every election, with filters and an export */
export default function AuditLogPage() {
	const [filters, setFilters] = useState(NO_FILTERS);
	const [page, setPage] = useState(1);
	const electionId = filters.electionId || undefined;
	const action = filters.action || undefined;

	const { data, error } = api.audit.getAuditLogs.useQuery(
		{
			electionId,
			action,
			search: filters.search || undefined,
			limit: PAGE_SIZE,
			offset: (page - 1) * PAGE_SIZE,
		},
		// Keep the current rows up while the next ones load
		{ placeholderData: (previous) => previous },
	);
	// Includes deleted elections
	const { data: elections } = api.audit.getElections.useQuery();
	const { data: actionTypes } = api.audit.getActionTypes.useQuery();
	const utils = api.useUtils();

	const filterBy = (change: Partial<typeof NO_FILTERS>) => {
		setFilters({ ...filters, ...change });
		setPage(1);
	};

	const handleExport = async () => {
		try {
			const { csv, filename } = await utils.client.audit.exportAuditLogs.query({
				electionId,
				action,
			});
			downloadText(csv, filename, "text/csv");
		} catch (error) {
			toast.error("Couldn't export the audit log", {
				description: error instanceof Error ? error.message : undefined,
			});
		}
	};

	return (
		<Page
			title="Audit log"
			description="Every action staff and voters take is recorded here. The export follows the election and action filters."
			actions={
				<Button variant="outline" onClick={handleExport}>
					<Download aria-hidden="true" />
					Export CSV
				</Button>
			}
		>
			<Card>
				<div className="grid gap-4 sm:grid-cols-3">
					<LabelledField label="Election">
						{(control) => (
							<NativeSelect
								{...control}
								value={filters.electionId}
								onChange={(e) => filterBy({ electionId: e.target.value })}
							>
								<option value="">All elections</option>
								{elections?.map((election) => (
									<option key={election.id} value={election.id}>
										{election.name}
										{election.deletedAt && " (deleted)"}
									</option>
								))}
							</NativeSelect>
						)}
					</LabelledField>
					<LabelledField label="Action type">
						{(control) => (
							<NativeSelect
								{...control}
								value={filters.action}
								onChange={(e) => filterBy({ action: e.target.value })}
							>
								<option value="">All actions</option>
								{actionTypes?.map(({ value, label }) => (
									<option key={value} value={value}>
										{label}
									</option>
								))}
							</NativeSelect>
						)}
					</LabelledField>
					<LabelledField label="Search">
						{(control) => (
							<Input
								{...control}
								type="search"
								value={filters.search}
								onChange={(e) => filterBy({ search: e.target.value })}
							/>
						)}
					</LabelledField>
				</div>
				<Button
					variant="outline"
					className="self-start"
					onClick={() => filterBy(NO_FILTERS)}
				>
					Clear filters
				</Button>
				{error ? (
					<Empty>Couldn't load the audit log. {error.message}</Empty>
				) : !data ? (
					<Loading>Loading the audit log…</Loading>
				) : data.logs.length === 0 ? (
					<Empty>No entries match these filters.</Empty>
				) : (
					<AuditLogTable logs={data.logs} />
				)}
				{data && (
					<Pagination
						page={page}
						pageSize={PAGE_SIZE}
						total={data.total}
						noun="entries"
						onPageChange={setPage}
					/>
				)}
			</Card>
		</Page>
	);
}
