"use client";

import { useMemo } from "react";

import { setSessionItem, useSessionItem } from "@/hooks/use-session-item";
import { type Mark, parseMarks } from "@/lib/voting/marks";

const KEY = "voting-marks";

/**
 * The voter's answers so far. Kept in this browser tab only, so they survive
 * a reload or a trip to the review page, until the ballot is submitted.
 */
export function useMarks() {
	const saved = useSessionItem(KEY);
	const marks = useMemo(() => parseMarks(saved), [saved]);

	return {
		marks,
		/** False until the saved answers have been read */
		ready: saved !== undefined,
		/** Answer a ballot, or pass `undefined` to leave it blank */
		setMark: (ballotId: string, mark: Mark | undefined) => {
			const { [ballotId]: _previous, ...others } = marks;
			setSessionItem(
				KEY,
				JSON.stringify(mark ? { ...others, [ballotId]: mark } : others),
			);
		},
		clearMarks: () => setSessionItem(KEY, null),
	};
}
