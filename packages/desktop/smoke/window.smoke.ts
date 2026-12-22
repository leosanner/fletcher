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
  } finally {
    await app.close();
  }
});
