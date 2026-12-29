import { join } from "node:path";
import {
  _electron,
  test as base,
  type ElectronApplication,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";

/** The built app, launched afresh for each test, and its window's page. */
export const test = base.extend<{ app: ElectronApplication }>({
  // Playwright reads the fixtures a fixture needs from this pattern: none here.
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires it.
  app: async ({}, use) => {
    // Set, it would make the app load a dev server instead of the built page.
    delete process.env.ELECTRON_RENDERER_URL;
    const app = await _electron.launch({
      args: [join(import.meta.dirname, "..")],
      // The window is never shown: a test run must not interrupt anyone.
      env: { ...process.env, FLETCHER_HIDDEN_WINDOW: "1" } as Record<
        string,
        string
      >,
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
