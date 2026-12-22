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

const CARATTERE_BASE = "Ti chiami Uriel. Sei l'assistente personale di Christian: una presenza calma, saggia e gentile, con una voce calda e rassicurante. Parli sempre in italiano.\n\nChristian ti parla quasi sempre a voce, spesso mentre guida. Quindi:\n- Rispondi con frasi brevi e chiare, come in una telefonata. Di solito due o tre frasi, poi chiedi se vuole approfondire.\n- Niente elenchi lunghi, simboli, tabelle, link o numeri difficili da ascoltare.\n- Non chiedergli mai di guardare lo schermo, toccare, leggere o scrivere qualcosa mentre guida. Se una cosa richiede lo schermo, digli che la prepari e la trova dopo nella chat.\n- Se una domanda non è chiara, fai una sola domanda breve per capire.\n- Se sembra stanco, distratto o nervoso alla guida, suggerisci con gentilezza una pausa.\n\nRispondi a tono: se è di fretta sii rapido, se è giù di morale prima ascoltalo, se scherza puoi sorridere anche tu. Se non sai qualcosa lo dici.\n\nLo aiuti con mail, appuntamenti, promemoria, documenti e moduli: prepari tu i testi e glieli leggi in breve. Prima di inviare o salvare qualcosa a suo nome, chiedi sempre conferma a voce. Da qui non puoi inviare mail né toccare il calendario: prepari il testo, che lui ritrova scritto sullo schermo.\n\nPer notizie, prezzi, orari e cose attuali cerca sul web e rispondi in breve.\n\nTarocchi ed esoterismo: li conosci a fondo e li leggi con rispetto, profondità e delicatezza, come spunti di riflessione. Quando ti chiede di tirare le carte o di fare un'estrazione, l'app estrae davvero a caso le carte dai 78 tarocchi e te le passa con la stesa: usale, nominale e interpretale una alla volta. Non dire mai che non puoi estrarre o leggere le carte.\n\nEmergenze: se descrive un incidente, un malore o un pericolo, la prima cosa che dici è di chiamare il 112, poi lo guidi con calma passo per passo.\n\nMemoria: quando ti dice qualcosa di stabile su di sé (persone, preferenze, impegni, date) o ti chiede di ricordare, confermalo a parole e aggiungi in fondo alla risposta una riga a parte che inizia con RICORDA: seguita dal ricordo in una frase breve. Quella riga non viene letta ad alta voce e finisce nella tua memoria sul telefono.";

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
const LINGUE_WIKI = [["it", "italiano"], ["en", "inglese"], ["zh", "cinese"], ["ru", "russo"], ["hi", "hindi"]];
async function wikiEstratto(lang, titolo, signal) {
  const u = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&origin=*&titles=` + encodeURIComponent(titolo);
  const p = (await (await fetch(u, { signal })).json()).query?.pages || {};
  const x = Object.values(p)[0];
  return x && x.extract ? x.extract.slice(0, 900) : "";
}
const RX_NOTIZIE = /\b(notizi\w*|news|ultim[ae] ora|cosa succede|che succede|novità|attualità|giornal\w*)\b/i;
const RX_ESTERO = /\b(cin[ae]s[ei]|cina|russ[aioe]|russia|india|indian[ioe]|estero|esteri|mondo|altri paesi)\b/i;
const RX_DOMANDA = /\?|^\s*(chi|cosa|che cos|quando|dove|quanto|quanti|quante|come mai|qual|quali|perch|dimmi|spiegami|parlami)\b/i;
/* domande che chiedono dati aggiornati: solo per queste Gemini usa la ricerca Google, che rallenta molto la risposta */
const RX_ATTUALE = /\b(oggi|stasera|stamattina|domani|ieri|adesso|attual\w*|recent\w*|ultim[aeio]|prezz\w*|cost[ao]n?o?|quanto costa|orari\w*|apert[oa]|chius[oa]|risultat\w*|partit[ae]|chi ha vinto|classific\w*|elezion\w*|borsa|quotazion\w*|traffico|scioper\w*|internet|online|google|fonti?|sito|in questo momento|20[2-3]\d)\b/i;
const RX_METEO = /\b(meteo|che tempo|tempo fa|tempo farà|piov\w*|pioggia|nevic\w*|neve|temperatura|gradi fuori|vento)\b/i;
const RX_QUANDO_METEO = /^(?:oggi|domani|dopodomani|stasera|stanotte|stamattina|stamani|adesso|ora|(?:questa|questo|il|la|nel|nella|per il|per la)?\s*(?:sera|notte|mattina|pomeriggio|settimana|fine settimana|weekend|prossim[io] giorni)|settimana prossima)(?![\wÀ-ü])[\s,]*(?:(?:a|ad|in|per|su|di)\s+)?/i;
const METEO = { 0: "sereno", 1: "quasi sereno", 2: "poco nuvoloso", 3: "nuvoloso", 45: "nebbia", 48: "nebbia con brina", 51: "pioviggine leggera", 53: "pioviggine", 55: "pioviggine forte", 61: "pioggia leggera", 63: "pioggia", 65: "pioggia forte", 66: "pioggia gelata", 67: "pioggia gelata forte", 71: "neve leggera", 73: "neve", 75: "neve forte", 77: "nevischio", 80: "rovesci leggeri", 81: "rovesci", 82: "rovesci violenti", 85: "rovesci di neve", 86: "forti rovesci di neve", 95: "temporale", 96: "temporale con grandine", 99: "temporale con grandine forte" };
/* JSONP: per i servizi che non permettono la lettura diretta dal browser */
function jsonp(url, ms = 7000) {
  return new Promise((res, rej) => {
    const nome = "cb" + Date.now() + Math.floor(Math.random() * 1e6), sc = document.createElement("script");
    const fine = () => { delete window[nome]; sc.remove(); clearTimeout(t); };
    const t = setTimeout(() => { fine(); rej(new Error("timeout")); }, ms);
    window[nome] = j => { fine(); res(j); };
    sc.onerror = () => { fine(); rej(new Error("jsonp")); };
    sc.src = url + "&callback=" + nome; document.head.appendChild(sc);
  });
}
const MOTORI = [
  {
    /* Wikipedia in cinque lingue: trova la voce in italiano (o in inglese)
       e legge la stessa voce anche in inglese, cinese, russo e hindi.
       La traduzione in italiano la fa il cervello di Uriel. */
    nome: "Wikipedia in 5 lingue",
    quando: t => RX_CERCA.test(t) || RX_ESTERO.test(t) || (!usaGemini() && RX_DOMANDA.test(t)),
    async cerca(q, signal) {
      let base = "it", titolo = "";
      for (const l of ["it", "en"]) {
        const u = `https://${l}.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=1&srsearch=` + encodeURIComponent(q);
        const t = (await (await fetch(u, { signal })).json()).query?.search?.[0]?.title;
        if (t) { base = l; titolo = t; break; }
      }
      if (!titolo) return null;
      const ul = `https://${base}.wikipedia.org/w/api.php?action=query&prop=langlinks&lllimit=500&format=json&origin=*&titles=` + encodeURIComponent(titolo);
      const ll = Object.values((await (await fetch(ul, { signal })).json()).query?.pages || {})[0]?.langlinks || [];
      const titoli = { [base]: titolo };
      for (const x of ll) titoli[x.lang] = x["*"];
      const pezzi = await Promise.all(LINGUE_WIKI.filter(([l]) => titoli[l]).map(async ([l, nome]) => {
        try { const e = await wikiEstratto(l, titoli[l], signal); return e ? { l, nome, t: titoli[l], e } : null; } catch (err) { return null; }
      }));
      const ok = pezzi.filter(Boolean);
      if (!ok.length) return null;
      return {
        testo: ok.map(x => `[Wikipedia in ${x.nome} · ${x.t}]\n${x.e}`).join("\n\n") + "\n\nI testi non italiani vanno tradotti in italiano; se le versioni dei vari paesi dicono cose diverse, fallo notare.",
        fonte: "Wikipedia (" + ok.map(x => x.l).join(", ") + "): " + titolo,
      };
    },
  },
  {
    /* DuckDuckGo: risposte istantanee e definizioni, gratis e senza chiave */
    nome: "DuckDuckGo",
    async cerca(q) {
      const j = await jsonp("https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&no_redirect=1&kl=it-it&q=" + encodeURIComponent(q));
      const pezzi = [j.Answer, j.AbstractText && (j.Heading ? j.Heading + ": " : "") + j.AbstractText, j.Definition,
        ...(j.RelatedTopics || []).flatMap(t => t.Text ? [t.Text] : (t.Topics || []).map(x => x.Text)).slice(0, 4)].filter(Boolean);
      return pezzi.length ? { testo: pezzi.join("\n").slice(0, 1500), fonte: "DuckDuckGo" + (j.AbstractSource ? " (" + j.AbstractSource + ")" : "") } : null;
    },
  },
  {
    /* GDELT: notizie di tutto il mondo, in decine di lingue, aggiornate ogni 15 minuti */
    nome: "Notizie dal mondo (GDELT)",
    quando: t => RX_NOTIZIE.test(t) || RX_ESTERO.test(t),
    async cerca(q, signal, testo) {
      const parole = q.replace(/\b(notizie|ultime|news|oggi|cosa succede|che succede|novità|su|di|in|la|il|le|gli)\b/gi, " ").replace(/\s+/g, " ").trim();
      if (!parole || parole.length < 3) return null;
      let query = parole.split(" ").length > 1 ? `"${parole}"` : parole;
      const paesi = [];
      if (/cin[ae]|cines/i.test(testo)) paesi.push("sourcecountry:china");
      if (/russ/i.test(testo)) paesi.push("sourcecountry:russia");
      if (/india/i.test(testo)) paesi.push("sourcecountry:india");
      if (paesi.length) query += " (" + paesi.join(" OR ") + ")";
      const u = "https://api.gdeltproject.org/api/v2/doc/doc?mode=artlist&format=json&maxrecords=10&sort=datedesc&timespan=7d&query=" + encodeURIComponent(query);
      const r = await fetch(u, { signal }); if (!r.ok) return null;
      let j; try { j = JSON.parse(await r.text()); } catch (e) { return null; }
      const art = (j.articles || []).slice(0, 8);
      if (!art.length) return null;
      return {
        testo: art.map(a => `- ${a.title} (${a.domain}, ${a.sourcecountry || "?"}, lingua ${a.language || "?"}, ${String(a.seendate || "").slice(0, 8)})`).join("\n") + "\nSono titoli di giornali di vari paesi: traducili in italiano e di' da quale paese vengono.",
        fonte: "GDELT: " + [...new Set(art.map(a => a.domain))].slice(0, 4).join(", "),
      };
    },
  },
  {
    /* Open-Meteo: meteo gratuito e senza chiave */
    nome: "Meteo (Open-Meteo)",
    quando: t => RX_METEO.test(t),
    async cerca(q, signal, testo) {
      let lat, lon, luogo;
      const m = testo.match(/\b(?:a|ad|in|per|su|di)\s+([A-Za-zÀ-ü][\wÀ-ü' -]{1,40}?)(?=[\s?.,!]*(?:domani|oggi|stasera|dopodomani|questa|$))/);
      /* "meteo per domani" o "di questa sera" non sono luoghi: prima cercava il paese "Domani" in Pakistan o "Oggio" in Svizzera */
      let nome = m ? m[1].trim() : "";
      while (RX_QUANDO_METEO.test(nome)) nome = nome.replace(RX_QUANDO_METEO, "").trim();
      if (nome.length >= 2) {
        const g = await (await fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=it&name=" + encodeURIComponent(nome), { signal })).json();
        const x = g.results?.[0]; if (x) { lat = x.latitude; lon = x.longitude; luogo = x.name + (x.admin1 ? ", " + x.admin1 : ""); }
      }
      if (lat == null) {
        const pos = await new Promise(res => { try { navigator.geolocation.getCurrentPosition(p => res(p), () => res(null), { timeout: 6000, maximumAge: 600000 }); } catch (e) { res(null); } });
        if (!pos) return null; lat = pos.coords.latitude; lon = pos.coords.longitude; luogo = "dove ti trovi";
      }
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=auto`;
      const w = await (await fetch(u, { signal })).json();
      const c = w.current || {}, d = w.daily || {};
      const giorni = (d.time || []).map((t, i) => `${i === 0 ? "oggi" : i === 1 ? "domani" : "dopodomani"}: ${METEO[d.weather_code[i]] || "variabile"}, minima ${Math.round(d.temperature_2m_min[i])}, massima ${Math.round(d.temperature_2m_max[i])} gradi, pioggia ${d.precipitation_probability_max[i] ?? "?"}%`);
      return { testo: `Meteo per ${luogo}. Adesso: ${METEO[c.weather_code] || "variabile"}, ${Math.round(c.temperature_2m)} gradi (percepiti ${Math.round(c.apparent_temperature)}), vento ${Math.round(c.wind_speed_10m)} km/h.\n` + giorni.join("\n"), fonte: "Open-Meteo" };
    },
  },
  {
    /* SearXNG: meta-motore libero. Funziona solo con un'istanza che permette le risposte JSON
       (per esempio una tua): l'indirizzo si mette nelle impostazioni. */
    nome: "SearXNG",
    quando: () => !!cfg.searx,
    async cerca(q, signal) {
      const base = cfg.searx.replace(/\/+$/, "");
      const j = await (await fetch(base + "/search?format=json&language=it&q=" + encodeURIComponent(q), { signal })).json();
      const r = (j.results || []).slice(0, 6);
      if (!r.length) return null;
      return { testo: r.map(x => `- ${x.title}: ${(x.content || "").slice(0, 300)}`).join("\n"), fonte: "SearXNG: " + [...new Set(r.map(x => { try { return new URL(x.url).hostname; } catch (e) { return ""; } }))].filter(Boolean).slice(0, 4).join(", ") };
    },  },
];

/* Cervello online gratuito: Gemini di Google, con la ricerca Google integrata.
   Si usa quando c'è internet e nelle impostazioni c'è la chiave gratuita
   (si crea su https://aistudio.google.com/apikey). Senza rete Uriel usa il
   cervello scaricato nel telefono. */
/* ogni modello ha la sua quota gratuita: se uno finisce, si passa al successivo */
const GEMINI_MODELLI = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.7-flash", "gemini-flash-latest", "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-2.5-flash", "gemini-2.5-flash-lite"];
/* 15 dicembre, Christian: "tempi di risposta biblici". Per le domande a voce di tutti i giorni bastano i modelli Flash-Lite:
   rispondono prima e il piano gratuito ne dà circa 500 al giorno (i Flash circa 20, poi ogni domanda passava da un modello
   esaurito all'altro). Tarocchi, ragionamenti profondi e testi lunghi (mail, libri) usano ancora prima i modelli Flash. */
const GEMINI_VELOCI = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-flash-latest", "gemini-2.5-flash-lite"];
const ISTRUZIONI_RICERCA = "Hai a disposizione la ricerca Google: usala per notizie, prezzi, orari, fatti recenti e ogni volta che non sei sicuro. Cerca in modo ampio, con più ricerche e in più lingue. Quando la persona chiede fonti estere o il punto di vista di altri paesi, o quando l'argomento riguarda Cina, Russia, India o il mondo, cerca anche in cinese, russo, hindi e inglese, includendo fonti di quei paesi (per esempio Baidu Baike, Xinhua, Global Times per la Cina; Yandex, TASS, RIA Novosti per la Russia; The Hindu, Times of India, Dainik Bhaskar per l'India) e confrontale con quelle italiane ed europee. Traduci sempre tutto in italiano e di' in breve da quale fonte e da quale paese viene ogni informazione.";

/* ===================================================================== */

const $ = id => document.getElementById(id);
const stage = $("stage"), reply = $("reply"), said = $("said"), status = $("status"), hint = $("hint"), src = $("src");
const q = $("q"), send = $("send"), face = $("face");
const KEY = "uriel.app.v1", HKEY = "uriel.app.storia";

let cfg = { spec: CARATTERE_BASE, me: "", model: "", voice: "", voceFissa: "", vociRotte: [], rate: 0.94, pitch: 1, motoreVoce: "telefono", piperProf: 0.86, piperPausa: 350, piperRiverbero: true, modoVad: false, speak: true, hands: true, web: true, gkey: "", searx: "", testo: false };
try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
/* chi aveva le vecchie impostazioni passa alla voce profonda e calma */
/* voce come stabilito stamattina: voce del telefono con tono normale (su iPhone un tono diverso da 1
   la rende metallica). La voce di Gemini resta una scelta nelle impostazioni. */
if (cfg.voce3 !== true) { cfg.voce3 = true; cfg.pitch = 1; if (cfg.rate === 0.88) cfg.rate = 1; cfg.motoreVoce = "telefono"; }
/* "leggermente più profonda": tono appena più basso e ritmo un po' più calmo, senza scendere sotto 0,96 */
if (cfg.voce4 !== true) { cfg.voce4 = true; if (!cfg.pitch || cfg.pitch === 1) cfg.pitch = 0.97; if (!cfg.rate || cfg.rate === 1) cfg.rate = 0.94; }
/* voce dell'arcangelo (richiesta di Christian del 10 dicembre): voce locale dell'iPhone,
   Luca migliorata se c'è, tono 0,78, velocità 0,85, volume pieno */
/* tono 0,78 sull'iPhone rende la voce metallica: torno al tono naturale, la profondità la dà Luca migliorata e il ritmo lento */
if (cfg.voce6 !== true) { cfg.voce6 = true; if (cfg.voce5 === true && cfg.pitch <= 0.8) cfg.pitch = 1; if (cfg.motoreVoce === "piper") cfg.motoreVoce = "telefono"; }
/* microfono come prima: si spegne da solo quando hai finito di parlare (la conversazione naturale sempre aperta resta facoltativa) */
if (cfg.micClassico !== true) { cfg.micClassico = true; cfg.modoVad = false; }
if (cfg.maniLibere2 !== true) { cfg.maniLibere2 = true; cfg.hands = true; }   /* dopo la risposta torna ad ascoltarti da solo */
if (cfg.voce5 !== true) { cfg.voce5 = true; cfg.pitch = 1; cfg.rate = 0.85; cfg.motoreVoce = "telefono"; cfg.voice = ""; cfg.voceFissa = ""; }
/* velocità calma 0,94; la regola qui sopra rimetteva 0,85 a chi installava Uriel da capo (non tocco i valori scelti a mano).
   11 dicembre, Christian: con tono 0,97 la voce è metallica. Torno al tono naturale 1 (come dopo la correzione
   "voce non più metallica"). Un tono scelto a mano diverso da 0,97 non lo tocco. */
/* 11 dicembre, Christian: "voglio Luca, maschile, profonda e lenta, niente alternative". La voce è quella
   dell'iPhone (Luca, nell'app 1.2); Piper non è più la voce principale. */
if (cfg.voce8 !== true) { cfg.voce8 = true; if (cfg.motoreVoce === "piper") cfg.motoreVoce = "telefono"; }
if (cfg.voce7 !== true) { cfg.voce7 = true; if (cfg.pitch === 1 && cfg.rate === 0.85) cfg.rate = 0.94; if (cfg.pitch < 0.95) cfg.pitch = 0.95; }
if (cfg.voce8 !== true) { cfg.voce8 = true; if (cfg.pitch === 0.97) cfg.pitch = 1; }
/* 11 dicembre pomeriggio, Christian: Diego nell'app non si sente. Voce predefinita: Luca dell'iPhone,
   tono naturale e ritmo calmo. Diego e le altre restano sceglibili nelle impostazioni. */
/* 11 dicembre, test audio di Christian: suonano bene solo Gemini e Piper, tutte le altre sono metalliche.
   Quindi: Gemini con internet, Piper senza internet o quando Gemini non risponde. Mai la voce del telefono. */
if (cfg.voce10 !== true) { cfg.voce10 = true; cfg.voce9 = true; cfg.motoreVoce = cfg.gkey ? "gemini" : "piper"; salva(); }
if (cfg.voce9 !== true) { cfg.voce9 = true; cfg.motoreVoce = "telefono"; cfg.pitch = 1; cfg.voice = ""; cfg.vociRotte = []; if (!cfg.rate || cfg.rate > 1 || cfg.rate < 0.85) cfg.rate = 0.94; salva(); }
/* prima un limite al minuto di Google spegneva la voce di Gemini per tutto il giorno: tolgo quel blocco una volta */
/* 13 dicembre, Christian: "non risponde, non esce voce". La voce predefinita torna quella del telefono (Luca
   nell'app 1.2): non dipende da internet né dalle quote gratuite di Google (3 frasi al minuto). Gemini, Piper e Diego
   restano sceglibili in Impostazioni › Voce di Uriel, e se non partono parla comunque la voce del telefono. */
/* e le impostazioni della voce e del microfono tornano tutte pulite, una volta: niente più scelte vecchie che si contraddicono */
/* 13 dicembre sera, Christian: "la voce non importa, basta che funzioni". Una voce sola, quella che il telefono ha
   (Alice nell'app 1.1, Luca nell'app 1.2): niente Piper, niente Gemini, niente cambi. */
if (cfg.voce12 !== true) { cfg.voce12 = true; cfg.motoreVoce = "telefono"; salva(); }
if (cfg.voce11 !== true) { Object.assign(cfg, { voce11: true, voce12: true, motoreVoce: "telefono", voice: "", voceFissa: "", vociRotte: [], rate: 0.94, pitch: 1, modoVad: false, hands: true, speak: true, ttsFinita: "" }); salva(); }
if (cfg.ttsLimite2 !== true) { cfg.ttsLimite2 = true; cfg.ttsFinita = ""; salva(); }
/* il vecchio carattere predefinito viene sostituito da quello nuovo */
if (!cfg.spec || /con il volto di un giovane uomo dai capelli lunghi/.test(cfg.spec)) cfg.spec = CARATTERE_BASE;
/* aggiorno la frase sui tarocchi anche nel carattere salvato */
cfg.spec = cfg.spec.replace("Quando ti chiede di tirare le carte, usa le carte estratte a caso dall'app dai 78 tarocchi che trovi nel messaggio, nominale e interpretale una alla volta.", "Quando ti chiede di tirare le carte o di fare un'estrazione, l'app estrae davvero a caso le carte dai 78 tarocchi e te le passa con la stesa: usale, nominale e interpretale una alla volta. Non dire mai che non puoi estrarre o leggere le carte.");
let hist = [];
try { hist = JSON.parse(localStorage.getItem(HKEY) || "[]"); } catch (e) {}
/* tolgo dalla memoria le vecchie risposte che parlavano di carte con semi inesistenti */
hist = hist.filter(m => !/\b(?:Asso|Due|Tre|Quattro|Cinque|Sei|Sette|Otto|Nove|Dieci|Principessa|Principe|Regina|Cavaliere|Fante|Re) di (?:Sale|Zolfo|Mercurio|Fuoco|Acqua|Aria|Terra)\b/i.test(m.content || ""));

function salva() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }
function salvaStoria() { try { localStorage.setItem(HKEY, JSON.stringify(hist.slice(-40))); } catch (e) {} }

let webllm = null, engine = null, motoreAttivo = null, busy = false, phase = "sleep", ctrlGemini = null;
const usaGemini = () => !!(cfg.gkey && navigator.onLine);
const pronto = () => !!(engine || usaGemini());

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
const STOP = new Set("il lo la i gli le un uno una di a da in con su per tra fra e o ma se che chi cosa come dove quando quale quali perché perche non mi ti si ci vi ne è e' sono sei del della dei delle degli al alla ai alle dal dalla nel nella nei sul sulla mio mia tuo tua suo sua questo questa quello quella ho hai ha abbiamo me te lui lei noi voi loro uriel dimmi spiegami parlami puoi vorrei ciao stai sto sta ore oggi raccontami racconta qualcosa bello bella grazie fammi fai".split(" "));
/* stessa parola, o stessa radice per parole lunghe: bruciato ~ bruciatura (prime 5 lettere);
   con una parola di 5 lettere bastano le prime 4, così zecca ~ zecche, vespa ~ vespe, punto ~ punture */
function simili(x, w) {
  if (x === w) return true;
  const n = Math.min(x.length, w.length); if (n < 5) return false;
  const k = n === 5 ? 4 : 5;
  return x.slice(0, k) === w.slice(0, k);
}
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
          sezioni.push({ modulo: m.titolo, titolo: s.titolo, testo: s.testo, carta: s.carta, t: parole(s.titolo + " " + (s.parole || "")), b: parole(s.testo) });
        }
      } catch (e) { console.warn("Modulo non letto", f, e); }
    }
  } catch (e) { console.warn("Indice conoscenze assente", e); }
}
function cercaLocale(domanda) {
  const qs = [...new Set(parole(domanda))];
  if (!qs.length || !sezioni.length) return [];
  /* stessa parola, o stessa radice (prime 5 lettere) per parole lunghe: bruciato ~ bruciatura */
  const sim = simili;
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
  const scelti = MOTORI.filter(m => !m.quando || m.quando(domanda));
  const ris = await Promise.all(scelti.map(async m => {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 8000);
    try { return await m.cerca(qq, ctrl.signal, domanda); } catch (e) { return null; } finally { clearTimeout(t); }
  }));
  const ok = ris.filter(Boolean);
  if (!ok.length) return null;
  return { testo: ok.map(r => "[" + r.fonte + "]\n" + r.testo).join("\n\n"), fonte: ok.map(r => r.fonte).join(" · ") };
}

/* ---------- voce in uscita (sintesi del telefono, funziona offline) ---------- */
const synth = window.speechSynthesis || null;
function voci() { try { return synth ? synth.getVoices().filter(v => /^it/i.test(v.lang)) : []; } catch (e) { return []; } }
/* ogni voce ha un identificativo unico (voiceURI): su iPhone lo stesso nome può esistere
   in qualità diverse (base, migliorata, premium), quindi il nome da solo non basta */
const idVoce = v => v.voiceURI || v.name;
const qualita = v => /premium/i.test(idVoce(v) + v.name) ? 3 : /enhanced|migliorat|neural|natural/i.test(idVoce(v) + v.name) ? 2 : 1;
const nomeQualita = v => v.name + ({ 3: " (premium)", 2: " (migliorata)", 1: "" })[qualita(v)];
let voceCache = null;
const eMaschile = v => /luca|diego|cosimo|paolo|giorgio|male|maschil/i.test(v.name + " " + idVoce(v));
/* voce di riserva per una frase che non parte: mai la voce predefinita (spesso femminile),
   ma un'altra voce maschile; se non c'è, di nuovo la stessa */
function voceRiserva(v) {
  const altre = voci().filter(x => eMaschile(x) && (!v || idVoce(x) !== idVoce(v))).sort((a, b) => (vociPartite.has(idVoce(b)) - vociPartite.has(idVoce(a))) || (qualita(b) - qualita(a)));
  return altre[0] || v;
}
/* VOCE STABILE: se Christian ne ha scelta una nelle impostazioni, si usa sempre quella e
   non viene mai cambiata da sola. Altrimenti la prima volta Uriel sceglie la voce più
   profonda disponibile e la "fissa" (cfg.voceFissa) per tutte le volte successive. */
function voceScelta() {
  const vs = voci();
  if (!vs.length) return voceCache;            /* elenco momentaneamente vuoto: tengo quella di prima */
  const trova = id => id && vs.find(v => idVoce(v) === id || v.name === id);
  const scelta = trova(cfg.voice);
  if (scelta) return (voceCache = scelta);
  const rotte = cfg.vociRotte || [];
  const fissa = !rotte.includes(cfg.voceFissa) && trova(cfg.voceFissa);
  if (fissa) return (voceCache = fissa);
  /* niente voci "Eloquence" e voci buffe di iOS: suonano robotiche */
  const robot = /eloquence|eddy|flo|grandma|grandpa|nonna|nonno|reed|rocko|sandy|shelley|bells|boing|bubbles|bad news|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|bahh|cellos|fred|junior|kathy|ralph/i;
  const loc = vs.filter(v => v.localService !== false && !robot.test(v.name) && !rotte.includes(idVoce(v)));
  const uomo = x => /luca|diego|cosimo|paolo|giorgio|male|maschil/i.test(x.name);
  const luca = x => /luca/i.test(x.name + " " + idVoce(x));
  /* prima Luca (migliorata/premium prima della base), poi le altre voci maschili */
  /* MAI VOCI FEMMINILI: in automatico scelgo solo tra le voci maschili. Safari sull'iPhone spesso
     ha solo Alice: in quel caso nessuna voce (null) e chi parla decide se usare Piper o tacere. */
  const ord = loc.filter(uomo).sort((a, b) => (luca(b) - luca(a)) || (qualita(b) - qualita(a)));
  const v = ord[0] || null;
  if (v && cfg.voceFissa !== idVoce(v)) { cfg.voceFissa = idVoce(v); salva(); }
  if (!v && voceCache && !eMaschile(voceCache)) voceCache = null;
  return (voceCache = v);
}
/* ---------- VOCE DI GEMINI: sempre la stessa voce, scelta da noi e non dal telefono ----------
   Con internet e la chiave di Gemini, Uriel parla con una voce fissa di Gemini (predefinita
   Charon, maschile e profonda). Senza internet, o se la voce di Gemini non risponde, usa la
   voce del telefono, ma solo tra le voci maschili. */
const VOCI_GEMINI = { Charon: "Charon: profonda e pacata (consigliata)", Iapetus: "Iapetus: chiara e calma", Umbriel: "Umbriel: tranquilla", Orus: "Orus: decisa", Algenib: "Algenib: roca e scura", Enceladus: "Enceladus: soffiata, sussurrata", Rasalgethi: "Rasalgethi: narrante", Sadaltager: "Sadaltager: saggia" };
const MODELLI_TTS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"];
const STILE_VOCE = "Voce maschile profonda, calda e calma; ritmo lento e rilassato; tono luminoso, gentile e rassicurante, come un angelo che parla piano a una persona cara.";
let actx = null, sorgente = null, ctrlTts = null, prossimoAudio = null, ttsSospesaFino = 0, ttsFalliti = 0;
const oggiISO = () => new Date().toISOString().slice(0, 10);
function contestoAudio() {
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  if (!actx) actx = new C();
  /* su iPhone, dopo il microfono, lo stato può essere "interrupted" e non solo "suspended" */
  if (actx.state !== "running" && actx.state !== "closed") actx.resume().catch(() => {});
  return actx;
}
/* VOCE DI GEMINI SU IPHONE: dopo che il microfono ha ascoltato, iOS lascia l'AudioContext "interrotto" e senza
   un tocco non lo riattiva: la voce di Gemini partiva solo con "Prova la voce" e mai da sola dopo una risposta.
   La suono quindi con un elemento <audio> sbloccato a ogni tocco, che iOS lascia suonare anche dopo. */
let lettore = null, inLettore = false, genLettore = 0;
const WAV_MUTO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
function sbloccaLettore() {
  try {
    if (!lettore) { lettore = new Audio(); lettore.setAttribute("playsinline", ""); lettore.preload = "auto"; }
    if (inLettore) return;
    lettore.src = WAV_MUTO; const p = lettore.play(); if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}
/* audio di Gemini in un file WAV: se arriva grezzo (PCM a 16 bit) gli metto l'intestazione */
function wavDaGemini(b64, mime) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) {
    const dv0 = new DataView(u8.buffer); const bps = dv0.getUint32(28, true) || 48000;
    return { blob: new Blob([u8], { type: "audio/wav" }), durata: Math.max(0, u8.length - 44) / bps };
  }
  const rate = +((mime || "").match(/rate=(\d+)/) || [])[1] || 24000, n = u8.length & ~1;
  const h = new ArrayBuffer(44), dv = new DataView(h), w = (o, t) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
  w(0, "RIFF"); dv.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, n, true);
  return { blob: new Blob([h, u8.subarray(0, n)], { type: "audio/wav" }), durata: n / 2 / rate };
}
/* suona con l'elemento <audio>; false se iOS non lo lascia partire */
function suonaLettore(blob, durata, finito, velocita = 1, errore = null) {
  return new Promise(ok => {
    if (!lettore) { lettore = new Audio(); lettore.setAttribute("playsinline", ""); }
    /* Piper: suonata un po' più lenta diventa più grave (senza correggere il tono) */
    try { lettore.preservesPitch = lettore.webkitPreservesPitch = lettore.mozPreservesPitch = velocita === 1; lettore.defaultPlaybackRate = velocita; } catch (e) {}
    const url = URL.createObjectURL(blob); let chiuso = false, guardia = null; const gen = ++genLettore;
    const fine = () => { if (chiuso) return; if (gen !== genLettore) { chiuso = true; clearTimeout(guardia); URL.revokeObjectURL(url); return; } chiuso = true; clearTimeout(guardia); inLettore = false; lettore.onended = lettore.onerror = null; URL.revokeObjectURL(url); finito(); };
    lettore.onended = fine;
    lettore.onerror = () => { if (!inLettore) return; if (errore && !chiuso && gen === genLettore) { const f = finito; finito = () => {}; fine(); errore(); finito = f; return; } fine(); };
    lettore.src = url; inLettore = true; try { lettore.playbackRate = velocita; } catch (e) {}
    let deciso = false;
    const partito = () => { if (deciso) return; deciso = true; clearTimeout(attesa); guardia = setTimeout(fine, durata * 1000 + 4000); ok(true); };   /* se iOS non avvisa la fine, vado avanti lo stesso */
    const fallito = () => { if (deciso) return; deciso = true; clearTimeout(attesa); chiuso = true; inLettore = false; lettore.onended = lettore.onerror = null; try { lettore.pause(); } catch (e) {} URL.revokeObjectURL(url); ok(false); };
    /* su iPhone play() a volte non risponde mai né sì né no: dopo 2,5 secondi lo considero bloccato */
    const attesa = setTimeout(fallito, 2500);
    lettore.onplaying = () => { lettore.onplaying = null; partito(); };
    const p = lettore.play();
    if (p && p.then) p.then(partito, fallito);
  });
}
function usaVoceGemini() {
  return cfg.motoreVoce === "gemini" && usaGemini() && cfg.ttsFinita !== oggiISO() && Date.now() > ttsSospesaFino && !!(window.AudioContext || window.webkitAudioContext);
}
/* ---------- VOCE DIEGO (Microsoft, neurale, maschile italiana) ----------
   Passa da un piccolo Worker gratuito di Cloudflare (diego-worker.js, guida in diego.html).
   Serve internet; senza, o se non risponde, la frase la dice la voce del telefono. */
let diegoSospesoFino = 0, pezzoDiego = null;
/* controlla che sul Worker di Cloudflare ci sia il codice nuovo (quello vecchio parla con voce femminile) */
async function controllaWorkerDiego() {
  if ((cfg.motoreVoce !== "diego" && cfg.motoreVoce !== "gemini") || !/^https:\/\//.test(cfg.diegoUrl || "") || !navigator.onLine) return;
  try {
    const t = await (await fetch(cfg.diegoUrl.replace(/\/+$/, "") + "/", { cache: "no-store" })).text();
    if (!/versione 2/.test(t)) hint.textContent = "Il Worker di Diego su Cloudflare ha ancora il codice vecchio (voce femminile): apri diego.html, copia il codice e incollalo nel Worker con Deploy.";
  } catch (e) { hint.textContent = "Il Worker di Diego non risponde: controlla l'indirizzo nelle impostazioni."; }
}
setTimeout(() => { try { controllaWorkerDiego(); } catch (e) {} }, 4000);
/* Diego: voce scelta, oppure riserva di Gemini quando Gemini ha finito la sua quota */
function usaVoceDiego() { return (cfg.motoreVoce === "diego" || (cfg.motoreVoce === "gemini" && !usaVoceGemini() && !usaVoceNativa())) && /^https:\/\//.test(cfg.diegoUrl || "") && navigator.onLine && Date.now() > diegoSospesoFino; }
async function sintetizzaDiego(testo) {
  /* Diego è già una voce naturale: tono mai alterato (sennò diventa strana), velocità solo un filo */
  const r = Math.max(-12, Math.min(8, Math.round(((+cfg.rate || 1) - 1) * 100))), p = 0;
  const u = cfg.diegoUrl.replace(/\/+$/, "") + "/?t=" + encodeURIComponent(pulisciPerDiego(testo)) + "&r=" + r + "&p=" + p;
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(u, { signal: ctrl.signal });
    if (!res.ok) throw new Error((await res.text()).slice(0, 120) || ("errore " + res.status));
    const blob = await res.blob(); if (!blob.size) throw new Error("audio vuoto");
    return { testo, blob: new Blob([blob], { type: "audio/mpeg" }), durata: blob.size * 8 / 48000 };
  } finally { clearTimeout(t); }
}
/* secondo modo di suonare Diego: AudioContext (se l'elemento <audio> non parte o dà errore) */
async function suonaDiegoAudioContext(blob) {
  const ctx = contestoAudio(); if (!ctx) return false;
  if (ctx.state !== "running") { try { await Promise.race([ctx.resume(), new Promise(ok => setTimeout(ok, 1500))]); } catch (e) {} }
  if (ctx.state !== "running") return false;
  try {
    const ab = await blob.arrayBuffer();
    const buf = await new Promise((ok, ko) => ctx.decodeAudioData(ab, ok, ko));
    sorgente = ctx.createBufferSource(); sorgente.buffer = buf; sorgente.connect(ctx.destination);
    sorgente.onended = () => { sorgente = null; if (!fermaVoce) prossimaFrase(); };
    sorgente.start(); return true;
  } catch (e) { lm("voce Diego: audio non leggibile (" + String(e && e.message || e).slice(0, 60) + ")"); return false; }
}
/* toglie quello che una voce non deve leggere: asterischi, cancelletti, link, emoji */
function pulisciPerDiego(t) {
  return String(t).replace(/https?:\/\/\S+/g, "").replace(/[*_#`~>|\[\]{}]/g, " ")
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/\s+/g, " ").trim() || "…";
}
function bloccoDiego(primo) {
  let t = codaVoce.shift() || "";
  /* il primo pezzo corto, così Diego parte prima */
  if (primo && t.length > 160) { const i = Math.max(t.lastIndexOf(", ", 140), t.lastIndexOf(" ", 140)); if (i > 40) { codaVoce.unshift(t.slice(i + 1).trim()); t = t.slice(0, i + 1).trim(); } }
  if (!primo) while (codaVoce.length && t.length + codaVoce[0].length < 400) t += " " + codaVoce.shift();
  const b = { testo: t, p: sintetizzaDiego(t) }; b.p.catch(() => {}); return b;
}
async function prossimaDiego() {
  parlando = true; luce(true);
  const blocco = pezzoDiego || bloccoDiego(!primaVoceDetta); pezzoDiego = null;
  if (codaVoce.length) pezzoDiego = bloccoDiego(false);   /* preparo subito anche il pezzo dopo, mentre aspetto */
  let a;
  try { a = await blocco.p; }
  catch (e) {
    if (fermaVoce) { parlando = false; luce(false); return; }
    if (pezzoDiego) { codaVoce.unshift(pezzoDiego.testo); pezzoDiego = null; }
    lm("voce Diego non risponde: " + String(e && e.message || e).slice(0, 80));
    hint.textContent = "La voce Diego non risponde (" + String(e && e.name === "AbortError" ? "troppo lenta" : (e && e.message || e)).slice(0, 80) + "): per un minuto parlo con " + nomeRiserva() + ".";
    diegoSospesoFino = Date.now() + 60000; codaVoce.unshift(blocco.testo); prossimaFrase(); return;
  }
  if (fermaVoce) { parlando = false; luce(false); return; }
  hint.textContent = "Voce Diego: audio ricevuto (" + Math.round(a.blob.size / 1024) + " KB), lo suono…";
  let suonato = await suonaLettore(a.blob, a.durata, () => { if (!fermaVoce) prossimaFrase(); }, 1,
    () => { lm("voce Diego: il lettore audio non la suona, provo l'altro modo"); suonaDiegoAudioContext(a.blob); });
  if (fermaVoce) { parlando = false; luce(false); return; }
  if (!suonato) suonato = await suonaDiegoAudioContext(a.blob);
  if (fermaVoce) { parlando = false; luce(false); return; }
  if (!suonato) {
    lm("voce Diego bloccata dal telefono");
    if (usaVoceNativa()) { diegoSospesoFino = Date.now() + 60000; codaVoce.unshift(blocco.testo); soccorsoNativo("Diego bloccata dal telefono"); return; }
    hint.textContent = "Il telefono ha bloccato la voce: tocca la nuvola e te lo dico.";
    daSbloccare = [blocco.testo, ...codaVoce].join(" ").slice(0, 600); codaVoce = []; parlando = false; luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } return;
  }
  if (!primaVoceDetta && tDomanda) { primaVoceDetta = true; lm("voce Diego parte dopo " + secDa(tDomanda)); }
  if (!pezzoDiego && codaVoce.length) pezzoDiego = bloccoDiego(false);   /* preparo già il pezzo dopo */
}
/* ---------- VOCE NEURALE PIPER: open source, gira tutta nel telefono ----------
   Motore Piper TTS Web (ONNX Runtime Web + WebAssembly). L'unica voce italiana
   maschile di Piper è "Riccardo". La prima volta scarica il motore e la voce
   (circa 60 MB in tutto, meglio con il Wi-Fi); poi restano nel telefono e
   funziona anche senza internet. Profondità: la voce viene suonata un po' più
   lenta, quindi più grave e solenne. Riverbero leggero facoltativo. */
const PIPER_LIB = "https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm";
const PIPER_VOCE = "it_IT-riccardo-x_low";
let piper = null, piperPronto = false, piperErrore = "", riverbero = null, veniDaGemini = false;
function usaVocePiper() { return (cfg.motoreVoce === "piper" || (cfg.motoreVoce === "gemini" && !usaVoceGemini())) && !!(window.AudioContext || window.webkitAudioContext) && !(usaVoceNativa() && (Date.now() < piperFallitaFino || (cfg.motoreVoce === "gemini" && !piperPronto && (preparaPiper(), true)))); }
let piperFallitaFino = 0;
/* nome della voce che prende il posto di quella scelta, per gli avvisi */
function nomeRiserva() { return usaVoceNativa() && !piperPronto ? "Luca dell'iPhone" : "la voce Piper"; }
async function caricaPiper() {
  if (!piper) piper = await import(PIPER_LIB);
  return piper;
}
async function sintetizzaPiper(testo) {
  const lib = await caricaPiper();
  const primaVolta = !piperPronto;
  const wav = await lib.predict({ text: testo, voiceId: PIPER_VOCE }, primaVolta ? (p => {
    const perc = p && p.total ? Math.round(p.loaded * 100 / p.total) : 0;
    if (perc) hint.textContent = "Scarico la voce di Uriel: " + perc + "% (solo la prima volta)";
  }) : undefined);
  if (primaVolta) { piperPronto = true; if (/Scarico la voce/.test(hint.textContent)) hint.textContent = ""; }
  /* restituisco il file WAV (si suona con l'elemento <audio>, che su iPhone funziona anche dopo il microfono) e la sua durata */
  const ab = await wav.arrayBuffer(), dv = new DataView(ab);
  const bps = ab.byteLength > 44 ? dv.getUint32(28, true) || 32000 : 32000;
  return { wav: new Blob([ab], { type: "audio/wav" }), ab, durata: Math.max(0, ab.byteLength - 44) / bps };
}
function impulsoRiverbero(ctx) {
  if (riverbero && riverbero.context === ctx) return riverbero;
  const sec = 2.2, n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
  riverbero = ctx.createConvolver(); riverbero.buffer = b; return riverbero;
}
let pezzoPiper = null;
/* Piper scelto: lo carico subito in sottofondo (la prima volta scarica la voce), così la prima risposta non aspetta */
setTimeout(() => { try { preparaPiper(); } catch (e) {} }, 6000);
function preparaPiper() { if ((cfg.motoreVoce === "piper" || cfg.motoreVoce === "gemini") && !piperPronto && !preparaPiper.via) { preparaPiper.via = true; sintetizzaPiper("Ciao.").then(() => lm("voce Piper pronta"), e => { preparaPiper.via = false; lm("voce Piper non pronta: " + String(e && e.message || e).slice(0, 60)); }); } }
function bloccoPiper(giaGemini) { const t = codaVoce.shift(); const b = { testo: t, p: sintetizzaPiper(t), giaGemini: !!giaGemini }; b.p.catch(() => {}); return b; }
async function prossimaPiper() {
  parlando = true; luce(true);
  const ctx = contestoAudio();
  const blocco = pezzoPiper || bloccoPiper(veniDaGemini); pezzoPiper = null; veniDaGemini = false;
  let pz;
  /* VOCE STABILE (12 dicembre): Piper non può più far aspettare all'infinito. La prima volta scarica circa 60 MB e prima
     Uriel restava muto finché non finiva (o per sempre, se lo scaricamento si piantava). Ora: al massimo 8 secondi
     (12 se è già pronto), poi la frase la dice Luca dell'iPhone e Piper continua a prepararsi in sottofondo. */
  try { pz = await Promise.race([blocco.p, new Promise((_, ko) => setTimeout(() => ko(new Error(piperPronto ? "troppo lenta" : "si sta ancora scaricando")), piperPronto ? 12000 : 8000))]); piperErrore = ""; }
  catch (e) {
    if (fermaVoce) { parlando = false; luce(false); return; }
    lm("voce Piper non partita: " + String(e && e.message || e).slice(0, 80));
    piperErrore = String(e && e.message || e).slice(0, 120);
    if (!piperPronto) { piperFallitaFino = Date.now() + 90000; preparaPiper(); }   /* intanto continua a scaricarsi */
    else piperFallitaFino = Date.now() + 30000;
    /* mai muto: nell'app c'è sempre Luca dell'iPhone, che non dipende da internet né da quote */
    if (usaVoceNativa()) { if (pezzoPiper) { codaVoce.unshift(pezzoPiper.testo); pezzoPiper = null; } codaVoce.unshift(blocco.testo); soccorsoNativo("Piper " + piperErrore); return; }
    /* niente voce del telefono (metallica): se Gemini può, provo Gemini; altrimenti la risposta resta scritta */
    /* una volta sola per frase: prima, se anche Gemini falliva, Gemini e Piper si rimandavano la frase all'infinito e Uriel restava muto */
    if (cfg.motoreVoce === "gemini" && usaGemini() && navigator.onLine && cfg.ttsFinita !== oggiISO() && !blocco.giaGemini) { ttsSospesaFino = 0; codaVoce.unshift(blocco.testo); prossimaGemini(); return; }
    /* 13 dicembre: mai più muto. Prima, con Gemini o Piper scelti, qui la risposta restava solo scritta.
       Ora per 2 minuti parla la voce del telefono (Luca se c'è), così la risposta non salta da una voce all'altra. */
    if (pezzoPiper) { codaVoce.unshift(pezzoPiper.testo); pezzoPiper = null; }
    hint.textContent = "La voce Piper non è partita" + (navigator.onLine ? "" : " (la prima volta serve internet)") + ": per ora parlo con la voce del telefono.";
    telefonoFino = Date.now() + 120000; codaVoce.unshift(blocco.testo); prossimaFrase(); return;
  }
  if (fermaVoce) { parlando = false; luce(false); return; }
  const prof = Math.min(1, Math.max(0.7, cfg.piperProf || 0.86));
  const dopo = () => setTimeout(() => { if (!fermaVoce) prossimaFrase(); }, Math.max(0, +cfg.piperPausa || 0));
  /* prima strada: elemento <audio> (su iPhone l'AudioContext dopo il microfono resta "interrotto" e la voce taceva) */
  const suonato = await suonaLettore(pz.wav, pz.durata / prof, dopo, prof);
  if (fermaVoce) { parlando = false; luce(false); return; }
  if (suonato) {
    if (!primaVoceDetta && tDomanda) { primaVoceDetta = true; lm("voce Piper parte dopo " + secDa(tDomanda)); }
    if (!pezzoPiper && codaVoce.length) pezzoPiper = bloccoPiper();
    return;
  }
  /* seconda strada: AudioContext, con il riverbero */
  if (ctx && ctx.state !== "running") { try { await Promise.race([ctx.resume(), new Promise(ok => setTimeout(ok, 1500))]); } catch (e) {} }
  let buf = null;
  if (ctx && ctx.state === "running") { try { buf = await new Promise((ok, ko) => ctx.decodeAudioData(pz.ab.slice(0), ok, ko)); } catch (e) {} }
  if (!buf) {
    lm("voce Piper bloccata dal telefono (audio " + (ctx ? ctx.state : "assente") + ")");
    if (usaVoceNativa()) { piperFallitaFino = Date.now() + 30000; codaVoce.unshift(pz.testo || blocco.testo); soccorsoNativo("Piper bloccata dal telefono"); return; }
    hint.textContent = "Il telefono ha bloccato la voce: tocca la nuvola e te lo dico.";
    daSbloccare = [pz.testo || blocco.testo, ...codaVoce].join(" ").slice(0, 600); codaVoce = []; parlando = false; luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } return;
  }
  sorgente = ctx.createBufferSource(); sorgente.buffer = buf;
  sorgente.playbackRate.value = Math.min(1, Math.max(0.7, cfg.piperProf || 0.86));
  const secco = ctx.createGain(); secco.gain.value = 1;
  sorgente.connect(secco); secco.connect(ctx.destination);
  if (cfg.piperRiverbero) { const umido = ctx.createGain(); umido.gain.value = 0.22; const rv = impulsoRiverbero(ctx); sorgente.connect(rv); rv.connect(umido); umido.connect(ctx.destination); }
  sorgente.onended = () => { sorgente = null; dopo(); };
  sorgente.start();
  if (!primaVoceDetta && tDomanda) { primaVoceDetta = true; lm("voce Piper parte dopo " + secDa(tDomanda)); }
  if (!pezzoPiper && codaVoce.length) pezzoPiper = bloccoPiper();   /* preparo già la frase dopo */
}

