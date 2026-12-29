import { expect, type Page } from "@playwright/test";
import { boxOf, openRun, tabTo, test } from "./app";

const idea = "Let team admins invite people by email and choose their role.";

const newRunButton = (page: Page) =>
  page.getByRole("button", { name: "New run" });

/** From the example project to the first round of questions of a new run. */
async function startQuestions(page: Page) {
  const run = await openRun(page);
  await newRunButton(page).click();
  await page.getByRole("textbox", { name: "Your idea" }).fill(idea);
  await page.getByRole("button", { name: "Start with questions" }).click();
  return run;
}

/** One question of the round that waits to be sent. */
const question = (page: Page, title: string) =>
  page.getByRole("listitem", { name: title });

const ownAnswer = (page: Page, title: string) =>
  question(page, title).getByRole("textbox");

const send = (page: Page) =>
  page.getByRole("button", { name: "Accept the rest and send" });

const answered = (page: Page, round: number) =>
  page
    .getByRole("list", { name: `Round ${round}, answered` })
    .getByRole("listitem");

test("a run cannot start with an empty idea", async ({ page }) => {
  await openRun(page);
  await newRunButton(page).click();
  await expect(
    page.getByRole("heading", { name: "What do you want to build?" }),
  ).toBeVisible();

  const start = page.getByRole("button", { name: "Start with questions" });
  await expect(start).toBeDisabled();
  await expect(page.getByRole("main")).toContainText("Example data");
  await page.getByRole("textbox", { name: "Your idea" }).fill("  \n ");
  await expect(start).toBeDisabled();
  await page.getByRole("textbox", { name: "Your idea" }).fill(idea);
  await expect(start).toBeEnabled();

  // Choosing a run in the sidebar leaves the form, even the one left open.
  await page.getByRole("button", { name: /User invites/ }).click();
  await expect(start).toBeHidden();
});

test("a new run goes through its questions to the PRD", async ({ page }) => {
  const { canvas, details } = await startQuestions(page);

  const topBar = page.getByRole("banner");
  await expect(topBar).toContainText("Let team admins invite people by email");
  await expect(topBar).toContainText("1 waiting for you");
  await expect(topBar).toContainText("Example data");
  await expect(
    page.getByRole("list", { name: "acme-store" }).getByRole("button"),
  ).toHaveCount(3);

  // Expanded, with the steps still there.
  await expect(details.getByRole("heading", { level: 2 })).toHaveText(
    "Questions",
  );
  await expect(details).toContainText("Claude · Opus");
  await expect(details.getByRole("button", { name: "Collapse" })).toBeVisible();
  for (const step of await canvas
    .getByRole("group", { name: /^Step / })
    .all()) {
    await expect(step).toBeInViewport({ ratio: 1 });
  }
  await expect(canvas.getByRole("group", { name: "Orchestrator" })).toHaveCount(
    0,
  );
  await expect(canvas).toContainText("Waiting · Round 1");

  const first = question(page, "Who is this for?");
  await expect(first).toContainText("RecommendedTeam admins on a paid plan.");
  await expect(details).toContainText("0 of 5 answered");

  // Accept, then change to their own words.
  await first.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(details).toContainText("1 of 5 answered");
  await expect(ownAnswer(page, "Who is this for?")).toBeHidden();
  await first.getByRole("button", { name: "Change" }).click();
  await expect(ownAnswer(page, "Who is this for?")).toBeFocused();
  await expect(details).toContainText("0 of 5 answered");
  await ownAnswer(page, "Who is this for?").fill("Every admin.");

  const second = question(page, "How is an invite sent?");
  await second.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(details).toContainText("2 of 5 answered");

  // What was written is kept while the details are closed.
  await page.keyboard.press("Escape");
  await canvas.getByRole("button", { name: "Details of Questions" }).click();
  await expect(ownAnswer(page, "Who is this for?")).toHaveValue("Every admin.");
  await expect(details).toContainText("2 of 5 answered");

  await send(page).click();
  await expect(answered(page, 1)).toHaveText([
    "Who is this for?Every admin.",
    "How is an invite sent?By email, with a link.",
    "Which roles can be given?Member or admin.",
    "Can an invite be revoked?Yes, from the settings page.",
    "What is out of scope?Bulk invites from a file.",
  ]);
  await expect(details).toContainText("0 of 4 answered");

  await ownAnswer(page, "How long does a link last?").fill("3 days.");
  await send(page).click();

  await expect(details.getByRole("heading", { level: 2 })).toHaveText(
    "Let team admins invite people by email",
  );
  await expect(details).toContainText("Spec #50");
  await expect(canvas).toContainText("Waiting · Review it");
  await expect(canvas).toContainText("Done · 9 answered");

  await canvas.getByRole("button", { name: "Details of Questions" }).click();
  await expect(answered(page, 2)).toHaveCount(4);
  await expect(answered(page, 2).nth(1)).toHaveText(
    "How long does a link last?3 days.",
  );
  await expect(send(page)).toBeHidden();
});

