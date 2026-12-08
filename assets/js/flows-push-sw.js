(() => {
  "use strict";
  const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  const home = "/flows/waterfall/";
  const target = (v) => (typeof v === "string" && v.startsWith("/flows/") && !v.startsWith("//") ? v : home);

  self.addEventListener("install", () => { self.skipWaiting(); });

  self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });

  self.addEventListener("push", (event) => {
    let d = null;
    try { d = event.data ? event.data.json() : null; } catch { d = null; }
    const ok = d && typeof d === "object" && d.v === 1;
    const title = (ok && text(d.title, 120)) || "Waterfall";
    const options = {
      body: ok ? text(d.body, 300) : "A cluster turned strong.",
      tag: (ok && text(d.tag, 120)) || "fall",
      renotify: true,
      timestamp: ok && Number.isFinite(d.ts) ? d.ts : Date.now(),
      data: { url: target(ok ? d.url : null) },
    };
    event.waitUntil(self.registration.showNotification(title, options));
  });

  self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const url = new URL(target(event.notification.data && event.notification.data.url), self.location.origin).href;
    event.waitUntil((async () => {
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of open) {
        if (c.url.startsWith(self.location.origin + home)) {
          await c.focus();
          if (typeof c.navigate === "function" && c.url !== url) await c.navigate(url);
          return;
        }
      }
      await self.clients.openWindow(url);
    })());
  });
})();
