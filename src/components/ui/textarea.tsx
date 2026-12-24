import type * as React from "react";

import { fieldClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(fieldClass, "field-sizing-content min-h-24", className)}
			{...props}
		/>
	);
}

export { Textarea };
