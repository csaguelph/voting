/** A count with thousands separators, e.g. "30,200" */
export const formatCount = (value: number) => value.toLocaleString("en-CA");

/** A count with its noun, e.g. "1 voter" or "30,200 voters" */
export const plural = (count: number, noun: string) =>
	`${formatCount(count)} ${noun}${count === 1 ? "" : "s"}`;

/** A percentage to one decimal place, e.g. "13.3%" */
export const formatPercent = (value: number) => `${value.toFixed(1)}%`;

/** `part` as a percentage of `whole`, or 0 when there is nothing to divide by */
export const percentOf = (part: number, whole: number) =>
	whole > 0 ? (part / whole) * 100 : 0;
