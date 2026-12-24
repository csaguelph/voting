"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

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
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { COLLEGES, collegeName } from "@/lib/constants/colleges";
import { api, type RouterOutputs } from "@/trpc/react";

const ballotFormSchema = z.object({
	title: z.string().min(1, "Title is required"),
	type: z.enum(["EXECUTIVE", "DIRECTOR", "REFERENDUM"]),
	college: z.string().optional(),
	seatsAvailable: z.coerce.number<number>().int().min(1),
	// Referendum fields
	preamble: z.string().optional(),
	question: z.string().optional(),
	sponsor: z.string().optional(),
});

type BallotFormValues = z.infer<typeof ballotFormSchema>;

interface BallotFormProps {
	electionId: string;
	/** The ballot to edit. Without one, the form creates a ballot. */
	ballot?: RouterOutputs["ballot"]["getByElection"][number];
}

/** Create or edit a ballot, in a dialog opened by `trigger` */
export function BallotForm({
	trigger,
	...props
}: BallotFormProps & { trigger: ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{trigger}</DialogTrigger>
			<DialogContent className="sm:max-w-2xl">
				<BallotFields {...props} onDone={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	);
}

function BallotFields({
	electionId,
	ballot,
	onDone,
}: BallotFormProps & { onDone: () => void }) {
	const utils = api.useUtils();
	const onSuccess = async () => {
		await utils.ballot.getByElection.invalidate({ electionId });
		onDone();
	};
	const create = api.ballot.create.useMutation({ onSuccess });
	const update = api.ballot.update.useMutation({ onSuccess });
	const isPending = create.isPending || update.isPending;
	const error = create.error ?? update.error;

	const form = useForm<BallotFormValues>({
		resolver: zodResolver(ballotFormSchema),
		defaultValues: {
			title: ballot?.title ?? "",
			type: ballot?.type ?? "EXECUTIVE",
			college: ballot?.college ?? undefined,
			seatsAvailable: ballot?.seatsAvailable ?? 1,
			preamble: ballot?.preamble ?? undefined,
			question: ballot?.question ?? undefined,
			sponsor: ballot?.sponsor ?? undefined,
		},
	});
	const type = form.watch("type");
	const isReferendum = type === "REFERENDUM";

	const onSubmit = ({ type, ...data }: BallotFormValues) => {
		const fields = {
			title: data.title,
			seatsAvailable: data.seatsAvailable,
			college: type === "DIRECTOR" ? data.college : undefined,
			preamble: isReferendum ? data.preamble : undefined,
			question: isReferendum ? data.question : undefined,
			sponsor: isReferendum ? data.sponsor : undefined,
		};
		if (ballot) update.mutate({ id: ballot.id, ...fields });
		else create.mutate({ electionId, type, ...fields });
	};

	return (
		<Form {...form}>
			<form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
				<DialogHeader>
					<DialogTitle>
						{ballot ? `Edit ${ballot.title}` : "Create new ballot"}
					</DialogTitle>
					<DialogDescription>
						Everyone votes on executive and referendum ballots. Only one
						college's students vote on a director ballot.
					</DialogDescription>
				</DialogHeader>
				<FormField
					control={form.control}
					name="type"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Ballot type</FormLabel>
							<FormControl>
								<NativeSelect {...field} disabled={Boolean(ballot)}>
									<option value="EXECUTIVE">Executive (university-wide)</option>
									<option value="DIRECTOR">Director (college-specific)</option>
									<option value="REFERENDUM">
										Referendum (yes/no question)
									</option>
								</NativeSelect>
							</FormControl>
							{ballot && (
								<FormDescription>
									Ballot type cannot be changed after creation.
								</FormDescription>
							)}
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="title"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Title</FormLabel>
							<FormControl>
								<Input {...field} />
							</FormControl>
							<FormDescription>
								{isReferendum
									? "A short name for the referendum, such as Transit Funding"
									: "The position being voted on, such as President"}
							</FormDescription>
							<FormMessage />
						</FormItem>
					)}
				/>
				{type === "DIRECTOR" && (
					<FormField
						control={form.control}
						name="college"
						render={({ field }) => (
							<FormItem>
								<FormLabel>College</FormLabel>
								<FormControl>
									<NativeSelect {...field} value={field.value ?? ""}>
										<option value="" disabled>
											Select college
										</option>
										{COLLEGES.map((code) => (
											<option key={code} value={code}>
												{collegeName(code)}
											</option>
										))}
									</NativeSelect>
								</FormControl>
								<FormDescription>
									Only students from this college can vote on this ballot
								</FormDescription>
								<FormMessage />
							</FormItem>
						)}
					/>
				)}
				{isReferendum ? (
					<>
						<FormField
							control={form.control}
							name="question"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Question</FormLabel>
									<FormControl>
										<Textarea {...field} />
									</FormControl>
									<FormDescription>
										The yes or no question voters will answer
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="preamble"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Preamble (optional)</FormLabel>
									<FormControl>
										<Textarea {...field} />
									</FormControl>
									<FormDescription>
										Background information and context for voters
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="sponsor"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Sponsor (optional)</FormLabel>
									<FormControl>
										<Input {...field} />
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
					</>
				) : (
					<FormField
						control={form.control}
						name="seatsAvailable"
						render={({ field }) => (
							<FormItem>
								<FormLabel>Seats available</FormLabel>
								<FormControl>
									<Input type="number" min={1} {...field} />
								</FormControl>
								<FormDescription>
									How many candidates can be elected
								</FormDescription>
								<FormMessage />
							</FormItem>
						)}
					/>
				)}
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
						{isPending ? "Saving…" : ballot ? "Save" : "Create ballot"}
					</Button>
				</DialogFooter>
			</form>
		</Form>
	);
}
