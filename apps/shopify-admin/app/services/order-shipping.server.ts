import { Prisma } from "@prisma/client";
import { prisma } from "../db.server";
import { unauthenticated } from "../shopify.server";
import type { AdminGraphqlClient } from "./shopify-admin.server";
import {
  calculateVolumetricWeightKg,
  selectCheapestEligibleCourier,
} from "./courier-selection.server";
import {
  assignShiprocketAwb,
  buildShiprocketOrderPayload,
  createShiprocketOrder,
  generateShiprocketLabel,
  getCourierServiceability,
  getShiprocketConfig,
  getShiprocketTrackingUrl,
  getShiprocketVolumetricDivisor,
  scheduleShiprocketPickup,
  ShiprocketError,
  type ShiprocketOrderItem,
} from "./shiprocket.server";
import { createShopifyFulfillment } from "./shopify-fulfillment.server";

interface ShopifyAddress {
  first_name?: string | null;
  last_name?: string | null;
  name?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  province?: string | null;
  zip?: string | null;
  country?: string | null;
  phone?: string | null;
}

interface ShopifyLineItem {
  id?: number | string;
  title?: string;
  name?: string;
  sku?: string | null;
  quantity?: number;
  grams?: number;
  price?: string;
  total_discount?: string;
  tax_lines?: Array<{ rate?: number }>;
  hsn_code?: string | number;
}

interface ShopifyOrderWebhook {
  id?: number | string;
  order_number?: number | string;
  created_at?: string;
  currency?: string;
  financial_status?: string | null;
  fulfillment_status?: string | null;
  cancelled_at?: string | null;
  test?: boolean;
  email?: string | null;
  phone?: string | null;
  payment_gateway_names?: string[];
  total_price?: string;
  current_total_price?: string;
  subtotal_price?: string;
  current_subtotal_price?: string;
  total_discounts?: string;
  total_shipping_price_set?: {
    shop_money?: { amount?: string; currency_code?: string };
  };
  customer?: { first_name?: string | null; last_name?: string | null; email?: string | null; phone?: string | null };
  billing_address?: ShopifyAddress | null;
  shipping_address?: ShopifyAddress | null;
  line_items?: ShopifyLineItem[];
}

interface ShipmentPreparation {
  paymentMethod: "COD" | "Prepaid";
  isCod: boolean;
  deliveryPostcode: string;
  orderItems: ShiprocketOrderItem[];
  totalWeightKg: number;
  subtotal: number;
  missingWeightLineIds: string[];
  shiprocketPayload: ReturnType<typeof buildShiprocketOrderPayload>;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  volumetricDivisor: number;
}

const ENABLED = process.env.SHIPROCKET_AUTOMATION_ENABLED?.trim().toLowerCase() === "true";
const LEASE_MS = 4 * 60 * 1000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const createOrderSnapshot = (order: ShopifyOrderWebhook): Prisma.InputJsonValue => {
  const addressSnapshot = (address: ShopifyAddress | null | undefined) =>
    address
      ? {
          first_name: address.first_name,
          last_name: address.last_name,
          name: address.name,
          address1: address.address1,
          address2: address.address2,
          city: address.city,
          province: address.province,
          zip: address.zip,
          country: address.country,
          phone: address.phone,
        }
      : null;
  const snapshot = {
    id: order.id,
    order_number: order.order_number,
    created_at: order.created_at,
    currency: order.currency,
    financial_status: order.financial_status,
    fulfillment_status: order.fulfillment_status,
    cancelled_at: order.cancelled_at,
    test: order.test,
    email: order.email,
    phone: order.phone,
    payment_gateway_names: order.payment_gateway_names,
    total_price: order.total_price,
    current_total_price: order.current_total_price,
    subtotal_price: order.subtotal_price,
    current_subtotal_price: order.current_subtotal_price,
    total_discounts: order.total_discounts,
    total_shipping_price_set: order.total_shipping_price_set,
    customer: order.customer
      ? {
          first_name: order.customer.first_name,
          last_name: order.customer.last_name,
          email: order.customer.email,
          phone: order.customer.phone,
        }
      : null,
    billing_address: addressSnapshot(order.billing_address),
    shipping_address: addressSnapshot(order.shipping_address),
    line_items: order.line_items?.map((line) => ({
      id: line.id,
      title: line.title,
      name: line.name,
      sku: line.sku,
      quantity: line.quantity,
      grams: line.grams,
      price: line.price,
      total_discount: line.total_discount,
      tax_lines: line.tax_lines?.map((tax) => ({ rate: tax.rate })),
      hsn_code: line.hsn_code,
    })),
  };
  return JSON.parse(JSON.stringify(snapshot)) as Prisma.InputJsonValue;
};

