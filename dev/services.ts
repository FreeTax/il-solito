// Dev-only test bench for the M5 services: hear every sound, see the receipt PNG, try share/copy.
// Open http://localhost:5173/dev/services.html with `npm run dev`. Not part of the build.

import { buildSummary } from '../src/engine/core/summary';
import type { GameMode, Lang, OrderRecord } from '../src/engine/core/types';
import { AudioManager, SYNTH_PRESETS } from '../src/services/audio';
import {
  canShareFiles,
  copyText,
  downloadBlob,
  receiptFileName,
  receiptShareText,
  renderReceiptPng,
  shareImage,
  type TFunction,
} from '../src/services/share';
import theme from '../src/themes/bar';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- Audio ----
const audio = new AudioManager(theme.sounds, { onMutedChange: (m) => ($('mute').textContent = `Muto: ${m ? 'sì' : 'no'}`) });
(window as unknown as { __audio: AudioManager }).__audio = audio;
const grid = $('sounds');
for (const [id, def] of Object.entries(theme.sounds)) {
  const b = document.createElement('button');
  b.textContent = def.loop ? `${id} ⟳` : id;
  b.title = `synth: ${def.synth}${def.file ? `, file: ${def.file}` : ''}`;
  if (def.loop) b.classList.add('loop');
  b.addEventListener('click', () => {
    if (!def.loop) return audio.play(id);
    if (b.classList.toggle('on')) audio.start(id);
    else audio.stop(id);
  });
  grid.appendChild(b);
}
$('mute').addEventListener('click', () => {
  audio.toggleMute();
  for (const b of grid.querySelectorAll('.loop.on')) b.classList.remove('on');
});
setInterval(() => {
  $('status').textContent = audio.isUnlocked ? 'Audio sbloccato' : "Tocca un pulsante per sbloccare l'audio";
}, 300);

// ---- Receipt ----
const rec = (recipe: string, outcome: OrderRecord['outcome'], tipCents: number): OrderRecord => ({
  items: recipe.split('+'),
  customerType: 'pensionato',
  outcome,
  accuracy: outcome === 'perfect' ? 0.95 : 0.6,
  tipCents,
  reaction: outcome === 'perfect' ? 'happy' : outcome === 'acceptable' ? 'neutral' : 'angry',
  timeMs: 4000,
});

const SCENARIOS: Record<string, { mode: GameMode; complete: boolean; records: OrderRecord[] }> = {
  good: {
    mode: 'daily',
    complete: true,
    records: [
      rec('caffe', 'perfect', 40), rec('macchiato', 'perfect', 50), rec('cappuccino', 'acceptable', 20),
      rec('caffe', 'wrong', 0), rec('cappuccino', 'perfect', 60), rec('macchiato', 'perfect', 40),
      rec('caffe', 'timeout', 0), rec('cappuccino', 'acceptable', 20), rec('caffe', 'perfect', 30), rec('macchiato', 'perfect', 40),
    ],
  },
  bad: {
    mode: 'daily',
    complete: true,
    records: [
      rec('caffe', 'wrong', 0), rec('cappuccino', 'timeout', 0), rec('macchiato', 'acceptable', 10),
      rec('caffe', 'timeout', 0), rec('cappuccino', 'wrong', 0), rec('macchiato', 'wrong', 0),
      rec('caffe', 'perfect', 30), rec('cappuccino', 'timeout', 0), rec('caffe', 'wrong', 0), rec('macchiato', 'timeout', 0),
    ],
  },
  perfect: {
    mode: 'daily',
    complete: true,
    records: ['caffe', 'macchiato', 'cappuccino', 'caffe', 'cappuccino', 'macchiato', 'caffe', 'cappuccino', 'macchiato', 'caffe'].map((r, i) =>
      rec(r, 'perfect', 30 + (i % 3) * 10),
    ),
  },
  rush: {
    mode: 'daily',
    complete: true,
    records: [
      rec('macchiato+cornetto_vuoto', 'perfect', 90), rec('ristretto', 'perfect', 40), rec('cappuccino+cornetto_marmellata', 'perfect', 110),
      rec('americano', 'acceptable', 30), rec('lungo+cornetto_cioccolato', 'wrong', 0), rec('marocchino', 'perfect', 70),
      rec('caffe', 'perfect', 40), rec('caffe+cornetto_crema', 'timeout', 0), rec('macchiato', 'perfect', 60),
      rec('cappuccino+cornetto_crema', 'perfect', 120), rec('lungo', 'perfect', 50), rec('ristretto', 'acceptable', 20),
    ].map((r, i) => ({ ...r, index: i, combo: r.tipCents > 0 ? i % 5 : 0 })),
  },
  free: {
    mode: 'free',
    complete: false,
    records: [rec('cappuccino', 'perfect', 50), rec('caffe', 'acceptable', 10), rec('macchiato', 'wrong', 0), rec('caffe', 'perfect', 40)],
  },
};

// Minimal t: theme texts only; the receipt.* keys fall back to the built-in it/en defaults.
const makeT = (lang: Lang): TFunction => (key) => theme.i18n[lang][key] ?? theme.i18n.it[key] ?? key;

