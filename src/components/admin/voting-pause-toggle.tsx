"use client";

import { Pause, Play } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { api } from "@/trpc/react";

/**
 * Pause or resume voting in an election. While paused, the server refuses
 * every vote, even during the voting window. The change is audit-logged.
 */
export function VotingPauseToggle({
	electionId,
	isActive,
}: {
	electionId: string;
	isActive: boolean;
}) {
	const router = useRouter();
	const utils = api.useUtils();
	const update = api.admin.updateElection.useMutation({
		onSuccess: async () => {
			// The elections list shows the paused state too
			await Promise.all([
				utils.election.getById.invalidate({ id: electionId }),
				utils.admin.getAllElections.invalidate(),
			]);
			router.refresh();
		},
	});

	const label = isActive ? "Pause voting" : "Resume voting";

	return (
		<ConfirmDialog
			trigger={
				<Button variant={isActive ? "outline" : "default"}>
					{isActive ? (
						<Pause aria-hidden="true" />
					) : (
						<Play aria-hidden="true" />
					)}
					{label}
				</Button>
			}
			title={`${label}?`}
			description={
				isActive
					? "No one will be able to vote until you resume voting, even during the voting window. Votes already cast are kept. Students who open the ballot will be told voting is paused."
					: "Students on the voters list will be able to vote again while the voting window is open."
			}
			confirmLabel={label}
			destructive={isActive}
			onConfirm={() =>
				update.mutateAsync({ id: electionId, isActive: !isActive })
			}
		/>
	);
}
