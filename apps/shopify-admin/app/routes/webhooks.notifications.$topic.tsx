import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { prisma } from "../db.server";
import {
  sendPushToTokens,
  suppressAbandonedCartsForOrder,
} from "../services/notifications.server";
import { enqueueShopifyOrderForShipping } from "../services/order-shipping.server";

const notificationCopy: Record<string, { title: string; body: string }> = {
  "orders_create": {
    title: "Order confirmed",
    body: "Your MYRKLS order has been confirmed.",
  },
  "orders_fulfilled": {
    title: "Order shipped",
    body: "Your MYRKLS order is on its way.",
  },
  "refunds_create": {
    title: "Refund processed",
    body: "Your MYRKLS refund has been processed.",
  },
};

export async function action({ request, params }: ActionFunctionArgs) {
  const { payload, topic, shop, admin } = await authenticate.webhook(request);
  const webhookId = request.headers.get("x-shopify-webhook-id");
  const topicKey = params.topic ?? topic?.replace("/", "_");
  const copy = notificationCopy[topicKey];
  if (!shop || !copy) {
    return new Response(null, { status: 200 });
  }

  if (topicKey === "orders_create") {
    const order = payload as {
      id?: string | number;
      cart_token?: string | null;
      cancelled_at?: string | null;
    };
    if (order.cancelled_at) return new Response(null, { status: 200 });
    if (order.id !== undefined) {
      await suppressAbandonedCartsForOrder(order.cart_token, order.id);
    }
    await enqueueShopifyOrderForShipping({
      shop,
      webhookId,
      payload,
    });
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { active: true, transactional: true },
  });
  const tokens = subscriptions.map((subscription) => subscription.token);
  const result = await sendPushToTokens(tokens, {
    notification: copy,
    webpush: {
      fcmOptions: { link: "/account" },
    },
  });

  await prisma.pushDeliveryLog.create({
    data: {
      type: "transactional",
      topic: topic ?? topicKey,
      webhookId: webhookId ?? undefined,
      status: result.failureTokens.length === 0 ? "sent" : "partial",
    },
  });

  if (result.failureTokens.length > 0) {
    await prisma.pushSubscription.updateMany({
      where: { token: { in: result.failureTokens } },
      data: { active: false },
    });
  }

  return new Response(null, { status: 200 });
}
