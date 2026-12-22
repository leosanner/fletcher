import assert from "node:assert/strict";
import { test } from "node:test";
import { cartTotal } from "../src/cart.js";

test("totals a cart by price and quantity", () => {
  const items = [
    { price: 3, quantity: 2 },
    { price: 5, quantity: 1 },
  ];

  assert.equal(cartTotal(items), 11);
});
