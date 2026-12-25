import type { Session } from "next-auth";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.hoisted(() => vi.fn<() => Promise<Session | null>>());

vi.mock("@/server/auth", () => ({
	auth: mockAuth,
}));

vi.mock("@/server/db", () => ({
	db: {},
}));

const {
	adminProcedure,
	createCallerFactory,
	createTRPCContext,
	createTRPCRouter,
	croProcedure,
	protectedProcedure,
	publicProcedure,
} = await import("./trpc");

const makeSession = (role: "STUDENT" | "ADMIN" | "CRO"): Session => ({
	user: {
		id: `user-${role.toLowerCase()}`,
		email: `${role.toLowerCase()}@uoguelph.ca`,
		name: `Test ${role}`,
		role,
	},
	expires: "2026-12-31T00:00:00.000Z",
});

const testRouter = createTRPCRouter({
	publicNoAuth: publicProcedure.query(() => "ok"),
	publicOptionalAuth: publicProcedure.query(async ({ ctx }) => {
		const session = await ctx.getSession();
		return session?.user.role ?? "ANONYMOUS";
	}),
	protected: protectedProcedure.query(({ ctx }) => ctx.session.user.role),
	admin: adminProcedure.query(({ ctx }) => ctx.session.user.role),
	cro: croProcedure.query(({ ctx }) => ctx.session.user.role),
});

const createTestCaller = createCallerFactory(testRouter);

beforeEach(() => {
	mockAuth.mockReset();
});

describe("createTRPCContext lazy session resolution", () => {
	it("does not call auth() when creating context or running a public procedure", async () => {
		const ctx = createTRPCContext({ headers: new Headers() });
		expect(mockAuth).not.toHaveBeenCalled();

		const caller = createTestCaller(ctx);
		await expect(caller.publicNoAuth()).resolves.toBe("ok");
		expect(mockAuth).not.toHaveBeenCalled();
	});

	it("caches the auth() lookup across repeated and concurrent getSession() calls", async () => {
		const studentSession = makeSession("STUDENT");
		mockAuth.mockResolvedValueOnce(studentSession);

		const ctx = createTRPCContext({ headers: new Headers() });
		const [first, second] = await Promise.all([
			ctx.getSession(),
			ctx.getSession(),
		]);
		const third = await ctx.getSession();

		expect(first).toBe(studentSession);
		expect(second).toBe(studentSession);
		expect(third).toBe(studentSession);
		expect(mockAuth).toHaveBeenCalledTimes(1);
	});

	it("uses a pre-resolved session (including null) without calling auth()", async () => {
		const studentSession = makeSession("STUDENT");
		const signedInCaller = createTestCaller(
			createTRPCContext({ headers: new Headers(), session: studentSession }),
		);
		const anonymousCaller = createTestCaller(
			createTRPCContext({ headers: new Headers(), session: null }),
		);

		await expect(signedInCaller.publicOptionalAuth()).resolves.toBe("STUDENT");
		await expect(anonymousCaller.publicOptionalAuth()).resolves.toBe(
			"ANONYMOUS",
		);
		expect(mockAuth).not.toHaveBeenCalled();
	});

	it("resolves session lazily for protected, admin, and cro procedures", async () => {
		mockAuth.mockResolvedValueOnce(makeSession("STUDENT"));
		const studentCaller = createTestCaller(
			createTRPCContext({ headers: new Headers() }),
		);
		await expect(studentCaller.protected()).resolves.toBe("STUDENT");
		await expect(studentCaller.admin()).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		await expect(studentCaller.cro()).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		// Reuses the single cached session across all calls on the same context
		expect(mockAuth).toHaveBeenCalledTimes(1);

		mockAuth.mockResolvedValueOnce(makeSession("ADMIN"));
		const adminCaller = createTestCaller(
			createTRPCContext({ headers: new Headers() }),
		);
		await expect(adminCaller.admin()).resolves.toBe("ADMIN");
		await expect(adminCaller.cro()).rejects.toMatchObject({
			code: "FORBIDDEN",
		});
		expect(mockAuth).toHaveBeenCalledTimes(2);

		mockAuth.mockResolvedValueOnce(makeSession("CRO"));
		const croCaller = createTestCaller(
			createTRPCContext({ headers: new Headers() }),
		);
		await expect(croCaller.admin()).resolves.toBe("CRO");
		await expect(croCaller.cro()).resolves.toBe("CRO");
		expect(mockAuth).toHaveBeenCalledTimes(3);

		mockAuth.mockResolvedValueOnce(null);
		const anonCaller = createTestCaller(
			createTRPCContext({ headers: new Headers() }),
		);
		await expect(anonCaller.protected()).rejects.toMatchObject({
			code: "UNAUTHORIZED",
		});
		await expect(anonCaller.admin()).rejects.toMatchObject({
			code: "UNAUTHORIZED",
		});
		await expect(anonCaller.cro()).rejects.toMatchObject({
			code: "UNAUTHORIZED",
		});
		expect(mockAuth).toHaveBeenCalledTimes(4);
	});
});
