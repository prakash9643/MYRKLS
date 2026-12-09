import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { prisma } from "../db.server";

const allowedMethods = ["POST", "DELETE", "OPTIONS"];
const allowedRequestHeaders = new Set(["content-type"]);

interface CorsResponse {
  allowedOrigin: boolean;
  headers: Headers;
}

const getCorsResponse = (request: Request): CorsResponse => {
  const origin = request.headers.get("Origin");
  const configuredOrigins =
    process.env.NOTIFICATION_ALLOWED_ORIGINS?.trim() ||
    process.env.NOTIFICATION_ALLOWED_ORIGIN?.trim() ||
    "https://myrkls.com";
  const allowedOrigins = new Set(
    configuredOrigins
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );

  if (process.env.NODE_ENV !== "production") {
    allowedOrigins.add("http://127.0.0.1:5173");
    allowedOrigins.add("http://localhost:5173");
  }

  const allowedOrigin = !origin || allowedOrigins.has(origin);
  const headers = new Headers({ Vary: "Origin" });
  if (origin && allowedOrigin) {
    headers.set("Access-Control-Allow-Origin", origin);
  }
  return { allowedOrigin, headers };
};

const json = (
  body: unknown,
  status: number,
  headers: Headers,
): Response => {
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(body), { status, headers });
};

const handlePreflight = (request: Request): Response => {
  const cors = getCorsResponse(request);
  cors.headers.set(
    "Vary",
    "Origin, Access-Control-Request-Method, Access-Control-Request-Headers",
  );

  if (!request.headers.get("Origin") || !cors.allowedOrigin) {
    return json({ error: "Origin not allowed" }, 403, cors.headers);
  }

  const requestedMethod = request.headers
    .get("Access-Control-Request-Method")
    ?.toUpperCase();
  if (!requestedMethod || !allowedMethods.includes(requestedMethod)) {
    return json({ error: "Method not allowed" }, 405, cors.headers);
  }

  const requestedHeaders = (request.headers.get("Access-Control-Request-Headers") ?? "")
    .split(",")
    .map((header) => header.trim().toLowerCase())
    .filter(Boolean);
  if (requestedHeaders.some((header) => !allowedRequestHeaders.has(header))) {
    return json({ error: "Request headers not allowed" }, 400, cors.headers);
  }

  cors.headers.set("Access-Control-Allow-Methods", allowedMethods.join(", "));
  cors.headers.set("Access-Control-Allow-Headers", "Content-Type");
  cors.headers.set("Access-Control-Max-Age", "600");
  return new Response(null, { status: 204, headers: cors.headers });
};

export async function loader({ request }: LoaderFunctionArgs) {
  if (request.method === "OPTIONS") return handlePreflight(request);

  const cors = getCorsResponse(request);
  return json({ error: "Method not allowed" }, 405, cors.headers);
}

export async function action({ request }: ActionFunctionArgs) {
  if (request.method === "OPTIONS") return handlePreflight(request);

  const cors = getCorsResponse(request);
  if (!cors.allowedOrigin) {
    return json({ error: "Origin not allowed" }, 403, cors.headers);
  }
  if (request.method !== "POST" && request.method !== "DELETE") {
    return json({ error: "Method not allowed" }, 405, cors.headers);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400, cors.headers);
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return json({ error: "Invalid request body" }, 400, cors.headers);
  }

  const body = payload as {
    token?: unknown;
    platform?: unknown;
    anonymousId?: unknown;
    preferences?: unknown;
  };
  if (
    typeof body.token !== "string" ||
    body.token.trim().length === 0 ||
    body.token.length > 4096
  ) {
    return json({ error: "A valid push token is required" }, 400, cors.headers);
  }

  const preferences =
    typeof body.preferences === "object" &&
    body.preferences !== null &&
    !Array.isArray(body.preferences)
      ? body.preferences as { transactional?: unknown; marketing?: unknown }
      : {};
  if (
    (preferences.transactional !== undefined &&
      typeof preferences.transactional !== "boolean") ||
    (preferences.marketing !== undefined &&
      typeof preferences.marketing !== "boolean")
  ) {
    return json({ error: "Invalid notification preferences" }, 400, cors.headers);
  }

  const token = body.token.trim();
  try {
    if (request.method === "DELETE") {
      await prisma.pushSubscription.updateMany({
        where: { token },
        data: { active: false },
      });
      return json({ success: true }, 200, cors.headers);
    }

    const subscription = await prisma.pushSubscription.upsert({
      where: { token },
      create: {
        token,
        platform: body.platform === "web" ? "web" : "unknown",
        anonymousId: typeof body.anonymousId === "string" ? body.anonymousId : null,
        transactional: preferences.transactional ?? true,
        marketing: preferences.marketing ?? true,
      },
      update: {
        platform: body.platform === "web" ? "web" : "unknown",
        anonymousId: typeof body.anonymousId === "string" ? body.anonymousId : null,
        transactional: preferences.transactional ?? true,
        marketing: preferences.marketing ?? true,
        active: true,
      },
    });

    return json({ success: true, id: subscription.id }, 200, cors.headers);
  } catch (error) {
    console.error("Push subscription persistence failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return json({ error: "Subscription could not be saved" }, 500, cors.headers);
  }
}