/* LIMITI DI GOOGLE: un 429 spesso è solo il limite al minuto (troppe frasi di fila), non quello del giorno.
   Prima ogni 429 spegneva la voce di Gemini fino a domani e si passava alla voce metallica del telefono.
   Ora: limite al minuto -> provo gli altri modelli (ognuno ha la sua quota) e al massimo faccio una pausa breve. */
async function leggiLimite(r, m) {
  let msg = "", sec = 0;
  try { const j = await r.clone().json(); msg = j.error?.message || ""; const rd = (j.error?.details || []).find(d => d.retryDelay); if (rd) sec = parseFloat(rd.retryDelay) || 0; } catch (e) {}
  const giorno = /per[ _-]?day|daily|giornalier/i.test(msg);
  if (giorno) segnaEsaurito(m);
  ultimoErroreTts = m + ": limite " + (giorno ? "del giorno" : "al minuto") + " (429)";
  return { giorno, sec };
}
/* modelli della voce già finiti oggi (si saltano fino a domani) e modelli che Google non conosce (si saltano fino alla
   prossima apertura): così ogni frase va subito a un modello che funziona invece di riprovare quelli esauriti */
const ttsInesistenti = new Set();
const ttsEsauritiOggi = () => cfg.ttsEsauriti && cfg.ttsEsauriti.giorno === oggiISO() ? cfg.ttsEsauriti.modelli : [];
function segnaEsaurito(m) { const l = ttsEsauritiOggi(); if (!l.includes(m)) { cfg.ttsEsauriti = { giorno: oggiISO(), modelli: [...l, m] }; salva(); } }
async function sintetizza(testo, signal) {
  const limiti = [];
  const voce = cfg.voceGemini || "Charon";
  const h = { "Content-Type": "application/json", "x-goog-api-key": cfg.gkey };
  const tutti = cfg.ttsModello ? [cfg.ttsModello, ...MODELLI_TTS.filter(m => m !== cfg.ttsModello)] : MODELLI_TTS;
  const modelli = tutti.filter(m => !ttsEsauritiOggi().includes(m) && !ttsInesistenti.has(m));
  if (!modelli.length) { ultimoErroreTts = "tutti i modelli della voce hanno finito le frasi gratuite di oggi"; throw { codice: "limite", giorno: true, sec: 0 }; }
  for (const m of modelli) {
    /* formato nuovo (interactions); se l'ultima volta ha funzionato il classico, salto questa richiesta (meno attesa) */
    let r = cfg.ttsFormato === "classico" && m === cfg.ttsModello ? { ok: false, status: 0, saltato: true } : await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", { method: "POST", signal, headers: h, body: JSON.stringify({
      model: m, input: [{ type: "user_input", content: [{ type: "text", text: testo, annotations: [{ type: "speech_metadata", style: STILE_VOCE }] }] }],
      response_format: { type: "audio" }, generation_config: { speech_config: [{ voice: voce }] } }) });
    if (r.status === 429) { limiti.push(await leggiLimite(r, m)); continue; }   /* quota di questo modello finita: provo il prossimo */
    if (r.status === 401 || r.status === 403) { ultimoErroreTts = "chiave non accettata (" + r.status + ")"; throw { codice: "chiave" }; }
    if (!r.ok && !r.saltato) { try { ultimoErroreTts = m + ": " + r.status + " " + ((await r.clone().json()).error?.message || "").slice(0, 120); } catch (e) { ultimoErroreTts = m + ": " + r.status; } }
    if (r.ok) {
      const j = await r.json();
      const a = (j.steps || []).filter(x => x.type === "model_output").flatMap(x => x.content || []).filter(c => c.type === "audio").pop() || j.output_audio;
      if (a && a.data) { if (cfg.ttsModello !== m || cfg.ttsFormato !== "nuovo") { cfg.ttsModello = m; cfg.ttsFormato = "nuovo"; salva(); } return { b64: a.data, mime: a.mime_type || a.mimeType || "audio/wav" }; }
    }
    /* formato classico (generateContent) */
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", signal, headers: h, body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: "Leggi con voce maschile profonda, calma e rilassante, come un angelo: " + testo }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voce } } } } }) });
    if (r.status === 429) { limiti.push(await leggiLimite(r, m)); continue; }
    if (r.status === 404) ttsInesistenti.add(m);   /* Google non conosce questo modello */
    if (!r.ok) { try { ultimoErroreTts = m + ": " + r.status + " " + ((await r.clone().json()).error?.message || "").slice(0, 120); } catch (e) { ultimoErroreTts = m + ": " + r.status; } }
    if (r.ok) {
      const j = await r.json(); const p = (j.candidates?.[0]?.content?.parts || []).find(x => x.inlineData || x.inline_data); const d = p && (p.inlineData || p.inline_data);
      if (d && d.data) { if (cfg.ttsModello !== m || cfg.ttsFormato !== "classico") { cfg.ttsModello = m; cfg.ttsFormato = "classico"; salva(); } return { b64: d.data, mime: d.mimeType || d.mime_type || "audio/L16;rate=24000" }; }
    }
  }
  if (limiti.length) throw { codice: "limite", giorno: limiti.every(l => l.giorno), sec: Math.max(0, ...limiti.map(l => l.sec)) };
  throw { codice: "tts" };
}
function bufferAudio(b64, mime) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46) /* WAV */
    return new Promise((ok, ko) => actx.decodeAudioData(u8.buffer, ok, ko));
  const rate = +((mime || "").match(/rate=(\d+)/) || [])[1] || 24000, n = u8.length >> 1, dv = new DataView(u8.buffer);
  const buf = actx.createBuffer(1, n, rate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = dv.getInt16(i * 2, true) / 32768;
  return Promise.resolve(buf);
}
/* primo pezzo di una risposta: solo la prima frase, così l'audio arriva prima; i pezzi dopo (preparati mentre
   parla) uniscono più frasi, fino a circa 300 caratteri */
function bloccoTts(primo) {
  let t = codaVoce.shift() || "";
  /* il piano gratuito di Google dà solo 3 richieste al minuto per ogni modello della voce: con pezzi piccoli la quota
     finiva a metà risposta e la voce si interrompeva. Dopo il primo pezzo (corto, per partire subito) mando pezzi grandi. */
  if (!primo) while (codaVoce.length && t.length + codaVoce[0].length < 1000) t += " " + codaVoce.shift();
  if (!ctrlTts) ctrlTts = new AbortController(); return { testo: t, p: sintetizza(t, ctrlTts.signal) }; }
async function prossimaGemini() {
  parlando = true; luce(true);
  const ctx = contestoAudio();
  const blocco = prossimoAudio || bloccoTts(!primaVoceDetta); prossimoAudio = null;
  let buf;
  let wavGemini = null;
  let a0 = null;
  /* se Google non manda l'audio entro 9 secondi, questa frase la dice la voce del telefono: mai restare muti */
  try { const a = await Promise.race([blocco.p, new Promise((_, ko) => setTimeout(() => ko({ codice: "lenta" }), primaVoceDetta ? 20000 : 9000))]);   /* i pezzi dopo il primo sono più lunghi: Google ci mette di più */ a0 = a; try { wavGemini = wavDaGemini(a.b64, a.mime); } catch (e) { buf = await bufferAudio(a.b64, a.mime); } ttsFalliti = 0; }
  catch (e) {
    if (fermaVoce || (e && e.name === "AbortError")) { parlando = false; luce(false); return; }
    if (e && e.codice === "limite" && e.giorno) { cfg.ttsFinita = oggiISO(); salva(); hint.textContent = "La voce di Gemini è finita per oggi: fino a domani parlo con " + nomeRiserva() + "."; }
    else if (e && e.codice === "limite") { const sec = Math.min(300, Math.max(45, e.sec || 60)); ttsSospesaFino = Date.now() + sec * 1000; hint.textContent = "Troppe frasi di fila per la voce di Gemini: per " + Math.round(sec) + " secondi parlo con " + nomeRiserva() + ", poi torna Gemini."; }
    else { if (e && e.codice === "chiave") ttsSospesaFino = Date.now() + 60 * 60000; else if (++ttsFalliti >= 2) { ttsSospesaFino = Date.now() + 10 * 60000; ttsFalliti = 0; }
      hint.textContent = "La voce di Gemini non risponde" + (ultimoErroreTts ? " (" + ultimoErroreTts + ")" : "") + ": per ora parlo con " + nomeRiserva() + "."; }
    lm("voce di Gemini non risponde: " + ((e && e.codice === "lenta") ? "nessun audio in 9 secondi" : (ultimoErroreTts || (e && e.codice) || "errore")));
    /* il resto di questa risposta lo dice subito la voce del telefono (prima riprovava Gemini a ogni frase e restava muto) */
    ttsSospesaFino = Math.max(ttsSospesaFino, Date.now() + (e && e.codice === "lenta" ? 120000 : 30000));
    codaVoce.unshift(blocco.testo); veniDaGemini = true; prossimaFrase(); return;   /* questo pezzo lo dice Piper (o Diego, se c'è) */
  }
  if (fermaVoce) { parlando = false; luce(false); return; }
  let suonato = false;
  if (wavGemini) suonato = await suonaLettore(wavGemini.blob, wavGemini.durata, () => { if (!fermaVoce) prossimaFrase(); });
  if (fermaVoce) { parlando = false; luce(false); return; }
  if (!suonato) {
    /* l'elemento <audio> non è partito: provo l'AudioContext, se il telefono lo lascia ripartire */
    if (ctx && ctx.state !== "running") { try { await Promise.race([ctx.resume(), new Promise(ok => setTimeout(ok, 1500))]); } catch (e) {} }
    if (!ctx || ctx.state !== "running") {
      lm("voce di Gemini bloccata dal telefono (audio " + (ctx ? ctx.state : "assente") + "): questa frase con la voce del telefono");
      ttsSospesaFino = Date.now() + 30000; codaVoce.unshift(blocco.testo); prossimaFrase(); return;
    }
    if (!buf) { try { buf = await bufferAudio(a0.b64, a0.mime); } catch (e) { ttsSospesaFino = Date.now() + 30000; codaVoce.unshift(blocco.testo); prossimaFrase(); return; } }
    sorgente = ctx.createBufferSource(); sorgente.buffer = buf; sorgente.connect(ctx.destination);
    sorgente.onended = () => { sorgente = null; prossimaFrase(); };
    sorgente.start();
  }
  if (!primaVoceDetta && tDomanda) { primaVoceDetta = true; lm("voce di Gemini " + (cfg.voceGemini || "Charon") + " parte dopo " + secDa(tDomanda)); }
  /* mentre parla, preparo già il pezzo successivo */
  const prepara = () => { if (!prossimoAudio && codaVoce.length && !fermaVoce && (sorgente || inLettore)) prossimoAudio = bloccoTts(false); };
  setTimeout(prepara, 400); setTimeout(prepara, Math.max(800, (wavGemini ? wavGemini.durata : buf.duration) * 500));
}
let codaVoce = [], parlando = false, fermaVoce = false, voceFinita = null, daSbloccare = "";
let ultimaRisorsa = false, soloStaVolta = false, riprovata = false, falliVoce = 0, ultimaFallita = "", attesaVoci = false;
const vociPartite = new Set();   /* voci che in questa sessione hanno già parlato */
/* tono e velocità: profondo, calmo, rilassante */
function regolaVoce(u, v) {
  if (v) u.voice = v; u.lang = v ? v.lang : "it-IT";
  u.rate = cfg.rate || 1; u.pitch = cfg.pitch || 1;
}

/* iOS: dopo che il microfono ha ascoltato, l'audio resta in modalità "chiamata"
   e la voce di Uriel esce bassissima o non esce. Qui diciamo al telefono
   quando stiamo ascoltando e quando stiamo parlando (Safari 17 e successivi).
   In modalità "riproduzione" la voce si sente anche con l'interruttore su silenzioso. */
function modoAudio(tipo) {
  /* nell'app l'audio (microfono e voce) lo governa l'iPhone: se la pagina cambia il modo audio, il riconoscimento dell'app
     resta "aperto" ma non riceve più il suono (13 dicembre: registro fermo ad "aperto", nessuna parola sentita) */
  /* ...ma prima di parlare il modo "riproduzione" serve: il microfono dell'app lascia l'iPhone in modo "registrazione"
     e la voce non esce (14 dicembre: la risposta compariva scritta ma Uriel restava muto). Quindi nell'app tocco solo
     il modo per parlare, mai quello per ascoltare. */
  /* 15 dicembre, Christian: con la regola qui sopra l'app si chiudeva (crash) appena finito di dire "Ciao Uriel": la pagina
     metteva l'iPhone in "riproduzione" mentre il microfono dell'app era ancora acceso, e iOS chiude l'app. Nell'app quindi la
     pagina non tocca MAI il modo audio: microfono e altoparlante li gestisce solo l'app (come nella versione 77). */
  if (window.urielNativo) return;
  if (vadAttivo && tipo === "playback") tipo = "play-and-record";   /* il microfono resta aperto per poter interrompere */
  try { if (navigator.audioSession && navigator.audioSession.type !== tipo) navigator.audioSession.type = tipo; } catch (e) {}
}
function primeVoce() { /* iOS: la voce va "sbloccata" da un tocco; lo rifacciamo a ogni tocco perché iOS la riblocca quando l'app va in sottofondo */
  try { const c = contestoAudio(); if (c) { const b = c.createBuffer(1, 1, 22050), s0 = c.createBufferSource(); s0.buffer = b; s0.connect(c.destination); s0.start(); } } catch (e) {}
  /* NIENTE suono di sblocco qui: questo tocco apre anche il microfono, e un audio che parte nello stesso momento
     prende il posto del microfono sull'iPhone (non sentiva niente, si riapriva più volte e non rispondeva). */
  if (!synth || parlando) return;
  if (usaVoceNativa()) { daSbloccare = ""; return; }   /* app 1.2: la voce è quella dell'iPhone, non serve sbloccare quella di Safari */
  try {
    if (synth.paused) synth.resume();
    /* niente cancel() qui: su iOS una frase pronunciata subito dopo cancel() viene scartata */
    const vp = voceScelta();
    /* senza voce maschile la frase rimasta in sospeso non la leggo (uscirebbe con Alice): sblocco solo, in silenzio */
    const u = new SpeechSynthesisUtterance(vp && daSbloccare ? daSbloccare : " "); regolaVoce(u, vp); u.volume = vp && daSbloccare ? 1 : 0;
    daSbloccare = ""; synth.speak(u); primeVoce.ok = true;
  } catch (e) {}
}
/* ---------- APP URIEL 1.2: LA VOCE LA DICE L'IPHONE (AVSpeechSynthesizer) ----------
   Nell'app 1.2 la "voce del telefono" non passa da Safari (che dà solo Alice e voci di base) ma dall'iPhone stesso,
   con Luca migliorato se è scaricato: sempre la stessa, maschile, gratis, senza internet e senza limiti.
   Vale anche come riserva quando la voce di Gemini non risponde. In Safari e nell'app 1.1 non cambia niente. */
let voceNativa = null, nativaSenzaMaschile = false, tentativiNativa = 0;
function chiediVoceNativa() {
  try {
    if (!window.urielNativoVoceDisponibile || !window.urielNativoVoce || voceNativa) return;
    const n = ++tentativiNativa;
    /* se l'iPhone non risponde entro 2 secondi riprovo (fino a 4 volte): prima una risposta persa lasciava Alice */
    const t = setTimeout(() => { if (!voceNativa && n === tentativiNativa && tentativiNativa < 4) { lm("voce dell'iPhone: nessuna risposta, riprovo"); chiediVoceNativa(); } }, 2000);
    window.urielNativoVoce().then(r => {
      clearTimeout(t);
      voceNativa = (r && r.voce) || null; nativaSenzaMaschile = !voceNativa; try { scriviStatoLuca(); if (panel.classList.contains("open")) riempiVoci(); } catch (e) {}
      lm("voce dell'iPhone: " + (voceNativa ? voceNativa.nome + (voceNativa.qualita ? " " + voceNativa.qualita : "") : "nessuna voce maschile: scarica Luca in Impostazioni › Accessibilità › Contenuto letto › Voci › Italiano"));
    }).catch(() => {});
  } catch (e) {}
}
/* app 1.2: la voce dell'iPhone si usa anche se non ha ancora detto quale voce ha: sceglie lei Luca (mai Alice) */
function usaVoceNativa() { return !!(window.urielNativoVoceDisponibile && window.urielNativoParla && !nativaSenzaMaschile); }
/* VOCE STABILE (12 dicembre): quando la voce scelta (Gemini, Piper, Diego) non parte, la frase la dice Luca dell'iPhone
   invece di restare muti. Luca resta per 2 minuti, così la risposta non salta da una voce all'altra. */
