export interface CartItemSnapshot {
  productHandle: string;
  title: string;
  variant: string | null;
  quantity: number;
  unitPrice: string;
  currency: string;
  imageUrl: string | null;
}

export interface CartActivityPayload {
  cartId: string;
  sessionId: string;
  subscriptionId: string;
  items: CartItemSnapshot[];
}

export interface AbandonedCartEligibility {
  status: string;
  revision: number;
  orderCompleted: boolean;
  items: unknown[];
  sendAtMillis: number | null;
}

const MAX_CART_LINES = 100;
const MAX_STRING_LENGTH = 300;

const boundedString = (value: unknown, maximum = MAX_STRING_LENGTH): string | null =>
  typeof value === "string" && value.trim().length > 0 && value.length <= maximum
    ? value.trim()
    : null;

export const parseCartActivity = (value: unknown): CartActivityPayload | null => {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const cartId = boundedString(record.cartId, 512);
  const sessionId = boundedString(record.sessionId, 128);
  const subscriptionId = boundedString(record.subscriptionId, 128);
  if (!cartId || !sessionId || !subscriptionId || !Array.isArray(record.items)) return null;
  if (record.items.length > MAX_CART_LINES) return null;

  const items: CartItemSnapshot[] = [];
  for (const rawItem of record.items) {
    if (typeof rawItem !== "object" || rawItem === null) return null;
    const item = rawItem as Record<string, unknown>;
    const productHandle = boundedString(item.productHandle, 256);
    const title = boundedString(item.title);
    const unitPrice = boundedString(item.unitPrice, 64);
    const currency = boundedString(item.currency, 8);
    const variant =
      item.variant === null ? null : boundedString(item.variant, MAX_STRING_LENGTH);
    const imageUrl =
      item.imageUrl === null
        ? null
        : boundedString(item.imageUrl, 2048);
    if (
      !productHandle ||
      !title ||
      !unitPrice ||
      !currency ||
      (item.variant !== null && !variant) ||
      (item.imageUrl !== null && !imageUrl) ||
      typeof item.quantity !== "number" ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 999
    ) {
      return null;
    }

    items.push({ productHandle, title, variant, quantity: item.quantity, unitPrice, currency, imageUrl });
  }

  return { cartId, sessionId, subscriptionId, items };
};

export const normalizeShopifyCartToken = (cartId: string): string =>
  cartId
    .replace(/^gid:\/\/shopify\/Cart\//i, "")
    .split("?")[0]
    .trim();

export const isAbandonedCartEligible = (
  cart: AbandonedCartEligibility,
  requestedRevision: number,
  nowMillis: number,
): boolean =>
  cart.status === "pending" &&
  cart.revision === requestedRevision &&
  cart.orderCompleted !== true &&
  cart.items.length > 0 &&
  cart.sendAtMillis !== null &&
  cart.sendAtMillis <= nowMillis;

export const configuredAbandonedCartDelay = (value: string | undefined): number => {
  if (value === undefined || value.trim() === "") return 900;
  const seconds = Number(value);
  if (!Number.isInteger(seconds) || seconds < 60 || seconds > 2_592_000) {
    throw new Error("ABANDONED_CART_DELAY_SECONDS must be an integer from 60 to 2592000.");
  }
  return seconds;
};
