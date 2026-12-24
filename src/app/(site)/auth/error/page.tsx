import Link from "next/link";

import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const MESSAGES: Record<string, string> = {
	Configuration: "There is a problem with the server configuration.",
	AccessDenied: "You do not have permission to sign in.",
	Verification: "The verification token has expired or has already been used.",
};

export default async function AuthErrorPage({
	searchParams,
}: {
	searchParams: Promise<{ error?: string }>;
}) {
	const { error } = await searchParams;

	return (
		<Page width="narrow" title="We couldn't sign you in">
			<Card>
				<p>
					{(error && MESSAGES[error]) ??
						"Something went wrong while signing in."}
				</p>
				{error && <p className="text-muted-foreground">Error code: {error}</p>}
				<div className="flex flex-wrap gap-3">
					<Button asChild>
						<Link href="/auth/signin">Try again</Link>
					</Button>
					<Button asChild variant="outline">
						<Link href="/">Go to the home page</Link>
					</Button>
				</div>
			</Card>
		</Page>
	);
}
