/** Lets keyboard users jump past the navigation, to the shell's <main> */
export function SkipLink() {
	return (
		<a
			href="#main"
			className="sr-only rounded-md bg-primary font-semibold text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-3"
		>
			Skip to main content
		</a>
	);
}
