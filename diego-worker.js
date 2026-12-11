/* Voce Diego per Uriel — da incollare in un Worker di Cloudflare (gratis).
   Uriel chiama:  https://TUO-WORKER.workers.dev/?t=testo&r=-6&p=-2
   e riceve un MP3 detto da Diego, la voce neurale maschile italiana di Microsoft. */
const TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const VER = "143.0.3650.75";
/* Microsoft vuole il nome lungo: col nome corto ignora la voce e parla con una voce femminile */
const VOCE = "Microsoft Server Speech Text to Speech Voice (it-IT, DiegoNeural)";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };

async function gec() {
  let s = Math.floor(Date.now() / 1000) + 11644473600;
  s -= s % 300;
  const dati = new TextEncoder().encode((BigInt(s) * 10000000n).toString() + TOKEN);
  const h = await crypto.subtle.digest("SHA-256", dati);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}
const id = () => crypto.randomUUID().replace(/-/g, "");
const xml = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

async function diego(testo, rate, pitch) {
  const url = "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=" + TOKEN +
    "&ConnectionId=" + id() + "&Sec-MS-GEC=" + (await gec()) + "&Sec-MS-GEC-Version=1-" + VER;
  const major = VER.split(".")[0];
  const r = await fetch(url, { headers: {
    Upgrade: "websocket",
    Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
    "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36 Edg/${major}.0.0.0`,
    "Accept-Language": "en-US,en;q=0.9", Pragma: "no-cache", "Cache-Control": "no-cache",
    Cookie: "muid=" + id().toUpperCase() + ";"
  } });
  const ws = r.webSocket;
  if (!ws) throw new Error("Microsoft ha rifiutato la connessione (" + r.status + ")");
  ws.accept();
  return await new Promise((ok, ko) => {
    const pezzi = [];
    const t = setTimeout(() => { try { ws.close(); } catch (e) {} ko(new Error("nessuna risposta in 20 secondi")); }, 20000);
    ws.addEventListener("message", ev => {
      if (typeof ev.data === "string") {
        if (ev.data.includes("Path:turn.end")) { clearTimeout(t); try { ws.close(); } catch (e) {} ok(pezzi); }
        return;
      }
      const u8 = new Uint8Array(ev.data);
      const lung = (u8[0] << 8) | u8[1];
      const testa = new TextDecoder().decode(u8.subarray(2, 2 + lung));
      if (testa.includes("Path:audio")) pezzi.push(u8.subarray(2 + lung));
    });
    ws.addEventListener("error", () => { clearTimeout(t); ko(new Error("errore della connessione")); });
    ws.addEventListener("close", () => { clearTimeout(t); ok(pezzi); });
    const ora = new Date().toString();
    ws.send(`X-Timestamp:${ora}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
      '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}');
    ws.send(`X-RequestId:${id()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ora}Z\r\nPath:ssml\r\n\r\n` +
      `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='it-IT'><voice name='${VOCE}'>` +
      `<prosody pitch='${pitch}Hz' rate='${rate}%' volume='+0%'>${xml(testo)}</prosody></voice></speak>`);
  });
}

export default {
  async fetch(req) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const q = new URL(req.url).searchParams;
    const testo = (q.get("t") || "").slice(0, 1500).trim();
    if (!testo) return new Response("Voce Diego pronta (versione 2).", { headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" } });
    const num = (v, min, max) => { const n = Math.round(+v || 0); return Math.min(max, Math.max(min, n)); };
    const rate = num(q.get("r"), -50, 50), pitch = num(q.get("p"), -30, 30);
    try {
      const pezzi = await diego(testo, (rate >= 0 ? "+" : "") + rate, (pitch >= 0 ? "+" : "") + pitch);
      if (!pezzi.length) throw new Error("audio vuoto");
      return new Response(new Blob(pezzi, { type: "audio/mpeg" }), { headers: { ...CORS, "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
    } catch (e) {
      return new Response("Errore: " + (e && e.message || e), { status: 502, headers: CORS });
    }
  }
};
