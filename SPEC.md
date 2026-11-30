# Progetto: "Il Solito" — gioco casual del bar italiano (prototipo fase 1)

## Obiettivo
Costruisci un prototipo web giocabile da telefono di un gioco casual in cui il giocatore fa il barista: arrivano clienti con un ordine e bisogna preparare la bevanda giusta il più velocemente e precisamente possibile. È un progetto di side income: la priorità è un codice semplice, a bassa manutenzione e riutilizzabile per altri giochi con la stessa meccanica (gelateria, pizzeria al taglio, bubble tea).

## Prima di scrivere codice
1. Proponimi un piano: struttura delle cartelle, modello dati, scene, milestone.
2. Aspetta il mio ok prima di procedere.
3. Poi implementa per milestone, facendo un commit per ciascuna e verificando ogni volta che il gioco giri con il dev server.

## Stack
- TypeScript + Phaser 3 + Vite. Build statica, nessun backend.
- Vitest per i test unitari della logica (valutazione delle bevande, generatore casuale con seed).
- Identificatori e commenti nel codice in inglese.
- Il codice deve restare compatibile con un futuro impacchettamento con Capacitor (niente dipendenze da server).

## Architettura: motore generico + tema
La regola più importante: il motore non deve sapere nulla di caffè.
- `src/engine/`: ciclo di gioco, postazioni, interazioni, valutazione dell'ordine, punteggio, clienti, generatore casuale con seed. Tutto generico.
- `src/themes/bar/`: il tema bar definito come dati (JSON o TS tipizzato) più i suoi asset: contenitori, ingredienti, ricette, tipi di cliente, testi.
- `src/services/`: i18n, storage (localStorage), audio, condivisione, e due interfacce con implementazione vuota (no-op): `MonetizationService` (pubblicità con premio, rimuovi pubblicità) e `AnalyticsService` (eventi). Serviranno più avanti, ora non integrare nessun SDK.
- Creare un nuovo gioco deve significare creare una nuova cartella in `src/themes/` senza toccare il motore. Documenta come farlo nel README.

## Meccanica (fase 1)
- Formato verticale 9:16, responsive, input touch e mouse.
- In alto il bancone con un cliente alla volta: fumetto con il nome della bevanda e le icone della ricetta, più una barra della pazienza che si svuota.
- In basso le postazioni:
  - Contenitori: tazzina, tazza grande, vetro (tap per sceglierne uno).
  - Macchina dell'espresso: tieni premuto per versare, con una banda bersaglio di riempimento visibile sul contenitore.
  - Latte/vapore: tieni premuto per versare, con la stessa logica.
  - Cacao: tap per aggiungerlo.
  - Pulsante "Servi" e un cestino per buttare e ricominciare.
- Il versamento a pressione è il cuore del gioco: deve essere fluido e soddisfacente, e il traboccamento deve avere un'animazione evidente e comica.
- Ogni ricetta è definita come: contenitore + lista di passi, ciascuno con ingrediente, quantità bersaglio e tolleranza, più un flag che indica se l'ordine dei passi conta. La valutazione restituisce un esito (perfetto / accettabile / sbagliato) e una precisione.
- Ricette della fase 1:
  - Caffè: tazzina + espresso corto.
  - Macchiato: tazzina + espresso + un po' di latte.
  - Cappuccino: tazza grande + espresso + latte fino alla linea + cacao opzionale.
- Il modello dati deve già supportare altre ricette (marocchino, caffè d'orzo, shakerato...) senza modifiche al motore.
- Reazione del cliente al servizio: felice, neutro o arrabbiato, con mancia in base a velocità e precisione.
- La velocità aumenta gradualmente durante il turno.

## Turno e fine partita
- Un turno dura 10 clienti (configurabile).
- A fine turno mostra uno "scontrino del bar" come schermata riepilogativa: bevande servite, errori, mance totali e un titolo in base al risultato (da "Stagista" a "Re del bancone").
- Lo scontrino deve essere condivisibile in due modi: come immagine PNG generata dal canvas (con Web Share API dove disponibile, altrimenti download) e come testo con emoji copiabile negli appunti, stile Wordle.

## Modalità
- **Turno libero**: partite illimitate con sequenza casuale.
- **Il turno del giorno**: la sequenza di clienti e ordini è generata da un PRNG con seed ricavato dalla data (fuso Europe/Rome), quindi è identica per tutti senza server. Un solo tentativo al giorno, salvato in localStorage.

## Grafica e suono
- Grafica completamente originale, stile 2D piatto, palette calda, estetica "cozy". Disegnala con Phaser Graphics o con SVG creati da te nel repo. Nessun asset esterno protetto da copyright.
- Suoni segnaposto generati con Web Audio API (macinino, vapore, tintinnio della tazzina, versamento, cliente felice o arrabbiato), dietro un AudioManager che permetta di sostituirli in seguito con registrazioni reali semplicemente sostituendo i file.

## Lingue
- Italiano e inglese fin dall'inizio. Tutti i testi in file di traduzione, nessuna stringa scritta nel codice.
- Lingua scelta automaticamente dal browser, con un selettore manuale.
- I nomi delle bevande restano in italiano anche nella versione inglese (fa parte del fascino), con una breve descrizione tradotta.

## Requisiti di qualità
- Caricamento rapido: bundle il più leggero possibile.
- 60 fps su un telefono di fascia media.
- Funziona offline dopo il primo caricamento (PWA di base).
- Test unitari per la valutazione delle ricette e per il determinismo del turno del giorno (stessa data → stessa sequenza).

## Fuori dallo scope di questa fase
Backend, classifiche, integrazione reale di pubblicità o acquisti, build per gli store, account utente.

## Criteri di completamento
- Posso giocare un turno completo da telefono e da desktop.
- Le tre ricette funzionano e la valutazione è corretta, con i test che passano.
- Lo scontrino si condivide come immagine e come testo.
- Il turno del giorno è identico su due dispositivi diversi nella stessa data.
- Il README spiega come avviare il progetto e come creare un nuovo tema.
