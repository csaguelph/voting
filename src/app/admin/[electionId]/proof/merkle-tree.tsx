"use client";

import { Check, CircleAlert, Copy } from "lucide-react";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Empty, Loading } from "@/components/ui/message";
import { Stat, Stats } from "@/components/ui/stats";
import { formatSpokenInAppTz } from "@/lib/datetime";
import { formatCount } from "@/lib/format";
import { api } from "@/trpc/react";

/** Generate the election's Merkle tree, or show the one it has */
export function MerkleTree({ electionId }: { electionId: string }) {
	const utils = api.useUtils();
	const { data: tree, error } = api.proof.getMerkleTreeInfo.useQuery({
		electionId,
	});
	const { data: stats } = api.proof.getTreeStats.useQuery(
		{ electionId },
		{ enabled: tree?.hasMerkleTree ?? false },
	);
	const generate = api.proof.generateMerkleTree.useMutation({
		onSuccess: async () => {
			await utils.proof.getMerkleTreeInfo.invalidate({ electionId });
			toast.success("Merkle tree generated");
		},
	});

	if (error)
		return <Empty>Couldn't load the vote proof. {error.message}</Empty>;
	if (!tree) return <Loading>Loading the vote proof…</Loading>;

	const { merkleRoot } = tree;
	if (!tree.hasMerkleTree || !merkleRoot) {
		return (
			<Card>
				<CardHeader>
					<CardTitle>Merkle tree</CardTitle>
					<Badge>Not generated yet</Badge>
					<CardDescription>
						Generate the Merkle tree so voters can prove their votes were
						counted. This can only be done once.
					</CardDescription>
				</CardHeader>
				{generate.error && (
					<Alert variant="destructive" role="alert">
						<p>{generate.error.message}</p>
					</Alert>
				)}
				<Button
					className="self-start"
					disabled={generate.isPending}
					onClick={() => generate.mutate({ electionId })}
				>
					{generate.isPending ? "Generating…" : "Generate Merkle tree"}
				</Button>
			</Card>
		);
	}

	const copyRoot = async () => {
		try {
			await navigator.clipboard.writeText(merkleRoot);
			toast.success("Root hash copied");
		} catch {
			toast.error("Couldn't copy the root hash");
		}
	};

	return (
		<>
			<Card>
				<CardHeader>
					<CardTitle>Merkle root</CardTitle>
					{stats &&
						(stats.rootMatches ? (
							<Badge variant="success">
								<Check aria-hidden="true" />
								Matches the votes
							</Badge>
						) : (
							<Badge variant="destructive">
								<CircleAlert aria-hidden="true" />
								Does not match the votes
							</Badge>
						))}
					{tree.generatedAt && (
						<CardDescription>
							Generated {formatSpokenInAppTz(tree.generatedAt)}
						</CardDescription>
					)}
				</CardHeader>
				<p className="font-mono break-all">{merkleRoot}</p>
				<Button variant="outline" className="self-start" onClick={copyRoot}>
					<Copy aria-hidden="true" />
					Copy root hash
				</Button>
			</Card>
			<Stats>
				<Stat
					label="Votes included"
					value={
						tree.voteCount == null ? "Unknown" : formatCount(tree.voteCount)
					}
				/>
				{stats && (
					<>
						<Stat label="Tree depth" value={`${stats.depth} levels`} />
						<Stat label="Layers" value={stats.layers} />
					</>
				)}
			</Stats>
		</>
	);
}
