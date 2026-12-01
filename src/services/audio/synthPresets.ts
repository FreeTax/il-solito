// Web Audio placeholder sounds. Each preset builds its nodes on demand, so importing this file
// never touches Web Audio (safe in tests and before the first user gesture).
//
// A preset is called with the context, the output node and `loop`:
// - loop = false: the sound plays once and stops by itself.
// - loop = true:  the sound holds until `voice.stop()` (pouring, steam). Presets that make no sense
//   as a loop (clink, coin...) just play once and ignore it.

export interface Voice {
  /** Stops the sound with a short fade (no click). Safe to call more than once. */
  stop(): void;
}

export type SynthPreset = (ctx: BaseAudioContext, out: AudioNode, loop: boolean) => Voice;

const FADE = 0.06;
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/** 2 s of white noise, shared by every noise-based preset (looped when needed). */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Small LCG instead of Math.random: same noise every time, nothing to do with gameplay.
    let s = 0x2468ace;
    for (let i = 0; i < data.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      data[i] = s / 2147483648 - 1;
    }
    noiseCache.set(ctx, buf);
  }
  return buf;
}

function noise(ctx: BaseAudioContext, loop = true): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = loop;
  return src;
}

function gain(ctx: BaseAudioContext, value = 0): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
}

/** Simple attack/decay envelope on a gain param, starting at t. */
function pluck(param: AudioParam, t: number, peak: number, attack: number, decay: number): void {
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

/**
 * Wraps a set of sources feeding `env` into a Voice: one-shots stop at `t0 + duration`,
 * loops hold at `level` until stop() fades them out.
 */
function voice(
  ctx: BaseAudioContext,
  env: GainNode,
  sources: AudioScheduledSourceNode[],
  loop: boolean,
  duration: number,
  level: number,
  attack = 0.04,
): Voice {
  const t0 = ctx.currentTime;
  let stopped = false;
  const end = (at: number) => {
    for (const s of sources) {
      try {
        s.stop(at);
      } catch {
        /* already stopped */
      }
    }
  };
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(level, t0 + attack);
  for (const s of sources) s.start(t0);
  if (!loop) {
    env.gain.setValueAtTime(level, Math.max(t0 + attack, t0 + duration - FADE * 2));
    env.gain.linearRampToValueAtTime(0, t0 + duration);
    end(t0 + duration + 0.02);
  }
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      env.gain.cancelScheduledValues(t);
      env.gain.setValueAtTime(env.gain.value, t);
      env.gain.linearRampToValueAtTime(0, t + FADE);
      end(t + FADE + 0.02);
    },
  };
}

/** A one-shot made of scheduled sources only; stop() cuts it short. */
function oneShot(ctx: BaseAudioContext, out: GainNode, sources: AudioScheduledSourceNode[], duration: number): Voice {
  const t0 = ctx.currentTime;
  for (const s of sources) {
    s.start(t0);
    s.stop(t0 + duration);
  }
  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + FADE);
    },
  };
}

/** Pouring liquid: low-passed noise whose cutoff and level wobble, like a thin stream. */
const pour: SynthPreset = (ctx, out, loop) => {
  const src = noise(ctx);
  const lp = filter(ctx, 'lowpass', 750, 6);
  const bp = filter(ctx, 'bandpass', 420, 1.2);
  const env = gain(ctx);
  const wobble = osc(ctx, 'sine', 7.5);
  const wobbleDepth = gain(ctx, 260);
  wobble.connect(wobbleDepth).connect(lp.frequency);
  const trem = osc(ctx, 'triangle', 13);
  const tremDepth = gain(ctx, 0.08);
  const tremNode = gain(ctx, 1);
  trem.connect(tremDepth).connect(tremNode.gain);
  src.connect(lp).connect(bp).connect(tremNode).connect(env).connect(out);
  return voice(ctx, env, [src, wobble, trem], loop, 1.2, 0.55, 0.12);
};

