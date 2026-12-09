import { createHash, randomUUID } from "node:crypto";
import { getAppCheck } from "firebase-admin/app-check";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, Timestamp, getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { defineInt, defineString } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { onRequest } from "firebase-functions/v2/https";
import type { Request, Response } from "express";
import { onTaskDispatched } from "firebase-functions/v2/tasks";
import {
  configuredAbandonedCartDelay,
  isAbandonedCartEligible,
  normalizeShopifyCartToken,
  parseCartActivity,
} from "./domain.js";

const STOREFRONT_ORIGIN = defineString("STOREFRONT_ORIGIN", { default: "https://myrkls.com" });
const ABANDONED_CART_DELAY_SECONDS = defineInt("ABANDONED_CART_DELAY_SECONDS", { default: 900 });
const REGION = "us-central1";
const app = initializeApp();
const db = getFirestore(app);
const messaging = getMessaging(app);

const sha256 = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

const response = (
  res: Response,
  status: number,
  body: unknown,
  origin?: string,
): void => {
  if (origin && origin === STOREFRONT_ORIGIN.value()) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Vary", "Origin");
  }
  res.status(status).json(body);
};

const requestOriginAllowed = (origin: string | undefined): origin is string =>
  origin === STOREFRONT_ORIGIN.value();

const verifyAppCheck = async (req: Request): Promise<boolean> => {
  const token = req.get("X-Firebase-AppCheck");
  if (!token) return false;
  try {
    await getAppCheck(app).verifyToken(token);
    return true;
  } catch (error) {
    logger.warn("Firebase App Check rejected a notification request", { error });
    return false;
  }
};

const jsonBody = (body: unknown): Record<string, unknown> | null =>
  typeof body === "object" && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;

export const registerPushSubscription = onRequest({ region: REGION }, async (req, res) => {
  const origin = req.get("origin");
  if (req.method === "OPTIONS") {
    if (!requestOriginAllowed(origin)) return response(res, 403, { error: "Origin not allowed" });
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type, X-Firebase-AppCheck");
    res.set("Access-Control-Max-Age", "3600");
    res.set("Vary", "Origin");
    res.status(204).send("");
    return;
  }
  if (!requestOriginAllowed(origin)) return response(res, 403, { error: "Origin not allowed" });
  if (req.method !== "POST") return response(res, 405, { error: "Method not allowed" }, origin);
  if (!req.is("application/json")) return response(res, 415, { error: "JSON required" }, origin);
  if (!(await verifyAppCheck(req))) return response(res, 401, { error: "App Check token required" }, origin);

  const body = jsonBody(req.body);
  const token = typeof body?.token === "string" && body.token.length <= 4096 ? body.token : null;
  const sessionId = typeof body?.sessionId === "string" && body.sessionId.length <= 128
    ? body.sessionId
    : null;
  if (!token || !sessionId) return response(res, 400, { error: "Invalid subscription" }, origin);

  const subscriptionId = sha256(token);
  const subscriptionRef = db.collection("pushSubscriptions").doc(subscriptionId);
  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(subscriptionRef);
    transaction.set(subscriptionRef, {
      token,
      sessionId,
      active: true,
      abandonedCart: existing.exists ? existing.get("abandonedCart") !== false : true,
      permissionGranted: true,
      updatedAt: FieldValue.serverTimestamp(),
      ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    }, { merge: true });
  });

  return response(res, 200, { subscriptionId }, origin);
});

