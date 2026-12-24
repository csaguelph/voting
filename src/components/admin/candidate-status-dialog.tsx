"use client";

import { type FormEvent, type ReactNode, useState } from "react";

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
import { NativeSelect } from "@/components/ui/native-select";
import { api, type RouterOutputs } from "@/trpc/react";

type Candidate =
	RouterOutputs["ballot"]["getByElection"][number]["candidates"][number];

interface CandidateStatusProps {
	electionId: string;
	candidate: Candidate;
}

/** Mark a candidate withdrawn or disqualified, or active again */
export function CandidateStatusDialog({
	trigger,
	...props
}: CandidateStatusProps & { trigger: ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{trigger}</DialogTrigger>
			<DialogContent>
				<StatusForm {...props} onDone={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	);
}

function StatusForm({
	electionId,
	candidate,
	onDone,
}: CandidateStatusProps & { onDone: () => void }) {
	const [status, setStatus] = useState(candidate.status);
	const [reason, setReason] = useState(candidate.statusReason ?? "");
	const utils = api.useUtils();
	const save = api.ballot.setCandidateStatus.useMutation({
		onSuccess: async () => {
			await utils.ballot.getByElection.invalidate({ electionId });
			onDone();
		},
	});

	const handleSubmit = (e: FormEvent) => {
		e.preventDefault();
		save.mutate({
			id: candidate.id,
			status,
			statusReason: reason.trim() || undefined,
		});
	};

	return (
		<form onSubmit={handleSubmit} className="space-y-4">
			<DialogHeader>
				<DialogTitle>Status of {candidate.name}</DialogTitle>
				<DialogDescription>
					Votes for a withdrawn or disqualified candidate count for quorum only.
					On ranked ballots, they flow to the voter's next choice.
				</DialogDescription>
			</DialogHeader>
			<LabelledField label="Status">
				{(control) => (
					<NativeSelect
						{...control}
						value={status}
						onChange={(e) => setStatus(e.target.value as typeof status)}
					>
						<option value="ACTIVE">Active</option>
						<option value="WITHDRAWN">Withdrawn</option>
						<option value="DISQUALIFIED">Disqualified</option>
					</NativeSelect>
				)}
			</LabelledField>
			{status !== "ACTIVE" && (
				<LabelledField
					label="Reason (optional)"
					hint="Shown on the public results page"
				>
					{(control) => (
						<Input
							{...control}
							value={reason}
							maxLength={500}
							onChange={(e) => setReason(e.target.value)}
						/>
					)}
				</LabelledField>
			)}
			{save.error && (
				<Alert variant="destructive" role="alert">
					<p>{save.error.message}</p>
				</Alert>
			)}
			<DialogFooter>
				<Button
					type="button"
					variant="outline"
					onClick={onDone}
					disabled={save.isPending}
				>
					Cancel
				</Button>
				<Button type="submit" disabled={save.isPending}>
					{save.isPending ? "Saving…" : "Save status"}
				</Button>
			</DialogFooter>
		</form>
	);
}
