import { join } from "node:path";
import {
  _electron,
  test as base,
  type ElectronApplication,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";

/**
 * A test run must not interrupt anyone, so the window is never shown. CI has
 * only a virtual screen, and there a hidden window makes Linux tests time out.
 */
export const hidden = !process.env.CI;

/** The built app, launched afresh for each test, and its window's page. */
export const test = base.extend<{ app: ElectronApplication }>({
  // Playwright reads the fixtures a fixture needs from this pattern: none here.
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires it.
  app: async ({}, use) => {
    // Set, it would make the app load a dev server instead of the built page.
    delete process.env.ELECTRON_RENDERER_URL;
    const app = await _electron.launch({
      args: [join(import.meta.dirname, "..")],
      env: {
        ...process.env,
        FLETCHER_HIDDEN_WINDOW: hidden ? "1" : "0",
      } as Record<string, string>,
    });
    await use(app);
    await app.close();
  },
  page: async ({ app }, use) => {
    await use(await app.firstWindow());
  },
});

/** Opens the example project from the first screen. */
export const openRepository = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("button", { name: "Open repository" })
    .click();

/** Opens the example project, which shows its first run. */
export async function openRun(page: Page) {
  await openRepository(page);
  return {
    canvas: page.getByRole("region", { name: "Canvas" }),
    details: page.getByRole("complementary", { name: "Details" }),
  };
}

/** Starts a run of an idea in the open project. */
export async function startNewRun(page: Page, idea = "Invites.") {
  await page.getByRole("button", { name: "New run" }).click();
  await page.getByRole("textbox", { name: "Your idea" }).fill(idea);
  await page.getByRole("button", { name: "Start with questions" }).click();
}

/** From the first screen to the PRD of a new run, waiting for approval. */
export async function reachPrd(page: Page) {
  const run = await openRun(page);
  await startNewRun(page);
  const send = page.getByRole("button", { name: "Accept the rest and send" });
  await send.click();
  await send.click();
  await expect(run.details).toContainText("Approve the PRD?");
  return run;
}

/** From the first screen to the ticket map of a new run, to be approved. */
export async function reachMap(page: Page) {
  const run = await reachPrd(page);
  await run.details.getByRole("button", { name: "Approve" }).click();
  await expect(run.details).toContainText("Start with this map?");
  return run;
}

/** Far enough for both of a new run's permission requests to be raised. */
export const untilAsked = 41_000;

/** Allows both of them, once they are raised. */
export async function allowRequests(page: Page, details: Locator) {
  for (const number of [52, 53]) {
    await page
      .getByRole("button", { name: `Details of #${number}`, exact: true })
      .click();
    await details.getByRole("button", { name: "Allow" }).click();
  }
}

/** What says how much of the run waits for the developer, and leads there. */
export const waitingCounter = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /waiting for you$/ });

/** Nothing of the details hides to the side. */
export async function expectNoOverflow(details: Locator) {
  const overflow = await details
    .locator("> div")
    .evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBe(0);
}

/** Where something is on the screen. */
export const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) throw new Error("It is not on the screen");
  return box;
};

/** Tabs on, to what has this accessible name and shows that it has the focus. */
export async function tabTo(page: Page, name: string | RegExp) {
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus");
  await expect(focused).toHaveAccessibleName(name);
  await expect(focused).toHaveCSS("outline-style", "solid");
}
