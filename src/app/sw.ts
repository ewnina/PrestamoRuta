/// <reference lib="webworker" />
import { CacheFirst, ExpirationPlugin, NetworkOnly, Serwist, StaleWhileRevalidate } from "serwist";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

/*
 * SEGURIDAD: este service worker solo guarda archivos ESTÁTICOS (JS/CSS/íconos/fuentes y la
 * página /offline). Nunca se cachean respuestas de la API ni HTML renderizado por el servidor,
 * porque contienen datos de clientes. Los datos viven en IndexedDB (cifrados), no en la Cache API.
 */
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // La nueva versión espera a que el usuario confirme (mensaje SKIP_WAITING) para no interrumpir un cobro.
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
      handler: new CacheFirst({
        cacheName: "lms-next-static",
        plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 })],
      }),
    },
    {
      matcher: ({ sameOrigin, url }) => sameOrigin && /\.(?:png|jpg|jpeg|svg|ico|webp|woff2?|ttf)$/i.test(url.pathname),
      handler: new StaleWhileRevalidate({
        cacheName: "lms-estaticos",
        plugins: [new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 30 * 24 * 60 * 60 })],
      }),
    },
    {
      // Navegación: siempre a la red; si falla, se sirve /offline (ver `fallbacks`).
      matcher: ({ request }) => request.mode === "navigate",
      handler: new NetworkOnly(),
    },
  ],
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

// Background Sync (no existe en iOS): pide a las pestañas abiertas que sincronicen.
self.addEventListener("sync", (event) => {
  const e = event as ExtendableEvent & { tag?: string };
  if (e.tag !== "lms-sync") return;
  e.waitUntil(
    self.clients
      .matchAll({ includeUncontrolled: true, type: "window" })
      .then((clientes) => clientes.forEach((c) => c.postMessage({ type: "LMS_SYNC" }))),
  );
});
