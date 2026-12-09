import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getMessaging, type MulticastMessage } from "firebase-admin/messaging";
import { createHash } from "node:crypto";

const getFirebaseApp = () => {
  if (getApps().length > 0) return getApps()[0];

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (projectId && clientEmail && privateKey) {
    return initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    });
  }

  return initializeApp({ credential: applicationDefault() });
};

const normalizeCartToken = (cartToken: string): string =>
  cartToken.replace(/^gid:\/\/shopify\/Cart\//i, "").split("?")[0].trim();

export const suppressAbandonedCartsForOrder = async (
  cartToken: string | null | undefined,
  orderId: string | number,
): Promise<void> => {
  if (!cartToken) return;
  const normalizedToken = normalizeCartToken(cartToken);
  if (!normalizedToken) return;

  const db = getFirestore(getFirebaseApp());
  const purchaseMarkerRef = db.collection("completedCartTokens")
    .doc(createHash("sha256").update(normalizedToken).digest("hex"));
  const matchingCarts = await db
    .collection("abandonedCarts")
    .where("cartToken", "==", normalizedToken)
    .get();
  const activeCarts = matchingCarts.docs.filter((cart) => cart.get("orderCompleted") !== true);

  const batch = db.batch();
  batch.set(purchaseMarkerRef, {
    cartToken: normalizedToken,
    orderId: String(orderId),
    completedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  for (const cart of activeCarts) {
    batch.update(cart.ref, {
      status: "purchased",
      orderCompleted: true,
      orderId: String(orderId),
      revision: FieldValue.increment(1),
      orderCompletedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    batch.set(db.collection("notificationLogs").doc(), {
      cartDocId: cart.id,
      event: "order_completed",
      status: "suppressed",
      orderId: String(orderId),
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  await batch.commit();
};

export const sendPushToTokens = async (
  tokens: string[],
  message: Omit<MulticastMessage, "tokens">,
): Promise<{ successCount: number; failureTokens: string[] }> => {
  if (tokens.length === 0) return { successCount: 0, failureTokens: [] };
  const result = await getMessaging(getFirebaseApp()).sendEachForMulticast({
    ...message,
    tokens,
  });
  return {
    successCount: result.successCount,
    failureTokens: result.responses
      .map((response, index) => (!response.success ? tokens[index] : null))
      .filter((token): token is string => Boolean(token)),
  };
};
