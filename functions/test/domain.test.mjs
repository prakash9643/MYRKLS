import assert from "node:assert/strict";
import test from "node:test";
import {
  configuredAbandonedCartDelay,
  isAbandonedCartEligible,
  normalizeShopifyCartToken,
  parseCartActivity,
} from "../lib/domain.js";

const validPayload = {
  cartId: "gid://shopify/Cart/cart-token?key=private",
  sessionId: "guest-session-id",
  subscriptionId: "hashed-subscription-id",
  items: [{
    productHandle: "incarnation",
    title: "Incarnation",
    variant: "30 mL",
    quantity: 2,
    unitPrice: "1200.00",
    currency: "INR",
    imageUrl: "https://cdn.shopify.com/product.jpg",
  }],
};

test("validates and retains a bounded cart snapshot", () => {
  assert.deepEqual(parseCartActivity(validPayload), {
    ...validPayload,
    cartId: validPayload.cartId,
  });
});

test("rejects malformed, empty, and oversized cart snapshots", () => {
  assert.equal(parseCartActivity({ ...validPayload, items: [] })?.items.length, 0);
  assert.equal(parseCartActivity({ ...validPayload, items: [{ ...validPayload.items[0], quantity: 0 }] }), null);
  assert.equal(parseCartActivity({ ...validPayload, items: new Array(101).fill(validPayload.items[0]) }), null);
  assert.equal(parseCartActivity({ ...validPayload, subscriptionId: "" }), null);
});

test("uses a 15-minute production delay and accepts a one-minute test delay", () => {
  assert.equal(configuredAbandonedCartDelay(undefined), 900);
  assert.equal(configuredAbandonedCartDelay("60"), 60);
  assert.throws(() => configuredAbandonedCartDelay("30"), /integer from 60/);
});

test("normalizes the Shopify GraphQL cart ID for order matching", () => {
  assert.equal(
    normalizeShopifyCartToken("gid://shopify/Cart/cart-token?key=private"),
    "cart-token",
  );
});

test("sends only the current, due, non-empty cart without a completed order", () => {
  const cart = {
    status: "pending",
    revision: 4,
    orderCompleted: false,
    items: [{ productHandle: "incarnation" }],
    sendAtMillis: 60_000,
  };
  assert.equal(isAbandonedCartEligible(cart, 4, 60_000), true);
  assert.equal(isAbandonedCartEligible(cart, 3, 60_000), false);
  assert.equal(isAbandonedCartEligible({ ...cart, orderCompleted: true }, 4, 60_000), false);
  assert.equal(isAbandonedCartEligible({ ...cart, items: [] }, 4, 60_000), false);
  assert.equal(isAbandonedCartEligible({ ...cart, status: "recovered" }, 4, 60_000), false);
  assert.equal(isAbandonedCartEligible({ ...cart, sendAtMillis: 61_000 }, 4, 60_000), false);
});
