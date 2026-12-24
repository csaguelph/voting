import { createBallot, createElection, db, enrollVoter } from "./support/db";
import {
	candidate,
	confirmStudentId,
	expect,
	expectNoHorizontalScroll,
	question,
	reviewBallot,
	submitBallot,
	test,
} from "./support/test";

test.describe("a student voting", () => {
	test("votes on every ballot type, gets a receipt and verifies it", async ({
		page,
		signInAs,
	}) => {
		const election = await createElection();
		const president = await createBallot(election.id, {
			title: "President",
			candidates: ["Alice", "Bob", "Carol"],
			order: 0,
		});
		const director = await createBallot(election.id, {
			type: "DIRECTOR",
			title: "COE Director",
			college: "COE",
			seatsAvailable: 2,
			candidates: ["Dan", "Eve", "Fay"],
			order: 1,
		});
		const referendum = await createBallot(election.id, {
			type: "REFERENDUM",
			title: "Transit fee",
			question: "Do you support the transit fee?",
			order: 2,
		});
		const skipped = await createBallot(election.id, {
			type: "REFERENDUM",
			title: "Gym fee",
		});
		// Another college's director ballot is never shown to this voter
		await createBallot(election.id, {
			type: "DIRECTOR",
			title: "CBS Director",
			college: "CBS",
			candidates: ["Gus"],
			order: 3,
		});
		const student = await signInAs("STUDENT");
		await enrollVoter(election.id, {
			email: student.email ?? "",
			college: "COE",
			firstName: "Sam",
			lastName: "Student",
			studentId: "1234567",
		});

		await page.goto("/dashboard");
		await page
			.getByRole("link", { name: `Get my ballot for ${election.name}` })
			.click();

		// Before the ballot: the campaign rules, then the student ID
		await expect(
			page.getByRole("heading", { name: "Only you can fill out your ballot" }),
		).toBeVisible();
		await expect(page.getByText("Voting as Sam Student")).toBeVisible();
		await expect(
			page.getByRole("link", { name: /csaonline\.ca\/elections-complaint/ }),
		).toHaveAttribute("href", "https://csaonline.ca/elections-complaint");
		const openButton = page.getByRole("button", { name: "Open my ballot" });
		await expect(openButton).toBeDisabled();
		await expectNoHorizontalScroll(page);
		await page.getByRole("textbox", { name: "Student ID" }).fill("7654321");
		await openButton.click();
		await expect(
			page.getByText(
				"That student ID doesn't match this account. 4 attempts left.",
			),
		).toBeVisible();
		await confirmStudentId(page, "123 4567");
		await expect(page.getByText(/^Voting as Sam Student/)).toBeVisible();
		await expect(page.getByText("0 of 4 answered")).toBeVisible();
		await expect(page.getByText("CBS Director")).toHaveCount(0);
		await expectNoHorizontalScroll(page);

		// Ranked choice: tap Alice, Carol, Bob in order, then take Alice off, so
		// the others close up, and tap her again to put her last
		const ballot = question(page, "President");
		const order = ballot.getByRole("list", { name: "Your order" });
		for (const name of ["Alice", "Carol", "Bob"]) {
			await candidate(ballot, name).click();
		}
		await expect(order.getByRole("listitem")).toHaveText([
			"Alice",
			"Carol",
			"Bob",
		]);
		await candidate(ballot, "Alice").click();
		await expect(order.getByRole("listitem")).toHaveText(["Carol", "Bob"]);
		await expect(candidate(ballot, "Carol")).toHaveAccessibleName(
			"Carol your 1st choice",
		);
		// From the keyboard
		await candidate(ballot, "Alice").focus();
		await page.keyboard.press("Enter");
		await expect(ballot.getByRole("status")).toHaveText(
			"Alice is your 3rd choice",
		);

		// Multi-seat director ballot: abstain
		await question(page, "COE Director")
			.getByRole("button", { name: "Abstain from this question" })
			.click();

		// Referendum: yes. The other one, "Gym fee", is left blank.
		const fee = question(page, "Transit fee");
		await expect(
			fee.getByText("Do you support the transit fee?"),
		).toBeVisible();
		await fee.getByRole("button", { name: /^Yes/ }).click();
		await expect(page.getByText("3 of 4 answered")).toBeVisible();

		await reviewBallot(page);
		await expect(
			page.getByRole("region", { name: "President" }).getByRole("listitem"),
		).toHaveText(["1Carol", "2Bob", "3Alice"]);
		await expect(
			page.getByRole("region", { name: "COE Director" }),
		).toContainText("Abstain");
		await expect(page.getByText("You left 1 question blank")).toBeVisible();
		await expectNoHorizontalScroll(page);

		// Going back to change an answer keeps every mark
		await page.getByRole("link", { name: "Change President" }).click();
		await expect(page.getByText("3 of 4 answered")).toBeVisible();
		await reviewBallot(page);

		await submitBallot(page);
		await expect(page).toHaveURL(`/vote/${election.id}/receipt`);
		await expectNoHorizontalScroll(page);

		// What was recorded matches what the student chose
		const votes = await db.vote.findMany({
			where: { electionId: election.id },
		});
		const voteFor = (ballotId: string) =>
			votes.find((v) => v.ballotId === ballotId)?.voteData;
		const byName = Object.fromEntries(
			president.candidates.map((c) => [c.name, c.id]),
		);
		expect(votes).toHaveLength(4);
		expect(voteFor(president.id)).toEqual({
			type: "RANKED",
			rankings: [byName.Carol, byName.Bob, byName.Alice],
		});
		expect(voteFor(director.id)).toEqual({ type: "ABSTAIN" });
		expect(voteFor(referendum.id)).toEqual({ type: "YES" });
		expect(voteFor(skipped.id)).toEqual({ type: "ABSTAIN" });
		const voter = await db.eligibleVoter.findFirstOrThrow({
			where: { electionId: election.id, email: student.email ?? "" },
		});
		expect(voter.hasVoted).toBe(true);

		// The receipt lists every vote's hash
		for (const vote of votes) {
			await expect(page.getByText(vote.voteHash)).toBeVisible();
		}

		// The verification portal finds a real hash and rejects a made-up one
		const realHash = votes[0]?.voteHash ?? "";
		const bogusHash = "0".repeat(64);
		await page
			.getByRole("main")
			.getByRole("link", { name: "Check my vote" })
			.click();
		await expect(page).toHaveURL("/verify");
		await page
			.getByRole("textbox", { name: "Vote Hash(es)" })
			.fill(`${realHash}\n${bogusHash}`);
		await page.getByRole("button", { name: "Verify", exact: true }).click();
		await expect(page.getByText("1 of 2 hash(es) verified")).toBeVisible();
		await expect(page.getByText("Vote verified", { exact: true })).toHaveCount(
			1,
		);
		await expect(page.getByText("Not found", { exact: true })).toHaveCount(1);
		await expect(page.getByText(`Election: ${election.name}`)).toBeVisible();

		// Signed in, they can check that a hash is their own, unchanged vote
		await page.getByRole("textbox", { name: "Vote Hash(es)" }).fill(realHash);
		await page
			.getByRole("checkbox", {
				name: "Check that this is my vote and it hasn't been changed",
			})
			.check();
		await page.getByRole("button", { name: "Verify", exact: true }).click();
		await expect(
			page.getByText("Your vote, unchanged since you cast it"),
		).toBeVisible();

		// Voting again is refused
		await page.goto(`/vote/${election.id}`);
		await expect(
			page.getByRole("heading", { name: "You have already voted" }),
		).toBeVisible();
		await expect(
			page.getByText("You have already voted in this election"),
		).toBeVisible();
	});

	test("reads a full statement without changing any marks", async ({
		page,
		signInAs,
	}) => {
		const statement = Array.from({ length: 250 }, (_, i) => `word${i}`).join(
			" ",
		);
		const election = await createElection();
		await createBallot(election.id, {
			title: "President",
			candidates: [
				{ name: "Alice", statement },
				{ name: "Bob", statement: "Short." },
			],
		});
		const student = await signInAs("STUDENT");
		await enrollVoter(election.id, {
			email: student.email ?? "",
			identityConfirmed: true,
		});
		await page.goto(`/vote/${election.id}`);

		await expect(page.getByText("Short.")).toBeVisible();
		await expect(page.getByText(/word249$/)).toBeHidden();
		await page
			.getByRole("button", { name: "Read full statement from Alice" })
			.click();
		await expect(page.getByText(/word249$/)).toBeVisible();
		await expect(page.getByText("0 of 1 answered")).toBeVisible();
		await expectNoHorizontalScroll(page);

		// Closing from the end goes back to the candidate
		await page
			.getByRole("button", { name: "Close and go back to Alice" })
			.click();
		await expect(page.getByText(/word249$/)).toBeHidden();
		await expect(
			page.getByRole("button", { name: "Read full statement from Alice" }),
		).toBeFocused();
		await expect(candidate(page, "Alice")).toBeInViewport();
	});

	test("too many wrong student IDs lock the ballot", async ({
		page,
		signInAs,
	}) => {
		const election = await createElection();
		await createBallot(election.id, { candidates: ["Alice", "Bob"] });
		const student = await signInAs("STUDENT");
		const voter = await enrollVoter(election.id, {
			email: student.email ?? "",
			studentId: "1234567",
		});
		// One wrong try left
		await db.eligibleVoter.update({
			where: { id: voter.id },
			data: { identityCheckFailures: 4 },
		});

		await page.goto(`/vote/${election.id}`);
		await page.getByRole("textbox", { name: "Student ID" }).fill("7654321");
		await page.getByRole("button", { name: "Open my ballot" }).click();
		const locked = page.getByRole("alert").filter({
			has: page.getByRole("heading", {
				name: "Ballot locked for your security",
			}),
		});
		await expect(locked).toBeVisible();
		await expect(locked).toBeFocused();
		await expect(page.getByRole("textbox", { name: "Student ID" })).toHaveCount(
			0,
		);

		// Still locked after a reload, and the CRO can see what happened
		await page.reload();
		await expect(locked).toBeVisible();
		expect(
			await db.auditLog.count({
				where: { electionId: election.id, action: "voter.identity_locked" },
			}),
		).toBe(1);
	});
});
