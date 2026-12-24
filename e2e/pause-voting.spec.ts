import { createBallot, createElection, db, enrollVoter } from "./support/db";
import {
	confirmStudentId,
	expect,
	expectNoAxeViolations,
	signIn,
	test,
} from "./support/test";

test("an admin pauses voting, and students can't vote until it resumes", async ({
	page,
	browser,
	signInAs,
}) => {
	const election = await createElection();
	await createBallot(election.id, { candidates: ["Alice", "Bob"] });
	await signInAs("ADMIN");

	const studentContext = await browser.newContext();
	const student = await studentContext.newPage();
	const studentUser = await signIn(studentContext, "STUDENT");
	await enrollVoter(election.id, {
		email: studentUser.email ?? "",
		studentId: "7654321",
	});

	// Pause from the election's admin page
	await page.goto(`/admin/${election.id}`);
	await page.getByRole("button", { name: "Pause voting" }).click();
	const pauseDialog = page.getByRole("alertdialog", { name: "Pause voting?" });
	await expectNoAxeViolations(page);
	await pauseDialog.getByRole("button", { name: "Pause voting" }).click();
	await expect(pauseDialog).toBeHidden();
	await expect(page.getByText("Voting paused", { exact: true })).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Resume voting" }),
	).toBeVisible();
	expect(
		(await db.election.findUniqueOrThrow({ where: { id: election.id } }))
			.isActive,
	).toBe(false);

	// The student is told voting is paused, on the dashboard and the ballot
	await student.goto("/dashboard");
	await expect(
		student.getByText("Voting is paused. Please check back later."),
	).toBeVisible();
	await expect(
		student.getByRole("link", { name: /^Get my ballot/ }),
	).toHaveCount(0);
	await student.goto(`/vote/${election.id}`);
	await expect(
		student.getByRole("heading", { name: "Voting is paused" }),
	).toBeVisible();

	// Resume, and the student can vote
	await page.getByRole("button", { name: "Resume voting" }).click();
	const resumeDialog = page.getByRole("alertdialog", {
		name: "Resume voting?",
	});
	await resumeDialog.getByRole("button", { name: "Resume voting" }).click();
	await expect(resumeDialog).toBeHidden();
	await expect(
		page.getByRole("button", { name: "Pause voting" }),
	).toBeVisible();

	await student.reload();
	await confirmStudentId(student, "7654321");
	await studentContext.close();
});
