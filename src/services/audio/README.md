# Audio

`AudioManager` suona i suoni elencati nel manifest del tema (`src/themes/<tema>/sounds.ts`):

```ts
const audio = new AudioManager(theme.sounds, { muted: mutoSalvato, onMutedChange: (m) => storage.set('muted', m) });
audio.play('serve');      // one-shot
audio.start('espresso');  // loop finché il giocatore tiene premuta la stazione
audio.stop('espresso');
audio.toggleMute();       // restituisce il nuovo valore
```

- Ogni suono ha un segnaposto Web Audio (`synth`, vedi `synthPresets.ts`). Il gioco non ha bisogno di nessun file audio.
- L'audio si sblocca al primo tocco, clic o tasto (il manager ascolta su `window`; serve a iOS Safari). Prima di allora `play`/`start` non fanno nulla. Una scena può anche chiamare `audio.unlock()` dal proprio gestore di input.
- Quando la scheda va in background i loop si fermano e il contesto si sospende; riparte quando la scheda torna visibile (o al tocco successivo, se il browser lo richiede).
- Il muto ferma i loop e zittisce tutto. Il manager non lo salva: passa `muted` e `onMutedChange` per collegarlo al servizio storage.

## Sostituire un segnaposto con una registrazione vera

1. Metti il file in `src/themes/bar/sounds/`, **con il nome dell'id del suono** nel manifest: `steam.mp3` sostituisce `steam`, `espresso.m4a` il loop del versamento, `happy.ogg` il cliente felice, e così via.
2. Fine. `sounds.ts` raccoglie da solo ogni file di quella cartella (`import.meta.glob`), Vite lo include nella build con un nome con hash e il manager lo scarica e lo decodifica quando l'audio si sblocca. Finché non è pronto, o se non si carica, suona il segnaposto.

Note:

- Formati: `mp3`, `m4a`, `aac`, `ogg`, `opus`, `webm`, `wav`. Meglio **mp3 o m4a/aac** (vanno ovunque, anche su iOS Safari). Se due file hanno lo stesso id vince il primo in quest'ordine.
- I loop (`loop: true` nel manifest, per esempio `espresso` e `steam`) vanno tagliati in modo che si ripetano senza stacchi: niente silenzio all'inizio o alla fine.
- File corti e leggeri: un one-shot sotto 1 s, un loop da 1 a 3 s, mono, circa 96 kbps.
- Per un nome diverso o un file in un'altra cartella, scrivi `file` a mano nel manifest: `steam: { synth: 'steam', loop: true, file: new URL('./sounds/vapore_v2.mp3', import.meta.url).href }`. Il `file` scritto a mano vince su quello automatico.
- `volume` nel manifest (da 0 a 2, default 1) bilancia una registrazione rispetto alle altre.
- Cancella il file per tornare al segnaposto.

Id del tema bar: `espresso` (versamento, loop), `steam` (vapore, loop), `grind` (macinino), `shake` (cacao), `select` e `serve` (tintinnio della tazzina), `trash`, `overflow` (splash), `arrive` (campanello della porta), `happy`, `neutral`, `angry`, `coin` (monete della mancia), `click`.
