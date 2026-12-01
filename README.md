# Il Solito

Gioco casual del bar italiano, giocabile dal telefono: arrivano i clienti, ordinano, tu prepari la bevanda giusta il più in fretta e il più precisamente possibile. Si versa tenendo premuto, con una banda bersaglio sulla tazza; se esageri trabocca.

- **Turno libero**: partite illimitate, sempre diverse.
- **Il turno del giorno**: stessa sequenza di clienti per tutti nella stessa data (fuso Europe/Rome), un solo tentativo al giorno.
- Scontrino finale condivisibile come **immagine PNG** (Web Share API o download) e come **testo con emoji** stile Wordle.
- Italiano e inglese (lingua del browser, con selettore); i nomi delle bevande restano in italiano.
- PWA: dopo il primo caricamento funziona anche offline.

**Gioca online: <https://freetax.github.io/il-solito/>** (GitHub Pages, aggiornato a ogni push su `master` dal workflow [.github/workflows/pages.yml](.github/workflows/pages.yml); dal telefono si può installare come app e funziona offline).

Stack: TypeScript + Phaser 4.2 + Vite 8, test con Vitest. Build statica, nessun backend, compatibile con un futuro impacchettamento Capacitor. Piano e scelte: [PLAN.md](PLAN.md). Specifiche: [SPEC.md](SPEC.md).

## Avvio

Serve Node.js 22 o più recente.

```bash
npm install
npm run dev        # server di sviluppo: http://localhost:5173
npm test           # test unitari (Vitest)
npm run typecheck  # controllo dei tipi
npm run build      # build statica in dist/ (con service worker e manifest)
npm run preview    # serve la build: http://localhost:4173
```

## Provarlo sul telefono (rete locale)

`npm run dev` e `npm run preview` ascoltano su tutte le interfacce di rete, quindi il telefono può aprire il gioco se è sulla **stessa rete Wi-Fi** del computer.

1. Avvia `npm run dev` (oppure `npm run build && npm run preview` per provare la build vera).
2. Nel terminale Vite stampa due indirizzi: usa quello **Network**, per esempio `http://192.168.1.174:5173/`.
3. Aprilo nel browser del telefono.

Se non si apre: controlla che telefono e computer siano sulla stessa rete (niente Wi-Fi ospiti) e che il firewall del computer accetti connessioni in entrata per Node. L'indirizzo IP può cambiare: prendi sempre quello che stampa Vite.

Limiti del `http://` in rete locale (sono regole dei browser, non del gioco):
- il **service worker** (gioco offline, installazione come app) si attiva solo su `https://` o su `localhost`;
- la **condivisione dell'immagine** con il foglio di condivisione richiede `https://`: su `http://` l'immagine viene scaricata;
- la copia del testo usa un metodo di riserva che funziona anche su `http://`.

Per provare PWA e condivisione sul telefono serve pubblicare la cartella `dist/` su un hosting `https` (GitHub Pages, Cloudflare Pages, Netlify: è una cartella statica, `base: './'` funziona in qualsiasi sottocartella).

## Struttura

```
src/
  main.ts            avvio: tema attivo, servizi, gioco, service worker
  engine/core/       logica pura, senza Phaser, tutta testata
                     (valutazione, versamento, PRNG con seed, turno del giorno, serie, mance, eventi)
  engine/ui/         scene e viste Phaser generiche, disegnate dai dati del tema
                     (Boot, Menu, Game, Pause, Receipt, Stats «Il tuo bancone»)
  themes/bar/        il tema bar: solo dati, arte SVG, testi it/en, suoni
  themes/bubbletea/  tema d'esempio (vedi sotto)
  services/          i18n, storage, audio, condivisione, turno del giorno,
                     monetizzazione e analytics (no-op), collegamento agli eventi, PWA
tests/               test Vitest
public/              icone e favicon
dev/services.html    banco di prova per suoni e immagine dello scontrino (solo in dev: /dev/services.html)
```

Il motore non sa nulla di caffè. Le scene annunciano quello che succede su `gameEvents` (`src/engine/core/events.ts`) e i servizi reagiscono in `src/services/gameHooks.ts` (suoni, analytics, salvataggio del turno del giorno).

