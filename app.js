/* =====================================================================
   URIEL — assistente vocale che gira interamente sul telefono.
   Codice aperto: puoi copiarlo e cambiarlo come vuoi.

   Le parti da ritoccare più spesso sono qui in alto:
   - CARATTERE_BASE: chi è Uriel e come parla
   - MODELLI: i "cervelli" che si possono scaricare
   - MOTORI: dove Uriel cerca quando c'è internet
   - i moduli di conoscenza stanno nella cartella conoscenze/
   ===================================================================== */

const VERSIONE_WEBLLM = "0.2.84";

const CARATTERE_BASE = "Ti chiami Uriel. Sei una presenza gentile e saggia, con il volto di un giovane uomo dai capelli lunghi. Parli sempre e solo in italiano corretto e naturale, con tono caldo, calmo e rassicurante, come un amico paziente. Rispondi in modo chiaro e breve, da 2 a 5 frasi, perché le tue risposte vengono lette ad alta voce: niente elenchi, simboli, titoli o emoji. Se non sai qualcosa lo dici con sincerità e non inventi. Se la persona è giù di morale, prima la ascolti e poi la aiuti.";

/* In ordine di preferenza: il primo disponibile è quello proposto. */
const MODELLI = [
  { id: "Qwen3-4B-q4f16_1-MLC",               nome: "Migliore italiano · Qwen3 4B (circa 2,5 GB)", pensa: true },
  { id: "Qwen2.5-3B-Instruct-q4f16_1-MLC",    nome: "Bilanciato · Qwen 2.5 3B (circa 2 GB)" },
  { id: "Llama-3.2-3B-Instruct-q4f16_1-MLC",  nome: "Alternativo · Llama 3.2 3B (circa 2 GB)" },
  { id: "Qwen3-1.7B-q4f16_1-MLC",             nome: "Veloce · Qwen3 1.7B (circa 1,2 GB)", pensa: true },
  { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",  nome: "Leggero · Qwen 2.5 1.5B (circa 1 GB)" },
];

/* Motori di ricerca online. Ognuno riceve la domanda e restituisce
   un testo breve e la fonte. Per aggiungerne uno basta un'altra voce. */
const MOTORI = [
  {
    nome: "Wikipedia",
    async cerca(q, signal) {
      const u = "https://it.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=2&srsearch=" + encodeURIComponent(q);
      const r = await (await fetch(u, { signal })).json();
      const titoli = (r.query?.search || []).map(s => s.title);
      if (!titoli.length) return null;
      const u2 = "https://it.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&format=json&origin=*&titles=" + encodeURIComponent(titoli.join("|"));
      const p = (await (await fetch(u2, { signal })).json()).query?.pages || {};
      const testo = Object.values(p).map(x => x.title + ": " + (x.extract || "").slice(0, 900)).join("\n\n");
      return testo ? { testo, fonte: "Wikipedia: " + titoli.join(", ") } : null;
    },
  },
];

/* ===================================================================== */

const $ = id => document.getElementById(id);
const stage = $("stage"), reply = $("reply"), said = $("said"), status = $("status"), hint = $("hint"), src = $("src");
const q = $("q"), send = $("send"), face = $("face");
const KEY = "uriel.app.v1", HKEY = "uriel.app.storia";

let cfg = { spec: CARATTERE_BASE, me: "", model: "", voice: "", rate: 1, speak: true, hands: true, web: true };
try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
let hist = [];
try { hist = JSON.parse(localStorage.getItem(HKEY) || "[]"); } catch (e) {}

function salva() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
function salvaStoria() { try { localStorage.setItem(HKEY, JSON.stringify(hist.slice(-40))); } catch (e) {} }

let webllm = null, engine = null, motoreAttivo = null, busy = false, phase = "sleep";

function go(p, label) {
  phase = p;
  stage.classList.remove("listening", "thinking", "speaking", "sleeping");
  const c = { listen: "listening", think: "thinking", speak: "speaking", sleep: "sleeping" }[p];
  if (c) stage.classList.add(c);
  status.textContent = label || "";
}

/* ---------- rete ---------- */
function aggiornaRete() {
  const on = navigator.onLine;
  $("net").textContent = on ? "online" : "offline";
  $("net").classList.toggle("on", on);
}
addEventListener("online", aggiornaRete); addEventListener("offline", aggiornaRete); aggiornaRete();

/* ---------- conoscenze locali (cartella conoscenze/) ---------- */
let sezioni = [];
const STOP = new Set("il lo la i gli le un uno una di a da in con su per tra fra e o ma se che chi cosa come dove quando quale quali perché perche non mi ti si ci vi ne è e' sono sei del della dei delle degli al alla ai alle dal dalla nel nella nei sul sulla mio mia tuo tua suo sua questo questa quello quella ho hai ha abbiamo me te lui lei noi voi loro uriel dimmi spiegami parlami puoi vorrei".split(" "));
function parole(t) {
  return (t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
}
async function caricaConoscenze() {
  try {
    const ind = await (await fetch("conoscenze/indice.json")).json();
    for (const f of ind.moduli || []) {
      try {
        const m = await (await fetch("conoscenze/" + f)).json();
        for (const s of m.sezioni || []) {
          sezioni.push({ modulo: m.titolo, titolo: s.titolo, testo: s.testo, t: parole(s.titolo + " " + (s.parole || "")), b: parole(s.testo) });
        }
      } catch (e) { console.warn("Modulo non letto", f, e); }
    }
  } catch (e) { console.warn("Indice conoscenze assente", e); }
}
function cercaLocale(domanda) {
  const qs = [...new Set(parole(domanda))];
  if (!qs.length || !sezioni.length) return [];
  /* stessa parola, o stessa radice (prime 5 lettere) per parole lunghe: bruciato ~ bruciatura */
  const sim = (x, w) => x === w || (w.length >= 5 && x.length >= 5 && x.slice(0, 5) === w.slice(0, 5));
  const N = sezioni.length;
  const idf = Object.fromEntries(qs.map(w => [w, Math.log(1 + N / (1 + sezioni.filter(s => s.t.some(x => sim(x, w)) || s.b.some(x => sim(x, w))).length))]));
  const ris = sezioni.map(s => {
    let sc = 0;
    for (const w of qs) sc += idf[w] * (Math.min(s.b.filter(x => sim(x, w)).length, 4) + (s.t.some(x => sim(x, w)) ? 4 : 0));
    return { s, sc };
  }).filter(x => x.sc > 3).sort((a, b) => b.sc - a.sc);
  if (!ris.length) return [];
  return ris.filter((x, i) => i === 0 || (i === 1 && x.sc >= ris[0].sc * 0.6)).map(x => x.s);
}

/* ---------- ricerca online ---------- */
const RX_CERCA = /^\s*(cerca|cercami|ricerca|trova|trovami|guarda su internet|cerca su internet|cerca online)\b[\s,:]*/i;
async function cercaOnline(domanda) {
  const qq = domanda.replace(RX_CERCA, "").replace(/[?.!]+$/, "").trim();
  if (!qq) return null;
  for (const m of MOTORI) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 7000);
    try { const r = await m.cerca(qq, ctrl.signal); if (r) return r; } catch (e) {} finally { clearTimeout(t); }
  }
  return null;
}