export const updateAbandonedCartPreference = onRequest({ region: REGION }, async (req, res) => {
  const origin = req.get("origin");
  if (req.method === "OPTIONS") {
    if (!requestOriginAllowed(origin)) return response(res, 403, { error: "Origin not allowed" });
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type, X-Firebase-AppCheck");
    res.set("Vary", "Origin");
    res.status(204).send("");
    return;
  }
  if (!requestOriginAllowed(origin)) return response(res, 403, { error: "Origin not allowed" });
  if (req.method !== "POST") return response(res, 405, { error: "Method not allowed" }, origin);
  if (!req.is("application/json")) return response(res, 415, { error: "JSON required" }, origin);
  if (!(await verifyAppCheck(req))) return response(res, 401, { error: "App Check token required" }, origin);
  const body = jsonBody(req.body);
  if (
    typeof body?.subscriptionId !== "string" ||
    typeof body.enabled !== "boolean" ||
    body.subscriptionId.length > 128
  ) {
    return response(res, 400, { error: "Invalid preference" }, origin);
  }

  const subscriptionRef = db.collection("pushSubscriptions").doc(body.subscriptionId);
  const subscription = await subscriptionRef.get();
  if (!subscription.exists || subscription.get("permissionGranted") !== true) {
    return response(res, 404, { error: "Push subscription not found" }, origin);
  }
  await subscriptionRef.update({
    abandonedCart: body.enabled,
    updatedAt: FieldValue.serverTimestamp(),
  });
  return response(res, 200, { success: true }, origin);
});