## Come creare un nuovo tema

Un nuovo gioco con la stessa meccanica (gelateria, bubble tea, pizzeria al taglio...) è **una nuova cartella in `src/themes/`**: nessun file del motore cambia. L'esempio completo è `src/themes/bubbletea/` (un chiosco di bubble tea con due ricette, circa 100 righe di dati più 7 SVG).

1. **Crea la cartella** `src/themes/<nome>/` con:
   - `index.ts`: `export default` di un oggetto `ThemeDefinition` (il tipo è in `src/engine/core/types.ts`, ogni campo è commentato);
   - `art/*.svg`: i disegni. Ogni file diventa una chiave d'arte con il suo nome (`art/teiera.svg` → `'teiera'`);
   - `i18n/it.json` e `i18n/en.json`: i testi del tema, con le stesse chiavi nelle due lingue.
2. **Contenitori** (`containers`): capacità in ml, disegno, e `fillArea`, il rettangolo del liquido dentro il disegno (valori 0..1; `bottomScale` < 1 se il bicchiere si stringe in basso).
3. **Ingredienti** (`ingredients`): colore dello strato; `unit: 'ml'` per i liquidi, `unit: 'unit'` per le aggiunte a tap (`volumePerUnit` dice di quanti ml alzano il livello: 0 per una spolverata, 25 per mezza arancia spremuta). Con `layer: 'item'` un ingrediente a pezzi (un cornetto, una pallina di gelato, un cubetto di ghiaccio) si disegna intero dentro il contenitore usando la sua `icon`; `itemSize` (frazione della larghezza, default 0,9) lo rimpicciolisce e i pezzi piccoli si mettono in fila dal fondo. Con `layer: 'process'` l'ingrediente è un'azione misurata in unità (secondi di shaker): una postazione `hold` con `flowRate: 1` la fa durare, non alza il livello, sopra il contenitore compare un timer con la banda bersaglio e alla fine resta una schiuma del suo colore.
4. **Postazioni** (`stations`): per ogni ingrediente una postazione `hold` (tieni premuto: flusso in ml/s, accelerazione, gocce dopo il rilascio) o `tap`; oppure una `pick` (una vetrina: `options` è una lista di ingredienti a pezzi, ogni tocco su uno ne mette un pezzo nel contenitore; l'arte della postazione fa da sfondo); più **una** postazione `select` con i contenitori dello scaffale. Il motore dispone le postazioni da solo: fino a 3 stanno in una fila grande, di più vanno in file da 3 caselle più piccole, tutte sulla stessa schermata. `span: 2` fa occupare due caselle a una postazione (la vetrina del bar).
5. **Ricette** (`recipes`): contenitore + passi `{ ingredient, target, tolerance }` (un cornetto è una ricetta: piattino + un pezzo, `tolerance: 0`). `measure: 'level'` vuol dire "fino alla linea" (livello totale nel contenitore), `optional: true` un passo facoltativo, `orderMatters` se l'ordine dei passi conta. Il nome della bevanda (`name`) non si traduce; la descrizione sì (`descKey`).
6. **Clienti** (`customers` + `customerArt`): pazienza e mance relative, ricette preferite, colori e parti del disegno (capelli, accessori). L'esempio riusa le figure del bar per restare piccolo.
   - **Abituali** (facoltativi): `regulars` sono personaggi con un nome (`nameKey`), un aspetto e il loro solito fisso (`usual: ['cappuccino', 'cornetto_crema']`), con id diversi da quelli di `customers`. Con `shift.regulars: { count: 2, visits: 3, rememberedTipMul: 1.5, peekTipMul: 0.5 }` ogni turno ne sceglie `count` (dal seed: il turno del giorno resta uguale per tutti) e li fa tornare `visits` volte, alternati. La prima volta ordinano esplicitamente, poi il fumetto dice solo «Il solito!»: servito giusto vale la mancia × `rememberedTipMul`; toccando il fumetto si sbircia la ricetta, ma la mancia è × `peekTipMul` e non conta tra i «soliti ricordati». Un abituale compare solo se tutto il suo solito è nel menu del turno. Il solito si ricorda solo dentro il turno (non si salva nulla).
7. **Turno, punteggio, titoli, suoni, palette**:
   - `shift`: numero di clienti, ricette possibili, pazienza dall'inizio alla fine del turno e `arrivalGapSec`, i secondi tra un arrivo e il successivo (gli orari di arrivo sono decisi dal seed all'inizio del turno). Facoltativi: `seats`, i posti al bancone (default 1: chi trova il bancone pieno aspetta fuori, senza perdere pazienza); `rush`, l'ora di punta (`{ from: 0.5, groupSize: { min: 2, max: 3 } }`: dalla metà del turno i clienti arrivano a gruppi); `extraItem`, gli ordini doppi (`{ pool: [...], chance: { start: 0.15, end: 0.4 }, patienceBonus: 0.5 }`: a volte il cliente vuole anche una cosa di `pool`, sempre più spesso durante il turno, e ha più pazienza; se ne va quando ha tutto).
   - `scoring`: tolleranza dell'"accettabile", mancia base, arrotondamento; facoltativo `combo` (`{ step: 0.1, max: 0.5 }`: ogni cliente servito di fila senza errori alza la mancia del 10%, fino al 50%).
   - `titles` (con `.sub` nei testi), `sounds` (id → preset sintetico, vedi `src/services/audio/README.md`), `palette`.
   - `progression` (facoltativo), le ricette da sbloccare: `[{ recipe: 'orzo', tipsCents: 500 }, ...]`, soglie sulle mance guadagnate in totale (non si spendono; sul dispositivo si salva solo il contatore). Queste ricette **non** vanno in `shift.recipePool`: una volta sbloccate entrano nel turno libero, mai nel turno del giorno. Postazioni, scelte delle vetrine e contenitori usati solo da ricette ancora chiuse non compaiono. Con più di due file di postazioni il motore rimpicciolisce carte, scaffale e contenitori per restare su una schermata. La lavagna «Il listino» mostra le ricette aperte e chiuse.
   - `scoring.difficultyTipStep` (facoltativo): mance più alte per le ricette più difficili, × (1 + step × (difficulty − 1)).
   - `streak` (facoltativo), la serie del turno del giorno: `{ freezeEvery: 7, maxFreezes: 2, milestones: [7, 30, 100] }` (sono anche i valori di default). Ogni `freezeEvery` giorni di fila si guadagna un "jolly" che copre un giorno saltato. Il nome del jolly è il testo `streak.freeze` del tema (nel bar «Caffè sospeso»); i traguardi possono avere un nome con `streak.milestone.<n>`, altrimenti si legge "{n} giorni di fila".
   - Se cambi qualcosa che decide la sequenza del turno del giorno (ricette, clienti, `shift`), aumenta `version`.
