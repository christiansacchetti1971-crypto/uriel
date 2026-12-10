# Uriel — versione per iPhone, offline

Uriel ha due cervelli:
- **Online, gratis: Gemini di Google**, con la ricerca Google integrata in più lingue
  (italiano, inglese, cinese, russo, hindi) e traduzione in italiano. Serve una chiave
  gratuita da https://aistudio.google.com/apikey, da incollare nelle impostazioni.
- **Nel telefono: un modello open source (motore WebLLM)**, che dopo il primo
  scaricamento funziona senza internet. Uriel lo usa quando manca la rete.

Quando dici "cerca…", o quando parli di Cina, Russia, India o del mondo, Uriel legge
anche la stessa voce di Wikipedia in cinque lingue e confronta le versioni.

## Metterlo sull'iPhone (una volta sola)

L'app va pubblicata su un indirizzo https. Due modi gratuiti:

**Netlify Drop (il più semplice, dal computer)**
1. Apri https://app.netlify.com/drop
2. Trascina dentro la cartella `uriel-app` intera.
3. Ti dà un indirizzo tipo `https://nome-a-caso.netlify.app`.

**GitHub Pages**
1. Crea un repository nuovo e carica tutti i file della cartella.
2. Settings › Pages › Deploy from branch › `main` / root.

Poi, sull'iPhone:
1. Apri l'indirizzo con **Safari**, collegato al Wi-Fi.
2. Condividi › **Aggiungi alla schermata Home**. Ora hai l'icona di Uriel.
3. Apri Uriel dall'icona, scegli il cervello e tocca "Scarica e avvia".
   La prima volta scarica circa 2-2,5 GB.
4. Concedi il microfono quando lo chiede.

## Dove si cambia cosa

- `app.js`, in alto: carattere di Uriel, elenco dei modelli, motori di ricerca online,
  modelli Gemini e istruzioni per la ricerca in più lingue.
- `conoscenze/`: l'archivio personale. Ogni file è un modulo (vedi `uriel.json`)
  e va elencato in `conoscenze/indice.json`.
- `sw.js`: quando cambi qualcosa, aumenta `VERSIONE` (uriel-2, uriel-3…)
  così il telefono prende l'aggiornamento.

## Requisiti
iPhone con iOS 26 o più recente (serve WebGPU in Safari).

## Quaderno: idee, mail e libri

Il pulsante a forma di libro in alto apre il Quaderno. Si comanda a voce:
- "Annota un'idea: …" salva l'idea così com'è.
- "Scrivi una mail a Marco per …" prepara una mail completa con l'oggetto (poi "Apri in Mail" o "Condividi").
- "Iniziamo un libro su …" crea titolo, idea e indice; "sì" o "scrivi il prossimo capitolo" scrive i capitoli uno alla volta.
- "Leggimi la mail", "leggimi il capitolo 2", "leggimi le mie idee".
- "Rendila più formale", "accorcia il capitolo" modificano l'ultimo testo scritto.

Le idee annotate vengono usate quando Uriel scrive mail e libri. Tutto resta nel
telefono (memoria del browser): usa "Scarica tutto" ogni tanto per farne una copia.
