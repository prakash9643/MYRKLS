import { describe, expect, it, vi } from "vitest";
import type { AdminGraphqlClient } from "./shopify-admin.server";
import { createShopifyFulfillment } from "./shopify-fulfillment.server";

const response = (data: unknown): Response =>
  ({
    ok: true,
    status: 200,
    json: async () => ({ data }),
  }) as Response;

const fulfillmentOrder = {
  id: "gid://shopify/FulfillmentOrder/1",
  status: "OPEN",
  lineItems: { nodes: [{ remainingQuantity: 1 }] },
};

const pageInfo = { hasNextPage: false };

describe("createShopifyFulfillment", () => {
  it("creates a fulfillment with the Shiprocket AWB and tracking URL", async () => {
    const graphql = vi.fn()
      .mockResolvedValueOnce(response({
        order: {
          fulfillmentOrders: { nodes: [fulfillmentOrder], pageInfo },
          fulfillments: { nodes: [], pageInfo },
        },
      }))
      .mockResolvedValueOnce(response({
        fulfillmentCreate: {
          fulfillment: { id: "gid://shopify/Fulfillment/2" },
          userErrors: [],
        },
      }));

    const id = await createShopifyFulfillment(
      { graphql } as unknown as AdminGraphqlClient,
      {
        orderGid: "gid://shopify/Order/123",
        awbNumber: "AWB123",
        courierName: "Test Courier",
        trackingUrl: "https://tracking.example.test/AWB123",
      },
    );

    expect(id).toBe("gid://shopify/Fulfillment/2");
    expect(graphql).toHaveBeenCalledTimes(2);
    expect(graphql.mock.calls[1][1]).toMatchObject({
      variables: {
        fulfillment: {
          lineItemsByFulfillmentOrder: [{ fulfillmentOrderId: fulfillmentOrder.id }],
          trackingInfo: {
            company: "Test Courier",
            number: "AWB123",
            url: "https://tracking.example.test/AWB123",
          },
        },
      },
    });
  });

  it("does not create another fulfillment when the AWB already exists", async () => {
    const graphql = vi.fn().mockResolvedValueOnce(response({
      order: {
        fulfillmentOrders: { nodes: [fulfillmentOrder], pageInfo },
        fulfillments: {
          nodes: [{
            id: "gid://shopify/Fulfillment/1",
            trackingInfo: [{ number: "AWB123" }],
          }],
          pageInfo,
        },
      },
    }));

    const id = await createShopifyFulfillment(
      { graphql } as unknown as AdminGraphqlClient,
      {
        orderGid: "gid://shopify/Order/123",
        awbNumber: "AWB123",
        courierName: "Test Courier",
        trackingUrl: null,
      },
    );

    expect(id).toBe("gid://shopify/Fulfillment/1");
    expect(graphql).toHaveBeenCalledOnce();
  });
});
