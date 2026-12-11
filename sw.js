/* ТазаАуа — Service Worker: офлайн жұмыс және фондағы ластану ескертулері */
const VERSION = "taza-v1";
const SHELL = [
  "./", "index.html", "monitor.html", "map.html", "solutions.html", "health.html", "report.html", "about.html",
  "assets/style.css", "assets/common.js", "assets/live.js", "assets/tools.js",
  "assets/logo-mark.svg", "assets/logo-emblem.svg", "assets/logo.svg",
  "assets/icon-192.png", "assets/icon-512.png", "manifest.webmanifest",
];
const API = "air-quality-api.open-meteo.com";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== "taza-settings" && k !== "taza-runtime").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Ауа деректері: алдымен желі, болмаса соңғы сақталған жауап
  if (url.hostname === API) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open("taza-runtime").then((c) => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Сайттың өз файлдары: бірден кэштен, фонда жаңарту
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req, { ignoreSearch: req.mode === "navigate" }).then((hit) => {
        const net = fetch(req).then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
          return res;
        }).catch(() => hit || caches.match("index.html"));
        return hit || net;
      })
    );
    return;
  }

  // Қаріптер, карта кітапханасы: кэш, сосын желі
  if (/fonts\.(googleapis|gstatic)\.com|unpkg\.com/.test(url.hostname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open("taza-runtime").then((c) => c.put(req, copy));
        return res;
      }))
    );
  }
});

// ---------- Фондағы тексеру (Android, орнатылған қосымша) ----------
const CITIES = [
  ["Алматы", 43.238, 76.889], ["Астана", 51.169, 71.449], ["Шымкент", 42.341, 69.590], ["Қарағанды", 49.806, 73.085],
  ["Теміртау", 50.054, 72.964], ["Өскемен", 49.948, 82.628], ["Павлодар", 52.287, 76.967], ["Семей", 50.411, 80.227],
  ["Ақтөбе", 50.283, 57.167], ["Атырау", 47.094, 51.924], ["Қостанай", 53.214, 63.624], ["Тараз", 42.900, 71.367],
];
const LEVELS = [[9, "Жақсы"], [35.4, "Орташа"], [55.4, "Сезімтал топтарға зиянды"], [125.4, "Зиянды"], [225.4, "Өте зиянды"], [Infinity, "Қауіпті"]];

async function backgroundCheck() {
  const c = await caches.open("taza-settings");
  const r = await c.match("settings.json");
  if (!r) return;
  const cfg = await r.json();
  if (!cfg.on) return;
  const [name, lat, lon] = CITIES[cfg.city] || CITIES[0];
  const res = await fetch(`https://${API}/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5&timezone=auto`);
  const j = await res.json();
  const pm = j.current.pm2_5;
  const stamp = j.current.time.slice(0, 13) + "|" + cfg.city;
  if (pm > cfg.th && cfg.last !== stamp) {
    const label = LEVELS.find(([m]) => pm <= m)[1];
    await self.registration.showNotification(`${name}: ${label.toLowerCase()}`, {
      body: `PM2.5 ${Math.round(pm * 10) / 10} мкг/м³ — ДДСҰ нормасынан ${(pm / 15).toFixed(1).replace(".", ",")} есе жоғары.`,
      icon: "assets/icon-192.png", badge: "assets/icon-192.png", tag: "taza-air", lang: "kk",
    });
    cfg.last = stamp;
    await c.put("settings.json", new Response(JSON.stringify(cfg), { headers: { "Content-Type": "application/json" } }));
  }
}

self.addEventListener("periodicsync", (e) => {
  if (e.tag === "taza-air") e.waitUntil(backgroundCheck().catch(() => {}));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((list) => {
    for (const w of list) if ("focus" in w) return w.focus();
    return self.clients.openWindow("monitor.html");
  }));
});
