# Il Solito: piano del prototipo (fase 1)

Stato: **approvato** (30/11/2026). Scelte dell'utente: Phaser **4.2** (non 3), test solo in **rete locale** per ora, default per tutte le altre decisioni. M1-M6 completate; M4 e M5 fatte in parallelo e unite con merge. Le note "Come è andata" in fondo riassumono le differenze rispetto al piano.

Dopo M6 l'utente ha approvato (30/11/2026) due milestone in più, **M7 ora di punta** e **M8 menu del bar**: sono descritte nella sezione 10. Il gioco è pubblicato su <https://freetax.github.io/il-solito/> e ogni push su `master` lo aggiorna.

La **fase 2** (serie e statistiche, bevande da sbloccare, clienti abituali) segue le decisioni dell'utente in [docs/fase2-decisioni.md](docs/fase2-decisioni.md): milestone M9-M11, sezione 11.

Principio guida: codice semplice e a bassa manutenzione. Il motore è diviso in due:

- `src/engine/core/`: TypeScript puro, **senza Phaser**. Contiene la logica (valutazione, PRNG, turno, punteggio) ed è tutto testato con Vitest.
- `src/engine/ui/`: scene e viste Phaser, generiche, disegnate a partire dai dati del tema.

Il tema `src/themes/bar/` è solo dati, arte SVG e testi. Il motore non contiene mai la parola "caffè".

---

## 1. Struttura delle cartelle

```
il-solito/
├── index.html                 # Pagina unica: <div id="game">, viewport-fit=cover, meta PWA
├── package.json               # Script: dev, build, preview, test, typecheck
├── tsconfig.json              # strict: true
├── vite.config.ts             # base './', chunk Phaser separato, vite-plugin-pwa, config Vitest
├── README.md                  # Avvio, build, test, "Come creare un nuovo tema"
├── PLAN.md / SPEC.md
├── public/
│   ├── icon.svg               # Icona originale (sorgente)
│   ├── icons/                 # PNG 192/512/maskable generati una volta da icon.svg e committati
│   └── favicon.svg
├── src/
│   ├── main.ts                # Avvio: carica il tema attivo, crea i servizi, avvia Phaser, registra il SW
│   ├── config.ts              # Costanti globali (1080×1920 logici, tema di default 'bar')
│   ├── engine/
│   │   ├── core/              # ── Logica pura, testabile, zero Phaser ──
│   │   │   ├── types.ts       # Tutti i tipi del modello dati (ThemeDefinition & co.)
│   │   │   ├── rng.ts         # mulberry32, fnv1a (hash stringa→seed), pick/weightedPick/shuffle
│   │   │   ├── daily.ts       # romeDateKey(), dailySeed(), dayNumber(): data Europe/Rome → seed
│   │   │   ├── drink.ts       # PreparedDrink: scegli contenitore, versa, tap, svuota, traboccamento
│   │   │   ├── evaluate.ts    # evaluateDrink(recipe, drink) → EvaluationResult
│   │   │   ├── targets.ts     # targetBand(): banda bersaglio da disegnare sul contenitore
│   │   │   ├── scoring.ts     # computeTip(), customerReaction(), shiftScore(), shiftTitle()
│   │   │   ├── shift.ts       # generateShiftPlan() (deterministico) + ShiftController (macchina a stati)
│   │   │   ├── summary.ts     # ShiftSummary: dati dello scontrino, testo emoji di condivisione
│   │   │   ├── pour.ts        # Tempi del versamento: accelerazione e gocce dopo il rilascio
│   │   │   ├── events.ts      # gameEvents: bus degli eventi di gioco (audio, analytics, storage si agganciano qui)
│   │   │   └── validateTheme.ts # Controlla riferimenti e chiavi i18n di un tema (test + boot in dev)
│   │   └── ui/                # ── Phaser, generico, guidato dai dati del tema ──
│   │       ├── scenes/
│   │       │   ├── BootScene.ts     # Carica le SVG del tema, barra di caricamento, va al Menu
│   │       │   ├── MenuScene.ts     # Titolo, Turno libero / Turno del giorno, lingua IT/EN, audio on/off
│   │       │   ├── GameScene.ts     # Bancone + postazioni, collega input → core → viste
│   │       │   ├── PauseScene.ts    # Pausa: riprendi o torna al menu
│   │       │   └── ReceiptScene.ts  # Scontrino, condividi immagine/testo, menu, rigioca
│   │       ├── views/
│   │       │   ├── CustomerView.ts      # Cliente composto da parti SVG + facce (attesa/felice/neutro/arrabbiato/sconvolto)
│   │       │   ├── OrderBubble.ts       # Fumetto: nome bevanda (IT) + descrizione tradotta + icone passi
│   │       │   ├── PatienceBar.ts       # Barra della pazienza
│   │       │   ├── Hud.ts               # Striscia in alto: cliente n/10, mance
│   │       │   ├── ContainerView.ts     # Contenitore: strati colorati, banda bersaglio + indicatore, traboccamento
│   │       │   ├── StationCard.ts       # Postazione "tieni premuto" o "tap"
│   │       │   ├── ShelfView.ts         # Scaffale contenitori ("select")
│   │       │   ├── RoundButton.ts       # Servi + Cestino
│   │       │   └── TextButton.ts        # Pulsante rettangolare (scontrino, menu)
│   │       ├── text.ts        # t(key, params) e formatMoney: testi dal tema it/en (sostituibile dal servizio i18n)
│   │       ├── draw.ts        # Pannelli e cerchi come texture, colori, stili di testo
│   │       ├── createGame.ts  # Config Phaser (1080×1920, FIT) + scene; salva tema e servizi nel registry
│   │       ├── context.ts     # getContext(scene): tema (e servizi) per ogni scena
│   │       ├── art.ts         # SVG del tema → texture (rasterizzate 2× per gli schermi densi)
│   │       ├── phaserExtras.ts # Moduli Phaser fuori da phaser-core (Container)
│   │       ├── layout.ts      # Posizioni 9:16 calcolate dalla lista di postazioni del tema
│   │       └── fx.ts          # Effetti: schizzi e pozza del traboccamento, monete della mancia
│   ├── themes/
│   │   ├── bubbletea/         # Tema d'esempio: un chiosco di bubble tea, solo dati (VITE_THEME=bubbletea)
│   │   └── bar/
│   │       ├── index.ts       # export default barTheme: ThemeDefinition (assembla i file sotto)
│   │       ├── recipes.ts     # Caffè, Macchiato, Cappuccino
│   │       ├── customers.ts   # Tipi di cliente
│   │       ├── stations.ts    # Contenitori, ingredienti, postazioni
│   │       ├── sounds.ts      # Manifest suoni: preset sintetico + file opzionale
│   │       ├── art/*.svg      # Tazzina, tazza grande, vetro, macchina, lattiera, cacao, bancone, parti clienti
│   │       ├── sounds/        # Vuota ora; qui andranno le registrazioni reali
│   │       └── i18n/{it,en}.json  # Testi del tema (descrizioni, clienti, titoli)
│   └── services/
│       ├── index.ts           # Tipo Services + createServices(theme); passati alle scene via registry
│       ├── i18n.ts            # t(key, params), rilevamento lingua, cambio manuale, formattazione €
│       ├── locales/{it,en}.json # Testi UI generici (Servi, Turno libero, ...)
│       ├── storage.ts         # Wrapper localStorage con namespace e try/catch
│       ├── audio/AudioManager.ts  # play/start/stop per id; file se presente, altrimenti sintetico
│       ├── audio/synthPresets.ts  # Suoni segnaposto Web Audio (macinino, vapore, tintinnio, ...)
│       ├── share/receiptImage.ts  # Disegna lo scontrino su <canvas> 2D → PNG
│       ├── share/share.ts         # Web Share API con file, fallback download; copia testo negli appunti
│       ├── monetization.ts    # interfaccia MonetizationService + NoopMonetizationService
│       ├── analytics.ts       # interfaccia AnalyticsService + NoopAnalyticsService
│       ├── gameHooks.ts       # Collega gameEvents a suoni, analytics e salvataggio del turno del giorno
│       ├── dailyRecord.ts     # Un tentativo al giorno: started / done + riepilogo
│       └── pwa.ts             # Registra il service worker (solo build web, non dev, non Capacitor)
└── tests/
    ├── evaluate.test.ts       # Esiti e precisione per tutte le ricette + casi limite
    ├── targets.test.ts        # Banda bersaglio (quantità e "fino alla linea")
    ├── rng.test.ts            # mulberry32 riproducibile, distribuzione grezza
    ├── daily.test.ts          # Data Europe/Rome (mezzanotte, ora legale), stessa data → stessa sequenza
    ├── shift.test.ts          # Piano del turno, rampa di velocità, timeout pazienza
    ├── scoring.test.ts        # Mance, reazioni, titoli
    ├── summary.test.ts        # Testo emoji dello scontrino
    ├── themes.test.ts         # validateTheme su ogni cartella in src/themes + chiavi it/en identiche
    └── fixtures/marocchino.ts # Ricetta extra: prova che il motore non cambia
```

