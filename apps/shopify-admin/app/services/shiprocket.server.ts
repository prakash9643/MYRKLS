import type { CourierCandidate } from "./courier-selection.server";

const DEFAULT_BASE_URL = "https://apiv2.shiprocket.in/v1/external";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 2;

interface ShiprocketConfig {
  baseUrl: string;
  email: string;
  password: string;
  pickupLocation: string;
  pickupPostcode: string;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  defaultWeightKg: number | null;
  volumetricDivisor: number;
}

export interface ShiprocketOrderItem {
  name: string;
  sku: string;
  units: number;
  selling_price: number;
  discount: number;
  tax: number;
  hsn: string;
}

export interface ShiprocketOrderInput {
  order_id: string;
  order_date: string;
  pickup_location: string;
  billing_customer_name: string;
  billing_last_name: string;
  billing_address: string;
  billing_address_2: string;
  billing_city: string;
  billing_pincode: number;
  billing_state: string;
  billing_country: string;
  billing_email: string;
  billing_phone: string;
  shipping_is_billing: boolean;
  shipping_customer_name: string;
  shipping_last_name: string;
  shipping_address: string;
  shipping_address_2: string;
  shipping_city: string;
  shipping_pincode: number;
  shipping_state: string;
  shipping_country: string;
  shipping_email: string;
  shipping_phone: string;
  order_items: ShiprocketOrderItem[];
  payment_method: "COD" | "Prepaid";
  shipping_charges: number;
  giftwrap_charges: number;
  transaction_charges: number;
  total_discount: number;
  sub_total: number;
  length: number;
  breadth: number;
  height: number;
  weight: number;
}

export interface ShiprocketServiceability {
  available_courier_companies?: CourierCandidate[];
}

export interface ShiprocketCreatedOrder {
  order_id: number | string;
  shipment_id: number | string;
}

export interface ShiprocketAwb {
  awb_assign_status?: number;
  response?: { data?: { awb_code?: string; courier_company_id?: number; courier_name?: string } };
}

interface ShiprocketLabel {
  label_created?: number;
  label_url?: string;
}

interface ShiprocketPickup {
  pickup_status?: number;
}

export class ShiprocketError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ShiprocketError";
  }
}

let cachedToken: { token: string; expiresAt: number } | null = null;

const readPositiveNumber = (name: string, value: string | undefined, required = true): number | null => {
  if (!value?.trim()) {
    if (required) throw new ShiprocketError(`${name} is required.`, false);
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new ShiprocketError(`${name} must be a positive number.`, false);
  }
  return parsed;
};

export const getShiprocketConfig = (): ShiprocketConfig => {
  const email = process.env.SHIPROCKET_EMAIL?.trim();
  const password = process.env.SHIPROCKET_PASSWORD;
  const pickupLocation = process.env.SHIPROCKET_PICKUP_LOCATION?.trim();
  const pickupPostcode = process.env.SHIPROCKET_PICKUP_POSTCODE?.trim();
  if (!email || !password || !pickupLocation || !pickupPostcode) {
    throw new ShiprocketError("Shiprocket credentials and pickup location/postcode are required.", false);
  }
  if (!/^\d{6}$/.test(pickupPostcode)) {
    throw new ShiprocketError("SHIPROCKET_PICKUP_POSTCODE must be a six-digit postal code.", false);
  }
  const baseUrl = process.env.SHIPROCKET_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const parsedBaseUrl = new URL(baseUrl);
  if (parsedBaseUrl.protocol !== "https:" || parsedBaseUrl.username || parsedBaseUrl.password) {
    throw new ShiprocketError("SHIPROCKET_BASE_URL must be an HTTPS URL without embedded credentials.", false);
  }
  return {
    baseUrl: baseUrl.replace(/\/$/, ""),
    email,
    password,
    pickupLocation,
    pickupPostcode,
    lengthCm: readPositiveNumber("SHIPROCKET_PACKAGE_LENGTH_CM", process.env.SHIPROCKET_PACKAGE_LENGTH_CM)!,
    breadthCm: readPositiveNumber("SHIPROCKET_PACKAGE_BREADTH_CM", process.env.SHIPROCKET_PACKAGE_BREADTH_CM)!,
    heightCm: readPositiveNumber("SHIPROCKET_PACKAGE_HEIGHT_CM", process.env.SHIPROCKET_PACKAGE_HEIGHT_CM)!,
    defaultWeightKg: readPositiveNumber(
      "SHIPROCKET_DEFAULT_WEIGHT_KG",
      process.env.SHIPROCKET_DEFAULT_WEIGHT_KG,
      false,
    ),
    volumetricDivisor: readPositiveNumber(
      "SHIPROCKET_VOLUMETRIC_DIVISOR",
      process.env.SHIPROCKET_VOLUMETRIC_DIVISOR || "5000",
    )!,
  };
};

