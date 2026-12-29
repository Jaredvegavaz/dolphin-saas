const SHELL_CACHE_NAME = "dolphin-shell-v2";
const SHELL_ROUTES = ["/pos", "/cocina", "/meseros"];

function isShellRoute(pathname) {
  return SHELL_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

function isCacheableStaticAsset(pathname) {
  return pathname.startsWith("/_next/static/") || /^\/manifest(-[a-z]+)?\.json$/.test(pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ROUTES.map((route) =>
            fetch(route, { credentials: "same-origin" }).then((response) => {
              if (response.ok && response.type === "basic") {
                return cache.put(route, response);
              }
              return undefined;
            }),
          ),
        ),
      )
      .finally(() => self.skipWaiting()),
  );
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

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function networkFirst(request, fallbackPathname) {
  const cache = await caches.open(SHELL_CACHE_NAME);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok && networkResponse.type === "basic") {
      await cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    const cachedExact = await cache.match(request);
    if (cachedExact) {
      return cachedExact;
    }
    if (fallbackPathname) {
      const matchedRoute = SHELL_ROUTES.find(
        (route) =>
          fallbackPathname === route || fallbackPathname.startsWith(`${route}/`),
      );
      if (matchedRoute) {
        const cachedShell = await cache.match(matchedRoute);
        if (cachedShell) {
          return cachedShell;
        }
      }
    }
    return new Response("Sin conexión. Los cambios locales se sincronizarán al reconectar.", {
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
    event.respondWith(networkFirst(request, null));
    return;
  }

  if (request.mode === "navigate" && isShellRoute(url.pathname)) {
    event.respondWith(networkFirst(request, url.pathname));
  }
});
