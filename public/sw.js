/* Study Coach service worker.
 *
 * Responsibilities:
 *  - display study reminders pushed by the server (tab closed)
 *  - de-duplicate them locally, so a retried or doubled push shows once
 *  - let the student start studying straight from the banner, which opens the
 *    planner with that session's existing timer already started
 *  - focus or open the planner when the notification is clicked
 *
 * Keep this file dependency-free: it runs in a separate global scope with no
 * bundler.
 */

const PLANNER_URL = "/planner";
const SHOWN_CACHE = "study-coach-shown-reminders";

/* A delivery tag is stable per event. If the push service retries the same
 * message (at-least-once delivery) we must not show a second banner. */
async function alreadyShown(tag) {
  if (!tag) return false;
  try {
    const cache = await caches.open(SHOWN_CACHE);
    const hit = await cache.match(new Request(tag));
    return Boolean(hit);
  } catch {
    // Cache API unavailable: fall back to showing, which is the safe choice.
    return false;
  }
}

async function rememberShown(tag) {
  if (!tag) return;
  try {
    const cache = await caches.open(SHOWN_CACHE);
    await cache.put(new Request(tag), new Response(String(Date.now())));
    // Keep the bookkeeping bounded.
    const keys = await cache.keys();
    if (keys.length > 200) {
      await Promise.all(keys.slice(0, keys.length - 200).map((k) => cache.delete(k)));
    }
  } catch {
    // Ignore: de-duplication is best effort on the client, the server is
    // authoritative and also records one delivery row per device.
  }
}

self.addEventListener("install", () => {
  // Take over as soon as possible: a reminder must not miss the tab because an
  // older worker is still waiting for every client to close.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const tag = data.activityId
    ? `study-reminder-${data.activityId}`
    : `study-reminder-${Date.now()}`;

  const title = data.title || "Study reminder";
  const body = data.body || "You have a scheduled study session due now.";
  const url = data.url || PLANNER_URL;

  const options = {
    body,
    icon: "/icon.svg",
    badge: "/icon.svg",
    // `tag` collapses repeat notifications for the same reminder into one.
    tag,
    renotify: false,
    requireInteraction: false,
    timestamp: Date.now(),
    // Read by notificationclick below. Must be plain data.
    data: {
      url,
      activityId: data.activityId || null,
      startStudying: Boolean(data.activityId),
    },
    actions: data.activityId
      ? [
          { action: "start", title: "Start studying" },
          { action: "open", title: "Open planner" },
        ]
      : [{ action: "open", title: "Open planner" }],
  };

  event.waitUntil(
    (async () => {
      if (await alreadyShown(tag)) {
        return;
      }
      try {
        await self.registration.showNotification(title, options);
        await rememberShown(tag);
      } catch (error) {
        // Surface the reason in the worker console instead of failing silently;
        // a notification that cannot be shown is a configuration problem the
        // developer needs to see.
        console.error("[sw] showNotification failed", error);
        throw error;
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const startStudying =
    event.action === "start" && Boolean(data.activityId);
  const target = new URL(
    startStudying
      ? `${PLANNER_URL}?start=${encodeURIComponent(data.activityId)}`
      : data.url || PLANNER_URL,
    self.location.origin,
  ).href;

  event.waitUntil(
    (async () => {
      // `clients` is not a global in a module/push worker in every browser.
      const windows = await (self.clients
        ? self.clients.matchAll({ type: "window", includeUncontrolled: true })
        : Promise.resolve([]));

      for (const client of windows) {
        // Focus an existing planner tab rather than opening a duplicate.
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          try {
            await client.focus();
            if ("navigate" in client) {
              await client.navigate(target).catch(() => undefined);
            }
            return;
          } catch {
            // Fall through to opening a window.
          }
        }
      }

      if (self.clients && self.clients.openWindow) {
        await self.clients.openWindow(target);
      }
    })(),
  );
});