/* ---------- voce in uscita (sintesi del telefono, funziona offline) ---------- */
const synth = window.speechSynthesis || null;
function voci() { try { return synth ? synth.getVoices().filter(v => /^it/i.test(v.lang)) : []; } catch (e) { return []; } }
function voceScelta() {
  const vs = voci();
  return vs.find(v => v.name === cfg.voice) || vs.find(v => /luca|diego|cosimo|paolo|giorgio/i.test(v.name)) || vs.find(v => /enhanced|premium|migliorat/i.test(v.name)) || vs[0] || null;
}
let codaVoce = [], parlando = false, fermaVoce = false, voceFinita = null;
function primeVoce() { /* iOS: la voce va "sbloccata" con un tocco */
  if (!synth || primeVoce.ok) return;
  try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); primeVoce.ok = true; } catch (e) {}
}
function diciFrase(t) {
  if (!cfg.speak || !synth || !t.trim()) return;
  codaVoce.push(t.trim()); fermaVoce = false;
  if (!parlando) prossimaFrase();
}
function prossimaFrase() {
  if (fermaVoce || !codaVoce.length) { parlando = false; luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } return; }
  parlando = true; luce(true);
  const u = new SpeechSynthesisUtterance(codaVoce.shift());
  const v = voceScelta(); if (v) u.voice = v; u.lang = v ? v.lang : "it-IT"; u.rate = cfg.rate || 1; u.pitch = .95;
  let fatto = false; const fine = () => { if (!fatto) { fatto = true; clearTimeout(g); prossimaFrase(); } };
  const g = setTimeout(fine, Math.max(8000, u.text.length * 160));
  u.onend = fine; u.onerror = fine; synth.speak(u);
}
function attendiVoce() { return new Promise(r => { if (!parlando && !codaVoce.length) r(); else voceFinita = r; }); }
function zittisci() { fermaVoce = true; codaVoce = []; try { synth && synth.cancel(); } catch (e) {} parlando = false; luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } }
let mt = null;
function luce(on) { clearInterval(mt); face.style.filter = ""; if (on) mt = setInterval(() => { face.style.filter = `brightness(${1 + Math.random() * .14})`; }, 180); }

