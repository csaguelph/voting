import type { MerkleProofData } from "./merkle";

const textEncoder = new TextEncoder();

function hexToBytes(hex: string): Uint8Array | null {
	if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
		return null;
	}
	const bytes = new Uint8Array(hex.length / 2);
	for (let i = 0; i < bytes.length; i++) {
		bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	}
	return bytes;
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
	const len = Math.min(a.length, b.length);
	for (let i = 0; i < len; i++) {
		const diff = (a[i] ?? 0) - (b[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return a.length - b.length;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
	const combined = new Uint8Array(a.length + b.length);
	combined.set(a, 0);
	combined.set(b, a.length);
	return combined;
}

async function sha256(data: BufferSource): Promise<Uint8Array> {
	const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
	return new Uint8Array(digest);
}

/**
 * Whether Web Crypto SHA-256 is available in the current runtime.
 * Browsers only expose `crypto.subtle` in secure contexts (HTTPS or localhost).
 */
export function isWebCryptoAvailable(): boolean {
	return typeof globalThis.crypto?.subtle?.digest === "function";
}

/**
 * Verify a Merkle inclusion proof using the Web Crypto API (SHA-256).
 *
 * Matches `verifyMerkleProof` (merkletreejs with `sortPairs: true`) without
 * pulling Node crypto or merkletreejs into browser bundles.
 */
export async function verifyMerkleProofAsync(
	proof: MerkleProofData,
): Promise<boolean> {
	try {
		if (typeof proof.leaf !== "string" || !Array.isArray(proof.proof)) {
			return false;
		}

		const root = hexToBytes(proof.root);
		if (!root) {
			return false;
		}

		let hash = await sha256(textEncoder.encode(proof.leaf));

		for (const siblingHex of proof.proof) {
			if (typeof siblingHex !== "string") {
				return false;
			}
			const sibling = hexToBytes(siblingHex);
			if (!sibling) {
				return false;
			}
			const pair =
				compareBytes(hash, sibling) < 0
					? concatBytes(hash, sibling)
					: concatBytes(sibling, hash);
			hash = await sha256(pair);
		}

		return compareBytes(hash, root) === 0;
	} catch {
		return false;
	}
}
