/* Uriel — tiene in memoria l'app per usarla senza internet.
   Quando cambi un file, aumenta il numero di VERSIONE così i telefoni prendono la novità. */
const VERSIONE = "uriel-43";
// (il motore resta in una memoria separata che non si cancella ai cambi di versione)
const BASE = ["./", "index.html", "app.js", "cloud.js", "manifest.webmanifest", "face.jpg", "icon-180.png", "icon-192.png", "icon-512.png", "conoscenze/indice.json"];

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

  /* immagini del mazzo di Christian: salvate una volta per sempre (non cambiano con le versioni) */
  if (url.origin === location.origin && /\/carte\/\d\d\.jpg$/.test(url.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open("mazzo-uriel");
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    })());
    return;
  }
  /* file dell'app: prima la copia locale, poi aggiorna in sottofondo */
  if (url.origin === location.origin) {
    /* prima internet (così gli aggiornamenti arrivano subito), poi la copia locale se manca la rete */
    e.respondWith((async () => {
      const c = await caches.open(VERSIONE);
      try {
        const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 4000);
        const r = await fetch(req, { cache: "no-cache", signal: ctrl.signal }); clearTimeout(t);
        if (r.ok) { c.put(req, r.clone()); return r; }
      } catch (err) {}
      return (await c.match(req, { ignoreSearch: true })) || (await c.match("index.html")) || Response.error();
    })());
    return;
  }

  /* motore WebLLM dal CDN: una volta scaricato resta in memoria */
  if (url.hostname === "cdn.jsdelivr.net" || url.hostname === "cdnjs.cloudflare.com") {
    e.respondWith((async () => {
      const c = await caches.open("uriel-motore");
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    })());
  }
  /* mappe (strade, topografica, sentieri): le zone viste restano salvate per l'uso offline.
     Teniamo al massimo circa 6000 riquadri: oltre, cancelliamo i più vecchi. */
  if (/(^|\.)tile\.openstreetmap\.org$|(^|\.)tile\.opentopomap\.org$|^tile\.waymarkedtrails\.org$/.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open("mappe-uriel");
      const hit = await c.match(req, { ignoreVary: true });
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok) { await c.put(req, r.clone()); if (Math.random() < 0.02) { const k = await c.keys(); if (k.length > 6000) for (const x of k.slice(0, k.length - 5000)) await c.delete(x); } }
        return r;
      } catch (err) { return new Response("", { status: 504 }); }
    })());
    return;
  }
  /* immagini dei tarocchi da Wikimedia Commons: salvate per sempre, così si vedono offline.
     La memoria "carte-uriel" non si cancella ai cambi di versione. */
  if (url.hostname === "commons.wikimedia.org" && url.pathname.startsWith("/wiki/Special:FilePath/") || url.hostname === "upload.wikimedia.org") {
    e.respondWith((async () => {
      const c = await caches.open("carte-uriel");
      const hit = await c.match(req, { ignoreVary: true });
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok || r.type === "opaque") c.put(req, r.clone());
      return r;
    })());
    return;
  }
  /* il resto (pesi del modello, Wikipedia) passa diretto: i pesi li conserva WebLLM da solo */
});