const nonEmpty = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const money = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : null;
};

const postcode = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value).replace(/\D/g, "") : "";

const splitName = (address: ShopifyAddress, customer?: ShopifyOrderWebhook["customer"]) => {
  const first = nonEmpty(address.first_name) || nonEmpty(customer?.first_name);
  const last = nonEmpty(address.last_name) || nonEmpty(customer?.last_name);
  const nameParts = nonEmpty(address.name).split(/\s+/).filter(Boolean);
  return {
    first: first || nameParts[0] || "",
    last: last || nameParts.slice(1).join(" "),
  };
};

const manualReview = async (
  shipmentId: string,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
): Promise<void> => {
  await prisma.logisticsShipment.update({
    where: { id: shipmentId },
    data: {
      status: "manual_review",
      leaseUntil: null,
      errorCode: code,
      errorMessage: message.slice(0, 500),
      orderSnapshot: Prisma.DbNull,
      ...extra,
    },
  });
};

const classifyPayment = (
  order: ShopifyOrderWebhook,
): { method: "COD" | "Prepaid"; isCod: boolean } | null => {
  const gateways = (order.payment_gateway_names ?? []).join(" ");
  if (/cash[\s_-]*on[\s_-]*delivery|\bcod\b/i.test(gateways)) {
    return { method: "COD", isCod: true };
  }
  if (order.financial_status === "paid") {
    return { method: "Prepaid", isCod: false };
  }
  return null;
};

