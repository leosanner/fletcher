import { join } from "node:path";
import { _electron, expect, test } from "@playwright/test";

test("the built app opens a window showing the React page", async () => {
  // Set, it would make the app load a dev server instead of the built page.
  delete process.env.ELECTRON_RENDERER_URL;
  const app = await _electron.launch({
    args: [join(import.meta.dirname, "..")],
  });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole("heading", { name: "Fletcher" })).toBeVisible();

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
  } finally {
    await app.close();
  }
});