Un nuovo gioco = nuova cartella `src/themes/gelateria/` con lo stesso `index.ts`. Il tema si sceglie senza toccare codice: `VITE_THEME=gelateria npm run dev` (caricamento con `import.meta.glob('./themes/*/index.ts')`, solo il tema attivo finisce nel bundle iniziale). Default `bar`.

---

## 2. Modello dati (bozza TypeScript)

Unità: i liquidi in **ml**, gli ingredienti a tap in **unità** (spolverate). Le mance in **centesimi** (interi, niente float).

```ts
// src/engine/core/types.ts
export type Id = string;
export type Lang = 'it' | 'en';
export type SoundId = string;          // 'pour', 'steam', 'grind', 'clink', 'happy', 'angry', ...

export interface ThemeDefinition {
  id: Id;                              // 'bar': namespace per storage e seed
  version: number;                     // si incrementa se cambia la sequenza del turno del giorno
  storageNamespace: string;            // 'ilsolito'
  dailyEpoch: string;                  // '2026-12-01' → giorno #1 nel testo condiviso
  palette: { background: number; counter: number; wall: number; accent: number; text: number };
  art: Record<string, string>;         // chiave → URL SVG (import Vite, hash nel nome)
  containers: ContainerDef[];
  ingredients: IngredientDef[];
  stations: StationDef[];
  recipes: RecipeDef[];
  customers: CustomerTypeDef[];
  shift: ShiftConfig;
  scoring: ScoringConfig;
  titles: TitleDef[];                  // dal peggiore al migliore
  sounds: Record<SoundId, SoundDef>;
  i18n: Record<Lang, Record<string, string>>;
}

export interface ContainerDef {
  id: Id;
  nameKey: string;
  capacity: number;                    // ml; oltre → traboccamento
  art: string;                         // chiave in theme.art
  fillArea: { x: number; y: number; w: number; h: number; bottomScale?: number }; // 0..1 dentro l'SVG; bottomScale<1 = forma svasata
}

export interface IngredientDef {
  id: Id;
  nameKey: string;
  icon: string;                        // chiave arte per le icone nel fumetto
  color: number;                       // colore dello strato
  unit: 'ml' | 'unit';
  volumePerUnit?: number;              // ml aggiunti per tap (cacao = 0: non alza il livello)
  layer?: 'liquid' | 'foam' | 'topping';
}

export type Interaction =
  | { kind: 'hold'; ingredient: Id; flowRate: number; rampMs: number; dripMl: number } // ml/s a regime, accelerazione iniziale, gocce dopo il rilascio
  | { kind: 'tap'; ingredient: Id; amountPerTap: number }
  | { kind: 'select'; options: Id[] };   // scaffale dei contenitori

export interface StationDef {
  id: Id;
  nameKey: string;
  art: string;
  row: 'top' | 'bottom';               // riga nella metà bassa dello schermo; l'ordine nell'array = ordine a schermo
  interaction: Interaction;
  sound?: SoundId;                     // loop durante "hold", one-shot per "tap"/"select"
}

export interface RecipeStep {
  ingredient: Id;
  target: number;                      // ml o unità
  tolerance: number;                   // errore ammesso per "perfetto"
  measure?: 'amount' | 'level';        // default 'amount'; 'level' = livello totale nel contenitore dopo il passo ("fino alla linea")
  optional?: boolean;                  // se manca non penalizza; se c'è viene valutato
}

export interface RecipeDef {
  id: Id;
  name: string;                        // SEMPRE in italiano, mai tradotto
  descKey: string;                     // breve descrizione tradotta
  container: Id;
  orderMatters: boolean;
  steps: RecipeStep[];
  difficulty: 1 | 2 | 3;               // pesa la scelta durante la rampa del turno
}

export interface CustomerTypeDef {
  id: Id;
  nameKey: string;                     // "Il pensionato", "La studentessa", ...
  look: { skin: number; hair: number; outfit: number; parts: string[] }; // parti SVG (cappello, occhiali, giornale...)
  patienceMul: number;                 // 1 = normale, <1 = ha fretta
  tipMul: number;
  recipeWeights?: Record<Id, number>;  // preferenze; default uniforme
}

export interface ShiftConfig {
  customers: number;                   // 10
  recipePool: Id[];                    // ricette che possono uscire
  patienceSec: { start: number; end: number };     // es. 30 → 14: la velocità sale durante il turno
  arrivalGapSec: { start: number; end: number };   // pausa tra un cliente e il successivo
}

export interface ScoringConfig {
  acceptableFactor: number;            // errore ≤ tolerance × 2 → accettabile
  baseTipCents: number;                // 30
  tipRoundCents: number;               // 10 → mance tipo € 0,30
  happyMinPatience: number;            // 0.25
}

export interface TitleDef { minScore: number; key: string }   // shiftScore 0..100

export interface SoundDef { synth: string; file?: string; loop?: boolean } // file presente → usa la registrazione
```

