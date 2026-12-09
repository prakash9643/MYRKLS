import { beforeEach, describe, expect, it, vi } from "vitest";

describe("Shiprocket order requests", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SHIPROCKET_EMAIL", "merchant@example.test");
    vi.stubEnv("SHIPROCKET_PASSWORD", "test-password");
    vi.stubEnv("SHIPROCKET_PICKUP_LOCATION", "Warehouse");
    vi.stubEnv("SHIPROCKET_PICKUP_POSTCODE", "560001");
    vi.stubEnv("SHIPROCKET_PACKAGE_LENGTH_CM", "20");
    vi.stubEnv("SHIPROCKET_PACKAGE_BREADTH_CM", "15");
    vi.stubEnv("SHIPROCKET_PACKAGE_HEIGHT_CM", "10");
    vi.stubEnv("SHIPROCKET_DEFAULT_WEIGHT_KG", "0.5");
    vi.stubEnv("SHIPROCKET_VOLUMETRIC_DIVISOR", "5000");
  });

  it("does not retry a create-order request after an ambiguous server error", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ token: "test-token" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({}),
      });
    vi.stubGlobal("fetch", fetchMock);
    const { createShiprocketOrder } = await import("./shiprocket.server");

    await expect(createShiprocketOrder({
      order_id: "123",
      order_date: "2026-12-09 12:00",
      pickup_location: "Warehouse",
      billing_customer_name: "Test",
      billing_last_name: "Customer",
      billing_address: "1 Test Road",
      billing_address_2: "",
      billing_city: "Bengaluru",
      billing_pincode: 560001,
      billing_state: "Karnataka",
      billing_country: "India",
      billing_email: "customer@example.test",
      billing_phone: "9999999999",
      shipping_is_billing: true,
      shipping_customer_name: "Test",
      shipping_last_name: "Customer",
      shipping_address: "1 Test Road",
      shipping_address_2: "",
      shipping_city: "Bengaluru",
      shipping_pincode: 560001,
      shipping_state: "Karnataka",
      shipping_country: "India",
      shipping_email: "customer@example.test",
      shipping_phone: "9999999999",
      order_items: [{
        name: "Test product",
        sku: "test",
        units: 1,
        selling_price: 100,
        discount: 0,
        tax: 0,
        hsn: "",
      }],
      payment_method: "Prepaid",
      shipping_charges: 0,
      giftwrap_charges: 0,
      transaction_charges: 0,
      total_discount: 0,
      sub_total: 100,
      length: 20,
      breadth: 15,
      height: 10,
      weight: 0.5,
    })).rejects.toMatchObject({ status: 503 });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
