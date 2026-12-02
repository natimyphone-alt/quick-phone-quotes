// Service worker del MyPhone Hub: muestra las notificaciones aunque la app esté cerrada
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: "MyPhone Hub", cuerpo: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "MyPhone Hub", {
    body: d.cuerpo || "",
    icon: "/logom_png.png",
    badge: "/logom_png.png",
    data: { url: d.url || "/app" },
    vibrate: [200, 100, 200],
    tag: (d.titulo || "") + Date.now(),
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/app", self.location.origin).href;
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const t of tabs) {
      if (t.url.startsWith(self.location.origin)) { await t.focus(); return t.navigate(url); }
    }
    return self.clients.openWindow(url);
  })());
});