export const trackAbandonedCartActivity = onRequest({ region: REGION }, async (req, res) => {
  const origin = req.get("origin");
  if (req.method === "OPTIONS") {
    if (!requestOriginAllowed(origin)) return response(res, 403, { error: "Origin not allowed" });
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type, X-Firebase-AppCheck");
    res.set("Vary", "Origin");
    res.status(204).send("");
    return;
  }
  if (!requestOriginAllowed(origin)) return response(res, 403, { error: "Origin not allowed" });
  if (req.method !== "POST") return response(res, 405, { error: "Method not allowed" }, origin);
  if (!req.is("application/json")) return response(res, 415, { error: "JSON required" }, origin);
  if (!(await verifyAppCheck(req))) return response(res, 401, { error: "App Check token required" }, origin);

  const body = jsonBody(req.body);
  const event = body?.event;
  if (event === "clear") {
    const cartId = typeof body?.cartId === "string" ? body.cartId : null;
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId : null;
    if (!cartId || !sessionId) return response(res, 400, { error: "Invalid clear event" }, origin);
    const cartDocId = sha256(`${sessionId}:${cartId}`);
    await db.collection("abandonedCarts").doc(cartDocId).set({
      status: "recovered",
      items: [],
      revision: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
      recoveredAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    await db.collection("notificationLogs").add({
      cartDocId,
      event: "cart_cleared",
      status: "suppressed",
      createdAt: FieldValue.serverTimestamp(),
    });
    return response(res, 200, { status: "recovered" }, origin);
  }

  if (event !== "activity") return response(res, 400, { error: "Unknown event" }, origin);
  const cart = parseCartActivity(body);
  if (!cart || cart.items.length === 0) {
    return response(res, 400, { error: "Invalid or empty cart" }, origin);
  }

  const subscriptionRef = db.collection("pushSubscriptions").doc(cart.subscriptionId);
  const subscription = await subscriptionRef.get();
  if (
    !subscription.exists ||
    subscription.get("active") !== true ||
    subscription.get("permissionGranted") !== true ||
    subscription.get("abandonedCart") !== true ||
    subscription.get("sessionId") !== cart.sessionId
  ) {
    return response(res, 409, { error: "No active opted-in push subscription" }, origin);
  }

  const cartDocId = sha256(`${cart.sessionId}:${cart.cartId}`);
  const cartRef = db.collection("abandonedCarts").doc(cartDocId);
  const completedTokenRef = db.collection("completedCartTokens")
    .doc(sha256(normalizeShopifyCartToken(cart.cartId)));
  const now = Timestamp.now();
  const delaySeconds = configuredAbandonedCartDelay(String(ABANDONED_CART_DELAY_SECONDS.value()));
  const sendAt = Timestamp.fromMillis(now.toMillis() + delaySeconds * 1000);
  const scheduleState = await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(cartRef);
    const completedToken = await transaction.get(completedTokenRef);
    if (completedToken.exists || existing.get("orderCompleted") === true) {
      return { purchased: true as const, revision: Number(existing.get("revision")) || 0 };
    }
    const nextRevision = (Number(existing.get("revision")) || 0) + 1;
    transaction.set(cartRef, {
      cartId: cart.cartId,
      cartToken: normalizeShopifyCartToken(cart.cartId),
      sessionId: cart.sessionId,
      subscriptionId: cart.subscriptionId,
      items: cart.items,
      status: "pending",
      revision: nextRevision,
      orderCompleted: false,
      lastActivityAt: now,
      sendAt,
      updatedAt: FieldValue.serverTimestamp(),
      ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    }, { merge: true });
    return { purchased: false as const, revision: nextRevision };
  });
  if (scheduleState.purchased) {
    return response(res, 200, { status: "suppressed", reason: "order_completed" }, origin);
  }
  const revision = scheduleState.revision;
  const scheduleId = randomUUID();
  await db.collection("notificationLogs").doc(scheduleId).set({
    cartDocId,
    revision,
    event: "abandoned_cart_scheduled",
    status: "scheduled",
    sendAt,
    createdAt: FieldValue.serverTimestamp(),
  });

  try {
    await (await import("firebase-admin/functions")).getFunctions(app)
      .taskQueue("sendAbandonedCartNotification")
      .enqueue({ cartDocId, revision, scheduleId }, { scheduleDelaySeconds: delaySeconds });
  } catch (error) {
    await cartRef.set({ status: "schedule_failed", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await db.collection("notificationLogs").doc(scheduleId).set({
      status: "schedule_failed",
      error: error instanceof Error ? error.message.slice(0, 500) : "Task enqueue failed",
    }, { merge: true });
    logger.error("Unable to enqueue abandoned-cart task", { cartDocId, revision, error });
    return response(res, 503, { error: "Could not schedule notification" }, origin);
  }

  return response(res, 200, { status: "scheduled", revision, sendAt: sendAt.toDate().toISOString() }, origin);
});

interface AbandonedCartTask {
  cartDocId: string;
  revision: number;
  scheduleId: string;
}

export const sendAbandonedCartNotification = onTaskDispatched<AbandonedCartTask>(
  {
    region: REGION,
    retryConfig: { maxAttempts: 5, minBackoffSeconds: 60, maxBackoffSeconds: 600, maxDoublings: 3 },
    rateLimits: { maxConcurrentDispatches: 20 },
  },
  async (request) => {
    const { cartDocId, revision, scheduleId } = request.data;
    if (!cartDocId || !Number.isInteger(revision) || !scheduleId) {
      throw new Error("Invalid abandoned-cart task payload.");
    }

    const cartRef = db.collection("abandonedCarts").doc(cartDocId);
    const now = Timestamp.now();
    const claim = await db.runTransaction(async (transaction) => {
      const cartSnapshot = await transaction.get(cartRef);
      if (!cartSnapshot.exists) return null;
      const cart = cartSnapshot.data()!;
      if (
        cart.status === "processing" &&
        cart.processingUntil instanceof Timestamp &&
        cart.processingUntil.toMillis() > now.toMillis()
      ) {
        return { busy: true as const };
      }
      if (!Array.isArray(cart.items)) return null;
      if (
        !isAbandonedCartEligible(
          {
            status: cart.status === "processing" ? "pending" : String(cart.status),
            revision: Number(cart.revision),
            orderCompleted: cart.orderCompleted === true,
            items: cart.items,
            sendAtMillis: cart.sendAt instanceof Timestamp ? cart.sendAt.toMillis() : null,
          },
          revision,
          now.toMillis(),
        )
      ) {
        return null;
      }

      const subscriptionRef = db.collection("pushSubscriptions").doc(String(cart.subscriptionId));
      const subscriptionSnapshot = await transaction.get(subscriptionRef);
      if (
        !subscriptionSnapshot.exists ||
        subscriptionSnapshot.get("active") !== true ||
        subscriptionSnapshot.get("permissionGranted") !== true ||
        subscriptionSnapshot.get("abandonedCart") !== true ||
        subscriptionSnapshot.get("sessionId") !== cart.sessionId
      ) {
        transaction.update(cartRef, { status: "suppressed", updatedAt: FieldValue.serverTimestamp() });
        return { suppressed: true as const };
      }

      const processingUntil = Timestamp.fromMillis(now.toMillis() + 120_000);
      transaction.update(cartRef, {
        status: "processing",
        processingUntil,
        attempts: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        suppressed: false as const,
        token: String(subscriptionSnapshot.get("token")),
        subscriptionRef,
        cart,
      };
    });

    if (!claim) {
      await db.collection("notificationLogs").doc(scheduleId).set({
        status: "suppressed",
        suppressionReason: "cart_changed_empty_purchased_or_not_due",
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      return;
    }
    if ("busy" in claim) {
      throw new Error("Abandoned-cart notification is already being processed; retry later.");
    }
    if (claim.suppressed) {
      await db.collection("notificationLogs").doc(scheduleId).set({
        status: "suppressed",
        suppressionReason: "subscription_inactive_or_opted_out",
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      return;
    }

    const stillEligible = await db.runTransaction(async (transaction) => {
      const latestCart = await transaction.get(cartRef);
      if (!latestCart.exists) return false;
      const subscriptionRef = db.collection("pushSubscriptions").doc(String(claim.cart.subscriptionId));
      const latestSubscription = await transaction.get(subscriptionRef);
      const latest = latestCart.data()!;
      const eligible =
        latest.status === "processing" &&
        latest.revision === revision &&
        latest.orderCompleted !== true &&
        Array.isArray(latest.items) &&
        latest.items.length > 0 &&
        latestSubscription.exists &&
        latestSubscription.get("active") === true &&
        latestSubscription.get("abandonedCart") === true &&
        latestSubscription.get("permissionGranted") === true &&
        latestSubscription.get("sessionId") === latest.sessionId;
      if (!eligible && latest.revision === revision && latest.status === "processing") {
        transaction.update(cartRef, {
          status: "suppressed",
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      return eligible;
    });
    if (!stillEligible) {
      await db.collection("notificationLogs").doc(scheduleId).set({
        status: "suppressed",
        suppressionReason: "cart_or_subscription_changed_before_send",
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      return;
    }

    try {
      const recoveryUrl = `${STOREFRONT_ORIGIN.value()}/?cart-recovery=1`;
      const messageId = await messaging.send({
        token: claim.token,
        notification: {
          title: "You left something behind!",
          body: "Your favourite products are waiting in your cart. Complete your shopping now!",
        },
        data: {
          link: recoveryUrl,
          cartDocId,
          revision: String(revision),
        },
        webpush: { fcmOptions: { link: recoveryUrl } },
      });

      await db.runTransaction(async (transaction) => {
        const latest = await transaction.get(cartRef);
        if (latest.exists && latest.get("revision") === revision && latest.get("status") === "processing") {
          transaction.update(cartRef, {
            status: "sent",
            sentAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      });
      await db.collection("notificationLogs").doc(scheduleId).set({
        status: "sent",
        messageId,
        sentAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : "unknown";
      if (
        code.includes("registration-token-not-registered") ||
        code.includes("invalid-registration-token")
      ) {
        await claim.subscriptionRef.set({
          active: false,
          invalidatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        await cartRef.set({ status: "suppressed", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        await db.collection("notificationLogs").doc(scheduleId).set({
          status: "invalid_token",
          errorCode: code,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        return;
      }

      await cartRef.set({
        status: "pending",
        processingUntil: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      await db.collection("notificationLogs").doc(scheduleId).set({
        status: "retrying",
        errorCode: code,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      throw error;
    }
  },
);
