import { expect, type Page } from "@playwright/test";
import { openRun, tabTo, test } from "./app";

/**
 * The map of a new run, waiting for approval. The invented agent works only when
 * the test lets time pass.
 */
async function reachMap(page: Page) {
  await page.clock.install();
  const run = await openRun(page);
  await page.getByRole("button", { name: "New run" }).click();
  await page.getByRole("textbox", { name: "Your idea" }).fill("Invites.");
  await page.getByRole("button", { name: "Start with questions" }).click();
  const send = page.getByRole("button", { name: "Accept the rest and send" });
  await send.click();
  await send.click();
  await run.details.getByRole("button", { name: "Approve" }).click();
  await expect(run.details).toContainText("Start with this map?");
  await page.clock.pauseAt(Date.now() + 60_000);
  return run;
}

async function start(page: Page) {
  const run = await reachMap(page);
  await run.details.getByRole("button", { name: "Approve and start" }).click();
  const ticket = (number: number) =>
    run.canvas.getByRole("article", { name: new RegExp(`^#${number} `) });
  return { ...run, ticket, counter: counterOf(page) };
}

const counterOf = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /waiting for you$/ });

/** Far enough for both of a new run's permission requests to be raised. */
const untilAsked = 41_000;

test("tickets start when their blockers are done and are judged", async ({
  page,
}) => {
  const { canvas, ticket, counter } = await start(page);
  await expect(ticket(51)).toContainText("Running");
  await expect(ticket(52)).toContainText("Blocked");

  await page.clock.runFor(30_000);
  await expect(ticket(51)).toContainText("Done");
  await expect(ticket(52)).toContainText("Running");
  await expect(ticket(53)).toContainText("Running");
  await expect(ticket(55)).toContainText("Blocked");
  await expect(
    canvas.getByRole("group", { name: "Orchestrator" }),
  ).toContainText("Accepted #51");
  await expect(counter).toBeHidden();
});