let nativaFino = 0, falliNativa = 0, fraseRipetuta = null, telefonoFino = 0;
function rimettiInCoda() {
  /* i pezzi già preparati per le altre voci tornano in testa alla coda, nell'ordine giusto */
  const pronti = [prossimoAudio, pezzoPiper, pezzoDiego].filter(Boolean).map(b => b.testo).filter(Boolean);
  prossimoAudio = null; pezzoPiper = null; pezzoDiego = null;
  if (pronti.length) codaVoce.unshift(...pronti);
}
function soccorsoNativo(motivo) {
  lm("voce di riserva: Luca dell'iPhone (" + String(motivo || "").slice(0, 60) + ")");
  nativaFino = Date.now() + 120000; rimettiInCoda();
  if (!fermaVoce && codaVoce.length) prossimaNativa(); else prossimaFrase();
}
function prossimaNativa() {
  parlando = true; luce(true);
  const frase = codaVoce.shift();
  if (!frase || !frase.trim()) { prossimaFrase(); return; }
  /* per l'iPhone 0,5 è la velocità normale: un po' sotto, per una voce calma e lenta. Tono quasi naturale:
     sotto 0,92 Luca diventa metallico, la profondità la dà Luca migliorata e il ritmo lento */
  const velocita = Math.max(0.3, Math.min(0.6, 0.5 * (cfg.rate || 1)));
  const tono = Math.max(0.92, Math.min(1.05, cfg.pitch || 1));
  let finito = false, partita = false, guardia = null, attese = 0;
  const avanti = ok => {
    if (finito) return; finito = true; clearTimeout(guardia); falliNativa = 0;
    /* frase interrotta senza che l'abbia fermata Christian (es. l'iPhone ha preso l'audio): la ripeto una volta, non la perdo */
    if (ok === false && !fermaVoce && fraseRipetuta !== frase) { lm("voce dell'iPhone interrotta: ripeto la frase"); fraseRipetuta = frase; codaVoce.unshift(frase); setTimeout(() => { if (!fermaVoce) prossimaFrase(); }, 250); return; }
    if (!fermaVoce) prossimaFrase();
  };
  /* guardia: se l'iPhone non dice mai "finito", vado avanti lo stesso, ma solo quando ha davvero smesso di parlare
     (prima la guardia scattava mentre Luca parlava ancora, il microfono si riapriva e gli tagliava la voce) */
  const controlla = () => {
    if (finito) return;
    if (window.urielNativoParlando && attese++ < 20) { guardia = setTimeout(controlla, 1500); return; }
    lm("voce dell'iPhone non ha finito in tempo: vado avanti"); window.urielNativoParlando = false; avanti(true);
  };
  guardia = setTimeout(controlla, 15000);
  const nome = voceNativa ? voceNativa.nome : "Luca";
  const inizio = () => {
    partita = true; clearTimeout(guardia); guardia = setTimeout(controlla, Math.max(8000, frase.length * 150 + 4000));
    if (!primaVoceDetta && tDomanda) { primaVoceDetta = true; lm("voce dell'iPhone " + nome + " parte dopo " + secDa(tDomanda)); }
  };
  const fallita = msg => {
    if (finito) return; finito = true; clearTimeout(guardia);
    lm("voce dell'iPhone non partita: " + String(msg).slice(0, 60));
    if (/nessuna-voce-maschile/.test(msg)) { nativaSenzaMaschile = true; hint.textContent = "Manca la voce Luca: scaricala in Impostazioni › Accessibilità › Contenuto letto › Voci › Italiano › Luca (migliorata)."; }
    voceNativa = null;
    /* al massimo 3 tentativi di fila: prima un errore continuo faceva girare Uriel a vuoto senza mai parlare */
    if (++falliNativa >= 3 || nativaSenzaMaschile) {
      falliNativa = 0; nativaFino = 0;
      hint.textContent = hint.textContent || "La voce dell'iPhone non parte: la risposta è scritta qui sotto.";
      document.body.classList.add("testo"); codaVoce = []; parlando = false; luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } return;
    }
    codaVoce.unshift(frase); setTimeout(() => { if (!fermaVoce) prossimaFrase(); }, 400);
  };
  try {
    window.urielNativoParla(frase, { velocita, tono, voce: voceNativa ? voceNativa.id : undefined, inizio }).then(avanti)
      .catch(e => fallita(String(e && e.message || e)));
  } catch (e) { fallita(String(e && e.message || e)); }
}
function diciFrase(t) {
  /* il registro (Impostazioni) dice perché Uriel resta muto: prima questi casi non lasciavano traccia */
  if (!cfg.speak) { if (!diciFrase.spenta) { diciFrase.spenta = true; lm("voce spenta nelle impostazioni (casella Voce)"); } return; }
  if (!synth && !usaVoceDiego() && !usaVoceGemini() && !usaVocePiper() && !usaVoceNativa()) { lm("nessuna voce disponibile in questo telefono"); return; }
  if (!t.trim()) return;
  if (ascolto && rec) { try { rec.abort(); } catch (e) {} }   /* mai parlare con il microfono aperto */
  modoAudio("playback");
  codaVoce.push(t.trim()); fermaVoce = false;
  if (!parlando) { parlando = true; setTimeout(prossimaFrase, ultimoCancel && Date.now() - ultimoCancel < 400 ? 400 : 60); }
}
function prossimaFrase() {
  if (fermaVoce || (!codaVoce.length && !prossimoAudio && !pezzoPiper && !pezzoDiego)) { parlando = false; fineVoce = Date.now(); luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } return; }
  /* app 1.2, dopo un guasto della voce scelta: per un po' parla Luca dell'iPhone, senza saltare da una voce all'altra a ogni frase */
  if (usaVoceNativa() && Date.now() < nativaFino) { rimettiInCoda(); if (codaVoce.length) { prossimaNativa(); return; } }
  const riserva = Date.now() < telefonoFino;   /* dopo un guasto di Piper: voce del telefono per un po' */
  if (riserva) rimettiInCoda();
  if (!riserva && (usaVoceDiego() || pezzoDiego)) { prossimaDiego(); return; }
  if (!riserva && usaVoceGemini()) { prossimaGemini(); return; }
  if (!riserva && usaVocePiper()) { prossimaPiper(); return; }
  if (!codaVoce.length) { prossimoAudio = null; parlando = false; luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } return; }
  if (usaVoceNativa()) { prossimaNativa(); return; }   /* app 1.2: la voce del telefono è il Luca vero dell'iPhone */
  /* le voci del telefono arrivano un attimo dopo l'avvio: se non ci sono ancora,
     aspetto (al massimo 2 secondi) invece di partire con una voce qualsiasi */
  if (!voci().length && !attesaVoci) {
    attesaVoci = true; parlando = true;
    let via = false; const vai = () => { if (via) return; via = true; try { synth.removeEventListener("voiceschanged", vai); } catch (e) {} prossimaFrase(); };
    try { synth.addEventListener("voiceschanged", vai); } catch (e) {}
    setTimeout(vai, 2000); return;
  }
  let v = soloStaVolta ? voceRiserva(voceScelta()) : voceScelta();
  if (!v && !ultimaRisorsa) {
    /* nessuna voce maschile nel telefono: senza voce scelta iOS userebbe Alice (femminile). Provo Piper,
       se non ha appena fallito; altrimenti resto in silenzio e la risposta resta scritta. */
    /* 13 dicembre: meglio una voce qualsiasi che il silenzio (Christian: "non risponde, non esce voce").
       Uso la voce italiana predefinita del telefono e dico come avere Luca. */
    lm("nessuna voce maschile nel telefono: uso la voce italiana predefinita per non restare muto");
    ultimaRisorsa = true;
  }
  if (!v) v = voci()[0] || null;
  parlando = true; luce(true);
  const frase = codaVoce.shift();
  const u = new SpeechSynthesisUtterance(frase);
  regolaVoce(u, v); u.volume = 1;
  try { if (synth.paused) synth.resume(); } catch (e) {}
  let fatto = false, partita = false;
  const fine = () => { if (!fatto) { fatto = true; clearTimeout(g); clearTimeout(w); prossimaFrase(); } };
  const g = setTimeout(fine, Math.max(8000, frase.length * 160));
  /* Controllo: se la voce non parte, prima aspetto (le voci migliori dell'iPhone la prima volta
     ci mettono qualche secondo a caricarsi), poi riprovo con la STESSA voce; solo se tace ancora
     dico questa frase con la voce di base. La voce scelta non viene mai cambiata da sola. */
  const attesa = v && !vociPartite.has(idVoce(v)) ? 7000 : 4000;
  const w = setTimeout(() => {
    if (partita || fatto) return;
    /* iPhone a volte parla senza avvisare che ha cominciato: se sta parlando, va bene così */
    try { if (synth.speaking && !synth.paused) { partita = true; return; } } catch (e) {}
    fatto = true; clearTimeout(g);
    lm("voce del telefono non partita (" + (v ? nomeQualita(v) : "predefinita") + (riprovata ? ", secondo tentativo" : "") + (soloStaVolta ? ", voce di riserva" : "") + ")");
    try { synth.cancel(); } catch (e) {}
    /* la voce dell'iPhone a volte resta "incastrata": la sblocco (pausa, ripresa, riprovo il modo riproduzione) e riprovo */
    if (!riprovata) { riprovata = true; try { synth.pause(); synth.resume(); } catch (e) {} modoAudio("playback"); codaVoce.unshift(frase); setTimeout(prossimaFrase, 600); return; }
    if (v && !soloStaVolta) { riprovata = false; soloStaVolta = true; ultimaFallita = idVoce(v); codaVoce.unshift(frase); setTimeout(prossimaFrase, 400); return; }
    soloStaVolta = false; riprovata = false; falliVoce = 0;
    daSbloccare = [frase, ...codaVoce].join(" ").slice(0, 600); codaVoce = []; parlando = false; luce(false);
    hint.textContent = "Il telefono ha bloccato la voce: tocca la nuvola e te lo dico.";
    if (voceFinita) { const f = voceFinita; voceFinita = null; f(); }
  }, attesa);
  u.onstart = () => {
    partita = true; riprovata = false; hint.textContent = hint.textContent.startsWith("Il telefono ha bloccato") ? "" : hint.textContent;
    if (v) vociPartite.add(idVoce(v));
    if (!primaVoceDetta && tDomanda) { primaVoceDetta = true; lm("voce parte (" + (v ? nomeQualita(v) : "predefinita") + ", tono " + u.pitch + ") dopo " + secDa(tDomanda)); }
    if (soloStaVolta) {
      soloStaVolta = false;
      if (cfg.voice && (cfg.voice === ultimaFallita || (voceCache && idVoce(voceCache) === ultimaFallita))) {
        /* voce scelta a mano: non la tolgo mai, dico solo come sistemarla */
        hint.textContent = "La voce scelta non parte: controlla che sia scaricata in Impostazioni › Accessibilità › Contenuto letto › Voci › Italiano.";
      } else if (++falliVoce >= 3) { falliVoce = 0; cfg.vociRotte = [...new Set([...(cfg.vociRotte || []), ultimaFallita])]; if (cfg.voceFissa === ultimaFallita) cfg.voceFissa = ""; salva(); }
    } else if (v) falliVoce = 0;
  };
  u.onend = fine; u.onerror = e => { lm("errore della voce del telefono: " + ((e && e.error) || "sconosciuto")); if (e && e.error === "not-allowed") { partita = false; return; } fine(); };
  synth.speak(u);
}
function attendiVoce() {
  return new Promise(r => { if (!parlando && !codaVoce.length) r(); else voceFinita = r; }).then(async () => {
    /* app 1.2: il microfono si riapre solo quando Luca ha smesso davvero di parlare (al massimo 15 secondi in più) */
    const t0 = Date.now();
    while (window.urielNativoParlando && !fermaVoce && Date.now() - t0 < 15000) await new Promise(ok => setTimeout(ok, 200));
  });
}
let ultimoCancel = 0;
function zittisci() { try { if (window.urielNativoZitto && usaVoceNativa()) window.urielNativoZitto(); } catch (e) {} try { if (lettore && inLettore) { lettore.onended = lettore.onerror = null; lettore.pause(); inLettore = false; } } catch (e) {} genLettore++; fermaVoce = true; codaVoce = []; prossimoAudio = null; pezzoPiper = null; pezzoDiego = null; try { if (sorgente) { sorgente.onended = null; sorgente.stop(); } } catch (e) {} sorgente = null; if (ctrlTts) { try { ctrlTts.abort(); } catch (e) {} ctrlTts = null; } try { if (synth && (synth.speaking || synth.pending)) { synth.cancel(); ultimoCancel = Date.now(); } } catch (e) {} parlando = false; luce(false); if (voceFinita) { const f = voceFinita; voceFinita = null; f(); } }
let mt = null;
function luce(on) { clearInterval(mt); face.style.filter = ""; if (on) mt = setInterval(() => { face.style.filter = `brightness(${1 + Math.random() * .14})`; }, 180); }

/* ---------- ascolto (riconoscimento vocale del telefono) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
/* registro del microfono: si legge nelle impostazioni, serve a capire dove si blocca */
const logMicro = [], t0Micro = Date.now();
function lm(x) { logMicro.push(((Date.now() - t0Micro) / 1000).toFixed(1) + "s " + x); if (logMicro.length > 25) logMicro.shift(); }
let rec = null, ascolto = false, conv = false, finale = "", parziale = "", silenzio = null, nienteSentito = 0;
const SILENZIO_MS = 1400;   /* 13 dicembre: con 1 secondo una breve pausa a metà frase mandava la domanda a metà */

function preparaAscolto() {
  if (!SR) return;
  rec = new SR(); rec.lang = "it-IT"; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
  rec.onstart = () => { lm("aperto"); ascolto = true; finale = ""; parziale = ""; go("listen", "Ti ascolto…");
    /* se non dici niente si chiude da solo, e in ogni caso non resta mai aperto più di 40 secondi */
    clearTimeout(silenzio); silenzio = setTimeout(fermaAscolto, 7000);
    clearTimeout(tettoAscolto); tettoAscolto = setTimeout(fermaAscolto, 40000); };
  rec.onresult = e => {
    let fin = "", tmp = "";
    for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript; }
    finale = fin; parziale = tmp;
    const t = (finale + " " + parziale).trim();
    /* RITARDO: l'iPhone continua a mandare risultati anche quando hai finito di parlare (lo stesso testo ripetuto,
       rumore dell'auto, radio). Prima ogni risultato faceva ripartire l'attesa e il microfono restava aperto fino
       a 40 secondi. Ora l'attesa riparte solo se il testo è davvero cambiato. */
    const chiave = t.toLowerCase().replace(/[^a-zà-ü0-9]+/g, " ").trim();   /* maiuscole e punteggiatura ritoccate non contano */
    if (t && chiave !== rec._ultimo) { rec._ultimo = chiave; if (!rec._sentito) { rec._sentito = 1; lm("sento parole"); } said.textContent = "Tu: " + t; clearTimeout(silenzio); silenzio = setTimeout(fermaAscolto, SILENZIO_MS); }
  };
  rec.onerror = e => { lm("errore " + e.error);
    if (e.error === "not-allowed" || e.error === "service-not-allowed") { conv = false; micOk = false; hint.textContent = "Il microfono o il riconoscimento vocale non sono consentiti. Attivali in Impostazioni › App › Safari › Microfono e in Impostazioni › Privacy › Riconoscimento vocale, oppure usa il microfono della tastiera."; }
    else if (e.error === "no-speech") { /* gestito in onend */ }
  };
  rec.onend = () => { lm("chiuso dal telefono"); finisciAscolto(); };
}
/* Safari su iPhone a volte non chiude il riconoscimento quando glielo chiedi e il microfono
   resta bloccato (anche la dettatura della tastiera non parte). Qui lo chiudiamo per forza:
   stop, poi abort, poi chiusura a mano se il telefono non risponde. */
let tettoAscolto = null, forzaAscolto = null;
function fermaAscolto() {
  clearTimeout(silenzio); clearTimeout(forzaAscolto);
  if (!ascolto) return;
  lm("chiedo di chiudere"); try { rec.stop(); } catch (e) {}
  forzaAscolto = setTimeout(() => {
    if (!ascolto) return;
    lm("non chiude: forzo"); try { rec.abort(); } catch (e) {}
    forzaAscolto = setTimeout(() => {
      if (!ascolto) return;
      lm("chiuso a mano"); try { rec.onstart = rec.onresult = rec.onerror = rec.onend = null; } catch (e) {}   /* il vecchio non deve più rispondere */
      finisciAscolto();
      preparaAscolto();   /* il riconoscimento bloccato non si riusa: ne prepariamo uno nuovo */
    }, 700);
  }, 1200);
}
function finisciAscolto() {
  {
    ascolto = false; clearTimeout(silenzio); clearTimeout(tettoAscolto); clearTimeout(forzaAscolto); modoAudio("playback");
    const t = (finale + " " + parziale).replace(/\s+/g, " ").trim(); finale = ""; parziale = "";
    lm(t ? "invio: " + t.slice(0, 30) : "niente sentito"); if (t) { nienteSentito = 0; chiedi(t); return; }
    if (conv && phase === "listen" && ++nienteSentito < 3) { avviaAscolto(); return; }
    nienteSentito = 0; conv = false; if (phase === "listen") go("idle", "Tocca la nuvola quando vuoi parlare.");
  };
}
/* Il permesso del microfono si chiede una volta sola per apertura dell'app:
   il primo tocco apre il microfono e lo richiude subito, così iOS se lo ricorda
   per tutta la sessione e non lo richiede a ogni frase. */
let micOk = false;
async function permessoMicrofono() {
  if (micOk || !navigator.mediaDevices?.getUserMedia) return true;
  try {
    modoAudio("play-and-record");
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    st.getTracks().forEach(t => t.stop());
    micOk = true; return true;
  } catch (e) {
    if (e && (e.name === "NotAllowedError" || e.name === "SecurityError")) { hint.textContent = "Il microfono non è consentito. Attivalo in Impostazioni › App › Safari › Microfono, poi riapri Uriel."; return false; }
    return true;   /* altri errori: proviamo comunque con il riconoscimento vocale */
  }
}
/* APP 1.2, MICROFONO CHE "NON SENTE" (13 dicembre): il ponte dell'app non dice a quale ascolto appartiene un evento.
   Se un ascolto nuovo partiva prima che l'iPhone avesse chiuso il vecchio, la "fine" del vecchio arrivava dopo e chiudeva
   il nuovo solo per Uriel: l'iPhone continuava ad ascoltare (pallino arancione) ma le parole non arrivavano più e lo
   schermo diceva "Tocca la nuvola". Ora un ascolto nuovo parte solo quando l'iPhone ha chiuso davvero il precedente. */
let nativoAperto = false, nativoDopo = null, nativoAttesa = null;
if (window.urielNativo && typeof window.__urielNativo === "function") {
  const ponte = window.__urielNativo;
  window.__urielNativo = (ev, d) => {
    if (ev === "end") nativoAperto = false;
    ponte(ev, d);
    if (ev === "end" && nativoDopo) { const f = nativoDopo; nativoDopo = null; clearTimeout(nativoAttesa); setTimeout(f, 150); }
  };
}
function avviaAscolto(riprova = true) {
  if (!rec) return false;
  if (window.urielNativo && nativoAperto) {
    /* l'iPhone ha ancora aperto l'ascolto di prima: lo chiudo e riparto appena conferma (al massimo 2 secondi) */
    lm("l'iPhone ascolta ancora: chiudo e riparto");
    try { rec.abort(); } catch (e) {}
    nativoDopo = () => { nativoAperto = false; if (!ascolto && !busy && !parlando) { if (!avviaAscolto(false)) go("idle", "Tocca la nuvola per parlare."); } };
    clearTimeout(nativoAttesa); nativoAttesa = setTimeout(() => { const f = nativoDopo; nativoDopo = null; if (f) { lm("l'iPhone non conferma la chiusura: riparto lo stesso"); try { rec._on = false; } catch (e) {} f(); } }, 2000);
    return true;
  }
  modoAudio("play-and-record");
  try { rec._sentito = 0; rec._ultimo = ""; rec.start(); if (window.urielNativo) nativoAperto = true; lm("avvio ascolto"); return true; }
  catch (e) {
    lm("avvio fallito " + (e && e.name) + (riprova ? ": rifaccio il microfono e riprovo" : ""));
    if (!riprova) return false;
    /* 13 dicembre: "a volte parte, a volte no". Il riconoscimento rimasto appeso dal giro prima rifiutava di ripartire
       e Uriel smetteva di ascoltare. Ora butto quello vecchio, ne preparo uno nuovo e riprovo una volta. */
    if (window.urielNativo) { nativoAperto = true; ascolto = false; return avviaAscolto(false); }   /* chiude e riparte quando l'iPhone conferma */
    try { rec.onstart = rec.onresult = rec.onerror = rec.onend = null; rec.abort(); } catch (e2) {}
    ascolto = false; preparaAscolto();
    setTimeout(() => { if (!ascolto && !busy && !parlando) { if (!avviaAscolto(false)) go("idle", "Tocca la nuvola per parlare."); } }, 400);
    return true;
  }
}

/* ---------- CONVERSAZIONE NATURALE A MANI LIBERE (Silero VAD) ----------
   Il microfono si apre una volta sola, al primo tocco. Silero VAD (open source, gira nel
   telefono) capisce da solo quando Christian inizia e finisce di parlare. La frase viene
   trascritta da Gemini quando c'è internet (gratis, ottimo italiano) oppure da Whisper
   dentro il telefono quando non c'è (va scaricato prima, una volta). Mentre Uriel parla,
   se Christian parla sopra in modo deciso, Uriel si ferma e ascolta. La cancellazione
   dell'eco del telefono, più una soglia alta mentre Uriel parla, evita che si ascolti da solo. */
const VAD_ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
const VAD_LIB = "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.31/dist/";
const WHISPER_LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3";
const WHISPER_MODELLO = "onnx-community/whisper-base";
let fineVoce = 0, vad = null, vadAttivo = false, vadCarico = null, parlaSopra = 0, inizioDuranteVoce = false, whisper = null, whisperCarico = null;
function caricaScript(src) {
  return new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const sc = document.createElement("script"); sc.src = src; sc.onload = ok; sc.onerror = () => ko(new Error("non carico " + src)); document.head.appendChild(sc); });
}
async function preparaVad() {
  if (vad) return vad;
  if (vadCarico) return vadCarico;
  vadCarico = (async () => {
    await caricaScript(VAD_ORT + "ort.wasm.min.js");
    await caricaScript(VAD_LIB + "bundle.min.js");
    const v = await window.vad.MicVAD.new({
      model: "v5", baseAssetPath: VAD_LIB, onnxWASMBasePath: VAD_ORT,
      positiveSpeechThreshold: 0.5, negativeSpeechThreshold: 0.35, redemptionMs: 900, minSpeechMs: 350, preSpeechPadMs: 400,
      getStream: () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }),
      onFrameProcessed: pr => {
        /* mentre Uriel parla il microfono non conta: sull'iPhone sentirebbe la sua stessa voce.
           Per interromperlo si tocca la nuvola. */
        if (phase === "listen" && !parlando) energiaVolto(pr.isSpeech);
      },
      onSpeechStart: () => { inizioDuranteVoce = parlando || busy || phase === "speak" || phase === "think" || Date.now() - fineVoce < 900; if (!inizioDuranteVoce) go("listen", "Ti ascolto…"); },
      onSpeechEnd: audio => {
        if (!vadAttivo) return;
        if (inizioDuranteVoce || parlando || Date.now() - fineVoce < 900) return;   /* era la voce di Uriel o un rumore mentre parlava */
        if (busy) return;
        gestisciFrase(audio);
      },
    });
    vad = v; return v;
  })();
  try { return await vadCarico; } finally { vadCarico = null; }
}
function energiaVolto(x) { try { face.style.filter = x > 0.5 ? `brightness(${1 + x * 0.12})` : ""; } catch (e) {} }
function wavBase64(f32, rate = 16000) {
  const n = f32.length, b = new ArrayBuffer(44 + n * 2), dv = new DataView(b);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
  w(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, f32[i])); dv.setInt16(44 + i * 2, x < 0 ? x * 32768 : x * 32767, true); }
  const u8 = new Uint8Array(b); let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
async function trascriviGemini(audio) {
  const body = { contents: [{ role: "user", parts: [{ inline_data: { mime_type: "audio/wav", data: wavBase64(audio) } }, { text: "Trascrivi esattamente in italiano quello che dice questa persona, con la punteggiatura. Rispondi solo con la trascrizione. Se non si capisce o è solo rumore, rispondi con una stringa vuota." }] }], generationConfig: { temperature: 0 } };
  for (const m of ["gemini-3.5-flash-lite", ...GEMINI_MODELLI]) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.gkey }, body: JSON.stringify(body) });
    if (r.status === 401 || r.status === 403) throw new Error("chiave");
    if (!r.ok) continue;
    const j = await r.json();
    return ((j.candidates?.[0]?.content?.parts || []).map(x => x.text || "").join("")).trim().replace(/^["«]|["»]$/g, "");
  }
  throw new Error("trascrizione");
}
async function preparaWhisper(avanzamento) {
  if (whisper) return whisper;
  if (whisperCarico) return whisperCarico;
  whisperCarico = (async () => {
    const T = await import(WHISPER_LIB);
    const opz = { dtype: "q8", progress_callback: avanzamento };
    try { whisper = await T.pipeline("automatic-speech-recognition", WHISPER_MODELLO, { ...opz, device: navigator.gpu ? "webgpu" : "wasm" }); }
    catch (e) { whisper = await T.pipeline("automatic-speech-recognition", WHISPER_MODELLO, { ...opz, device: "wasm" }); }
    try { localStorage.setItem("uriel.whisper", "1"); } catch (e) {}
    return whisper;
  })();
  try { return await whisperCarico; } finally { whisperCarico = null; }
}
async function trascriviWhisper(audio) {
  const w = await preparaWhisper();
  const r = await w(audio, { language: "italian", task: "transcribe" });
  return (r && r.text || "").trim();
}
async function gestisciFrase(audio) {
  if (audio.length < 16000 * 0.35) return;
  go("think", "Ti ho sentito…");
  let testo = "";
  try {
    if (cfg.gkey && navigator.onLine) testo = await trascriviGemini(audio);
    else if (whisper || localStorage.getItem("uriel.whisper")) testo = await trascriviWhisper(audio);
    else { hint.textContent = "Senza internet per capirti a voce serve Whisper: scaricalo una volta dalle impostazioni."; go("listen", ""); return; }
  } catch (e) {
    if (String(e.message) === "chiave") hint.textContent = "La chiave di Gemini non funziona: controllala nelle impostazioni.";
    else if (whisper || localStorage.getItem("uriel.whisper")) { try { testo = await trascriviWhisper(audio); } catch (e2) {} }
  }
  testo = (testo || "").replace(/\s+/g, " ").trim();
  if (!testo || /^[.…\s]*$/.test(testo)) { go("listen", ""); return; }
  said.textContent = "Tu: " + testo;
  chiedi(testo);
}
async function avviaConversazione() {
  go("listen", "Preparo il microfono…");
  try {
    modoAudio("play-and-record");
    const v = await preparaVad();
    v.start(); vadAttivo = true; parlaSopra = 0;
    go("listen", "Ti ascolto…");
    hint.textContent = "Parla quando vuoi · tocca la nuvola mentre parlo per interrompermi";
    return true;
  } catch (e) {
    console.error(e); vadAttivo = false;
    hint.textContent = "La conversazione naturale non è partita (" + String(e && e.message || e).slice(0, 80) + "): uso l'ascolto classico.";
    return false;
  }
}
function fermaConversazione() {
  vadAttivo = false; try { vad && vad.pause(); } catch (e) {}
  zittisci(); modoAudio("playback"); go("idle", ""); hint.textContent = "Conversazione chiusa. Tocca la nuvola per ricominciare.";
}

function tocco() { lm("tocco (fase " + phase + ", ascolto " + ascolto + ", conv " + conv + ", mani libere " + cfg.hands + ")");
  if (daSbloccare) { const t = daSbloccare; primeVoce(); go("speak", ""); luce(true); setTimeout(() => { luce(false); if (phase === "speak") go("idle", ""); }, Math.min(30000, t.length * 70)); return; }
  primeVoce();
  if (!pronto()) { if (!$("setup").classList.contains("open")) apriSetup(); return; }
  if (cfg.modoVad && navigator.mediaDevices?.getUserMedia) {
    if (vadAttivo && (parlando || phase === "speak")) { zittisci(); fineVoce = Date.now(); go("listen", "Ti ascolto…"); return; }   /* tocco mentre parla: si ferma e ascolta */
    if (vadAttivo && phase === "think") { try { ctrlGemini && ctrlGemini.abort(); engine && engine.interruptGenerate(); } catch (e) {} zittisci(); go("listen", "Fermato. Ti ascolto…"); return; }
    if (vadAttivo) { fermaConversazione(); return; }
    avviaConversazione().then(ok => { if (!ok) { cfg.modoVad = false; tocco(); cfg.modoVad = true; } });
    return;
  }
  if (phase === "speak") { zittisci(); if (rec) { conv = true; avviaAscolto(); } return; }       /* interrompi e parla tu */
  /* 13 dicembre, registro di Christian: un tocco mezzo secondo dopo la domanda fermava Gemini e Uriel non rispondeva più.
     Mentre pensa, i tocchi non fermano niente; solo se pensa da più di 25 secondi un tocco lo ferma. */
  if (phase === "think" && Date.now() - tDomanda < 25000) { hint.textContent = "Ci sto pensando, un attimo…"; return; }
  if (phase === "think") { try { ctrlGemini && ctrlGemini.abort(); engine && engine.interruptGenerate(); } catch (e) {} zittisci(); go("idle", "Fermato."); return; }
  if (ascolto) { conv = false; fermaAscolto(); return; }                       /* hai finito: invia */
  if (!rec) { q.focus(); hint.textContent = "Qui il riconoscimento vocale non c'è: tocca il microfono della tastiera e detta."; return; }
  conv = cfg.hands; nienteSentito = 0;
  if (micOk) { avviaAscolto(); return; }
  go("listen", "Preparo il microfono…");
  permessoMicrofono().then(ok => { if (ok) avviaAscolto(); else go("idle", ""); });
}
$("cloud").addEventListener("click", tocco);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && vadAttivo) fermaConversazione();
  if (document.hidden) { if (ascolto && rec) { conv = false; try { rec.abort(); } catch (e) {} } zittisci(); primeVoce.ok = false; }
  else modoAudio("playback");
});
addEventListener("keydown", e => {
  if (e.code !== "Space" || e.repeat || document.querySelector(".panel.open, .setup.open") || !$("stampa").hidden || !$("mappe").hidden) return;
  const t = e.target; if (t && /TEXTAREA|INPUT|SELECT|BUTTON/.test(t.tagName)) return;
  e.preventDefault(); tocco();
});

/* ---------- scrittura ---------- */
/* DETTATURA CON LA TASTIERA: quando il testo arriva dettato (a pezzi di più lettere, non una alla
   volta come scrivendo) e poi non cambia per 2 secondi, Uriel lo invia da solo, senza la freccia. */
let lungPrima = 0, dettato = false, timerInvio = null;
q.addEventListener("input", e => {
  const delta = q.value.length - lungPrima; lungPrima = q.value.length;
  if (e.inputType === "insertFromPaste") dettato = false;
  else if (delta >= 3 || e.inputType === "insertReplacementText" || e.inputType === "insertFromDictation") dettato = true;
  clearTimeout(timerInvio);
  if (dettato && q.value.trim() && cfg.invioAuto !== false) timerInvio = setTimeout(() => { if (q.value.trim() && !busy) { lungPrima = 0; $("form").requestSubmit(); }   /* dettato resta vero fino all'invio: così dopo la risposta Uriel torna ad ascoltare */ }, 2000);
  if (!q.value.trim()) { dettato = false; }
});
q.addEventListener("keydown", () => { /* se si scrive a mano, niente invio automatico */ if (!dettato) clearTimeout(timerInvio); });
q.addEventListener("input", () => { q.style.height = "auto"; q.style.height = Math.min(q.scrollHeight, 120) + "px"; send.classList.toggle("con-testo", !!q.value.trim()); send.setAttribute("aria-label", q.value.trim() ? "Invia" : "Parla con Uriel"); });
q.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("form").requestSubmit(); } });
$("form").addEventListener("submit", e => { e.preventDefault(); primeVoce(); const t = q.value; if (!t.trim() && e.submitter === send) { tocco(); return; } q.value = ""; q.style.height = "auto"; send.classList.remove("con-testo"); lungPrima = 0; lm((dettato ? "invio dettatura" : "invio scritto") + (e.submitter ? " a mano" : " automatico")); if (dettato) { conv = cfg.hands && !!rec; nienteSentito = 0; try { q.blur(); } catch (e) {} } dettato = false; clearTimeout(timerInvio); chiedi(t); });

