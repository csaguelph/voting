import { z } from "zod";

/** What the receipt page shows, kept in the browser tab after voting */
const receiptSchema = z.object({
	votedAt: z.iso.datetime(),
	votes: z.array(
		z.object({
			ballotId: z.string(),
			title: z.string(),
			voteHash: z.string(),
		}),
	),
	/** The voter reported this ballot to the CRO as they submitted it */
	reported: z.boolean(),
});

export type Receipt = z.infer<typeof receiptSchema>;

export const receiptKey = (electionId: string) => `receipt-${electionId}`;

export function parseReceipt(saved: string): Receipt | null {
	try {
		return receiptSchema.safeParse(JSON.parse(saved)).data ?? null;
	} catch {
		return null;
	}
}