test("the idea is still there on coming back to the form", async ({ page }) => {
  await openRun(page);
  await newRunButton(page).click();
  await page.getByRole("textbox", { name: "Your idea" }).fill(idea);
  await page.getByRole("button", { name: /Export to CSV/ }).click();
  await newRunButton(page).click();
  await expect(page.getByRole("textbox", { name: "Your idea" })).toHaveValue(
    idea,
  );

  // Starting the run uses it up.
  await page.getByRole("button", { name: "Start with questions" }).click();
  await newRunButton(page).click();
  await expect(page.getByRole("textbox", { name: "Your idea" })).toHaveValue(
    "",
  );
});

test("the questions fit the collapsed details too", async ({ page }) => {
  const { details } = await startQuestions(page);
  await send(page).click();
  await details.getByRole("button", { name: "Collapse" }).click();

  const field = ownAnswer(page, "Who can send an invite?");
  expect((await boxOf(field)).width).toBeGreaterThan(150);
  await send(page).scrollIntoViewIfNeeded();
  await expect(send(page)).toBeInViewport({ ratio: 1 });
  const overflow = await details
    .locator("> div")
    .evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBe(0);
});

test("the project of the new run can be chosen by keyboard", async ({
  page,
}) => {
  await openRun(page);
  const focused = page.locator(":focus");

  await newRunButton(page).focus();
  await page.keyboard.press("Enter");
  // The form takes the focus: the first field is the next stop.
  await tabTo(page, "Project");
  await expect(focused).toHaveText("acme-store");
  await page.keyboard.press("Enter");
  const option = page.getByRole("option", { name: "landing-site" });
  await expect(option).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(option).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(focused).toHaveText("landing-site");

  await tabTo(page, "Your idea");
  await page.keyboard.type(idea);
  await tabTo(page, "Start with questions");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("list", { name: "landing-site" }).getByRole("button"),
  ).toHaveCount(3);
});

test("the questions are answered and sent by keyboard", async ({ page }) => {
  const { details } = await startQuestions(page);
  const focused = page.locator(":focus");
  const title = details.getByRole("heading", { level: 2 });

  // Starting the run lands on the step.
  await expect(title).toBeFocused();
  await tabTo(page, "Result");
  // The panel of the tab, which scrolls what it shows.
  await tabTo(page, "Result");
  await tabTo(page, "Accept");
  await page.keyboard.press("Enter");
  await expect(focused).toHaveAccessibleName("Accepted");
  await tabTo(page, "Change");
  await page.keyboard.press("Enter");
  await expect(focused).toHaveAccessibleName("Your answer: Who is this for?");
  await expect(focused).toHaveCSS("outline-style", "solid");
  await page.keyboard.type("Every admin.");

  await send(page).focus();
  await page.keyboard.press("Enter");
  // Not on the button, where a second press would send the next round.
  await expect(title).toBeFocused();
  await expect(details).toContainText("0 of 4 answered");

  await send(page).focus();
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Let team admins invite people by email");
  await expect(title).toBeFocused();
});

test("the form and the questions stay usable at 1200 by 800", async ({
  app,
  page,
}) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  await openRun(page);
  await newRunButton(page).click();
  await page.getByRole("textbox", { name: "Your idea" }).fill(idea);
  const start = page.getByRole("button", { name: "Start with questions" });
  await expect(start).toBeInViewport({ ratio: 1 });
  await start.click();

  await send(page).click();
  const parts = [
    ownAnswer(page, "Who can send an invite?"),
    answered(page, 1).first(),
    send(page),
  ];
  for (const part of parts) {
    await part.scrollIntoViewIfNeeded();
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  // Nothing hides to the side.
  const overflow = await page
    .getByRole("complementary", { name: "Details" })
    .locator("> div")
    .evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBe(0);
});