### Stato della bevanda e valutazione

```ts
export interface PourSegment { ingredient: Id; amount: number; levelAfter: number } // versate consecutive dello stesso ingrediente si fondono
export interface PreparedDrink { container: Id | null; segments: PourSegment[]; level: number; overflowed: boolean }

export type Outcome = 'perfect' | 'acceptable' | 'wrong';
export type WrongReason =
  | 'no_container' | 'wrong_container' | 'missing_step' | 'extra_ingredient'
  | 'wrong_order' | 'overflow' | 'out_of_range';

export interface StepResult { stepIndex: number; actual: number | null; error: number; accuracy: number; band: 'perfect' | 'acceptable' | 'out' | 'skipped' }
export interface EvaluationResult { outcome: Outcome; accuracy: number /* 0..1 */; reasons: WrongReason[]; steps: StepResult[] }
```

Regole di `evaluateDrink` (semplici e testate):

1. Nessun contenitore, contenitore sbagliato o traboccamento → `wrong`.
2. `orderMatters: true`: si scorrono passi e segmenti in parallelo. Un passo opzionale che non corrisponde si salta. Un ingrediente presente ma nel posto sbagliato dà `wrong_order`; uno assente dà `missing_step`; un ingrediente fuori ricetta dà `extra_ingredient`.
3. `orderMatters: false`: si sommano le quantità per ingrediente (in questo caso la validazione del tema vieta ingredienti ripetuti).
4. Per ogni passo: `err = |actual − target|`. Se `err ≤ tol` è perfetto, con precisione da 1 a 0,8. Se `err ≤ tol × acceptableFactor` è accettabile, con precisione da 0,8 a 0,4. Oltre, il passo è `out_of_range` e la bevanda `wrong`.
5. Esito: `wrong` se c'è almeno un motivo; `perfect` se tutti i passi sono nella banda perfetta; altrimenti `acceptable`. `accuracy` = media dei passi valutati (0 se `wrong`).

### Le tre ricette della fase 1 (dati) + una extra

```ts
// src/themes/bar/recipes.ts
export const recipes: RecipeDef[] = [
  { id: 'caffe', name: 'Caffè', descKey: 'recipe.caffe.desc', container: 'tazzina',
    orderMatters: true, difficulty: 1,
    steps: [{ ingredient: 'espresso', target: 25, tolerance: 5 }] },

  { id: 'macchiato', name: 'Macchiato', descKey: 'recipe.macchiato.desc', container: 'tazzina',
    orderMatters: true, difficulty: 2,                     // prima il caffè, poi il latte
    steps: [
      { ingredient: 'espresso', target: 25, tolerance: 5 },
      { ingredient: 'milk',     target: 15, tolerance: 6 },
    ] },

  { id: 'cappuccino', name: 'Cappuccino', descKey: 'recipe.cappuccino.desc', container: 'tazza_grande',
    orderMatters: false, difficulty: 3,
    steps: [
      { ingredient: 'espresso', target: 25,  tolerance: 5 },
      { ingredient: 'milk',     target: 160, tolerance: 12, measure: 'level' }, // "fino alla linea"
      { ingredient: 'cocoa',    target: 1,   tolerance: 1,  optional: true },
    ] },
];

// tests/fixtures/marocchino.ts: nessuna modifica al motore
export const marocchino: RecipeDef = {
  id: 'marocchino', name: 'Marocchino', descKey: 'recipe.marocchino.desc', container: 'vetro',
  orderMatters: true, difficulty: 3,
  steps: [
    { ingredient: 'cocoa',    target: 1,   tolerance: 1 },                    // cacao sul fondo
    { ingredient: 'espresso', target: 25,  tolerance: 5 },
    { ingredient: 'milk',     target: 100, tolerance: 12, measure: 'level' },
    { ingredient: 'cocoa',    target: 1,   tolerance: 1,  optional: true },   // stesso ingrediente due volte: ok perché l'ordine conta
  ],
};
```

Contenitori: tazzina 90 ml, tazza grande 200 ml, vetro 120 ml. Il vetro c'è già sullo scaffale (lo chiede lo SPEC). Nella fase 1 nessuna ricetta lo usa, quindi fa da "trappola"; il marocchino si attiva aggiungendo una riga a `recipes.ts` e a `shift.recipePool`.

### Clienti, turno, mance

```ts
// src/themes/bar/customers.ts (esempi)
{ id: 'pensionato', nameKey: 'customer.pensionato', patienceMul: 1.3, tipMul: 1.2, recipeWeights: { caffe: 3, macchiato: 2, cappuccino: 1 }, look: {...} }
{ id: 'impiegato',  nameKey: 'customer.impiegato',  patienceMul: 0.75, tipMul: 1.0, recipeWeights: { caffe: 4, macchiato: 1 }, look: {...} }
{ id: 'studentessa',nameKey: 'customer.studentessa',patienceMul: 1.0, tipMul: 0.8, recipeWeights: { cappuccino: 3, macchiato: 1 }, look: {...} }
{ id: 'turista',    nameKey: 'customer.turista',    patienceMul: 1.1, tipMul: 1.5, recipeWeights: { cappuccino: 4, caffe: 1 }, look: {...} }
```

- `generateShiftPlan(theme, rng) → CustomerOrder[]` genera **tutto il turno all'inizio**: `{ index, customerType, recipe, patienceSec, arrivalDelaySec }`. Così il turno del giorno non dipende da quanto veloce gioca il giocatore e il determinismo si testa con un semplice confronto di array.
- Rampa di velocità: con `p = i / (n−1)`, la pazienza è `lerp(start, end, p) × patienceMul` e la pausa tra clienti scende allo stesso modo. Le ricette facili pesano di più all'inizio.
- `ShiftController.tick(dtMs)` gestisce gli stati (attesa, cliente al bancone, servito, cliente che se ne va, fine turno) ed emette eventi che la `GameScene` ascolta. Se la pazienza finisce, il cliente se ne va arrabbiato: conta come errore e non lascia mancia.

```ts
export interface TipInput { outcome: Outcome; accuracy: number; patienceLeft: number /* 0..1 */; tipMul: number; cfg: ScoringConfig }
// mancia = 0 se wrong; altrimenti
//   base × tipMul × (perfect ? 1 : 0.5) × (0.5 + 0.5 × accuracy) × (0.5 + patienceLeft)
//   arrotondata a tipRoundCents
// reazione: wrong o timeout → angry; perfect e patienceLeft ≥ happyMinPatience → happy; altrimenti neutral
// shiftScore (0..100) = media per cliente: perfect 100×accuracy, acceptable 60×accuracy, wrong/timeout 0
// titoli: 0 Stagista · 25 Garzone · 50 Barista · 75 Barista provetto · 90 Re del bancone
```

---

## 3. Scene e come il motore resta agnostico

