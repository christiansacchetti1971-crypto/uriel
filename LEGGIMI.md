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

## Editoria: impaginare, stampare, pubblicare

Nella scheda di un libro (Quaderno › libro › Pubblicazione) o a voce:
- "Impagina il libro" apre l'anteprima di stampa, pagina per pagina: frontespizio, colophon, indice con
  i numeri di pagina, capitoli che iniziano a destra, margini a specchio, numeri di pagina e testatine,
  bibliografia. "Salva PDF" crea il PDF direttamente sul telefono, nel formato scelto (15×21, A5, 17×24,
  13×20, 12×19, A4), con il testo vero: si salva in File o si manda alla tipografia. "Stampa" usa la stampa dell'iPhone.
- "Quante pagine fa il libro?" dice parole, pagine (a multipli di 4) e spessore del dorso.
- "Suggerimenti per pubblicare il libro" (serve Gemini): valutazione, titoli, quarta di copertina,
  formato e prezzo, strade di pubblicazione in Italia, lista di controllo per la stampa.
- "Trova le fonti per il libro" (serve Gemini): fonti adatte al tipo di libro, cercate con Google,
  che finiscono nella bibliografia. Vanno sempre verificate prima di pubblicare.
- Pagine, consigli e fonti riguardano il tuo libro quando lo nomini ("il libro", "il mio libro", il titolo)
  o ci stai lavorando: "mi consigli un libro da leggere?" o "quanto è lungo il sentiero?" sono domande
  normali e non toccano consigli e fonti salvati.

## Mappe e GPS

Il pulsante con la cartina in alto apre la mappa con la posizione del GPS:
- mappa topografica con curve di livello (OpenTopoMap) o mappa stradale (OpenStreetMap);
- sopra, i sentieri segnati, compresi quelli CAI (Waymarked Trails, dati OpenStreetMap);
- "Sentieri vicini" elenca i sentieri qui intorno con numero, tratto e difficoltà CAI (T, E, EE, EEA):
  toccandone uno compare il tracciato in rosso;
- "Registra" registra il percorso (distanza, dislivello) e lo salva nel Quaderno con il file GPX.

A voce: "dove sono?", "apri la mappa", "che sentieri ci sono qui vicino?", "portami a Bologna"
(apre Mappe di Apple con il percorso; "a piedi" per il percorso pedonale), "registra il percorso",
"ferma la registrazione".
"Dove sono le Dolomiti?", "come arrivo a fine mese?" o "che sentieri ci sono a Cortina?" sono domande normali:
risponde il cervello di Uriel, senza aprire la mappa o dire la tua posizione.

Le zone della mappa già viste restano salvate nel telefono e si vedono anche offline. Su iPhone il GPS
si ferma quando lo schermo si blocca: durante una registrazione tieni Uriel aperto.

## Manuali offline di sopravvivenza ed emergenza

Il pulsante con lo scudo in alto apre i manuali, consultabili e cercabili anche senza internet:
- Manuale di primo soccorso (linee guida ERC);
- Manuale di sopravvivenza (le basi);
- Manuale di sopravvivenza in natura: mente e piano S.T.O.P., ripari anche nella neve, fuoco, acqua
  e potabilizzazione, cibo e piante velenose, orientamento, sentieri CAI, segnali di soccorso, nodi,
  montagna e valanghe, freddo e caldo, guadi, mare, animali, zecche, igiene, steccare e trasportare;
- Emergenze in casa e in città: numeri utili, zaino e scorte, piano familiare, terremoto, maremoto,
  alluvione, frane, incendi, gas e monossido, blackout, nube tossica, nucleare, vulcani, evacuazione,
  comunicazioni senza rete, auto e gallerie, folla, pandemia, animali.

Fonti: manuali dell'esercito USA FM 21-76 e FM 3-05.70 (pubblico dominio), Protezione Civile e
campagna Io non rischio, guide FEMA e CDC, CAI e Soccorso Alpino. Se Uriel non ha un cervello
disponibile (niente internet e nessun modello scaricato), i comandi che non ne hanno bisogno funzionano
lo stesso ("dove sono?", "apri la mappa", "registra il percorso", "apri il manuale", "annota un'idea",
"leggimi le mie idee", numerologia); per le altre domande risponde leggendo la sezione del manuale più adatta.
Per aggiungere sezioni: modifica i file in conoscenze/ con lo stesso formato.

## YouTube

A voce: "cerca su YouTube come leggere una carta topografica", poi "sì" o "metti il secondo" per
guardarlo dentro Uriel, "riassumi il video" o "di cosa parla?" per farlo guardare a Gemini, che dice
un breve riassunto e salva quello completo nel Quaderno. Funziona anche incollando o dettando un link
di YouTube. "Apri YouTube" apre il pannello con la casella di ricerca.

