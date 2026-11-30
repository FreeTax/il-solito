# Il Solito

Prototipo di gioco casual del bar italiano: fai il barista, i clienti ordinano, tu prepari la bevanda giusta il più in fretta e il più precisamente possibile.

Stack: TypeScript + Phaser 4.2 + Vite, test con Vitest. Build statica, nessun backend. Il piano completo è in [PLAN.md](PLAN.md), le specifiche in [SPEC.md](SPEC.md).

> Stato: **M1-M5 integrate**. Menu con lingua e audio, turno libero e turno del giorno (un tentativo al giorno), suoni segnaposto, scontrino condivisibile come immagine e come testo. M6 (PWA e rifinitura) in corso.

## Avvio

Serve Node.js 22 o più recente.

```bash
npm install
npm run dev        # server di sviluppo su http://localhost:5173
npm test           # test unitari (Vitest)
npm run typecheck  # controllo dei tipi
npm run build      # build statica in dist/
npm run preview    # serve la build su http://localhost:4173
```

## Provarlo sul telefono (rete locale)

`npm run dev` e `npm run preview` ascoltano su tutte le interfacce di rete (`vite --host`), quindi il telefono può aprire il gioco se è sulla **stessa rete Wi-Fi** del computer.

1. Avvia `npm run dev`.
2. Nel terminale Vite stampa due indirizzi: usa quello **Network**, per esempio `http://192.168.1.174:5173/`.
3. Aprilo nel browser del telefono.

Se non si apre: controlla che telefono e computer siano sulla stessa rete (niente Wi-Fi ospiti) e che il firewall del computer accetti connessioni in entrata per Node. L'indirizzo IP del computer può cambiare: prendi sempre quello che stampa Vite.

Nota: su `http://` in rete locale il gioco funziona, ma il service worker (gioco offline) si attiva solo su `https://` o su `localhost`.

## Struttura

- `src/engine/core/`: logica pura del motore, senza Phaser e tutta testata (valutazione delle bevande, PRNG con seed, turno del giorno, mance).
- `src/engine/ui/`: scene e viste Phaser generiche, guidate dai dati del tema.
- `src/themes/bar/`: il tema bar, solo dati, arte SVG e testi.
- `src/services/`: i18n, storage, audio, condivisione, monetizzazione e analytics (no-op).
- `tests/`: test Vitest.

Il motore non sa nulla di caffè: un nuovo gioco (gelateria, pizzeria al taglio...) è una nuova cartella in `src/themes/`, avviata con `VITE_THEME=<nome> npm run dev`. La guida completa "Come creare un nuovo tema" arriva con M6.