const prepareShipment = (order: ShopifyOrderWebhook): ShipmentPreparation | string => {
  const shipping = order.shipping_address;
  const billing = order.billing_address ?? shipping;
  if (!shipping || !billing) return "A complete billing and delivery address is required.";
  if (!["india", "in"].includes(nonEmpty(shipping.country).toLowerCase())) {
    return "Shiprocket domestic courier automation is limited to Indian delivery addresses.";
  }
  const deliveryPostcode = postcode(shipping.zip);
  if (!/^\d{6}$/.test(deliveryPostcode)) return "The delivery PIN code is missing or invalid.";

  const payment = classifyPayment(order);
  if (!payment) return "Payment is not confirmed or the payment gateway cannot be safely classified.";
  if (!Array.isArray(order.line_items) || order.line_items.length === 0) {
    return "The Shopify order contains no shippable line items.";
  }

  let fallbackWeight: number | null;
  let dimensions: { lengthCm: number; breadthCm: number; heightCm: number; volumetricDivisor: number };
  try {
    const config = getShiprocketConfig();
    fallbackWeight = config.defaultWeightKg;
    dimensions = {
      lengthCm: config.lengthCm,
      breadthCm: config.breadthCm,
      heightCm: config.heightCm,
      volumetricDivisor: getShiprocketVolumetricDivisor(),
    };
  } catch (error) {
    return error instanceof ShiprocketError ? error.message : "Shiprocket configuration is invalid.";
  }

  const missingWeightLineIds: string[] = [];
  let totalWeightKg = 0;
  const orderItems: ShiprocketOrderItem[] = [];
  for (const [index, line] of order.line_items.entries()) {
    const quantity = line.quantity;
    const name = nonEmpty(line.name) || nonEmpty(line.title);
    const unitPrice = money(line.price);
    if (!Number.isInteger(quantity) || quantity! < 1 || !name || unitPrice === null) {
      return "One or more order lines are missing valid product names, quantities, or prices.";
    }
    let unitWeightKg: number;
    if (typeof line.grams === "number" && Number.isFinite(line.grams) && line.grams > 0) {
      unitWeightKg = line.grams / 1000;
    } else {
      if (fallbackWeight === null) {
        return `Product weight is missing on line ${String(line.id ?? index + 1)} and no fallback weight is configured.`;
      }
      unitWeightKg = fallbackWeight;
      missingWeightLineIds.push(String(line.id ?? index + 1));
    }
    totalWeightKg += unitWeightKg * quantity!;
    orderItems.push({
      name,
      sku: nonEmpty(line.sku) || `shopify-line-${String(line.id ?? index + 1)}`,
      units: quantity!,
      selling_price: unitPrice,
      discount: money(line.total_discount) ?? 0,
      tax: typeof line.tax_lines?.[0]?.rate === "number" ? line.tax_lines[0].rate * 100 : 0,
      hsn: line.hsn_code === undefined ? "" : String(line.hsn_code),
    });
  }

  const currency = nonEmpty(order.currency).toUpperCase();
  if (currency !== "INR") return "Shiprocket account and Shopify order currency must both be INR.";
  const subtotal =
    money(order.current_subtotal_price) ??
    money(order.subtotal_price) ??
    money(order.current_total_price) ??
    money(order.total_price);
  if (subtotal === null) return "Shopify did not provide a valid order subtotal.";
  const total = money(order.current_total_price) ?? money(order.total_price) ?? subtotal;

  const shippingName = splitName(shipping, order.customer);
  const billingName = splitName(billing, order.customer);
  const email = nonEmpty(order.email) || nonEmpty(order.customer?.email);
  const shippingPhone = nonEmpty(shipping.phone) || nonEmpty(order.phone) || nonEmpty(order.customer?.phone);
  const billingPhone = nonEmpty(billing.phone) || shippingPhone;
  if (
    !shippingName.first ||
    !billingName.first ||
    !nonEmpty(shipping.address1) ||
    !nonEmpty(shipping.city) ||
    !nonEmpty(shipping.province) ||
    !nonEmpty(shipping.country) ||
    !nonEmpty(billing.address1) ||
    !nonEmpty(billing.city) ||
    !nonEmpty(billing.province) ||
    !nonEmpty(billing.country) ||
    !email ||
    !shippingPhone ||
    !billingPhone ||
    !/^\d{6}$/.test(postcode(billing.zip))
  ) {
    return "Shopify order is missing required address, contact, or billing postal details.";
  }

  const shippingIsBilling =
    shipping.address1 === billing.address1 &&
    shipping.address2 === billing.address2 &&
    shipping.zip === billing.zip;
  const shippingCharges = money(order.total_shipping_price_set?.shop_money?.amount) ?? 0;
  const createdDate = new Date(order.created_at ?? "");
  const orderDate = Number.isNaN(createdDate.getTime())
    ? new Date().toISOString().slice(0, 16).replace("T", " ")
    : createdDate.toISOString().slice(0, 16).replace("T", " ");

  const shiprocketPayload = buildShiprocketOrderPayload({
    order_id: String(order.id),
    order_date: orderDate,
    billing_customer_name: billingName.first,
    billing_last_name: billingName.last,
    billing_address: nonEmpty(billing.address1),
    billing_address_2: nonEmpty(billing.address2),
    billing_city: nonEmpty(billing.city),
    billing_pincode: Number(postcode(billing.zip)),
    billing_state: nonEmpty(billing.province),
    billing_country: nonEmpty(billing.country),
    billing_email: email,
    billing_phone: billingPhone,
    shipping_is_billing: shippingIsBilling,
    shipping_customer_name: shippingName.first,
    shipping_last_name: shippingName.last,
    shipping_address: nonEmpty(shipping.address1),
    shipping_address_2: nonEmpty(shipping.address2),
    shipping_city: nonEmpty(shipping.city),
    shipping_pincode: Number(deliveryPostcode),
    shipping_state: nonEmpty(shipping.province),
    shipping_country: nonEmpty(shipping.country),
    shipping_email: email,
    shipping_phone: shippingPhone,
    order_items: orderItems,
    payment_method: payment.method,
    shipping_charges: shippingCharges,
    giftwrap_charges: 0,
    transaction_charges: 0,
    total_discount: money(order.total_discounts) ?? 0,
    sub_total: subtotal,
    weight: totalWeightKg,
  });

  return {
    paymentMethod: payment.method,
    isCod: payment.isCod,
    deliveryPostcode,
    orderItems,
    totalWeightKg,
    subtotal: total,
    missingWeightLineIds,
    shiprocketPayload,
    ...dimensions,
  };
};

