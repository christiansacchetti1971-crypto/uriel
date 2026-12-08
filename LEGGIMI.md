# Uriel — versione per iPhone, offline

Uriel pensa dentro il telefono con un modello open source (motore WebLLM).
Dopo il primo scaricamento funziona senza internet.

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

- `app.js`, in alto: carattere di Uriel, elenco dei modelli, motori di ricerca online.
- `conoscenze/`: l'archivio personale. Ogni file è un modulo (vedi `uriel.json`)
  e va elencato in `conoscenze/indice.json`.
- `sw.js`: quando cambi qualcosa, aumenta `VERSIONE` (uriel-2, uriel-3…)
  così il telefono prende l'aggiornamento.

## Requisiti
iPhone con iOS 26 o più recente (serve WebGPU in Safari).
