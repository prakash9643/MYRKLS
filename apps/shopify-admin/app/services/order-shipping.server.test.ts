import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  let shipment: Record<string, unknown> | null = null;
  return {
    shiprocket: {
      assignShiprocketAwb: vi.fn(),
      buildShiprocketOrderPayload: vi.fn((input: unknown) => input),
      createShiprocketOrder: vi.fn(),
      generateShiprocketLabel: vi.fn(),
      getCourierServiceability: vi.fn(),
      getShiprocketConfig: vi.fn(),
      getShiprocketTrackingUrl: vi.fn(),
      getShiprocketVolumetricDivisor: vi.fn(),
      scheduleShiprocketPickup: vi.fn(),
      ShiprocketError: class ShiprocketError extends Error {},
    },
    createShopifyFulfillment: vi.fn(),
    db: {
      logisticsShipment: {
        create: vi.fn(async ({ data }) => {
          shipment = { ...data, id: "shipment-1", attempts: 0 };
          return { ...shipment };
        }),
        upsert: vi.fn(async ({ create }) => {
          if (!shipment) shipment = { ...create, id: "shipment-1", attempts: 0 };
          return { ...shipment };
        }),
        updateMany: vi.fn(async ({ data }) => {
          if (!shipment) return { count: 0 };
          shipment = {
            ...shipment,
            leaseUntil: data.leaseUntil,
            attempts: (shipment.attempts as number) + 1,
          };
          return { count: 1 };
        }),
        findUnique: vi.fn(async () => shipment && { ...shipment }),
        update: vi.fn(async ({ data }) => {
          if (!shipment) throw new Error("Missing shipment fixture.");
          shipment = { ...shipment, ...data };
          return { ...shipment };
        }),
      },
    },
    reset() {
      shipment = null;
    },
    getShipment() {
      return shipment;
    },
  };
});

vi.mock("../db.server", () => ({ prisma: mocks.db }));
vi.mock("../shopify.server", () => ({
  unauthenticated: { admin: vi.fn() },
}));
vi.mock("./shiprocket.server", () => mocks.shiprocket);
vi.mock("./shopify-fulfillment.server", () => ({
  createShopifyFulfillment: mocks.createShopifyFulfillment,
}));

describe("processShopifyOrderForShipping", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.reset();
    vi.stubEnv("SHIPROCKET_AUTOMATION_ENABLED", "true");
    vi.stubEnv("SHIPROCKET_SCHEDULE_PICKUP", "false");
    mocks.shiprocket.getShiprocketConfig.mockReturnValue({
      defaultWeightKg: 0.5,
      lengthCm: 20,
      breadthCm: 15,
      heightCm: 10,
    });
    mocks.shiprocket.getShiprocketVolumetricDivisor.mockReturnValue(5000);
    mocks.shiprocket.getCourierServiceability.mockResolvedValue({
      available_courier_companies: [{
        courier_company_id: 7,
        courier_name: "Test Courier",
        rate: 50,
        blocked: 0,
        cod: 1,
        min_weight: 0,
      }],
    });
    mocks.shiprocket.createShiprocketOrder.mockResolvedValue({
      order_id: "sr-order-1",
      shipment_id: "sr-shipment-1",
    });
    mocks.shiprocket.assignShiprocketAwb.mockResolvedValue({
      awb_assign_status: 1,
      response: { data: { awb_code: "AWB123", courier_name: "Courier" } },
    });
    mocks.shiprocket.getShiprocketTrackingUrl.mockResolvedValue("https://tracking.example.test/AWB123");
    mocks.shiprocket.generateShiprocketLabel.mockResolvedValue("https://label.example.test/label.pdf");
    mocks.createShopifyFulfillment.mockResolvedValue("gid://shopify/Fulfillment/1");
  });

  it("durably queues the Shopify snapshot without making carrier requests", async () => {
    const { enqueueShopifyOrderForShipping } = await import("./order-shipping.server");
    const payload = { id: 789, order_number: 789, line_items: [{ id: 456 }] };

    const result = await enqueueShopifyOrderForShipping({
      shop: "example.myshopify.com",
      webhookId: "webhook-queued",
      payload,
    });

    expect(result).toBe("queued");
    expect(mocks.db.logisticsShipment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        shopifyOrderId: "789",
        status: "pending",
        orderSnapshot: expect.objectContaining({ id: 789, line_items: payload.line_items }),
      }),
    });
    expect(mocks.shiprocket.getCourierServiceability).not.toHaveBeenCalled();
    expect(mocks.shiprocket.createShiprocketOrder).not.toHaveBeenCalled();
  });

  it("persists the selected shipment and synchronizes a single Shopify fulfillment", async () => {
    const { processShopifyOrderForShipping } = await import("./order-shipping.server");
    const payload = {
      id: 123,
      order_number: 123,
      created_at: "2026-12-09T12:00:00Z",
      currency: "INR",
      financial_status: "paid",
      payment_gateway_names: ["Shopify Payments"],
      current_subtotal_price: "100.00",
      current_total_price: "100.00",
      shipping_address: {
        first_name: "Test",
        last_name: "Customer",
        address1: "1 Test Road",
        city: "Bengaluru",
        province: "Karnataka",
        zip: "560001",
        country: "India",
        phone: "9999999999",
      },
      billing_address: {
        first_name: "Test",
        last_name: "Customer",
        address1: "1 Test Road",
        city: "Bengaluru",
        province: "Karnataka",
        zip: "560001",
        country: "India",
        phone: "9999999999",
      },
      email: "customer@example.test",
      line_items: [{
        id: 456,
        name: "Test product",
        sku: "test",
        quantity: 1,
        grams: 500,
        price: "100.00",
      }],
    };

    const result = await processShopifyOrderForShipping({
      shop: "example.myshopify.com",
      webhookId: "webhook-1",
      payload,
      admin: {} as never,
    });

    expect(result).toBe("fulfilled");
    expect(mocks.shiprocket.getCourierServiceability).toHaveBeenCalledOnce();
    expect(mocks.shiprocket.createShiprocketOrder).toHaveBeenCalledOnce();
    expect(mocks.shiprocket.assignShiprocketAwb).toHaveBeenCalledOnce();
    expect(mocks.createShopifyFulfillment).toHaveBeenCalledOnce();
    expect(mocks.getShipment()).toMatchObject({
      status: "fulfilled",
      selectedCourierId: 7,
      awbNumber: "AWB123",
      fulfillmentId: "gid://shopify/Fulfillment/1",
    });

    const duplicate = await processShopifyOrderForShipping({
      shop: "example.myshopify.com",
      webhookId: "webhook-1",
      payload,
      admin: {} as never,
    });
    expect(duplicate).toBe("fulfilled");
    expect(mocks.shiprocket.createShiprocketOrder).toHaveBeenCalledOnce();
  });
});
