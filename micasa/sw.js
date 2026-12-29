// MiCasa ist nach /hausly umgezogen, der alte Dienst meldet sich ab.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.registration.unregister()));