| Scena | Cosa fa |
|---|---|
| `BootScene` | Unisce Boot e Preload: gli asset sono poche SVG leggere, quindi basta una barra di caricamento. Carica `theme.art` con `this.load.svg`, in dev esegue `validateTheme`, poi va al Menu. |
| `MenuScene` | Titolo, **Turno libero**, **Turno del giorno** (se già giocato: "torna domani", conto alla rovescia e pulsante per rivedere lo scontrino), selettore **IT / EN**, audio on/off. |
| `GameScene` | Metà alta: bancone, cliente, fumetto, pazienza. Metà bassa: righe di postazioni dal tema + Servi/Cestino. A ogni frame passa `dt` al `ShiftController` e ridisegna solo il contenitore attivo. |
| `ReceiptScene` | Scontrino: riga per bevanda con esito e mancia, errori, totale mance, titolo. Pulsanti: Condividi immagine, Copia testo, Menu, Rigioca (solo turno libero). |

Come resta generico:

- Le scene ricevono `ThemeDefinition` e `Services` dal registry di Phaser e non importano mai nulla da `themes/`.
- Le viste si scelgono in base a `interaction.kind` (`hold` → HoldStationView, `tap` → TapStationView, `select` → SelectStationView). L'aspetto viene da `art`, i colori degli strati da `ingredient.color`, la forma del riempimento da `container.fillArea`.
- La banda bersaglio viene da `targetBand(recipe, drink, ingredient)` in core: è un intervallo in ml che la vista converte in pixel.
- I testi arrivano tutti da `t(key)`. I nomi delle bevande vengono da `recipe.name`, che non passa per l'i18n.

Note sul versamento, il cuore del gioco:

- Il flusso parte con una breve accelerazione (`rampMs`), il getto è animato e la superficie del liquido ondeggia.
- Al rilascio cadono ancora poche gocce prevedibili (`dripMl`): l'abilità sta nell'anticiparle.
- Il rilascio si ascolta sull'intera scena (pointerup, pointercancel, uscita dal canvas), così il versamento non resta mai bloccato.
- Traboccamento: il getto continua oltre il bordo, schizzi di particelle, pozza sul bancone che cresce, il contenitore traballa, compare la scritta comica "SPLASH!" (tradotta) e il cliente fa una faccia sconvolta. Va buttato nel cestino.

