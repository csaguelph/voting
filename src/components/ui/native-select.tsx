import type * as React from "react";

import { fieldClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** The browser's own menu, which opens the system picker on phones */
function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
	return (
		<select
			data-slot="native-select"
			className={cn(fieldClass, className)}
			{...props}
		/>
	);
}

export { NativeSelect };