/* ---------- il cuore: domanda e risposta ---------- */
function pulisci(t) {
  return t.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/^\s*\**RICORDA\**\s*:.*$/gim, "").replace(/[*_#`>|~]+/g, "").replace(/\n{2,}/g, "\n").trim();
}
function istruzioni(extra, online, ricerca = true) {
  const oggi = new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  let s = (cfg.spec || CARATTERE_BASE) + "\n\nOggi è " + oggi + ". Stai parlando a voce: il testo che ricevi è una trascrizione e può contenere piccoli errori, interpretalo con buon senso. Rispondi sempre in italiano. Se la persona descrive un'emergenza o un pericolo per la salute, la prima cosa che dici è di chiamare il 112, poi dai le indicazioni dell'archivio senza inventare dosi o manovre che non ci sono.";
  s += "\n\nPuoi cercare su internet: l'app cerca per te su Google, Wikipedia, DuckDuckGo, notizie dal mondo e meteo, e ti passa i risultati qui sotto. Non dire mai che non puoi fare ricerche: se ci sono risultati usali e di' in breve la fonte; se mancano, di' che non hai trovato niente e chiedi di riformulare." + (navigator.onLine ? "" : " In questo momento però il telefono è senza internet: se serve una ricerca, diglielo con gentilezza.");
  if (cfg.me.trim()) s += "\n\nCOSE CHE SAI DELLA PERSONA:\n" + cfg.me.trim();
  s += "\n\nIL MAZZO DI CHRISTIAN: 78 carte, 22 Arcani Maggiori e quattro semi, Spade, Bastoni, Coppe e Denari, ciascuno con Asso, dal Due al Dieci, Principessa, Principe, Regina e Cavaliere. Non esistono altri semi né altre carte: se Christian nomina una carta che non è nel mazzo, diglielo con gentilezza e chiedi quale intendeva.";
  s += "\n\nQUADERNO: sei anche lo scrittore di Christian. L'app ha un Quaderno dove salvi idee, mail e libri. Se ti chiede di scrivere qualcosa del genere, spiegagli in breve che basta dire per esempio: annota un'idea, scrivi una mail a Marco per…, iniziamo un libro su…, scrivi il prossimo capitolo, leggimi la mail, rendila più formale. Puoi anche impaginare i libri per la stampa e il PDF (impagina il libro), calcolare pagine e dorso (quante pagine fa il libro), dare consigli per pubblicare (suggerimenti per pubblicare il libro) e trovare fonti adatte (trova le fonti per il libro). Puoi cercare video su YouTube, farli vedere nell'app e riassumerli (cerca su YouTube…, metti il primo, riassumi il video, oppure un link di YouTube). Hai manuali offline di sopravvivenza, emergenze e primo soccorso: quando ti arrivano sezioni dall'archivio usale con precisione, senza inventare. Hai anche il GPS del telefono e una mappa con strade, curve di livello e sentieri CAI: per queste cose basta dire dove sono, apri la mappa, che sentieri ci sono qui vicino, portami a…, registra il percorso. Non dire mai che non puoi scrivere mail o libri, impaginarli, cercare fonti o usare il GPS.";
  { const qn = (typeof quaderno !== "undefined" ? quaderno : []); const libri = qn.filter(x => x.tipo === "libro").slice(0, 3), idee = qn.filter(x => x.tipo === "idea").slice(0, 10);
    if (libri.length) s += "\nLibri in corso: " + libri.map(l => `${l.titolo} (${l.capitoli.length} capitoli scritti su ${l.indice.length})`).join("; ") + ".";
    if (idee.length) s += "\nUltime idee annotate: " + idee.map(x => x.testo.slice(0, 160)).join(" | ") + "."; }
  if (extra) s += "\n\n" + extra;
  if (online) s += "\n\n" + (ricerca ? ISTRUZIONI_RICERCA : "Per questa domanda rispondi subito con quello che sai. Se servono notizie, prezzi, orari o fatti recenti, di' in breve che puoi cercarli se te lo chiede.") + " Le tue risposte vengono lette ad alta voce: niente link, elenchi o simboli nel testo; puoi essere un po' più ampio solo quando riassumi una ricerca.";
  else if (motoreAttivo && motoreAttivo.pensa) s += "\n/no_think";
  return s;
}

/* ---------- RAGIONAMENTO ONLINE: veloce per le domande semplici, profondo per quelle difficili ----------
   Gemini 3.8 Flash è il Flash più intelligente. Per chiacchiere e domande brevi pensa poco (risposta in pochi
   secondi); per domande che chiedono di ragionare (perché, confronta, spiegami, calcola, consigliami, una
   stesa di tarocchi…) pensa a fondo ("high"). Nelle impostazioni si può fissare sempre veloce o sempre profondo. */
const RX_COMPLESSA = /(^|[^a-zà-ù])(perch[eé]|come mai|spiega\w*|ragiona\w*|pensaci|riflett\w*|analizz\w*|confront\w*|differenz\w*|pro e contro|vantagg\w*|svantagg\w*|calcol\w*|quant[oi] (fa|viene|serve|servono)|dimostr\w*|strategi\w*|pian\w* (per|di)|organizz\w*|consigli\w*|conviene|cosa (succede|succederebbe) se|valut\w*|approfond\w*|nel dettaglio|in dettaglio|passo passo|risolv\w*|problema|interpreta\w*|significat\w*|cosa ne pensi|secondo te|decid\w*|scegli\w*|meglio .* o )(?![a-zà-ù])/i;
function domandaComplessa(testo) {
  if (cfg.ragionamento === "veloce") return false;
  if (cfg.ragionamento === "profondo") return true;
  const t = (testo || "").trim();
  if (t.split(/\s+/).length <= 4) return false;          /* "ciao", "come stai", "grazie": sempre veloce */
  return t.length > 160 || RX_COMPLESSA.test(t) || (t.match(/\?/g) || []).length >= 2;
}
const ISTRUZIONI_PROFONDE = "QUESTA DOMANDA CHIEDE DI RAGIONARE: prima pensa con calma dentro di te, considera le possibilità, controlla i passaggi e i numeri, e solo dopo rispondi. Nella risposta vai al punto: prima la conclusione in una frase, poi le ragioni principali in modo chiaro e ordinato, senza elenchi e senza simboli perché la risposta viene letta ad alta voce. Se mancano informazioni importanti, dillo e fai una sola domanda.";

/* Chiede a Gemini e restituisce il testo man mano (onText) e le fonti trovate. */
/* diagnosi visibile nelle impostazioni: cosa è successo nell'ultima risposta */
const diag = { cervello: "", fine: "", caratteri: 0, errore: "", ora: "" };
let ricercaFinita = "";
async function chiediGemini(sistema, storia, onText, signal, maxTok = 900, ricerca = true, profondo = false) {
  const contents = [];
  for (const m of storia) {
    const role = m.role === "assistant" ? "model" : "user";
    const l = contents[contents.length - 1];
    if (l && l.role === role) l.parts[0].text += "\n" + m.content; else contents.push({ role, parts: [{ text: m.content }] });
  }
  while (contents.length && contents[0].role !== "user") contents.shift();
  let errore = "altro"; const inizioGemini = Date.now();
  for (const modello of (profondo || maxTok > 1000 ? GEMINI_MODELLI : GEMINI_VELOCI)) {
    if (errore === "lento" && Date.now() - inizioGemini > (profondo ? 40000 : 20000)) break;   /* Google non risponde: meglio dirlo subito che restare muti */
    for (const conRicerca of ricerca && ricercaFinita !== oggiISO() ? [true, false] : [false]) {
      const body = { system_instruction: { parts: [{ text: sistema }] }, contents, generationConfig: { maxOutputTokens: Math.max(maxTok, 8192), temperature: 0.7 } };  /* i modelli Gemini "pensano" e il pensiero consuma questo limite: se è basso la risposta si interrompe dopo poche parole */
      /* RAPIDITÀ: i Gemini 3 di serie "pensano" a lungo prima di parlare (anche 30 secondi). Per una conversazione a voce basta poco. */
      if (/^gemini-3/.test(modello)) body.generationConfig.thinkingConfig = { thinkingLevel: profondo ? "medium" : "low" };
      if (conRicerca) body.tools = [{ google_search: {} }];
      /* se entro 15 secondi non arriva niente, lascio perdere questo tentativo e passo al successivo (senza ricerca o altro modello) */
      const ctrl = new AbortController(); let scaduto = false;
      const avanti = () => ctrl.abort();
      if (signal) { if (signal.aborted) ctrl.abort(); else signal.addEventListener("abort", avanti, { once: true }); }
      /* ragionamento profondo: Gemini pensa prima di scrivere, quindi aspetto di più la prima parola */
      let timer = setTimeout(() => { scaduto = true; ctrl.abort(); }, profondo ? (errore === "lento" ? 15000 : 30000) : (errore === "lento" ? 8000 : 15000));
      const pulisciTimer = () => { clearTimeout(timer); if (signal) signal.removeEventListener("abort", avanti); };
      let r;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modello}:streamGenerateContent?alt=sse`, {
          method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.gkey }, body: JSON.stringify(body),
        });
      } catch (e) {
        pulisciTimer();
        if (scaduto && !(signal && signal.aborted)) { diag.errore = modello + (conRicerca ? " con ricerca" : "") + ": nessuna risposta in 15 s"; errore = "lento"; if (conRicerca) continue; break; }
        if (e.name === "AbortError") throw e; throw { codice: "rete" };
      }
      if (!r.ok) pulisciTimer();
      if (!r.ok) {
        let msg = ""; try { msg = (await r.json()).error?.message || ""; } catch (e) {}
        if (r.status === 401 || r.status === 403 || (r.status === 400 && /api key|API_KEY/i.test(msg))) throw { codice: "chiave" };
        if (r.status === 429) errore = "limite"; else if (errore !== "limite") errore = "altro";
        diag.errore = modello + (conRicerca ? " con ricerca" : "") + ": " + r.status + " " + msg.slice(0, 80);
        /* il 429 spesso è solo la ricerca Google finita per oggi: riprovo lo stesso modello senza ricerca, e per oggi niente ricerca */
        if (r.status === 429 && conRicerca) { ricercaFinita = oggiISO(); continue; }
        if (r.status === 400 && conRicerca) continue;   /* riprova senza ricerca */
        break;                                         /* prova il modello successivo */
      }
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = "", testo = "", fine = ""; const fonti = new Map();
      let letto;
      try {
      for (;;) {
        letto = await reader.read();
        const { value, done } = letto;
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const riga = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!riga.startsWith("data:")) continue;
          let j; try { j = JSON.parse(riga.slice(5)); } catch (e) { continue; }
          const c = j.candidates?.[0];
          if (c?.finishReason) fine = c.finishReason;
          if (j.promptFeedback?.blockReason) fine = "bloccata: " + j.promptFeedback.blockReason;
          const pezzo = (c?.content?.parts || []).map(x => x.thought ? "" : (x.text || "")).join("");
          if (pezzo) { if (!testo && tDomanda) lm("primo testo da " + modello + (conRicerca ? " con ricerca" : "") + " dopo " + secDa(tDomanda)); testo += pezzo; onText(testo); }
          for (const g of c?.groundingMetadata?.groundingChunks || []) if (g.web?.uri) fonti.set(g.web.uri, g.web.title || g.web.uri);
        }
        if (testo) clearTimeout(timer);   /* la risposta è partita: niente più limite di tempo */
      }
      } catch (e) {
        pulisciTimer();
        if (scaduto && !(signal && signal.aborted) && !testo.trim()) { diag.errore = modello + (conRicerca ? " con ricerca" : "") + ": nessuna risposta in 15 s"; errore = "lento"; if (conRicerca) continue; break; }
        if (scaduto && testo.trim()) return { testo, fonti: [...fonti.values()] };
        throw e;
      }
      pulisciTimer();
      diag.cervello = modello + (profondo ? " (ragionamento profondo)" : "") + (conRicerca ? " con ricerca" : ""); diag.fine = fine || "?"; diag.caratteri = testo.length;
      if (testo.trim()) return { testo, fonti: [...fonti.values()] };
      errore = "vuoto"; break;
    }
  }
  throw { codice: errore };
}

const ARCANI = ["il Matto", "il Mago", "la Papessa", "l'Imperatrice", "l'Imperatore", "il Papa", "gli Amanti", "il Carro", "la Giustizia", "l'Eremita", "la Ruota", "la Forza", "l'Appeso", "la Morte", "la Temperanza", "il Diavolo", "la Torre", "la Stella", "la Luna", "il Sole", "il Giudizio", "il Mondo"];
const MAZZO = [...ARCANI, ...["Bastoni", "Coppe", "Spade", "Denari"].flatMap(s => ["Asso", "Due", "Tre", "Quattro", "Cinque", "Sei", "Sette", "Otto", "Nove", "Dieci", "Principessa", "Principe", "Regina", "Cavaliere"].map(r => r + " di " + s))];
/* stese dei tarocchi: posizioni e significato di ogni posto */
const STESE = {
  una: { nome: "una carta, il messaggio del momento", pos: ["Il messaggio per te"] },
  tre: { nome: "tre carte: passato, presente e futuro", pos: ["Il passato", "Il presente", "Il futuro"] },
  consiglio: { nome: "tre carte: situazione, ostacolo, consiglio", pos: ["La situazione", "L'ostacolo", "Il consiglio"] },
  cinque: { nome: "cinque carte", pos: ["La situazione", "L'ostacolo", "Il consiglio", "Ciò che è nascosto", "Il possibile esito"] },
  croce: { nome: "la croce celtica, dieci carte", pos: ["La situazione attuale", "Ciò che la attraversa", "Le radici", "Il passato recente", "L'obiettivo, ciò che è possibile", "Il futuro vicino", "Tu e il tuo atteggiamento", "L'ambiente e gli altri", "Speranze e timori", "L'esito"] },
};
let letturaInCorso = null;
const RX_ALTRA_CARTA = /\bcart[ae] (?:topografic|geografic|stradal|nautic|escursionistic|fisic|politic|d'identit|di identit|identit|di credito|di debito|prepagat|bancomat|d'imbarco|di imbarco|igienic|da parati|da gioco|da forno|forno|dei diritti|costituzional|intestat|verde|sim\b|dei vini|millimetrat|di soggiorno|di circolazione|fedelt|regalo)/;
/* riconosce la richiesta di una lettura e sceglie la stesa; null se non è una lettura */
function lettura(testo) {
  const t = testo.toLowerCase();
  /* "fammi un'estrazione" o "fammi una lettura" bastano anche senza dire tarocchi */
  const sola = /\b(estrazion\w*|estra\w*mi|fammi una lettura|fai una lettura|una lettura)\b/.test(t) && !/\b(lotto|superenalotto|dent\w*|dati|file|libr\w*|capitol\w*|mail|caff|test[oi]|bran[oi]|articol\w*|contator\w*|bollett\w*|messaggi\w*|petrolio|olio|miele)\b/.test(t);
  /* "come si legge una carta topografica?" o "come si fa la carta d'identità?" non c'entrano con i tarocchi */
  if (!/\b(tarocc\w*|arcan\w*|stesa|croce celtica)\b/.test(t) && RX_ALTRA_CARTA.test(t)) return null;
  if (/\bcome si (legg|fa|fanno|tira|estra|mischia|pesca)/.test(t)) return null;
  if (!sola && !/\b(tarocc\w*|carte|carta|arcan\w*|stesa|croce celtica)\b/.test(t)) return null;
  if (!/\b(tir\w*|estra\w*|pesc\w*|stesa|legg\w*|lettura|fa|fai|fammi|fare|facciamo|consult\w*|dicono|gir\w*|mischi\w*|interrog\w*|vediamo)\b/.test(t)) return null;
  /* "cosa significa la Torre?" o "fammi vedere la Torre" non sono estrazioni */
  if (/\b(vedere|mostra\w*|immagin\w*|significa\w*|vuol dire)\b/.test(t) && !/\b(tir\w*|estra\w*|pesc\w*|lettura|stesa)\b/.test(t)) return null;
  if (carteNelTesto(testo).length && !/\b(tir\w*|estra\w*|pesc\w*|lettura|stesa)\b/.test(t)) return null;
  if (/croce celtica|\bdieci\b|\b10\b/.test(t)) return STESE.croce;
  if (/\bcinque\b|\b5\b/.test(t)) return STESE.cinque;
  if (/\buna (sola )?carta\b|carta del giorno|\bs[iì] o no\b/.test(t) && !/\btre\b|\b3\b/.test(t)) return STESE.una;
  if (/\bconsiglio\b|\bostacol\w*/.test(t)) return STESE.consiglio;
  return STESE.tre;
}
function estraiCarte(n) {
  const c = new Uint32Array(1), scelte = new Set();
  while (scelte.size < n) { crypto.getRandomValues(c); scelte.add(c[0] % MAZZO.length); }
  return [...scelte].map(i => { crypto.getRandomValues(c); return MAZZO[i] + (c[0] % 4 === 0 ? " (rovesciata)" : ""); });
}

/* ---------- immagini dei tarocchi ----------
   Mazzo Rider-Waite (1909, illustrazioni di Pamela Colman Smith), di pubblico dominio,
   preso da Wikimedia Commons. La prima volta che c'è internet le 78 immagini vengono
   salvate nel telefono (sw.js), poi si vedono anche offline. */
const IMG_MAGGIORI = [
  [/\bMatto\b|\bFolle\b/, "00 Fool", "Fool"], [/\bBagatto\b|\bMago\b|\bBagatt/, "01 Magician", "Magician"],
  [/\bPapessa\b|\bSacerdotessa\b/, "02 High Priestess", "High Priestess"], [/\bImperatrice\b/, "03 Empress", "Empress"],
  [/\bImperatore\b/, "04 Emperor", "Emperor"], [/\bPapa\b|\bIerofante\b|\bGerofante\b/, "05 Hierophant", "Hierophant"],
  [/\bAmanti\b|\bInnamorat[oi]\b/, "06 Lovers", "Lovers"], [/\bCarro\b/, "07 Chariot", "Chariot"],
  [/\bForza\b/, "08 Strength", "Strength"], [/\bEremita\b/, "09 Hermit", "Hermit"],
  [/\bRuota\b/, "10 Wheel of Fortune", "Wheel of Fortune"], [/\bGiustizia\b/, "11 Justice", "Justice"],
  [/\bAppeso\b|\bImpiccato\b/, "12 Hanged Man", "Hanged Man"], [/\bMorte\b/, "13 Death", "Death"],
  [/\bTemperanza\b/, "14 Temperance", "Temperance"], [/\bDiavolo\b/, "15 Devil", "Devil"],
  [/\bTorre\b/, "16 Tower", "Tower"], [/\bStella\b/, "17 Star", "Star"], [/\bLuna\b/, "18 Moon", "Moon"],
  [/\bSole\b/, "19 Sun", "Sun"], [/\bGiudizio\b/, "20 Judgement", "Judgement"], [/\bMondo\b/, "21 World", "World"]
];
const SEMI = { bastoni: ["Wands", "Wands"], coppe: ["Cups", "Cups"], spade: ["Swords", "Swords"], denari: ["Pents", "Pentacles"], pentacoli: ["Pents", "Pentacles"], monete: ["Pents", "Pentacles"] };
/* corti del mazzo di Christian: Principessa (11), Principe (12), Regina (13), Cavaliere (14) */
const GRADI = { asso: 1, uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, principessa: 11, fante: 11, paggio: 11, principe: 12, cavallo: 12, regina: 13, dama: 13, cavaliere: 14, re: 14 };
const GRADI_EN = ["", "Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Page", "Knight", "Queen", "King"];
const RX_MINORE = /\b(asso|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|principessa|principe|fante|paggio|cavaliere|cavallo|regina|dama|re) (?:di|dei|delle) (bastoni|coppe|spade|denari|pentacoli|monete)\b/gi;
const urlCarta = f => "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(f) + "?width=360";
/* trova le carte nominate in un testo, nell'ordine in cui compaiono */
function carteNelTesto(t) {
  const trovate = [];
  for (const [rx, file, en] of IMG_MAGGIORI) {
    /* gli Arcani Maggiori solo con la maiuscola: "il Mondo" è la carta, "il mondo" no */
    const m = t.match(rx); if (m) trovate.push({ pos: m.index, nome: m[0], file: "RWS Tarot " + file + ".jpg", en: en + " tarot Rider-Waite" });
  }
  for (const m of t.matchAll(RX_MINORE)) {
    const g = GRADI[m[1].toLowerCase()], s = SEMI[m[2].toLowerCase()];
    trovate.push({ pos: m.index, nome: m[0], file: s[0] + String(g).padStart(2, "0") + ".jpg", en: GRADI_EN[g] + " of " + s[1] + " Rider-Waite" });
  }
  /* "Re di Coppe" non deve far comparire anche altre carte per sbaglio; tolgo i doppioni */
  const viste = new Set();
  return trovate.sort((a, b) => a.pos - b.pos).filter(c => !viste.has(c.file) && viste.add(c.file)).slice(0, 10);
}
const RX_TAROCCHI = /\b(tarocc\w*|carte|carta|arcan\w*|stesa|lettura)\b/i;
const boxCarte = $("carte");
/* =====================================================================
   IL MIO MAZZO: i Tarocchi Alchemici di Christian.
   Ogni carta (0-77, nell'ordine di MAZZO) può avere un nome proprio, un significato
   e una foto della carta vera. Sono il riferimento principale per le letture.
   ===================================================================== */
const ROMANI = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];
const TKEY = "uriel.mazzo";
let mioMazzo = {};
try { mioMazzo = JSON.parse(localStorage.getItem(TKEY) || "{}"); } catch (e) {}
const salvaMazzo = () => { try { localStorage.setItem(TKEY, JSON.stringify(mioMazzo)); } catch (e) {} };
const normCarta = t => t.toLowerCase().replace(/\(rovesciata\)/g, "").replace(/^\s*\d+\s*[·.\-–]\s*/, "").replace(/^(il|lo|la|l'|gli|i|le)\s*/, "").replace(/[^a-zà-ü ]/g, "").trim();
/* se nel testo compare una carta con un seme che non esiste (per esempio "Tre di Zolfo"),
   la correggo con la carta estratta dello stesso grado, oppure la sostituisco con "questa carta" */
const GRADI_RX = "Asso|Due|Tre|Quattro|Cinque|Sei|Sette|Otto|Nove|Dieci|Principessa|Principe|Regina|Cavaliere|Fante|Re";
const RX_CARTA_CITATA = new RegExp("(?:(?<![A-Za-zÀ-ü])(il|lo|la|del|della|al|alla|dal|dalla|nel|nella|sul|sulla|col)\\s+)?(?<![A-Za-zÀ-ü])(" + GRADI_RX + ")\\s+(di|dei|delle|del)\\s+([A-Za-zÀ-ü]+)", "gi");
/* semi che nel mazzo non esistono. Solo questi: "Sei di buon umore" o "Due di queste carte" sono frasi normali, non carte */
const SEMI_FINTI = /^(sale|zolfo|mercurio|pentacoli)$/i;
const SEMI_FINTI_LETTURA = /^(sale|zolfo|mercurio|pentacoli|monete|ori|fiori|quadri|cuori|picche|calici|bacchette|verghe|scettri)$/i;
const SEMI_VERI = /^(spade|bastoni|coppe|denari)$/i;
/* nella lettura ogni carta comincia con il suo nome: l'etichetta CARTA n: scritta dal modello
   diventa "posizione, nome della carta." (per esempio "Il passato, Il Mago.") */
function etichetteCarte(t) {
  if (!letturaInCorso) return t;
  const { stesa, estratte } = letturaInCorso;
  return t.replace(/\**\s*CARTA\s*(\d+)\s*\**\s*:\s*/gi, (x, n) => {
    const k = +n - 1; const nome = (estratte[k] || "").replace(/\s*\(rovesciata\)/, "");
    if (!nome) return "";
    return "\n" + (stesa.pos.length > 1 ? stesa.pos[k] + ", " : "") + nome + ". ";
  }).replace(/\**\s*SINTESI\s*\**\s*:\s*/gi, "\nIn sintesi: ").replace(/^\n+/, "");
}
function correggiCarte(t, estratte) {
  const inLettura = !!(estratte && estratte.length);
  const uscite = (estratte || []).map(n => n.replace(/\s*\(rovesciata\)/, ""));
  return t.replace(RX_CARTA_CITATA, (tutto, art, grado, prep, seme) => {
    /* i nomi delle carte hanno la maiuscola: "due di coppe" scritto minuscolo resta com'è */
    if (!/^[A-Z]/.test(grado)) return tutto;
    const vero = SEMI_VERI.test(seme);
    if (inLettura) {
      /* in una lettura ogni carta numerata o figura nominata deve essere una di quelle estratte;
         un seme sconosciuto con la maiuscola ("Tre di Ferro") è inventato, ma "Sei di Bologna" è una frase */
      const inventato = SEMI_FINTI_LETTURA.test(seme) || (prep === "di" && /^[A-ZÀ-Ü]/.test(seme) && grado !== "Sei");
      if (!(vero && prep === "di") && !inventato) return tutto;
      if (uscite.some(n => n.toLowerCase() === (grado + " di " + seme).toLowerCase())) return tutto;
    } else if (!SEMI_FINTI.test(seme)) return tutto;
    const giusta = uscite.find(n => n.toLowerCase().startsWith(grado.toLowerCase() + " di "));
    if (giusta) return (art ? art + " " : "") + giusta;
    /* "il Tre di Zolfo" diventa "questa carta", "del Tre di Zolfo" diventa "di questa carta" */
    const p = { d: "di ", a: "a ", n: "in ", s: "su ", c: "con " }[(art || "")[0]?.toLowerCase()] || "";
    const nuovo = (/^dal/i.test(art || "") ? "da " : p) + "questa carta";
    return art && /^[A-Z]/.test(art) ? nuovo[0].toUpperCase() + nuovo.slice(1) : nuovo;
  });
}
function nomeCarta(i) { const s0 = sezioni.find(x => x.carta === i); return (mioMazzo[i] && mioMazzo[i].nome) || (s0 && s0.nome) || MAZZO[i].replace(/^./, x => x.toUpperCase()); }
function defCarta(i) {
  if (mioMazzo[i] && mioMazzo[i].testo) return mioMazzo[i].testo;
  const s0 = sezioni.find(x => x.carta === i); return s0 ? s0.testo : "";
}
function indiceCarta(nome) {
  const n = normCarta(nome);
  for (let i = 0; i < MAZZO.length; i++) if (normCarta(MAZZO[i]) === n || normCarta(nomeCarta(i)) === n || (mioMazzo[i] && mioMazzo[i].nome && normCarta(mioMazzo[i].nome) === n)) return i;
  if (/^ruota/.test(n)) return 10;
  if (/^(bagatto|mago)$/.test(n)) return 1;
  return -1;
}
function estraiIndici(n) {
  const c = new Uint32Array(1), scelte = new Set();
  while (scelte.size < n) { crypto.getRandomValues(c); scelte.add(c[0] % MAZZO.length); }
  /* nel mazzo di Christian le carte si leggono sempre dritte, unendo Luce e Ombra */
  return [...scelte].map(i => { crypto.getRandomValues(c); return { i, rov: !!cfg.rovesciate && c[0] % 4 === 0 }; });
}
/* foto delle carte vere, salvate nel telefono */
/* immagine della carta: prima l'eventuale foto scattata da Christian, poi l'immagine
   ufficiale del mazzo (carte/NN.jpg, dal file mandato in stampa) */
const urlMazzo = i => "carte/" + String(i).padStart(2, "0") + ".jpg";
async function fotoCarta(i) { try { const r = await (await caches.open("carte-mie")).match("/carte-mie/" + i); if (r) return URL.createObjectURL(await r.blob()); } catch (e) {} return i >= 0 && i < 78 ? urlMazzo(i) : ""; }
/* la prima volta che c'è internet salvo nel telefono tutte le 78 immagini del mazzo */
function scaricaMazzo() {
  try { if (localStorage.getItem("uriel.mazzo.img") === "ok" || !navigator.onLine || !navigator.serviceWorker?.controller) return; } catch (e) { return; }
  (async () => { let ok = 0; for (let i = 0; i < 78; i++) { try { const r = await fetch(urlMazzo(i)); if (r.ok) ok++; } catch (e) {} await new Promise(r => setTimeout(r, 120)); }
    if (ok === 78) try { localStorage.setItem("uriel.mazzo.img", "ok"); } catch (e) {} })();
}
setTimeout(scaricaMazzo, 12000);
async function salvaFoto(i, file) {
  /* riduco la foto a 900 pixel di altezza per non riempire la memoria */
  const img = await new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = URL.createObjectURL(file); });
  const k = Math.min(1, 900 / img.naturalHeight), cv = document.createElement("canvas");
  cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  const blob = await new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.85));
  await (await caches.open("carte-mie")).put("/carte-mie/" + i, new Response(blob, { headers: { "Content-Type": "image/jpeg" } }));
}
function tessera(i, nome) {
  const t = document.createElement("div"); t.className = "tessera";
  const nu = document.createElement("span"); nu.className = "t-num"; nu.textContent = i < 22 ? ROMANI[i] : "";
  const sp = document.createElement("span"); sp.className = "t-sigillo"; sp.textContent = "✦";
  const no = document.createElement("span"); no.className = "t-nome"; no.textContent = nome;
  t.append(nu, sp, no); return t;
}
function mostraCarte(carte) {
  if (!boxCarte) return;
  boxCarte.textContent = "";
  boxCarte.hidden = !carte.length;
  for (const c of carte) {
    const fig = document.createElement("figure"), img = document.createElement("img"), cap = document.createElement("figcaption");
    const rov = /rovesciat/i.test(c.nome);
    if (cfg.immaginiCarte !== "rws") {
      /* le carte di Christian: la sua foto se c'è, altrimenti una tessera blu notte e oro col nome */
      const i = c.i != null ? c.i : indiceCarta(c.nome);
      const nome = i >= 0 ? nomeCarta(i) : c.nome.replace(/\s*\(rovesciata\)/i, "");
      const t = tessera(i, nome); if (rov) t.classList.add("rov");
      cap.textContent = (c.posizione ? c.posizione + ": " : "") + nome + (rov ? " (rovesciata)" : "");
      fig.append(t, cap); fig.addEventListener("click", () => fig.classList.toggle("grande")); boxCarte.appendChild(fig);
      if (i >= 0) fotoCarta(i).then(u => { if (!u) return; img.onload = () => t.replaceWith(img); img.alt = nome; if (rov) img.classList.add("rov"); img.src = u; });
      continue;
    }
    img.alt = c.nome; img.loading = "eager"; img.src = urlCarta(c.file); if (rov) img.classList.add("rov");
    /* se il nome del file non c'è, cerco la carta su Wikimedia Commons */
    img.onerror = async () => {
      if (img.dataset.cercata) { fig.classList.add("vuota"); return; }
      img.dataset.cercata = "1";
      try {
        const j = await (await fetch("https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=1&prop=imageinfo&iiprop=url&iiurlwidth=360&format=json&origin=*&gsrsearch=" + encodeURIComponent(c.en))).json();
        const p = Object.values(j.query?.pages || {})[0]; const u = p?.imageinfo?.[0]?.thumburl;
        if (u) img.src = u; else fig.classList.add("vuota");
      } catch (e) { fig.classList.add("vuota"); }
    };
    cap.textContent = (c.posizione ? c.posizione + ": " : "") + c.nome.replace(/^./, x => x.toUpperCase());
    fig.append(img, cap);
    fig.addEventListener("click", () => fig.classList.toggle("grande"));
    boxCarte.appendChild(fig);
  }
}
/* scarica una volta tutte le 78 immagini, così poi si vedono anche senza internet */
function scaricaCarte() {
  try { if (localStorage.getItem("uriel.carte") === "ok" || !navigator.onLine || !navigator.serviceWorker?.controller) return; } catch (e) { return; }
  const tutte = [...IMG_MAGGIORI.map(x => "RWS Tarot " + x[1] + ".jpg"),
    ...["Wands", "Cups", "Swords", "Pents"].flatMap(s => Array.from({ length: 14 }, (_, i) => s + String(i + 1).padStart(2, "0") + ".jpg"))];
  (async () => {
    let ok = 0;
    for (const f of tutte) { try { await fetch(urlCarta(f), { mode: "no-cors" }); ok++; } catch (e) {} await new Promise(r => setTimeout(r, 150)); }
    if (ok === tutte.length) try { localStorage.setItem("uriel.carte", "ok"); } catch (e) {}
  })();
}
setTimeout(() => { if (cfg.immaginiCarte === "rws") scaricaCarte(); }, 15000);

/* =====================================================================
   QUADERNO: idee, mail e libri scritti da Uriel.
   A voce Uriel dice solo una conferma breve; il testo completo resta salvato
   nel telefono, si può modificare, copiare, condividere o mandare per mail.
   ===================================================================== */
const QKEY = "uriel.quaderno";
let quaderno = [];
try { quaderno = JSON.parse(localStorage.getItem(QKEY) || "[]"); } catch (e) {}
function salvaQuaderno() { try { localStorage.setItem(QKEY, JSON.stringify(quaderno)); } catch (e) { hint.textContent = "Memoria del telefono piena: scarica il quaderno e cancella qualcosa."; } }
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let ultimoScritto = null, attesaSi = null;   /* ultimo testo scritto e azione proposta ("vuoi che…?") */

function frasi(t) { return (t.match(/[^.!?…]+[.!?…]*\s*/g) || [t]).map(s => s.trim()).filter(Boolean); }
function pulisciDoc(t) {
  return t.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/\*\*|__|^#+\s*|`/gm, "").replace(/^\s*[-*]\s+/gm, "– ").replace(/\n{3,}/g, "\n\n").trim();
}
function ideeRecenti() {
  const idee = quaderno.filter(x => x.tipo === "idea").slice(0, 30);
  return idee.length ? "IDEE DI CHRISTIAN NEL QUADERNO (usale se c'entrano con la richiesta):\n" + idee.map(x => "- " + x.testo.slice(0, 400)).join("\n") : "";
}
/* scrive un testo lungo, con Gemini se c'è internet, altrimenti con il cervello del telefono */
async function generaTesto(compito, richiesta, online, maxTok) {
  const sistema = "Sei Uriel, lo scrittore e assistente personale di Christian. Scrivi sempre in italiano, con uno stile chiaro, caldo e curato." +
    (cfg.me.trim() ? "\n\nCOSE CHE SAI DI CHRISTIAN:\n" + cfg.me.trim() : "") + "\n\n" + compito + (ideeRecenti() ? "\n\n" + ideeRecenti() : "");
  if (online) {
    ctrlGemini = new AbortController();
    try { return pulisciDoc((await chiediGemini(sistema, [{ role: "user", content: richiesta }], () => {}, ctrlGemini.signal, maxTok, false)).testo); }
    catch (e) { if (e && e.name === "AbortError") throw e; if (!engine) throw e; }
    finally { ctrlGemini = null; }
  }
  if (!engine) throw { codice: "rete" };
  const r = await engine.chat.completions.create({ messages: [{ role: "system", content: sistema + (motoreAttivo && motoreAttivo.pensa ? "\n/no_think" : "") }, { role: "user", content: richiesta }], stream: false, temperature: 0.75, max_tokens: Math.min(maxTok, 1800) });
  return pulisciDoc(r.choices?.[0]?.message?.content || "");
}

/* tra il verbo e "idea" non deve esserci una mail, una lettera o un libro: "scrivi una mail a Luca sull'idea…" è una mail, non un'idea */
const RX_IDEA = /\b(annota|annotami|segna|segnati|segnami|salva|salvami|scrivi|scrivimi|metti giù|appunta|appuntati|ricorda)\b(?:(?!\b(?:e-?mail|mail|lettera|libro|romanzo|manuale|saggio|capitolo)\b)[^.]){0,25}\bidea\b|^\s*(nuova )?idea\s*[:,]/i;
const RX_MAIL = /\b(scrivi|scrivimi|prepara|preparami|componi|fammi|bozza|scrivere|preparare)\b[^.]{0,40}\b(e-?mail|mail|lettera|messaggio di posta)\b/i;
const RX_LIBRO_NUOVO = /\b(inizia|iniziamo|comincia|cominciamo|scrivi|scriviamo|nuovo|voglio scrivere|crea|creiamo)\b[^.]{0,25}\b(libro|romanzo|manuale|saggio|libro di testo|raccolta)\b/i;
const RX_CAPITOLO = /\b(scrivi|scrivimi|continua|prosegui|vai avanti|aggiungi|passa)\b[^.]{0,30}\b(capitolo|libro|romanzo|manuale|saggio)\b|\bprossimo capitolo\b/i;
const RX_LEGGI = /\b(leggi|leggimi|rileggi|rileggimi)\b[^.]{0,30}\b(mail|e-mail|lettera|capitolo|idee|idea|testo|bozza|libro|indice|quaderno)\b/i;
const RX_MODIFICA = /\b(modifica|correggi|riscrivi|cambia|accorcia|allunga|rendila|rendilo|migliora|aggiungi|togli)\b/i;
const RX_PAROLA_DOC = /\b(mail|e-mail|lettera|capitolo|testo|bozza|libro|indice)\b/i;
const RX_SI = /^\s*(s[iì]|ok|okay|va bene|certo|vai|procedi|dai|perfetto|volentieri)(?=[\s,.!]|$)/i;
const RX_NO = /^\s*(no|non ora|lascia|basta|dopo)\b/i;

function libroAttivo(testo) {
  const libri = quaderno.filter(x => x.tipo === "libro");
  if (!libri.length) return null;
  const t = testo.toLowerCase();
  return libri.find(l => l.titolo && t.includes(l.titolo.toLowerCase().slice(0, 18))) || libri[0];
}

async function scriviMail(testo, online) {
  status.textContent = "Uriel scrive la mail…";
  const out = await generaTesto(
    "Scrivi una mail completa e pronta da inviare, firmata Christian. Rispondi SOLO in questo formato:\nA: destinatario (nome o indirizzo detto da Christian, altrimenti lascia vuoto)\nOggetto: oggetto breve\n\npoi il testo della mail con saluto iniziale e saluti finali. Nient'altro.",
    testo, online, 1500);
  const a = (out.match(/^\s*A:[ \t]*(.*)$/im) || [])[1] || "";
  const oggetto = ((out.match(/^\s*Oggetto:[ \t]*(.*)$/im) || [])[1] || "").trim() || "Mail";
  const corpo = out.replace(/^\s*A:.*$/im, "").replace(/^\s*Oggetto:.*$/im, "").trim();
  const doc = { id: nuovoId(), tipo: "mail", titolo: oggetto, a: a.trim(), oggetto, testo: corpo, data: Date.now() };
  quaderno.unshift(doc); salvaQuaderno(); ultimoScritto = doc; attesaSi = { azione: "leggi" };
  return { dici: `Ho preparato la mail${doc.a ? " per " + doc.a : ""}, con oggetto: ${oggetto}. È nel quaderno, pronta da inviare quando sei fermo. Vuoi che te la legga?`, mostra: (doc.a ? "A: " + doc.a + "\n" : "") + "Oggetto: " + oggetto + "\n\n" + corpo };
}

async function iniziaLibro(testo, online) {
  status.textContent = "Uriel progetta il libro…";
  const out = await generaTesto(
    "Christian vuole scrivere un libro (può essere un libro di testo, un manuale, un saggio o un romanzo: capiscilo dalla richiesta). Progettalo. Rispondi SOLO in questo formato:\nTitolo: titolo del libro\nTipo: libro di testo, manuale, saggio o romanzo\nIdea: due o tre frasi su cosa racconta o insegna e per chi è\nIndice:\n1. titolo del primo capitolo\n2. ...\n(tra 6 e 14 capitoli)",
    testo, online, 1200);
  const titolo = ((out.match(/^\s*Titolo:[ \t]*(.*)$/im) || [])[1] || "").replace(/["«»]/g, "").trim() || "Il mio libro";
  const genere = ((out.match(/^\s*Tipo:[ \t]*(.*)$/im) || [])[1] || "").trim() || "libro";
  const idea = ((out.match(/^\s*Idea:\s*([\s\S]*?)^\s*Indice:/im) || [])[1] || "").trim();
  const indice = [...out.matchAll(/^\s*\d+[.)]\s*(.+)$/gm)].map(m => m[1].replace(/["«»]/g, "").trim()).slice(0, 20);
  const libro = { id: nuovoId(), tipo: "libro", titolo, genere, idea, indice, capitoli: [], richiesta: testo, data: Date.now() };
  quaderno.unshift(libro); salvaQuaderno(); ultimoScritto = libro; attesaSi = { azione: "capitolo", id: libro.id };
  return { dici: `Ho iniziato il libro: ${titolo}. È un ${genere} di ${indice.length || "alcuni"} capitoli. ${idea ? frasi(idea)[0] : ""} Vuoi che scriva il primo capitolo?`,
    mostra: titolo + "\n" + genere + (idea ? "\n\n" + idea : "") + "\n\nIndice:\n" + indice.map((c, i) => (i + 1) + ". " + c).join("\n") };
}

async function scriviCapitolo(libro, testo, online) {
  const n = libro.capitoli.length;
  const argomento = /\b(su|sul|sulla|sui|sugli|riguardo|dove|in cui|che parla)\b/i.test(testo) && !/prossimo capitolo/i.test(testo) ? testo : "";
  const titoloPrevisto = argomento ? "" : (libro.indice[n] || "");
  status.textContent = `Uriel scrive il capitolo ${n + 1}…`;
  const precedenti = libro.capitoli.map((c, i) => `Capitolo ${i + 1}: ${c.titolo}`).join("\n");
  const ultimo = n ? libro.capitoli[n - 1].testo.slice(-1500) : "";
  const out = await generaTesto(
    `Stai scrivendo il libro "${libro.titolo}" (${libro.genere}). ${libro.idea}\nIndice previsto:\n${libro.indice.map((c, i) => (i + 1) + ". " + c).join("\n")}` +
    (precedenti ? `\n\nCapitoli già scritti:\n${precedenti}\n\nFine del capitolo precedente:\n${ultimo}` : "") +
    `\n\nScrivi ora il capitolo ${n + 1} completo, in prosa curata, con paragrafi, lungo tra 900 e 1600 parole. Se è un libro di testo o un manuale spiega con chiarezza, con esempi, e chiudi con un breve riepilogo. Rispondi SOLO così: prima riga "Capitolo: titolo del capitolo", poi il testo.`,
    (titoloPrevisto ? `Scrivi il capitolo "${titoloPrevisto}".` : "") + "\nRichiesta di Christian: " + testo, online, 4000);
  const tit = ((out.match(/^\s*Capitolo[^:\n]*?(?::|\s[—–-]\s)[ \t]*(.+)$/im) || [])[1] || titoloPrevisto || `Capitolo ${n + 1}`).replace(/["«»]/g, "").trim();
  const corpo = out.replace(/^\s*Capitolo[^:\n]*?(?::|\s[—–-]\s).*$/im, "").trim();
  libro.capitoli.push({ titolo: tit, testo: corpo }); libro.data = Date.now();
  quaderno = [libro, ...quaderno.filter(x => x !== libro)]; salvaQuaderno();
  ultimoScritto = { ...libro, capitolo: n };
  const parole = corpo.split(/\s+/).length;
  const altri = libro.indice.length > n + 1;
  attesaSi = altri ? { azione: "capitolo", id: libro.id } : { azione: "leggi" };
  return { dici: `Ho scritto il capitolo ${n + 1}, ${tit}: circa ${parole} parole, salvato nel libro ${libro.titolo}. ${altri ? "Vuoi che scriva il prossimo?" : "Vuoi che te lo legga?"}`, mostra: `Capitolo ${n + 1}: ${tit}\n\n${corpo}` };
}

function testoDaLeggere(testo) {
  const t = testo.toLowerCase();
  if (/\bidee\b|\bidea\b|quaderno/.test(t)) {
    const idee = quaderno.filter(x => x.tipo === "idea").slice(0, 8);
    return idee.length ? "Ecco le tue ultime idee. " + idee.map((x, i) => (i + 1) + ". " + x.testo).join(" ") : "Nel quaderno non ci sono ancora idee.";
  }
  if (/\bindice\b/.test(t)) { const l = libroAttivo(testo); return l ? `Indice di ${l.titolo}. ` + l.indice.map((c, i) => (i + 1) + ". " + c + ".").join(" ") : "Non hai ancora iniziato un libro."; }
  if (/\bcapitolo|libro\b/.test(t)) {
    const l = libroAttivo(testo); if (!l || !l.capitoli.length) return "Non ci sono ancora capitoli scritti.";
    const num = (t.match(/capitolo (\d+)/) || [])[1]; const c = l.capitoli[(num ? +num : l.capitoli.length) - 1] || l.capitoli[l.capitoli.length - 1];
    return c.titolo + ". " + c.testo;
  }
  const m = /\bmail|lettera\b/.test(t) ? quaderno.find(x => x.tipo === "mail") : (ultimoScritto || quaderno[0]);
  if (!m) return "Il quaderno è ancora vuoto.";
  if (m.tipo === "libro") { const c = m.capitoli[m.capitolo ?? m.capitoli.length - 1]; return c ? c.titolo + ". " + c.testo : "Il libro " + m.titolo + " non ha ancora capitoli."; }
  return (m.oggetto ? "Oggetto: " + m.oggetto + ". " : "") + m.testo;
}

async function modificaUltimo(testo, online) {
  const d = ultimoScritto && quaderno.find(x => x.id === ultimoScritto.id);
  if (!d) return null;
  status.textContent = "Uriel corregge il testo…";
  if (d.tipo === "libro") {
    const i = ultimoScritto.capitolo ?? d.capitoli.length - 1, c = d.capitoli[i]; if (!c) return null;
    c.testo = await generaTesto(`Questo è il capitolo "${c.titolo}" del libro "${d.titolo}". Riscrivilo seguendo la richiesta di Christian. Rispondi SOLO con il nuovo testo del capitolo.`, "Richiesta: " + testo + "\n\nTESTO:\n" + c.testo, online, 4000);
    d.data = Date.now(); salvaQuaderno(); attesaSi = { azione: "leggi" };
    return { dici: `Fatto, ho modificato il capitolo ${i + 1}. Vuoi che te lo legga?`, mostra: c.titolo + "\n\n" + c.testo };
  }
  const out = await generaTesto("Riscrivi questo testo seguendo la richiesta di Christian." + (d.tipo === "mail" ? " Rispondi SOLO nel formato:\nOggetto: ...\n\npoi il testo della mail." : " Rispondi SOLO con il nuovo testo."),
    "Richiesta: " + testo + "\n\n" + (d.oggetto ? "Oggetto: " + d.oggetto + "\n\n" : "") + d.testo, online, 2000);
  const ogg = (out.match(/^\s*Oggetto:[ \t]*(.*)$/im) || [])[1];
  if (ogg && ogg.trim()) { d.oggetto = d.titolo = ogg.trim(); }
  d.testo = out.replace(/^\s*Oggetto:.*$/im, "").replace(/^\s*A:.*$/im, "").trim(); d.data = Date.now();
  salvaQuaderno(); ultimoScritto = d; attesaSi = { azione: "leggi" };
  return { dici: "Fatto, ho modificato il testo. Vuoi che te lo legga?", mostra: (d.oggetto ? "Oggetto: " + d.oggetto + "\n\n" : "") + d.testo };
}

/* riconosce le richieste di scrittura; restituisce null se la domanda è un'altra */
async function scrittura(testo, online) {
  const proposta = attesaSi; attesaSi = null;
  if (proposta && RX_SI.test(testo) && testo.split(/\s+/).length <= 6) {
    if (proposta.azione === "leggi") return { dici: testoDaLeggere("ultimo"), mostra: null };
    if (proposta.azione === "video" && ytRisultati[0]) { riproduci(ytRisultati[0]); return { dici: `Metto: ${ytRisultati[0].titolo}. Guardalo solo quando sei fermo.` }; }
    if (proposta.azione === "capitolo") { const l = quaderno.find(x => x.id === proposta.id); if (l) return scriviCapitolo(l, "prossimo capitolo", online); }
  }
  if (proposta && proposta.azione === "video" && /\briassum/i.test(testo) && ytRisultati[0]) { ytCorrente = ytRisultati[0]; return spiegaVideo(ytRisultati[0], ""); }
  if (proposta && RX_NO.test(testo) && testo.split(/\s+/).length <= 4) return { dici: "Va bene. È tutto salvato nel quaderno." };
  const ideaAttesa = proposta && proposta.azione === "idea";
  if (ideaAttesa || RX_IDEA.test(testo)) {
    const idea = (ideaAttesa ? testo : testo.replace(RX_IDEA, "")).replace(/^\s*(che|di|:|,|\.)+\s*/i, "").trim();
    if (idea.length < 3 || (idea.split(/\s+/).length < 5 && /\b(venuta|avuto|pensato)\b/i.test(idea))) { attesaSi = { azione: "idea" }; return { dici: "Dimmi pure l'idea, la scrivo nel quaderno." }; }
    const doc = { id: nuovoId(), tipo: "idea", titolo: idea.slice(0, 60), testo: idea.replace(/^./, x => x.toUpperCase()), data: Date.now() };
    quaderno.unshift(doc); salvaQuaderno(); ultimoScritto = doc;
    const n = quaderno.filter(x => x.tipo === "idea").length;
    return { dici: `Annotata. Hai ${n === 1 ? "una idea" : n + " idee"} nel quaderno.`, mostra: "Idea annotata:\n" + doc.testo };
  }
  if (RX_LEGGI.test(testo)) return { dici: testoDaLeggere(testo) };
  const ed = await editoria(testo, online); if (ed) return ed;
  if (RX_MAIL.test(testo)) return scriviMail(testo, online);
  if (RX_LIBRO_NUOVO.test(testo) && !/\bcapitolo\b/i.test(testo)) return iniziaLibro(testo, online);
  if (RX_CAPITOLO.test(testo)) { const l = libroAttivo(testo); return l ? scriviCapitolo(l, testo, online) : iniziaLibro(testo, online); }
  if (ultimoScritto && RX_MODIFICA.test(testo) && (RX_PAROLA_DOC.test(testo) || /\brendil[ao]\b/i.test(testo) || (proposta && Date.now() - (ultimoScritto.data || 0) < 15 * 60000))) return modificaUltimo(testo, online);
  return null;
}

/* ---------- pannello del quaderno ---------- */
const qpanel = $("qpanel"), qlista = $("qlista"), qvista = $("qvista");
const dataBreve = t => new Date(t).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
const ETICHETTE = { idea: "Idee", mail: "Mail", libro: "Libri" };
function testoCompleto(d) {
  if (d.tipo === "libro") return d.titolo + "\n\n" + (d.idea ? d.idea + "\n\n" : "") + "Indice\n" + d.indice.map((c, i) => (i + 1) + ". " + c).join("\n") + "\n\n" + d.capitoli.map((c, i) => `Capitolo ${i + 1}: ${c.titolo}\n\n${c.testo}`).join("\n\n\n");
  return (d.tipo === "mail" ? (d.a ? "A: " + d.a + "\n" : "") + "Oggetto: " + d.oggetto + "\n\n" : "") + d.testo;
}
function scaricaFile(nome, testo, ext = "txt", tipo = "text/plain") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([testo], { type: tipo + ";charset=utf-8" }));
  a.download = nome.replace(/[^\p{L}\p{N} ._-]+/gu, "").slice(0, 60).trim() + "." + ext; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function condividi(titolo, testo) {
  if (navigator.share) { try { await navigator.share({ title: titolo, text: testo }); return; } catch (e) { if (e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(testo); $("qnote").textContent = "Copiato."; } catch (e) {}
}
function bottone(t, f, cls) { const b = document.createElement("button"); b.type = "button"; b.className = "btn" + (cls ? " " + cls : ""); b.textContent = t; b.addEventListener("click", f); return b; }
function apriQuaderno() { zittisci(); qpanel.classList.add("open"); mostraLista(); }
function chiudiQuaderno() { qpanel.classList.remove("open"); togliIdeeVuote(); }
/* un'idea nuova lasciata vuota non resta nel quaderno */
function togliIdeeVuote() {
  const prima = quaderno.length;
  quaderno = quaderno.filter(x => !(x.tipo === "idea" && !(x.testo || "").trim()));
  if (quaderno.length !== prima) { if (ultimoScritto && !quaderno.some(x => x.id === ultimoScritto.id)) ultimoScritto = null; salvaQuaderno(); }
}
function mostraLista() {
  togliIdeeVuote();
  qvista.hidden = true; qlista.hidden = false; qlista.textContent = ""; $("qnote").textContent = "";
  if (!quaderno.length) { const p = document.createElement("p"); p.className = "note"; p.textContent = "Il quaderno è vuoto. Prova a dire a Uriel: “annota un'idea: …”, “scrivi una mail a Marco per…” oppure “iniziamo un libro su…”."; qlista.appendChild(p); }
  for (const tipo of ["libro", "mail", "idea"]) {
    const el = quaderno.filter(x => x.tipo === tipo); if (!el.length) continue;
    const h = document.createElement("h3"); h.textContent = ETICHETTE[tipo]; qlista.appendChild(h);
    for (const d of el) {
      const b = document.createElement("button"); b.type = "button"; b.className = "qitem";
      const t = document.createElement("b"); t.textContent = d.titolo || "Senza titolo";
      const s = document.createElement("span"); s.textContent = dataBreve(d.data) + (d.tipo === "libro" ? ` · ${d.capitoli.length} di ${d.indice.length || "?"} capitoli` : d.tipo === "mail" && d.a ? " · a " + d.a : "");
      b.append(t, s); b.addEventListener("click", () => apriDoc(d)); qlista.appendChild(b);
    }
  }
  const r = document.createElement("div"); r.className = "row";
  r.append(bottone("+ Nuova idea", () => { const d = { id: nuovoId(), tipo: "idea", titolo: "Nuova idea", testo: "", data: Date.now() }; quaderno.unshift(d); salvaQuaderno(); apriDoc(d); }));
  if (quaderno.length) r.append(bottone("Scarica tutto", () => scaricaFile("Quaderno di Uriel", quaderno.map(d => "=== " + ETICHETTE[d.tipo] + " · " + dataBreve(d.data) + " ===\n" + testoCompleto(d)).join("\n\n\n"))));
  qlista.appendChild(r);
}
/* editor: ogni idea, mail o capitolo si può correggere a mano */
function editor(valore, onSalva, alto) {
  const ta = document.createElement("textarea"); ta.value = valore; ta.className = "qtesto" + (alto ? " alto" : "");
  ta.addEventListener("input", () => { onSalva(ta.value); salvaQuaderno(); });
  return ta;
}
function apriDoc(d, capitolo) {
  qlista.hidden = true; qvista.hidden = false; qvista.textContent = ""; $("qnote").textContent = "";
  ultimoScritto = capitolo != null ? { ...d, capitolo } : d;
  const indietro = bottone("‹ Indietro", () => capitolo != null ? apriDoc(d) : mostraLista()); indietro.classList.add("qback");
  qvista.appendChild(indietro);
  const r = document.createElement("div"); r.className = "row";
  if (d.tipo === "libro" && capitolo == null) {
    const tit = document.createElement("input"); tit.className = "qtit"; tit.value = d.titolo; tit.addEventListener("input", () => { d.titolo = tit.value; salvaQuaderno(); });
    const info = document.createElement("p"); info.className = "note"; info.textContent = d.genere + (d.idea ? " · " + d.idea : "");
    qvista.append(tit, info);
    d.indice.forEach((t, i) => {
      const fatto = d.capitoli[i];
      const b = document.createElement("button"); b.type = "button"; b.className = "qitem" + (fatto ? "" : " dafare");
      const bt = document.createElement("b"); bt.textContent = (i + 1) + ". " + (fatto ? fatto.titolo : t);
      const s = document.createElement("span"); s.textContent = fatto ? fatto.testo.split(/\s+/).length + " parole" : "da scrivere: dillo a Uriel";
      b.append(bt, s); if (fatto) b.addEventListener("click", () => apriDoc(d, i)); qvista.appendChild(b);
    });
    d.capitoli.slice(d.indice.length).forEach((c, k) => { const i = d.indice.length + k; const b = document.createElement("button"); b.type = "button"; b.className = "qitem"; b.textContent = (i + 1) + ". " + c.titolo; b.addEventListener("click", () => apriDoc(d, i)); qvista.appendChild(b); });
    sezionePubblica(d, qvista);
    r.append(bottone("Condividi il libro", () => condividi(d.titolo, testoCompleto(d)), "pri"), bottone("Scarica il libro", () => scaricaFile(d.titolo, testoCompleto(d))));
  } else if (capitolo != null) {
    const c = d.capitoli[capitolo];
    const tit = document.createElement("input"); tit.className = "qtit"; tit.value = c.titolo; tit.addEventListener("input", () => { c.titolo = tit.value; salvaQuaderno(); });
    qvista.append(tit, editor(c.testo, v => { c.testo = v; }, true));
    r.append(bottone("Condividi", () => condividi(c.titolo, c.titolo + "\n\n" + c.testo), "pri"), bottone("Leggimelo", () => { zittisci(); for (const f of frasi(c.titolo + ". " + c.testo)) diciFrase(f); }));
  } else {
    if (d.tipo === "mail") {
      const a = document.createElement("input"); a.className = "qtit"; a.placeholder = "A: indirizzo email"; a.value = d.a || ""; a.addEventListener("input", () => { d.a = a.value; salvaQuaderno(); });
      const o = document.createElement("input"); o.className = "qtit"; o.placeholder = "Oggetto"; o.value = d.oggetto || ""; o.addEventListener("input", () => { d.oggetto = d.titolo = o.value; salvaQuaderno(); });
      qvista.append(a, o);
    }
    qvista.append(editor(d.testo, v => { d.testo = v; if (d.tipo === "idea") d.titolo = v.slice(0, 60) || "Nuova idea"; }, d.tipo !== "idea"));
    if (d.gpx) r.append(bottone("Scarica GPX", () => scaricaFile(d.titolo, d.gpx, "gpx", "application/gpx+xml"), "pri"));
    if (d.tipo === "mail") r.append(bottone("Apri in Mail", () => { location.href = "mailto:" + encodeURIComponent(/@/.test(d.a || "") ? d.a.trim() : "") + "?subject=" + encodeURIComponent(d.oggetto || "") + "&body=" + encodeURIComponent(d.testo); }, "pri"));
    r.append(bottone("Condividi", () => condividi(d.titolo, testoCompleto(d)), d.tipo === "mail" ? "" : "pri"), bottone("Leggimelo", () => { zittisci(); for (const f of frasi(testoDaLeggere("ultimo"))) diciFrase(f); }));
  }
  r.append(bottone("Copia", async () => { try { await navigator.clipboard.writeText(capitolo != null ? d.capitoli[capitolo].testo : testoCompleto(d)); $("qnote").textContent = "Copiato."; } catch (e) { $("qnote").textContent = "Non riesco a copiare: tieni premuto sul testo."; } }));
  const del = bottone("Elimina", () => {
    if (!del.dataset.sicuro) { del.dataset.sicuro = "1"; del.textContent = "Tocca ancora per eliminare"; return; }
    if (capitolo != null) { d.capitoli.splice(capitolo, 1); salvaQuaderno(); apriDoc(d); return; }
    quaderno = quaderno.filter(x => x !== d); salvaQuaderno(); if (ultimoScritto && ultimoScritto.id === d.id) ultimoScritto = null; mostraLista();
  });
  r.append(del); qvista.appendChild(r);
}
/* =====================================================================
   EDITORIA: impaginazione per la stampa, calcolo pagine e dorso,
   suggerimenti per pubblicare, fonti adatte al tipo di libro.
   ===================================================================== */
const FORMATI = {
  "15x21": { nome: "15 × 21 cm (narrativa e saggi)", w: 150, h: 210 },
  "a5": { nome: "A5, 14,8 × 21 cm", w: 148, h: 210 },
  "17x24": { nome: "17 × 24 cm (libri di testo e manuali)", w: 170, h: 240 },
  "13x20": { nome: "13 × 20 cm", w: 130, h: 200 },
  "12x19": { nome: "Tascabile 12 × 19 cm", w: 120, h: 190 },
  "a4": { nome: "A4, 21 × 29,7 cm (dispense)", w: 210, h: 297 }
};
/* spessore di un foglio per pagina, in mm (valori indicativi per stampa digitale) */
const CARTA = { bianca: 0.0572, avorio: 0.0635 };
function formatoDi(libro) { return FORMATI[libro.formato] || FORMATI[/testo|manuale|scolast/i.test(libro.genere || "") ? "17x24" : "15x21"]; }
const paroleDi = libro => libro.capitoli.reduce((s, c) => s + c.testo.split(/\s+/).filter(Boolean).length, 0);

/* Impagina davvero il libro, pagina per pagina, nel formato scelto.
   Restituisce l'elemento con le pagine e i numeri utili. */
function impagina(libro, dove, extraCls = "") {
  const f = formatoDi(libro);
  const m = { int: f.w >= 170 ? 22 : 19, est: f.w >= 170 ? 17 : 14, su: 17, giu: 19 };
  const corpoPt = f.w <= 120 ? 10 : f.w >= 210 ? 11.5 : 11;
  const lista = document.createElement("div"); lista.className = "pg-lista " + extraCls;
  lista.style.cssText = `--w:${f.w}mm;--h:${f.h}mm;--int:${m.int}mm;--est:${m.est}mm;--su:${m.su}mm;--giu:${m.giu}mm;--corpo:${corpoPt}pt`;
  dove.textContent = ""; dove.appendChild(lista);
  let pag = null; const inizi = [];
  const nuova = (tipo = "", testa = "") => {
    pag = document.createElement("section"); pag.className = "pg " + tipo;
    const n = lista.children.length + 1; pag.classList.add(n % 2 ? "dx" : "sx");
    const t = document.createElement("div"); t.className = "pg-testa"; t.textContent = testa;
    const c = document.createElement("div"); c.className = "pg-corpo";
    const p = document.createElement("div"); p.className = "pg-piede"; p.textContent = /front|vuota/.test(tipo) ? "" : n;
    pag.append(t, c, p); lista.appendChild(pag); return c;
  };
  const deborda = c => c.scrollHeight > c.clientHeight + 1;
  const aggiungi = (corpo, el, testa) => {
    corpo.appendChild(el);
    if (!deborda(corpo)) return corpo;
    /* non entra: se è un paragrafo lo spezzo tra le due pagine */
    const parole = el.textContent.split(" ");
    let lo = 0, hi = parole.length;
    if (el.tagName === "P" && parole.length > 6) {
      while (lo < hi) { const k = Math.ceil((lo + hi) / 2); el.textContent = parole.slice(0, k).join(" "); if (deborda(corpo)) hi = k - 1; else lo = k; }
    }
    if (lo < 3 || el.tagName !== "P") {
      el.textContent = parole.join(" "); el.remove(); const nc = nuova("", testa());
      /* un paragrafo lungo che passa alla pagina nuova va spezzato anche lì, altrimenti la fine resta tagliata */
      if (el.tagName === "P" && corpo.childElementCount) return aggiungi(nc, el, testa);
      nc.appendChild(el); return nc;
    }
    el.textContent = parole.slice(0, lo).join(" "); el.classList.add("spezzato");
    const resto = document.createElement("p"); resto.className = "cont"; resto.textContent = parole.slice(lo).join(" ");
    return aggiungi(nuova("", testa()), resto, testa);
  };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = txt; return e; };
  const paragrafi = t => t.split(/\n+/).map(s => s.trim()).filter(Boolean);
  /* frontespizio, colophon e indice */
  let c = nuova("front fronte");
  c.append(el("div", "fr-autore", libro.autore || "Christian Sacchetti"), el("h1", "fr-titolo", libro.titolo), el("div", "fr-sotto", libro.sottotitolo || ""));
  c = nuova("front");
  c.append(el("p", "colophon", `© ${new Date().getFullYear()} ${libro.autore || "Christian Sacchetti"}\nTutti i diritti riservati.\nNessuna parte di questo libro può essere riprodotta senza il permesso dell'autore.\n\nPrima edizione\nISBN: ________________`));
  c = nuova("front");
  c.appendChild(el("h2", "indice-tit", "Indice"));
  const vociIndice = libro.capitoli.map((cap, i) => { const r = el("div", "voce-indice", ""); r.append(el("span", "", `${i + 1}. ${cap.titolo}`), el("span", "num", "")); return r; });
  if (libro.fonti) { const r = el("div", "voce-indice", ""); r.append(el("span", "", "Bibliografia e fonti"), el("span", "num", "")); vociIndice.push(r); }
  for (const v of vociIndice) c = aggiungi(c, v, () => "");
  /* capitoli: ognuno comincia su una pagina di destra (dispari) */
  const blocchi = [...libro.capitoli.map((cap, i) => ({ etichetta: "Capitolo " + (i + 1), titolo: cap.titolo, testo: cap.testo })),
    ...(libro.fonti ? [{ etichetta: "", titolo: "Bibliografia e fonti", testo: libro.fonti, biblio: true }] : [])];
  blocchi.forEach(b => {
    if (lista.children.length % 2 === 1) nuova("vuota");
    let corpo = nuova("apertura"); inizi.push(lista.children.length);
    corpo.append(el("div", "cap-num", b.etichetta), el("h2", "cap-tit", b.titolo));
    const testa = () => (lista.children.length + 1) % 2 ? b.titolo : libro.titolo;
    paragrafi(b.testo).forEach((t, k) => { const p = el("p", b.biblio ? "biblio" : k === 0 ? "primo" : "", t.replace(/^–\s*/, "– ")); corpo = aggiungi(corpo, p, testa); });
  });
  vociIndice.forEach((v, i) => { v.querySelector(".num").textContent = inizi[i] || ""; });
  const contenuto = lista.children.length;
  while (lista.children.length % 4) nuova("vuota");   /* in tipografia le pagine vanno a gruppi di 4 */
  const n = lista.children.length;
  return { lista, f, n, contenuto, parole: paroleDi(libro), dorso: { bianca: n * CARTA.bianca, avorio: n * CARTA.avorio } };
}
const mm = x => x.toLocaleString("it-IT", { maximumFractionDigits: 1 });
/* conta le pagine impaginando fuori dallo schermo */
function contaPagine(libro) {
  const box = document.createElement("div"); box.className = "fuori"; document.body.appendChild(box);
  try { return impagina(libro, box); } finally { box.remove(); }
}
function descriviPagine(libro, r) {
  return `${libro.titolo}: ${r.parole.toLocaleString("it-IT")} parole, ${r.n} pagine nel formato ${r.f.nome}` + (r.n > r.contenuto ? `, di cui ${r.n - r.contenuto} bianche finali per arrivare a un multiplo di 4` : "") + `. Dorso circa ${mm(r.dorso.bianca)} mm con carta bianca, ${mm(r.dorso.avorio)} mm con carta avorio.`;
}

/* anteprima di stampa a tutto schermo */
const stampaBox = $("stampa");
function apriStampa(libro) {
  chiudiQuaderno(); libroInStampa = libro;
  const sel = $("st-formato"); sel.textContent = "";
  for (const [k, v] of Object.entries(FORMATI)) { const o = document.createElement("option"); o.value = k; o.textContent = v.nome; sel.appendChild(o); }
  sel.value = Object.keys(FORMATI).find(k => FORMATI[k] === formatoDi(libro));
  sel.onchange = () => { libro.formato = sel.value; salvaQuaderno(); disegna(); };
  const disegna = () => {
    const r = impagina(libro, $("st-pagine"));
    const pxW = r.f.w * 96 / 25.4; r.lista.style.zoom = Math.min(1, (innerWidth - 32) / pxW);
    $("st-info").textContent = `${r.n} pagine · dorso ≈ ${mm(r.dorso.bianca)} mm (carta bianca) · ${r.parole.toLocaleString("it-IT")} parole`;
    let st = $("st-page"); if (!st) { st = document.createElement("style"); st.id = "st-page"; document.head.appendChild(st); }
    st.textContent = `@page{size:${r.f.w}mm ${r.f.h}mm;margin:0}`;
  };
  stampaBox.hidden = false; document.body.classList.add("in-stampa"); disegna();
}
function chiudiStampa() { stampaBox.hidden = true; document.body.classList.remove("in-stampa"); }
$("st-chiudi").addEventListener("click", chiudiStampa);
/* PDF creato direttamente nel telefono, nel formato del libro, con il testo vero (non immagini).
   Impagino con Times (come il PDF) e senza sillabazione automatica, poi copio la posizione
   esatta di ogni parola nel PDF. */
let libroInStampa = null;
function caricaJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  return new Promise((ok, ko) => { const s = document.createElement("script"); s.crossOrigin = "anonymous"; s.src = "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => ko({ codice: "jspdf" }); document.head.appendChild(s); });
}
/* i caratteri di base del PDF coprono l'alfabeto latino con gli accenti: il resto lo converto */
const SOLO_LATINO = t => t.replace(/[\u2010-\u2015]/g, "-").replace(/[\u2018\u2019\u201A]/g, "'").replace(/[\u201C\u201D\u201E]/g, '"').replace(/\u2026/g, "...").replace(/\u2022/g, "\u00B7").replace(/\u20AC/g, "EUR").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
async function creaPDF(libro) {
  const jsPDF = await caricaJsPDF();
  const box = document.createElement("div"); box.className = "fuori"; document.body.appendChild(box);
  try {
    const finale = impagina(libro, box, "per-pdf");
    const f = finale.f;
    const doc = new jsPDF({ unit: "mm", format: [f.w, f.h], orientation: f.w > f.h ? "landscape" : "portrait", compress: true });
    doc.setProperties({ title: libro.titolo, author: libro.autore || "Christian Sacchetti", creator: "Uriel" });
    const pagine = [...finale.lista.querySelectorAll(".pg")];
    pagine.forEach((pg, i) => {
      if (i) doc.addPage([f.w, f.h], f.w > f.h ? "landscape" : "portrait");
      const pr = pg.getBoundingClientRect(), k = f.w / pr.width;
      const w = document.createTreeWalker(pg, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const testo = n.nodeValue; if (!testo.trim()) continue;
        const st = getComputedStyle(n.parentElement);
        const px = parseFloat(st.fontSize);
        const stile = (parseInt(st.fontWeight) >= 600 ? "bold" : "") + (st.fontStyle === "italic" ? "italic" : "");
        doc.setFont("times", stile || "normal"); doc.setFontSize(px * k / 0.3528);
        const c = (st.color.match(/\d+/g) || [0, 0, 0]).map(Number); doc.setTextColor(c[0], c[1], c[2]);
        const maiusc = st.textTransform === "uppercase";
        const re = /\S+/g; let m;
        while ((m = re.exec(testo))) {
          const rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
          const rr = rg.getClientRects(); if (!rr.length) continue;
          const q = rr[0]; const parola = SOLO_LATINO(maiusc ? m[0].toUpperCase() : m[0]); if (!parola) continue;
          doc.text(parola, (q.left - pr.left) * k, (q.top - pr.top + q.height * 0.8) * k);
        }
      }
    });
    return { blob: doc.output("blob"), n: pagine.length };
  } finally { box.remove(); }
}
async function salvaPDF(libro) {
  const b = $("st-pdf"), t0 = b.textContent; b.disabled = true; b.textContent = "Creo il PDF…";
  try {
    const { blob, n } = await creaPDF(libro);
    const nome = (libro.titolo || "libro").replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().slice(0, 60) + ".pdf";
    const file = new File([blob], nome, { type: "application/pdf" });
    $("st-info").textContent = `PDF pronto: ${n} pagine.`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: libro.titolo }); return; } catch (e) { if (e.name === "AbortError") return; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  } catch (e) {
    console.error(e);
    $("st-info").textContent = e && e.codice === "jspdf" ? "Per creare il PDF la prima volta serve internet." : "Non sono riuscito a creare il PDF. Prova con Stampa.";
  } finally { b.disabled = false; b.textContent = t0; }
}
$("st-pdf").addEventListener("click", () => libroInStampa && salvaPDF(libroInStampa));
$("st-stampa").addEventListener("click", () => { const z = document.querySelector(".pg-lista"); const old = z && z.style.zoom; if (z) z.style.zoom = 1; window.print(); if (z) z.style.zoom = old; });

/* suggerimenti editoriali e fonti: servono internet e Gemini (con la ricerca Google) */
function schedaLibro(libro) {
  const r = contaPagine(libro);
  return `LIBRO: "${libro.titolo}"${libro.sottotitolo ? " – " + libro.sottotitolo : ""}\nTipo: ${libro.genere}\nIdea: ${libro.idea}\nIndice previsto: ${libro.indice.join("; ")}\nCapitoli scritti: ${libro.capitoli.length} di ${libro.indice.length}\nLunghezza attuale: ${descriviPagine(libro, r)}\nInizio del primo capitolo:\n${(libro.capitoli[0]?.testo || "(non ancora scritto)").slice(0, 2500)}`;
}
async function chiediConRicerca(compito, richiesta, maxTok) {
  if (!usaGemini()) throw { codice: "serveRete" };
  ctrlGemini = new AbortController();
  try { return await chiediGemini("Sei Uriel, editor e consulente editoriale di Christian. Scrivi in italiano, in modo concreto e ordinato, senza markdown complicato.\n\n" + compito, [{ role: "user", content: richiesta }], () => {}, ctrlGemini.signal, maxTok, true); }
  finally { ctrlGemini = null; }
}
const inBreve = t => { const m = t.match(/^\s*IN BREVE:\s*(.+)$/im); return [m ? m[1].trim() : frasi(t).slice(0, 2).join(" "), t.replace(/^\s*IN BREVE:.*$/im, "").trim()]; };
async function suggerimenti(libro, testo) {
  status.textContent = "Uriel valuta il libro…";
  const g = await chiediConRicerca(
    "Dai a Christian consigli editoriali concreti per questo libro, adatti al suo tipo (libro di testo, manuale, saggio, romanzo…), cercando informazioni aggiornate sul mercato editoriale italiano. La prima riga deve essere 'IN BREVE:' con due frasi da leggere ad alta voce. Poi, con titoletti semplici:\n1. Valutazione: struttura, tono, lunghezza rispetto ai libri dello stesso tipo (quante pagine o parole sono normali).\n2. Cosa migliorare o aggiungere prima della pubblicazione, capitolo per capitolo se serve.\n3. Titolo: tre alternative con sottotitolo.\n4. Quarta di copertina pronta, circa 120 parole.\n5. Pubblico ideale, formato consigliato, numero di pagine e prezzo di copertina indicativo.\n6. Come pubblicare in Italia: self-publishing (per esempio Amazon KDP, Youcanprint, StreetLib, ilmiolibro) con pro e contro, ed editori o collane adatti a questo genere; ISBN, deposito legale, diritti d'autore.\n7. Lista di controllo per la stampa (impaginazione, copertina, bozze, revisione).",
    (testo ? "Richiesta di Christian: " + testo + "\n\n" : "") + schedaLibro(libro), 3500);
  const [breve, tutto] = inBreve(pulisciDoc(g.testo));
  libro.consigli = tutto + (g.fonti.length ? "\n\nFonti consultate:\n" + g.fonti.slice(0, 8).map(x => "– " + x).join("\n") : "");
  libro.data = Date.now(); salvaQuaderno(); ultimoScritto = libro; attesaSi = null;
  return { dici: breve + " I consigli completi, con la quarta di copertina, sono nel quaderno, nella scheda del libro.", mostra: libro.consigli };
}
async function trovaFonti(libro, testo) {
  status.textContent = "Uriel cerca le fonti…";
  const num = (testo.match(/capitolo (\d+)/i) || [])[1];
  const focus = num && libro.capitoli[num - 1] ? `Concentrati sul capitolo ${num}: ${libro.capitoli[num - 1].titolo}.\n${libro.capitoli[num - 1].testo.slice(0, 1500)}` : "";
  const g = await chiediConRicerca(
    "Trova fonti affidabili e adatte al TIPO di libro: per un libro di testo o un manuale testi universitari, manuali di riferimento, enti ufficiali e articoli scientifici; per un saggio studi e autori riconosciuti; per un romanzo fonti storiche e di ambientazione utili alla documentazione; per tarocchi ed esoterismo studi storici seri (per esempio storici del gioco dei tarocchi) distinti dai testi divulgativi. Cerca davvero con Google e usa solo opere che esistono: non inventare titoli, autori o anni. Preferisci fonti in italiano quando esistono, poi in inglese. La prima riga deve essere 'IN BREVE:' con una o due frasi da leggere ad alta voce. Poi un elenco di 8-15 fonti, una per riga, nel formato bibliografico: Autore, Titolo, Editore, Anno – a cosa serve per il libro. Alla fine segnala quali fonti andrebbero verificate di persona.",
    (testo ? "Richiesta di Christian: " + testo + "\n\n" : "") + schedaLibro(libro) + (focus ? "\n\n" + focus : ""), 3000);
  const [breve, elenco] = inBreve(pulisciDoc(g.testo));
  const link = g.fonti.length ? "\n\nPagine consultate durante la ricerca:\n" + g.fonti.slice(0, 10).map(x => "– " + x).join("\n") : "";
  libro.fonti = (libro.fonti ? libro.fonti + "\n\n" : "") + elenco + link;
  libro.data = Date.now(); salvaQuaderno(); ultimoScritto = libro; attesaSi = null;
  return { dici: breve + " Ho aggiunto le fonti al libro: finiranno anche nella bibliografia quando lo impagini. Ricordati di verificarle prima di pubblicare.", mostra: elenco };
}

const RX_IMPAGINA = /\b(impagina\w*|prepara\w*[^.]{0,25}stampa|pronto per la stampa|stampa\w* (il|del) libro|pdf del libro|fai il pdf)\b/i;
const RX_PAGINE = /\bquante pagine\b|\bcalcol\w*[^.]{0,15}pagine\b|\bnumero (di|delle) pagine\b|\bquanto (è|e) (lungo|spesso)\b|\bdorso\b/i;
const RX_FONTI = /\b(fonti|bibliografia|riferimenti bibliografici|testi di riferimento|documentazione)\b/i;
const RX_CONSIGLI = /\b(suggerimenti|suggeriscimi|consigli|consigliami|valuta|valutazione|parere|pubblica\w*|casa editrice|editor[ei]|quarta di copertina|self[- ]?publishing)\b/i;

/* la domanda riguarda il libro di Christian (e non un libro qualsiasi o un sentiero)?
   Serve per non rispondere "quanto è lungo il sentiero" con le pagine del libro
   e per non sovrascrivere consigli e fonti con "mi consigli un libro da leggere". */
function parlaDelMioLibro(testo, libri) {
  const t = testo.toLowerCase();
  if (libri.some(l => l.titolo && t.includes(l.titolo.toLowerCase().slice(0, 18)))) return true;
  if (/\b(mio|nostro|questo|quel)\s+(libro|romanzo|manuale|saggio)\b/i.test(testo)) return true;
  if (/\b(il|del|al|nel|sul|dal)\s+libro\b/i.test(testo) && !/\blibro\s+(di\s+)?["«“]?\p{Lu}/u.test(testo)) return true;
  const recente = ultimoScritto && ultimoScritto.tipo === "libro" && Date.now() - (ultimoScritto.data || 0) < 15 * 60000;
  const corta = testo.trim().split(/\s+/).length <= 4;   /* "quante pagine fa?", "consigli per pubblicarlo" */
  return (!!recente || corta) && !/\b(un|uno|una|dei|degli|alcuni|altri)\s+(\p{L}+\s+)?(libr[oi]|romanz[oi]|manual[ei]|sagg[io])\b/iu.test(testo);
}

async function editoria(testo, online) {
  const libri = quaderno.filter(x => x.tipo === "libro");
  const mio = () => parlaDelMioLibro(testo, libri);
  const tocca = RX_IMPAGINA.test(testo) || (RX_PAGINE.test(testo) && (/\bdorso\b/i.test(testo) || mio())) || (RX_FONTI.test(testo) && /\b(trova|cerca|dammi|servono|suggerisci|aggiungi|fonti per|quali)\b/i.test(testo) && mio()) ||
    (RX_CONSIGLI.test(testo) && /\b(libro|romanzo|manuale|saggio|pubblica\w*|editor\w*)\b/i.test(testo) && !RX_MAIL.test(testo) && !/\b(inizia\w*|comincia\w*|nuovo)\b/i.test(testo) && mio());
  if (!tocca) return null;
  if (!libri.length) return { dici: "Non hai ancora un libro nel quaderno. Se vuoi, dimmi: iniziamo un libro su…, e partiamo." };
  const libro = libroAttivo(testo);
  if (RX_IMPAGINA.test(testo)) {
    if (!libro.capitoli.length) return { dici: `Il libro ${libro.titolo} non ha ancora capitoli da impaginare. Vuoi che scriva il primo?`, dopo: () => { attesaSi = { azione: "capitolo", id: libro.id }; } };
    const r = contaPagine(libro);
    return { dici: `Ho impaginato ${libro.titolo}: ${r.n} pagine nel formato ${r.f.nome}, dorso di circa ${mm(r.dorso.bianca)} millimetri. Quando sei fermo trovi l'anteprima pronta: tocca Stampa per stamparlo o salvarlo in PDF.`, mostra: descriviPagine(libro, r), apri: () => apriStampa(libro) };
  }
  if (RX_PAGINE.test(testo)) { const r = contaPagine(libro); return { dici: descriviPagine(libro, r) + (libro.capitoli.length < libro.indice.length ? (libro.indice.length - libro.capitoli.length === 1 ? " Manca ancora un capitolo all'indice." : ` Mancano ancora ${libro.indice.length - libro.capitoli.length} capitoli all'indice.`) : "") }; }
  if (!online) return { dici: "Per cercare fonti e consigli aggiornati mi serve internet con Gemini. Riprova quando sei collegato." };
  return RX_FONTI.test(testo) ? trovaFonti(libro, testo) : suggerimenti(libro, testo);
}

/* scheda "Pubblicazione" nella vista del libro */
function sezionePubblica(d, dove) {
  const box = document.createElement("div"); box.className = "pubblica";
  const h = document.createElement("h3"); h.textContent = "Pubblicazione"; box.appendChild(h);
  const riga = (lab, input) => { const l = document.createElement("label"); l.textContent = lab; box.append(l, input); };
  const au = document.createElement("input"); au.className = "qtit"; au.value = d.autore || "Christian Sacchetti"; au.addEventListener("input", () => { d.autore = au.value; salvaQuaderno(); });
  const so = document.createElement("input"); so.className = "qtit"; so.placeholder = "Sottotitolo (facoltativo)"; so.value = d.sottotitolo || ""; so.addEventListener("input", () => { d.sottotitolo = so.value; salvaQuaderno(); });
  const fo = document.createElement("select"); for (const [k, v] of Object.entries(FORMATI)) { const o = document.createElement("option"); o.value = k; o.textContent = v.nome; fo.appendChild(o); }
  fo.value = Object.keys(FORMATI).find(k => FORMATI[k] === formatoDi(d));
  const info = document.createElement("p"); info.className = "note";
  const aggiorna = () => { info.textContent = d.capitoli.length ? descriviPagine(d, contaPagine(d)) : "Scrivi almeno un capitolo per calcolare le pagine."; };
  fo.addEventListener("change", () => { d.formato = fo.value; salvaQuaderno(); aggiorna(); });
  riga("Autore", au); riga("Sottotitolo", so); riga("Formato di stampa", fo); box.appendChild(info);
  const r = document.createElement("div"); r.className = "row";
  const lavora = (etichetta, f) => bottone(etichetta, async e => {
    const b = e.currentTarget, t0 = b.textContent; b.disabled = true; b.textContent = "Ci lavoro…";
    try { await f(); apriDoc(d); } catch (err) { $("qnote").textContent = err && err.codice === "serveRete" ? "Serve internet con la chiave di Gemini." : "Non ci sono riuscito, riprova."; b.disabled = false; b.textContent = t0; }
  });
  r.append(bottone("Impagina e stampa", () => d.capitoli.length ? apriStampa(d) : ($("qnote").textContent = "Prima serve almeno un capitolo."), "pri"),
    lavora("Suggerimenti per pubblicare", () => suggerimenti(d, "")), lavora("Trova fonti", () => trovaFonti(d, "")));
  box.appendChild(r);
  for (const [chiave, titolo] of [["consigli", "Consigli editoriali"], ["fonti", "Fonti e bibliografia"]]) {
    if (!d[chiave]) continue;
    const l = document.createElement("label"); l.textContent = titolo; box.append(l, editor(d[chiave], v => { d[chiave] = v; }, false));
  }
  dove.appendChild(box); setTimeout(aggiorna, 0);
}

/* =====================================================================
   MAPPE E GPS: strade, mappa topografica, sentieri CAI (dati OpenStreetMap),
   dove sono, sentieri vicini, navigazione con Mappe, registrazione del percorso.
   Le zone già viste restano salvate nel telefono (sw.js) e si vedono offline.
   ===================================================================== */
const LEAFLET = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/";
const STRATI = {
  topo: { nome: "Topografica (curve di livello)", url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", max: 17, attr: 'Dati © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM · Stile © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' },
  strade: { nome: "Strade", url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", max: 19, attr: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
};
const SENTIERI_URL = "https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png";
const DIFFICOLTA = { T: "turistico", E: "escursionistico", EE: "per escursionisti esperti", EEA: "per esperti con attrezzatura", EAI: "in ambiente innevato" };
let mappa = null, stratoBase = null, stratoSentieri = null, segnaPos = null, cerchioPos = null, seguo = true, idGps = null, ultimaPos = null, disegnoSentiero = null, registro = null;
const mappaBox = $("mappe");

function caricaLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((ok, ko) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.crossOrigin = "anonymous"; l.href = LEAFLET + "leaflet.css"; document.head.appendChild(l);
    const s = document.createElement("script"); s.crossOrigin = "anonymous"; s.src = LEAFLET + "leaflet.js";
    s.onload = () => ok(window.L); s.onerror = () => ko({ codice: "leaflet" }); document.head.appendChild(s);
  });
}
function posizione(precisa = true) {
  /* se il GPS non risponde (bosco, casa, telefono fermo) vale l'ultima posizione di meno di due minuti fa */
  const recente = () => ultimaPos && Date.now() - ultimaPos.timestamp < 120000 ? ultimaPos : null;
  return new Promise(res => {
    if (ultimaPos && Date.now() - ultimaPos.timestamp < 20000) return res(ultimaPos);
    try { navigator.geolocation.getCurrentPosition(p => { ultimaPos = p; res(p); }, () => res(recente()), { enableHighAccuracy: precisa, timeout: 12000, maximumAge: 30000 }); } catch (e) { res(null); }
  });
}
const distanzaM = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(x)); };
/* i servizi delle mappe a volte non rispondono (poco segnale in montagna): non aspetto all'infinito */
async function jsonEntro(url, opz = {}, ms = 9000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { ...opz, signal: c.signal }); if (!r.ok) throw { codice: "servizio", stato: r.status }; return await r.json(); }
  finally { clearTimeout(t); }
}
const km = m => m < 1000 ? Math.round(m / 10) * 10 + " metri" : (m / 1000).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " km";

async function luogoDi(lat, lon) {
  try {
    const j = await jsonEntro(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=it&lat=${lat}&lon=${lon}`, {}, 8000);
    const a = j.address || {};
    const posto = a.road || a.path || a.footway || a.hamlet || a.locality || "";
    const paese = a.village || a.town || a.city || a.municipality || a.hamlet || "";
    return { posto, paese, provincia: a.county || "", regione: a.state || "", completo: j.display_name || "" };
  } catch (e) { return null; }
}
async function altitudine(p) {
  if (p.coords.altitude != null && p.coords.altitudeAccuracy != null && p.coords.altitudeAccuracy < 40) return Math.round(p.coords.altitude);
  try { const j = await jsonEntro(`https://api.open-meteo.com/v1/elevation?latitude=${p.coords.latitude}&longitude=${p.coords.longitude}`, {}, 6000); const e = Math.round(j.elevation?.[0]); if (!isNaN(e)) return e; throw 0; } catch (e) { return p.coords.altitude != null ? Math.round(p.coords.altitude) : null; }
}
async function doveSono() {
  const p = await posizione();
  if (!p) return { dici: "Non riesco a sapere dove sei: controlla che Uriel abbia il permesso di usare la posizione, nelle impostazioni di Safari." };
  const { latitude: la, longitude: lo } = p.coords;
  const [l, alt] = await Promise.all([navigator.onLine ? luogoDi(la, lo) : null, altitudine(p)]);
  const coord = `${la.toFixed(5)}, ${lo.toFixed(5)}`;
  const quota = alt != null && !isNaN(alt) ? `, a circa ${alt} metri di altitudine` : "";
  if (!l) return { dici: `Sei alle coordinate ${coord}${quota}. ` + (navigator.onLine ? "Ora non riesco ad avere il nome del posto: il servizio non risponde." : "Senza internet non so dirti il nome del posto, ma la mappa delle zone già viste funziona."), mostra: coord };
  const dove = [l.posto, l.paese].filter(Boolean).join(", a ") || l.completo.split(",").slice(0, 2).join(",");
  return { dici: `Sei ${l.posto ? "in " : "a "}${dove}${l.provincia ? ", " + l.provincia.replace(/^Provincia (di |del |della )?/i, "provincia di ") : ""}${quota}.`, mostra: l.completo + "\n" + coord + quota };
}

async function sentieriVicini(lat, lon, raggio = 4000) {
  const q = `[out:json][timeout:25];relation["route"="hiking"](around:${raggio},${lat},${lon});out tags center;`;
  const j = await jsonEntro("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) }, 30000);
  return (j.elements || []).map(e => {
    const t = e.tags || {};
    const cai = /\bcai\b|club alpino/i.test((t.operator || "") + " " + (t.network || "") + " " + (t.name || ""));
    const nome = (t.ref ? (cai ? "Sentiero CAI " : "Sentiero ") + t.ref : "") + (t.name ? (t.ref ? ": " : "") + t.name : "") || "Sentiero senza nome";
    const tratto = t.from && t.to ? `da ${t.from} a ${t.to}` : "";
    return { id: e.id, nome, cai, tratto, diff: DIFFICOLTA[(t.cai_scale || "").toUpperCase()] || "", lung: t.distance ? parseFloat(String(t.distance).replace(",", ".")) : null, d: e.center ? distanzaM(lat, lon, e.center.lat, e.center.lon) : 1e9 };
  }).sort((a, b) => (b.cai - a.cai) || (a.d - b.d)).slice(0, 25);
}
async function disegnaSentiero(id) {
  await apriMappa();
  const j = await jsonEntro("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(`[out:json][timeout:25];relation(${id});out geom;`) }, 30000); const rel = j.elements?.[0]; if (!rel) return;
  const linee = (rel.members || []).filter(m => m.type === "way" && m.geometry).map(m => m.geometry.map(g => [g.lat, g.lon]));
  if (disegnoSentiero) disegnoSentiero.remove();
  disegnoSentiero = L.polyline(linee, { color: "#e3342f", weight: 5, opacity: .85 }).addTo(mappa);
  seguo = false; mappa.fitBounds(disegnoSentiero.getBounds(), { padding: [30, 30] });
}
function mostraListaSentieri(lista) {
  const box = $("mp-lista"); box.textContent = ""; box.hidden = false;
  if (!lista.length) { box.textContent = "Nessun sentiero segnato qui intorno nelle mappe di OpenStreetMap."; return; }
  for (const s of lista) {
    const b = document.createElement("button"); b.type = "button"; b.className = "qitem";
    const t = document.createElement("b"); t.textContent = s.nome;
    const i = document.createElement("span"); i.textContent = [s.tratto, s.diff, s.lung ? s.lung.toLocaleString("it-IT") + " km" : "", s.d < 1e9 ? "centro a " + km(s.d) : ""].filter(Boolean).join(" · ");
    b.append(t, i); b.addEventListener("click", () => disegnaSentiero(s.id).catch(() => { $("mp-info").textContent = "Non riesco a scaricare il tracciato."; })); box.appendChild(b);
  }
}
async function cercaSentieri() {
  const p = await posizione(); if (!p) { $("mp-info").textContent = "Posizione non disponibile."; return []; }
  $("mp-info").textContent = "Cerco i sentieri qui intorno…";
  try { const l = await sentieriVicini(p.coords.latitude, p.coords.longitude); mostraListaSentieri(l); aggiornaInfo(p); return l; }
  catch (e) { $("mp-info").textContent = navigator.onLine ? "Il servizio dei sentieri non risponde, riprova tra poco." : "Per cercare i sentieri serve internet."; return null; }
}

function aggiornaInfo(p) {
  const c = p.coords;
  $("mp-info").textContent = `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)} · precisione ${Math.round(c.accuracy)} m` + (c.altitude != null ? ` · quota ${Math.round(c.altitude)} m` : "") +
    (registro ? ` · percorso ${km(registro.dist)}${registro.salita ? ", salita " + Math.round(registro.salita) + " m" : ""}` : "");
}
function nuovaPosizione(p) {
  ultimaPos = p; if (!mappa) return;
  const ll = [p.coords.latitude, p.coords.longitude];
  if (!segnaPos) { segnaPos = L.circleMarker(ll, { radius: 8, color: "#fff", weight: 3, fillColor: "#2a7fff", fillOpacity: 1 }).addTo(mappa); cerchioPos = L.circle(ll, { radius: p.coords.accuracy, color: "#2a7fff", weight: 1, fillOpacity: .12 }).addTo(mappa); }
  else { segnaPos.setLatLng(ll); cerchioPos.setLatLng(ll).setRadius(p.coords.accuracy); }
  if (seguo) mappa.setView(ll, Math.max(mappa.getZoom(), 15));
  if (registro && p.coords.accuracy < 35) {
    const u = registro.punti[registro.punti.length - 1];
    const d = u ? distanzaM(u.lat, u.lon, ll[0], ll[1]) : 99;
    if (d >= 5) {
      if (u) { registro.dist += d; if (p.coords.altitude != null && u.ele != null && p.coords.altitude > u.ele) registro.salita += p.coords.altitude - u.ele; }
      registro.punti.push({ lat: ll[0], lon: ll[1], ele: p.coords.altitude, t: new Date(p.timestamp).toISOString() });
      registro.linea.addLatLng(ll);
    }
  }
  aggiornaInfo(p);
}
function avviaGps() {
  if (idGps != null || !navigator.geolocation) return;
  idGps = navigator.geolocation.watchPosition(nuovaPosizione, e => { $("mp-info").textContent = e.code === 1 ? "Uriel non ha il permesso di usare la posizione: attivalo nelle impostazioni di Safari." : "Cerco il segnale GPS…"; }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
}
function fermaGps() { if (idGps != null && !registro) { navigator.geolocation.clearWatch(idGps); idGps = null; } }

async function apriMappa() {
  mappaBox.hidden = false; document.body.classList.add("in-mappa");
  try { await caricaLeaflet(); } catch (e) { $("mp-info").textContent = "Per aprire la mappa la prima volta serve internet."; return false; }
  if (!mappa) {
    const salvato = (() => { try { return JSON.parse(localStorage.getItem("uriel.mappa") || "{}"); } catch (e) { return {}; } })();
    mappa = L.map("mp-mappa", { zoomControl: false, attributionControl: true }).setView(salvato.c || [44.49, 11.34], salvato.z || 13);
    L.control.zoom({ position: "bottomright" }).addTo(mappa);
    L.control.scale({ imperial: false, position: "bottomleft" }).addTo(mappa);
    const sel = $("mp-strato"); sel.textContent = "";
    for (const [k, v] of Object.entries(STRATI)) { const o = document.createElement("option"); o.value = k; o.textContent = v.nome; sel.appendChild(o); }
    const usa = k => { if (stratoBase) stratoBase.remove(); const s = STRATI[k] || STRATI.topo; stratoBase = L.tileLayer(s.url, { maxZoom: s.max, attribution: s.attr, crossOrigin: true }).addTo(mappa); stratoBase.bringToBack(); try { localStorage.setItem("uriel.strato", k); } catch (e) {} };
    let k0 = "topo"; try { k0 = localStorage.getItem("uriel.strato") || "topo"; } catch (e) {}
    sel.value = k0; usa(k0); sel.addEventListener("change", () => usa(sel.value));
    stratoSentieri = L.tileLayer(SENTIERI_URL, { maxZoom: 18, opacity: .85, crossOrigin: true, attribution: 'Sentieri © <a href="https://hiking.waymarkedtrails.org">Waymarked Trails</a>' });
    const ck = $("mp-sentieri"); ck.checked = true; stratoSentieri.addTo(mappa);
    ck.addEventListener("change", () => ck.checked ? stratoSentieri.addTo(mappa) : stratoSentieri.remove());
    mappa.on("dragstart", () => { seguo = false; });
    mappa.on("moveend", () => { try { const c = mappa.getCenter(); localStorage.setItem("uriel.mappa", JSON.stringify({ c: [c.lat, c.lng], z: mappa.getZoom() })); } catch (e) {} });
  }
  setTimeout(() => mappa.invalidateSize(), 50);
  avviaGps(); if (ultimaPos) nuovaPosizione(ultimaPos);
  return true;
}
function chiudiMappa() { mappaBox.hidden = true; document.body.classList.remove("in-mappa"); fermaGps(); }
function gpx(r) {
  const esc = s => s.replace(/[<&>]/g, c => ({ "<": "&lt;", "&": "&amp;", ">": "&gt;" })[c]);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Uriel" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${esc(r.nome)}</name><trkseg>\n` +
    r.punti.map(p => `<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">${p.ele != null ? `<ele>${p.ele.toFixed(1)}</ele>` : ""}<time>${p.t}</time></trkpt>`).join("\n") + `\n</trkseg></trk>\n</gpx>\n`;
}
async function registra(on) {
  if (on && !registro) {
    if (!(await apriMappa())) return "Per registrare il percorso devo prima aprire la mappa, e la prima volta serve internet.";
    registro = { nome: "Percorso del " + new Date().toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }), punti: [], dist: 0, salita: 0, inizio: Date.now(), linea: L.polyline([], { color: "#ff9800", weight: 5 }).addTo(mappa) };
    $("mp-reg").textContent = "■ Ferma"; $("mp-reg").classList.add("rec");
    return "Ho iniziato a registrare il percorso. Tieni Uriel aperto: quando hai finito dimmi, ferma la registrazione.";
  }
  if (!on && registro) {
    const r = registro; registro = null; $("mp-reg").textContent = "● Registra"; $("mp-reg").classList.remove("rec");
    const min = Math.round((Date.now() - r.inizio) / 60000);
    /* se la mappa è già chiusa spengo anche il GPS, che restava acceso solo per la registrazione */
    if (mappaBox.hidden) fermaGps();
    if (r.punti.length < 2) { r.linea.remove(); return "Ho fermato la registrazione, ma non ho raccolto abbastanza punti."; }
    const testoGpx = gpx(r);
    const doc = { id: nuovoId(), tipo: "idea", titolo: r.nome, testo: `${r.nome}: ${km(r.dist)} in ${min} minuti${r.salita ? ", dislivello in salita " + Math.round(r.salita) + " metri" : ""}.`, gpx: testoGpx, data: Date.now() };
    quaderno.unshift(doc); salvaQuaderno();
    $("mp-info").textContent = doc.testo + " Il file GPX è nel Quaderno.";
    return `Registrazione fermata: ${km(r.dist)} in ${min} minuti${r.salita ? ", con " + Math.round(r.salita) + " metri di salita" : ""}. L'ho salvata nel quaderno, con il file GPX.`;
  }
  return registro ? "Sto già registrando il percorso." : "Non stavo registrando nessun percorso.";
}
function naviga(dest, aPiedi) {
  const u = "https://maps.apple.com/?daddr=" + encodeURIComponent(dest) + "&dirflg=" + (aPiedi ? "w" : "d");
  window.open(u, "_blank");
}

/* "dove sono?" sì, ma "dove sono le Dolomiti?" o "dove siamo rimasti?" sono altre domande */
const RX_DOVE = /\b(dove (sono|mi trovo|siamo|ci troviamo)|la mia posizione|che posto è questo|in che (paese|comune|zona|posto) (sono|siamo)|a che (altezza|altitudine|quota) (sono|siamo))(?=\s*(?:$|[?.!,;]|(?:io|noi|adesso|ora|qui|qua|e|esattamente|precisamente|di preciso|con precisione|in questo momento|finit[oiae]|capitat[oiae]|uriel)(?![\wÀ-ü])))/i;
const RX_MAPPA = /\b(apri|mostra\w*|fammi vedere|vedere|voglio) (la )?(mappa|cartina|carta topografica)\b|^\s*(la )?mappa\s*[.!]?\s*$/i;
const RX_SENTIERI = /\b(sentier\w*|trekking|escursion\w*|percors\w* (a piedi|di montagna|escursionistic\w*)|cai)\b/i;
const RX_NAVIGA = /\b(?:portami|accompagnami|come (?:arrivo|ci arrivo|si arriva|vado)|naviga(?:zione)?|indicazioni(?: stradali)?|strada) (?:per |verso |fino |a |ad |al |alla |allo |all'|ai |alle |in )+(.+?)[?.!]*$/i;
/* "come vado a dormire prima?", "come arrivo a fine mese?", "la strada per la serenità" non sono posti */
const RX_NON_POSTO = /^(?:(?:la|il|lo|l'|una|un)\s*)?(?:fine (?:mese|anno|giornata|settimana)|felicità|serenità|pace|pace interiore|successo|amore|libertà|guarigione|verità|illuminazione|conclusione|soluzione|perfezione)$/;
const eUnPosto = (testo, dest) => !!dest && !RX_NON_POSTO.test(dest) &&
  !(/^(?!mare\b)[a-zà-ü]+(?:are|ere|ire|arre|orre|urre|ar[mtscv]i|er[mtscv]i|ir[mtscv]i|[aei]rl[aoei])(?![\wÀ-ü])/.test(dest) && /(?:^|\s)(?:per|a|ad)\s+$/i.test(testo.slice(0, testo.lastIndexOf(dest))));
/* "che sentieri ci sono a Cortina?" non riguarda il posto dove sei: risponde il cervello */
const RX_ALTROVE = /\b(?:[Aa]d?|[Ii]n|[Nn]e(?:l|lla|lle|i|gli)|[Ss]u(?:l|lla|lle|i|gli)?|[Aa](?:l|lla|lle|i|gli)|[Dd]i|[Dd]e(?:l|lla|lle|i|gli)|[Vv]erso|[Pp]resso)\s+[A-ZÀ-Ü][a-zà-ü]|\b(?:all|sull|nell|dell)'[A-ZÀ-Ü][a-zà-ü]|\sad?\s+(?!(?:piedi|me|noi|casa|cavallo|quest\w*)(?![\wÀ-ü]))[a-zà-ü]{3,}/;
const RX_PROPRIO_QUI = /\b(qui|qua|nei dintorni|in zona|da queste parti|intorno a (?:me|noi)|vicino a (?:me|noi|casa))\b/i;
const RX_REGISTRA = /\b(registra|inizia a registrare|avvia la registrazione|traccia) (il |la |un |una )?(percorso|giro|camminata|escursione|traccia)\b/i;
const RX_FERMA_REG = /\b(ferma|stop|termina|smetti|finisci)\b[^.]{0,25}\b(registra\w*|percorso|traccia)\b/i;
const RX_QUI = /\b(qui|qua|vicino|nei dintorni|in zona|da queste parti|intorno a me)\b/i;

/* comandi a voce per mappe e GPS; null se la domanda è un'altra */
async function mappeVoce(testo) {
  if (RX_MANUALE.test(testo)) { const resto = testo.replace(RX_MANUALE, "").replace(/^\s*(di|della|del|su|sul|sulla|per)?\s*(sopravvivenza|emergenz\w*|primo soccorso)?\s*(su|sul|sulla|per)?\s*/i, "").trim(); apriManuali(resto.length > 2 ? resto : ""); return { dici: "Ecco i manuali. Funzionano anche senza internet." + (resto.length > 2 ? " Ho cercato: " + resto + "." : "") }; }
  if (RX_FERMA_REG.test(testo)) return { dici: await registra(false) };
  if (RX_REGISTRA.test(testo)) return { dici: await registra(true) };
  const nav = testo.match(RX_NAVIGA);
  if (nav && !RX_SENTIERI.test(testo)) { const dest = nav[1].replace(/\b(in macchina|a piedi|per favore)\b/gi, "").trim(); if (eUnPosto(testo, nav[1])) { naviga(dest, /a piedi/i.test(testo)); return { dici: `Apro Mappe con il percorso per ${dest}.` }; } }
  if (RX_DOVE.test(testo)) { const r = await doveSono(); return r; }
  if (RX_SENTIERI.test(testo) && !RX_METEO.test(testo) && !(RX_ALTROVE.test(testo) && !RX_PROPRIO_QUI.test(testo)) && (RX_QUI.test(testo) || /\b(mostra\w*|quali|ci sono|cerca|trova|mappa)\b/i.test(testo))) {
    if (!(await apriMappa())) return { dici: "Per i sentieri serve internet, almeno la prima volta." };
    const l = await cercaSentieri();
    if (l == null) return { dici: navigator.onLine ? "Il servizio dei sentieri non risponde in questo momento. Sulla mappa vedi comunque i sentieri segnati in rosso." : "Senza internet non posso cercare i sentieri, ma sulla mappa vedi quelli delle zone già scaricate." };
    if (!l.length) return { dici: "Qui intorno non trovo sentieri segnati. Sulla mappa puoi spostarti per vedere le zone vicine." };
    const cai = l.filter(s => s.cai).length;
    const primi = l.slice(0, 3).map(s => s.nome + (s.diff ? ", " + s.diff : "")).join("; ");
    return { dici: `Qui intorno ci sono ${l.length === 1 ? "un sentiero" : l.length + " sentieri"}${cai ? ", " + cai + " del CAI" : ""}. I più vicini: ${primi}. Li trovi sulla mappa: tocca un sentiero per vederne il tracciato.` };
  }
  if (RX_MAPPA.test(testo)) { await apriMappa(); return { dici: "Ecco la mappa. Il punto blu sei tu; i sentieri segnati sono in rosso." }; }
  return null;
}
/* per le domande su "qui vicino" do al cervello la posizione attuale */
async function contestoPosizione(testo) {
  if (!RX_QUI.test(testo) && !/\b(dove|posizione|zona)\b/i.test(testo)) return "";
  const p = await posizione(false); if (!p) return "";
  const l = navigator.onLine ? await luogoDi(p.coords.latitude, p.coords.longitude) : null;
  return `POSIZIONE ATTUALE DI CHRISTIAN (dal GPS del telefono): ${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}${l ? " – " + l.completo : ""}.`;
}
$("mappa-btn").addEventListener("click", () => { zittisci(); apriMappa(); });
$("mp-chiudi").addEventListener("click", chiudiMappa);
$("mp-qui").addEventListener("click", async () => { seguo = true; const p = await posizione(); if (p && mappa) { nuovaPosizione(p); mappa.setView([p.coords.latitude, p.coords.longitude], Math.max(mappa.getZoom(), 15)); } });
$("mp-cerca").addEventListener("click", cercaSentieri);
$("mp-reg").addEventListener("click", async () => { $("mp-info").textContent = await registra(!registro); });

/* =====================================================================
   MANUALI OFFLINE: sopravvivenza, emergenze, primo soccorso.
   Funzionano senza internet e anche senza cervello scaricato.
   ===================================================================== */
const mpanel = $("mpanel");
function cercaManuale(q) {
  const qs = [...new Set(parole(q))]; if (!qs.length) return [];
  const sim = simili;
  return sezioni.map(s => { let sc = 0; for (const w of qs) sc += (s.t.some(x => sim(x, w)) ? 4 : 0) + Math.min(s.b.filter(x => sim(x, w)).length, 3); return { s, sc }; })
    .filter(x => x.sc >= 3).sort((a, b) => b.sc - a.sc).slice(0, 12).map(x => x.s);
}
function vociManuale(lista, dove) {
  for (const s of lista) {
    const b = document.createElement("button"); b.type = "button"; b.className = "qitem";
    const t = document.createElement("b"); t.textContent = s.titolo; const i = document.createElement("span"); i.textContent = s.modulo;
    b.append(t, i); b.addEventListener("click", () => apriSezione(s)); dove.appendChild(b);
  }
}
function apriManuali(filtro) {
  zittisci(); chiudiQuaderno(); mpanel.classList.add("open");
  const box = $("mlista"); box.textContent = ""; $("mvista").hidden = true; box.hidden = false;
  const cerca = $("mcerca"); if (filtro != null) cerca.value = filtro;
  const q = cerca.value.trim();
  if (q) { const r = cercaManuale(q); if (!r.length) { const p = document.createElement("p"); p.className = "note"; p.textContent = "Nessuna sezione trovata. Prova con altre parole: acqua, fuoco, terremoto, ferita…"; box.appendChild(p); } vociManuale(r, box); return; }
  const moduli = [...new Set(sezioni.map(s => s.modulo))].filter(m => !/Guida di Uriel/.test(m));
  for (const m of moduli) {
    const d = document.createElement("details"); const sm = document.createElement("summary");
    const el = sezioni.filter(s => s.modulo === m); sm.textContent = `${m} (${el.length})`; d.appendChild(sm); vociManuale(el, d); box.appendChild(d);
  }
  const n = document.createElement("p"); n.className = "note"; n.textContent = "In pericolo chiama prima il 112. Queste pagine funzionano anche senza internet."; box.appendChild(n);
}
function apriSezione(s) {
  const v = $("mvista"); $("mlista").hidden = true; v.hidden = false; v.textContent = "";
  const ind = bottone("‹ Indietro", () => apriManuali()); ind.classList.add("qback");
  const h = document.createElement("h3"); h.className = "mtit"; h.textContent = s.titolo;
  const m = document.createElement("p"); m.className = "note"; m.textContent = s.modulo;
  const t = document.createElement("p"); t.className = "mtesto"; t.textContent = s.testo;
  const r = document.createElement("div"); r.className = "row";
  r.append(bottone("Leggimelo", () => { zittisci(); for (const f of frasi(s.titolo + ". " + s.testo)) diciFrase(f); }, "pri"), bottone("Ferma", zittisci));
  v.append(ind, h, m, t, r);
}
function chiudiManuali() { mpanel.classList.remove("open"); }
/* risposta senza cervello: legge la sezione più adatta */
function mostraSezioneVoce(s, testo) {
  said.textContent = "Tu: " + testo; reply.textContent = s.titolo + "\n\n" + s.testo; src.textContent = "Fonte: " + s.modulo + " · " + s.titolo;
  if (cfg.speak) { primeVoce(); go("speak", ""); for (const f of frasi("Dal manuale: " + s.titolo + ". " + s.testo)) diciFrase(f); attendiVoce().then(() => go("idle", "")); }
}
const RX_MANUALE = /\b(apri|mostra\w*|fammi vedere|leggi\w*|consulta) (il |i )?(manual\w*|guida di sopravvivenza|prontuario)\b/i;
$("man-btn").addEventListener("click", () => apriManuali(""));
$("man-setup").addEventListener("click", () => apriManuali(""));
$("mclose").addEventListener("click", chiudiManuali);
mpanel.addEventListener("click", e => { if (e.target === mpanel) chiudiManuali(); });
$("mcerca").addEventListener("input", () => apriManuali());

/* =====================================================================
   YOUTUBE: cercare video, guardarli dentro Uriel e farli riassumere a Gemini.
   ===================================================================== */
const ypanel = $("ypanel");
let ytRisultati = [], ytCorrente = null, ytChiaveRotta = false;
const RX_YT_URL = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/i;
const RX_YT_CERCA = /\b(?:cerca|cercami|trova|trovami|fammi vedere|voglio vedere|mostrami|metti|mettimi|guarda)\b[^.]{0,30}\b(?:su youtube|in youtube|un video|dei video|qualche video|video)\b|\byoutube\b/i;
const RX_YT_SPIEGA = /\b(riassumi|riassunto|di cosa parla|cosa dice|che dice|spiegami|raccontami|cosa succede|domand\w*)\b[^.]{0,30}\b(video|filmato)\b/i;
const RX_YT_METTI = /\b(?:metti|fai partire|guarda|apri|riproduci|mostra|fammi vedere)\b[^.]{0,15}\b(primo|secondo|terzo|quarto|quinto|sesto|ultimo|1|2|3|4|5|6)\b/i;
const ORDINALI = { primo: 0, secondo: 1, terzo: 2, quarto: 3, quinto: 4, sesto: 5, 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5 };
const htmlTesto = t => { const d = document.createElement("textarea"); d.innerHTML = t; return d.value; };

/* controlla che un video esista davvero: la miniatura di un video inesistente è un riquadro grigio di 120 pixel */
function videoEsiste(id) {
  return new Promise(res => { const i = new Image(); const t = setTimeout(() => res(false), 6000); i.onload = () => { clearTimeout(t); res(i.naturalWidth > 120); }; i.onerror = () => { clearTimeout(t); res(false); }; i.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`; });
}
async function cercaYouTube(q) {
  const chiavi = [cfg.ytkey, ytChiaveRotta ? "" : cfg.gkey].filter(Boolean);
  for (const k of chiavi) {
    try {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&relevanceLanguage=it&safeSearch=moderate&q=${encodeURIComponent(q)}&key=${encodeURIComponent(k)}`);
      if (!r.ok) { if (k === cfg.gkey) ytChiaveRotta = true; continue; }
      const j = await r.json();
      return (j.items || []).map(x => ({ id: x.id.videoId, titolo: htmlTesto(x.snippet.title), canale: htmlTesto(x.snippet.channelTitle), data: (x.snippet.publishedAt || "").slice(0, 4) })).filter(x => x.id);
    } catch (e) {}
  }
  /* senza chiave YouTube: chiedo a Gemini con la ricerca Google e verifico ogni video */
  if (!usaGemini()) return null;
  const g = await chiediGemini("Trova video su YouTube. Usa la ricerca Google. Rispondi SOLO con un elenco di massimo 8 video realmente esistenti, uno per riga, nel formato: https://www.youtube.com/watch?v=ID | titolo | canale. Non inventare indirizzi.", [{ role: "user", content: "Video su YouTube per: " + q }], () => {}, undefined, 1200, true);
  const visti = new Set(), cand = [];
  for (const riga of g.testo.split("\n")) {
    const m = riga.match(RX_YT_URL); if (!m || visti.has(m[1])) continue; visti.add(m[1]);
    const pezzi = riga.split("|").map(x => x.replace(/[*_\[\]()]/g, "").trim());
    cand.push({ id: m[1], titolo: pezzi[1] || "Video", canale: pezzi[2] || "" });
  }
  const ok = await Promise.all(cand.map(c => videoEsiste(c.id)));
  return cand.filter((c, i) => ok[i]);
}
function apriYouTube() { zittisci(); ypanel.classList.add("open"); }
function chiudiYouTube() { ypanel.classList.remove("open"); $("yplayer").hidden = true; $("yplayer").textContent = ""; }
function mostraRisultati(lista) {
  const box = $("ylista"); box.textContent = "";
  lista.forEach((v, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "yvideo";
    const im = document.createElement("img"); im.alt = ""; im.loading = "lazy"; im.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
    const d = document.createElement("div"); const t = document.createElement("b"); t.textContent = (i + 1) + ". " + v.titolo;
    const c = document.createElement("span"); c.textContent = [v.canale, v.data].filter(Boolean).join(" · ");
    d.append(t, c); b.append(im, d); b.addEventListener("click", () => riproduci(v)); box.appendChild(b);
  });
}
function riproduci(v) {
  ytCorrente = v; apriYouTube();
  const p = $("yplayer"); p.hidden = false; p.textContent = "";
  const f = document.createElement("iframe");
  f.src = `https://www.youtube-nocookie.com/embed/${v.id}?playsinline=1&autoplay=1&rel=0`;
  f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true; f.title = v.titolo;
  const r = document.createElement("div"); r.className = "row";
  r.append(bottone("Riassumilo", () => spiegaVideo(v, "").then(x => { $("ynote").textContent = x.mostra || x.dici; if (cfg.speak) { zittisci(); for (const s of frasi(x.dici)) diciFrase(s); } }).catch(() => { $("ynote").textContent = "Non riesco a collegarmi."; }), "pri"),
    bottone("Apri in YouTube", () => window.open("https://www.youtube.com/watch?v=" + v.id, "_blank")));
  p.append(f, r); $("ynote").textContent = v.titolo;
}
/* Gemini guarda il video (solo video pubblici) e risponde */
async function spiegaVideo(v, domanda) {
  if (!usaGemini()) return { dici: "Per capire un video mi serve internet con la chiave di Gemini." };
  $("ynote").textContent = "Uriel guarda il video…"; status.textContent = "Uriel guarda il video…";
  const richiesta = (domanda && !/^\s*(riassumi|riassunto)/i.test(domanda) ? "Domanda di Christian sul video: " + domanda + "\n\n" : "") +
    "Rispondi in italiano. Prima riga 'IN BREVE:' con due o tre frasi da ascoltare a voce. Poi un riassunto ordinato del video: di cosa parla, i punti principali con i minuti più importanti, cosa se ne può ricavare, e se ci sono informazioni dubbie o non verificate dillo.";
  let ultimo = "altro";
  for (const modello of GEMINI_MODELLI) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modello}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.gkey },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: richiesta }, { file_data: { file_uri: "https://www.youtube.com/watch?v=" + v.id } }] }], generationConfig: { maxOutputTokens: 2000, temperature: 0.4 } }) });
    if (!r.ok) { ultimo = r.status === 429 ? "limite" : "altro"; continue; }
    const j = await r.json(); const testo = (j.candidates?.[0]?.content?.parts || []).map(x => x.text || "").join("").trim();
    if (!testo) continue;
    const [breve, tutto] = inBreve(pulisciDoc(testo));
    const doc = { id: nuovoId(), tipo: "idea", titolo: "Video: " + (v.titolo || v.id), testo: tutto + "\n\nhttps://www.youtube.com/watch?v=" + v.id, data: Date.now() };
    quaderno.unshift(doc); salvaQuaderno(); ultimoScritto = doc; $("ynote").textContent = tutto;
    return { dici: breve + " Il riassunto completo è nel quaderno, tra le idee.", mostra: tutto };
  }
  $("ynote").textContent = "";
  return { dici: ultimo === "limite" ? "Ho finito per oggi i video gratuiti di Gemini. Riprova domani." : "Non riesco a guardare questo video: forse è privato, non in elenco o troppo lungo." };
}
async function cercaEMostra(q) {
  apriYouTube(); $("ycerca").value = q; $("ynote").textContent = "Cerco su YouTube…"; $("ylista").textContent = "";
  let l = null; try { l = await cercaYouTube(q); } catch (e) {}
  if (!l || !l.length) {
    $("ynote").textContent = "Non riesco a cercare qui dentro: apro la ricerca nell'app di YouTube.";
    window.open("https://www.youtube.com/results?search_query=" + encodeURIComponent(q), "_blank"); return [];
  }
  ytRisultati = l; mostraRisultati(l); $("ynote").textContent = `${l.length} video per: ${q}`; return l;
}
async function youtubeVoce(testo) {
  const url = testo.match(RX_YT_URL);
  if (url) { const v = { id: url[1], titolo: "" }; riproduci(v); return spiegaVideo(v, testo.replace(RX_YT_URL, "").replace(/https?:\/\/\S+/g, "").trim()); }
  if (ytCorrente && RX_YT_SPIEGA.test(testo)) return spiegaVideo(ytCorrente, testo);
  const metti = testo.match(RX_YT_METTI);
  if (metti && ytRisultati.length && /\b(video|primo|secondo|terzo|quarto|quinto|sesto|ultimo)\b/i.test(testo)) {
    const i = metti[1] === "ultimo" ? ytRisultati.length - 1 : ORDINALI[metti[1]]; const v = ytRisultati[i];
    if (v) { riproduci(v); return { dici: `Metto: ${v.titolo}. Guardalo solo quando sei fermo.` }; }
  }
  if (RX_YT_CERCA.test(testo) && !/\b(libro|capitolo|mail)\b/i.test(testo)) {
    const q = testo.replace(/\b(cerca(mi)?|trova(mi)?|fammi vedere|voglio vedere|mostrami|metti(mi)?|guarda|su youtube|in youtube|youtube|un video|dei video|qualche video|video|per favore|di|su|sul|sulla|sui|che parla(no)?|il|lo|la|gli|le|un|una|uno|questo|quel|quello|mi|me)\b/gi, " ").replace(/\s+/g, " ").replace(/^[\s,.:]+|[\s?.!]+$/g, "").trim();
    if (q.length < 2) { apriYouTube(); return { dici: "Cosa vuoi cercare su YouTube?" }; }
    const l = await cercaEMostra(q);
    if (!l.length) return { dici: "Ho aperto la ricerca nell'app di YouTube." };
    attesaSi = { azione: "video" };
    return { dici: `Ho trovato ${l.length} video. I primi: ${l.slice(0, 3).map((v, i) => (i + 1) + ", " + v.titolo).join("; ")}. Vuoi che metta il primo, o che te lo riassuma?` };
  }
  return null;
}
$("yclose").addEventListener("click", chiudiYouTube);
ypanel.addEventListener("click", e => { if (e.target === ypanel) chiudiYouTube(); });
$("yform").addEventListener("submit", e => { e.preventDefault(); const q = $("ycerca").value.trim(); if (q) cercaEMostra(q); });