Rendering: 1080×1920 logici, `Scale.FIT` + `CENTER_BOTH` (nitido sui telefoni), `type: AUTO`, `audio.noAudio: true` (l'audio è nostro). Font di sistema, nessun web font da scaricare. Per i 60 fps la grafica statica si disegna una volta sola e a ogni frame si ridisegna solo il contenitore che si sta riempiendo.

---

## 4. PRNG con seed e turno del giorno

- **PRNG: `mulberry32`**. Sono 6 righe, stato a 32 bit, solo `Math.imul` e operazioni intere, quindi dà gli stessi numeri su ogni motore JS. Per una sequenza di 10 clienti basta e avanza (sfc32 non serve).
- **Seed**: `fnv1a32(\`${theme.id}|v${theme.version}|${dateKey}\`)`. Il `version` del tema evita che una modifica alle ricette cambi in silenzio la sequenza a metà giornata.
- **Data a Roma**:

```ts
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
export function romeDateKey(now: Date = new Date()): string {
  const p = Object.fromEntries(fmt.formatToParts(now).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;          // '2026-11-30'
}
```

  Test: `2026-11-30T23:30Z` → `2026-12-01` (00:30 a Roma). Coperti anche il cambio dell'ora legale e lo stesso seed per due "dispositivi" con fusi orari diversi.
- **Regola**: tutto ciò che decide la sequenza passa da `rng`; `Math.random` è vietato in `engine/core` (lo controlla anche un test). Il turno libero usa un seed casuale.
- **Un tentativo al giorno**: chiave `ilsolito:daily`, valore `{ dateKey, status: 'started' | 'done', summary }`. Lo stato `started` si scrive all'inizio del turno e il riepilogo si aggiorna dopo ogni cliente: ricaricare la pagina non regala un secondo tentativo. Un'unica chiave che si sovrascrive ogni giorno, quindi niente da pulire. Svuotare il localStorage permette di rigiocare: senza server è inevitabile e va bene così.

---

## 5. Servizi

| Servizio | Come |
|---|---|
| **i18n** | ~60 righe, niente libreria. `t(key, params)` con interpolazione `{name}`, ripiego su `it` e poi sulla chiave stessa (in dev avvisa in console). Unisce `services/locales/*.json` (UI) con `theme.i18n` (tema). Lingua da `navigator.languages` (`it*` → it, altro → en), scelta manuale salvata in storage; al cambio la scena si riavvia. Euro con `Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' })`. Le bevande restano in italiano con una breve descrizione tradotta sotto il nome nel fumetto. |
| **storage** | `get<T>(key, fallback)` / `set(key, value)` su localStorage con namespace e try/catch (modalità privata). Un'interfaccia di 3 metodi, sostituibile con `@capacitor/preferences`. |
| **AudioManager** | Web Audio: `play(id)` per i one-shot, `start(id)` / `stop(id)` per i loop (versamento, vapore). Il manifest del tema dice per ogni id `{ synth, file? }`: se c'è `file` lo scarica e lo decodifica, altrimenti usa il preset sintetico. Per sostituire un suono basta mettere il file in `themes/bar/sounds/` e aggiungere `file:` nel manifest. Sblocco al primo tocco (iOS), pausa quando la scheda va in background, muto salvato. Preset: macinino (rumore filtrato + LFO), vapore (rumore passa-alto), versamento (rumore passa-basso modulato), tintinnio (due sinusoidi con decadimento rapido), cliente felice (arpeggio), cliente arrabbiato (onda a dente di sega che scende), splash. |
| **share** | **Immagine**: `receiptImage.ts` disegna lo scontrino su un `<canvas>` 2D da 1080 px di larghezza, indipendente da Phaser e dalla dimensione dello schermo; poi `toBlob` → PNG. Se `navigator.canShare({ files })` è disponibile usa `navigator.share`, altrimenti scarica il file con `<a download>`. **Testo**: stile Wordle, copiato con `navigator.clipboard.writeText` (ripiego: textarea + `execCommand`). |
| **MonetizationService** | `showRewardedAd(placement) → Promise<'rewarded' \| 'skipped' \| 'unavailable'>`, `isAdsRemoved()`, `purchaseRemoveAds()`. La versione no-op risponde `'unavailable'` / `false`. Nessun SDK. |
| **AnalyticsService** | `track(event)` con eventi tipizzati: `shift_start`, `order_result`, `shift_end`, `share`, `lang_change`. La versione no-op non fa nulla (in dev scrive in console). |

Esempio del testo condiviso:

```
Il Solito #1 · 01/12/2026 ☕
🟩🟩🟨🟥🟩🟩⬛🟨🟩🟩
Mance € 3,40 · Barista provetto
```

🟩 perfetto · 🟨 accettabile · 🟥 sbagliato · ⬛ il cliente se n'è andato. Il link si aggiunge quando ci sarà un indirizzo pubblico.

---

## 6. PWA, peso del bundle, Capacitor

**PWA: `vite-plugin-pwa` (generateSW), non un service worker scritto a mano.** Il motivo è la manutenzione: il plugin genera da solo la lista dei file con hash da precaricare e il manifest. Un SW scritto a mano dovrebbe tenere sincronizzata quella lista a ogni build, che è proprio il tipo di codice fragile da evitare. Il SW è un file a parte scaricato dal browser in background, quindi **aggiunge 0 KB al bundle del gioco**. Non uso `virtual:pwa-register` (workbox-window): la registrazione sono 5 righe in `services/pwa.ts`. `registerType: 'autoUpdate'`, manifest con `display: standalone`, `orientation: portrait`, colori della palette. Le icone PNG si generano una volta da `icon.svg` con `@vite-pwa/assets-generator` e si committano.

**Phaser 4.2** (scelto dall'utente al posto di Phaser 3):
- `import Phaser from 'phaser'` solo in `engine/ui` (e mai in `engine/core`).
- Build ridotto, fatto in M1: Vite punta `phaser` all'entry sorgente `phaser/src/phaser-core.js` e un piccolo plugin in `vite.config.ts` sostituisce i flag `typeof WEBGL_RENDERER` / `CANVAS_RENDERER` / `FEATURE_SOUND` / `WEBGL_DEBUG` come fa il build ufficiale di Phaser. Niente physics, tilemap, particles né sound manager di Phaser.
- I moduli che mancano a `phaser-core` si aggiungono in `src/engine/ui/phaserExtras.ts` tramite l'alias `phaser-src/` (oggi solo `Container`). Le forme (`add.rectangle`, ecc.) non ci sono: si disegna con `Graphics`.
- Phaser 4 rende con WebGL (il Canvas è deprecato ma incluso come ripiego). Le maschere sono filtri: per il riempimento dei contenitori si disegnano direttamente i poligoni, senza maschere.
- Misura in M1: Phaser **207 KB gzip** (il pacchetto intero sarebbe 356 KB), codice del gioco + tema ~8 KB gzip. Phaser sta in un chunk separato, così resta in cache tra un aggiornamento e l'altro.
- Obiettivo: **≤ 450 KB gzip** al primo caricamento, codice del gioco **≤ 60 KB gzip**. M6 riporta i numeri finali.

**Compatibilità Capacitor**:
- `base: './'`.
- Zero chiamate di rete: tutti gli asset sono nel bundle.
- Il SW non si registra se c'è `window.Capacitor` o se il protocollo non è http(s).
- Storage e share passano da interfacce, pronte per `@capacitor/preferences` e `@capacitor/share`.
- Aree sicure con `viewport-fit=cover` + `env(safe-area-inset-*)`.
- Sblocco audio al primo tocco.
- Monetizzazione e analytics sono già interfacce: AdMob e gli acquisti si collegano dopo, senza toccare il gioco.

---

## 7. Milestone

Ogni milestone finisce con: `npm run typecheck`, `npm test` verdi, `npm run build` senza errori, controllo nel dev server (screenshot a dimensione telefono, 390×844, e desktop) e **un commit git**. Per M1-M6 il commit era solo locale; da M7 c'è il remote pubblico `github.com/FreeTax/il-solito` e dopo ogni milestone si fa push su `master` (il workflow di GitHub Pages pubblica il sito).

| # | Nome | Contenuto | Verifica |
|---|---|---|---|
| **M1** | Fondamenta + logica | `git init`, `.gitignore`, Vite + TS + Phaser + Vitest; `types`, `rng`, `daily`, `drink`, `evaluate`, `targets`, `scoring`; dati del tema bar (contenitori, ingredienti, 3 ricette); fixture marocchino; `BootScene` vuota che mostra "ok"; prova del build Phaser ridotto. | Test della valutazione (≥ 15 casi incluso il marocchino), PRNG, data di Roma. Dev server parte. Peso del bundle annotato. Commit. |
| **M2** | Il versamento | `GameScene` con scaffale contenitori, macchina dell'espresso e lattiera (hold), cacao (tap), Servi, Cestino; banda bersaglio, strati, accelerazione e gocce, traboccamento comico; arte SVG di contenitori e postazioni; un ordine fisso alla volta con esito mostrato a schermo. | Test di `drink` e `targets`. Nel dev server: preparo le 3 ricette a mano su desktop e in emulazione telefono, provo il traboccamento, screenshot. Commit. |
| **M3** | Clienti e turno | `generateShiftPlan`, `ShiftController`, clienti SVG a parti, fumetto con icone, barra della pazienza, rampa di velocità, reazioni, mance con monete, fine turno dopo 10 clienti, `ReceiptScene` essenziale. | Test di turno, timeout, mance, titoli. Un turno completo nel dev server, screenshot. Commit. |
| **M4** | Menu, lingue, turno del giorno | `MenuScene`, i18n it/en completo (nessuna stringa nel codice), selettore lingua, storage, modalità Turno del giorno con blocco a un tentativo e conto alla rovescia. | Test: stessa data → stessa sequenza, mezzanotte e ora legale di Roma, chiavi it/en identiche, nessun `Math.random` in core. Nel dev server: due browser diversi (Chrome e Safari) mostrano la stessa sequenza. Commit. |
| **M5** | Scontrino condivisibile + audio | Scontrino rifinito, PNG da canvas + Web Share / download, testo emoji negli appunti; AudioManager con tutti i preset, muto; servizi no-op collegati agli eventi. | Test del testo emoji. Condivisione provata su desktop (download, appunti) e telefono via LAN (foglio di condivisione). Commit. |
| **M6** | PWA, rifinitura, README | vite-plugin-pwa, icone, manifest; cura delle animazioni e del "cozy"; misura degli fps; README con avvio e "Come creare un nuovo tema" (passo passo con un mini tema d'esempio). | `vite build && vite preview`: offline dopo il primo caricamento (DevTools offline + ricarica). Profilo delle prestazioni con CPU rallentata 4×. Peso finale del bundle. Commit. |
| **M7** | Ora di punta | Bancone a 3 posti, clienti a gruppi verso fine turno, coda fuori, Servi che assegna da solo, combo, ordini come lista di cose, turno da 12 clienti. Dettagli nella sezione 10. | Test del piano (deterministico, gruppi, orari), del controller a più posti (coda, assegnazione, timeout, combo), dello scontrino. Turno completo nel dev server a misura telefono e desktop, screenshot. Commit, push, workflow Pages verde. |
| **M8** | Menu del bar | Layout "tutto su una schermata", ristretto, caffè lungo, marocchino, caffè americano (acqua calda), cornetti dalla vetrina (interazione `pick` + piattino), ordini doppi. Dettagli nella sezione 10. | Test delle nuove ricette, della `pick` e degli ordini doppi, tema bubbletea ancora valido. Turno completo nel dev server a misura telefono e desktop, screenshot. Commit, push, workflow Pages verde. |

Tempo indicativo: M1 e M2 sono le più lunghe (M2 contiene la sensazione di gioco); M4-M6 sono più meccaniche.

---

## 8. Decisioni aperte

D1 e D2 sono state decise dall'utente; per le altre vale il default.

| # | Decisione | Default proposto |
|---|---|---|
| D1 | **Versione di Phaser.** | **Deciso: Phaser 4.2** (4.2.1). Resta confinato in `engine/ui`. |
| D2 | **Dove provarlo sul telefono.** | **Deciso: solo rete locale.** `npm run dev` ascolta già su tutte le interfacce (`vite --host`); il README spiega come aprirlo dal telefono. Nessun deploy. Per la PWA offline sul telefono servirà https (hosting da decidere più avanti). |
| D3 | Turno del giorno interrotto (pagina chiusa a metà) | Conta come giocato; si salva il riepilogo parziale. |
| D4 | Turno libero dopo aver giocato quello del giorno | Sempre disponibile. |
| D5 | Ordine dei passi | Macchiato: l'ordine conta (latte dopo il caffè). Cappuccino: non conta. |
| D6 | Cacao del cappuccino | Accettato con o senza; nessuna variante "con cacao" nell'ordine. |
| D7 | Vetro nella fase 1 | Sullo scaffale come contenitore "trappola"; il marocchino è pronto come fixture e si attiva con due righe. |
| D8 | Cliente che perde la pazienza | Se ne va arrabbiato, conta come errore, mancia 0, ⬛ nel testo condiviso. |
| D9 | Arte | SVG scritte a mano nella cartella del tema; clienti composti da parti (corpo, capelli, accessorio) ricolorabili; font di sistema. |
| D10 | Titoli dello scontrino | In italiano anche nella versione inglese (come le bevande), con un sottotitolo tradotto. |
| D11 | Valuta delle mance | Euro, formattati secondo la lingua (`€ 0,30` / `€0.30`). |
| D12 | Numero del giorno nel testo condiviso | #1 = 1 dicembre 2026 (`dailyEpoch` nel tema). |

---

## 9. Come è andata (differenze rispetto al piano)

- **Phaser 4.2** al posto di Phaser 3 (scelta dell'utente), in build ridotta da `phaser-core` (207 KB gzip invece di 356).
- **Un solo sistema di testi**: il servizio i18n (`services/i18n.ts`); i testi generici sono in `services/locales/*.json`, quelli del tema in `themes/<tema>/i18n/*.json`. `engine/ui/text.ts` è solo un collegamento a quel servizio per le viste.
- **Eventi di gioco**: le scene annunciano tutto su `gameEvents` (`engine/core/events.ts`); `services/gameHooks.ts` collega suoni, analytics e salvataggio del turno del giorno. Le scene non conoscono l'audio.
- **Viste**: invece di HoldStationView/TapStationView/SelectStationView ci sono `StationCard` (hold e tap) e `ShelfView` (select); in più `PauseScene` (pausa, anche automatica quando l'app va in background).
- **Tema attivo scelto a build time** con l'alias `@theme` (`VITE_THEME`): nel bundle finisce solo quel tema. Il tema d'esempio `themes/bubbletea` dimostra un nuovo gioco senza modifiche al motore.
- **PWA**: `vite-plugin-pwa` (generateSW) con `injectRegister: false` e registrazione in `services/pwa.ts` (saltata in dev e in Capacitor). Verificato: ricarica offline dalla build.
- **Numeri finali** (build `bar`): Phaser 207 KB gzip, gioco + tema + servizi 33,5 KB gzip, primo caricamento ~242 KB gzip (obiettivo ≤ 450). Precache del service worker: 18 file, ~912 KB non compressi.
- **Prestazioni**: 60 fps stabili con CPU rallentata 4× in Chrome (emulazione telefono 393×852 @3x), anche durante versamento con traboccamento, vapore e particelle. Su un telefono vero non è stato misurato.

---

## 10. Fase 1b: ora di punta (M7) e menu del bar (M8)

Approvate dall'utente il 30/11/2026. Si fanno in ordine, un commit (e un push) per milestone. Il motore resta generico: posti, gruppi, combo, ordini con più cose e la nuova interazione `pick` sono dati del tema.

### M7: ora di punta

Stato: **fatta** (30/11/2026).

Contenuto:
- **Bancone con più posti** (`shift.seats`, nel bar 3). Ogni cliente seduto ha il suo fumetto (nome della bevanda e icone; la descrizione tradotta compare toccando il fumetto) e la sua barra della pazienza, che scende anche mentre si prepara la bevanda di un altro.
- **Gruppi verso fine turno** (`shift.rush`: da una certa frazione del turno i clienti arrivano a gruppi di 2-3).
- **Coda fuori**: se il bancone è pieno chi arriva aspetta fuori, in una piccola fila visibile sotto la barra in alto. La sua pazienza parte solo quando si siede.
- **Servi assegna da solo**: la bevanda va al cliente seduto che l'ha ordinata; se la vogliono in due va a chi ha meno pazienza. Se la bevanda va bene per due ordini diversi vince l'esito migliore. Una bevanda sbagliata va a chi l'ha "probabilmente" ordinata (stesso contenitore e ingredienti più simili) con esito sbagliato, e quel cliente se ne va arrabbiato.
- **Banda bersaglio**: si disegna per l'ordine più urgente compatibile con il contenitore e gli ingredienti già versati. Toccando un fumetto si "punta" quel cliente e la banda segue il suo ordine.
- **Combo**: clienti di fila serviti senza errori. Ogni cliente della serie dopo il primo alza la mancia (`scoring.combo`); un errore o un'attesa troppo lunga azzerano la serie. Lo scontrino mostra la combo massima.
- **Ordini come lista di cose** (`CustomerOrder.items`): nel bar di M7 sempre una sola, M8 aggiunge gli ordini doppi. Il cliente se ne va quando ha tutto.
- **Turno da 12 clienti**. Gli orari di arrivo sono decisi in anticipo dal seed (`arriveAtSec`), quindi il turno del giorno resta identico su ogni dispositivo. Se bancone e coda sono vuoti, il prossimo cliente entra subito invece di far aspettare il giocatore: cambia il ritmo, non la sequenza. `version` del tema passa a 2.

Verifica: test del piano (stessa data → stesso piano, gruppi solo dopo `rush.from`, orari crescenti), del controller (coda che non consuma pazienza, assegnazione con parità e bevande sbagliate, ordini con più cose, timeout, combo e mance), dello scontrino e del testo condiviso; turno completo nel dev server a misura telefono e desktop con screenshot; commit, push, workflow Pages verde.

Valori scelti per il bar (`themes/bar/index.ts`, `version: 2`):

| Parametro | Valore | Perché |
|---|---|---|
| `customers` | 12 | Turno di circa un minuto e mezzo-due, come prima, ma con l'ora di punta che si sente. |
| `seats` | 3 | Tre clienti stanno comodi sul bancone a 1080 px. |
| `rush` | da metà turno, gruppi da 2 a 3 | La prima metà insegna, la seconda mette fretta. |
| `patienceSec` | 32 → 22 s | Più lunga di prima (30 → 14) perché ora i clienti aspettano in parallelo. |
| `arrivalGapSec` | 7 → 9 s tra un arrivo e l'altro | Da soli ogni 7 s all'inizio, gruppi ogni 9 s alla fine: da 1 cliente ogni 7 s a circa 1 ogni 3,6 s. |
| `combo` | +10% di mancia per cliente di fila, massimo +50% | Premia la serie senza rendere le mance troppo diverse. |
| Coda, motore | posti riempiti dal centro; ingresso a gruppi sfalsato di 0,6 s; con bar vuoto il prossimo entra entro 0,7 s | |

Prova con un bot che gioca con input veri (tocchi e pressioni) nel dev server: con esitazioni da 0,7 s per gesto finisce il turno senza clienti persi; con esitazioni da 1,5 s (giocatore lento) perde un cliente nell'ora di punta. Su un telefono vero e con persone non è stato provato.

### M8: menu del bar

Stato: **fatta** (30/11/2026).

Contenuto:
- **Tutto su una schermata**: due file di postazioni più piccole e sotto lo scaffale con 4 contenitori (tazzina, tazza grande, vetro, piattino). Le file si calcolano dalla lista di postazioni del tema; una postazione può occupare due caselle (`span`).
- **Ristretto e caffè lungo** (tazzina, meno o più espresso), **marocchino** (vetro: cacao, espresso, latte fino alla linea), **caffè americano** (tazza grande: espresso + acqua calda, nuova postazione "acqua calda").
- **Cornetti dalla vetrina**: nuova interazione generica `pick` (una postazione con più cose da prendere, ognuna aggiunge un pezzo al contenitore) e il **piattino**. Le cose prese si disegnano sul contenitore con la loro arte.
- **Ordini doppi** come cappuccino + cornetto (`shift.extraItem`: probabilità che cresce durante il turno, pazienza in più per l'ordine doppio).
- Tutte queste bevande sono disponibili da subito: lo sblocco arriva nella fase 2.
- **Rinviati** (non si fanno ora): aperitivo e fasce orarie, shakerato, latte macchiato, corretto, spremuta, orzo.

Verifica: test delle nuove ricette, della `pick` e degli ordini doppi; validazione dei temi (bar e bubbletea); turno completo nel dev server a misura telefono e desktop con screenshot; commit, push, workflow Pages verde. Il README ("Come creare un nuovo tema") si aggiorna con i nuovi campi del formato.

Come è andata (M8):
- Postazioni del bar in due file: Espresso, Latte, Acqua calda; Cacao e la Vetrina (larga due caselle) con cornetto vuoto, alla crema, alla marmellata e al cioccolato. Scaffale: tazzina, tazza grande, vetro, piattino. Tazza grande e vetro passano da 400 a 370 px di altezza per stare nello spazio di lavoro più basso.
- Ricette: ristretto 15 ± 4 ml, caffè 25 ± 5, caffè lungo 40 ± 6 (tutte in tazzina: la banda bersaglio segue il cliente più urgente, o quello del fumetto toccato); caffè americano (espresso + acqua calda fino a 150 ± 14 ml, ordine libero); marocchino (la ricetta di prova di M1, ora nel tema senza cambiare il motore); quattro cornetti (piattino + un pezzo, tolleranza 0).
- Ordini doppi: probabilità dal 15% al 40% durante il turno, pazienza × 1,5 per l'ordine doppio, mancia per ogni cosa servita. I cornetti si ordinano solo insieme a una bevanda. `version` del tema bar: 3.
- Motore: interazione `pick` e vista `PickStation`, `span` delle postazioni con il layout calcolato in `engine/ui/layout.ts` (`stationsLayout`), ingredienti `layer: 'item'` disegnati sul contenitore, nomi lunghi nel fumetto su due righe, scontrino con la seconda cosa dell'ordine su una riga a parte. Il tema bubbletea non è cambiato (tre postazioni: resta la fila grande).


---

## 11. Fase 2: serie (M9), bevande da sbloccare (M10), clienti abituali (M11)

Decisioni dell'utente: [docs/fase2-decisioni.md](docs/fase2-decisioni.md). Una milestone, un commit e un push per funzione, nell'ordine.

### M9: serie e statistiche

Stato: **fatta** (01/12/2026).

- **Serie** in `engine/core/streak.ts`: funzioni pure sulle chiavi di data di Roma (`addDays`, `daysBetween`, `computeStreak`, `monthInfo`...). Un giorno conta appena il turno del giorno viene **iniziato**. La serie si ricalcola ogni volta ripercorrendo i giorni dal primo giocato a oggi: nessuno stato da tenere in pari, solo l'elenco dei giorni.
- **Caffè sospeso** = `freeze` generico: uno ogni `freezeEvery` (7) giorni di serie, massimo `maxFreezes` (2). Un giorno saltato ne consuma uno: la serie sopravvive ma non cresce. Oggi non è mai "saltato" fino a mezzanotte di Roma. Il nome viene dal tema (`streak.freeze`).
- **Storico** in `services/history.ts`, chiave `<ns>:history`: `{ v: 1, days: { "2026-12-01": [punteggio, mance, servite, clienti, errori, combo, completo] } }`, circa 13 KB l'anno. Array vuoto = turno iniziato e nessun cliente ancora finito. I campi nuovi si aggiungono in coda. **Migrazione**: se lo storico non c'è, si crea dall'ultimo record `<ns>:daily` (chi giocava prima di M9 non riparte da zero). `markDailyStarted` e `saveDailyProgress` (`services/dailyRecord.ts`) aggiornano anche lo storico.
- **Dove si vede**: un bollino "🔥 n" sul pulsante del turno del giorno; la riga "Giorni di fila" sullo scontrino (schermo e PNG) e "🔥 n" in fondo al testo condiviso; la scena **«Il tuo bancone»** (`StatsScene`) con serie, record della serie, caffè sospesi disponibili, traguardi, sei record (giorni giocati, punteggio medio e migliore, mance e combo record, mance dei turni del giorno) e il calendario del mese con giorni giocati, coperti dal caffè sospeso e saltati (si sfogliano i mesi; toccando un giorno se ne vedono punteggio e mance).
- **Traguardi** a 7, 30 e 100 giorni (`streak.milestones`), solo prestigio: lo scontrino del giorno in cui si raggiungono lo stampa ("Traguardo: Di casa!"), il bancone li mostra. Nessun bonus sulle mance.

Default scelti (M9): un turno libero non conta per la serie; la serie compare nel testo condiviso solo nel turno del giorno; i giorni coperti dal caffè sospeso non allungano la serie; i caffè sospesi restano da parte anche dopo che la serie si è rotta (in pratica a quel punto sono già stati spesi).

### M10: bevande da sbloccare

Stato: **fatta** (01/12/2026).

- **Cosa si sblocca**: solo le bevande rinviate alla fase 2. Il menu di M8 resta tutto disponibile da subito.

| Bevanda | Soglia (mance totali) | Come si fa | Novità nel motore o nel tema |
|---|---|---|---|
| Caffè d'orzo | 5 € | tazzina + orzo 40 ± 6 ml | postazione "Orzo" (`hold`) |
| Latte macchiato | 15 € | vetro: latte fino a 80 ± 10 ml, poi espresso 25 ± 5 (l'ordine conta) | nessuna |
| Spremuta d'arancia | 30 € | vetro: mezze arance (25 ml l'una) fino a 100 ± 12 ml | "Retrobanco" (`pick`: ghiaccio, arancia, grappa) |
| Caffè corretto | 55 € | tazzina: espresso, poi una goccia di grappa (5 ml) | goccia = `unit` con volume |
| Shakerato | 90 € | coppa: 3 cubetti di ghiaccio, espresso 40 ± 6, shaker 1,5 ± 0,4 s (ordine libero) | `layer: 'process'` (shaker), coppa, cubetti (`itemSize`) |

  Distanze tra le soglie 5, 10, 15, 25, 35 €: veloce all'inizio, poi più lento. Un turno buono vale 5-10 € (un bot perfetto ne fa circa 10-13), quindi la prima bevanda arriva dopo un turno e l'ultima dopo una quindicina.
- **Dati**: `progression` nel tema; `engine/core/progression.ts` calcola cosa è sbloccato (`unlockedRecipes`, `newlyUnlocked`, `nextUnlock`) e `themeForShift` prepara il tema del turno: le ricette sbloccate entrano nel pool del turno libero; ciò che usano solo ricette chiuse (postazioni, scelte del retrobanco, la coppa sullo scaffale) sparisce. Sul dispositivo c'è solo `<ns>:progress` = `{ v: 1, tipsCents }`, aggiornato da `gameHooks` dopo ogni cliente che lascia la mancia, in entrambe le modalità.
- **Turno del giorno**: sempre con il menu di M8 e le sue due file di postazioni, per tutti (test: il piano non cambia con gli sblocchi; `version` del tema resta 3).
- **Mance per difficoltà**: `scoring.difficultyTipStep: 0,25` → difficoltà 1, 2, 3 valgono × 1, × 1,25, × 1,5 per ogni cosa dell'ordine. Vale anche nel turno del giorno (uguale per tutti).
- **Interfaccia**: lavagna **«Il listino»** (`BoardScene`, pulsante nel menu accanto a «Il tuo bancone») con mance guadagnate, barra verso la prossima bevanda, bevande sempre disponibili, sbloccate ("nuova") e chiuse (lucchetto e soglia); sullo scontrino (schermo e PNG) "Nuova bevanda: …!" quando il turno ne sblocca una. Con tutto sbloccato la terza fila (Orzo, Shaker, Retrobanco) sta sulla stessa schermata: carte da 150 px, scaffale da 5 e contenitori rimpiccioliti (`stationsLayout` a tre file, `ContainerView` con `scale`).
- **Motore**: shaker come `hold` di un ingrediente `process` (timer sopra il contenitore, il contenitore traballa, schiuma alla fine; suono `rattle` in loop); banda bersaglio in ml anche per i passi contati in unità che hanno volume (gocce, arance); pezzi piccoli in fila dal fondo, larghi quanto il contenitore a quell'altezza.

Default scelti (M10): soglie 5/15/30/55/90 €; le mance di tutti i turni (anche quello del giorno) contano per gli sblocchi; un turno può sbloccare più bevande; la stazione e il contenitore di una bevanda chiusa non si vedono; nessun avviso "nuovo" nel menu oltre alla scritta sulla lavagna.

### M11: clienti abituali

Stato: **fatta** (01/12/2026).

- **Personaggi del tema** (`regulars`, ognuno con il suo solito fisso): il signor Franco (ristretto, basco rosso), la dottoressa Bianchi (macchiato, stetoscopio), Gino il muratore (caffè e cornetto vuoto, casco giallo), la signora Pina (cappuccino e cornetto alla crema, collana di perle), Marco il postino (caffè corretto: compare solo quando il corretto è sbloccato, quindi solo nel turno libero). Accessori nuovi disegnati a mano: `acc_beret`, `acc_stetho`, `acc_hardhat`, `acc_pearls`.
- **Piano** (`generateShiftPlan` → `placeRegulars`, stesso rng): dopo il piano normale si scelgono `count` (2) abituali tra quelli con il solito nel menu e si danno a ciascuno `visits` (3) posti. Il turno si divide in 3 fasce e in ogni fascia ogni abituale ha un posto, sempre nello stesso ordine: A B · A B · A B. Orari e gruppi restano quelli del piano. Il turno del giorno resta deterministico dal seed; `version` del tema bar passa a **4** (cambia la sequenza di ogni giorno, il test con la sequenza fissata è aggiornato).
- **Al bancone**: la prima visita mostra il nome e l'ordine; dalla seconda il fumetto dice solo «Il solito!» con "Tocca per sbirciare · mancia ½". L'ordine nascosto non guida la banda bersaglio (sarebbe un suggerimento). Toccando il fumetto si **sbircia**: compare la ricetta, la mancia sarà × 0,5 e non conta. Servito giusto senza sbirciare: mancia × 1,5 e la scritta "Ricordato!". Un abituale non può stare due volte al bancone: se la visita precedente non è finita, la successiva aspetta fuori e si siede il prossimo della fila.
- **Scontrino e testo**: riga «Soliti ricordati N/M» (schermo e PNG), M = visite «il solito» del piano; nel testo condiviso "🔁 N/M" nell'ultima riga, accanto a "🔥 serie" nel turno del giorno.
- **Memoria**: solo dentro il turno, niente in storage (il turno del giorno resta equo).

Default scelti (M11): 2 abituali × 3 visite su 12 clienti (4 «il solito» per turno); la sbirciata è un tocco solo, senza conferma, e l'avviso del costo è scritto nel fumetto; una bevanda sbagliata a un abituale lo fa andare via come gli altri clienti e non conta tra i ricordati; i nomi degli abituali si traducono, «Il solito!» resta in italiano anche in inglese (con "The usual" nella riga sotto).

### Peso del bundle (fase 2)

Codice del gioco (chunk `index`, gzip misurato da Vite): 40,5 KB prima della fase 2 → 45,1 KB dopo M9 (+4,6: serie, storico, scena del bancone) → 50,3 KB dopo M10 (+5,2: progressione, lavagna, shaker e layout a tre file) → 52,3 KB dopo M11 (+2,0: abituali). L'arte SVG resta in file separati (precache del service worker), non nel JS. Phaser resta 207 KB gzip in un chunk separato; l'obiettivo ≤ 60 KB per il codice del gioco è rispettato.
