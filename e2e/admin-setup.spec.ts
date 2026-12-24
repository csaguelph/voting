import { writeFile } from "node:fs/promises";
import { db, uniqueId } from "./support/db";
import {
	candidate,
	confirmStudentId,
	expect,
	question,
	reviewBallot,
	signIn,
	submitBallot,
	test,
} from "./support/test";

/** A date as YYYY-MM-DD in the app's time zone, for date inputs */
function torontoDate(offsetDays: number) {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "America/Toronto",
	}).format(new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000));
}

test("an admin sets up an election that students can vote in", async ({
	page,
	browser,
	signInAs,
}, testInfo) => {
	const name = `E2E Setup ${uniqueId()}`;
	await signInAs("ADMIN");

	// Create an election that is open from midnight today until tomorrow
	await page.goto("/admin");
	await page.getByRole("button", { name: "Create election" }).click();
	const createDialog = page.getByRole("dialog", {
		name: "Create new election",
	});
	await createDialog.getByLabel("Election name").fill(name);
	await createDialog.getByLabel("Description").fill("Set up by an E2E test");
	await createDialog.getByLabel("Start date").fill(torontoDate(0));
	await createDialog.getByLabel("Start time").fill("00:00");
	await createDialog.getByLabel("End date").fill(torontoDate(1));
	await createDialog.getByLabel("End time").fill("23:59");
	await createDialog.getByRole("button", { name: "Create election" }).click();
	await expect(createDialog).toBeHidden();

	const election = await db.election.findFirstOrThrow({ where: { name } });
	await page.getByRole("link", { name: `Manage ${name}` }).click();
	await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
	await expect(page.getByText("Set up by an E2E test")).toBeVisible();
	await expect(page.getByText("Voting open", { exact: true })).toBeVisible();

	// Ballots and candidates
	await page.getByRole("link", { name: "Set up ballots" }).click();
	await expect(
		page.getByRole("heading", { name: "Ballots", level: 1 }),
	).toBeVisible();

	await page.getByRole("button", { name: "Create ballot" }).click();
	const ballotDialog = page.getByRole("dialog", { name: "Create new ballot" });
	await ballotDialog.getByLabel("Title").fill("President");
	await ballotDialog.getByRole("button", { name: "Create ballot" }).click();
	await expect(ballotDialog).toBeHidden();

	// A statement over the limit gets a warning, but still saves
	const longStatement = Array.from({ length: 260 }, () => "word").join(" ");
	for (const [name, statement, count] of [
		["Alice", longStatement, "260 words, 10 over the 250 limit"],
		["Bob", "Vote for me", "3 words of 250"],
	] as const) {
		await page
			.getByRole("button", { name: "Add candidate to President" })
			.click();
		const candidateDialog = page.getByRole("dialog");
		await candidateDialog.getByLabel("Candidate name").fill(name);
		await candidateDialog.getByLabel("Candidate statement").fill(statement);
		await expect(candidateDialog.getByText(count)).toBeVisible();
		await candidateDialog
			.getByRole("button", { name: "Add candidate" })
			.click();
		await expect(candidateDialog).toBeHidden();
		await expect(
			page.getByRole("button", { name: `Edit ${name}` }),
		).toBeVisible();
	}

	await page.getByRole("button", { name: "Create ballot" }).click();
	await ballotDialog
		.getByRole("combobox", { name: "Ballot type" })
		.selectOption({ label: "Referendum (yes/no question)" });
	await ballotDialog.getByLabel("Title").fill("Transit fee");
	await ballotDialog
		.getByLabel("Question")
		.fill("Do you support the transit fee?");
	await ballotDialog.getByRole("button", { name: "Create ballot" }).click();
	await expect(ballotDialog).toBeHidden();
	await expect(
		page.getByRole("heading", { name: "Transit fee" }),
	).toBeVisible();

	// Reorder them
	await page.getByRole("button", { name: "Move Transit fee up" }).click();
	await page.getByRole("button", { name: "Save order" }).click();
	await expect
		.poll(() =>
			db.ballot.findMany({
				where: { electionId: election.id },
				orderBy: { order: "asc" },
				select: { title: true },
			}),
		)
		.toEqual([{ title: "Transit fee" }, { title: "President" }]);

	// Import the voters list
	const studentEmail = `voter-${uniqueId()}@uoguelph.ca`;
	const csv = testInfo.outputPath("voters.csv");
	await writeFile(
		csv,
		[
			"studentId,firstName,lastName,email,college",
			`1234567,Vera,Voter,${studentEmail},COE`,
			`7654321,Otto,Other,other-${uniqueId()}@uoguelph.ca,CBS`,
		].join("\n"),
	);
	await page.goto(`/admin/${election.id}/voters`);
	await page.locator('input[type="file"]').setInputFiles(csv);
	await page.getByRole("button", { name: "Import 2 voters" }).click();
	await expect(page.getByText("Imported 2 of 2 voters.")).toBeVisible();
	await expect(page.getByRole("row", { name: /Vera Voter/ })).toBeVisible();
	await expect
		.poll(() => db.eligibleVoter.count({ where: { electionId: election.id } }))
		.toBe(2);

	// The student on the list can now vote
	const studentContext = await browser.newContext();
	const studentPage = await studentContext.newPage();
	try {
		await signIn(studentContext, "STUDENT", studentEmail);
		await studentPage.goto(`/vote/${election.id}`);
		// The student ID from the imported list opens the ballot
		await confirmStudentId(studentPage, "1234567");
		await candidate(studentPage, "Bob").click();
		await question(studentPage, "Transit fee")
			.getByRole("button", { name: /^No/ })
			.click();
		await reviewBallot(studentPage);
		await submitBallot(studentPage);
	} finally {
		await studentContext.close();
	}

	// The admin sees the turnout
	await page.goto(`/admin/${election.id}`);
	await expect(page.getByText("1 of 2 students")).toBeVisible();
	await expect(page.getByRole("row", { name: /President/ })).toContainText(
		"Reached",
	);
});
