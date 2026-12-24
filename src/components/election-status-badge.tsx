import { Badge } from "@/components/ui/badge";

/** Where an election is: not open yet, open, paused or closed */
export function ElectionStatusBadge({
	startTime,
	endTime,
	isActive,
}: {
	startTime: Date;
	endTime: Date;
	isActive: boolean;
}) {
	const now = new Date();
	if (endTime <= now) return <Badge>Voting closed</Badge>;
	if (!isActive) return <Badge variant="warning">Voting paused</Badge>;
	if (startTime > now) return <Badge>Not open yet</Badge>;
	return <Badge variant="success">Voting open</Badge>;
}
