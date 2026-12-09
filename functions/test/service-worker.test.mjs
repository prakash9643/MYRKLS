import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

const loadServiceWorker = async (clients) => {
  const source = await readFile(new URL("../../public/firebase-messaging-sw.js", import.meta.url), "utf8");
  const listeners = new Map();
  const self = {
    location: { origin: "https://myrkls.example" },
    clients,
    addEventListener: (name, callback) => listeners.set(name, callback),
  };
  runInNewContext(source, {
    URL,
    URLSearchParams,
    importScripts: () => undefined,
    location: { search: "" },
    self,
  });
  return listeners.get("notificationclick");
};

test("notification click navigates an open storefront tab to the recovery URL", async () => {
  let navigatedTo;
  let focused = false;
  let closed = false;
  const click = await loadServiceWorker({
    matchAll: async () => [{
      url: "https://myrkls.example/collections/all",
      navigate: async (url) => {
        navigatedTo = url;
        return { focus: async () => { focused = true; } };
      },
    }],
    openWindow: async () => assert.fail("Should reuse the open tab."),
  });
  let pending;
  click({
    notification: {
      close: () => { closed = true; },
      data: { link: "/?cart-recovery=1" },
    },
    waitUntil: (promise) => { pending = promise; },
  });
  await pending;
  assert.equal(closed, true);
  assert.equal(navigatedTo, "https://myrkls.example/?cart-recovery=1");
  assert.equal(focused, true);
});

test("notification click opens the storefront recovery URL when no tab is open", async () => {
  let openedUrl;
  const click = await loadServiceWorker({
    matchAll: async () => [],
    openWindow: async (url) => { openedUrl = url; },
  });
  let pending;
  click({
    notification: { close: () => undefined, data: { link: "https://myrkls.example/?cart-recovery=1" } },
    waitUntil: (promise) => { pending = promise; },
  });
  await pending;
  assert.equal(openedUrl, "https://myrkls.example/?cart-recovery=1");
});