/** Milk steam wand: bright hiss with a slow swell and a hint of gurgle. */
const steam: SynthPreset = (ctx, out, loop) => {
  const src = noise(ctx);
  const hp = filter(ctx, 'highpass', 2800, 0.7);
  const peak = filter(ctx, 'peaking', 6500, 2);
  peak.gain.value = 6;
  const env = gain(ctx);
  const gurgle = osc(ctx, 'sine', 3.2);
  const gurgleDepth = gain(ctx, 900);
  gurgle.connect(gurgleDepth).connect(peak.frequency);
  src.connect(hp).connect(peak).connect(env).connect(out);
  return voice(ctx, env, [src, gurgle], loop, 1.5, 0.11, 0.25);
};

/** Coffee grinder: band-passed noise chopped by a fast LFO, with a motor hum underneath. */
const grind: SynthPreset = (ctx, out, loop) => {
  const src = noise(ctx);
  const bp = filter(ctx, 'bandpass', 1400, 1.8);
  const chop = gain(ctx, 0.6);
  const lfo = osc(ctx, 'square', 38);
  const lfoDepth = gain(ctx, 0.4);
  lfo.connect(lfoDepth).connect(chop.gain);
  const motor = osc(ctx, 'sawtooth', 95);
  const motorLp = filter(ctx, 'lowpass', 300);
  const motorLevel = gain(ctx, 0.35);
  const env = gain(ctx);
  src.connect(bp).connect(chop).connect(env);
  motor.connect(motorLp).connect(motorLevel).connect(env);
  env.connect(out);
  return voice(ctx, env, [src, lfo, motor], loop, 1.3, 0.4, 0.08);
};

/** Cocoa shaker: three quick bright noise bursts. */
const shake: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const src = noise(ctx);
  const bp = filter(ctx, 'bandpass', 5200, 1.5);
  const env = gain(ctx);
  for (let i = 0; i < 3; i++) pluck(env.gain, t0 + i * 0.09, 0.5, 0.005, 0.06);
  src.connect(bp).connect(env).connect(out);
  return oneShot(ctx, env, [src], 0.35);
};

/** Cocktail shaker held: ice rattling, bright noise chopped by a fast irregular LFO. */
const rattle: SynthPreset = (ctx, out, loop) => {
  const src = noise(ctx);
  const bp = filter(ctx, 'bandpass', 3600, 2.2);
  const chop = gain(ctx, 0.5);
  const lfo = osc(ctx, 'square', 9);
  const lfoDepth = gain(ctx, 0.5);
  lfo.connect(lfoDepth).connect(chop.gain);
  const env = gain(ctx);
  src.connect(bp).connect(chop).connect(env).connect(out);
  return voice(ctx, env, [src, lfo], loop, 0.8, 0.45, 0.05);
};

/** Cup clink: two inharmonic sines with a fast decay. */
const clink: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const master = gain(ctx, 1);
  master.connect(out);
  const sources: OscillatorNode[] = [];
  for (const [f, level] of [[2350, 0.32], [3610, 0.18], [5870, 0.07]] as const) {
    const o = osc(ctx, 'sine', f);
    const g = gain(ctx);
    pluck(g.gain, t0, level, 0.002, 0.28);
    o.connect(g).connect(master);
    sources.push(o);
  }
  return oneShot(ctx, master, sources, 0.35);
};

/** Drink in the bin: a dull thud with a falling pitch. */
const trash: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const master = gain(ctx, 1);
  master.connect(out);
  const thud = osc(ctx, 'sine', 140);
  thud.frequency.setValueAtTime(140, t0);
  thud.frequency.exponentialRampToValueAtTime(45, t0 + 0.25);
  const tg = gain(ctx);
  pluck(tg.gain, t0, 0.7, 0.005, 0.28);
  thud.connect(tg).connect(master);
  const src = noise(ctx);
  const lp = filter(ctx, 'lowpass', 600);
  const ng = gain(ctx);
  pluck(ng.gain, t0, 0.35, 0.003, 0.15);
  src.connect(lp).connect(ng).connect(master);
  return oneShot(ctx, master, [thud, src], 0.4);
};

/** Overflow splash: noise burst sweeping down from bright to dull. */
const splash: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const src = noise(ctx);
  const bp = filter(ctx, 'bandpass', 2600, 0.9);
  bp.frequency.setValueAtTime(2600, t0);
  bp.frequency.exponentialRampToValueAtTime(380, t0 + 0.5);
  const env = gain(ctx);
  pluck(env.gain, t0, 0.7, 0.01, 0.55);
  src.connect(bp).connect(env).connect(out);
  return oneShot(ctx, env, [src], 0.6);
};

