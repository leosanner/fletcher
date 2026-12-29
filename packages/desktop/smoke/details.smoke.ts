import { expect, type Page } from "@playwright/test";
import { boxOf, openRun, test } from "./app";

const select = (page: Page, item: string) =>
  page.getByRole("button", { name: `Details of ${item}`, exact: true });

/** The rows of a ticket's facts, each as its label followed by its value. */
const facts = (page: Page) =>
  page.getByRole("list", { name: "Facts" }).getByRole("listitem");

test("selecting a ticket marks it and shows its result, until closed", async ({
  page,
}) => {
  const { canvas, details } = await openRun(page);
  await expect(details).toBeHidden();

  await select(page, "#15").click();
  await expect(select(page, "#15")).toHaveAttribute("aria-pressed", "true");
  await expect(select(page, "#14")).toHaveAttribute("aria-pressed", "false");
  await expect(
    details.getByRole("heading", { name: "Accept invite page" }),
  ).toBeVisible();
  await expect(details.getByRole("tab", { name: "Result" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(facts(page)).toHaveText([
    "ModelClaude · Sonnet",
    "Attempt1 of 2",
    "Time3m 40s",
    "Branchfeat/user-invites-15",
    "Commits2",
    "TokensAfter this turn",
    "VerdictNot judged yet",
  ]);
  await expect(details).toContainText(
    "What to buildOpening an invite link shows who invited you",
  );

  await details.getByRole("button", { name: "Close" }).click();
  await expect(details).toBeHidden();
  await expect(select(page, "#15")).toHaveAttribute("aria-pressed", "false");
  await expect(canvas).toBeFocused();
});

test("Esc closes the details and returns focus to the canvas", async ({
  page,
}) => {
  const { canvas, details } = await openRun(page);
  await select(page, "#13").click();
  // From inside the panel, where the focus is about to disappear.
  await details.getByRole("tab", { name: "Session" }).click();
  await expect(details).toContainText("No session to show yet.");

  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await expect(canvas).toBeFocused();
});

test("a step's details have nothing to show yet", async ({ page }) => {
  const { details } = await openRun(page);
  await select(page, "Tickets").click();

  await expect(select(page, "Tickets")).toHaveAttribute("aria-pressed", "true");
  await expect(details.getByRole("heading", { name: "Tickets" })).toBeVisible();
  await expect(details).toContainText("Nothing here yet.");
  await details.getByRole("tab", { name: "Session" }).click();
  await expect(details).toContainText("No session to show yet.");

  // Another selection starts on its result again.
  await select(page, "#13").click();
  await expect(details.getByRole("tab", { name: "Result" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("what a provider did not send says so, with the reason", async ({
  page,
}) => {
  const { details } = await openRun(page);
  await page.getByRole("button", { name: /Export to CSV/ }).click();
  await select(page, "#21").click();

  await expect(facts(page)).toHaveText([
    "ModelCodex · gpt-6.2-sol",
    "Attempt1 of 2",
    "Time11m 40s",
    "Branchfeat/export-to-csv-21",
    "Commits3",
    "TokensNot reported",
    "Subagents1, no details",
    "VerdictAccepted",
  ]);
  await expect(details).toContainText(
    "Why some values are missingYou stopped one turn, and Codex reports no tokens for a stopped turn. It also shows that a subagent ran, but not what it did.",
  );
});

test("a ticket that has not started shows no zeros", async ({ page }) => {
  await openRun(page);
  await select(page, "#16").click();

  await expect(facts(page)).toHaveText([
    "ModelClaude · Sonnet",
    "AttemptNot started",
    "TimeNot started",
    "BranchNot started",
    "CommitsNot started",
    "TokensNot started",
    "VerdictNot judged yet",
  ]);
});

test("the Codex run never asks for a permission", async ({ page }) => {
  const { canvas } = await openRun(page);
  await page.getByRole("button", { name: /Export to CSV/ }).click();

  for (const ticket of ["#21", "#22", "#23"]) {
    await select(page, ticket).click();
    await expect(page.getByText(/permission/i)).toHaveCount(0);
  }
  await expect(canvas.getByRole("article")).toHaveCount(3);
});

test("the details expand, leaving the steps visible, and collapse", async ({
  page,
}) => {
  const { canvas, details } = await openRun(page);
  await select(page, "#13").click();
  const narrow = await boxOf(details);

  await details.getByRole("button", { name: "Expand" }).click();
  await expect(canvas.getByRole("article")).toHaveCount(0);
  for (const step of await canvas
    .getByRole("group", { name: /^Step / })
    .all()) {
    await expect(step).toBeInViewport({ ratio: 1 });
  }
  expect((await boxOf(details)).width).toBeGreaterThan(narrow.width * 2);

  await details.getByRole("button", { name: "Collapse" }).click();
  await expect(canvas.getByRole("article")).toHaveCount(5);
  expect((await boxOf(details)).width).toBe(narrow.width);
  await expect(select(page, "#13")).toHaveAttribute("aria-pressed", "true");
});

test("the steps with much to read open expanded", async ({ page }) => {
  const { details } = await openRun(page);
  for (const step of ["Questions", "PRD", "Document"]) {
    await select(page, step).click();
    await expect(
      details.getByRole("button", { name: "Collapse" }),
    ).toBeVisible();
  }
  await select(page, "PR").click();
  await expect(details.getByRole("button", { name: "Expand" })).toBeVisible();
});

test("the details open and close by keyboard, with a visible focus", async ({
  page,
}) => {
  const { canvas, details } = await openRun(page);
  const focused = page.locator(":focus");
  const tabTo = async (name: string) => {
    await page.keyboard.press("Tab");
    await expect(focused).toHaveAccessibleName(name);
    await expect(focused).toHaveCSS("outline-style", "solid");
  };

  await canvas.getByRole("button", { name: "Fit the run" }).focus();
  for (const step of [
    "Questions",
    "PRD",
    "Tickets",
    "Implementation",
    "Document",
    "PR",
  ]) {
    await tabTo(`Details of ${step}`);
  }
  await tabTo("Details of #13");
  await page.keyboard.press("Enter");
  await expect(details).toBeVisible();

  await details.getByRole("button", { name: "Expand" }).focus();
  await tabTo("Close");
  await tabTo("Result");
  await page.keyboard.press("ArrowRight");
  await expect(focused).toHaveAccessibleName("Session");
  await expect(focused).toHaveCSS("outline-style", "solid");
  await expect(details).toContainText("No session to show yet.");
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await expect(canvas).toBeFocused();
});

test("at 1200 by 800, what is selected stays beside its details", async ({
  app,
  page,
}) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const { canvas, details } = await openRun(page);

  // The rightmost ticket, which the panel would cover.
  await select(page, "#15").click();
  await expect(canvas.getByRole("article", { name: /^#15 / })).toBeInViewport({
    ratio: 1,
  });
  for (const part of [
    details.getByRole("button", { name: "Close" }),
    ...(await facts(page).all()),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }

  // Tab must not reach a ticket that cannot be seen.
  await select(page, "#14").focus();
  await page.keyboard.press("Tab");
  await expect(select(page, "#15")).toBeFocused();
  await canvas.focus();
  for (let press = 0; press < 8; press++) {
    await page.keyboard.press("ArrowRight");
  }
  await select(page, "#14").focus();
  await page.keyboard.press("Tab");
  await expect(canvas.getByRole("article", { name: /^#15 / })).toBeInViewport({
    ratio: 1,
  });
});

test("dragging from a ticket pans without opening it", async ({ page }) => {
  const { canvas, details } = await openRun(page);
  const ticket = canvas.getByRole("article", { name: /^#13 / });
  const from = await boxOf(ticket);

  // Retried: the canvas may not be listening to the mouse yet.
  await expect(async () => {
    await page.mouse.move(from.x + 40, from.y + 40);
    await page.mouse.down();
    await page.mouse.move(from.x + 100, from.y + 80, { steps: 5 });
    await page.mouse.up();
    expect((await boxOf(ticket)).x).toBeGreaterThan(from.x);
  }).toPass();
  await expect(details).toBeHidden();
});

test("the steps cannot be moved out of view while expanded", async ({
  page,
}) => {
  const { canvas, details } = await openRun(page);
  await select(page, "PRD").click();
  await expect(details.getByRole("button", { name: "Collapse" })).toBeVisible();
  const step = canvas.getByRole("group", { name: "Step PR", exact: true });
  const before = await boxOf(step);

  await canvas.focus();
  for (const key of ["ArrowRight", "ArrowDown", "+", "0"]) {
    await page.keyboard.press(key);
  }
  const empty = await boxOf(canvas);
  const start = { x: empty.x + 20, y: empty.y + empty.height - 100 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 90, start.y - 60, { steps: 5 });
  await page.mouse.up();
  await page.mouse.wheel(0, -400);

  expect(await boxOf(step)).toEqual(before);
});

test("leaving expanded details returns to the view that was left", async ({
  page,
}) => {
  const { canvas, details } = await openRun(page);
  const ticket = canvas.getByRole("article", { name: /^#13 / });
  const start = await boxOf(ticket);
  await canvas.focus();
  for (let press = 0; press < 3; press++) {
    await page.keyboard.press("ArrowLeft");
  }
  await expect.poll(async () => (await boxOf(ticket)).x).toBe(start.x + 240);
  const left = await boxOf(ticket);

  // From one step's details straight to another's, which are not expanded.
  await select(page, "PRD").click();
  await select(page, "PR").evaluate((button: HTMLElement) => button.click());
  await expect(details.getByRole("button", { name: "Expand" })).toBeVisible();
  await expect(canvas.getByRole("article")).toHaveCount(5);
  await details.getByRole("button", { name: "Close" }).click();

  await expect.poll(async () => await boxOf(ticket)).toEqual(left);
});
