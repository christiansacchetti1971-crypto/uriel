/* Uriel — tiene in memoria l'app per usarla senza internet.
   Quando cambi un file, aumenta il numero di VERSIONE così i telefoni prendono la novità. */
const VERSIONE = "uriel-7";
// (il motore resta in una memoria separata che non si cancella ai cambi di versione)
const BASE = ["./", "index.html", "app.js", "manifest.webmanifest", "face.jpg", "icon-180.png", "icon-192.png", "icon-512.png", "conoscenze/indice.json"];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSIONE);
    await c.addAll(BASE);
    try {
      const ind = await (await fetch("conoscenze/indice.json", { cache: "no-store" })).json();
      await c.addAll((ind.moduli || []).map(f => "conoscenze/" + f));
    } catch (err) {}
    self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSIONE && k.startsWith("uriel-") && !k.endsWith("-motore")) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  /* file dell'app: prima la copia locale, poi aggiorna in sottofondo */
  if (url.origin === location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(VERSIONE);
      const hit = await c.match(req, { ignoreSearch: true });
      const rete = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => null);
      return hit || (await rete) || (await c.match("index.html")) || Response.error();
    })());
    return;
  }

  /* motore WebLLM dal CDN: una volta scaricato resta in memoria */
  if (url.hostname === "cdn.jsdelivr.net") {
    e.respondWith((async () => {
      const c = await caches.open("uriel-motore");
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    })());
  }
  /* il resto (pesi del modello, Wikipedia) passa diretto: i pesi li conserva WebLLM da solo */
});
