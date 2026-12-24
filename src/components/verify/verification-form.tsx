"use client";

import { CircleCheck, CircleX } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { LabelledField } from "@/components/ui/labelled-field";
import { Textarea } from "@/components/ui/textarea";
import { formatInAppTz } from "@/lib/datetime";
import { api } from "@/trpc/react";

interface VerificationResult {
	voteHash: string;
	exists: boolean;
	timestamp?: Date;
	election?: {
		id: string;
		name: string;
	};
	message: string;
	// Set by the integrity check: whether this is the signed-in voter's own,
	// unchanged vote
	integrity?: "VERIFIED" | "NOT_YOUR_VOTE" | "MISMATCH";
}

export function VerificationForm() {
	const [hashInput, setHashInput] = useState("");
	const [results, setResults] = useState<VerificationResult[] | null>(null);
	const [isVerifying, setIsVerifying] = useState(false);
	const [checkIntegrity, setCheckIntegrity] = useState(false);

	const utils = api.useUtils();
	const { status: sessionStatus } = useSession();
	const signedIn = sessionStatus === "authenticated";

	const handleVerify = async () => {
		if (!hashInput.trim()) return;

		// Parse input - could be single hash or multiple hashes (one per line)
		const hashes = hashInput
			.trim()
			.split("\n")
			.map((h) => h.trim())
			.filter((h) => h.length > 0);

		if (hashes.length === 0) return;

		setIsVerifying(true);

		try {
			if (hashes.length === 1) {
				// Single hash verification
				const firstHash = hashes[0];
				if (!firstHash) {
					throw new Error("No hash provided");
				}

				// The integrity check uses the signed-in voter's own record
				if (checkIntegrity && signedIn) {
					const integrityResult = await utils.verify.verifyVoteIntegrity.fetch({
						voteHash: firstHash,
					});
					setResults([
						integrityResult.exists
							? {
									voteHash: firstHash,
									exists: true,
									message: integrityResult.message,
									integrity: integrityResult.status,
									timestamp: integrityResult.timestamp,
									election: { id: "", name: integrityResult.election },
								}
							: {
									voteHash: firstHash,
									exists: false,
									message: integrityResult.message,
								},
					]);
				} else {
					// Basic existence check
					const result = await utils.verify.verifyHash.fetch({
						voteHash: firstHash,
					});
					setResults([
						{
							voteHash: firstHash,
							...result,
						},
					]);
				}
			} else {
				// Batch verification (max 100)
				const batchHashes = hashes.slice(0, 100);
				const result = await utils.verify.verifyBatch.fetch({
					voteHashes: batchHashes,
				});
				setResults(result.results);
			}
		} catch (error) {
			console.error("Verification error:", error);
			const firstHash = hashes[0];
			setResults([
				{
					voteHash: firstHash ?? "unknown",
					exists: false,
					message: "An error occurred during verification",
				},
			]);
		} finally {
			setIsVerifying(false);
		}
	};

	const handleClear = () => {
		setHashInput("");
		setResults(null);
	};

	const found = results?.filter((r) => r.exists).length ?? 0;

	return (
		<>
			<Card>
				<CardHeader>
					<CardTitle>Enter vote hash</CardTitle>
					<CardDescription>
						Paste one or more vote hashes (one per line) to verify them
					</CardDescription>
				</CardHeader>
				<LabelledField label="Vote hash(es)">
					{(control) => (
						<Textarea
							{...control}
							value={hashInput}
							onChange={(e) => setHashInput(e.target.value)}
							className="font-mono text-sm break-all"
						/>
					)}
				</LabelledField>
				<div>
					<label
						htmlFor="check-integrity"
						className="flex min-h-11 cursor-pointer items-center gap-3"
					>
						<Checkbox
							id="check-integrity"
							checked={checkIntegrity}
							onCheckedChange={(checked) => setCheckIntegrity(checked === true)}
						/>
						Check that this is my vote and it hasn't been changed
					</label>
					{checkIntegrity &&
						(signedIn ? (
							<p className="text-muted-foreground">
								Works for one hash at a time, from your own receipt. We check it
								against your voter record; no one else can see the result.
							</p>
						) : (
							<p>
								<Link
									href="/auth/signin?callbackUrl=/verify"
									className="font-medium text-primary underline underline-offset-4"
								>
									Sign in
								</Link>{" "}
								with your university account to check your own vote.
							</p>
						))}
				</div>
				<div className="flex flex-wrap gap-3">
					<Button
						onClick={handleVerify}
						disabled={!hashInput.trim() || isVerifying}
					>
						{isVerifying ? "Verifying…" : "Verify"}
					</Button>
					{(hashInput || results) && (
						<Button
							onClick={handleClear}
							variant="outline"
							disabled={isVerifying}
						>
							Clear
						</Button>
					)}
				</div>
			</Card>

			{results && results.length > 0 && (
				<Card>
					<CardHeader role="status">
						<CardTitle>Verification results</CardTitle>
						<CardDescription>
							{found} of {results.length} hash(es) verified
						</CardDescription>
					</CardHeader>
					<ul className="divide-y">
						{results.map((result) => (
							<li key={result.voteHash} className="space-y-2 py-4">
								{result.exists ? (
									<Badge variant="success">
										<CircleCheck aria-hidden="true" />
										Vote verified
									</Badge>
								) : (
									<Badge variant="destructive">
										<CircleX aria-hidden="true" />
										Not found
									</Badge>
								)}
								<p className="font-mono text-sm break-all">{result.voteHash}</p>
								{result.integrity === "VERIFIED" ? (
									<p className="font-semibold text-success">
										Your vote, unchanged since you cast it
									</p>
								) : result.integrity === "MISMATCH" ? (
									<Alert variant="destructive">
										<p>{result.message}</p>
									</Alert>
								) : result.integrity === "NOT_YOUR_VOTE" ? (
									<p>{result.message}</p>
								) : (
									!result.exists && (
										<p>
											This hash was not found in our records. Please verify you
											copied it correctly.
										</p>
									)
								)}
								{result.exists && result.election && result.timestamp && (
									<p className="text-muted-foreground">
										Election: {result.election.name}
										<br />
										Recorded: {formatInAppTz(new Date(result.timestamp))}
									</p>
								)}
							</li>
						))}
					</ul>
					{found > 0 && (
						<p>
							Your vote(s) were successfully recorded and will be counted in the
							final tally. Thank you for participating in the election!
						</p>
					)}
				</Card>
			)}
		</>
	);
}
