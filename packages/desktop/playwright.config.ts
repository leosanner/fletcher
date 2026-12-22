import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "smoke",
  // Vitest picks up `*.test.ts` and `*.spec.ts`, so these need their own suffix.
  testMatch: "*.smoke.ts",
});