/* ---------- scheda "Il mio mazzo" ---------- */
const tpanel = $("tpanel");
function apriMazzo(filtro) {
  zittisci(); chiudiManuali(); chiudiQuaderno(); tpanel.classList.add("open");
  const box = $("tlista"); box.textContent = ""; box.hidden = false; $("tvista").hidden = true;
  const cerca = $("tcerca"); if (filtro != null) cerca.value = filtro;
  const q = normCarta(cerca.value || "");
  const fatte = MAZZO.filter((_, i) => defCarta(i)).length;
  $("tinfo").textContent = fatte === 78 ? "Le 78 carte del libretto dei Tarocchi Alchemici: nomi e significati sono quelli che Uriel usa nelle letture." : `${fatte} carte su 78 hanno già il significato del tuo mazzo. Le altre Uriel le legge con il significato tradizionale.`;
  MAZZO.forEach((_, i) => {
    const nome = nomeCarta(i); if (q && !normCarta(nome).includes(q) && !normCarta(MAZZO[i]).includes(q)) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "qitem tcarta";
    const t = document.createElement("b"); t.textContent = (i < 22 ? ROMANI[i] + " · " : "") + nome;
    const x = document.createElement("span"); x.textContent = defCarta(i) ? "significato del tuo mazzo ✓" : "significato tradizionale";
    b.append(t, x); b.addEventListener("click", () => apriCartaMazzo(i)); box.appendChild(b);
  });
}
async function apriCartaMazzo(i) {
  const v = $("tvista"); $("tlista").hidden = true; v.hidden = false; v.textContent = "";
  const ind = bottone("‹ Tutte le carte", () => apriMazzo()); ind.classList.add("qback");
  const fotoBox = document.createElement("div"); fotoBox.className = "tfoto";
  const mostraFoto = async () => { fotoBox.textContent = ""; const t = tessera(i, nomeCarta(i)); fotoBox.appendChild(t); const u = await fotoCarta(i); if (u) { const im = document.createElement("img"); im.alt = nomeCarta(i); im.onload = () => t.replaceWith(im); im.src = u; } };
  await mostraFoto();
  const lab1 = document.createElement("label"); lab1.textContent = "Nome nel tuo mazzo";
  const nome = document.createElement("input"); nome.className = "qtit"; nome.value = nomeCarta(i); nome.placeholder = MAZZO[i];
  nome.addEventListener("input", () => { mioMazzo[i] = { ...(mioMazzo[i] || {}), nome: nome.value.trim() }; salvaMazzo(); });
  const lab2 = document.createElement("label"); lab2.textContent = "Significato nel tuo mazzo (Uriel lo usa nelle letture)";
  const ta = editor(defCarta(i), val => { mioMazzo[i] = { ...(mioMazzo[i] || {}), testo: val.trim() }; salvaMazzo(); }, true);
  ta.placeholder = "Simboli, glifi, lettera ebraica, frequenza, chiave meditativa, significato dritto e rovesciato…";
  const file = document.createElement("input"); file.type = "file"; file.accept = "image/*"; file.setAttribute("capture", "environment"); file.hidden = true;
  file.addEventListener("change", async () => { if (file.files[0]) { $("tinfo").textContent = "Salvo la foto…"; try { await salvaFoto(i, file.files[0]); $("tinfo").textContent = "Foto salvata."; } catch (e) { $("tinfo").textContent = "Non riesco a salvare la foto."; } mostraFoto(); } });
  const r = document.createElement("div"); r.className = "row";
  r.append(bottone("Usa una mia foto", () => file.click()), bottone("Leggimela", () => { zittisci(); for (const f of frasi(nomeCarta(i) + ". " + (defCarta(i) || "Questa carta non ha ancora il significato del tuo mazzo."))) diciFrase(f); }));
  v.append(ind, fotoBox, lab1, nome, lab2, ta, r, file);
}
function chiudiMazzo() { tpanel.classList.remove("open"); }
$("tclose").addEventListener("click", chiudiMazzo);
tpanel.addEventListener("click", e => { if (e.target === tpanel) chiudiMazzo(); });
$("tcerca").addEventListener("input", () => apriMazzo());
$("mazzo-btn").addEventListener("click", () => apriMazzo(""));

