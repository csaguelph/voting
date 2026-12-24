import { ExternalLink } from "lucide-react";

import { COMPLAINT_URL } from "@/lib/links";

/** Link to the CSA's campaign rules complaint form */
export function ComplaintLink() {
	return (
		<a
			href={COMPLAINT_URL}
			target="_blank"
			rel="noopener noreferrer"
			className="font-medium break-words text-primary underline underline-offset-4 hover:decoration-2"
		>
			csaonline.ca/elections-complaint
			<ExternalLink
				className="ml-1 inline size-4 align-[-0.15em]"
				aria-hidden="true"
			/>
			<span className="sr-only"> (opens in a new tab)</span>
		</a>
	);
}