const isTerminalStatus = (status: string): boolean =>
  ["fulfilled", "skipped", "manual_review"].includes(status);

export async function enqueueShopifyOrderForShipping(input: {
  shop: string;
  webhookId: string | null;
  payload: unknown;
}): Promise<"disabled" | "queued" | "duplicate" | "skipped"> {
  if (!ENABLED) return "disabled";
  if (!isRecord(input.payload)) return "skipped";
  const order = input.payload as ShopifyOrderWebhook;
  const orderId = order.id === undefined ? "" : String(order.id);
  if (!/^\d+$/.test(orderId)) return "skipped";

  const shop = input.shop.toLowerCase();
  const existing = await prisma.logisticsShipment.findUnique({
    where: { shop_shopifyOrderId: { shop, shopifyOrderId: orderId } },
  });
  if (existing) return "duplicate";

  try {
    await prisma.logisticsShipment.create({
      data: {
        shop,
        shopifyOrderId: orderId,
        orderNumber: order.order_number === undefined ? null : String(order.order_number),
        webhookId: input.webhookId,
        status: "pending",
        orderSnapshot: createOrderSnapshot(order),
      },
    });
  } catch (error) {
    if (
      isRecord(error) &&
      error.code === "P2002"
    ) {
      return "duplicate";
    }
    throw error;
  }
  return "queued";
}