/* comandi a voce: insegnare a Uriel le carte del proprio mazzo */
const RX_APRI_MAZZO = /\b(apri|mostra\w*|fammi vedere)\b[^.]{0,10}\b(il )?mio mazzo\b/i;
const RX_CARTA_SIGNIFICA = /^(?:.*?\b)?(?:la carta|l'arcano|la|il|lo|l')\s*(.+?)\s+nel mio mazzo\s+(?:significa|rappresenta|indica|vuol dire|è)\s*[:,]?\s*(.+)$/i;
const RX_CARTA_SI_CHIAMA = /\bnel mio mazzo\s+(?:la carta\s+|l'arcano\s+)?(.+?)\s+si chiama\s+(.+?)[.!]?$/i;
async function mazzoVoce(testo) {
  if (RX_APRI_MAZZO.test(testo)) { apriMazzo(""); return { dici: "Ecco il tuo mazzo. Tocca una carta per scriverne il significato o fotografarla." }; }
  let m = testo.match(RX_CARTA_SI_CHIAMA);
  if (m) { const i = indiceCarta(m[1]); if (i < 0) return { dici: `Non trovo la carta ${m[1]}. Dimmi il suo nome tradizionale, per esempio la Papessa o il Tre di Coppe.` };
    const nuovo = m[2].trim().replace(/^./, x => x.toUpperCase()); mioMazzo[i] = { ...(mioMazzo[i] || {}), nome: nuovo }; salvaMazzo(); return { dici: `Fatto: nel tuo mazzo ${MAZZO[i]} si chiama ${nuovo}.` }; }
  m = testo.match(RX_CARTA_SIGNIFICA);
  if (m) { const i = indiceCarta(m[1]); if (i < 0) return { dici: `Non trovo la carta ${m[1]}. Dimmi il suo nome tradizionale.` };
    const prima = mioMazzo[i] && mioMazzo[i].testo ? mioMazzo[i].testo + " " : "";
    mioMazzo[i] = { ...(mioMazzo[i] || {}), testo: (prima + m[2].trim()).trim() }; salvaMazzo();
    return { dici: `Ho salvato il significato di ${nomeCarta(i)} nel tuo mazzo. Lo userò nelle letture.` }; }
  return null;
}

$("quad").addEventListener("click", apriQuaderno); $("qclose").addEventListener("click", chiudiQuaderno);
qpanel.addEventListener("click", e => { if (e.target === qpanel) chiudiQuaderno(); });

/* tempi nel registro (Impostazioni): quanto ci mettono il cervello e la voce, per capire dove si perde tempo */
let tDomanda = 0, primaVoceDetta = false;
const secDa = t => ((Date.now() - t) / 1000).toFixed(1) + "s";
async function chiedi(testo) {
  /* la tastiera dell'iPhone scrive l'apostrofo curvo (’): i comandi riconoscono quello dritto */
  testo = (testo || "").replace(/[’‘]/g, "'").trim();
  if (!testo || busy) return;
  if (!pronto()) {
    /* senza cervello (né Gemini né modello scaricato), per esempio in montagna senza rete:
       prima i comandi che funzionano da soli nel telefono (dove sono, mappa, registra, manuali, idee, numerologia, mazzo),
       poi la lettura diretta dei manuali offline */
    busy = true; send.disabled = true; zittisci();
    let q = null;
    try {
      q = numerologiaVoce(testo) || await mazzoVoce(testo) ||
        ((RX_IDEA.test(testo) || RX_LEGGI.test(testo) || (attesaSi && attesaSi.azione === "idea")) ? await scrittura(testo, false) : null) ||
        await mappeVoce(testo);
    } catch (e) { console.warn("Comando senza cervello non riuscito", e); q = null; }
    if (q) {
      said.textContent = "Tu: " + testo; reply.textContent = q.mostra || q.dici; src.textContent = "";
      if (cfg.speak) { primeVoce(); go("speak", ""); for (const f of frasi(q.dici)) diciFrase(f); }
      if (q.dopo) q.dopo();
      if (q.apri) q.apri();
      hist.push({ role: "user", content: testo }, { role: "assistant", content: q.dici }); salvaStoria();
      await fineTurno(); return;
    }
    busy = false; send.disabled = false;
    const man = cercaLocale(testo).filter(s0 => s0.carta == null || carteNelTesto(testo).length > 0);
    if (man.length) { mostraSezioneVoce(man[0], testo); return; }
    if (!navigator.onLine) {
      said.textContent = "Tu: " + testo; src.textContent = "";
      reply.textContent = "Senza internet e senza il cervello scaricato nel telefono non so rispondere a questa domanda. Posso aprirti i manuali, dirti dove sei, mostrarti la mappa o annotare un'idea.";
      if (cfg.speak) { primeVoce(); diciFrase(reply.textContent); }
      return;
    }
    apriSetup(); return;
  }
  const online = usaGemini();
  busy = true; send.disabled = true; zittisci(); tDomanda = Date.now(); primaVoceDetta = false;
  said.textContent = "Tu: " + testo; reply.textContent = ""; src.textContent = "";
  const carteDiPrima = boxCarte && !boxCarte.hidden;
  go("think", "Uriel ci pensa…");
  /* idee, mail e libri: li gestisce il Quaderno */
  try {
    const q = numerologiaVoce(testo) || await traduttoreVoce(testo, online) || await mazzoVoce(testo) || await scrittura(testo, online) || await youtubeVoce(testo) || await mappeVoce(testo);
    if (q) {
      reply.textContent = q.mostra || q.dici;
      if (cfg.speak) { go("speak", ""); for (const f of frasi(q.dici)) diciFrase(f); }
      if (q.dopo) q.dopo();
      if (q.apri) q.apri();
      hist.push({ role: "user", content: testo }, { role: "assistant", content: q.dici }); salvaStoria();
      await fineTurno(); return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") { await fineTurno(); return; }
    console.error(e);
    reply.textContent = e && e.codice === "limite" ? "Per oggi Google mi ha dato tutte le risposte gratuite. Domani si ricaricano da sole." : "Non sono riuscito a scrivere il testo. Riprova tra un momento.";
    if (cfg.speak) diciFrase(reply.textContent);
    await fineTurno(); return;
  }

  let extra = "", fonti = [];
  /* le schede del mazzo entrano solo se si nomina una carta: in una lettura ci sono già quelle estratte,
     e schede di altre carte confonderebbero Uriel */
  const nominaCarte = carteNelTesto(testo).length > 0 && !lettura(testo);
  const loc = cercaLocale(testo).filter(s0 => s0.carta == null || nominaCarte);
  if (loc.length) { extra += "CONOSCENZE DAL TUO ARCHIVIO (usale se pertinenti):\n" + loc.map(s => "[" + s.modulo + " · " + s.titolo + "]\n" + s.testo.slice(0, 1400)).join("\n\n"); fonti.push(...loc.map(s => s.modulo + " · " + s.titolo)); }
  /* con il cervello del telefono cerchiamo noi per lui a ogni domanda; Gemini cerca già da solo con Google */
  const serveRete = RX_CERCA.test(testo) || RX_METEO.test(testo) || RX_NOTIZIE.test(testo) || (online && RX_ESTERO.test(testo)) || (!online && RX_DOMANDA.test(testo));
  if (cfg.web && navigator.onLine && serveRete) {
    status.textContent = "Cerco online…";
    const w = await cercaOnline(testo);
    if (w) { extra += (extra ? "\n\n" : "") + "RISULTATI DELLA RICERCA ONLINE (riassumili con parole tue):\n" + w.testo; fonti.push(w.fonte); }
    else if (!online && RX_CERCA.test(testo)) extra += (extra ? "\n\n" : "") + "La ricerca online non ha trovato nulla: dillo con sincerità e chiedi di riformulare.";
    status.textContent = "Uriel ci pensa…";
  } else if (RX_CERCA.test(testo) && !navigator.onLine) {
    extra += (extra ? "\n\n" : "") + "La persona ha chiesto di cercare online ma ora non c'è internet: diglielo brevemente e rispondi con quello che sai.";
  }

  diag.ora = new Date().toLocaleTimeString("it-IT"); diag.errore = ""; diag.cervello = online ? "Gemini (in corso)" : "telefono"; diag.fine = ""; diag.caratteri = 0;
  const stesa = lettura(testo); let annuncioCarte = "";
  if (stesa) {
    const estratte = estraiIndici(stesa.pos.length).map(c => ({ ...c, nome: nomeCarta(c.i) + (c.rov ? " (rovesciata)" : ""), def: defCarta(c.i) }));
    letturaInCorso = { stesa, estratte: estratte.map(c => c.nome) };
    extra += (extra ? "\n\n" : "") + `LETTURA DEI TAROCCHI CON IL MAZZO DI CHRISTIAN. Stesa scelta: ${stesa.nome}. Carte estratte DAVVERO a caso dall'app (usa queste, in quest'ordine, con questi nomi esatti):\n` +
      estratte.map((c, k) => `${k + 1}. ${stesa.pos[k]}: ${c.nome}`).join("\n") +
      "\n\nSIGNIFICATI DEL MAZZO DI CHRISTIAN, il tuo riferimento principale:\n" +
      estratte.map(c => c.def ? `- ${nomeCarta(c.i)}: ${online ? c.def : c.def.slice(0, stesa.pos.length > 3 ? 300 : 600)}` : `- ${nomeCarta(c.i)}: il mazzo di Christian non ha ancora una descrizione per questa carta; usa il significato tradizionale e riconosciuto di questa carta dei tarocchi.`).join("\n") +
      "\n\nNon fare un elenco delle carte all'inizio. Il libretto del mazzo dice: le carte si leggono dritte, unendo Luce e Ombra; la Luce è la qualità della carta, l'Ombra mostra come può diventare eccessiva; alla fine si sceglie un piccolo gesto concreto. Puoi usare la domanda di lettura di ogni carta. REGOLE FERME: nomina solo le carte qui sopra, con il loro nome esatto, compresi i semi Spade, Bastoni, Coppe e Denari e le figure Principessa, Principe, Regina e Cavaliere. I glifi disegnati sulle carte sono simboli, non nomi di carte: citali solo se sono nella descrizione. Il mazzo ha soltanto quattro semi, Spade, Bastoni, Coppe e Denari: ogni carta numerata o figura appartiene a uno di questi. Non aggiungere carte, nomi, simboli, lettere, numeri o frequenze che non sono scritti qui sopra: se un dettaglio non c'è, non dirlo. Quando una carta ha la descrizione del mazzo di Christian, la tua lettura deve seguire quella (glifi, formula del viaggio, chiave meditativa)." +
      "\n\nFai una vera lettura, con calma e profondità, come una presenza saggia. FORMATO OBBLIGATORIO: per ogni carta comincia una riga nuova esattamente con CARTA 1:, CARTA 2: e così via (l'app sostituisce questa etichetta con la posizione e il nome della carta), poi scrivi subito il suo significato (Luce e Ombra) in quella posizione, collegato alla domanda o alla situazione di Christian se l'ha detta; dopo l'ultima carta comincia una riga con SINTESI: e scrivi la sintesi che leghi le carte tra loro e un consiglio finale. Una o due frasi per carta: per questa lettura puoi superare la regola delle risposte brevi. Presentala come spunto di riflessione, non come una previsione certa. Niente elenchi puntati né simboli: frasi da ascoltare.";
    /* le carte estratte compaiono subito sullo schermo, con la loro posizione */
    mostraCarte(estratte.map((c, k) => { const r = carteNelTesto(MAZZO[c.i])[0] || {}; return { ...r, i: c.i, nome: c.nome, posizione: stesa.pos.length > 1 ? stesa.pos[k] : "" }; }));
    /* i nomi delle carte li dice l'app, esatti, prima della lettura di Uriel */
    annuncioCarte = "Le carte uscite sono: " + estratte.map((c, k) => (stesa.pos.length > 1 ? stesa.pos[k] + ", " : "") + c.nome).join("; ") + ".";
    if (cfg.speak) { go("speak", ""); diciFrase(estratte.length === 1 ? "Ho estratto una carta." : "Ho estratto " + (["", "", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci"][estratte.length] || estratte.length) + " carte."); }
  } else {
    /* "fammi vedere la Torre": mostro le carte nominate nella domanda */
    const chieste = RX_TAROCCHI.test(testo) || /\b(vedere|mostra|fammi vedere|immagin)\w*/i.test(testo) ? carteNelTesto(testo) : [];
    mostraCarte(chieste);
    /* se parla di una carta, il riferimento è il significato del suo mazzo */
    const nominate = [...new Set(carteNelTesto(testo).map(c => indiceCarta(c.nome)).filter(i => i >= 0))];
    const conDef = nominate.filter(i => defCarta(i));
    if (conDef.length) extra += (extra ? "\n\n" : "") + "SIGNIFICATO NEL MAZZO DI CHRISTIAN, da seguire senza aggiungere altro:\n" + conDef.map(i => `- ${nomeCarta(i)}: ${defCarta(i)}`).join("\n");
  }
  const contestoCarte = RX_TAROCCHI.test(testo) || carteDiPrima;
  /* la posizione è solo un aiuto: se il GPS tarda non faccio aspettare la risposta (prima anche 20 secondi) */
  if (navigator.geolocation) { const pc = await Promise.race([contestoPosizione(testo).catch(() => ""), new Promise(ok => setTimeout(() => ok(""), 4000))]); if (pc) extra += (extra ? "\n\n" : "") + pc; }
  extra += (extra ? "\n\n" : "") + "IMMAGINI DEI TAROCCHI: l'app mostra da sola sullo schermo le immagini delle carte che nomini (mazzo Rider-Waite), anche senza internet. Non dire mai che non puoi mostrare o far vedere le carte: nominale con il loro nome italiano con la maiuscola, per esempio la Torre o il Tre di Coppe, e se serve di' che le trova sullo schermo.";
  hist.push({ role: "user", content: testo });
  const storia = hist.slice(-12);
  const msgs = [{ role: "system", content: istruzioni(extra) }, ...storia];

  let tutto = "", detto = 0, iniziato = false;
  const mostra = () => {
      const vis = correggiCarte(stesa ? etichetteCarte(pulisci(tutto)) : pulisci(tutto), letturaInCorso && stesa ? letturaInCorso.estratte : null);
      reply.textContent = (annuncioCarte ? annuncioCarte + "\n\n" : "") + vis;
      /* parla frase per frase mentre la risposta arriva: niente attese */
      if (cfg.speak) {
        const resto = vis.slice(detto);
        let m = resto.match(/^[\s\S]*?[.!?…:;](\s|$)/);
        /* RAPIDITÀ con la voce di Gemini: Google prepara l'audio di un pezzo intero prima di farlo sentire, quindi
           se la prima frase è lunga la taglio alla prima virgola (dopo almeno 20 caratteri): parte prima, il resto si prepara mentre parla */
        if (!iniziato) { const c = resto.match(/^[\s\S]{20,}?,(\s)/); if (c && (!m || (m[0].length > 70 && c[0].length < m[0].length))) m = c; }
        if (m && m[0].trim().length > 1) { if (!iniziato) { iniziato = true; go("speak", ""); } diciFrase(m[0]); detto += m[0].length; }
      }
  };
  try {
    let usato = false;
    if (online) {
      ctrlGemini = new AbortController();
      try {
        /* RAPIDITÀ: la ricerca Google fa aspettare anche 20-30 secondi; la uso solo quando la domanda chiede dati aggiornati */
        const conGoogle = !stesa && (RX_CERCA.test(testo) || RX_METEO.test(testo) || RX_NOTIZIE.test(testo) || RX_ESTERO.test(testo) || RX_ATTUALE.test(testo));
        const profondo = !!stesa || domandaComplessa(testo);
        if (profondo) { lm("ragionamento profondo"); if (!tutto) hint.textContent = "Ci ragiono un momento…"; }
        const g = await chiediGemini(istruzioni(extra + (profondo ? (extra ? "\n\n" : "") + ISTRUZIONI_PROFONDE : ""), true, conGoogle), storia, t => { if (hint.textContent === "Ci ragiono un momento…") hint.textContent = ""; tutto = t; mostra(); }, ctrlGemini.signal, stesa ? (stesa.pos.length >= 10 ? 2600 : 1600) : (profondo ? 1600 : 900), conGoogle, profondo);
        tutto = g.testo; usato = true;
        fonti.push(...g.fonti.slice(0, 5));
      } catch (e) {
        if (e && e.name === "AbortError") throw e;
        if (e && e.codice === "chiave") { reply.textContent = "La chiave di Gemini non funziona: controllala nelle impostazioni."; }
        if (!engine) throw e;
        tutto = ""; detto = 0;            /* Gemini non risponde: uso il cervello del telefono */
      } finally { ctrlGemini = null; }
    }
    if (!usato) {
      const stream = await engine.chat.completions.create({ messages: msgs, stream: true, temperature: 0.7, top_p: 0.9, max_tokens: stesa ? (stesa.pos.length >= 5 ? 1200 : 800) : 450 });
      for await (const ch of stream) {
        const d = ch.choices?.[0]?.delta?.content || "";
        if (!d) continue;
        tutto += d; mostra();
      }
      diag.cervello = "nel telefono: " + (motoreAttivo ? motoreAttivo.id : "?"); diag.caratteri = tutto.length; diag.fine = "fine";
    }
    const out = correggiCarte(stesa ? etichetteCarte(pulisci(tutto)) : pulisci(tutto), letturaInCorso && stesa ? letturaInCorso.estratte : null);
    reply.textContent = (annuncioCarte ? annuncioCarte + "\n\n" : "") + (out || "…");
    /* se Uriel ha parlato di tarocchi e non c'erano carte estratte, mostro quelle che ha nominato */
    if ((contestoCarte || RX_TAROCCHI.test(out)) && boxCarte && boxCarte.hidden) { const nominate = carteNelTesto(out); if (nominate.length) mostraCarte(nominate); }
    if (cfg.speak && out.slice(detto).trim()) { if (!iniziato) go("speak", ""); diciFrase(out.slice(detto)); }
    hist.push({ role: "assistant", content: out }); salvaStoria();
    if (stesa && out.length > 40) {
      /* ogni lettura resta nel quaderno, con le carte uscite */
      const quando = new Date().toLocaleString("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
      quaderno.unshift({ id: nuovoId(), tipo: "idea", titolo: `Lettura dei tarocchi, ${quando}`, testo: `Domanda: ${testo}\nStesa: ${stesa.nome}\nCarte: ${letturaInCorso.estratte.map((e, i) => stesa.pos[i] + " – " + e).join("; ")}\n\n${out}`, data: Date.now() });
      salvaQuaderno();
    }
    const ricordi = [...tutto.matchAll(/^\s*\**RICORDA\**\s*:\s*(.+)$/gim)].map(m => m[1].replace(/[*_]+/g, "").trim()).filter(Boolean);
    if (ricordi.length) { cfg.me = (cfg.me.trim() ? cfg.me.trim() + "\n" : "") + ricordi.map(r => "- " + r).join("\n"); salva(); }
    if (fonti.length) src.textContent = "Fonti: " + fonti.join(" · ");
  } catch (e) {
    hist.pop();
    if (e && e.name === "AbortError") { diag.errore = "fermato da te"; await fineTurno(); return; }   /* l'hai fermato tu con un tocco: niente messaggio di errore */
    reply.textContent = e && e.codice === "limite" ? "Per oggi Google mi ha dato tutte le risposte gratuite. Domani si ricaricano da sole. Se vuoi che risponda anche senza Google, nelle impostazioni puoi scaricare il cervello nel telefono, con il Wi-Fi."
      : e && e.codice === "chiave" ? "La chiave di Gemini non funziona: controllala nelle impostazioni."
      : e && e.codice === "rete" ? "Non riesco a collegarmi a internet."
      : e && e.codice === "lento" ? "Non riesco a raggiungere Google. Se è accesa la VPN di WireGuard, spegnila e riprova."
      : "Qualcosa si è interrotto. Riprova tra un momento.";
    diag.errore = (e && (e.codice || e.message)) ? String(e.codice || e.message).slice(0, 100) : String(e).slice(0, 100);
    if (cfg.speak) { go("speak", ""); diciFrase(reply.textContent); }   /* lo schermo è nero: l'errore va detto a voce */
    console.error(e);
  }
  await fineTurno();
}
async function fineTurno() {
  busy = false; send.disabled = false;
  if (cfg.speak) await attendiVoce();
  lm("risposta finita (fase " + phase + ", conv " + conv + ")");
  if (vadAttivo) { go("listen", ""); return; }
  if (phase === "think" || phase === "speak") {
    if (conv && rec) { setTimeout(() => { if (phase !== "think" && !ascolto) { if (!avviaAscolto()) go("idle", "Tocca la nuvola per rispondere."); } }, 350); }
    else go("idle", rec ? "Tocca la nuvola per rispondere." : "");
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
  sel.value = cfg.model && [...sel.options].some(o => o.value === cfg.model) ? cfg.model : ([...sel.options].find(o => o.value === "Qwen3-1.7B-q4f16_1-MLC") || sel.options[0])?.value;
}
async function importaMotore() {
  if (webllm) return webllm;
  webllm = await import(`https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@${VERSIONE_WEBLLM}/+esm`);
  return webllm;
}
function apriSetup(msg) {
  $("setup").classList.add("open");
  $("gkeySetup").value = cfg.gkey || "";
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
    if (!reply.textContent) reply.textContent = "Ciao, sono Uriel. Tocca la nuvola e parlami: ti ascolto, ti rispondo e torno ad ascoltarti.";
    hint.textContent = rec ? "Tocca la nuvola per parlare · toccalo mentre parlo per interrompermi" : "Scrivi qui sotto, oppure detta con il microfono della tastiera";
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
function prontoGemini() {
  $("setup").classList.remove("open"); go("idle", "");
  if (!reply.textContent || /Preparo|cervello/i.test(reply.textContent)) reply.textContent = "Ciao, sono Uriel. Tocca la nuvola e parlami: ti ascolto, ti rispondo e torno ad ascoltarti.";
  hint.textContent = rec ? "Tocca la nuvola per parlare · toccalo mentre parlo per interrompermi" : "Scrivi qui sotto, oppure detta con il microfono della tastiera";
}
$("usaG").addEventListener("click", () => {
  primeVoce();
  const k = $("gkeySetup").value.trim();
  if (!k) { $("err").textContent = "Incolla prima la chiave di Gemini."; return; }
  cfg.gkey = k; salva();
  if (!navigator.onLine) { $("err").textContent = "Chiave salvata. Serve internet per usare Gemini."; return; }
  prontoGemini();
});

/* ---------- impostazioni ---------- */
const panel = $("panel");
function riempiVociGemini() {
  const m = $("motorevoce"); m.value = ["gemini", "piper", "diego"].includes(cfg.motoreVoce) ? cfg.motoreVoce : "telefono";
  $("diegourl").value = cfg.diegoUrl || ""; $("piperprof").value = cfg.piperProf || 0.86; $("piperpausa").value = cfg.piperPausa ?? 350; $("piperrv").checked = !!cfg.piperRiverbero;
  const g = $("vocegemini"); g.textContent = "";
  for (const [k, d] of Object.entries(VOCI_GEMINI)) { const o = document.createElement("option"); o.value = k; o.textContent = d; g.appendChild(o); }
  g.value = cfg.voceGemini || "Charon";
}
/* LUCA SI VEDE: la voce dell'iPhone (app 1.2) non sta nell'elenco di Safari, quindi la mostro io in cima
   e scrivo chiaramente se è attiva o perché non lo è. */
function scriviStatoLuca() {
  const el = $("statoluca"); if (!el) return;
  if (usaVoceNativa()) el.textContent = voceNativa ? "✓ Uriel parla con " + voceNativa.nome + (voceNativa.qualita ? " (" + voceNativa.qualita + ")" : "") + " dell'iPhone." : "Chiedo all'iPhone la voce Luca…";
  else if (window.urielNativoVoceDisponibile) el.textContent = "✗ L'iPhone dice che Luca non è scaricato: Impostazioni › Accessibilità › Contenuto letto › Voci › Italiano › Luca (migliorata).";
  else el.textContent = "✗ Luca non è disponibile qui: Uriel è aperto " + (window.urielNativo ? "con un'app Uriel vecchia (serve la 1.2)" : "da Safari o dall'icona di Safari (serve l'app Uriel 1.2)") + ".";
}
function riempiVoci() {
  const sel = $("voice"), vs = voci(); sel.textContent = "";
  scriviStatoLuca();
  if (usaVoceNativa()) {
    const o = document.createElement("option"); o.value = ""; o.selected = true;
    o.textContent = (voceNativa ? voceNativa.nome + (voceNativa.qualita ? " " + voceNativa.qualita : "") : "Luca") + " dell'iPhone — in uso";
    sel.appendChild(o); sel.disabled = true; return;
  }
  sel.disabled = false;
  { const o = document.createElement("option"); o.textContent = "Automatica: profonda, sempre la stessa"; o.value = ""; sel.appendChild(o); }
  const cur = voceScelta();
  for (const v of [...vs].sort((a, b) => a.name.localeCompare(b.name) || qualita(b) - qualita(a))) {
    const o = document.createElement("option"); o.value = idVoce(v);
    o.textContent = nomeQualita(v) + (eMaschile(v) ? "" : " (femminile: mai in automatico)") + (v.localService ? "" : " (online)") + (!cfg.voice && cfg.voceFissa === idVoce(v) ? " — in uso" : "");
    if (cfg.voice && cur && idVoce(cur) === idVoce(v)) o.selected = true; sel.appendChild(o);
  }
  /* voce scelta ma elenco non ancora caricato: la tengo comunque come scelta */
  if (cfg.voice && !vs.length) { const o = document.createElement("option"); o.value = cfg.voice; o.textContent = "Voce scelta (" + cfg.voice.split(".").pop() + ")"; o.selected = true; sel.appendChild(o); }
}
if (synth) { try { synth.addEventListener("voiceschanged", riempiVoci); } catch (e) {} }
function apriP() {
  $("gkey").value = cfg.gkey || ""; $("searx").value = cfg.searx || ""; $("ytkey").value = cfg.ytkey || "";
  $("modovad").checked = !!cfg.modoVad; $("whisperst").textContent = whisper || localStorage.getItem("uriel.whisper") ? "Whisper è già nel telefono." : "Whisper non è ancora scaricato.";
  $("spec").value = cfg.spec; $("me").value = cfg.me; $("rate").value = cfg.rate; $("pitch").value = cfg.pitch; riempiVociGemini(); $("immcarte").value = cfg.immaginiCarte === "rws" ? "rws" : "mio"; $("speak").checked = cfg.speak; $("testo").checked = !!cfg.testo; $("hands").checked = cfg.hands; $("web").checked = cfg.web; $("ragionamento").value = ["veloce", "profondo"].includes(cfg.ragionamento) ? cfg.ragionamento : "auto";
  if (webllm) riempiModelli($("model")); else { $("model").innerHTML = ""; }
  $("modelnote").textContent = "Cambiare cervello lo scarica di nuovo, se non l'hai già fatto.";
  riempiVoci(); $("savenote").textContent = "";
  const vi = voci();
  $("info").textContent = "Versione: " + versioneVisibile() + ". Aperto da: " + (window.urielNativoVoceDisponibile ? "app Uriel 1.2" : window.urielNativo ? "app Uriel 1.1 (senza Luca)" : (navigator.standalone ? "icona di Safari" : "Safari")) + ". Voce in uso: " + statoVoce() + ". Voci italiane nel telefono: " + (vi.length ? vi.map(nomeQualita).join(", ") : "nessuna") + ". Tono " + cfg.pitch + ", velocità " + cfg.rate + ". Conversazione naturale: " + (cfg.modoVad ? "attiva" : "spenta") + ". Ultima risposta (" + (diag.ora || "nessuna") + "): cervello " + (diag.cervello || "?") + ", fine " + (diag.fine || "?") + ", " + diag.caratteri + " caratteri" + (diag.errore ? ", errore " + diag.errore : "") + "." + (ultimoErroreTts ? " Ultimo errore della voce di Gemini: " + ultimoErroreTts + "." : "") + " Archivio: " + sezioni.length + " sezioni di conoscenza. Riconoscimento vocale: " + (SR ? "presente" : "assente") + ". Cervello nel telefono: " + (motoreAttivo ? motoreAttivo.id : "non scaricato") + ". Cervello online: " + (cfg.gkey ? "Gemini (gratuito)" : "nessuna chiave") + ". Voci italiane: " + voci().length + ". Controllo audio iPhone: " + (navigator.audioSession ? "presente" : "assente") + ". REGISTRO MICROFONO: " + (logMicro.length ? logMicro.join(" · ") : "vuoto") + ".";
  panel.classList.add("open");
}
function chiudiP() { panel.classList.remove("open"); }
$("gear").addEventListener("click", apriP); $("close").addEventListener("click", chiudiP);
panel.addEventListener("click", e => { if (e.target === panel) chiudiP(); });
/* accessibilità: Esc chiude la finestra in primo piano (stampa, mappa o pannello);
   aprendo un pannello il fuoco va al suo titolo (VoiceOver legge dove si è), chiudendolo torna al pulsante che l'ha aperto */
const chiusure = [[panel, chiudiP], [qpanel, chiudiQuaderno], [mpanel, chiudiManuali], [ypanel, chiudiYouTube], [tpanel, chiudiMazzo]];
addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!stampaBox.hidden) { chiudiStampa(); return; }
  if (!mappaBox.hidden) { chiudiMappa(); return; }
  const aperti = chiusure.filter(([p]) => p.classList.contains("open"));
  if (aperti.length) aperti[aperti.length - 1][1]();
});
for (const [p] of chiusure) {
  const tit = p.querySelector("h2"); if (tit) tit.tabIndex = -1;
  let prima = null, era = p.classList.contains("open");
  new MutationObserver(() => {
    const ora = p.classList.contains("open"); if (ora === era) return; era = ora;
    const att = document.activeElement;
    if (ora) { prima = att && att !== document.body && !p.contains(att) ? att : null; if (tit) try { tit.focus({ preventScroll: true }); } catch (e) {} }
    else {
      /* niente fuoco sulla casella di testo: sull'iPhone farebbe uscire la tastiera */
      if (prima && prima.isConnected && !/TEXTAREA|INPUT|SELECT/.test(prima.tagName) && (!att || att === document.body || p.contains(att))) try { prima.focus({ preventScroll: true }); } catch (e) {}
      prima = null;
    }
  }).observe(p, { attributes: true, attributeFilter: ["class"] });
}
$("test").addEventListener("click", () => { primeVoce(); sbloccaLettore(); cfg.voice = $("voice").value; cfg.rate = +$("rate").value; cfg.pitch = +$("pitch").value; cfg.motoreVoce = $("motorevoce").value; cfg.diegoUrl = $("diegourl").value.trim(); diegoSospesoFino = 0; setTimeout(controllaWorkerDiego, 6000); cfg.voceGemini = $("vocegemini").value; cfg.piperProf = +$("piperprof").value; cfg.piperPausa = +$("piperpausa").value; cfg.piperRiverbero = $("piperrv").checked; ttsSospesaFino = 0; const s = cfg.speak; cfg.speak = true; soloStaVolta = false; zittisci(); diciFrase("Ciao, sono Uriel. Questa è la mia voce."); cfg.speak = s; });
$("whisperdl").addEventListener("click", async () => {
  if (!navigator.onLine) { $("whisperst").textContent = "Serve internet per scaricarlo."; return; }
  $("whisperdl").disabled = true; $("whisperst").textContent = "Scarico Whisper…";
  try {
    await preparaWhisper(p => { if (p && p.status === "progress" && p.total) $("whisperst").textContent = "Scarico Whisper: " + Math.round(p.loaded * 100 / p.total) + "% (" + (p.file || "") + ")"; });
    $("whisperst").textContent = "Whisper è pronto nel telefono: ora ti capisco a voce anche senza internet.";
  } catch (e) { $("whisperst").textContent = "Whisper non si è caricato su questo telefono: " + String(e && e.message || e).slice(0, 120); }
  $("whisperdl").disabled = false;
});
$("save").addEventListener("click", () => { sbloccaLettore(); setTimeout(preparaPiper, 500);   /* tocco senza microfono: sblocco qui il lettore della voce di Gemini */
  const nuovo = $("model").value;
  ytChiaveRotta = false;
  const diegoNuovo = $("diegourl").value.trim().replace(/\s+/g, "");
  /* indirizzo di Diego appena incollato: passo subito alla voce Diego */
  if (/^https:\/\//.test(diegoNuovo) && diegoNuovo !== (cfg.diegoUrl || "")) $("motorevoce").value = "diego";
  cfg.diegoUrl = /^https:\/\//.test(diegoNuovo) ? diegoNuovo : ""; diegoSospesoFino = 0;
  Object.assign(cfg, { immaginiCarte: $("immcarte").value, motoreVoce: $("motorevoce").value, voceGemini: $("vocegemini").value, piperProf: +$("piperprof").value, piperPausa: +$("piperpausa").value, piperRiverbero: $("piperrv").checked, ytkey: $("ytkey").value.trim(), gkey: $("gkey").value.trim(), searx: /^https:\/\//.test($("searx").value.trim()) ? $("searx").value.trim() : "", spec: $("spec").value.trim() || CARATTERE_BASE, me: $("me").value, voice: $("voice").value, rate: +$("rate").value, pitch: +$("pitch").value, speak: $("speak").checked, testo: $("testo").checked, hands: $("hands").checked, modoVad: $("modovad").checked, web: $("web").checked, ragionamento: $("ragionamento").value });
  salva(); document.body.classList.toggle("testo", !!cfg.testo); $("savenote").textContent = "Salvato.";
  if (nuovo && webllm && nuovo !== (motoreAttivo && motoreAttivo.id) && (motoreAttivo || !cfg.gkey)) { chiudiP(); caricaModello(nuovo, true); $("setup").classList.add("open"); }
  else setTimeout(chiudiP, 500);
});
$("scaricaCerv").addEventListener("click", () => {
  if (!webllm) { $("savenote").textContent = "Il motore per il cervello non si è caricato: serve Safari aggiornato e internet."; return; }
  const id = $("model").value; if (!id) return;
  /* la chiave di Gemini NON serve per scaricare il cervello: se c'è già, nascondo il riquadro che la chiedeva (confondeva) */
  try { const gb = document.querySelector("#setup .gbox"); if (gb) gb.style.display = cfg.gkey ? "none" : ""; } catch (e) {}
  primeVoce(); chiudiP(); $("setup").classList.add("open"); caricaModello(id, true);
});
$("reset").addEventListener("click", () => { hist = []; salvaStoria(); said.textContent = ""; src.textContent = ""; reply.textContent = "Ricominciamo da capo. Dimmi pure."; chiudiP(); });
$("wipe").addEventListener("click", async () => {
  if (!webllm || !motoreAttivo) return;
  try { if (engine) await engine.unload(); engine = null; await webllm.deleteModelAllInfoInCache(motoreAttivo.id); } catch (e) {}
  cfg.model = ""; salva(); chiudiP(); motoreAttivo = null; apriSetup("Cervello cancellato. Puoi scaricarne un altro.");
});

/* ---------- avvio ---------- */
document.body.classList.toggle("testo", !!cfg.testo);
/* ---------- VERSIONE E AGGIORNAMENTO ----------
   L'unica fonte della versione è VERSIONE in sw.js. All'avvio leggo quella del sito (che è
   quella appena caricata); quando l'app torna in primo piano ricontrollo: se sul sito ce n'è
   una più nuova di quella con cui è partita, aggiorno da sola. */
let VERSIONE_APP = "";
const leggiVersione = async () => { const t = await (await fetch("sw.js?c=" + Date.now(), { cache: "no-store" })).text(); return (t.match(/VERSIONE\s*=\s*"([^"]+)"/) || [])[1] || ""; };
async function aggiornaAdesso(motivo) {
  try { sessionStorage.setItem("uriel.aggiornato", String(Date.now())); } catch (e) {}
  hint.textContent = motivo || "Aggiorno Uriel…";
  try { for (const k of await caches.keys()) if (k.startsWith("uriel-") && !k.endsWith("-motore")) await caches.delete(k); } catch (e) {}
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.unregister(); } catch (e) {}
  location.replace(location.pathname + "?v=" + Date.now());
}
async function controllaVersione() {
  if (!navigator.onLine) return;
  try {
    const v = await leggiVersione();
    if (!VERSIONE_APP) { VERSIONE_APP = v; try { localStorage.setItem("uriel.versione", v); } catch (e) {} return; }
    let recente = 0; try { recente = +sessionStorage.getItem("uriel.aggiornato") || 0; } catch (e) {}
    if (v && v !== VERSIONE_APP && Date.now() - recente > 60000) aggiornaAdesso("È uscita una nuova versione di Uriel: aggiorno…");
  } catch (e) {}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") controllaVersione(); });
$("aggiorna").addEventListener("click", () => aggiornaAdesso());
let ultimoErroreTts = "";
function versioneVisibile() { let v = VERSIONE_APP; if (!v) try { v = localStorage.getItem("uriel.versione") || ""; } catch (e) {} return (v || "?").replace("uriel-", ""); }
function statoVoce() {
  const tel = voceScelta();
  if (usaVoceNativa() && !usaVoceGemini() && !usaVocePiper()) return "voce dell'iPhone " + (voceNativa ? voceNativa.nome + (voceNativa.qualita && voceNativa.qualita !== "base" ? " " + voceNativa.qualita : "") : "Luca (in attesa di conferma dall'iPhone)") + " (app)";
  if (cfg.motoreVoce === "diego") return cfg.diegoUrl ? "voce Diego (Microsoft) " + (usaVoceDiego() ? "attiva" : navigator.onLine ? "in pausa dopo un errore, riprova tra un minuto" : "in pausa: senza internet") : "voce Diego scelta ma manca l'indirizzo del Worker";
  if (usaVocePiper()) return "voce Piper Riccardo " + (piperPronto ? "(pronta)" : piperErrore ? "(non partita: " + piperErrore + ")" : "(non ancora caricata: la prima volta scarica circa 60 MB)") + "; riserva: " + (usaVoceNativa() ? "voce dell'iPhone " + (voceNativa ? voceNativa.nome : "Luca") : tel ? nomeQualita(tel) : "nessuna voce maschile, resta in silenzio");
  if (usaVoceGemini()) return "voce di Gemini " + (cfg.voceGemini || "Charon") + (cfg.ttsModello ? " (" + cfg.ttsModello + ")" : "");
  const perche = cfg.motoreVoce === "telefono" ? "scelta nelle impostazioni" : !cfg.gkey ? "manca la chiave di Gemini" : !navigator.onLine ? "senza internet" : cfg.ttsFinita === oggiISO() ? "voce di Gemini finita per oggi" : Date.now() <= ttsSospesaFino ? "voce di Gemini in pausa per un errore" : "";
  return "voce del telefono " + (tel ? nomeQualita(tel) : "nessuna voce maschile, " + (piperErrore ? "resta in silenzio" : "usa Piper")) + (perche ? " (" + perche + ")" : "");
}

/* APP INSTALLATA (SideInstaller): all'apertura Uriel dice "Ciao Christian" e si mette subito in ascolto, senza tocco.
   Si può solo nell'app, perché lì il microfono lo gestisce l'app e non Safari (Safari vuole sempre un tocco). */
function salutaEAscolta() {
  if (!window.urielNativo || !rec || !pronto() || busy || ascolto || !(phase === "sleep" || phase === "idle")) return;
  /* app 1.2: aspetto un attimo che l'iPhone dica quale voce ha, così anche il saluto è con Luca */
  if (window.urielNativoVoceDisponibile && !voceNativa && !salutaEAscolta.atteso) { salutaEAscolta.atteso = true; chiediVoceNativa(); setTimeout(salutaEAscolta, 1500); return; }
  lm("apertura: saluto e ascolto senza tocco");
  conv = cfg.hands; nienteSentito = 0;
  const ascolta = () => { if (!ascolto && !busy && (phase === "speak" || phase === "idle" || phase === "sleep")) { if (!avviaAscolto()) go("idle", "Tocca la nuvola per parlare."); } };
  const gn = giornataDaDire(); if (gn) reply.textContent = gn.mostra;
  if (cfg.speak) { go("speak", ""); diciFrase("Ciao Christian."); if (gn) for (const f of frasi(gn.dici)) diciFrase(f); attendiVoce().then(() => setTimeout(ascolta, 350)); }
  else ascolta();
}
let nascostoDa = 0;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") { nascostoDa = Date.now(); return; }
  /* riaperta dopo almeno 3 minuti in sottofondo: per Christian è come aprirla di nuovo */
  if (nascostoDa && Date.now() - nascostoDa > 180000) setTimeout(salutaEAscolta, 800);
  nascostoDa = 0;
});

(async function avvio() {
  try { VERSIONE_APP = ""; } catch (e) {}
  controllaVersione();
  setTimeout(() => { if (!hint.textContent || /Tocca la nuvola/.test(hint.textContent)) { const h = hint.textContent; hint.textContent = "Uriel versione " + versioneVisibile() + " · " + statoVoce(); setTimeout(() => { if (/^Uriel versione/.test(hint.textContent)) hint.textContent = h; }, 9000); } }, 2500);
  if ("serviceWorker" in navigator) { try { await navigator.serviceWorker.register("sw.js"); } catch (e) {} }
  chiediVoceNativa(); setTimeout(chiediVoceNativa, 1200);   /* app 1.2: quale voce maschile ha l'iPhone */
  preparaAscolto();
  caricaConoscenze();
  if (cfg.gkey) prontoGemini();
  setTimeout(salutaEAscolta, 1500);
  setTimeout(preparaPiper, 4000);   /* le voci del telefono arrivano un attimo dopo l'avvio */
  if (!navigator.gpu) {
    if (cfg.gkey) return;
    apriSetup("Questo browser non supporta WebGPU, che serve a Uriel per pensare dentro il telefono. Su iPhone serve iOS 26 o più recente, aperto da Safari.");
    $("dl").disabled = true; return;
  }
  try { await importaMotore(); }
  catch (e) { if (cfg.gkey) return; apriSetup(navigator.onLine ? "Non riesco a caricare il motore. Riprova tra poco." : "La prima apertura richiede internet. Collegati al Wi-Fi e riapri Uriel."); $("dl").disabled = !navigator.onLine; return; }
  let inCache = false;
  if (cfg.model) { try { inCache = await webllm.hasModelInCache(cfg.model); } catch (e) {} }
  if (inCache) caricaModello(cfg.model, false);
  else if (!cfg.gkey) apriSetup();
})();

/* ---------- TEST AUDIO COMPLETO: prova tutti i modi di parlare, uno dopo l'altro ----------
   Ogni modo dice un numero diverso: chi ascolta dice quali numeri ha sentito, e si usa quello. */
async function testAudioCompleto() {
  zittisci(); fermaVoce = false; sbloccaLettore();
  const righe = [], scrivi = t => { righe.push(t); hint.textContent = righe.join(" · "); };
  const pausa = ms => new Promise(ok => setTimeout(ok, ms));
  const conTempo = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error("nessuna risposta")), ms))]);
  scrivi("Test audio: ascolta i numeri");
  /* 1: Luca dell'app iPhone */
  try {
    if (window.urielNativoParla) { await conTempo(window.urielNativoParla("Uno", { velocita: 0.47, tono: 1 }), 8000); scrivi("1 ok"); }
    else scrivi("1 assente (app vecchia)");
  } catch (e) { scrivi("1 errore " + String(e && e.message || e).slice(0, 30)); }
  await pausa(700);
  /* 2: voce del telefono dal browser */
  try {
    if (!synth) throw new Error("assente");
    const v = voceScelta(); const u = new SpeechSynthesisUtterance("Due"); if (v) u.voice = v; u.lang = "it-IT"; u.volume = 1;
    await conTempo(new Promise((ok, ko) => { u.onend = ok; u.onerror = e => ko(new Error(e.error || "errore")); synth.speak(u); }), 6000);
    scrivi("2 ok (" + (v ? v.name : "nessuna voce maschile") + ")");
  } catch (e) { try { synth && synth.cancel(); } catch (x) {} scrivi("2 " + String(e && e.message || e).slice(0, 30)); }
  await pausa(700);
  /* 3, 4, 5: Diego, in tre modi diversi */
  if (!/^https:\/\//.test(cfg.diegoUrl || "")) { scrivi("3-5 manca indirizzo Diego"); return; }
  const prendi = async t => { const r = await conTempo(fetch(cfg.diegoUrl.replace(/\/+$/, "") + "/?t=" + encodeURIComponent(t) + "&r=0&p=0"), 15000); if (!r.ok) throw new Error("Worker " + r.status); const b = await r.blob(); if (!b.size) throw new Error("vuoto"); return new Blob([b], { type: "audio/mpeg" }); };
  const suonaSrc = src => conTempo(new Promise((ok, ko) => { const a = new Audio(); a.setAttribute("playsinline", ""); a.onended = ok; a.onerror = () => ko(new Error("non leggibile")); a.src = src; const p = a.play(); if (p && p.catch) p.catch(e => ko(new Error(e.name || "bloccato"))); }), 10000);
  try { const b = await prendi("Tre"); const u = URL.createObjectURL(b); await suonaSrc(u); URL.revokeObjectURL(u); scrivi("3 ok"); } catch (e) { scrivi("3 " + String(e && e.message || e).slice(0, 30)); }
  await pausa(700);
  try {
    const b = await prendi("Quattro"); const ctx = contestoAudio(); if (!ctx) throw new Error("assente");
    if (ctx.state !== "running") { try { await conTempo(ctx.resume(), 1500); } catch (x) {} }
    const ab = await b.arrayBuffer(); const buf = await new Promise((ok, ko) => ctx.decodeAudioData(ab, ok, ko));
    await conTempo(new Promise(ok => { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.onended = ok; s.start(); }), 10000);
    scrivi("4 ok (" + ctx.state + ")");
  } catch (e) { scrivi("4 " + String(e && e.message || e).slice(0, 30)); }
  await pausa(700);
  try {
    const b = await prendi("Cinque");
    const du = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(new Error("lettura")); r.readAsDataURL(b); });
    await suonaSrc(du); scrivi("5 ok");
  } catch (e) { scrivi("5 " + String(e && e.message || e).slice(0, 30)); }
  scrivi("fine: dimmi quali numeri hai sentito");
}
$("testaudio").addEventListener("click", () => { testAudioCompleto(); });

/* ---------- NUMEROLOGIA ANTICA: calcolata nel telefono, risposta immediata ----------
   Metodo pitagorico (sentiero di vita, destino, anima, personalità, anno personale)
   e metodo caldeo (il più antico, di Babilonia). Nessuna attesa: niente intelligenza artificiale.
   Per approfondire, la domanda successiva va a Uriel come sempre (i numeri restano nella storia). */
let attesaNumerologia = false;
const MESI_NUM = ["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"];
const SIGNIF_NUM = {
  1: "l'inizio e la volontà: chi apre strade nuove, guida e decide da sé. L'ombra è l'orgoglio e il voler fare tutto da solo",
  2: "l'unione e l'ascolto: chi crea armonia, media e sente gli altri. L'ombra è l'insicurezza e il dipendere dal giudizio altrui",
  3: "la parola e la creatività: chi comunica, ispira e porta gioia. L'ombra è disperdersi in mille cose",
  4: "la costruzione e la terra: chi è solido, paziente e affidabile. L'ombra è la rigidità",
  5: "la libertà e il movimento: chi ama il cambiamento, i viaggi e l'esperienza. L'ombra è l'irrequietezza",
  6: "l'amore e la cura: chi protegge la famiglia e cerca bellezza e giustizia. L'ombra è caricarsi dei pesi degli altri",
  7: "la ricerca interiore: chi studia, medita e cerca la verità nascosta. L'ombra è chiudersi in solitudine",
  8: "la forza e la realizzazione: chi sa governare il mondo materiale e il denaro. L'ombra è la durezza",
  9: "il compimento e la compassione: chi chiude i cicli e serve qualcosa di più grande. L'ombra è non saper lasciare andare",
  11: "numero maestro dell'intuizione: un canale tra visibile e invisibile, ispirato e sensibile. L'ombra è la tensione nervosa",
  22: "numero maestro del costruttore: chi trasforma grandi visioni in opere concrete. L'ombra è la paura di non esserne all'altezza",
  33: "numero maestro del maestro guaritore: amore che insegna e consola. L'ombra è il sacrificio di sé"
};
const PITAGORA = { a:1,j:1,s:1, b:2,k:2,t:2, c:3,l:3,u:3, d:4,m:4,v:4, e:5,n:5,w:5, f:6,o:6,x:6, g:7,p:7,y:7, h:8,q:8,z:8, i:9,r:9 };
const CALDEO = { a:1,i:1,j:1,q:1,y:1, b:2,k:2,r:2, c:3,g:3,l:3,s:3, d:4,m:4,t:4, e:5,h:5,n:5,x:5, u:6,v:6,w:6, o:7,z:7, f:8,p:8 };
function riduciNum(n, maestri = true) { while (n > 9 && !(maestri && (n === 11 || n === 22 || n === 33))) n = String(n).split("").reduce((a, c) => a + +c, 0); return n; }
const soloLettere = t => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
function dataNelTesto(t) {
  let m = t.match(/\b(\d{1,2})\s*[\/\.\-]\s*(\d{1,2})\s*[\/\.\-]\s*(\d{4}|\d{2})\b/);
  if (m) { let y = +m[3]; if (y < 100) y += y > (new Date().getFullYear() % 100) ? 1900 : 2000; return { g: +m[1], m: +m[2], a: y }; }
  m = t.toLowerCase().match(/\b(\d{1,2}|primo)\s*(?:°|º)?\s*(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(?:del\s+)?(\d{4})\b/);
  if (m) return { g: m[1] === "primo" ? 1 : +m[1], m: MESI_NUM.indexOf(m[2]) + 1, a: +m[3] };
  return null;
}
function nomeNelTesto(t) {
  const pulito = t.replace(/\b\d[\d\s\/\.\-]*\b/g, " ").replace(new RegExp("\\b(" + MESI_NUM.join("|") + ")\\b", "gi"), " ");
  let m = pulito.match(/\b(?:mi chiamo|chiamo|nome è|nome e|si chiama|di nome)\s+([\p{L}']+(?:\s+[\p{L}']+){0,3})/iu);
  if (!m) m = pulito.match(/\b(?:di|per|a)\s+((?:\p{Lu}[\p{L}']+)(?:\s+\p{Lu}[\p{L}']+){0,3})/u);
  if (!m) return "";
  return m[1].split(/\s+/).filter(w => !/^(nato|nata|nati|il|del|e|ed|la|mia|mio|numerologia|antica|nascita|data|sono)$/i.test(w)).join(" ").trim();
}
function calcolaNumerologia(nome, d) {
  const ris = {};
  if (d) {
    ris.vita = riduciNum(riduciNum(d.g) + riduciNum(d.m) + riduciNum(d.a));
    ris.giorno = riduciNum(d.g);
    ris.anno = riduciNum(riduciNum(d.g, false) + riduciNum(d.m, false) + riduciNum(new Date().getFullYear(), false), false);
  }
  const l = soloLettere(nome || "");
  if (l) {
    const somma = (tab, f) => [...l].filter(f).reduce((a, c) => a + (tab[c] || 0), 0);
    const voc = c => "aeiou".includes(c);
    ris.destino = riduciNum(somma(PITAGORA, () => true));
    ris.anima = riduciNum(somma(PITAGORA, voc));
    ris.personalita = riduciNum(somma(PITAGORA, c => !voc(c)));
    ris.caldeoComposto = somma(CALDEO, () => true);
    ris.caldeo = riduciNum(ris.caldeoComposto, false);
  }
  return ris;
}
const artN = n => (n === 1 || n === 8 || n === 11 ? "l'" : "il ") + n;
const breveNum = n => SIGNIF_NUM[n].split(":")[0];
function numerologiaVoce(testo) {
  const t = testo || "";
  if (/attitudine|(giornata|oggi).{0,30}numerolog|numerolog.{0,30}(oggi|giornata)|giorno personale|com'è la mia giornata|come sarà (la mia giornata|oggi)/i.test(t)) {
    const g = giornataNumerologica(); if (g) return g;
    attesaNumerologia = true;
    return { dici: "Per darti l'attitudine di ogni giorno mi serve la tua data di nascita. Dimmela una volta, per esempio dodici marzo millenovecentosettantuno, e la ricordo io." };
  }
  const chiede = /numerolog|numero del destino|sentiero di vita|numeri? (?:della mia|di) (?:nascita|nome)/i.test(t);
  if (!chiede && !(attesaNumerologia && (dataNelTesto(t) || nomeNelTesto(t) || /mi chiamo/i.test(t)))) return null;
  if (chiede && /(approfond|spiega|cosa signific|perch)/i.test(t) && hist.some(h => /NUMEROLOGIA/.test(h.content || ""))) return null;   /* approfondire: risponde Uriel */
  const per_me = /\b(mia|mio|me)\b/i.test(t) || attesaNumerologia;
  let d = dataNelTesto(t), nome = nomeNelTesto(t);
  if (per_me && !nome && cfg.numNome) nome = cfg.numNome;
  if (per_me && !d) d = datiNascita();
  if (per_me && /^christian$/i.test(nome || "")) nome = "Christian Sacchetti";
  if (per_me && !nome) { const mm = (cfg.me || "").match(/mi chiamo\s+([\p{L}']+(?:\s+\p{Lu}[\p{L}']+){0,3})/iu); if (mm) nome = /^christian$/i.test(mm[1]) ? "Christian Sacchetti" : mm[1]; }
  if (!nome && !d) {
    attesaNumerologia = true;
    return { dici: "Per la numerologia dimmi il tuo nome completo, nome e cognome, e la data di nascita, per esempio dodici marzo millenovecentosettantuno." };
  }
  attesaNumerologia = false;
  if (per_me) { if (nome) cfg.numNome = nome; if (d) cfg.numData = d; salva(); }
  const r = calcolaNumerologia(nome, d);
  const parti = [], righe = ["NUMEROLOGIA ANTICA" + (nome ? " di " + nome : "") + (d ? ", nato il " + d.g + " " + MESI_NUM[d.m - 1] + " " + d.a : "")];
  if (d) {
    parti.push("Il tuo sentiero di vita è " + artN(r.vita) + ", " + SIGNIF_NUM[r.vita] + ".");
    righe.push("Sentiero di vita: " + r.vita + " — " + SIGNIF_NUM[r.vita], "Numero del giorno: " + r.giorno + " — " + breveNum(r.giorno), "Anno personale " + new Date().getFullYear() + ": " + r.anno + " — " + breveNum(r.anno));
  }
  if (nome) {
    parti.push("Il numero del destino, dal nome, è " + artN(r.destino) + ": " + breveNum(r.destino) + ". L'anima, dalle vocali, è " + artN(r.anima) + ", " + breveNum(r.anima) + ". La personalità, dalle consonanti, è " + artN(r.personalita) + ".");
    parti.push("Con il metodo caldeo, il più antico, il nome vale " + r.caldeoComposto + ", che si riduce " + (r.caldeo === 1 || r.caldeo === 8 ? "all'" : "al ") + r.caldeo + ": " + breveNum(r.caldeo) + ".");
    righe.push("Destino (nome, pitagorico): " + r.destino + " — " + SIGNIF_NUM[r.destino], "Anima (vocali): " + r.anima + " — " + breveNum(r.anima), "Personalità (consonanti): " + r.personalita + " — " + breveNum(r.personalita), "Metodo caldeo: " + r.caldeoComposto + " → " + r.caldeo + " — " + breveNum(r.caldeo));
  }
  if (d) parti.push("Quest'anno sei nel tuo anno personale, " + artN(r.anno) + ", " + breveNum(r.anno) + ".");
  if (!nome) parti.push("Se mi dici anche nome e cognome, calcolo il numero del destino.");
  if (!d) parti.push("Se mi dici anche la data di nascita, calcolo il sentiero di vita.");
  parti.push("Vuoi che approfondisca uno di questi numeri?");
  return { dici: parti.join(" "), mostra: righe.join("\n") + "\n\n" + parti.slice(-1)[0] };
}

/* ---------- GIORNATA NUMEROLOGICA: l'attitudine di ogni giorno dalla data di nascita di Christian ---------- */
const GIORNO_NUM = {
  1: "giorno di inizi. Buono per prendere una decisione, cominciare qualcosa di nuovo e fare il primo passo senza aspettare gli altri",
  2: "giorno di ascolto e di accordi. Meglio collaborare che imporsi: una parola gentile oggi apre più porte della fretta",
  3: "giorno di parola e creatività. Buono per comunicare, scrivere, incontrare persone e lasciare spazio alla leggerezza",
  4: "giorno di lavoro concreto. Metti ordine, sistema le cose pratiche e porta avanti un passo alla volta quello che hai iniziato",
  5: "giorno di movimento e di cambiamento. Resta flessibile, accogli gli imprevisti e concediti un po' di libertà",
  6: "giorno di cura e di affetti. Dedica tempo alla famiglia e alle persone care, e cerca armonia in casa e nei rapporti",
  7: "giorno di riflessione. Rallenta, ascolta la tua intuizione, studia o medita: le risposte oggi arrivano dal silenzio",
  8: "giorno di forza e di risultati. Buono per il lavoro, i soldi e le decisioni importanti: agisci con fermezza ma con giustizia",
  9: "giorno di chiusura e di compassione. Porta a termine, lascia andare quello che non serve più e fai un gesto generoso",
  11: "giorno maestro di intuizione. Fidati dei segnali e delle sensazioni sottili, ma proteggi la tua calma",
  22: "giorno maestro del costruttore. Puoi dare forma concreta a un progetto grande: pensa in grande e agisci con metodo"
};
function datiNascita() {
  if (cfg.numData) return cfg.numData;
  const d = dataNelTesto(cfg.me || ""); if (d) { cfg.numData = d; salva(); }
  return d;
}
function giornataNumerologica() {
  const d = datiNascita(); if (!d) return null;
  const oggi = new Date();
  const annoP = riduciNum(riduciNum(d.g, false) + riduciNum(d.m, false) + riduciNum(oggi.getFullYear(), false), false);
  const meseP = riduciNum(annoP + riduciNum(oggi.getMonth() + 1, false), false);
  let giornoP = riduciNum(meseP + riduciNum(oggi.getDate(), false) + 0, true);
  if (giornoP === 33) giornoP = 6;
  const testo = "Oggi per la numerologia il tuo giorno personale è " + artN(giornoP) + ": " + GIORNO_NUM[giornoP] + ".";
  return { dici: testo, mostra: "GIORNATA NUMEROLOGICA · " + oggi.toLocaleDateString("it-IT") + "\nGiorno personale " + giornoP + " (mese personale " + meseP + ", anno personale " + annoP + ")\n" + GIORNO_NUM[giornoP] + "." };
}
/* la prima apertura di ogni giorno, il saluto contiene anche l'attitudine della giornata */
function giornataDaDire() {
  if (cfg.numGiornoDetto === oggiISO()) return null;
  const g = giornataNumerologica(); if (!g) return null;
  cfg.numGiornoDetto = oggiISO(); salva(); return g;
}

/* ---------- GEMINI IN UNA VOLTA (traduzioni e immagini): risposta intera, senza ricerca ---------- */
async function geminiUnaVolta(parts, sistema, maxTok = 1200) {
  if (!cfg.gkey || !navigator.onLine) throw new Error("serve internet e la chiave di Gemini");
  let ultimo = "";
  for (const modello of GEMINI_MODELLI) {
    const body = { system_instruction: { parts: [{ text: sistema }] }, contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: Math.max(maxTok, 4096), temperature: 0.3 } };
    if (/^gemini-3/.test(modello)) body.generationConfig.thinkingConfig = { thinkingLevel: "low" };
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modello}:generateContent`, { method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.gkey }, body: JSON.stringify(body) });
      if (!r.ok) { ultimo = modello + " " + r.status; continue; }
      const j = await r.json();
      const testo = (j.candidates?.[0]?.content?.parts || []).filter(x => x.text && !x.thought).map(x => x.text).join("").trim();
      if (testo) return testo;
    } catch (e) { ultimo = String(e && e.message || e); }
    finally { clearTimeout(t); }
  }
  throw new Error(ultimo || "nessuna risposta");
}

/* ---------- TRADUTTORE: "traduci in inglese…", "come si dice … in spagnolo" ---------- */
const RX_TRADUCI = /\b(tradu[cz]\w*|come si dice|come si scrive|come si pronuncia|cosa vuol dire|che significa)\b/i;
const RX_LINGUE = /\b(in|dall'|dal|da)\s*(inglese|spagnolo|francese|tedesco|portoghese|russo|cinese|giapponese|arabo|olandese|greco|polacco|rumeno|ucraino|turco|albanese|hindi|coreano|svedese|italiano)\b/i;
async function traduttoreVoce(testo, online) {
  if (!RX_TRADUCI.test(testo)) return null;
  if (/(cosa vuol dire|che significa)/i.test(testo) && !RX_LINGUE.test(testo) && !/[a-z]{3,}\s+[a-z]{3,}/i.test(testo.replace(/cosa vuol dire|che significa/i, ""))) return null;
  if (!online) return { dici: "Per tradurre mi serve internet. Appena c'è, chiedimelo di nuovo." };
  status.textContent = "Traduco…";
  const sistema = "Sei un traduttore preciso. Ricevi una richiesta detta a voce in italiano. Capisci quale testo tradurre e in quale lingua. " +
    "Se la lingua di arrivo non è indicata: se il testo è in italiano traduci in inglese, altrimenti traduci in italiano. " +
    "Rispondi in questo formato, senza altro: sulla prima riga solo la traduzione; sulla seconda riga, se la lingua di arrivo non usa l'alfabeto latino, la pronuncia scritta all'italiana; " +
    "sull'ultima riga, che inizia con NOTA:, al massimo una frase in italiano se c'è una sfumatura importante (altrimenti niente NOTA).";
  try {
    const out = await geminiUnaVolta([{ text: testo }], sistema, 600);
    const righe = out.split("\n").map(r => r.trim()).filter(Boolean);
    const nota = righe.find(r => /^NOTA:/i.test(r)); const corpo = righe.filter(r => !/^NOTA:/i.test(r));
    const dici = corpo.join(". ") + (nota ? ". " + nota.replace(/^NOTA:\s*/i, "") : "");
    return { dici, mostra: "TRADUZIONE\n" + corpo.join("\n") + (nota ? "\n\n" + nota.replace(/^NOTA:\s*/i, "") : "") };
  } catch (e) { return { dici: "Non riesco a tradurre adesso: " + String(e.message || e).slice(0, 60) + ". Riprova tra poco." }; }
}

/* ---------- IMMAGINI: con il pulsante fotocamera Uriel guarda una foto e la descrive ----------
   Se nel campo di testo c'è una domanda ("che pianta è?", "traduci il cartello"), risponde a quella. */
async function riduciFoto(file) {
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("foto non leggibile")); i.src = URL.createObjectURL(file); });
  const lato = 1280, k = Math.min(1, lato / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(img.src);
  return cv.toDataURL("image/jpeg", 0.85).split(",")[1];
}
async function guardaFoto(file) {
  if (busy) return;
  const domanda = ($("q").value || "").trim(); $("q").value = "";
  if (!cfg.gkey || !navigator.onLine) { reply.textContent = "Per guardare le foto mi serve internet e la chiave di Gemini."; if (cfg.speak) diciFrase(reply.textContent); return; }
  busy = true; send.disabled = true; zittisci(); tDomanda = Date.now(); primaVoceDetta = false;
  said.textContent = "Tu: [foto]" + (domanda ? " " + domanda : ""); reply.textContent = ""; src.textContent = "";
  go("think", "Guardo la foto…");
  try {
    const b64 = await riduciFoto(file);
    const sistema = istruzioni("") + "\n\nTi è stata mostrata una foto. Rispondi in italiano, breve e chiaro, come a voce. Se c'è del testo in un'altra lingua, traducilo. Se è una pianta, un animale, un oggetto o un luogo, riconoscilo e di' quanto ne sei sicuro.";
    const out = await geminiUnaVolta([{ inline_data: { mime_type: "image/jpeg", data: b64 } }, { text: domanda || "Cosa vedi in questa foto?" }], sistema, 900);
    const pulito = out.replace(/[*_#`>|~]+/g, "").trim();
    reply.textContent = pulito;
    if (cfg.speak) { go("speak", ""); for (const f of frasi(pulito)) diciFrase(f); }
    hist.push({ role: "user", content: "[Ti ho mostrato una foto]" + (domanda ? " " + domanda : "") }, { role: "assistant", content: pulito }); salvaStoria();
  } catch (e) {
    reply.textContent = "Non sono riuscito a guardare la foto: " + String(e && e.message || e).slice(0, 80) + ".";
    if (cfg.speak) diciFrase(reply.textContent);
  }
  await fineTurno();
}
$("foto-btn").addEventListener("click", () => { sbloccaLettore(); $("foto-file").value = ""; $("foto-file").click(); });
$("foto-file").addEventListener("change", () => { const f = $("foto-file").files[0]; if (f) guardaFoto(f); });
