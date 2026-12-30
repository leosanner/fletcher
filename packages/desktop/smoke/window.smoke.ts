// The functions passed to `page.evaluate` run in the page.
/// <reference lib="dom" />
import { expect } from "@playwright/test";
import { boxOf, hidden, openRepository, tabTo, test } from "./app";

test("the built app opens a window showing the first screen", async ({
  app,
  page,
}) => {
  await expect(
    page.getByRole("heading", { name: "Open a repository to start" }),
  ).toBeVisible();

  // A preload that fails to load leaves the page intact, and has already
  // failed by now, so reload the window while listening for it.
  const preloadErrors = await app.evaluate(async ({ BrowserWindow }) => {
    const { webContents } = BrowserWindow.getAllWindows()[0];
    const errors: string[] = [];
    webContents.on("preload-error", (_event, _path, error) => {
      errors.push(error.message);
    });
    await new Promise<void>((resolve) => {
      webContents.once("did-finish-load", () => resolve());
      webContents.reload();
    });
    return errors;
  });
  expect(preloadErrors).toEqual([]);
});

test("the first screen shows the sign-in state as example data", async ({
  page,
}) => {
  const accounts = page.getByRole("list", { name: "Accounts" });
  await expect(accounts.getByRole("listitem")).toHaveText([
    "ClaudeSigned in",
    "GitHubSigned in",
    "CodexRun codex login to use it",
  ]);
  await expect(page.getByText("Example data")).toBeVisible();
});

test("opening a repository lists the example runs and what they are doing", async ({
  page,
}) => {
  await openRepository(page);

  const acme = page.getByRole("list", { name: "acme-store" });
  await expect(acme.getByRole("button")).toHaveText([
    "User invitesWaiting for you",
    "Export to CSVRunning",
  ]);
  const landing = page.getByRole("list", { name: "landing-site" });
  await expect(landing.getByRole("button")).toHaveText([
    "New pricing pageWaiting for you",
    "Contact formWaiting for you",
  ]);
  await expect(
    page.getByRole("button", { name: /User invites/ }),
  ).toHaveAttribute("aria-current", "true");
  const topBar = page.getByRole("banner");
  await expect(
    topBar.getByRole("heading", { name: "User invites" }),
  ).toBeVisible();
  await expect(topBar).toContainText("feat/user-invites");
  await expect(topBar).toContainText("41m");
  await expect(topBar).toContainText("1 waiting for you");
  await expect(topBar).toContainText("Example data");
});

test("choosing a run in the sidebar switches to it", async ({ page }) => {
  await openRepository(page);
  await page.getByRole("button", { name: /Export to CSV/ }).click();

  const topBar = page.getByRole("banner");
  await expect(
    topBar.getByRole("heading", { name: "Export to CSV" }),
  ).toBeVisible();
  await expect(topBar).not.toContainText("waiting for you");
});

test("the sidebar says what a run is doing with an icon and a word", async ({
  page,
}) => {
  await openRepository(page);
  for (const [name, word] of [
    ["User invites", "Waiting for you"],
    ["Export to CSV", "Running"],
  ]) {
    const run = page.getByRole("button", { name: new RegExp(name) });
    await expect(run.locator("img")).toBeVisible();
    // The word is there to be read, not only by a screen reader.
    expect((await boxOf(run.getByText(word))).width).toBeGreaterThan(20);
  }
});

test("the sidebar collapses and opens again", async ({ page }) => {
  await openRepository(page);
  const runs = page.getByRole("navigation", { name: "Runs" });

  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(runs).toBeHidden();
  // What the runs are doing stays in sight.
  const doing = page.getByRole("list", { name: "What the runs are doing" });
  await expect(doing.getByRole("listitem")).toHaveText([
    "Waiting for you",
    "Running",
  ]);
  for (const item of await doing.getByRole("listitem").all()) {
    await expect(item.locator("img")).toBeVisible();
    await expect(item).toBeInViewport({ ratio: 1 });
  }

  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(runs).toBeVisible();
});

test("the keyboard reaches every action, with a visible focus", async ({
  page,
}) => {
  await page.getByRole("heading").waitFor();
  await tabTo(page, /^Open repository$/);
  await tabTo(page, /^Open repository$/);
  await page.keyboard.press("Enter");

  // The focus is on the canvas, the button having gone with its screen.
  await page.getByRole("button", { name: "Collapse sidebar" }).focus();
  await tabTo(page, /^User invites/);
  await tabTo(page, /^Export to CSV/);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Export to CSV" }),
  ).toBeVisible();
  await tabTo(page, /^New pricing page/);
  await tabTo(page, /^Contact form/);
  await tabTo(page, /^New run$/);
  await tabTo(page, /^Open repository$/);
});

test("opening the project by keyboard leaves the focus on the canvas", async ({
  page,
}) => {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Open repository" })
    .focus();
  await page.keyboard.press("Enter");
  // The button is gone with its screen.
  const canvas = page.getByRole("region", { name: "Canvas" });
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveCSS("outline-style", "solid");
});

test("the typefaces load from the app itself", async ({ app, page }) => {
  // Without a network, only what was bundled can load.
  await app.evaluate(({ session }) => {
    session.defaultSession.enableNetworkEmulation({ offline: true });
  });
  await page.reload();
  await page.getByRole("heading").waitFor();

  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((face) => face.status === "loaded")
      .map((face) => `${face.family.replaceAll('"', "")} ${face.weight}`);
  });
  expect(loaded).toEqual(
    expect.arrayContaining([
      "IBM Plex Sans 400",
      "IBM Plex Sans 500",
      "IBM Plex Sans 600",
      "IBM Plex Mono 400",
    ]),
  );
});

test("the window opens at the size of the design", async ({ app, page }) => {
  await page.getByRole("heading").waitFor();
  const size = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].getContentSize(),
  );
  expect(size).toEqual([1440, 900]);
});

test("the screens stay usable at 1200 by 800", async ({ app, page }) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const open = page
    .getByRole("main")
    .getByRole("button", { name: "Open repository" });
  await expect(open).toBeInViewport({ ratio: 1 });
  await open.click();

  for (const control of [
    page.getByRole("button", { name: /Contact form/ }),
    page.getByRole("button", { name: "Open repository" }),
    page.getByRole("banner").getByText("1 waiting for you"),
  ]) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
});

test("a test run keeps the window out of the way", async ({ app, page }) => {
  test.skip(!hidden, "CI shows the window on its virtual screen");
  await page.getByRole("heading").waitFor();
  const state = await app.evaluate(({ app, BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    return {
      visible: window.isVisible(),
      focused: window.isFocused(),
      dockIcon: app.dock?.isVisible() ?? false,
    };
  });
  expect(state).toEqual({ visible: false, focused: false, dockIcon: false });

  // Animation frames keep coming although nothing is on the screen.
  const elapsed = await page.evaluate(async () => {
    const start = performance.now();
    for (let frame = 0; frame < 30; frame++) {
      await new Promise(requestAnimationFrame);
    }
    return performance.now() - start;
  });
  expect(elapsed).toBeLessThan(2000);
});
