import { expect, type Page } from "@playwright/test";
import { openRun, test } from "./app";

/** Opens the session of a ticket, with time standing still from then on. */
async function openSession(page: Page, ticket: string, run?: RegExp) {
  await page.clock.install();
  const { details } = await openRun(page);
  if (run) await page.getByRole("button", { name: run }).click();
  await page
    .getByRole("button", { name: `Details of ${ticket}`, exact: true })
    .click();
  await page.clock.pauseAt(Date.now() + 60_000);
  await details.getByRole("tab", { name: "Session" }).click();
  return {
    details,
    session: details.getByRole("region", { name: "Session" }),
    entries: details
      .getByRole("list", { name: "Session entries" })
      .getByRole("listitem"),
  };
}

test("a running session appears at the pace it was recorded", async ({
  page,
}) => {
  const { details, session, entries } = await openSession(page, "#14");
  await expect(details).toContainText("#14Claude · Sonnet");
  await expect(entries).toHaveCount(0);

  // The subagent is called 2.4 seconds in; the message about it starts 11.9 in.
  await page.clock.runFor(3000);
  await expect(entries).toHaveText(["SubagentRead cart code and tests"]);
  await page.clock.runFor(9000);
  await expect(entries).toHaveCount(2);
  await expect(session).toContainText("The subagent reports that");
  await expect(details).toContainText("TokensAfter this turn");
});

test("a session goes on while it is not looked at", async ({ page }) => {
  const { details, entries } = await openSession(page, "#14");
  await details.getByRole("tab", { name: "Result" }).click();
  await page.clock.runFor(20_000);
  await details.getByRole("tab", { name: "Session" }).click();
  await expect(entries).toHaveCount(2);
});

test("a finished session is all there, each kind of thing its own way", async ({
  page,
}) => {
  const { details, entries } = await openSession(page, "#13");
  await expect(entries).toHaveCount(4);
  await expect(entries.nth(0)).toContainText("Ran, and it failedgit ls-files");
  await expect(entries.nth(2)).toContainText("pass 1");
  await expect(entries.nth(3)).toContainText("I fixed the bug");
  await expect(entries.nth(3)).toHaveAttribute("data-kind", "message");
  await expect(details).toContainText("Tokens48,210");
});

test("a Codex session reads in the same view", async ({ page }) => {
  const { details, entries } = await openSession(page, "#21", /Export to CSV/);
  await expect(details).toContainText("#21Codex · gpt-6.2-sol");
  await expect(entries).toHaveCount(3);
  await expect(entries.nth(1)).toHaveText(
    "SubagentCodex does not say what it was asked to do.",
  );
  await expect(details).toContainText("TokensNot reported");
});

test("a session that ended with an error shows the provider's message", async ({
  page,
}) => {
  const { entries } = await openSession(page, "#41", /Contact form/);
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("The session ended with an error");
  await expect(entries).toContainText("fletcher-no-such-model");
});

test("a ticket that has not started has no session", async ({ page }) => {
  await openRun(page);
  await page.getByRole("button", { name: "Details of #16" }).click();
  await page.getByRole("tab", { name: "Session" }).click();
  await expect(page.getByRole("tabpanel")).toHaveText(
    "No session to show yet.",
  );
});

test("at 1200 by 800 a long session scrolls by keyboard, above its tokens", async ({
  app,
  page,
}) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const { details, session } = await openSession(page, "#13");
  await page.clock.resume();
  const scrolled = () => session.evaluate((element) => element.scrollTop);
  // It opens at its end.
  await expect.poll(scrolled).toBeGreaterThan(0);
  const atEnd = await scrolled();

  await details.getByRole("tab", { name: "Session" }).focus();
  await page.keyboard.press("Tab");
  await expect(session).toBeFocused();
  await expect(session).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Home");
  await expect.poll(scrolled).toBeLessThan(atEnd);
  await expect(details.getByText("48,210")).toBeInViewport({ ratio: 1 });
  await expect(details.getByRole("button", { name: "Close" })).toBeInViewport({
    ratio: 1,
  });
});