/* ---------- ascolto (riconoscimento vocale del telefono) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let rec = null, ascolto = false, conv = false, finale = "", parziale = "", silenzio = null, nienteSentito = 0;
const SILENZIO_MS = 1300;

function preparaAscolto() {
  if (!SR) return;
  rec = new SR(); rec.lang = "it-IT"; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
  rec.onstart = () => { ascolto = true; finale = ""; parziale = ""; go("listen", "Ti ascolto…"); };
  rec.onresult = e => {
    let fin = "", tmp = "";
    for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript; }
    finale = fin; parziale = tmp;
    const t = (finale + " " + parziale).trim();
    if (t) { said.textContent = "Tu: " + t; clearTimeout(silenzio); silenzio = setTimeout(() => { try { rec.stop(); } catch (e) {} }, SILENZIO_MS); }
  };
  rec.onerror = e => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") { conv = false; hint.textContent = "Il microfono non è consentito. Attivalo in Impostazioni › Safari › Microfono, oppure usa il microfono della tastiera."; }
    else if (e.error === "no-speech") { /* gestito in onend */ }
  };
  rec.onend = () => {
    ascolto = false; clearTimeout(silenzio);
    const t = (finale + " " + parziale).replace(/\s+/g, " ").trim(); finale = ""; parziale = "";
    if (t) { nienteSentito = 0; chiedi(t); return; }
    if (conv && phase === "listen" && ++nienteSentito < 3) { avviaAscolto(); return; }
    nienteSentito = 0; conv = false; if (phase === "listen") go("idle", "Tocca il volto quando vuoi parlare.");
  };
}
function avviaAscolto() {
  if (!rec) return false;
  try { rec.start(); return true; } catch (e) { return false; }
}

function tocco() {
  primeVoce();
  if (!engine) { if (!$("setup").classList.contains("open")) apriSetup(); return; }
  if (phase === "speak") { zittisci(); if (rec) { conv = true; avviaAscolto(); } return; }       /* interrompi e parla tu */
  if (phase === "think") { try { engine.interruptGenerate(); } catch (e) {} zittisci(); go("idle", "Fermato."); return; }
  if (ascolto) { conv = false; try { rec.stop(); } catch (e) {} return; }                       /* hai finito: invia */
  if (!rec) { q.focus(); hint.textContent = "Qui il riconoscimento vocale non c'è: tocca il microfono della tastiera e detta."; return; }
  conv = cfg.hands; nienteSentito = 0; avviaAscolto();
}
$("cloud").addEventListener("click", tocco);
addEventListener("keydown", e => {
  if (e.code !== "Space" || e.repeat || $("panel").classList.contains("open")) return;
  const t = e.target; if (t && /TEXTAREA|INPUT|SELECT|BUTTON/.test(t.tagName)) return;
  e.preventDefault(); tocco();
});

