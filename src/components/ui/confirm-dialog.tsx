"use client";

import { type ReactNode, useState } from "react";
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

/**
 * Asks before an action that matters. `onConfirm` returns a promise: the
 * dialog closes when it resolves, and stays open showing the error if not.
 */
export function ConfirmDialog({
	trigger,
	title,
	description,
	confirmLabel,
	destructive = false,
	onConfirm,
}: {
	/** The button that opens the dialog */
	trigger: ReactNode;
	title: string;
	description: ReactNode;
	confirmLabel: string;
	destructive?: boolean;
	onConfirm: () => Promise<unknown>;
}) {
	const [open, setOpen] = useState(false);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const confirm = async () => {
		setPending(true);
		setError(null);
		try {
			await onConfirm();
			setOpen(false);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong.");
		} finally {
			setPending(false);
		}
	};

	return (
		<AlertDialog
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				setError(null);
			}}
		>
			<AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>
				{error && (
					<p className="text-destructive" role="alert">
						{error}
					</p>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
					<Button
						variant={destructive ? "destructive" : "default"}
						disabled={pending}
						onClick={confirm}
					>
						{pending ? "Working…" : confirmLabel}
					</Button>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
