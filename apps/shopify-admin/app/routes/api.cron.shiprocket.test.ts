import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LoaderFunctionArgs } from "react-router";

const processPending = vi.hoisted(() => vi.fn());
vi.mock("../services/order-shipping.server", () => ({
  processPendingShiprocketOrders: processPending,
}));

import { loader } from "./api.cron.shiprocket";

const loaderArgs = (request: Request): LoaderFunctionArgs => ({
  request,
  params: {},
  context: {},
  url: new URL(request.url),
  pattern: "/api/cron/shiprocket",
});

describe("Shiprocket cron worker route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", "test-cron-secret");
    processPending.mockResolvedValue({ processed: 1, results: { fulfilled: 1 } });
  });

  it("rejects requests without the configured bearer secret", async () => {
    const response = await loader(loaderArgs(
      new Request("https://admin.example.test/api/cron/shiprocket"),
    ));

    expect(response.status).toBe(401);
    expect(processPending).not.toHaveBeenCalled();
  });

  it("runs the queue only for an authorized cron request", async () => {
    const response = await loader(loaderArgs(
      new Request("https://admin.example.test/api/cron/shiprocket", {
        headers: { authorization: "Bearer test-cron-secret" },
      }),
    ));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ processed: 1, results: { fulfilled: 1 } });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(processPending).toHaveBeenCalledOnce();
  });
});