test("a permission request is allowed, and the session says so", async ({
  page,
}) => {
  const { details, ticket, counter } = await start(page);
  await page.clock.runFor(untilAsked);
  await expect(counter).toHaveText("2 waiting for you");
  await counter.click();
  await expect(page.getByRole("menuitem")).toHaveText([
    "#52 Send the invite email · Permission request",
    "#53 Accept invite page · Permission request",
  ]);
  await page.getByRole("menuitem", { name: /^#53 / }).click();

  const request = details.getByRole("region", { name: "Permission request" });
  await expect(request).toContainText(
    "Claude wants to write a file outside this ticket’s worktree.",
  );
  await expect(request).toContainText("~/shared/emails/invite.html");
  await request.getByRole("button", { name: "Allow" }).click();
  await expect(request).toBeHidden();
  await expect(ticket(53)).toContainText("Running");
  await expect(counter).toHaveText("1 waiting for you");

  await details.getByRole("tab", { name: "Session" }).click();
  await expect(request).toContainText("You allowed it");
  await expect(request).toContainText("~/shared/emails/invite.html");

  await page.clock.runFor(30_000);
  await expect(ticket(53)).toContainText("Done");
});

test("a permission request is denied, and the ticket goes on", async ({
  page,
}) => {
  const { details, ticket, counter } = await start(page);
  await page.clock.runFor(untilAsked);
  await counter.click();
  await page.getByRole("menuitem", { name: /^#52 / }).click();
  await details.getByRole("button", { name: "Deny" }).click();
  await expect(ticket(52)).toContainText("Running");
  await details.getByRole("tab", { name: "Session" }).click();
  await expect(
    details.getByRole("region", { name: "Permission request" }),
  ).toContainText("You denied it");
  await page.clock.runFor(30_000);
  await expect(ticket(52)).toContainText("Done");
});

test("a session waits with its permission request, and then goes on", async ({
  page,
}) => {
  const { details } = await start(page);
  // #52 has just started, and asks six seconds in.
  await page.clock.runFor(30_000);
  await page.getByRole("button", { name: "Details of #52" }).click();
  await details.getByRole("tab", { name: "Session" }).click();
  const entries = details
    .getByRole("list", { name: "Session entries" })
    .getByRole("listitem");
  await page.clock.runFor(6000);
  const request = details.getByRole("region", { name: "Permission request" });
  await expect(request).toContainText("Waiting for you");
  await expect(entries).toHaveCount(3);
  // The recording has more, which would have arrived by now.
  await page.clock.runFor(10_000);
  await expect(entries).toHaveCount(3);

  await details.getByRole("tab", { name: "Result" }).click();
  await details.getByRole("button", { name: "Allow" }).click();
  await details.getByRole("tab", { name: "Session" }).click();
  await expect(entries).toHaveCount(3);
  await page.clock.runFor(2000);
  await expect(entries).toHaveCount(4);
});

test("no more tickets run at once than chosen", async ({ page }) => {
  const { canvas, details } = await reachMap(page);
  await details.getByRole("combobox", { name: "Running at once" }).click();
  await page.getByRole("option", { name: "1 at most" }).click();
  await details.getByRole("button", { name: "Approve and start" }).click();
  await page.clock.runFor(45_000);

  // #52 waits for its permission, and keeps its place.
  await expect(canvas.getByRole("article")).toContainText([
    "Done",
    "Waiting for you",
    "Blocked",
    "Blocked",
    "Blocked",
  ]);
});

test("the sidebar shows a run that waits while another is open", async ({
  page,
}) => {
  await start(page);
  const runs = page.getByRole("navigation", { name: "Runs" });
  const invites = runs.getByRole("button", { name: /Invites/ }).last();
  await page.getByRole("button", { name: /Export to CSV/ }).click();
  await expect(invites).not.toHaveAccessibleName(/Waiting for you/);
  await page.clock.runFor(untilAsked);
  await expect(invites).toHaveAccessibleName(/Waiting for you/);
});

test("the counter leads to the one ticket that waits", async ({ page }) => {
  const { details } = await openRun(page);
  await counterOf(page).click();
  await expect(details.getByRole("heading", { level: 2 })).toHaveText(
    "Accept invite page",
  );
  await expect(details.getByRole("heading", { level: 2 })).toBeFocused();
  await details.getByRole("button", { name: "Allow" }).click();
  await expect(counterOf(page)).toBeHidden();
});

test("a request is found and answered by keyboard", async ({ page }) => {
  const { details } = await start(page);
  await page.clock.runFor(untilAsked);
  // The list moves its focus on a timer. Nothing is running, so time changes
  // nothing else.
  await page.clock.resume();
  const focused = page.locator(":focus");
  const title = details.getByRole("heading", { level: 2 });

  await counterOf(page).focus();
  await page.keyboard.press("Enter");
  await expect(focused).toHaveAccessibleName(/^#52 /);
  await page.keyboard.press("ArrowDown");
  await expect(focused).toHaveAccessibleName(/^#53 /);
  // Esc closes the list, and not the details.
  await page.keyboard.press("Escape");
  await expect(counterOf(page)).toBeFocused();
  await expect(counterOf(page)).toHaveCSS("outline-style", "solid");
  await expect(details).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(focused).toHaveAccessibleName(/^#52 /);
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Send the invite email");
  await expect(title).toBeFocused();

  await details.getByRole("tab", { name: "Result" }).focus();
  await tabTo(page, "Result");
  await tabTo(page, "Allow");
  await tabTo(page, "Deny");
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
});

test("a permission request fits a window of 1200 by 800", async ({
  app,
  page,
}) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const { details } = await openRun(page);
  await counterOf(page).click();
  for (const name of ["Allow", "Deny"]) {
    await expect(details.getByRole("button", { name })).toBeInViewport({
      ratio: 1,
    });
  }
  const overflow = await details
    .locator("> div")
    .evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBe(0);
  await expect(page.getByRole("article", { name: /^#15 / })).toBeInViewport({
    ratio: 1,
  });
});

test("the counter keeps the focus as more comes to wait", async ({ page }) => {
  await start(page);
  // The first request is in, and the second is not.
  await page.clock.runFor(37_000);
  await counterOf(page).focus();
  await expect(counterOf(page)).toHaveText("1 waiting for you");
  await page.clock.runFor(4000);
  await expect(counterOf(page)).toHaveText("2 waiting for you");
  await expect(counterOf(page)).toBeFocused();
});

test("jumping brings an already open ticket back into view", async ({
  page,
}) => {
  const { canvas, details } = await openRun(page);
  const ticket = canvas.getByRole("article", { name: /^#15 / });
  await counterOf(page).click();
  await expect(details).toContainText("Permission request");
  // Jumping moves the focus there, which has to happen before it is moved on.
  await expect(details.getByRole("heading", { level: 2 })).toBeFocused();
  await canvas.focus();
  // As many presses as it takes: the view may still be settling.
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    await expect(ticket).not.toBeInViewport({ timeout: 100 });
  }).toPass();
  await counterOf(page).click();
  await expect(ticket).toBeInViewport({ ratio: 1 });
});
