import { expect, type Locator, type Page } from "@playwright/test";
import { openRepository, test } from "./app";

/** Opens the example project, which shows its first run. */
async function openRun(page: Page) {
  await openRepository(page);
  return page.getByRole("region", { name: "Canvas" });
}

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error("It is not on the screen");
  return box;
};

test("an example run shows its steps with their status", async ({ page }) => {
  const canvas = await openRun(page);

  const steps = canvas.getByRole("group", { name: /^Step / });
  await expect(steps).toHaveText([
    "QuestionsDone · 9 answered",
    "PRDDone · Spec #12",
    "TicketsDone · 5 created",
    "ImplementationRunning · 1 of 5 done",
    "DocumentNot yet",
    "PRNot yet",
  ]);
  for (const step of await steps.all()) {
    await expect(step.locator("img")).toBeVisible();
  }
});

test("an example run shows its orchestrator and tickets", async ({ page }) => {
  const canvas = await openRun(page);

  await expect(
    canvas.getByRole("group", { name: "Orchestrator" }),
  ).toContainText(/Claude · Opus.*Accepted #13/);

  const tickets = canvas.getByRole("article");
  await expect(tickets).toHaveText([
    "Done9m 04sInvite model and table#13Claude · Sonnet",
    "Running6m 12sSend the invite email#14Claude · Sonnet",
    "Waiting for you3m 40sAccept invite page#15Claude · Sonnet",
    "Blockedby #14, #15Invite list in settings#16Claude · Sonnet",
    "Blockedby #14Resend and revoke#17Claude · Sonnet",
  ]);
  for (const ticket of await tickets.all()) {
    await expect(ticket.locator("img")).toBeVisible();
  }
  for (const link of [
    "#13 blocks #14",
    "#13 blocks #15",
    "#14 blocks #16",
    "#15 blocks #16",
    "#14 blocks #17",
  ]) {
    await expect(canvas.getByRole("img", { name: link })).toBeAttached();
  }
});

test("another run shows its own tickets", async ({ page }) => {
  const canvas = await openRun(page);
  await page.getByRole("button", { name: /Export to CSV/ }).click();

  await expect(canvas.getByRole("article")).toHaveCount(3);
  await expect(
    canvas.getByRole("article", { name: "#22 Write the CSV file" }),
  ).toContainText("Codex · gpt-6.2-sol");
});

test("tickets cannot be dragged or connected", async ({ page }) => {
  const canvas = await openRun(page);
  const first = canvas.getByRole("article", { name: /^#13 / });
  const second = canvas.getByRole("article", { name: /^#14 / });

  // From the middle of a card, then from its lower edge, where a link would
  // start if one could be drawn. Both move the whole picture.
  for (const height of [0.5, 1]) {
    const from = await boxOf(first);
    const other = await boxOf(second);
    const start = {
      x: from.x + from.width / 2,
      y: from.y + from.height * height,
    };

    // Retried: the canvas may not be listening to the mouse yet.
    await expect(async () => {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 60, start.y + 40, { steps: 5 });
      await page.mouse.up();
      expect((await boxOf(first)).x).toBeGreaterThan(from.x);
    }).toPass();
    const moved = await boxOf(first);
    expect((await boxOf(second)).x - moved.x).toBeCloseTo(other.x - from.x);
    expect((await boxOf(second)).y - moved.y).toBeCloseTo(other.y - from.y);
  }
});

test("the keyboard pans and zooms the canvas, with a visible focus", async ({
  page,
}) => {
  const canvas = await openRun(page);
  const ticket = canvas.getByRole("article", { name: /^#13 / });
  const before = await boxOf(ticket);
  const focused = page.locator(":focus");
  const tabTo = async (name: string) => {
    await page.keyboard.press("Tab");
    await expect(focused).toHaveAccessibleName(name);
    await expect(focused).toHaveCSS("outline-style", "solid");
  };

  await page.getByRole("button", { name: "Open repository" }).focus();
  await tabTo("Canvas");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  // The view goes right and down, so what it shows goes left and up.
  await expect.poll(async () => (await boxOf(ticket)).x).toBeLessThan(before.x);
  expect((await boxOf(ticket)).y).toBeLessThan(before.y);

  await page.keyboard.press("+");
  await expect
    .poll(async () => (await boxOf(ticket)).width)
    .toBeGreaterThan(before.width);
  await page.keyboard.press("-");
  await page.keyboard.press("-");
  await expect
    .poll(async () => (await boxOf(ticket)).width)
    .toBeLessThan(before.width);

  await tabTo("Zoom out");
  await tabTo("Zoom in");
  const small = await boxOf(ticket);
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await boxOf(ticket)).width)
    .toBeGreaterThan(small.width);
  await tabTo("Fit the run");
  await page.keyboard.press("Enter");
  for (const card of await canvas.getByRole("article").all()) {
    await expect(card).toBeInViewport({ ratio: 1 });
  }
});

test("a run fits a window of 1200 by 800", async ({ app, page }) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const canvas = await openRun(page);

  for (const part of [
    ...(await canvas.getByRole("group", { name: /^Step / }).all()),
    ...(await canvas.getByRole("article").all()),
    canvas.getByRole("group", { name: "Orchestrator" }),
    canvas.getByRole("button", { name: "Fit the run" }),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
});
