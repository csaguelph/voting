import type { Session } from "next-auth";
import { describe, expect, it } from "vitest";
import { toClientSession } from "./client-session";

describe("toClientSession", () => {
	it("returns null when unauthenticated", () => {
		expect(toClientSession(null)).toBeNull();
	});

	it("keeps client-safe fields and strips adapter internals like sessionToken", () => {
		const rawSession = {
			sessionToken: "secret-db-token",
			userId: "user-1",
			expires: "2026-12-31T00:00:00.000Z",
			user: {
				id: "user-1",
				name: "Ada Lovelace",
				email: "ada@uoguelph.ca",
				image: null,
				role: "STUDENT" as const,
				emailVerified: null,
			},
		} as unknown as Session;

		expect(toClientSession(rawSession)).toEqual({
			expires: "2026-12-31T00:00:00.000Z",
			user: {
				id: "user-1",
				name: "Ada Lovelace",
				email: "ada@uoguelph.ca",
				image: null,
				role: "STUDENT",
			},
		});
	});
});
