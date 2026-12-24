import { type ReactNode, useId } from "react";

import { Label } from "@/components/ui/label";

type ControlProps = {
	id: string;
	"aria-describedby"?: string;
};

/**
 * A form control with its label above and a hint below, joined up for screen
 * readers. Spread the props it passes to `children` onto the control. For
 * validated react-hook-form fields, use <FormField> instead.
 */
export function LabelledField({
	label,
	hint,
	children,
}: {
	label: ReactNode;
	hint?: ReactNode;
	children: (control: ControlProps) => ReactNode;
}) {
	const id = useId();
	const hintId = hint ? `${id}-hint` : undefined;
	return (
		<div className="min-w-0 space-y-1.5">
			<Label htmlFor={id}>{label}</Label>
			{children({ id, "aria-describedby": hintId })}
			{hint && (
				<p id={hintId} className="text-sm text-muted-foreground">
					{hint}
				</p>
			)}
		</div>
	);
}
