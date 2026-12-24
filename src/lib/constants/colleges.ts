/**
 * College codes, as stored and as used in voter CSV files. Show people
 * `collegeName` instead.
 */
export const COLLEGES = [
	"COA",
	"CBS",
	"Lang",
	"CCMPS",
	"COE",
	"CSAHS",
	"OAC",
	"OVC",
] as const;

export type College = (typeof COLLEGES)[number];

const COLLEGE_NAMES: Record<College, string> = {
	COA: "College of Arts",
	CBS: "College of Biological Science",
	Lang: "Lang School of Business and Economics",
	CCMPS: "College of Computational, Mathematical and Physical Sciences",
	COE: "College of Engineering",
	CSAHS: "College of Social and Applied Human Sciences",
	OAC: "Ontario Agricultural College",
	OVC: "Ontario Veterinary College",
};

/**
 * Validate if a string is a valid college
 */
export function isValidCollege(college: string): college is College {
	return COLLEGES.includes(college as College);
}

/**
 * Return the canonical COLLEGES entry that matches college case-insensitively,
 * or null if none match. Use for normalizing before storage and lookups.
 */
export function getCanonicalCollege(college: string): College | null {
	const trimmed = college.trim();
	const found = COLLEGES.find((c) => c.toLowerCase() === trimmed.toLowerCase());
	return found ?? null;
}

/** The full name to show for a college code, or the code itself if unknown */
export function collegeName(code: string): string {
	const college = getCanonicalCollege(code);
	return college ? COLLEGE_NAMES[college] : code;
}
