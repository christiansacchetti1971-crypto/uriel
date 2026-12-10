/* =====================================================================
   URIEL — memoria personale, note e promemoria.
   Tutto resta salvato su questo telefono. Funziona anche senza internet
   e senza cervello caricato: i comandi li capisce questo file, da solo.

   Esempi di frasi:
     "Ricorda che mi chiamo Christian"        → memoria
     "Dimentica che vivo a Bologna"           → toglie dalla memoria
     "Cosa ricordi di me?"                    → legge la memoria
     "Segnati che devo comprare il pane"      → nota
     "Leggimi le note" / "Cancella la nota del pane"
     "Ricordami di chiamare mamma domani alle 9"   → promemoria
     "Ricordami tra 20 minuti di spegnere il forno"
     "Che promemoria ho?" / "Cosa devo fare domani?"
     "Cancella il promemoria della mamma"
   ===================================================================== */

const CHIAVE = "uriel.agenda.v1";
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const NUMERI = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19, venti: 20, ventuno: 21, ventidue: 22, ventitre: 23, "ventitré": 23, venticinque: 25, trenta: 30, quaranta: 40, quarantacinque: 45, cinquanta: 50 };
const RX_NUM = "(\\d{1,3}|" + Object.keys(NUMERI).sort((a, b) => b.length - a.length).join("|") + ")";
const num = x => /^\d+$/.test(x) ? +x : NUMERI[x.toLowerCase()];

