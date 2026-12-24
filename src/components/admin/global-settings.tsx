"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Empty, Loading } from "@/components/ui/message";
import { api, type RouterOutputs } from "@/trpc/react";

const percentage = z.coerce
	.number<number>("Enter a number from 1 to 100")
	.min(1, "Enter a number from 1 to 100")
	.max(100, "Enter a number from 1 to 100");

const quorumSchema = z.object({
	executiveQuorum: percentage,
	directorQuorum: percentage,
	referendumQuorum: percentage,
});

type QuorumValues = z.infer<typeof quorumSchema>;

const FIELDS = [
	{
		name: "executiveQuorum",
		label: "Executive quorum (%)",
		hint: "For President, VP Internal, and other executive positions",
	},
	{
		name: "directorQuorum",
		label: "Director quorum (%)",
		hint: "For college director positions, worked out per college",
	},
	{
		name: "referendumQuorum",
		label: "Referendum quorum (%)",
		hint: "For referendums",
	},
] as const satisfies {
	name: keyof QuorumValues;
	label: string;
	hint: string;
}[];

/** The turnout each type of ballot needs for its result to count */
export function GlobalSettings() {
	const { data: settings, error } = api.settings.getGlobal.useQuery();
	if (error) return <Empty>Couldn't load settings. {error.message}</Empty>;
	if (!settings) return <Loading>Loading settings…</Loading>;
	return <QuorumForm settings={settings} />;
}

function QuorumForm({
	settings: { executiveQuorum, directorQuorum, referendumQuorum },
}: {
	settings: RouterOutputs["settings"]["getGlobal"];
}) {
	const utils = api.useUtils();
	const update = api.settings.updateQuorum.useMutation({
		onSuccess: () => utils.settings.getGlobal.invalidate(),
	});
	const form = useForm<QuorumValues>({
		resolver: zodResolver(quorumSchema),
		values: { executiveQuorum, directorQuorum, referendumQuorum },
	});

	return (
		<Card>
			<Form {...form}>
				<form
					onSubmit={form.handleSubmit((values) => update.mutate(values))}
					className="space-y-6"
				>
					{FIELDS.map(({ name, label, hint }) => (
						<FormField
							key={name}
							control={form.control}
							name={name}
							render={({ field }) => (
								<FormItem>
									<FormLabel>{label}</FormLabel>
									<FormControl>
										<Input
											type="number"
											min={1}
											max={100}
											className="max-w-32"
											{...field}
										/>
									</FormControl>
									<FormDescription>{hint}</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
					))}
					<div className="flex flex-wrap gap-2">
						<Button type="submit" disabled={update.isPending}>
							{update.isPending ? "Saving…" : "Save settings"}
						</Button>
						{form.formState.isDirty && (
							<Button
								type="button"
								variant="outline"
								onClick={() => form.reset()}
							>
								Reset
							</Button>
						)}
					</div>
					{update.isSuccess && !form.formState.isDirty && (
						<Alert variant="success" role="status">
							<p>Settings saved</p>
						</Alert>
					)}
					{update.error && (
						<Alert variant="destructive" role="alert">
							<p>Couldn't save settings. {update.error.message}</p>
						</Alert>
					)}
				</form>
			</Form>
		</Card>
	);
}
