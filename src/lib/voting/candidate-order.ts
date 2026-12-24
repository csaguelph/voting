/** 32-bit FNV-1a hash */
function hash(text: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	}
	return h >>> 0;
}

/** A repeatable random number generator (mulberry32) */
function seededRandom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Shuffle candidates so that no one is always listed first, but always the
 * same way for the same seed. Seeding with the voter and ballot keeps each
 * voter's order fixed, so they don't lose their place on returning.
 */
export function shuffleForVoter<T>(items: readonly T[], seed: string): T[] {
	const random = seededRandom(hash(seed));
	return items
		.map((item) => ({ item, key: random() }))
		.sort((a, b) => a.key - b.key)
		.map(({ item }) => item);
}
