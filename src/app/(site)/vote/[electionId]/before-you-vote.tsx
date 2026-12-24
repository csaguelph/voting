"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Page } from "@/components/layouts/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ComplaintLink } from "@/components/voting/complaint-link";
import { formatTimeInAppTz } from "@/lib/datetime";
import { plural } from "@/lib/format";
import { api } from "@/trpc/react";

/** Minimum time on the notice before the ballot can be opened */
const READ_SECONDS = 5;

/**
 * Shown before the ballot: the campaign rules, then the voter re-enters their
 * student ID. Meant to make anyone voting on someone else's phone think twice.
 */
export function BeforeYouVote({
	electionId,
	voterName,
	lockedUntil: initialLockedUntil,
}: {
	electionId: string;
	voterName: string;
	lockedUntil: Date | null;
}) {
	const router = useRouter();
	const inputRef = useRef<HTMLInputElement>(null);
	const lockedRef = useRef<HTMLDivElement>(null);
	const [secondsLeft, setSecondsLeft] = useState(READ_SECONDS);
	const [lockedUntil, setLockedUntil] = useState(initialLockedUntil);
	const [error, setError] = useState<string | null>(null);
	const [confirmed, setConfirmed] = useState(false);
	// Move focus to the lockout message once it renders
	const focusLockout = useRef(false);

	useEffect(() => {
		if (secondsLeft <= 0) return;
		const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
		return () => clearTimeout(timer);
	}, [secondsLeft]);

	// Unlock once the lockout ends, without a reload
	useEffect(() => {
		if (!lockedUntil) return;
		const timer = setTimeout(
			() => setLockedUntil(null),
			Math.max(0, new Date(lockedUntil).getTime() - Date.now()),
		);
		return () => clearTimeout(timer);
	}, [lockedUntil]);

	useEffect(() => {
		if (lockedUntil && focusLockout.current) {
			focusLockout.current = false;
			lockedRef.current?.focus();
		}
	}, [lockedUntil]);

	const confirmIdentity = api.vote.confirmIdentity.useMutation({
		onSuccess: (result) => {
			if (result.status === "confirmed") {
				setConfirmed(true);
				// The page re-renders with the ballot
				router.refresh();
				return;
			}
			if (result.status === "locked") {
				setError(null);
				focusLockout.current = true;
				setLockedUntil(result.lockedUntil);
				return;
			}
			setError(
				`That student ID doesn't match this account. ${plural(result.attemptsLeft, "attempt")} left.`,
			);
			inputRef.current?.focus();
			inputRef.current?.select();
		},
		onError: (e) => {
			setError(e.message);
			inputRef.current?.focus();
		},
	});

	const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const studentId = inputRef.current?.value.trim() ?? "";
		if (!studentId) {
			setError("Enter your student ID.");
			inputRef.current?.focus();
			return;
		}
		setError(null);
		confirmIdentity.mutate({ electionId, studentId });
	};

	const busy = confirmIdentity.isPending || confirmed;

	return (
		<Page
			width="narrow"
			title="Only you can fill out your ballot"
			description={`Voting as ${voterName}`}
		>
			<p>
				Nobody else may fill out this ballot for you. Not a friend, not a
				candidate, not a campaign volunteer. If someone asks for your phone so
				they can vote for you, say no.
			</p>

			{lockedUntil ? (
				<Alert ref={lockedRef} tabIndex={-1} role="alert" variant="destructive">
					<h2 className="flex items-center gap-2 text-lg font-semibold">
						<Lock className="size-5 shrink-0" aria-hidden="true" />
						Ballot locked for your security
					</h2>
					<p>
						There were too many incorrect student ID attempts on this account,
						so voting is paused until{" "}
						<strong className="tabular-nums">
							{formatTimeInAppTz(lockedUntil)}
						</strong>
						. This protects your vote if someone else has your phone.
					</p>
					<p>
						If someone was trying to vote as you, report it at <ComplaintLink />
					</p>
				</Alert>
			) : (
				<Card>
					<form onSubmit={handleSubmit} noValidate className="space-y-4">
						<div>
							<Label htmlFor="student-id">Student ID</Label>
							<p id="student-id-hint" className="text-muted-foreground">
								The number on your student card
							</p>
							<Input
								ref={inputRef}
								id="student-id"
								name="studentId"
								type="text"
								inputMode="numeric"
								autoComplete="off"
								autoCapitalize="none"
								autoCorrect="off"
								spellCheck={false}
								maxLength={64}
								aria-invalid={error ? true : undefined}
								aria-describedby={
									error ? "student-id-hint student-id-error" : "student-id-hint"
								}
								className="mt-2 max-w-xs text-lg tabular-nums"
							/>
							<p
								id="student-id-error"
								aria-live="polite"
								className="mt-1 font-medium text-destructive empty:hidden"
							>
								{error}
							</p>
						</div>
						<Button
							type="submit"
							size="lg"
							className="w-full"
							disabled={secondsLeft > 0 || busy}
						>
							{busy ? "Opening your ballot…" : "Open my ballot"}
							{secondsLeft > 0 && (
								<span className="tabular-nums" aria-hidden="true">
									({secondsLeft})
								</span>
							)}
						</Button>
						{secondsLeft > 0 && (
							<p className="text-muted-foreground">
								Take a moment to read the notice above.
							</p>
						)}
					</form>
				</Card>
			)}

			<p>
				Not {voterName}?{" "}
				<Button
					variant="link"
					size="inline"
					onClick={() => signOut({ callbackUrl: "/" })}
				>
					Sign out
				</Button>
			</p>
			<p>
				Saw a candidate or volunteer break the campaign rules? Send an elections
				complaint at <ComplaintLink />
			</p>
		</Page>
	);
}
