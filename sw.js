// Hält die Sammlung auf dem Gerät vor, damit sie auch bei schlechtem Netz aufgeht.
// Geliefert wird sofort aus dem Vorrat, im Hintergrund wird er aufgefrischt:
// Eine Änderung ist also beim zweiten Öffnen zu sehen.
const VORRAT = "sing-1";
const DATEIEN = [
  "./", "index.html", "app.css", "app.js", "thema.js", "lieder.js",
  "vendor/abcjs-basic-min.js", "vendor/qrcode.js",
  "manifest.webmanifest", "icon.svg", "icon-180.png", "icon-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VORRAT).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== VORRAT).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const anfrage = e.request;
  if (anfrage.method !== "GET" || new URL(anfrage.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VORRAT).then(async (vorrat) => {
      const gemerkt = await vorrat.match(anfrage, { ignoreSearch: true });
      const frisch = fetch(anfrage, { cache: "no-cache" })
        .then((antwort) => {
          if (antwort.ok) vorrat.put(anfrage, antwort.clone());
          return antwort;
        })
        .catch(() => gemerkt);
      if (gemerkt) { e.waitUntil(frisch); return gemerkt; }
      return frisch;
    })
  );
});
