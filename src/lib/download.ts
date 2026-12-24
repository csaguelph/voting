/** Save text to the user's device as a file */
export function downloadText(
	content: string,
	filename: string,
	type = "text/plain",
) {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
}
