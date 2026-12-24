"use client";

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
import { Textarea } from "@/components/ui/textarea";
import { parseLocalDateTimeInAppTz } from "@/lib/datetime";
import { api } from "@/trpc/react";

/** The "Create election" button and the dialog it opens */
export function CreateElectionDialog() {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button>Create election</Button>
			</DialogTrigger>
			<DialogContent>
				<ElectionForm onDone={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	);
}

function ElectionForm({ onDone }: { onDone: () => void }) {
	const utils = api.useUtils();
	const create = api.admin.createElection.useMutation({
		onSuccess: async () => {
			await utils.admin.getAllElections.invalidate();
			onDone();
		},
	});

	const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const data = new FormData(e.currentTarget);
		const value = (name: string) => String(data.get(name) ?? "").trim();
		create.mutate({
			name: value("name"),
			description: value("description") || undefined,
			startTime: parseLocalDateTimeInAppTz(
				value("startDate"),
				value("startTime"),
			),
			endTime: parseLocalDateTimeInAppTz(value("endDate"), value("endTime")),
		});
	};

	return (
		<form onSubmit={handleSubmit} className="space-y-4">
			<DialogHeader>
				<DialogTitle>Create new election</DialogTitle>
				<DialogDescription>
					Times are in Toronto time. You add ballots and voters next.
				</DialogDescription>
			</DialogHeader>
			<LabelledField label="Election name">
				{(control) => (
					<Input
						{...control}
						name="name"
						placeholder="2027 CSA General Election"
						required
					/>
				)}
			</LabelledField>
			<LabelledField label="Description (optional)">
				{(control) => <Textarea {...control} name="description" />}
			</LabelledField>
			<div className="grid gap-4 sm:grid-cols-2">
				<LabelledField label="Start date">
					{(control) => (
						<Input {...control} name="startDate" type="date" required />
					)}
				</LabelledField>
				<LabelledField label="Start time">
					{(control) => (
						<Input {...control} name="startTime" type="time" required />
					)}
				</LabelledField>
				<LabelledField label="End date">
					{(control) => (
						<Input {...control} name="endDate" type="date" required />
					)}
				</LabelledField>
				<LabelledField label="End time">
					{(control) => (
						<Input {...control} name="endTime" type="time" required />
					)}
				</LabelledField>
			</div>
			{create.error && (
				<Alert variant="destructive" role="alert">
					<p>{create.error.message}</p>
				</Alert>
			)}
			<DialogFooter>
				<Button
					type="button"
					variant="outline"
					onClick={onDone}
					disabled={create.isPending}
				>
					Cancel
				</Button>
				<Button type="submit" disabled={create.isPending}>
					{create.isPending ? "Creating…" : "Create election"}
				</Button>
			</DialogFooter>
		</form>
	);
}
