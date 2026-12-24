"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { WordCount } from "@/components/admin/word-count";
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
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { STATEMENT_WORD_LIMIT } from "@/lib/voting/statement";
import { api } from "@/trpc/react";

const candidateFormSchema = z.object({
	name: z.string().min(1, "Name is required"),
	statement: z.string().optional(),
});

type CandidateFormValues = z.infer<typeof candidateFormSchema>;

interface CandidateFormProps {
	electionId: string;
	ballotId: string;
	/** The candidate to edit. Without one, the form adds a candidate. */
	candidate?: { id: string; name: string; statement: string | null };
}

/** Add or edit a candidate, in a dialog opened by `trigger` */
export function CandidateForm({
	trigger,
	...props
}: CandidateFormProps & { trigger: ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{trigger}</DialogTrigger>
			<DialogContent className="sm:max-w-2xl">
				<CandidateFields {...props} onDone={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	);
}

function CandidateFields({
	electionId,
	ballotId,
	candidate,
	onDone,
}: CandidateFormProps & { onDone: () => void }) {
	const utils = api.useUtils();
	const onSuccess = async () => {
		await Promise.all([
			utils.ballot.getByElection.invalidate({ electionId }),
			utils.ballot.getById.invalidate({ id: ballotId }),
		]);
		onDone();
	};
	const add = api.ballot.addCandidate.useMutation({ onSuccess });
	const update = api.ballot.updateCandidate.useMutation({ onSuccess });
	const isPending = add.isPending || update.isPending;
	const error = add.error ?? update.error;

	const form = useForm<CandidateFormValues>({
		resolver: zodResolver(candidateFormSchema),
		defaultValues: {
			name: candidate?.name ?? "",
			statement: candidate?.statement ?? "",
		},
	});
	const statement = form.watch("statement") ?? "";

	const onSubmit = (data: CandidateFormValues) =>
		candidate
			? update.mutate({ id: candidate.id, ...data })
			: add.mutate({ ballotId, ...data });

	return (
		<Form {...form}>
			<form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
				<DialogHeader>
					<DialogTitle>
						{candidate ? `Edit ${candidate.name}` : "Add candidate"}
					</DialogTitle>
					<DialogDescription>
						Voters see the start of the statement and can open the rest.
					</DialogDescription>
				</DialogHeader>
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Candidate name</FormLabel>
							<FormControl>
								<Input {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="statement"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Candidate statement (optional)</FormLabel>
							<FormControl>
								<Textarea className="min-h-48" {...field} />
							</FormControl>
							<FormDescription>
								Up to {STATEMENT_WORD_LIMIT} words. You can save a longer one.
							</FormDescription>
							<WordCount text={statement} />
						</FormItem>
					)}
				/>
				{error && (
					<Alert variant="destructive" role="alert">
						<p>{error.message}</p>
					</Alert>
				)}
				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						onClick={onDone}
						disabled={isPending}
					>
						Cancel
					</Button>
					<Button type="submit" disabled={isPending}>
						{isPending ? "Saving…" : candidate ? "Save" : "Add candidate"}
					</Button>
				</DialogFooter>
			</form>
		</Form>
	);
}
