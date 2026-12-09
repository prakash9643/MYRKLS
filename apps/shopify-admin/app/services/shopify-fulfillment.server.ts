import type { AdminGraphqlClient } from "./shopify-admin.server";

interface FulfillmentOrderNode {
  id: string;
  status: string;
  lineItems: { nodes: Array<{ remainingQuantity: number }> };
}

interface ExistingFulfillment {
  id: string;
  trackingInfo: Array<{ number: string | null }>;
}

interface OrderFulfillmentQuery {
  order: {
    fulfillmentOrders: {
      nodes: FulfillmentOrderNode[];
      pageInfo: { hasNextPage: boolean };
    };
    fulfillments: {
      nodes: ExistingFulfillment[];
      pageInfo: { hasNextPage: boolean };
    };
  } | null;
}

interface ShopifyGraphqlEnvelope<T> {
  data?: T;
  errors?: Array<{ message?: string }>;
}

const ORDER_FULFILLMENT_QUERY = `#graphql
  query LogisticsOrderFulfillment($id: ID!) {
    order(id: $id) {
      fulfillmentOrders(first: 50) {
        nodes {
          id
          status
          lineItems(first: 250) {
            nodes { remainingQuantity }
          }
        }
        pageInfo { hasNextPage }
      }
      fulfillments(first: 100) {
        nodes {
          id
          trackingInfo(first: 10) { number }
        }
        pageInfo { hasNextPage }
      }
    }
  }
`;

const CREATE_FULFILLMENT_MUTATION = `#graphql
  mutation CreateLogisticsFulfillment($fulfillment: FulfillmentInput!) {
    fulfillmentCreate(fulfillment: $fulfillment) {
      fulfillment { id status trackingInfo(first: 10) { number company url } }
      userErrors { field message }
    }
  }
`;

const readGraphql = async <T>(
  admin: AdminGraphqlClient,
  query: string,
  variables: Record<string, unknown>,
): Promise<T> => {
  const response = await admin.graphql(query, { variables });
  if (!response.ok) throw new Error(`Shopify Admin API returned HTTP ${response.status}.`);
  const envelope = (await response.json()) as ShopifyGraphqlEnvelope<T>;
  if (envelope.errors?.length) throw new Error("Shopify Admin GraphQL rejected the fulfillment operation.");
  if (!envelope.data) throw new Error("Shopify Admin GraphQL returned no fulfillment data.");
  return envelope.data;
};

export const createShopifyFulfillment = async (
  admin: AdminGraphqlClient,
  input: {
    orderGid: string;
    awbNumber: string;
    courierName: string;
    trackingUrl: string | null;
  },
): Promise<string> => {
  const data = await readGraphql<OrderFulfillmentQuery>(
    admin,
    ORDER_FULFILLMENT_QUERY,
    { id: input.orderGid },
  );
  const order = data.order;
  if (!order) throw new Error("Shopify order is not accessible to the app.");
  if (
    order.fulfillmentOrders.pageInfo.hasNextPage ||
    order.fulfillments.pageInfo.hasNextPage
  ) {
    throw new Error("Shopify order fulfillment data exceeds the safe automated lookup limit.");
  }

  const existing = order.fulfillments.nodes.find((fulfillment) =>
    fulfillment.trackingInfo.some((tracking) => tracking.number === input.awbNumber)
  );
  if (existing) return existing.id;

  const openOrders = order.fulfillmentOrders.nodes.filter(
    (fulfillmentOrder) =>
      ["OPEN", "IN_PROGRESS"].includes(fulfillmentOrder.status) &&
      fulfillmentOrder.lineItems.nodes.some((line) => line.remainingQuantity > 0),
  );
  if (openOrders.length !== 1) {
    throw new Error(
      openOrders.length === 0
        ? "Shopify has no unfulfilled fulfillment order for this shipment."
        : "Shopify order spans multiple fulfillment orders; manual fulfillment review is required.",
    );
  }

  const result = await readGraphql<{
    fulfillmentCreate: {
      fulfillment: { id: string } | null;
      userErrors: Array<{ field: string[]; message: string }>;
    };
  }>(admin, CREATE_FULFILLMENT_MUTATION, {
    fulfillment: {
      lineItemsByFulfillmentOrder: [
        { fulfillmentOrderId: openOrders[0].id },
      ],
      trackingInfo: {
        company: input.courierName,
        number: input.awbNumber,
        ...(input.trackingUrl ? { url: input.trackingUrl } : {}),
      },
      notifyCustomer: false,
    },
  });

  const payload = result.fulfillmentCreate;
  if (payload.userErrors.length > 0 || !payload.fulfillment?.id) {
    throw new Error("Shopify did not create the fulfillment.");
  }
  return payload.fulfillment.id;
};
