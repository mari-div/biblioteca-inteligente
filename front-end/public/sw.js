/* Service worker de Biblioteca Inteligente.
 *
 * Qué hace: deja la aplicación (HTML, JS y CSS) disponible sin conexión.
 * Qué NO hace, a propósito:
 *  - No toca nunca /api: los datos de préstamos, usuarios y sesión no se guardan aquí.
 *  - No guarda portadas ni fuentes de otros dominios: sin conexión la app usa su portada de reserva y la tipografía del sistema.
 * Si cambias este archivo, sube VERSION para que los navegadores descarten la caché anterior.
 */
const VERSION = "bi-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icon-192.png"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const peticion = evento.request;
  if (peticion.method !== "GET") return;
  const url = new URL(peticion.url);
  if (url.origin !== self.location.origin) return;       // portadas, fuentes y APIs externas: red normal
  if (url.pathname.startsWith("/api")) return;            // la API nunca pasa por la caché

  // Navegación: primero la red (para ver siempre la versión nueva); sin conexión, la última copia del HTML.
  if (peticion.mode === "navigate") {
    evento.respondWith(
      fetch(peticion)
        .then((respuesta) => {
          const copia = respuesta.clone();
          caches.open(VERSION).then((cache) => cache.put("/", copia));
          return respuesta;
        })
        .catch(() => caches.match("/"))
    );
    return;
  }

  // Archivos propios (JS y CSS llevan un hash en el nombre, así que la copia nunca queda vieja): primero la caché.
  evento.respondWith(
    caches.match(peticion).then((guardado) => {
      if (guardado) return guardado;
      return fetch(peticion).then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(VERSION).then((cache) => cache.put(peticion, copia));
        }
        return respuesta;
      });
    })
  );
});

// Al pulsar un aviso (p. ej. un recordatorio de devolución) se enfoca la app o se abre.
self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      if (ventanas.length) return ventanas[0].focus();
      return self.clients.openWindow("/");
    })
  );
});
