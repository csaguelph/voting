import { describe, expect, it } from "vitest";
import { type Mark, ordinal, parseMarks, tapCandidate } from "./marks";

const ranked = (...rankings: string[]): Mark => ({ type: "RANKED", rankings });

describe("tapCandidate", () => {
	it("numbers candidates in the order they are tapped", () => {
		const first = tapCandidate(undefined, "a");
		expect(tapCandidate(first, "b")).toEqual(ranked("a", "b"));
	});

	it("takes a ranked candidate off and closes up the rest", () => {
		expect(tapCandidate(ranked("a", "b", "c"), "b")).toEqual(ranked("a", "c"));
	});

	it("leaves the ballot blank, not abstained, when the last one comes off", () => {
		expect(tapCandidate(ranked("a"), "a")).toBeUndefined();
	});

	it("replaces an abstention", () => {
		expect(tapCandidate({ type: "ABSTAIN" }, "a")).toEqual(ranked("a"));
	});
});

describe("parseMarks", () => {
	it("reads saved marks back", () => {
		const marks = { p: ranked("a"), r: { type: "YES" } as const };
		expect(parseMarks(JSON.stringify(marks))).toEqual(marks);
	});

	it.each([null, "", "not json", '[{"ballotId":"p"}]', '{"p":{"type":"?"}}'])(
		"treats %j as no marks",
		(saved) => {
			expect(parseMarks(saved)).toEqual({});
		},
	);
});

describe("ordinal", () => {
	it.each([
		[1, "1st"],
		[2, "2nd"],
		[3, "3rd"],
		[11, "11th"],
		[22, "22nd"],
	])("%i is %s", (n, expected) => {
		expect(ordinal(n)).toBe(expected);
	});
});
