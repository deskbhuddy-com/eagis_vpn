/* ============================================================================
 * GRADE 12 STUDENT PORTAL — LIGHTWEIGHT SERVICE WORKER (sw.js)
 * ============================================================================
 * Caches the portal shell so students can launch full-screen from their Home
 * Screen and view their cached timetable even when campus Wi-Fi drops.
 * Note: Requires hosting over HTTPS (or localhost for testing).
 * ============================================================================ */

const CACHE_NAME = "index.html";
const APP_SHELL_URLS = [
  "./",
  "./index.html",
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL_URLS).catch(() => {
        // Gracefully ignore missing optional paths during install
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Only handle GET requests; let Google Apps Script POST syncs go straight to network
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Skip Google Apps Script live API calls (portal caches datasets in localStorage)
  if (url.hostname.includes("script.google.com") || url.hostname.includes("googleusercontent.com")) {
    return;
  }

  // Navigation requests (HTML pages): Network-first with offline cache fallback
  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() =>
          caches.match(req).then((cached) => {
            if (cached) return cached;
            return caches.match("./index.html") || caches.match("./");
          })
        )
    );
    return;
  }

  // Same-origin assets & Google Fonts: Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((networkRes) => {
          if (networkRes && (networkRes.ok || networkRes.type === "opaque")) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return networkRes;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