/* ---------- capire "quando" in una frase italiana ---------- */
export function capisciQuando(frase, ora = new Date()) {
  let s = " " + frase.replace(/[’`]/g, "'") + " ";
  const togli = re => { const x = s.match(re); if (x) s = s.slice(0, x.index) + " " + s.slice(x.index + x[0].length); return x; };
  const resto = () => s.replace(/\s+/g, " ").replace(/\s+([,.!?])/g, "$1").trim();
  let x;

  /* relativo: "tra 10 minuti", "fra un'ora", "tra mezz'ora", "tra 2 giorni" */
  let piu = null;
  if ((x = togli(/\s(?:tra|fra)\s+mezz'?\s?ora\b/i))) piu = 30;
  else if ((x = togli(/\s(?:tra|fra)\s+un\s+quarto\s+d'?\s?ora\b/i))) piu = 15;
  else if ((x = togli(/\s(?:tra|fra)\s+un'?\s?ora(\s+e\s+mezz[ao])?\b/i))) piu = 60 + (x[1] ? 30 : 0);
  else if ((x = togli(new RegExp("\\s(?:tra|fra)\\s+" + RX_NUM + "\\s+(minut[oi]|or[ae]|giorn[oi]|settiman[ae])(\\s+e\\s+mezz[ao])?\\b", "i")))) {
    const n = num(x[1]), u = x[2].toLowerCase()[0];
    piu = n * (u === "m" ? 1 : u === "o" ? 60 : u === "g" ? 1440 : 10080) + (x[3] && u === "o" ? 30 : 0);
  }
  if (piu != null) return { quando: new Date(ora.getTime() + piu * 60000), resto: resto() };

  const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate());
  const aggiungi = (d, g) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + g);
  let giorno = null, parte = null, h = null, m = 0;

  if ((x = togli(/\s(stasera|stamattina|stamani|stanotte|stavolta)\b/i)) && !/stavolta/i.test(x[1])) {
    giorno = oggi; parte = { stasera: "sera", stamattina: "mattina", stamani: "mattina", stanotte: "notte" }[x[1].toLowerCase()];
  } else if ((x = togli(/\sdomattina\b/i))) { giorno = aggiungi(oggi, 1); parte = "mattina"; }
  else if ((x = togli(/\sdopo\s?domani\b/i))) giorno = aggiungi(oggi, 2);
  else if ((x = togli(/\s(?:per\s+)?domani\b/i))) giorno = aggiungi(oggi, 1);
  else if ((x = togli(/\s(?:per\s+)?oggi\b/i))) giorno = oggi;
  else if ((x = togli(/\s(?:(?:il|la|per|di)\s+)?(luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)(\s+prossim[oa])?\b/i))) {
    const w = GIORNI.findIndex(g => g.slice(0, 5) === x[1].toLowerCase().slice(0, 5));
    let d = (w - ora.getDay() + 7) % 7; if (d === 0) d = 7;
    giorno = aggiungi(oggi, d);
  } else if ((x = togli(new RegExp("\\s(?:(?:il|per\\s+il|entro\\s+il)\\s+)?(primo|\\d{1,2})(?:\\s+(" + MESI.join("|") + ")|\\/(\\d{1,2}))(?:\\s+(\\d{4}))?\\b", "i")))) {
    const g = x[1].toLowerCase() === "primo" ? 1 : +x[1];
    const mese = x[2] ? MESI.indexOf(x[2].toLowerCase()) : +x[3] - 1;
    let anno = x[4] ? +x[4] : ora.getFullYear();
    let d = new Date(anno, mese, g);
    if (!x[4] && d < oggi) d = new Date(anno + 1, mese, g);
    if (mese >= 0 && mese < 12 && g >= 1 && g <= 31) giorno = d;
  } else if ((x = togli(/\s(?:il|per\s+il|entro\s+il)\s+(\d{1,2})\b(?!\s*(?:minut|or[ae]\b|giorn|euro|anni|volt|pezz|chil|litr|grammi|metri))/i))) {
    const g = +x[1];
    if (g >= 1 && g <= 31) {
      let d = new Date(ora.getFullYear(), ora.getMonth(), g);
      if (d < oggi) d = new Date(ora.getFullYear(), ora.getMonth() + 1, g);
      giorno = d;
    }
  }

  /* ora del giorno */
  if ((x = togli(/\s(?:a|per|verso)\s+mezzogiorno\b/i))) h = 12;
  else if ((x = togli(/\s(?:a|per|verso)\s+mezzanotte\b/i))) { h = 23; m = 59; }
  else if ((x = togli(/\s(?:all'\s?|verso\s+l'\s?|per\s+l'\s?)una(?:\s+e\s+(mezz[ao]|un\s+quarto))?\b/i))) { h = 13; m = x[1] ? (/quarto/i.test(x[1]) ? 15 : 30) : 0; }
  else if ((x = togli(new RegExp("\\s(?:alle|per\\s+le|verso\\s+le|entro\\s+le|dalle)\\s+(?:ore\\s+)?" + RX_NUM + "(?:[:.,](\\d{2}))?(?:\\s+e\\s+(mezz[ao]|un\\s+quarto|tre\\s+quarti|" + RX_NUM.slice(1, -1) + "))?(\\s+meno\\s+un\\s+quarto)?\\b", "i")))) {
    h = num(x[1]);
    if (x[2]) m = +x[2];
    else if (x[3]) m = /mezz/i.test(x[3]) ? 30 : /tre\s+quarti/i.test(x[3]) ? 45 : /quarto/i.test(x[3]) ? 15 : num(x[3]) || 0;
    if (x[4]) { h -= 1; m = 45; }
    if (h == null || h > 24 || m > 59) { h = null; m = 0; }
    if (h === 24) h = 0;
  }
  if ((x = togli(/\s(?:di|del|la|in|nel)?\s*(mattin[ao]|pomeriggio|sera|notte)\b/i))) parte = parte || x[1].toLowerCase().replace("mattino", "mattina");

  if (!giorno && h == null && !parte) return { quando: null, resto: frase.trim() };

  if (h == null) h = { mattina: 9, pomeriggio: 15, sera: 20, notte: 22 }[parte] ?? 9;
  else if ((parte === "pomeriggio" || parte === "sera") && h < 12) h += 12;
  else if (!parte && h >= 1 && h <= 7) h += 12;          /* "alle 3" → le 15 */

  let quando = new Date((giorno || oggi).getFullYear(), (giorno || oggi).getMonth(), (giorno || oggi).getDate(), h, m);
  if (quando <= ora) {
    if (!giorno) quando = new Date(quando.getTime() + 86400000);
    else if (giorno.getTime() === oggi.getTime()) quando = new Date(ora.getTime() + 60 * 60000);
  }
  return { quando, resto: resto() };
}

/* "domani alle 9", "lunedì 14 dicembre alle 18:30" */
export function diciQuando(d, ora = new Date()) {
  const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate());
  const g = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - oggi) / 86400000);
  const giorno = g === 0 ? "oggi" : g === 1 ? "domani" : g === 2 ? "dopodomani"
    : g > 0 && g < 7 ? GIORNI[d.getDay()]
    : GIORNI[d.getDay()] + " " + d.getDate() + " " + MESI[d.getMonth()] + (d.getFullYear() !== ora.getFullYear() ? " " + d.getFullYear() : "");
  const hh = d.getHours(), mm = d.getMinutes();
  return giorno + (hh === 1 ? " all'una" : " alle " + hh) + (mm ? ":" + String(mm).padStart(2, "0") : "");
}

/* ---------- confronto tra frasi ---------- */
const VUOTE = new Set("il lo la i gli le un uno una di a da in con su per tra fra e o ma che del della dei delle al alla nel nella mi ti si ci mio mia nota note promemoria quella quello".split(" "));
function parole(t) {
  return (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length > 1 && !VUOTE.has(w));
}
function piuSimile(lista, frase) {
  const q = parole(frase);
  if (!q.length) return null;
  let meglio = null, punti = 0;
  for (const el of lista) {
    const p = parole(el.testo);
    const sc = q.filter(w => p.some(x => x === w || (w.length >= 5 && x.slice(0, 5) === w.slice(0, 5)))).length / q.length;
    if (sc > punti) { punti = sc; meglio = el; }
  }
  return punti >= 0.5 ? meglio : null;
}

const pulisciTesto = t => t.replace(/^[\s,:;.\-–]+|[\s,;:\-–]+$/g, "").replace(/[.!]+$/, "").replace(/^(?:di|che|a|per|da)\s+/i, "").trim();
const maiuscola = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const elenco = (arr, max = 8) => arr.slice(0, max).map(x => maiuscola(x.replace(/[.!]+$/, "")) + ".").join(" ") + (arr.length > max ? ` E altre ${arr.length - max}.` : "");

/* ---------- l'agenda ---------- */
export function creaAgenda(memoria = globalThis.localStorage) {
  let d = { ricordi: [], note: [], promemoria: [] };
  try { Object.assign(d, JSON.parse(memoria?.getItem(CHIAVE) || "{}")); } catch (e) {}
  const salva = () => { try { memoria?.setItem(CHIAVE, JSON.stringify(d)); } catch (e) {} };
  const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const inSospeso = () => d.promemoria.filter(p => !p.avvisato).sort((a, b) => (a.scade ?? Infinity) - (b.scade ?? Infinity));

  function aggiungiRicordo(testo) {
    testo = pulisciTesto(testo);
    if (!testo) return "Non ho capito cosa devo ricordare. Prova a dire: ricorda che, e poi la cosa.";
    if (!d.ricordi.some(r => r.testo.toLowerCase() === testo.toLowerCase())) { d.ricordi.push({ id: nuovoId(), testo, quando: Date.now() }); d.ricordi = d.ricordi.slice(-200); salva(); }
    return `Va bene, me lo ricordo: ${testo}.`;
  }
  function aggiungiNota(testo) {
    testo = pulisciTesto(testo);
    if (!testo) return "Non ho capito cosa devo segnare. Prova a dire: segnati che, e poi la cosa.";
    d.note.push({ id: nuovoId(), testo, quando: Date.now() }); salva();
    return `Segnato: ${testo}.`;
  }
  function aggiungiPromemoria(testo, quando, ora) {
    testo = pulisciTesto(testo);
    if (!testo) return { risposta: "Non ho capito di cosa vuoi che ti ricordi. Prova a dire: ricordami di, e poi la cosa e quando." };
    const p = { id: nuovoId(), testo, scade: quando ? quando.getTime() : null, creato: Date.now(), avvisato: false };
    d.promemoria.push(p); salva();
    if (!quando) return { risposta: `D'accordo, l'ho messo tra le cose da fare: ${testo}. Se vuoi un orario, dimmi anche quando.` };
    return { risposta: `Fatto. ${maiuscola(diciQuando(quando, ora))} ti ricordo: ${testo}.`, promemoria: p };
  }
  function leggiPromemoria(filtro, ora) {
    let l = inSospeso();
    const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate()).getTime();
    let nomeGiorno = "";
    if (filtro) {
      const off = { oggi: 0, stasera: 0, domani: 1, dopodomani: 2 }[filtro];
      if (off != null) { const a = oggi + off * 86400000; l = l.filter(p => p.scade != null && p.scade >= a && p.scade < a + 86400000); nomeGiorno = filtro === "stasera" ? "oggi" : filtro; }
      else if (filtro === "settimana") { l = l.filter(p => p.scade != null && p.scade < oggi + 7 * 86400000); nomeGiorno = "nei prossimi sette giorni"; }
    }
    if (!l.length) return nomeGiorno ? `Per ${nomeGiorno === "nei prossimi sette giorni" ? "i prossimi sette giorni" : nomeGiorno} non hai promemoria.` : "Non hai promemoria in sospeso.";
    const righe = l.map(p => p.scade != null ? `${diciQuando(new Date(p.scade), ora)}: ${p.testo}` : `senza orario: ${p.testo}`);
    return (l.length === 1 ? "Hai un promemoria. " : `Hai ${l.length} promemoria. `) + elenco(righe);
  }
  function cancella(lista, chiave, frase, nome) {
    const arr = lista === "promemoria" ? inSospeso() : d[lista];
    if (!arr.length) return `Non hai ${nome.plurale}.`;
    let el = null;
    if (/^(?:l'?\s?ultim[oa]|quell[oa] di prima)$/i.test(frase.trim()) || !frase.trim()) el = lista === "promemoria" ? [...arr].sort((a, b) => b.creato - a.creato)[0] : arr[arr.length - 1];
    else el = piuSimile(arr, frase);
    if (!el) return `Non trovo ${nome.uno} che parla di ${frase}. Prova con altre parole, oppure guarda nelle impostazioni.`;
    d[lista] = d[lista].filter(x => x.id !== el.id); salva();
    return `Ho cancellato ${nome.det}: ${el.testo}.`;
  }

  /* Prova a capire se la frase è un comando di memoria o agenda.
     Restituisce { risposta, promemoria? } oppure null se non è un comando. */
  function comando(frase, ora = new Date()) {
    let t = (frase || "").replace(/[’`]/g, "'").trim()
      .replace(/^(?:(?:ehi|ciao|senti|ascolta|allora|ok|okay)[\s,]+)*(?:uriel[\s,:]+)?/i, "")
      .replace(/^(?:(?:per\s+favore|per\s+piacere|puoi|potresti|vorrei\s+che|voglio\s+che)[\s,]+)+/i, "");
    let x;

    /* --- memoria --- */
    if (/^(?:cosa|che\s+cosa|che)\s+(?:ricordi|sai|hai\s+memorizzato|ti\s+ricordi)\s+(?:di\s+me|su\s+di\s+me|della\s+mia\s+vita)\b/i.test(t) || /^(?:dimmi|leggimi)\s+(?:cosa\s+ricordi|i\s+(?:tuoi\s+)?ricordi|la\s+(?:tua\s+)?memoria)\b/i.test(t)) {
      return { risposta: d.ricordi.length ? "Ecco cosa ricordo di te. " + elenco(d.ricordi.map(r => r.testo), 15) : "Per ora non ho memorizzato niente. Se vuoi che mi ricordi qualcosa, dimmi: ricorda che, e poi la cosa." };
    }
    if ((x = t.match(/^(?:dimentica(?:ti)?|scordati|cancella\s+dalla\s+(?:tua\s+)?memoria|togli\s+dalla\s+(?:tua\s+)?memoria)\s+(?:che\s+|di\s+|il\s+fatto\s+che\s+)?(.*)$/i))) {
      if (/^tutto\b/i.test(x[1])) return { risposta: "Per cancellare tutta la memoria apri le impostazioni: lì trovi il pulsante apposta, così non succede per sbaglio." };
      if (!d.ricordi.length) return { risposta: "Non ho niente in memoria da dimenticare." };
      const el = piuSimile(d.ricordi, x[1]);
      if (!el) return { risposta: `Non trovo niente in memoria su ${pulisciTesto(x[1]) || "questo"}.` };
      d.ricordi = d.ricordi.filter(r => r.id !== el.id); salva();
      return { risposta: `Ok, l'ho dimenticato: ${el.testo}.` };
    }

    /* --- leggere note e promemoria --- */
    if (/^(?:leggi(?:mi)?|dimmi|elenca(?:mi)?|ripetimi|quali\s+sono|che|cosa\s+c'è\s+nelle|mostrami|fammi\s+sentire)\s+(?:le\s+|tutte\s+le\s+)?(?:mie\s+)?(?:note|appunti)\b/i.test(t) || /^(?:che|quali)\s+note\s+ho\b/i.test(t)) {
      return { risposta: d.note.length ? (d.note.length === 1 ? "Hai una nota. " : `Hai ${d.note.length} note. `) + elenco(d.note.map(n => n.testo), 10) : "Non hai note. Per aggiungerne una dimmi: segnati che, e poi la cosa." };
    }
    const filtroDi = s => (s.match(/\b(oggi|stasera|dopodomani|domani|settimana)\b/i) || [])[1]?.toLowerCase();
    if (/^(?:leggi(?:mi)?|dimmi|elenca(?:mi)?|ripetimi|quali\s+sono|che|quanti|mostrami)\s+(?:i\s+|tutti\s+i\s+)?(?:miei\s+)?(?:promemoria|impegni|appuntamenti)\b/i.test(t) || /^(?:che|quali)\s+(?:promemoria|impegni|appuntamenti)\s+ho\b/i.test(t) || /^ho\s+(?:dei\s+|qualche\s+)?(?:promemoria|impegni|appuntamenti)\b/i.test(t)) {
      return { risposta: leggiPromemoria(filtroDi(t), ora) };
    }
    if ((x = t.match(/^(?:cosa|che\s+cosa)\s+(?:devo\s+fare|ho\s+da\s+fare|ho\s+in\s+programma|c'è\s+in\s+programma|ho\s+in\s+agenda)(?:\s+(?:per\s+)?(oggi|stasera|domani|dopodomani|questa\s+settimana))?\s*[?.!]*$/i))) {
      return { risposta: leggiPromemoria(x[1] ? filtroDi(x[1]) : null, ora) };
    }

    /* --- cancellare note e promemoria --- */
    if ((x = t.match(/^(?:cancella|elimina|togli|rimuovi|leva)\s+(?:tutte\s+le\s+(?:mie\s+)?note|tutti\s+gli\s+appunti)\s*[.!]*$/i))) {
      const n = d.note.length; d.note = []; salva();
      return { risposta: n ? `Ho cancellato tutte le note, erano ${n}.` : "Non avevi note." };
    }
    if ((x = t.match(/^(?:cancella|elimina|togli|rimuovi|leva)\s+tutti\s+i\s+(?:miei\s+)?promemoria\s*[.!]*$/i))) {
      const n = inSospeso().length; d.promemoria = []; salva();
      return { risposta: n ? `Ho cancellato tutti i promemoria, erano ${n}.` : "Non avevi promemoria." };
    }
    if ((x = t.match(/^(?:cancella|elimina|togli|rimuovi|leva)\s+(?:la\s+|l'\s?)?(?:nota|appunto|(ultima)\s+nota)(?:\s+(?:del|della|dello|dei|delle|degli|di|su|sul|sulla|che\s+dice|con|che\s+parla\s+di))?\s*(.*)$/i))) {
      return { risposta: cancella("note", "testo", x[1] ? "l'ultima" : x[2].replace(/[.!?]+$/, ""), { plurale: "note", uno: "una nota", det: "la nota" }) };
    }
    if ((x = t.match(/^(?:cancella|elimina|togli|rimuovi|leva|annulla)\s+(?:il\s+|l'\s?)?(?:promemoria|(ultimo)\s+promemoria|impegno|appuntamento)(?:\s+(?:del|della|dello|dei|delle|degli|di|su|sul|sulla|per|che\s+dice|con))?\s*(.*)$/i))) {
      return { risposta: cancella("promemoria", "testo", x[1] ? "l'ultimo" : x[2].replace(/[.!?]+$/, ""), { plurale: "promemoria in sospeso", uno: "un promemoria", det: "il promemoria" }) };
    }

    /* --- promemoria --- */
    if ((x = t.match(/^(?:ricordami|ricordati\s+di|ricorda(?:mi)?\s+di|fammi\s+ricordare|mettimi|metti|imposta(?:mi)?|crea(?:mi)?|aggiungi)\s*(?:un\s+)?(?:promemoria|avviso|sveglia)?\s*(?:per|di|che|:)?\s+(.+)$/i)) && /^(?:ricordami|ricordati|ricorda|fammi)/i.test(t) || (x = t.match(/^(?:mettimi|metti|imposta(?:mi)?|crea(?:mi)?|aggiungi)\s+(?:un\s+)?(?:promemoria|avviso)\s*(?:per|di|che|:)?\s*(.+)$/i)) || (x = t.match(/^promemoria\s*[:,]?\s+(.+)$/i))) {
      const { quando, resto } = capisciQuando(x[1], ora);
      return aggiungiPromemoria(resto, quando, ora);
    }

    /* --- memoria e note, che diventano promemoria se c'è un "quando" --- */
    if ((x = t.match(/^(?:ricorda(?:ti)?|tieni\s+a\s+mente|memorizza|non\s+dimenticare|sappi)\s+(?:che|questo\s*:?)\s+(.+)$/i))) {
      const { quando, resto } = capisciQuando(x[1], ora);
      return quando ? aggiungiPromemoria(resto, quando, ora) : { risposta: aggiungiRicordo(x[1]) };
    }
    if ((x = t.match(/^(?:segna(?:ti|mi)?|annota(?:ti|mi)?|appunta(?:ti|mi)?|prendi\s+(?:nota|appunti)|scrivi(?:ti|mi)?\s+(?:che|una\s+nota|nelle\s+note)|aggiungi\s+(?:una\s+nota|alle\s+note|alla\s+lista)|nota\s*:)\s*(?:che|di|questo\s*:?|:)?\s*(.+)$/i))) {
      const { quando, resto } = capisciQuando(x[1], ora);
      return quando ? aggiungiPromemoria(resto, quando, ora) : { risposta: aggiungiNota(x[1]) };
    }
    return null;
  }

  /* Cosa sa Uriel, da mettere nelle istruzioni del cervello (breve, per i modelli piccoli). */
  function contesto(ora = new Date()) {
    const parti = [];
    if (d.ricordi.length) parti.push("COSE CHE LA PERSONA TI HA CHIESTO DI RICORDARE (scritte con le sue parole, in prima persona):\n" + d.ricordi.slice(-40).map(r => "- " + r.testo).join("\n"));
    const p = inSospeso().slice(0, 10);
    if (p.length) parti.push("PROMEMORIA IN SOSPESO:\n" + p.map(x => "- " + (x.scade != null ? diciQuando(new Date(x.scade), ora) + ": " : "senza orario: ") + x.testo).join("\n"));
    if (d.note.length) parti.push("NOTE DELLA PERSONA:\n" + d.note.slice(-15).map(n => "- " + n.testo).join("\n"));
    return parti.join("\n\n");
  }

  /* Promemoria arrivati all'ora giusta e non ancora detti. */
  function scaduti(ora = new Date()) {
    return d.promemoria.filter(p => !p.avvisato && p.scade != null && p.scade <= ora.getTime()).sort((a, b) => a.scade - b.scade);
  }
  function avvisato(ids) { for (const p of d.promemoria) if (ids.includes(p.id)) p.avvisato = true; d.promemoria = d.promemoria.filter(p => !p.avvisato || p.scade > Date.now() - 30 * 86400000); salva(); }

  return {
    comando, contesto, scaduti, avvisato,
    get ricordi() { return d.ricordi; },
    get note() { return d.note; },
    get promemoria() { return inSospeso(); },
    rimuovi(lista, id) { d[lista] = d[lista].filter(x => x.id !== id); salva(); },
    svuota(lista) { d[lista] = []; salva(); },
    ricarica() { try { d = { ricordi: [], note: [], promemoria: [], ...JSON.parse(memoria?.getItem(CHIAVE) || "{}") }; } catch (e) {} },
  };
}

/* File per il Calendario dell'iPhone: così il telefono avvisa anche ad app chiusa. */
export function fileCalendario(p) {
  const f = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "T" + String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0") + "00";
  const esc = s => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const inizio = new Date(p.scade), ora = new Date();
  const utc = ora.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Uriel//Promemoria//IT", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    "UID:" + p.id + "@uriel", "DTSTAMP:" + utc, "DTSTART:" + f(inizio), "DURATION:PT15M",
    "SUMMARY:" + esc(maiuscola(p.testo)), "DESCRIPTION:Promemoria di Uriel",
    "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:" + esc(maiuscola(p.testo)), "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}