- Ricerca: con la YouTube Data API v3 (chiave gratuita nelle impostazioni, o la stessa chiave di Gemini
  se nel progetto Google è attiva l'API di YouTube). Senza, Uriel cerca tramite Gemini e Google e
  controlla che ogni video esista davvero; se non trova nulla apre la ricerca nell'app di YouTube.
- Riassunti: servono la chiave di Gemini e video pubblici. La funzione di Gemini per YouTube è in anteprima,
  gratuita, con un limite di circa 8 ore di video al giorno.

## Tarocchi: estrazione e lettura

"Estraimi i tarocchi", "fammi una lettura sul lavoro", "tirami una carta", "fai la croce celtica":
l'app estrae davvero a caso dai 78 tarocchi (con le carte rovesciate), mostra le carte con la loro
posizione e Uriel fa la lettura carta per carta, con sintesi e consiglio. Stese: una carta, tre carte
(passato, presente, futuro), tre carte di consiglio (situazione, ostacolo, consiglio), cinque carte,
croce celtica. Ogni lettura resta nel Quaderno.

## Voce

La voce scelta nelle impostazioni si riconosce dal suo identificativo, quindi Luca base e Luca premium
sono voci diverse. Uriel non la cambia mai da sola: se non parte, riprova e avvisa come scaricarla.

## Il mio mazzo: Tarocchi Alchemici

Le letture usano il mazzo di Christian, preso dal suo Libretto dei 78 arcani (conoscenze/tarocchi-alchemici.json):
nomi esatti (corti: Principessa, Principe, Regina, Cavaliere), Luce, Ombra, simboli e domanda di lettura,
carte sempre dritte. Nomi e significati delle sue carte sono il riferimento principale,
con regole ferme contro carte, simboli o elementi inventati. I nomi delle carte li annuncia l'app, esatti.
Si possono correggere:
- dalla scheda "Il mio mazzo" (pulsante con la carta e la stella): nome, significato e foto della carta vera;
- a voce: "la Papessa nel mio mazzo significa …", "nel mio mazzo la Papessa si chiama …".
Le carte appaiono con le immagini vere del mazzo (cartella carte/, 00-77 nell'ordine di MAZZO in app.js:
Arcani Maggiori, poi Bastoni, Coppe, Spade, Denari), prese dal file mandato in stampa e salvate nel telefono
per l'uso offline. Una foto scattata dalla scheda ha la precedenza. Il Rider-Waite resta scegliibile nelle impostazioni.

## Voce

App Uriel 1.2 (installa.html): la "voce del telefono" la dice direttamente l'iPhone con Luca (migliorato, se è
scaricato in Impostazioni › Accessibilità › Contenuto letto › Voci › Italiano), non Safari che dà solo Alice.
È sempre la stessa, maschile, gratis, senza internet e senza limiti, e fa da riserva quando Gemini non risponde.

Nell'app installata (SideInstaller), quando la apri, o la riapri dopo almeno 3 minuti in sottofondo, Uriel dice
"Ciao Christian" e si mette subito in ascolto, senza tocco. Da Safari serve sempre il primo tocco (regola di Apple).

Voce predefinita: la voce del telefono scelta nelle impostazioni (Luca), con tono naturale 1 e velocità
calma 0,94. Su iPhone un tono diverso da 1 (anche 0,97) rende la voce metallica.

