import { describe, expect, it } from "vitest";
import { shuffleForVoter } from "./candidate-order";

const candidates = ["Alice", "Bob", "Carol", "Dan"];

describe("shuffleForVoter", () => {
	it("gives the same voter the same order every time", () => {
		expect(shuffleForVoter(candidates, "voter-1:president")).toEqual(
			shuffleForVoter(candidates, "voter-1:president"),
		);
	});

	it("gives every candidate each position about equally often", () => {
		const voters = 8000;
		const counts = new Map<string, number>();
		for (let voter = 0; voter < voters; voter++) {
			shuffleForVoter(candidates, `voter-${voter}:president`).forEach(
				(name, position) => {
					const key = `${name}@${position}`;
					counts.set(key, (counts.get(key) ?? 0) + 1);
				},
			);
		}
		// 16 candidate and position pairs, each expected a quarter of the time
		expect(counts.size).toBe(16);
		for (const count of counts.values()) {
			expect(count / voters).toBeGreaterThan(0.22);
			expect(count / voters).toBeLessThan(0.28);
		}
	});
});
