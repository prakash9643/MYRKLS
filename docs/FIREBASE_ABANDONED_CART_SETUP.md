# Firebase abandoned-cart notifications

The storefront records cart changes only when browser notification permission is already `granted`. It does not prompt for permission. Cart snapshots are sent to Firebase HTTPS Functions; Firestore client access is denied by `firestore.rules`. No Shopify cart, checkout, or payment calls are changed.

## Configure and deploy

1. Select the Firebase project for the storefront and enable Cloud Firestore and Cloud Messaging.
2. Register a reCAPTCHA v3 site key in Firebase App Check and set `VITE_FIREBASE_APPCHECK_SITE_KEY`. Functions reject notification requests without a valid App Check token. Restrict the Functions endpoints to the storefront origin.
3. Configure the Functions parameters:
   - `STOREFRONT_ORIGIN`: exact public storefront origin (for example `https://myrkls.com`).
   - `ABANDONED_CART_DELAY_SECONDS`: omit for production (defaults to `900`); use `60` for one-minute test mode.
4. Link this workspace to the Firebase project with `firebase use <project-id>`, then deploy with `firebase deploy --only functions,firestore:rules`.
5. Set the Firebase web config, App Check site key, and VAPID key as documented in `.env.example`. The Functions base URL defaults from `VITE_FIREBASE_PROJECT_ID`; set `VITE_FIREBASE_FUNCTIONS_BASE_URL` only to override the default region/URL (or point at the local emulator).
6. Deploy the Shopify admin app with its Firebase Admin credentials configured (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`). The existing HMAC-verified `orders/create` webhook marks matching cart tokens as purchased in Firestore.
7. Keep `ABANDONED_CART_DELAY_SECONDS=900` in production. Reset it from `60` after completing test-mode checks.

Firebase Functions use the runtime service account and Cloud Tasks queue to schedule deliveries. No browser timer is used. Each successful cart mutation updates its Firestore snapshot and revision; stale scheduled tasks become no-ops. The Shopify order webhook increments the revision and marks the cart purchased. Push delivery is recorded in `notificationLogs`; invalid FCM registrations are deactivated.

## One-minute verification

Use a staging Firebase project and a browser profile where notifications are enabled. Configure the delay to `60`, open the cart and choose **Enable cart reminders**, then add an item. Verify the following in browser devtools / Firestore:

1. `trackAbandonedCartActivity` returns `status: scheduled` after the cart mutation.
2. `pushSubscriptions/{subscriptionId}` is active and contains the matching anonymous session ID.
3. `abandonedCarts/{cartDocId}` contains the sanitized cart lines, Shopify cart ID, subscription reference, revision, activity timestamp, and `sendAt`.
4. `notificationLogs` contains `abandoned_cart_scheduled`.
5. Wait over 60 seconds with no cart changes or completed order; the log should become `sent` and the browser receives the notification.
6. Click it; the service worker navigates to `https://<storefront-origin>/?cart-recovery=1`, where the existing Shopify cart is restored from local storage.
7. Repeat while changing the cart before the delay, clearing the cart, opting out, or completing a Shopify order; confirm the old task is suppressed and no push is sent.

This repository can validate payload handling, timer defaults, client/admin builds, and tests locally. Actual FCM delivery, Firestore writes, Cloud Tasks scheduling, and click behavior require deployed Firebase configuration and a permission-granted browser, so they cannot be claimed as completed by local tests alone.
