import { expect, type Page } from "@playwright/test";
import { openRun, tabTo, test } from "./app";

/** Opens an example run, with time passing only when the test says. */
async function open(page: Page, name: RegExp) {
  await page.clock.install();
  const { canvas, details } = await openRun(page);
  await page.getByRole("button", { name }).click();
  await page.clock.pauseAt(Date.now() + 60_000);
  const ticket = (number: number) =>
    canvas.getByRole("article", { name: new RegExp(`^#${number} `) });
  const select = (number: number) =>
    page
      .getByRole("button", { name: `Details of #${number}`, exact: true })
      .click();
  return { canvas, details, ticket, select };
}

const counter = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /waiting for you$/ });

const failed = /New pricing page/;
const errored = /Contact form/;

test("a ticket that failed twice says why, and is tried again with a note", async ({
  page,
}) => {
  const { details, ticket, select } = await open(page, failed);
  await expect(ticket(32)).toContainText("Failed twice");
  await select(32);
  await expect(details).toContainText("#32Claude · Sonnet");
  await expect(details).toContainText("#33 waits for this ticket. #34 keeps");
  await expect(
    details.getByRole("region", { name: "Rejections" }),
  ).toContainText(/Attempt 2The yearly price.*Attempt 1No test covers/);
  await expect(
    details.getByRole("list", { name: "Facts" }).getByRole("listitem"),
  ).toHaveText(["Branchfeat/new-pricing-page-32", "Commits4", "Tokens91,877"]);

  await details
    .getByRole("textbox", { name: "Note for the next attempt" })
    .fill("Say it is billed yearly.");
  await details.getByRole("button", { name: "Try again" }).click();
  await expect(ticket(32)).toContainText("Running");
  await expect(details.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(details).toContainText("Your noteSay it is billed yearly.");
  await expect(details).toContainText("Attempt3");
  await expect(counter(page)).toBeHidden();

  await page.clock.runFor(30_000);
  await expect(ticket(32)).toContainText("Done");
  await expect(ticket(34)).toContainText("Done");
});

test("skipping names what is skipped with it, and can be cancelled", async ({
  page,
}) => {
  const { details, ticket, select } = await open(page, failed);
  await select(32);
  const skip = details.getByRole("button", { name: "Skip ticket" });
  await skip.click();
  const dialog = page.getByRole("alertdialog");
  await expect(
    dialog.getByRole("list", { name: "Also skipped" }).getByRole("listitem"),
  ).toHaveText(["#33 Link from the home page"]);
  // Esc closes the confirmation, and not the details.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  // The dialog gives the focus back on a timer.
  await page.clock.runFor(100);
  await expect(skip).toBeFocused();
  await expect(ticket(32)).toContainText("Failed twice");

  await skip.click();
  await dialog.getByRole("button", { name: "Skip 2 tickets" }).click();
  await expect(ticket(32)).toContainText("Skipped");
  await expect(ticket(33)).toContainText("Skipped");
  await expect(ticket(34)).toContainText("Running");
  await page.clock.runFor(100);
  await expect(details.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(counter(page)).toBeHidden();
});

test("a stopped ticket waits, while the others go on", async ({ page }) => {
  const { details, ticket, select } = await open(page, failed);
  await select(34);
  await details.getByRole("tab", { name: "Session" }).click();
  await details.getByRole("button", { name: "Stop this ticket" }).click();
  await expect(ticket(34)).toContainText("Stopped");
  await expect(counter(page)).toHaveText("2 waiting for you");
  for (const name of ["Try again", "Skip ticket", "Stop run"]) {
    await expect(details.getByRole("button", { name })).toBeVisible();
  }
  await page.clock.runFor(60_000);
  await expect(ticket(34)).toContainText("Stopped");

  await details.getByRole("button", { name: "Try again" }).click();
  await expect(ticket(34)).toContainText("Running");
  await page.clock.runFor(30_000);
  await expect(ticket(34)).toContainText("Done");
});

test("stopping the run ends its tickets and leaves it readable", async ({
  page,
}) => {
  const { canvas, details, ticket, select } = await open(page, failed);
  await select(32);
  await details.getByRole("button", { name: "Stop run" }).click();
  await expect(page.getByRole("banner")).toContainText("Run stopped");
  await expect(ticket(32)).toContainText("Failed twice");
  await expect(ticket(34)).toContainText("Stopped");
  await expect(
    canvas.getByRole("group", { name: "Step Implementation" }),
  ).toContainText("Stopped · 1 of 4 done");
  await expect(counter(page)).toBeHidden();
  await expect(details.getByRole("button", { name: "Try again" })).toBeHidden();
  await expect(
    details.getByRole("region", { name: "Rejections" }),
  ).toBeVisible();

  await select(34);
  await details.getByRole("tab", { name: "Session" }).click();
  await expect(details.getByRole("region", { name: "Session" })).toBeVisible();
  await expect(
    details.getByRole("button", { name: "Stop this ticket" }),
  ).toBeHidden();
});

test("stopping the run leaves a stopped session where it was", async ({
  page,
}) => {
  const { details, select } = await open(page, failed);
  await select(34);
  await details.getByRole("tab", { name: "Session" }).click();
  const entries = details
    .getByRole("list", { name: "Session entries" })
    .getByRole("listitem");
  // The subagent is called 2.4 seconds in, and more is said later.
  await page.clock.runFor(3000);
  await details.getByRole("button", { name: "Stop this ticket" }).click();
  await page.clock.runFor(30_000);
  await details.getByRole("button", { name: "Stop run" }).click();
  await details.getByRole("tab", { name: "Session" }).click();
  await expect(entries).toHaveCount(1);
});

test("a session error is retried with another model", async ({ page }) => {
  const { details, ticket, select } = await open(page, errored);
  await expect(ticket(41)).toContainText("Session error");
  await select(41);
  const error = details.getByRole("region", { name: "Session error" });
  await expect(error).toContainText(
    "Claude could not find the model chosen for implementers.",
  );
  await expect(error).toContainText(
    "There's an issue with the selected model (fletcher-no-such-model).",
  );
  await expect(details).toContainText("did no work");

  // The model that failed is neither chosen nor offered.
  const picker = details.getByRole("combobox", { name: "Implementer model" });
  const retry = details.getByRole("button", {
    name: "Use this model and try again",
  });
  await expect(picker).toHaveText("Choose a model");
  await expect(retry).toBeDisabled();
  await picker.click();
  await expect(page.getByRole("option")).toHaveText([
    "Claude · Opus",
    "Codex · gpt-6.2-sol",
  ]);
  await page.getByRole("option", { name: "Claude · Opus" }).click();
  await retry.click();
  await expect(ticket(41)).toContainText("Running");
  await expect(ticket(41)).toContainText("Claude · Opus");
  await expect(ticket(42)).toContainText("Claude · Opus");

  await page.clock.runFor(30_000);
  await expect(ticket(41)).toContainText("Done");
});

test("a rejected attempt is retried once without asking", async ({ page }) => {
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
  const fifth = canvas.getByRole("article", { name: /^#55 / });
  // Close to the end of its first attempt, then a second at a time.
  await page.clock.runFor(50_000);
  await expect(async () => {
    await page.clock.runFor(1000);
    await expect(fifth).toContainText("Failed", { timeout: 100 });
  }).toPass({ timeout: 30_000 });
  await page.clock.runFor(1000);
  await expect(fifth).toContainText("Running");
  await page.getByRole("button", { name: "Details of #55" }).click();
  await expect(
    details.getByRole("region", { name: "Rejections" }),
  ).toContainText("revoked");
  await expect(details).toContainText("Attempt2 of 2");
});

test("the choices are reached by keyboard and fit 1200 by 800", async ({
  app,
  page,
}) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const { details, select } = await open(page, failed);
  await select(32);
  for (const name of ["Try again", "Skip ticket", "Stop run"]) {
    await expect(details.getByRole("button", { name })).toBeInViewport({
      ratio: 1,
    });
  }
  await details.getByRole("tab", { name: "Result" }).focus();
  // The result itself, which scrolls.
  await tabTo(page, "Result");
  await tabTo(page, "Note for the next attempt");
  await tabTo(page, "Try again");
  await tabTo(page, "Skip ticket");
  await tabTo(page, "Stop run");

  await select(34);
  await details.getByRole("tab", { name: "Session" }).click();
  const stop = details.getByRole("button", { name: "Stop this ticket" });
  await expect(stop).toBeInViewport({ ratio: 1 });
  await details.getByRole("region", { name: "Session" }).focus();
  await tabTo(page, "Stop this ticket");
});
