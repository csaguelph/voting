import { Badge } from "@/components/ui/badge";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { getAuditActor } from "@/lib/audit/actor";
import { formatInAppTz } from "@/lib/datetime";
import type { RouterOutputs } from "@/trpc/react";

type AuditLog = RouterOutputs["audit"]["getAuditLogs"]["logs"][number];

/** What was done, by whom and when, with the raw details on request */
export function AuditLogTable({ logs }: { logs: AuditLog[] }) {
	return (
		<Table caption="Audit log entries">
			<TableHeader>
				<TableRow>
					<TableHead>Time</TableHead>
					<TableHead>Action</TableHead>
					<TableHead>Election</TableHead>
					<TableHead>User</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{logs.map((log) => {
					const details = log.details as Record<string, unknown>;
					const actor = getAuditActor(details);
					return (
						<TableRow key={log.id}>
							<TableCell className="tabular-nums">
								{formatInAppTz(log.timestamp, {
									month: "short",
									day: "numeric",
									second: undefined,
								})}
							</TableCell>
							<TableCell>
								<span className="flex flex-wrap items-center gap-2 font-semibold">
									{log.displayName}
									<Badge>{log.category}</Badge>
								</span>
								<details>
									<summary className="inline-block py-1 text-primary underline underline-offset-4">
										Details
									</summary>
									<pre className="rounded-md bg-muted p-3 text-sm break-all whitespace-pre-wrap">
										{JSON.stringify(details, null, 2)}
									</pre>
								</details>
							</TableCell>
							<TableCell label="Election">
								{log.election ? log.election.name : "None"}
								{log.election?.deletedAt && " (deleted)"}
							</TableCell>
							<TableCell label="User">
								{actor.email ? (
									<>
										<span className="break-all">{actor.email}</span>
										{actor.role && (
											<span className="text-muted-foreground">
												{" "}
												{actor.role}
											</span>
										)}
									</>
								) : (
									"System"
								)}
							</TableCell>
						</TableRow>
					);
				})}
			</TableBody>
		</Table>
	);
}
