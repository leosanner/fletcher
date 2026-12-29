import { expect, type Page } from "@playwright/test";
import { openRun, tabTo, test } from "./app";

/**
 * A new run taken through its questions, PRD, map and tickets to its docs,
 * with time passing only when the test says.
 */
async function reachDocs(page: Page) {
  await page.clock.install();
  const { canvas, details } = await openRun(page);
  await page.getByRole("button", { name: "New run" }).click();
  await page.getByRole("textbox", { name: "Your idea" }).fill("Invites.");
  await page.getByRole("button", { name: "Start with questions" }).click();
  const send = page.getByRole("button", { name: "Accept the rest and send" });
  await send.click();
  await send.click();
  await details.getByRole("button", { name: "Approve" }).click();
  await page.clock.pauseAt(Date.now() + 60_000);
  await details.getByRole("button", { name: "Approve and start" }).click();

  // Both permission requests are answered as they come.
  await page.clock.runFor(41_000);
  for (const number of [52, 53]) {
    await page
      .getByRole("button", { name: `Details of #${number}`, exact: true })
      .click();
    await details.getByRole("button", { name: "Allow" }).click();
  }
  const step = (name: string) =>
    canvas.getByRole("group", { name: `Step ${name}`, exact: true });
  await page.clock.runFor(150_000);
  await expect(step("Document")).toContainText("Waiting · Review docs");
  return { canvas, details, step };
}

const counter = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /waiting for you$/ });

test("a run goes from New run to PR", async ({ page }) => {
  const { canvas, details, step } = await reachDocs(page);
  // Its time has gone on with the work.
  await expect(page.getByRole("banner")).toContainText(/[1-9]m/);
  await expect(
    canvas.getByRole("group", { name: "Orchestrator" }),
  ).toContainText("Accepted all 5");

  await counter(page).click();
  await expect(details.getByRole("heading", { level: 2 })).toHaveText(
    "Document",
  );
  await expect(details).toContainText("docs/features/invites");
  await expect(details).toContainText("Next, Claude opens the pull request.");
  const files = details.getByRole("list", { name: "Files" });
  await expect(files.getByRole("button")).toHaveText([
    "README.mdnew",
    "technical.mdnew",
    "CHANGELOG.mdnew",
  ]);
  // The markdown is formatted, not shown as written.
  const readme = details.getByRole("article", { name: "README.md" });
  await expect(
    readme.getByRole("heading", { name: "Sending an invite" }),
  ).toBeVisible();
  await expect(readme.locator("pre")).toContainText("await sendInvite({");
  await expect(readme).not.toContainText("##");
  await files.getByRole("button", { name: /^technical\.md/ }).click();
  await expect(
    details.getByRole("article", { name: "technical.md" }),
  ).toContainText("A revoked or expired invite cannot be accepted.");
  await expect(details.getByRole("table").getByRole("row")).toHaveCount(3);
  await files.getByRole("button", { name: /^README\.md/ }).click();

  await details.getByRole("button", { name: "Ask for changes" }).click();
  const note = details.getByRole("textbox", { name: "What should change?" });
  await expect(note).toBeFocused();
  await note.fill("Say who can invite.");
  await details.getByRole("button", { name: "Send note" }).click();
  await expect(readme).toContainText("Say who can invite.");
  await expect(details).toContainText("Keep these docs?");

  await details.getByRole("button", { name: "Approve" }).click();
  await expect(step("Document")).toContainText("Done · 3 files");
  await expect(details.getByRole("heading", { level: 2 })).toHaveText(
    "feat: invites",
  );
  await expect(details).toContainText("#56");
  await expect(counter(page)).toBeHidden();
  const checks = details
    .getByRole("list", { name: "Checks" })
    .getByRole("listitem");
  await expect(checks).toHaveText([
    "LintRunning",
    "TypecheckRunning",
    "TestsRunning",
    "Smoke testRunning",
  ]);
  await page.clock.runFor(15_000);
  await expect(checks).toHaveText([
    "LintPassed",
    "TypecheckPassed",
    "TestsPassed",
    "Smoke testRunning",
  ]);
  await expect(step("PR")).toContainText("Running · 3/4 checks");
  await page.clock.runFor(5000);
  await expect(step("PR")).toContainText("4/4 checks");

  const facts = details.getByRole("list", { name: "Facts" });
  await expect(facts.getByRole("listitem")).toHaveText([
    "Branchfeat/invites",
    "Intomain",
    /^Commits\d+$/,
    "Closes#50 to #55",
  ]);
  await expect(details).toContainText(
    "You review and merge it on GitHub. The run ends when it is merged.",
  );
  await expect(details.getByRole("button", { name: /merge/i })).toHaveCount(0);
  const url = page.url();
  await details.getByRole("button", { name: "Open on GitHub" }).click();
  await expect(details.getByRole("status")).toHaveText(
    "This is example data: there is nothing on GitHub to open.",
  );
  expect(page.url()).toBe(url);
});

test("skipped tickets are listed in the PR and not closed by it", async ({
  page,
}) => {
  await page.clock.install();
  const { details } = await openRun(page);
  await page.getByRole("button", { name: /New pricing page/ }).click();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole("button", { name: "Details of #32" }).click();
  await details.getByRole("button", { name: "Skip ticket" }).click();
  await page.getByRole("button", { name: "Skip 2 tickets" }).click();
  await page.clock.runFor(60_000);

  await page.getByRole("button", { name: "Details of Document" }).click();
  await details.getByRole("button", { name: "Approve" }).click();
  await expect(
    details
      .getByRole("list", { name: "Skipped tickets" })
      .getByRole("listitem"),
  ).toHaveText([
    "#32 Yearly and monthly prices",
    "#33 Link from the home page",
  ]);
  await expect(details.getByRole("list", { name: "Facts" })).toContainText(
    "Closes#31 and #34",
  );
  await expect(details).toContainText(
    "Not implemented, so merging leaves them and the spec open.",
  );
});

test("the docs are approved by keyboard and fit 1200 by 800", async ({
  app,
  page,
}) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const { details } = await reachDocs(page);
  const title = details.getByRole("heading", { level: 2 });
  const noOverflow = async () => {
    const overflow = await details
      .locator("> div")
      .evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBe(0);
  };
  await page.getByRole("button", { name: "Details of Document" }).click();
  for (const name of ["Approve", "Ask for changes", "CHANGELOG.md new"]) {
    await expect(details.getByRole("button", { name })).toBeInViewport({
      ratio: 1,
    });
  }
  await noOverflow();

  await details.getByRole("button", { name: "Approve" }).focus();
  await tabTo(page, "Ask for changes");
  await tabTo(page, "README.md new");
  await tabTo(page, "technical.md new");
  await page.keyboard.press("Enter");
  await expect(
    details.getByRole("article", { name: "technical.md" }),
  ).toBeVisible();
  await details.getByRole("button", { name: "Approve" }).focus();
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
  await expect(title).toHaveText("feat: invites");

  const github = details.getByRole("button", { name: "Open on GitHub" });
  await github.scrollIntoViewIfNeeded();
  await expect(github).toBeInViewport({ ratio: 1 });
  await noOverflow();
  await tabTo(page, "Result");
  await tabTo(page, "Result");
  await tabTo(page, "Open on GitHub");
});
