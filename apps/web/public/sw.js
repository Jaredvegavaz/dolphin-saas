const SHELL_CACHE_NAME = "dolphin-shell-v3";
const SHELL_ROUTES = ["/pos", "/cocina", "/meseros"];

/** Reaching one of these means nobody is signed in: the saved screens are no longer theirs. */
const SIGNED_OUT_ROUTES = ["/login", "/acceso"];
/** A connected Wi-Fi without internet can hang for minutes. */
const NAVIGATION_TIMEOUT_MS = 8000;

function isShellRoute(pathname) {
  return SHELL_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

function isCacheableStaticAsset(pathname) {
  return pathname.startsWith("/_next/static/") || /^\/manifest(-[a-z]+)?\.json$/.test(pathname);
}

/** Saves a screen with the files it needs, so that it opens complete without internet. */
async function saveShell(cache, route, response) {
  await cache.put(route, response.clone());
  const html = await response.text();
  const assets = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+\.(?:js|css|woff2)/g));
  await Promise.allSettled(
    [...assets].map(async (asset) => {
      if (!(await cache.match(asset))) await cache.add(asset);
    }),
  );
}

async function forgetShells() {
  const cache = await caches.open(SHELL_CACHE_NAME);
  await Promise.all(SHELL_ROUTES.map((route) => cache.delete(route)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("dolphin-shell-") && key !== SHELL_CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** The screen was opened before this worker existed, so it asks to be saved. */
async function saveShellByName(route) {
  if (!SHELL_ROUTES.includes(route)) return;
  const response = await fetch(route, { credentials: "same-origin" });
  if (!response.ok || response.redirected || response.type !== "basic") return;
  await saveShell(await caches.open(SHELL_CACHE_NAME), route, response);
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "SAVE_SHELL") {
    event.waitUntil(saveShellByName(event.data.route).catch(() => undefined));
  }
});

async function cacheFirst(request) {
  const cache = await caches.open(SHELL_CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") await cache.put(request, response.clone());
  return response;
}

function fetchWithTimeout(request) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), NAVIGATION_TIMEOUT_MS);
    fetch(request)
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

async function networkFirst(event, pathname) {
  const cache = await caches.open(SHELL_CACHE_NAME);
  const route = SHELL_ROUTES.find(
    (candidate) => pathname === candidate || pathname.startsWith(`${candidate}/`),
  );
  const saved = route ? await cache.match(route) : undefined;
  try {
    // With nothing saved, waiting is better than an error.
    const response = await (saved ? fetchWithTimeout(event.request) : fetch(event.request));
    // An address with an account in it would open that same account days later.
    const isPlainShell = pathname === route && !new URL(event.request.url).search;
    if (isPlainShell && response.ok && response.type === "basic") {
      event.waitUntil(saveShell(cache, route, response.clone()));
    }
    return response;
  } catch {
    if (saved) return saved;
    return new Response("Sin internet. Abre esta pantalla otra vez cuando vuelva.", {
      status: 503,
      statusText: "Service Unavailable",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never intercept API calls, SSE streams, or auth endpoints
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  const acceptHeader = request.headers.get("accept") || "";
  if (acceptHeader.includes("text/event-stream")) {
    return;
  }

  if (isCacheableStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (SIGNED_OUT_ROUTES.some((route) => url.pathname.startsWith(route))) {
    event.waitUntil(forgetShells());
    return;
  }

  if (request.mode === "navigate" && isShellRoute(url.pathname)) {
    event.respondWith(networkFirst(event, url.pathname));
  }
});

/**
 * The kitchen finished an order. This runs with Dolphin closed and the phone locked. Every message
 * must show something: iPhone takes the permission away from apps that receive in silence.
 */
self.addEventListener("push", (event) => {
  let alert = {};
  try {
    alert = event.data?.json() ?? {};
  } catch {
    // A broken message still says that there is something to pick up.
  }
  event.waitUntil(
    self.registration.showNotification(alert.title ?? "Pedido listo", {
      body: alert.body ?? "Pásalo a recoger a cocina",
      tag: alert.tag ?? "ready-order",
      // The same order ready again, with a new round, has to ring again.
      renotify: true,
      requireInteraction: true,
      vibrate: [400, 150, 400, 150, 400],
      icon: "/marca/meseros-192.png",
      badge: "/marca/aviso-96.png",
      lang: "es-MX",
      data: { url: alert.url ?? "/meseros", shownAt: Date.now() },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? "/meseros";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).pathname.startsWith("/meseros"));
      if (!open) return self.clients.openWindow(url);
      open.postMessage({ type: "OPEN_READY" });
      return open.focus();
    })(),
  );
});
