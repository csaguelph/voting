import { describe, expect, it } from "vitest";
import { hashStudentId } from "@/lib/voting/hash";
import { db } from "@/server/db";
import { signedInAs } from "@/test/integration/caller";
import { createElection } from "@/test/integration/fixtures";

const voters = [
	{
		studentId: "1234567",
		firstName: "Ada",
		lastName: "Lovelace",
		email: "ada@uoguelph.ca",
		college: "coe",
	},
	{
		studentId: "2345678",
		firstName: "Alan",
		lastName: "Turing",
		email: "alan@uoguelph.ca",
		college: "CCMPS",
	},
];

describe("admin.importVoters", () => {
	it("stores student IDs encrypted, with an HMAC lookup hash", async () => {
		const election = await createElection();
		const { caller } = await signedInAs("ADMIN");

		const result = await caller.admin.importVoters({
			electionId: election.id,
			voters,
		});
		expect(result.imported).toBe(2);

		const raw = await db.$queryRaw<
			{
				email: string;
				studentId: string;
				studentIdHash: string;
				college: string;
			}[]
		>`SELECT email, "studentId", "studentIdHash", college FROM eligible_voters ORDER BY email`;
		expect(raw.map((r) => r.email)).toEqual([
			"ada@uoguelph.ca",
			"alan@uoguelph.ca",
		]);
		for (const row of raw) {
			expect(row.studentId).toMatch(/^v1\.aesgcm256\./);
			expect(row.studentId).not.toContain("1234567");
		}
		expect(raw[0]?.studentIdHash).toBe(hashStudentId("1234567"));
		// College codes are canonicalised on import
		expect(raw[0]?.college).toBe("COE");

		// Reading through the encrypted client decrypts transparently
		const ada = await db.eligibleVoter.findFirst({
			where: { email: "ada@uoguelph.ca" },
		});
		expect(ada?.studentId).toBe("1234567");
	});

	it("skips voters already on the roll unless replacing", async () => {
		const election = await createElection();
		const { caller } = await signedInAs("ADMIN");
		await caller.admin.importVoters({ electionId: election.id, voters });

		const again = await caller.admin.importVoters({
			electionId: election.id,
			voters,
		});
		expect(again.imported).toBe(0);
		expect(await db.eligibleVoter.count()).toBe(2);

		const replaced = await caller.admin.importVoters({
			electionId: election.id,
			voters: voters.slice(0, 1),
			replaceExisting: true,
		});
		expect(replaced.imported).toBe(1);
		expect(await db.eligibleVoter.count()).toBe(1);
	});

	it("records the import in the audit log", async () => {
		const election = await createElection();
		const { caller, user } = await signedInAs("CRO");
		await caller.admin.importVoters({ electionId: election.id, voters });

		const logs = await db.auditLog.findMany({
			where: { electionId: election.id },
		});
		expect(logs).toHaveLength(1);
		expect(logs[0]?.action).toBe("VOTER_IMPORT");
		expect(logs[0]?.details).toMatchObject({
			performedBy: user.id,
			performedByEmail: user.email,
			voterCount: 2,
		});
	});
});

describe("admin.getVoters", () => {
	it("omits studentId and studentIdHash from returned rows", async () => {
		const election = await createElection();
		const { caller } = await signedInAs("ADMIN");
		await caller.admin.importVoters({ electionId: election.id, voters });

		const result = await caller.admin.getVoters({ electionId: election.id });
		expect(result.voters).toHaveLength(2);
		for (const voter of result.voters) {
			expect("studentId" in voter).toBe(false);
			expect("studentIdHash" in voter).toBe(false);
		}
	});

	it("finds voters by exact student ID via studentIdHash, as well as name or email", async () => {
		const election = await createElection();
		const { caller } = await signedInAs("ADMIN");
		await caller.admin.importVoters({ electionId: election.id, voters });

		const byStudentId = await caller.admin.getVoters({
			electionId: election.id,
			search: " 1234567 ",
		});
		expect(byStudentId.voters.map((v) => v.email)).toEqual(["ada@uoguelph.ca"]);

		const byName = await caller.admin.getVoters({
			electionId: election.id,
			search: "turing",
		});
		expect(byName.voters.map((v) => v.email)).toEqual(["alan@uoguelph.ca"]);
	});
});

describe("pausing voting (isActive)", () => {
	const window = () => ({
		startTime: new Date(Date.now() + 60_000),
		endTime: new Date(Date.now() + 120_000),
	});

	it("is off for new elections, so they open when their window does", async () => {
		const { caller } = await signedInAs("ADMIN");
		const election = await caller.admin.createElection({
			name: "Spring",
			...window(),
		});
		expect(election.isActive).toBe(true);

		// The database default matches, for elections created any other way
		const raw = await db.election.create({
			data: { name: "Raw", ...window() },
		});
		expect(raw.isActive).toBe(true);
	});

	it("is audit-logged when an admin pauses and resumes voting", async () => {
		const election = await createElection();
		const { caller, user } = await signedInAs("CRO");
		await caller.admin.updateElection({ id: election.id, isActive: false });
		await caller.admin.updateElection({ id: election.id, isActive: true });

		const logs = await db.auditLog.findMany({
			where: { electionId: election.id, action: "ELECTION_UPDATE" },
			orderBy: { timestamp: "asc" },
		});
		expect(logs.map((l) => l.details)).toMatchObject([
			{
				performedBy: user.id,
				changes: { isActive: { from: true, to: false } },
			},
			{
				performedBy: user.id,
				changes: { isActive: { from: false, to: true } },
			},
		]);
	});
});