let current: { blob: Blob; name: string; text: string } | null = null;
let previewUrl = '';

async function refresh(): Promise<void> {
  const sc = SCENARIOS[$<HTMLSelectElement>('scenario').value];
  const lang = $<HTMLSelectElement>('lang').value as Lang;
  const summary = buildSummary(theme, sc.mode, '2026-12-03', 3, sc.records, sc.complete);
  const t = makeT(lang);
  const t0 = performance.now();
  const blob = await renderReceiptPng(summary, { theme, lang, t });
  const ms = Math.round(performance.now() - t0);
  const text = receiptShareText(theme, summary, { t, lang });
  current = { blob, name: receiptFileName(theme, summary), text };
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(blob);
  $<HTMLImageElement>('preview').src = previewUrl;
  $<HTMLTextAreaElement>('text').value = text;
  $('info').textContent = `${current.name} · ${(blob.size / 1024).toFixed(0)} KB · disegnato in ${ms} ms · condivisione file: ${canShareFiles() ? 'sì' : 'no (scarica)'}`;
}

$('scenario').addEventListener('change', () => void refresh());
$('lang').addEventListener('change', () => void refresh());
// The blob is ready before the tap: shareImage runs right in the click handler (needed by Safari).
$('shareImg').addEventListener('click', () => {
  if (!current) return;
  void shareImage(current.blob, current.name, { title: theme.title }).then((r) => ($('shareStatus').textContent = `Immagine: ${r}`));
});
$('download').addEventListener('click', () => {
  if (current) downloadBlob(current.blob, current.name);
});
$('copy').addEventListener('click', () => {
  if (!current) return;
  void copyText(current.text).then((ok) => ($('shareStatus').textContent = ok ? 'Testo copiato' : 'Copia non riuscita'));
});

// Exposed for automated checks (headless screenshot of the PNG itself).
(window as unknown as { __receipt: () => Promise<string> }).__receipt = async () => {
  if (!current) await refresh();
  const buf = new Uint8Array(await current!.blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
};

// ?audiotest: renders every preset offline (peak/RMS per second) and drives the AudioManager;
// writes JSON into <pre id="audiotest">. Run headless with --autoplay-policy=no-user-gesture-required.
async function audioTest(): Promise<unknown> {
  const presets: Record<string, unknown> = {};
  for (const [name, preset] of Object.entries(SYNTH_PRESETS)) {
    const out: Record<string, number[]> = {};
    for (const loop of [false, true]) {
      const ctx = new OfflineAudioContext(1, 44100 * 3, 44100);
      preset(ctx, ctx.destination, loop);
      const data = (await ctx.startRendering()).getChannelData(0);
      const rms = [0, 1, 2].map((s) => {
        let sum = 0;
        for (let i = s * 44100; i < (s + 1) * 44100; i++) sum += data[i] * data[i];
        return +Math.sqrt(sum / 44100).toFixed(4);
      });
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      out[loop ? 'loop' : 'once'] = [+peak.toFixed(3), ...rms];
    }
    presets[name] = out;
  }
  const a = audio as unknown as { ctx: AudioContext; loops: Map<string, unknown> };
  audio.unlock();
  await new Promise((r) => setTimeout(r, 300));
  const errors: string[] = [];
  for (const [id, def] of Object.entries(theme.sounds)) {
    try {
      if (def.loop) audio.start(id);
      else audio.play(id);
    } catch (e) {
      errors.push(`${id}: ${(e as Error).message}`);
    }
  }
  const loopsPlaying = a.loops.size;
  audio.setMuted(true);
  const loopsAfterMute = a.loops.size;
  audio.play('coin');
  audio.setMuted(false);
  audio.start('steam');
  audio.start('steam');
  const steamOnce = a.loops.size;
  audio.stop('steam');
  return { presets, manager: { unlocked: audio.isUnlocked, state: a.ctx?.state, errors, loopsPlaying, loopsAfterMute, steamOnce, loopsAfterStop: a.loops.size } };
}

(window as unknown as { __audioTest: typeof audioTest }).__audioTest = audioTest;

// ?scenario=bad&lang=en picks the receipt; ?dump also writes the PNG as base64 into <pre id="dump">
// (for `chrome --headless --dump-dom`).
const params = new URLSearchParams(location.search);
if (params.get('scenario')) $<HTMLSelectElement>('scenario').value = params.get('scenario')!;
if (params.get('lang')) $<HTMLSelectElement>('lang').value = params.get('lang')!;
void refresh().then(async () => {
  if (params.has('audiotest')) {
    const pre = document.createElement('pre');
    pre.id = 'audiotest';
    pre.textContent = JSON.stringify(await audioTest());
    document.body.appendChild(pre);
  }
  if (!params.has('dump')) return;
  const pre = document.createElement('pre');
  pre.id = 'dump';
  pre.textContent = await (window as unknown as { __receipt: () => Promise<string> }).__receipt();
  document.body.appendChild(pre);
});
