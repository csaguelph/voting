import { Eye, FileCheck, Lock } from "lucide-react";
import Link from "next/link";

import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { auth } from "@/server/auth";

const PRINCIPLES = [
	{
		icon: Lock,
		title: "Secure",
		text: "Vote anonymization ensures your choices remain private while maintaining election integrity",
	},
	{
		icon: FileCheck,
		title: "Verifiable",
		text: "Cryptographic proofs allow independent verification of election results",
	},
	{
		icon: Eye,
		title: "Transparent",
		text: "Public audit logs and election data ensure complete transparency",
	},
];

export default async function Home() {
	const session = await auth();

	return (
		<Page
			width="narrow"
			title="Central Student Association"
			description="Voting platform: transparent, verifiable, and secure elections for students"
		>
			<Card>
				<CardTitle>{session ? "Welcome back" : "Get started"}</CardTitle>
				<p>
					{session
						? `Signed in as ${session.user.name ?? session.user.email}`
						: "Sign in with your Microsoft 365 account to participate in elections"}
				</p>
				<Button asChild size="lg" className="w-full">
					<Link href={session ? "/dashboard" : "/auth/signin"}>
						{session ? "View my elections" : "Sign in with Microsoft 365"}
					</Link>
				</Button>
			</Card>
			<ul className="grid gap-4 sm:grid-cols-3">
				{PRINCIPLES.map(({ icon: Icon, title, text }) => (
					<li key={title} className="flex">
						<Card className="flex-1">
							<Icon className="size-6 text-primary" aria-hidden="true" />
							<CardTitle>{title}</CardTitle>
							<p className="text-muted-foreground">{text}</p>
						</Card>
					</li>
				))}
			</ul>
		</Page>
	);
}
