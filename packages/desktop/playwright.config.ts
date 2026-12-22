import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // Vitest picks up `*.test.ts` and `*.spec.ts`, so these need their own suffix.
  testMatch: "*.e2e.ts",
});
