"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LabelledField } from "@/components/ui/labelled-field";
import {
	formatDateTimeLocalForInput,
	formatSpokenInAppTz,
	parseDateTimeLocalInAppTz,
} from "@/lib/datetime";
import { api } from "@/trpc/react";

/** Move an election's closing time later */
export function ExtendDeadlineDialog({
	electionId,
	currentEndTime,
}: {
	electionId: string;
	currentEndTime: Date;
}) {
	const [open, setOpen] = useState(false);
	const [newEndTime, setNewEndTime] = useState("");
	const router = useRouter();
	const utils = api.useUtils();

	const extend = api.admin.updateElectionEndTime.useMutation({
		onSuccess: async () => {
			await utils.election.getById.invalidate({ id: electionId });
			await utils.admin.getMonitoringData.invalidate({ electionId });
			setOpen(false);
			router.refresh();
		},
	});

	const handleSubmit = (e: FormEvent) => {
		e.preventDefault();
		extend.mutate({
			electionId,
			endTime: parseDateTimeLocalInAppTz(newEndTime),
		});
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button variant="outline">Extend deadline</Button>
			</DialogTrigger>
			<DialogContent>
				<form onSubmit={handleSubmit} className="space-y-4">
					<DialogHeader>
						<DialogTitle>Extend election deadline</DialogTitle>
						<DialogDescription>
							Voting closes {formatSpokenInAppTz(currentEndTime)}. You can only
							make it later, not earlier.
						</DialogDescription>
					</DialogHeader>
					<LabelledField
						label="New end time"
						hint="Toronto time, after the current deadline"
					>
						{(control) => (
							<Input
								{...control}
								type="datetime-local"
								value={newEndTime}
								onChange={(e) => setNewEndTime(e.target.value)}
								min={formatDateTimeLocalForInput(currentEndTime)}
								required
							/>
						)}
					</LabelledField>
					{extend.error && (
						<Alert variant="destructive" role="alert">
							<p>{extend.error.message}</p>
						</Alert>
					)}
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => setOpen(false)}
							disabled={extend.isPending}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={extend.isPending}>
							{extend.isPending ? "Updating…" : "Update deadline"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
