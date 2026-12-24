import { Badge } from "@/components/ui/badge";

/** Marks a candidate who is no longer running. Active ones need no badge. */
export function CandidateStatusBadge({
	status,
}: {
	status?: "ACTIVE" | "WITHDRAWN" | "DISQUALIFIED";
}) {
	if (!status || status === "ACTIVE") return null;
	return status === "WITHDRAWN" ? (
		<Badge>Withdrawn</Badge>
	) : (
		<Badge variant="destructive">Disqualified</Badge>
	);
}
