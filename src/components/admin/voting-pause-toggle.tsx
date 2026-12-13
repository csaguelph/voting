"use client";

import { Loader2, Pause, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/trpc/react";

interface VotingPauseToggleProps {
	electionId: string;
	isActive: boolean;
}

/**
 * Pause or resume voting in an election. While paused, the server refuses
 * every vote, even during the voting window. The change is audit-logged.
 */
export function VotingPauseToggle({
	electionId,
	isActive,
}: VotingPauseToggleProps) {
	const [open, setOpen] = useState(false);
	const router = useRouter();
	const utils = api.useUtils();

	const update = api.admin.updateElection.useMutation({
		onSuccess: async () => {
			// The admin dashboard's list shows the paused state too
			await Promise.all([
				utils.election.getById.invalidate({ id: electionId }),
				utils.admin.getAllElections.invalidate(),
			]);
			setOpen(false);
			router.refresh();
		},
	});

	const label = isActive ? "Pause Voting" : "Resume Voting";

	return (
		<AlertDialog open={open} onOpenChange={setOpen}>
			<AlertDialogTrigger asChild>
				<Button variant={isActive ? "outline" : "default"} size="sm">
					{isActive ? (
						<Pause className="mr-2 h-4 w-4" aria-hidden="true" />
					) : (
						<Play className="mr-2 h-4 w-4" aria-hidden="true" />
					)}
					{label}
				</Button>
			</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{isActive ? "Pause voting?" : "Resume voting?"}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{isActive
							? "No one will be able to vote until you resume voting, even during the voting window. Votes already cast are kept. Students who open the ballot will be told voting is paused."
							: "Students on the voters list will be able to vote again while the voting window is open."}
					</AlertDialogDescription>
				</AlertDialogHeader>
				{update.error && (
					<p className="text-destructive text-sm" role="alert">
						{update.error.message}
					</p>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel disabled={update.isPending}>
						Cancel
					</AlertDialogCancel>
					<Button
						variant={isActive ? "destructive" : "default"}
						onClick={() =>
							update.mutate({ id: electionId, isActive: !isActive })
						}
						disabled={update.isPending}
					>
						{update.isPending && (
							<Loader2
								className="mr-2 h-4 w-4 animate-spin"
								aria-hidden="true"
							/>
						)}
						{label}
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
