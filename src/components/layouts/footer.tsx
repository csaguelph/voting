import { GitCommit } from "lucide-react";
import Link from "next/link";

import { Frame } from "@/components/layouts/frame";

export function Footer() {
	const gitCommit = process.env.NEXT_PUBLIC_GIT_COMMIT_SHA;

	return (
		<footer className="mt-auto border-t bg-card print:hidden">
			<Frame className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-sm text-muted-foreground">
				<p>© {new Date().getFullYear()} Central Student Association</p>
				<ul className="flex flex-wrap items-center gap-x-6">
					<li>
						<Link
							href="/about"
							className="flex min-h-11 items-center underline-offset-4 hover:underline"
						>
							How it works
						</Link>
					</li>
					<li>
						<a
							href="https://github.com/csaguelph/voting"
							target="_blank"
							rel="noopener noreferrer"
							className="flex min-h-11 items-center underline-offset-4 hover:underline"
						>
							GitHub
						</a>
					</li>
					{gitCommit && (
						<li>
							<a
								href={`https://github.com/csaguelph/voting/commit/${gitCommit}`}
								target="_blank"
								rel="noopener noreferrer"
								className="flex min-h-11 items-center gap-1 font-mono underline-offset-4 hover:underline"
							>
								<GitCommit className="size-4" aria-hidden="true" />
								<span className="sr-only">Version </span>
								{gitCommit.slice(0, 7)}
							</a>
						</li>
					)}
				</ul>
			</Frame>
		</footer>
	);
}
