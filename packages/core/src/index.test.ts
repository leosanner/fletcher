import { productName } from "@fletcher/core";
import { expect, test } from "vitest";

test("the core package exposes the product name", () => {
  expect(productName).toBe("Fletcher");
});
