import { describe, expect, it } from "vitest";
import { countWords, PREVIEW_LENGTH, previewStatement } from "./statement";

describe("countWords", () => {
	it("ignores extra spaces and line breaks", () => {
		expect(countWords("  Vote for\n\nme,   please. ")).toBe(4);
		expect(countWords("   ")).toBe(0);
	});
});

describe("previewStatement", () => {
	it("shows a short statement whole, on one line", () => {
		expect(previewStatement("Vote\nfor me.")).toEqual({
			text: "Vote for me.",
			isWhole: true,
		});
	});

	it("cuts a long statement at a word, without trailing punctuation", () => {
		const { text, isWhole } = previewStatement(
			"I have lived in residence, worked in the library, and sat on Senate, and I want to do more.",
		);
		expect(isWhole).toBe(false);
		expect(text).toBe(
			"I have lived in residence, worked in the library, and sat on Senate…",
		);
	});

	it("never exceeds the length every candidate gets", () => {
		const { text } = previewStatement("a".repeat(500));
		expect([...text]).toHaveLength(PREVIEW_LENGTH + 1);
	});
});
