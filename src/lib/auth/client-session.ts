import type { Session } from "next-auth";

/**
 * Pick only the public session fields before passing a server-resolved session
 * into `<SessionProvider>` so adapter-specific fields (such as `sessionToken`)
 * are never serialized into the client payload.
 */
export function toClientSession(session: Session | null): Session | null {
	if (!session) return null;
	return {
		expires: session.expires,
		user: {
			id: session.user.id,
			name: session.user.name,
			email: session.user.email,
			image: session.user.image,
			role: session.user.role,
		},
	};
}