export async function processShopifyOrderForShipping(input: {
  shop: string;
  webhookId: string | null;
  payload: unknown;
  admin: AdminGraphqlClient | undefined;
}): Promise<"disabled" | "duplicate" | "skipped" | "manual_review" | "fulfilled" | "pending"> {
  if (!ENABLED) return "disabled";
  if (!isRecord(input.payload)) return "skipped";
  const order = input.payload as ShopifyOrderWebhook;
  const orderId = order.id === undefined ? "" : String(order.id);
  if (!/^\d+$/.test(orderId)) return "skipped";

  const shop = input.shop.toLowerCase();
  const orderGid = `gid://shopify/Order/${orderId}`;
  const created = await prisma.logisticsShipment.upsert({
    where: { shop_shopifyOrderId: { shop, shopifyOrderId: orderId } },
    create: {
      shop,
      shopifyOrderId: orderId,
      orderNumber: order.order_number === undefined ? null : String(order.order_number),
      webhookId: input.webhookId,
      status: "pending",
      orderSnapshot: createOrderSnapshot(order),
    },
    update: { webhookId: input.webhookId },
  });
  if (isTerminalStatus(created.status)) return created.status === "fulfilled" ? "fulfilled" : "manual_review";

  const now = new Date();
  if (
    ["creating_shiprocket_order", "assigning_awb"].includes(created.status) &&
    (!created.leaseUntil || created.leaseUntil < now)
  ) {
    await manualReview(
      created.id,
      created.status === "creating_shiprocket_order"
        ? "SHIPROCKET_ORDER_CREATE_UNCERTAIN"
        : "AWB_ASSIGNMENT_UNCERTAIN",
      "A previous non-idempotent Shiprocket request was interrupted. Verify the shipment in Shiprocket before retrying.",
    );
    return "manual_review";
  }
  const activeStatuses = [
    "pending",
    "selecting_courier",
    "shipment_created",
    "awb_assigned",
    "fulfillment_retry",
  ];
  const claim = await prisma.logisticsShipment.updateMany({
    where: {
      id: created.id,
      status: { in: activeStatuses },
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    data: {
      leaseUntil: new Date(now.getTime() + LEASE_MS),
      attempts: { increment: 1 },
    },
  });
  if (claim.count === 0) return "pending";

  try {
    let shipment = await prisma.logisticsShipment.findUnique({ where: { id: created.id } });
    if (!shipment) return "manual_review";
    if (shipment.status === "creating_shiprocket_order") {
      await manualReview(
        shipment.id,
        "SHIPROCKET_ORDER_CREATE_UNCERTAIN",
        "Previous Shiprocket create request did not confirm an order ID. Check Shiprocket before retrying.",
      );
      return "manual_review";
    }
    if (shipment.status === "assigning_awb") {
      await manualReview(
        shipment.id,
        "AWB_ASSIGNMENT_UNCERTAIN",
        "Previous AWB request did not confirm a tracking number. Verify the shipment in Shiprocket.",
      );
      return "manual_review";
    }

    if (order.cancelled_at) {
      await prisma.logisticsShipment.update({
        where: { id: shipment.id },
        data: {
          status: "skipped",
          leaseUntil: null,
          orderSnapshot: Prisma.DbNull,
          errorCode: "ORDER_CANCELLED",
          errorMessage: null,
        },
      });
      return "skipped";
    }
    if (order.test === true) {
      await prisma.logisticsShipment.update({
        where: { id: shipment.id },
        data: {
          status: "skipped",
          leaseUntil: null,
          orderSnapshot: Prisma.DbNull,
          errorCode: "TEST_ORDER",
          errorMessage: null,
        },
      });
      return "skipped";
    }
    if (order.fulfillment_status) {
      await prisma.logisticsShipment.update({
        where: { id: shipment.id },
        data: {
          status: "skipped",
          leaseUntil: null,
          orderSnapshot: Prisma.DbNull,
          errorCode: "ALREADY_FULFILLED",
          errorMessage: null,
        },
      });
      return "skipped";
    }

    let prepared: ShipmentPreparation;
    if (shipment.status === "pending" || shipment.status === "selecting_courier") {
      const result = prepareShipment(order);
      if (typeof result === "string") {
        await manualReview(shipment.id, "INVALID_ORDER", result);
        return "manual_review";
      }
      prepared = result;
      await prisma.logisticsShipment.update({
        where: { id: shipment.id },
        data: {
          paymentMethod: prepared.paymentMethod,
          missingWeightLineIds: prepared.missingWeightLineIds,
          status: "selecting_courier",
        },
      });

      const volumetricWeightKg = calculateVolumetricWeightKg(
        prepared.lengthCm,
        prepared.breadthCm,
        prepared.heightCm,
        prepared.volumetricDivisor,
      );
      const serviceability = await getCourierServiceability({
        deliveryPostcode: prepared.deliveryPostcode,
        weightKg: prepared.totalWeightKg,
        isCod: prepared.isCod,
        declaredValue: prepared.subtotal,
        lengthCm: prepared.lengthCm,
        breadthCm: prepared.breadthCm,
        heightCm: prepared.heightCm,
      });
      const candidates = serviceability.available_courier_companies;
      if (!Array.isArray(candidates)) {
        await manualReview(shipment.id, "INVALID_SERVICEABILITY_RESPONSE", "Shiprocket returned no courier serviceability list.");
        return "manual_review";
      }
      const selected = selectCheapestEligibleCourier(candidates, {
        isCod: prepared.isCod,
        weightKg: prepared.totalWeightKg,
        volumetricWeightKg,
      });
      if (!selected) {
        await manualReview(shipment.id, "NO_ELIGIBLE_COURIER", "No courier service met the live eligibility and rate requirements.");
        return "manual_review";
      }
      shipment = await prisma.logisticsShipment.update({
        where: { id: shipment.id },
        data: {
          status: "creating_shiprocket_order",
          selectedCourierId: selected.courierId,
          selectedCourierName: selected.courierName,
          selectedCourierRate: selected.rate,
          selectionReason: selected.reason,
          selectedAt: new Date(),
        },
      });

      try {
        const createdOrder = await createShiprocketOrder(prepared.shiprocketPayload);
        shipment = await prisma.logisticsShipment.update({
          where: { id: shipment.id },
          data: {
            status: "shipment_created",
            shiprocketOrderId: String(createdOrder.order_id),
            shiprocketShipmentId: String(createdOrder.shipment_id),
            shipmentCreatedAt: new Date(),
            errorCode: null,
            errorMessage: null,
          },
        });
      } catch (error) {
        await manualReview(
          shipment.id,
          "SHIPROCKET_ORDER_CREATE_UNCERTAIN",
          error instanceof ShiprocketError
            ? error.message
            : "Shiprocket order creation did not return a confirmed result; duplicate creation is blocked.",
        );
        return "manual_review";
      }
    }

    if (shipment.status === "shipment_created") {
      if (!shipment.shiprocketShipmentId || !shipment.selectedCourierId) {
        await manualReview(shipment.id, "SHIPMENT_DATA_INCOMPLETE", "Created Shiprocket shipment is missing courier or shipment ID.");
        return "manual_review";
      }
      await prisma.logisticsShipment.update({
        where: { id: shipment.id },
        data: { status: "assigning_awb" },
      });
      try {
        const awb = await assignShiprocketAwb(shipment.shiprocketShipmentId, shipment.selectedCourierId);
        const awbData = awb.response!.data!;
        shipment = await prisma.logisticsShipment.update({
          where: { id: shipment.id },
          data: {
            status: "awb_assigned",
            awbNumber: awbData.awb_code,
            selectedCourierName: awbData.courier_name,
            awbAssignedAt: new Date(),
            errorCode: null,
            errorMessage: null,
          },
        });
        try {
          const trackingUrl = await getShiprocketTrackingUrl(awbData.awb_code!);
          if (trackingUrl) {
            shipment = await prisma.logisticsShipment.update({
              where: { id: shipment.id },
              data: { trackingUrl },
            });
          }
        } catch {
          console.warn("Shiprocket tracking URL was unavailable after AWB assignment.");
        }
      } catch (error) {
        await manualReview(
          shipment.id,
          "AWB_ASSIGNMENT_UNCERTAIN",
          error instanceof ShiprocketError
            ? error.message
            : "AWB assignment was not confirmed. Verify the Shiprocket shipment before retrying.",
        );
        return "manual_review";
      }
    }

    if (shipment.status === "awb_assigned" || shipment.status === "fulfillment_retry") {
      if (!shipment.shiprocketShipmentId || !shipment.awbNumber || !shipment.selectedCourierName) {
        await manualReview(shipment.id, "AWB_DATA_INCOMPLETE", "AWB assignment did not produce all required tracking fields.");
        return "manual_review";
      }
      try {
        let labelUrl = shipment.labelUrl;
        try {
          labelUrl = await generateShiprocketLabel(shipment.shiprocketShipmentId);
        } catch {
          console.warn("Shiprocket label generation failed; fulfillment will continue.");
        }
        let pickupStatus = shipment.pickupStatus;
        if (
          process.env.SHIPROCKET_SCHEDULE_PICKUP?.trim().toLowerCase() === "true" &&
          !pickupStatus
        ) {
          await prisma.logisticsShipment.update({
            where: { id: shipment.id },
            data: { pickupStatus: "requesting" },
          });
          try {
            pickupStatus = (await scheduleShiprocketPickup(shipment.shiprocketShipmentId))
              ? "scheduled"
              : "not_scheduled";
            await prisma.logisticsShipment.update({
              where: { id: shipment.id },
              data: { pickupStatus },
            });
          } catch {
            pickupStatus = "request_uncertain";
            await prisma.logisticsShipment.update({
              where: { id: shipment.id },
              data: { pickupStatus },
            });
            console.error("Shiprocket pickup request could not be confirmed; it will not be retried automatically.");
          }
        }
        if (!input.admin) throw new Error("Shopify webhook has no active Admin API session.");
        const fulfillmentId = await createShopifyFulfillment(input.admin, {
          orderGid,
          awbNumber: shipment.awbNumber,
          courierName: shipment.selectedCourierName,
          trackingUrl: shipment.trackingUrl,
        });
        await prisma.logisticsShipment.update({
          where: { id: shipment.id },
          data: {
            status: "fulfilled",
            leaseUntil: null,
            orderSnapshot: Prisma.DbNull,
            fulfillmentId,
            fulfillmentUpdatedAt: new Date(),
            labelUrl,
            pickupStatus,
            errorCode: null,
            errorMessage: null,
          },
        });
        return "fulfilled";
      } catch (error) {
        await prisma.logisticsShipment.update({
          where: { id: shipment.id },
          data: {
            status: "fulfillment_retry",
            leaseUntil: null,
            errorCode: "SHOPIFY_FULFILLMENT_FAILED",
            errorMessage: error instanceof Error ? error.message.slice(0, 500) : "Shopify fulfillment update failed.",
          },
        });
        return "pending";
      }

    }

    await manualReview(shipment.id, "UNEXPECTED_SHIPMENT_STATE", `Unexpected logistics state: ${shipment.status}.`);
    return "manual_review";
  } catch (error) {
    const latest = await prisma.logisticsShipment.findUnique({ where: { id: created.id } });
    if (latest?.status === "creating_shiprocket_order") {
      await manualReview(
        created.id,
        "SHIPROCKET_ORDER_CREATE_UNCERTAIN",
        "Shiprocket order creation could not be confirmed. Check Shiprocket before retrying.",
      );
    } else if (latest?.status === "assigning_awb") {
      await manualReview(
        created.id,
        "AWB_ASSIGNMENT_UNCERTAIN",
        "AWB assignment could not be confirmed. Verify the shipment in Shiprocket.",
      );
    } else if (latest) {
      const retrySafe = ["pending", "selecting_courier"].includes(latest.status);
      await prisma.logisticsShipment.update({
        where: { id: created.id },
        data: {
          status: retrySafe ? "pending" : latest.status,
          leaseUntil: null,
          errorCode: error instanceof ShiprocketError ? `SHIPROCKET_${error.status ?? "REQUEST"}` : "LOGISTICS_PROCESSING_FAILED",
          errorMessage: error instanceof Error ? error.message.slice(0, 500) : "Logistics processing failed.",
        },
      });
    }
    return "pending";
  }
}

export async function processPendingShiprocketOrders(limit = 1): Promise<{
  processed: number;
  results: Record<string, number>;
}> {
  if (!ENABLED) return { processed: 0, results: {} };
  const now = new Date();
  const jobs = await prisma.logisticsShipment.findMany({
    where: {
      status: {
        in: [
          "pending",
          "selecting_courier",
          "creating_shiprocket_order",
          "shipment_created",
          "assigning_awb",
          "awb_assigned",
          "fulfillment_retry",
        ],
      },
      orderSnapshot: { not: Prisma.DbNull },
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  const results: Record<string, number> = {};

  for (const job of jobs) {
    if (!isRecord(job.orderSnapshot)) {
      await manualReview(
        job.id,
        "INVALID_ORDER_SNAPSHOT",
        "Queued Shopify order data is missing or invalid.",
      );
      results.manual_review = (results.manual_review ?? 0) + 1;
      continue;
    }

    try {
      const { admin } = await unauthenticated.admin(job.shop);
      const result = await processShopifyOrderForShipping({
        shop: job.shop,
        webhookId: job.webhookId,
        payload: job.orderSnapshot,
        admin,
      });
      results[result] = (results[result] ?? 0) + 1;
    } catch (error) {
      if (job.attempts + 1 >= 5) {
        await manualReview(
          job.id,
          "SHOPIFY_SESSION_UNAVAILABLE",
          "Shopify offline session is unavailable for shipment processing.",
        );
        results.manual_review = (results.manual_review ?? 0) + 1;
      } else {
        await prisma.logisticsShipment.update({
          where: { id: job.id },
          data: {
            attempts: { increment: 1 },
            errorCode: "SHOPIFY_SESSION_UNAVAILABLE",
            errorMessage: "Shopify offline session is unavailable for shipment processing.",
          },
        });
        console.error("Shopify offline Admin API session could not be loaded for shipment processing.", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        results.pending = (results.pending ?? 0) + 1;
      }
    }
  }

  return { processed: jobs.length, results };
}
