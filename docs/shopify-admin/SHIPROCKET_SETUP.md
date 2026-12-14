# Shiprocket order automation

The Shopify `orders/create` webhook now durably queues each order and returns without waiting on carrier APIs. A Vercel Cron worker processes queued shipments, checks live courier serviceability, chooses the lowest eligible rate, creates the Shiprocket order and AWB, then syncs tracking details to a Shopify fulfillment. Failed Shopify fulfillment updates can resume without creating another shipment. Ambiguous Shiprocket order/AWB requests are held for manual review instead of being retried and duplicated.

Automation is **disabled by default**. No live Shiprocket requests, shipments, database migrations, or deployments were performed as part of this change.

## Enablement checklist

1. Apply the new `LogisticsShipment` migration to the admin app's PostgreSQL database with `npm run db:migrate`.
2. Deploy the Shopify admin app with `apps/shopify-admin` as its Vercel project root so its `vercel.json` Cron schedule is installed.
3. Configure a strong `CRON_SECRET` in Vercel. The worker rejects requests without the matching bearer token.
4. Set the private server environment variables shown in `.env.example`. `SHIPROCKET_DEFAULT_WEIGHT_KG` is required if any Shopify line item is missing its product weight in grams. Confirm pickup postcode, packaging dimensions, and weight units with the merchant/carrier.
5. Keep `SHIPROCKET_SCHEDULE_PICKUP=false` unless pickup creation has been separately approved.
6. Confirm the app's Shopify scopes include `read_orders`, `read_merchant_managed_fulfillment_orders`, and `write_merchant_managed_fulfillment_orders`. Reauthorize the app after changing scopes.
7. Verify the pickup location, package data, taxes, and payment-gateway names with the merchant. The automation only accepts INR orders with a confirmed paid status or an explicitly recognized COD gateway; uncertain cases become `manual_review`.
8. Only set `SHIPROCKET_AUTOMATION_ENABLED=true` after the above checks and an explicitly authorized test. Do not use a Shopify test order for this: test orders are deliberately skipped.

The scheduled worker runs once per minute and processes one order per invocation. Confirm the Vercel plan supports minute-level Cron jobs and allow enough function execution time for the configured Shiprocket request timeout.

The worker uses Shopify's stored offline Admin API session; Shiprocket credentials remain server-side. Only the order/address/line-item fields needed for shipment creation are queued; the snapshot is stored only while processing/retries require it and is cleared after completion or manual review. Shipment records retain the selected courier/rate, Shiprocket identifiers, AWB, tracking/label links, retry count, and status/error details. `manual_review` records require an operator to check Shiprocket before attempting recovery.

## Status and retry behavior

- `pending` / `selecting_courier`: safe to retry on the next scheduled worker run.
- `shipment_created`: resume AWB assignment without creating another Shiprocket order.
- `awb_assigned` / `fulfillment_retry`: resume Shopify fulfillment synchronization; an existing fulfillment with the same AWB is detected before creating another.
- `creating_shiprocket_order` / `assigning_awb` after an interrupted request: move to `manual_review`; the external result may be ambiguous.
- `fulfilled`, `skipped`, and `manual_review`: terminal for automatic processing.

Courier selection uses the live returned rate, excludes blocked and ineligible services, checks COD and returned weight limits, and uses ETA only to break equal-rate ties. Orders that are cancelled, test, already fulfilled, unpaid/uncertain, non-INR, outside India, or missing required address/package data are not automatically shipped.

## Verification report

- Shopify admin test suite: **44 tests passed**.
- Courier selection and volumetric-weight tests: **passed**.
- Authenticated cron route and durable webhook queue tests: **passed**.
- Order workflow test with mocked Shopify/Shiprocket APIs: **passed**; verifies courier check, one Shiprocket order/AWB, Shopify fulfillment sync, and duplicate webhook suppression.
- Ambiguous Shiprocket order-create failure test: **passed**; verifies the non-idempotent create request is not retried.
- Admin TypeScript check, production build, and Prisma schema validation: **passed**.
- Live Shiprocket API calls, live shipment, merchant scope authorization, and production database migration: **not performed**. The system remains disabled until configured and explicitly authorized.
