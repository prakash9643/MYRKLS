import { timingSafeEqual } from "node:crypto";
import type { LoaderFunctionArgs } from "react-router";
import { processPendingShiprocketOrders } from "../services/order-shipping.server";

const isAuthorizedCronRequest = (request: Request): boolean => {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || !authorization.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
};

export async function loader({ request }: LoaderFunctionArgs) {
  if (!isAuthorizedCronRequest(request)) {
    return new Response("Unauthorized.", { status: 401 });
  }

  const result = await processPendingShiprocketOrders();
  return Response.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
