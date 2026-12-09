import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";

const mocks = vi.hoisted(() => ({
  pushSubscription: {
    updateMany: vi.fn(),
    upsert: vi.fn(),
  },
}));

vi.mock("../db.server", () => ({
  prisma: { pushSubscription: mocks.pushSubscription },
}));

import { action, loader } from "./api.notifications.subscriptions";

const loaderArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  params: {},
  context: {},
  url: new URL(request.url),
  pattern: "/api/notifications/subscriptions",
});

const actionArgs = (request: Request): ActionFunctionArgs => ({
  ...loaderArgs(request),
});

const origin = "https://myrkls.com";
const endpoint = "https://myrkls-admin.vercel.app/api/notifications/subscriptions";

describe("push subscription endpoint CORS and persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NOTIFICATION_ALLOWED_ORIGIN", origin);
    vi.stubEnv("NOTIFICATION_ALLOWED_ORIGINS", "");
    mocks.pushSubscription.upsert.mockResolvedValue({ id: "subscription-1" });
    mocks.pushSubscription.updateMany.mockResolvedValue({ count: 1 });
  });

  it("answers an allowed preflight with exact origin, methods, and required headers", async () => {
    const response = await loader(loaderArgs(new Request(endpoint, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    })));

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    expect(response.headers.get("access-control-allow-methods")).toBe("POST, DELETE, OPTIONS");
    expect(response.headers.get("access-control-allow-headers")).toBe("Content-Type");
    expect(response.headers.get("access-control-allow-credentials")).toBeNull();
  });

  it("allows only explicitly approved origins and headers", async () => {
    const disallowedOrigin = await loader(loaderArgs(new Request(endpoint, {
      method: "OPTIONS",
      headers: {
        Origin: "https://unrelated.example",
        "Access-Control-Request-Method": "POST",
      },
    })));
    expect(disallowedOrigin.status).toBe(403);
    expect(disallowedOrigin.headers.get("access-control-allow-origin")).toBeNull();

    const disallowedHeader = await loader(loaderArgs(new Request(endpoint, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type, authorization",
      },
    })));
    expect(disallowedHeader.status).toBe(400);
    expect(disallowedHeader.headers.get("access-control-allow-origin")).toBe(origin);
    expect(disallowedHeader.headers.get("access-control-allow-headers")).toBeNull();
  });

  it("allows the exact local Vite origins in development only", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const response = await loader(loaderArgs(new Request(endpoint, {
      method: "OPTIONS",
      headers: {
        Origin: "http://127.0.0.1:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    })));

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("http://127.0.0.1:5173");
  });

  it("upserts a validated FCM token and returns CORS headers on success", async () => {
    const response = await action(actionArgs(new Request(endpoint, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        token: "mock-fcm-token",
        platform: "web",
        anonymousId: "mock-session",
      }),
    })));

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    expect(await response.json()).toEqual({ success: true, id: "subscription-1" });
    expect(mocks.pushSubscription.upsert).toHaveBeenCalledWith({
      where: { token: "mock-fcm-token" },
      create: expect.objectContaining({
        token: "mock-fcm-token",
        platform: "web",
        anonymousId: "mock-session",
      }),
      update: expect.objectContaining({ active: true }),
    });
  });

  it("safely upserts duplicate tokens instead of inserting another subscription", async () => {
    const request = () => new Request(endpoint, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ token: "duplicate-mock-token" }),
    });

    const first = await action(actionArgs(request()));
    const second = await action(actionArgs(request()));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(mocks.pushSubscription.upsert).toHaveBeenCalledTimes(2);
    expect(mocks.pushSubscription.upsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: { token: "duplicate-mock-token" } }),
    );
  });

  it("returns CORS headers on validation and database errors without logging the token", async () => {
    const invalid = await action(actionArgs(new Request(endpoint, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ token: " " }),
    })));
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("access-control-allow-origin")).toBe(origin);
    expect(mocks.pushSubscription.upsert).not.toHaveBeenCalled();

    const token = "private-mock-token";
    const logError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.pushSubscription.upsert.mockRejectedValueOnce(new Error(`DB rejected ${token}`));
    const failed = await action(actionArgs(new Request(endpoint, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })));

    expect(failed.status).toBe(500);
    expect(failed.headers.get("access-control-allow-origin")).toBe(origin);
    expect(await failed.json()).toEqual({ error: "Subscription could not be saved" });
    expect(JSON.stringify(logError.mock.calls)).not.toContain(token);
    logError.mockRestore();
  });

  it("preserves unsubscribe behavior with CORS headers", async () => {
    const response = await action(actionArgs(new Request(endpoint, {
      method: "DELETE",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ token: "mock-fcm-token" }),
    })));

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    expect(mocks.pushSubscription.updateMany).toHaveBeenCalledWith({
      where: { token: "mock-fcm-token" },
      data: { active: false },
    });
  });
});