/** Shop-door bell when a customer walks in: two soft strikes. */
const bell: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const master = gain(ctx, 1);
  master.connect(out);
  const sources: OscillatorNode[] = [];
  for (const [delay, base] of [[0, 1318.5], [0.16, 1568]] as const) {
    for (const [mul, level] of [[1, 0.2], [2.76, 0.06]] as const) {
      const o = osc(ctx, 'sine', base * mul);
      const g = gain(ctx);
      pluck(g.gain, t0 + delay, level, 0.004, 0.9);
      o.connect(g).connect(master);
      sources.push(o);
    }
  }
  return oneShot(ctx, master, sources, 1.2);
};

/** Notes played in sequence with a soft triangle tone. */
function melody(ctx: BaseAudioContext, out: AudioNode, notes: number[], step: number, length: number, type: OscillatorType, level: number): Voice {
  const t0 = ctx.currentTime;
  const master = gain(ctx, 1);
  master.connect(out);
  const sources = notes.map((f, i) => {
    const o = osc(ctx, type, f);
    const g = gain(ctx);
    pluck(g.gain, t0 + i * step, level, 0.01, length);
    o.connect(g).connect(master);
    return o;
  });
  return oneShot(ctx, master, sources, notes.length * step + length + 0.05);
}

/** Happy customer: a quick rising major arpeggio. */
const happy: SynthPreset = (ctx, out) => melody(ctx, out, [523.25, 659.25, 783.99, 1046.5], 0.075, 0.22, 'triangle', 0.28);

/** Neutral customer: a short "mm-hm", two flat notes. */
const neutral: SynthPreset = (ctx, out) => melody(ctx, out, [440, 392], 0.12, 0.16, 'triangle', 0.22);

/** Angry customer: a sawtooth grumble sliding down. */
const angry: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const o = osc(ctx, 'sawtooth', 320);
  o.frequency.setValueAtTime(320, t0);
  o.frequency.exponentialRampToValueAtTime(85, t0 + 0.6);
  const vib = osc(ctx, 'sine', 11);
  const vibDepth = gain(ctx, 12);
  vib.connect(vibDepth).connect(o.frequency);
  const lp = filter(ctx, 'lowpass', 1300, 2);
  const env = gain(ctx);
  pluck(env.gain, t0, 0.3, 0.02, 0.62);
  o.connect(lp).connect(env).connect(out);
  return oneShot(ctx, env, [o, vib], 0.7);
};

/** Tip coins: two bright pings, the second higher. */
const coin: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const master = gain(ctx, 1);
  master.connect(out);
  const sources: OscillatorNode[] = [];
  for (const [delay, f] of [[0, 1760], [0.07, 2637]] as const) {
    for (const [mul, level, type] of [[1, 0.18, 'sine'], [2, 0.05, 'triangle']] as const) {
      const o = osc(ctx, type, f * mul);
      const g = gain(ctx);
      pluck(g.gain, t0 + delay, level, 0.003, delay ? 0.35 : 0.08);
      o.connect(g).connect(master);
      sources.push(o);
    }
  }
  return oneShot(ctx, master, sources, 0.5);
};

/** UI click: a tiny wooden tick. */
const click: SynthPreset = (ctx, out) => {
  const t0 = ctx.currentTime;
  const o = osc(ctx, 'sine', 1900);
  o.frequency.setValueAtTime(1900, t0);
  o.frequency.exponentialRampToValueAtTime(700, t0 + 0.03);
  const env = gain(ctx);
  pluck(env.gain, t0, 0.25, 0.001, 0.04);
  o.connect(env).connect(out);
  return oneShot(ctx, env, [o], 0.06);
};

/** Preset name (the `synth` field of a SoundDef) → builder. */
export const SYNTH_PRESETS: Record<string, SynthPreset> = {
  espresso: pour,
  pour,
  steam,
  grind,
  shake,
  rattle,
  clink,
  trash,
  splash,
  bell,
  happy,
  neutral,
  angry,
  coin,
  click,
};

/** Used when a manifest names a preset that does not exist (a soft click, never silence). */
export const FALLBACK_PRESET = 'click';