8. **Controlla**: `npm test` valida ogni tema in `src/themes/` (riferimenti, arte, testi it/en).
9. **Provalo**: `VITE_THEME=<nome> npm run dev`. Per la build: `VITE_THEME=<nome> npm run build`. Nel bundle finisce **solo** il tema scelto (alias `@theme` in `vite.config.ts`), quindi un tema d'esempio nel repo non pesa sul gioco pubblicato.

Per un gioco a sé, cambia anche nome, colori e icone in `vite.config.ts` (manifest PWA) e in `public/`.

## Suoni

I suoni sono segnaposto generati con Web Audio. Per usare una registrazione vera basta mettere il file in `src/themes/bar/sounds/` con il nome dell'id del suono (`steam.mp3`, `espresso.m4a`...): viene usato al posto del segnaposto senza toccare il codice. Dettagli in `src/services/audio/README.md`.

## Note per Capacitor

- `base: './'` e nessuna chiamata di rete: la cartella `dist/` funziona dentro una WebView.
- Il service worker non si registra dentro Capacitor (`src/services/pwa.ts`).
- Storage, condivisione, pubblicità/acquisti e analytics passano da interfacce in `src/services/`: si potranno collegare `@capacitor/preferences`, `@capacitor/share` e gli SDK senza toccare il gioco.