Rapidità: Gemini usa la ricerca Google solo quando la domanda chiede dati aggiornati (notizie, meteo,
prezzi, orari, risultati, "oggi", "adesso", "cerca…"), perché la ricerca fa aspettare anche 20-30 secondi.
Per le altre domande risponde subito. La posizione GPS si aggiunge alla domanda solo se arriva entro 4 secondi.
Microfono: l'attesa di fine frase (1,3 secondi) riparte solo quando il testo riconosciuto cambia davvero.
Prima l'iPhone rimandava di continuo lo stesso testo e il microfono restava aperto fino a 40 secondi.
Nel registro delle impostazioni ci sono i tempi: quando arriva il primo testo di Gemini e quando parte la voce.
Non cambia mai da sola e la riserva è solo maschile.
In Impostazioni › Voce di Uriel si può scegliere la voce di Gemini (solo con internet). Su iPhone la voce di Gemini si suona
con un elemento audio sbloccato toccando "Prova la voce" o "Salva" nelle impostazioni (mai dal tocco che apre
il microfono, perché un suono in quel momento toglie il microfono all'iPhone): dopo il microfono iOS lascia "interrotto" l'audio delle pagine e
prima la voce di Gemini partiva solo con "Prova la voce". Se il telefono la blocca comunque, quella frase la
dice la voce del telefono e il registro lo scrive.

## Versione e aggiornamenti

La versione è VERSIONE in sw.js, unica fonte: all'avvio Uriel la mostra in basso insieme alla voce in uso.
Quando l'app torna in primo piano controlla il sito e, se c'è una versione nuova, si aggiorna da sola.
In Impostazioni c'è anche "Aggiorna Uriel adesso".

Nelle letture i nomi delle carte sono controllati: un seme inesistente o una carta numerata non estratta
viene sostituita con la carta estratta dello stesso grado. Nel prompt non si nominano semi alchemici
(Sale, Zolfo, Mercurio), perché nominarli, anche per vietarli, spinge il modello a usarli.

## Parlare con Uriel

- Pulsante tondo a sinistra in basso: con la casella vuota è il microfono di Uriel (ascolta e invia da solo
  dopo una pausa), con del testo scritto diventa la freccia di invio.
- Dettando con il microfono della tastiera dell'iPhone, il testo si invia da solo 2 secondi dopo che si smette
  di parlare. Scrivendo a mano lettera per lettera non parte niente da solo.
- Voce del telefono: tono naturale 1 e velocità 0,94 (con tono 0,97 Christian la sente metallica, 11 dicembre).
- Letture: il modello scrive CARTA 1:, CARTA 2:… e l'app le sostituisce con "posizione, nome della carta.",
  così ogni carta è nominata prima della sua descrizione.

## Accessibilità

- Aprendo Quaderno, Manuali, Il mio mazzo, YouTube o Impostazioni, il fuoco va al titolo del pannello
  (VoiceOver dice subito dove sei); chiudendo torna al pulsante che l'aveva aperto (mai alla casella di testo,
  per non far uscire la tastiera).
- Con una tastiera collegata, Esc chiude la finestra in primo piano (stampa, mappa o pannello) e la barra
  spaziatrice apre il microfono solo quando non c'è nessuna finestra aperta.

## Voce stabile (versione 75, 12 dicembre)

Nell'app 1.2 Uriel non resta più muto: se la voce scelta (Gemini, Piper o Diego) non parte, è lenta o finisce la quota,
la frase la dice Luca dell'iPhone e Luca resta per 2 minuti, così la risposta non salta da una voce all'altra.
Piper aspetta al massimo 8 secondi (12 se è già scaricato) e intanto si prepara in sottofondo. La voce di Gemini manda
pezzi più lunghi dopo il primo, perché il piano gratuito di Google dà solo 3 richieste al minuto per modello.
Una frase di Luca interrotta dall'iPhone viene ripetuta una volta; dopo 3 errori di fila la risposta resta scritta.
Il microfono si riapre solo quando Luca ha davvero finito di parlare.

## Una voce sola, ascolto affidabile (versione 76, 13 dicembre)

- La voce predefinita torna quella del telefono (Luca nell'app 1.2): niente internet, niente quote di Google, sempre la stessa.
  All'aggiornamento le impostazioni di voce e microfono tornano pulite una volta. Gemini, Piper e Diego restano sceglibili.
- Se una voce scelta non parte, parla la voce del telefono per 2 minuti invece di restare muto o saltare tra voci.
  Se nel telefono non c'è una voce maschile, usa la voce italiana predefinita piuttosto che il silenzio.
- Microfono: se il riconoscimento del giro prima è rimasto appeso, Uriel ne prepara uno nuovo e riprova da solo.
  L'attesa di fine frase è 1,4 secondi, così una breve pausa non manda la domanda a metà.

## L'app non si chiude più dopo "Ciao Uriel" (versione 82, 15 dicembre)

Nell'app installata la pagina non cambia mai il modo audio dell'iPhone: microfono e altoparlante li gestisce solo l'app.
Dalla versione 79 la pagina metteva l'iPhone in "riproduzione" mentre il microfono dell'app era ancora acceso, e l'app
si chiudeva appena finito di parlare. In Safari non cambia niente.
Se la voce non parte, il registro in fondo alle Impostazioni ora dice con quale voce e perché.

## Risposte più rapide (versione 83, 15 dicembre)

Per le domande di tutti i giorni Uriel usa prima i modelli Gemini Flash-Lite: rispondono prima e il piano gratuito
ne dà molte di più al giorno. Tarocchi, ragionamenti profondi e testi lunghi (mail, libri) usano ancora i modelli Flash.
