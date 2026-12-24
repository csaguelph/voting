import { redirect } from "next/navigation";

import { Page } from "@/components/layouts/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { auth, signIn } from "@/server/auth";

/** Allow only relative paths to avoid open redirects */
function safeCallbackUrl(value: string | null | undefined): string {
	if (
		typeof value !== "string" ||
		!value.startsWith("/") ||
		value.startsWith("//")
	) {
		return "/dashboard";
	}
	return value;
}

export default async function SignInPage({
	searchParams,
}: {
	searchParams: Promise<{ callbackUrl?: string }>;
}) {
	const session = await auth();
	const { callbackUrl: rawCallbackUrl } = await searchParams;
	const callbackUrl = safeCallbackUrl(rawCallbackUrl);

	// If already signed in, redirect to intended destination or dashboard
	if (session) {
		redirect(callbackUrl);
	}

	return (
		<Page
			width="narrow"
			title="Sign in"
			description="Use your university Microsoft 365 account."
		>
			<Card>
				<form
					action={async (formData: FormData) => {
						"use server";
						const url = formData.get("callbackUrl");
						const redirectTo = safeCallbackUrl(
							typeof url === "string" ? url : undefined,
						);
						await signIn("microsoft-entra-id", {
							redirectTo,
						});
					}}
				>
					<input type="hidden" name="callbackUrl" value={callbackUrl} />
					<Button type="submit" className="w-full" size="lg">
						<svg
							className="size-5"
							aria-hidden="true"
							viewBox="0 0 23 23"
							fill="none"
							xmlns="http://www.w3.org/2000/svg"
						>
							<path d="M0 0h11v11H0z" fill="#f25022" />
							<path d="M12 0h11v11H12z" fill="#7fba00" />
							<path d="M0 12h11v11H0z" fill="#00a4ef" />
							<path d="M12 12h11v11H12z" fill="#ffb900" />
						</svg>
						Sign in with Microsoft 365
					</Button>
				</form>
			</Card>
		</Page>
	);
}
