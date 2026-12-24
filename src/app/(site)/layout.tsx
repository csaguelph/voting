import { SiteShell } from "@/components/layouts/site-shell";

export default function SiteLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return <SiteShell>{children}</SiteShell>;
}
