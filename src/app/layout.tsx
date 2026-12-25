import "@/styles/globals.css";

import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { SessionProvider } from "next-auth/react";

import { Toaster } from "@/components/ui/sonner";
import { toClientSession } from "@/lib/auth/client-session";
import { auth } from "@/server/auth";
import { TRPCReactProvider } from "@/trpc/react";

export const metadata: Metadata = {
	title: "CSA Voting Platform",
	description:
		"Transparent and verifiable voting platform for the Central Student Association",
	icons: [{ rel: "icon", url: "/favicon.ico" }],
	robots: {
		index: false,
		follow: false,
	},
};

const geist = Geist({
	subsets: ["latin"],
	variable: "--font-geist-sans",
});

export default async function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	// auth() is wrapped in React.cache(), so server pages/layouts reuse this lookup.
	// Passing the resolved session (including null) skips the initial client
	// GET /api/auth/session fetch on page load.
	const session = toClientSession(await auth());

	return (
		<html lang="en" className={geist.variable}>
			<body>
				<SessionProvider
					session={session}
					refetchOnWindowFocus={false}
					refetchWhenOffline={false}
				>
					<TRPCReactProvider>{children}</TRPCReactProvider>
					<Toaster />
				</SessionProvider>
			</body>
		</html>
	);
}