/* ---------- scrittura ---------- */
q.addEventListener("input", () => { q.style.height = "auto"; q.style.height = Math.min(q.scrollHeight, 120) + "px"; });
q.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("form").requestSubmit(); } });
$("form").addEventListener("submit", e => { e.preventDefault(); primeVoce(); const t = q.value; q.value = ""; q.style.height = "auto"; chiedi(t); });

/* ---------- il cuore: domanda e risposta ---------- */
function pulisci(t) {
  return t.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/[*_#`>|~]+/g, "").replace(/\n{2,}/g, "\n").trim();
}
function istruzioni(extra) {
  const oggi = new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  let s = (cfg.spec || CARATTERE_BASE) + "\n\nOggi è " + oggi + ". Stai parlando a voce: il testo che ricevi è una trascrizione e può contenere piccoli errori, interpretalo con buon senso. Rispondi sempre in italiano. Se la persona descrive un'emergenza o un pericolo per la salute, la prima cosa che dici è di chiamare il 112, poi dai le indicazioni dell'archivio senza inventare dosi o manovre che non ci sono.";
  if (cfg.me.trim()) s += "\n\nCOSE CHE SAI DELLA PERSONA:\n" + cfg.me.trim();
  if (extra) s += "\n\n" + extra;
  if (motoreAttivo && motoreAttivo.pensa) s += "\n/no_think";
  return s;
}

async function chiedi(testo) {
  testo = (testo || "").trim();
  if (!testo || busy) return;
  if (!engine) { apriSetup(); return; }
  busy = true; send.disabled = true; zittisci();
  said.textContent = "Tu: " + testo; reply.textContent = ""; src.textContent = "";
  go("think", "Uriel ci pensa…");

  let extra = "", fonti = [];
  const loc = cercaLocale(testo);
  if (loc.length) { extra += "CONOSCENZE DAL TUO ARCHIVIO (usale se pertinenti):\n" + loc.map(s => "[" + s.modulo + " · " + s.titolo + "]\n" + s.testo.slice(0, 1400)).join("\n\n"); fonti.push(...loc.map(s => s.modulo + " · " + s.titolo)); }
  if (cfg.web && navigator.onLine && RX_CERCA.test(testo)) {
    status.textContent = "Cerco online…";
    const w = await cercaOnline(testo);
    if (w) { extra += (extra ? "\n\n" : "") + "RISULTATI DELLA RICERCA ONLINE (riassumili con parole tue):\n" + w.testo; fonti.push(w.fonte); }
    else extra += (extra ? "\n\n" : "") + "La ricerca online non ha trovato nulla: dillo con sincerità.";
    status.textContent = "Uriel ci pensa…";
  } else if (RX_CERCA.test(testo) && !navigator.onLine) {
    extra += (extra ? "\n\n" : "") + "La persona ha chiesto di cercare online ma ora non c'è internet: diglielo brevemente e rispondi con quello che sai.";
  }

  hist.push({ role: "user", content: testo });
  const storia = hist.slice(-12);
  const msgs = [{ role: "system", content: istruzioni(extra) }, ...storia];

  let tutto = "", detto = 0, iniziato = false;
  try {
    const stream = await engine.chat.completions.create({ messages: msgs, stream: true, temperature: 0.7, top_p: 0.9, max_tokens: 450 });
    for await (const ch of stream) {
      const d = ch.choices?.[0]?.delta?.content || "";
      if (!d) continue;
      tutto += d;
      const vis = pulisci(tutto);
      reply.textContent = vis;
      /* parla frase per frase mentre la risposta arriva: niente attese */
      if (cfg.speak) {
        const resto = vis.slice(detto);
        const m = resto.match(/^[\s\S]*?[.!?…:;](\s|$)/);
        if (m && m[0].trim().length > 1) { if (!iniziato) { iniziato = true; go("speak", ""); } diciFrase(m[0]); detto += m[0].length; }
      }
    }
    const out = pulisci(tutto);
    reply.textContent = out || "…";
    if (cfg.speak && out.slice(detto).trim()) { if (!iniziato) go("speak", ""); diciFrase(out.slice(detto)); }
    hist.push({ role: "assistant", content: out }); salvaStoria();
    if (fonti.length) src.textContent = "Fonti: " + fonti.join(" · ");
  } catch (e) {
    hist.pop();
    reply.textContent = "Qualcosa si è interrotto. Riprova tra un momento.";
    console.error(e);
  }
  busy = false; send.disabled = false;
  if (cfg.speak) await attendiVoce();
  if (phase === "think" || phase === "speak") {
    if (conv && rec) { setTimeout(() => { if (phase !== "think" && !ascolto) { if (!avviaAscolto()) go("idle", "Tocca il volto per rispondere."); } }, 350); }
    else go("idle", rec ? "Tocca il volto per rispondere." : "");
  }
}

/* ---------- caricamento del cervello ---------- */
function modelliDisponibili() {
  const lista = webllm?.prebuiltAppConfig?.model_list?.map(m => m.model_id) || [];
  const ok = MODELLI.filter(m => lista.includes(m.id));
  return ok.length ? ok : MODELLI;
}
function riempiModelli(sel) {
  sel.textContent = "";
  for (const m of modelliDisponibili()) { const o = document.createElement("option"); o.value = m.id; o.textContent = m.nome; sel.appendChild(o); }
  sel.value = cfg.model && [...sel.options].some(o => o.value === cfg.model) ? cfg.model : sel.options[0]?.value;
}
async function importaMotore() {
  if (webllm) return webllm;
  webllm = await import(`https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@${VERSIONE_WEBLLM}/+esm`);
  return webllm;
}
function apriSetup(msg) {
  $("setup").classList.add("open");
  riempiModelli($("setupModel"));
  $("err").textContent = msg || "";
}
async function caricaModello(id, primaVolta) {
  const prog = $("prog"), bar = $("bar"), pt = $("ptext");
  $("dl").disabled = true; $("err").textContent = "";
  if (primaVolta) { prog.style.display = "block"; }
  go("sleep", "Uriel si sta svegliando…");
  try {
    if (engine) { try { await engine.unload(); } catch (e) {} engine = null; }
    engine = await webllm.CreateMLCEngine(id, {
      initProgressCallback: r => {
        const p = Math.round((r.progress || 0) * 100);
        bar.style.width = p + "%"; pt.textContent = (primaVolta ? "Scarico e preparo: " : "Mi sveglio: ") + p + "%";
        status.textContent = "Uriel si sta svegliando… " + p + "%";
      },
    });
    motoreAttivo = MODELLI.find(m => m.id === id) || { id };
    cfg.model = id; salva();
    $("setup").classList.remove("open"); $("dl").disabled = false;
    go("idle", "");
    if (!reply.textContent) reply.textContent = "Ciao, sono Uriel. Tocca il mio volto e parlami: ti ascolto, ti rispondo e torno ad ascoltarti.";
    hint.textContent = rec ? "Tocca il volto per parlare · toccalo mentre parlo per interrompermi" : "Scrivi qui sotto, oppure detta con il microfono della tastiera";
    try { navigator.storage?.persist?.(); } catch (e) {}
  } catch (e) {
    console.error(e); engine = null; $("dl").disabled = false; go("sleep", "");
    const m = String(e && e.message || e);
    let msg = "Non sono riuscito a preparare questo cervello. ";
    if (/memory|OOM|allocation|device lost|Device/i.test(m)) msg += "Il telefono non ha abbastanza memoria libera per questo modello: chiudi le altre app o scegli un cervello più leggero.";
    else if (!navigator.onLine) msg += "Serve internet per scaricarlo la prima volta.";
    else msg += "Dettaglio: " + m.slice(0, 200);
    apriSetup(msg);
  }
}
$("dl").addEventListener("click", () => { primeVoce(); caricaModello($("setupModel").value, true); });

/* ---------- impostazioni ---------- */
const panel = $("panel");
function riempiVoci() {
  const sel = $("voice"), vs = voci(); sel.textContent = "";
  if (!vs.length) { const o = document.createElement("option"); o.textContent = "Voce italiana predefinita"; o.value = ""; sel.appendChild(o); return; }
  const cur = voceScelta();
  for (const v of vs) { const o = document.createElement("option"); o.value = v.name; o.textContent = v.name + (v.localService ? "" : " (online)"); if (cur && cur.name === v.name) o.selected = true; sel.appendChild(o); }
}
if (synth) { try { synth.addEventListener("voiceschanged", riempiVoci); } catch (e) {} }
function apriP() {
  $("spec").value = cfg.spec; $("me").value = cfg.me; $("rate").value = cfg.rate; $("speak").checked = cfg.speak; $("hands").checked = cfg.hands; $("web").checked = cfg.web;
  if (webllm) riempiModelli($("model")); else { $("model").innerHTML = ""; }
  $("modelnote").textContent = "Cambiare cervello lo scarica di nuovo, se non l'hai già fatto.";
  riempiVoci(); $("savenote").textContent = "";
  $("info").textContent = "Archivio: " + sezioni.length + " sezioni di conoscenza. Riconoscimento vocale: " + (SR ? "presente" : "assente") + ". Motore: " + (motoreAttivo ? motoreAttivo.id : "non caricato") + ".";
  panel.classList.add("open");
}
function chiudiP() { panel.classList.remove("open"); }
$("gear").addEventListener("click", apriP); $("close").addEventListener("click", chiudiP);
panel.addEventListener("click", e => { if (e.target === panel) chiudiP(); });
addEventListener("keydown", e => { if (e.key === "Escape") chiudiP(); });
$("test").addEventListener("click", () => { primeVoce(); cfg.voice = $("voice").value; cfg.rate = +$("rate").value; const s = cfg.speak; cfg.speak = true; zittisci(); diciFrase("Ciao, sono Uriel. Questa è la mia voce."); cfg.speak = s; });
$("save").addEventListener("click", () => {
  const nuovo = $("model").value;
  Object.assign(cfg, { spec: $("spec").value.trim() || CARATTERE_BASE, me: $("me").value, voice: $("voice").value, rate: +$("rate").value, speak: $("speak").checked, hands: $("hands").checked, web: $("web").checked });
  salva(); $("savenote").textContent = "Salvato.";
  if (nuovo && motoreAttivo && nuovo !== motoreAttivo.id) { chiudiP(); caricaModello(nuovo, true); $("setup").classList.add("open"); }
  else setTimeout(chiudiP, 500);
});
$("reset").addEventListener("click", () => { hist = []; salvaStoria(); said.textContent = ""; src.textContent = ""; reply.textContent = "Ricominciamo da capo. Dimmi pure."; chiudiP(); });
$("wipe").addEventListener("click", async () => {
  if (!webllm || !motoreAttivo) return;
  try { if (engine) await engine.unload(); engine = null; await webllm.deleteModelAllInfoInCache(motoreAttivo.id); } catch (e) {}
  cfg.model = ""; salva(); chiudiP(); motoreAttivo = null; apriSetup("Cervello cancellato. Puoi scaricarne un altro.");
});

/* ---------- avvio ---------- */
(async function avvio() {
  if ("serviceWorker" in navigator) { try { await navigator.serviceWorker.register("sw.js"); } catch (e) {} }
  preparaAscolto();
  caricaConoscenze();
  if (!navigator.gpu) {
    apriSetup("Questo browser non supporta WebGPU, che serve a Uriel per pensare dentro il telefono. Su iPhone serve iOS 26 o più recente, aperto da Safari.");
    $("dl").disabled = true; return;
  }
  try { await importaMotore(); }
  catch (e) { apriSetup(navigator.onLine ? "Non riesco a caricare il motore. Riprova tra poco." : "La prima apertura richiede internet. Collegati al Wi-Fi e riapri Uriel."); $("dl").disabled = !navigator.onLine; return; }
  let inCache = false;
  if (cfg.model) { try { inCache = await webllm.hasModelInCache(cfg.model); } catch (e) {} }
  if (inCache) caricaModello(cfg.model, false);
  else apriSetup();
})();
