import Link from "next/link";

import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { auth } from "@/server/auth";
import { HydrateClient } from "@/trpc/server";

export default async function Home() {
	const session = await auth();

	return (
		<HydrateClient>
			<PublicLayout>
				<div className="flex flex-col items-center justify-center gap-12 py-8">
					<div className="flex flex-col items-center gap-4 text-center">
						<h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl md:text-6xl">
							Central Student Association
						</h1>
						<h2 className="text-2xl font-semibold text-slate-700 sm:text-3xl">
							Voting Platform
						</h2>
						<p className="max-w-2xl text-lg text-slate-600">
							Transparent, verifiable, and secure elections for students
						</p>
					</div>

					<Card className="w-full max-w-md">
						<CardHeader>
							<CardTitle>{session ? "Welcome Back" : "Get Started"}</CardTitle>
							<CardDescription>
								{session
									? `Signed in as ${session.user?.name ?? session.user?.email}`
									: "Sign in with your Microsoft 365 account to participate in elections"}
							</CardDescription>
						</CardHeader>
						<CardContent className="flex flex-col gap-4">
							{session ? (
								<>
									<Button asChild className="w-full">
										<Link href="/dashboard">View My Elections</Link>
									</Button>
									<Button asChild variant="outline" className="w-full">
										<Link href="/api/auth/signout">Sign Out</Link>
									</Button>
								</>
							) : (
								<Button asChild className="w-full">
									<Link href="/api/auth/signin">
										Sign In with Microsoft 365
									</Link>
								</Button>
							)}
						</CardContent>
					</Card>

					<div className="grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-3">
						<Card>
							<CardHeader>
								<CardTitle className="flex items-center gap-2">
									<span className="text-2xl">🔒</span>
									Secure
								</CardTitle>
							</CardHeader>
							<CardContent>
								<p className="text-sm text-slate-600">
									Vote anonymization ensures your choices remain private while
									maintaining election integrity
								</p>
							</CardContent>
						</Card>

						<Card>
							<CardHeader>
								<CardTitle className="flex items-center gap-2">
									<span className="text-2xl">✓</span>
									Verifiable
								</CardTitle>
							</CardHeader>
							<CardContent>
								<p className="text-sm text-slate-600">
									Cryptographic proofs allow independent verification of
									election results
								</p>
							</CardContent>
						</Card>

						<Card>
							<CardHeader>
								<CardTitle className="flex items-center gap-2">
									<span className="text-2xl">👁️</span>
									Transparent
								</CardTitle>
							</CardHeader>
							<CardContent>
								<p className="text-sm text-slate-600">
									Public audit logs and election data ensure complete
									transparency
								</p>
							</CardContent>
						</Card>
					</div>
				</div>
			</PublicLayout>
		</HydrateClient>
	);
}