const requestJson = async <T>(
  url: string,
  token: string | null,
  init: RequestInit,
  allowRetry = true,
): Promise<T> => {
  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init.headers,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.status === 401 && token) {
        cachedToken = null;
        throw new ShiprocketError("Shiprocket rejected the API token.", true, 401);
      }
      if (response.status === 429 || response.status >= 500) {
        throw new ShiprocketError(`Shiprocket temporarily returned HTTP ${response.status}.`, true, response.status);
      }
      if (!response.ok) {
        throw new ShiprocketError(`Shiprocket rejected the request with HTTP ${response.status}.`, false, response.status);
      }
      if (response.status === 204) return {} as T;
      const payload: unknown = await response.json();
      if (typeof payload !== "object" || payload === null) {
        throw new ShiprocketError("Shiprocket returned an invalid response.", false, response.status);
      }
      return payload as T;
    } catch (error) {
      lastError = error;
      const retryable =
        error instanceof ShiprocketError
          ? error.retryable && error.status !== 401
          : error instanceof Error && (error.name === "TimeoutError" || error.name === "TypeError");
      if (!retryable || !allowRetry || attempt === MAX_RETRIES) break;
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    }
  }
  if (lastError instanceof ShiprocketError) throw lastError;
  console.error("Shiprocket request failed after retries.", {
    errorName: lastError instanceof Error ? lastError.name : "UnknownError",
  });
  throw new ShiprocketError("Shiprocket could not be reached after retries.", true);
};

const getToken = async (config: ShiprocketConfig): Promise<string> => {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  const payload = await requestJson<{ token?: string }>(
    `${config.baseUrl}/auth/login`,
    null,
    {
      method: "POST",
      body: JSON.stringify({ email: config.email, password: config.password }),
    },
  );
  if (!payload.token) throw new ShiprocketError("Shiprocket authentication returned no token.", false);
  cachedToken = { token: payload.token, expiresAt: Date.now() + 9 * 24 * 60 * 60 * 1000 };
  return payload.token;
};

export const getCourierServiceability = async (
  input: {
    deliveryPostcode: string;
    weightKg: number;
    isCod: boolean;
    declaredValue: number;
    lengthCm: number;
    breadthCm: number;
    heightCm: number;
  },
): Promise<ShiprocketServiceability> => {
  const config = getShiprocketConfig();
  const query = new URLSearchParams({
    pickup_postcode: config.pickupPostcode,
    delivery_postcode: input.deliveryPostcode,
    weight: String(input.weightKg),
    cod: input.isCod ? "1" : "0",
    declared_value: String(input.declaredValue),
    length: String(input.lengthCm),
    breadth: String(input.breadthCm),
    height: String(input.heightCm),
  });
  return requestJson(
    `${config.baseUrl}/courier/serviceability/?${query.toString()}`,
    await getToken(config),
    { method: "GET" },
  );
};

export const createShiprocketOrder = async (
  order: ShiprocketOrderInput,
): Promise<ShiprocketCreatedOrder> => {
  const config = getShiprocketConfig();
  const payload = await requestJson<ShiprocketCreatedOrder & { message?: string }>(
    `${config.baseUrl}/orders/create/adhoc`,
    await getToken(config),
    { method: "POST", body: JSON.stringify(order) },
    false,
  );
  if (!payload.order_id || !payload.shipment_id) {
    throw new ShiprocketError("Shiprocket did not return order and shipment IDs.", false);
  }
  return payload;
};

export const assignShiprocketAwb = async (
  shipmentId: number | string,
  courierId: number,
): Promise<ShiprocketAwb> => {
  const config = getShiprocketConfig();
  const payload = await requestJson<ShiprocketAwb>(
    `${config.baseUrl}/courier/assign/awb`,
    await getToken(config),
    {
      method: "POST",
      body: JSON.stringify({ shipment_id: shipmentId, courier_id: courierId }),
    },
    false,
  );
  if (
    payload.awb_assign_status !== 1 ||
    !payload.response?.data?.awb_code ||
    !payload.response.data.courier_name
  ) {
    throw new ShiprocketError("Shiprocket did not assign a valid AWB.", false);
  }
  return payload;
};

export const generateShiprocketLabel = async (
  shipmentId: number | string,
): Promise<string | null> => {
  const config = getShiprocketConfig();
  const payload = await requestJson<ShiprocketLabel>(
    `${config.baseUrl}/courier/generate/label`,
    await getToken(config),
    { method: "POST", body: JSON.stringify({ shipment_id: [shipmentId] }) },
    false,
  );
  return payload.label_created === 1 && payload.label_url ? payload.label_url : null;
};

export const scheduleShiprocketPickup = async (
  shipmentId: number | string,
): Promise<boolean> => {
  const config = getShiprocketConfig();
  const payload = await requestJson<ShiprocketPickup>(
    `${config.baseUrl}/courier/generate/pickup`,
    await getToken(config),
    { method: "POST", body: JSON.stringify({ shipment_id: [shipmentId] }) },
    false,
  );
  return payload.pickup_status === 1;
};

export const getShiprocketTrackingUrl = async (
  awbNumber: string,
): Promise<string | null> => {
  const config = getShiprocketConfig();
  const payload = await requestJson<{
    tracking_data?: {
      track_url?: string;
      tracking_url?: string;
    };
  }>(
    `${config.baseUrl}/courier/track/awb/${encodeURIComponent(awbNumber)}`,
    await getToken(config),
    { method: "GET" },
  );
  const rawUrl =
    payload.tracking_data?.track_url ??
    payload.tracking_data?.tracking_url;
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

export const buildShiprocketOrderPayload = (
  input: Omit<ShiprocketOrderInput, "pickup_location" | "length" | "breadth" | "height">,
): ShiprocketOrderInput => {
  const config = getShiprocketConfig();
  return {
    ...input,
    pickup_location: config.pickupLocation,
    length: config.lengthCm,
    breadth: config.breadthCm,
    height: config.heightCm,
  };
};

export const getShiprocketFallbackWeightKg = (): number | null =>
  getShiprocketConfig().defaultWeightKg;

export const getShiprocketVolumetricDivisor = (): number =>
  getShiprocketConfig().volumetricDivisor;
