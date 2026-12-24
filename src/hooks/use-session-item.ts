"use client";

import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/**
 * Read a value kept in this tab's session storage, updating when it changes.
 * `undefined` until the page has loaded in the browser, `null` if not set.
 */
export function useSessionItem(key: string): string | null | undefined {
	return useSyncExternalStore(
		subscribe,
		() => sessionStorage.getItem(key),
		() => undefined,
	);
}

/** Save a value in this tab's session storage, or remove it with `null` */
export function setSessionItem(key: string, value: string | null) {
	if (value === null) sessionStorage.removeItem(key);
	else sessionStorage.setItem(key, value);
	for (const listener of listeners) listener();
}
