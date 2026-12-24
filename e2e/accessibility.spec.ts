import type { Locator, Page } from "@playwright/test";
import {
	createBallot,
	createElection,
	db,
	enrollVoter,
	ranked,
	seedVotes,
} from "./support/db";
import {
	candidate,
	confirmStudentId,
	expect,
	expectNoAxeViolations,
	expectNoHorizontalScroll,
	question,
	reviewBallot,
	signIn,
	submitBallot,
	test,
} from "./support/test";

const HOUR = 60 * 60 * 1000;

/** A closed election with published results */
async function publishedElection() {
	const election = await createElection({
		startTime: new Date(Date.now() - 2 * HOUR),
		endTime: new Date(Date.now() - HOUR),
		isFinalized: true,
		isPublished: true,
	});
	const ballot = await createBallot(election.id, {
		title: "President",
		candidates: ["Ada", "Grace"],
	});
	const [ada, grace] = ballot.candidates.map((c) => c.id) as [string, string];
	await seedVotes(election.id, ballot.id, ranked([ada], [ada], [grace]));
	const referendum = await createBallot(election.id, {
		type: "REFERENDUM",
		title: "Transit fee",
		order: 1,
	});
	await seedVotes(election.id, referendum.id, [
		{ type: "YES" },
		{ type: "YES" },
		{ type: "NO" },
	]);
	for (const n of [1, 2, 3]) {
		await enrollVoter(election.id, {
			email: `a11y-${n}-${election.id}@uoguelph.ca`,
			hasVoted: true,
		});
	}
	return election;
}

/** A level-1 heading, so a scan proves the intended page loaded */
const h1 = (name: string) => (page: Page) =>
	page.getByRole("heading", { name, level: 1, exact: true });

/**
 * Open a page, check it's the page asked for (not a redirect or an error
 * state), then scan it
 */
async function scan(page: Page, path: string, loaded: (page: Page) => Locator) {
	await page.goto(path);
	await expect(page).toHaveURL(path);
	await expect(loaded(page)).toBeVisible();
	await page.waitForLoadState("networkidle");
	await expectNoAxeViolations(page);
	await expectNoHorizontalScroll(page);
}

test.describe("accessibility (WCAG 2.2 A/AA)", () => {
	test("public pages", async ({ page }) => {
		const election = await publishedElection();
		for (const [path, loaded] of [
			["/", h1("Central Student Association")],
			["/about", h1("Secure, Transparent, Fair")],
			["/verify", h1("Vote Verification Portal")],
			["/verify/proof", h1("Merkle Proof Verification")],
			["/auth/signin", h1("Sign in")],
			[`/results/${election.id}`, h1(election.name)],
		] as const) {
			await test.step(path, () => scan(page, path, loaded));
		}
		await test.step("results with charts", async () => {
			await page.getByRole("button", { name: "Show charts" }).click();
			await expect(
				page.getByRole("region", { name: "President chart" }),
			).toBeVisible();
			await expectNoAxeViolations(page);
		});
	});

	test("the voting flow", async ({ page, signInAs }) => {
		const election = await createElection();
		await createBallot(election.id, {
			title: "President",
			candidates: [{ name: "Alice", statement: "My plan. ".repeat(60) }, "Bob"],
		});
		await createBallot(election.id, {
			type: "REFERENDUM",
			title: "Transit fee",
			order: 1,
		});
		const student = await signInAs("STUDENT");
		await enrollVoter(election.id, {
			email: student.email ?? "",
			studentId: "1234567",
		});

		await test.step("dashboard", () =>
			scan(page, "/dashboard", h1("My elections")));
		await test.step("before you vote", async () => {
			await scan(
				page,
				`/vote/${election.id}`,
				h1("Only you can fill out your ballot"),
			);
			await page.getByRole("textbox", { name: "Student ID" }).fill("1");
			await page.getByRole("button", { name: "Open my ballot" }).click();
			await expect(page.getByText(/doesn't match this account/)).toBeVisible();
			// Not mid-fade from its disabled (submitting) look, and not hovered
			await expect(
				page.getByRole("button", { name: "Open my ballot" }),
			).toBeEnabled();
			await page.mouse.move(0, 0);
			await expectNoAxeViolations(page);
		});
		await test.step("ranked ballot", async () => {
			await confirmStudentId(page, "1234567");
			await page.waitForLoadState("networkidle");
			await expectNoAxeViolations(page);
			await candidate(page, "Alice").click();
			await expectNoAxeViolations(page);
			await page
				.getByRole("button", { name: "Read full statement from Alice" })
				.click();
			await expectNoAxeViolations(page);
			await expectNoHorizontalScroll(page);
		});
		await test.step("referendum", async () => {
			await question(page, "Transit fee")
				.getByRole("button", { name: /^Yes/ })
				.click();
			await expectNoAxeViolations(page);
		});
		await test.step("review", async () => {
			await reviewBallot(page);
			await expectNoAxeViolations(page);
			// With the report fields open and a validation error showing
			const reportBox = page.getByRole("checkbox", {
				name: /Report this ballot/,
			});
			await reportBox.check();
			await page.getByRole("button", { name: "Submit my ballot" }).click();
			await expect(page.getByText("Choose what happened.")).toBeVisible();
			await page.mouse.move(0, 0);
			await expectNoAxeViolations(page);
			await reportBox.uncheck();
		});
		await test.step("receipt", async () => {
			await submitBallot(page);
			await expectNoAxeViolations(page);
		});
		await test.step("report a problem", () =>
			scan(
				page,
				`/vote/${election.id}/report?from=receipt`,
				h1("Report a problem to the CRO"),
			));
	});

	test("admin pages", async ({ page, context }) => {
		const open = await createElection();
		await createBallot(open.id, {
			title: "President",
			candidates: ["Alice", "Bob"],
		});
		await enrollVoter(open.id, { email: `a11y-voter-${open.id}@uoguelph.ca` });
		const closed = await publishedElection();
		await db.voterReport.create({
			data: {
				electionId: open.id,
				voterName: "Rae Reporter",
				voterEmail: `a11y-reporter-${open.id}@uoguelph.ca`,
				reason: "PRESSURED",
				details: "A volunteer stood over me while I voted.",
				source: "RECEIPT",
			},
		});
		await signIn(context, "CRO");

		for (const [path, loaded] of [
			["/admin", h1("Elections")],
			[`/admin/${open.id}`, h1(open.name)],
			[`/admin/${open.id}/ballots`, h1("Ballots")],
			[`/admin/${open.id}/voters`, h1("Voters")],
			[`/admin/${closed.id}`, h1(closed.name)],
			[
				`/admin/${closed.id}/results`,
				(p: Page) => p.getByRole("row", { name: /Ada/ }),
			],
			[`/admin/${closed.id}/proof`, h1("Vote proof")],
			["/admin/audit", h1("Audit log")],
			["/admin/reports", h1("Reports")],
			["/admin/settings", h1("Quorum settings")],
		] as const) {
			await test.step(path, () => scan(page, path, loaded));
		}
		await test.step("ballot and candidate dialogs", async () => {
			await page.goto(`/admin/${open.id}/ballots`);
			for (const button of [
				"Create ballot",
				"Edit Alice",
				"Set status for Alice",
			]) {
				await page.getByRole("button", { name: button }).click();
				await expect(page.getByRole("dialog")).toBeVisible();
				await expectNoAxeViolations(page);
				await page.keyboard.press("Escape");
			}
		});
	});
});
