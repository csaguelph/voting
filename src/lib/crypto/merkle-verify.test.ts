import { createHash } from "node:crypto";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
	buildMerkleTree,
	generateMerkleProof,
	getMerkleRoot,
	verifyMerkleProof,
} from "./merkle";
import { isWebCryptoAvailable, verifyMerkleProofAsync } from "./merkle-verify";

const voteHash = (i: number) =>
	createHash("sha256").update(`vote-${i}`).digest("hex");
const hashes = (n: number) => Array.from({ length: n }, (_, i) => voteHash(i));

describe("verifyMerkleProofAsync", () => {
	it("reports Web Crypto as available in Node test runtime", () => {
		expect(isWebCryptoAvailable()).toBe(true);
	});

	it("agrees with verifyMerkleProof for every leaf across random tree sizes", async () => {
		await fc.assert(
			fc.asyncProperty(fc.integer({ min: 1, max: 65 }), async (n) => {
				const votes = hashes(n);
				const tree = buildMerkleTree(votes);
				for (const hash of votes) {
					const proof = generateMerkleProof(tree, hash);
					expect(proof).not.toBeNull();
					if (!proof) continue;
					expect(await verifyMerkleProofAsync(proof)).toBe(
						verifyMerkleProof(proof),
					);
					expect(await verifyMerkleProofAsync(proof)).toBe(true);
				}
			}),
			{ numRuns: 20 },
		);
	});

	it("verifies a single-vote tree with an empty proof path", async () => {
		const tree = buildMerkleTree(hashes(1));
		const proof = generateMerkleProof(tree, voteHash(0));
		if (!proof) throw new Error("expected a proof");
		expect(proof.proof).toEqual([]);
		expect(await verifyMerkleProofAsync(proof)).toBe(true);
		expect(await verifyMerkleProofAsync({ ...proof, leaf: voteHash(1) })).toBe(
			false,
		);
	});

	it("accepts uppercase hex encodings", async () => {
		const votes = hashes(7);
		const tree = buildMerkleTree(votes);
		const proof = generateMerkleProof(tree, votes[3] ?? "");
		if (!proof) throw new Error("expected a proof");
		expect(
			await verifyMerkleProofAsync({
				...proof,
				root: proof.root.toUpperCase(),
				proof: proof.proof.map((h) => h.toUpperCase()),
			}),
		).toBe(true);
	});

	describe("rejects tampered or malformed proofs", () => {
		const votes = hashes(16);
		const tree = buildMerkleTree(votes);
		const valid = generateMerkleProof(tree, votes[5] ?? "");
		if (!valid) throw new Error("expected a proof");

		it("with a different leaf", async () => {
			expect(
				await verifyMerkleProofAsync({ ...valid, leaf: voteHash(999) }),
			).toBe(false);
		});

		it("with another vote from the same tree", async () => {
			expect(
				await verifyMerkleProofAsync({ ...valid, leaf: votes[6] ?? "" }),
			).toBe(false);
		});

		it("with a different root", async () => {
			const otherRoot = getMerkleRoot(buildMerkleTree(hashes(17)));
			expect(await verifyMerkleProofAsync({ ...valid, root: otherRoot })).toBe(
				false,
			);
		});

		it("with a modified sibling hash", async () => {
			const proof = [...valid.proof];
			proof[0] = voteHash(1000);
			expect(await verifyMerkleProofAsync({ ...valid, proof })).toBe(false);
		});

		it("with a missing step", async () => {
			expect(
				await verifyMerkleProofAsync({ ...valid, proof: valid.proof.slice(1) }),
			).toBe(false);
		});

		it("with an extra step", async () => {
			expect(
				await verifyMerkleProofAsync({
					...valid,
					proof: [...valid.proof, voteHash(1001)],
				}),
			).toBe(false);
		});

		it("with malformed or odd-length hex without throwing", async () => {
			expect(
				await verifyMerkleProofAsync({
					...valid,
					root: "zz",
					proof: ["not-hex"],
				}),
			).toBe(false);
			expect(
				await verifyMerkleProofAsync({
					...valid,
					root: valid.root.slice(0, -1),
				}),
			).toBe(false);
			expect(await verifyMerkleProofAsync({ ...valid, root: "" })).toBe(false);
		});
	});
});
