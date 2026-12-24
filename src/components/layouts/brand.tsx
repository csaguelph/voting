import Link from "next/link";

import { IconAsterisk } from "@/components/icon-asterisk";

export function Brand({ href }: { href: string }) {
	return (
		<Link
			href={href}
			className="flex min-h-11 items-center gap-2 font-semibold whitespace-nowrap"
		>
			<IconAsterisk />
			CSA Voting
		</Link>
	);
}
