// Web Audio manager: one-shots with play(id), loops with start(id) / stop(id).
// Each sound comes from the theme manifest: a recording when the manifest has `file`
// (fetched and decoded in the background), otherwise, or until it is ready, a synth placeholder.
// How to replace a placeholder with a recording: see ./README.md.

import type { SoundDef, SoundId } from '../../engine/core/types';
import { planSounds, type SoundPlan } from './soundPlan';
import { FALLBACK_PRESET, SYNTH_PRESETS, type Voice } from './synthPresets';

export interface AudioManagerOptions {
  /** Start muted (e.g. the value saved in storage). */
  muted?: boolean;
  /** Called after every mute change, to save it (the storage service is wired at integration). */
  onMutedChange?: (muted: boolean) => void;
  /** Where to listen for the first user gesture. Default: window. */
  unlockTarget?: EventTarget;
  /** Master volume 0..1. Default 0.8. */
  volume?: number;
}

type AudioContextCtor = new (options?: AudioContextOptions) => AudioContext;

const GESTURES = ['pointerdown', 'touchend', 'mousedown', 'keydown'] as const;

export class AudioManager {
  private readonly plans: Record<SoundId, SoundPlan>;
  private readonly buffers = new Map<SoundId, AudioBuffer>();
  private readonly loops = new Map<SoundId, Voice>();
  private readonly opts: AudioManagerOptions;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted: boolean;
  private unlocked = false;
  private listening = false;
  private destroyed = false;

  constructor(sounds: Record<SoundId, SoundDef>, opts: AudioManagerOptions = {}) {
    this.opts = opts;
    this.muted = opts.muted ?? false;
    const { plans, unknownPresets } = planSounds(sounds, Object.keys(SYNTH_PRESETS), FALLBACK_PRESET);
    this.plans = plans;
    if (unknownPresets.length && import.meta.env?.DEV) {
      console.warn(`[audio] unknown synth preset for: ${unknownPresets.join(', ')} (using "${FALLBACK_PRESET}")`);
    }
    if (typeof window !== 'undefined') {
      this.addGestureListeners();
      document.addEventListener('visibilitychange', this.onVisibility);
    }
  }

  /** True once the browser lets us play (after the first tap/click/key). */
  get isUnlocked(): boolean {
    return this.unlocked;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  has(id: SoundId): boolean {
    return id in this.plans;
  }

  /** Plays a sound once. Ignored when muted, before the first gesture, or for unknown ids. */
  play(id: SoundId, volume = 1): void {
    const plan = this.ready(id);
    if (plan) this.voice(plan, false, volume);
  }

  /** Starts a loop (pouring, steam). Calling it again while it plays does nothing. */
  start(id: SoundId, volume = 1): void {
    if (this.loops.has(id)) return;
    const plan = this.ready(id);
    if (plan) this.loops.set(id, this.voice(plan, true, volume));
  }

  /** Stops a loop started with start(id), with a short fade. */
  stop(id: SoundId): void {
    this.loops.get(id)?.stop();
    this.loops.delete(id);
  }

  stopAll(): void {
    for (const id of [...this.loops.keys()]) this.stop(id);
  }

  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.muted = muted;
    if (muted) this.stopAll();
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.02);
    this.opts.onMutedChange?.(muted);
  }

  /** Flips mute and returns the new value. */
  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Creates/resumes the AudioContext. Must run inside a user gesture handler; the manager
   * already calls it on the first pointer/touch/key event, but a scene can call it too.
   */
  unlock(): void {
    if (this.destroyed) return;
    const ctx = this.ensureContext();
    if (!ctx) {
      this.removeGestureListeners();
      return;
    }
    // iOS Safari only unlocks when a sound starts inside the gesture: play one silent sample.
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, 22050);
    silent.connect(ctx.destination);
    silent.start(0);
    if (ctx.state === 'running') {
      this.markUnlocked();
    } else {
      ctx.resume().then(
        () => {
          if (ctx.state === 'running') this.markUnlocked();
        },
        () => {
          /* still locked: the next gesture tries again */
        },
      );
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.stopAll();
    this.removeGestureListeners();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }

  // ---- internals ----

  private get masterVolume(): number {
    return Math.min(1, Math.max(0, this.opts.volume ?? 0.8));
  }

  private ready(id: SoundId): SoundPlan | null {
    if (this.muted || !this.unlocked || !this.ctx || !this.master) return null;
    if (this.ctx.state !== 'running') return null;
    const plan = this.plans[id];
    if (!plan && import.meta.env?.DEV) console.warn(`[audio] unknown sound "${id}"`);
    return plan ?? null;
  }

  private voice(plan: SoundPlan, loop: boolean, volume: number): Voice {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.value = plan.volume * volume;
    out.connect(this.master!);
    const buffer = this.buffers.get(plan.id);
    const inner = buffer ? this.bufferVoice(ctx, buffer, out, loop) : SYNTH_PRESETS[plan.preset](ctx, out, loop);
    if (!loop) {
      // Disconnect the per-voice gain once a one-shot is surely over.
      const ms = ((buffer?.duration ?? 2) + 0.5) * 1000;
      setTimeout(() => out.disconnect(), ms);
    }
    return {
      stop() {
        inner.stop();
        setTimeout(() => out.disconnect(), 200);
      },
    };
  }

  private bufferVoice(ctx: AudioContext, buffer: AudioBuffer, out: AudioNode, loop: boolean): Voice {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    const env = ctx.createGain();
    src.connect(env).connect(out);
    src.start();
    let stopped = false;
    return {
      stop() {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        env.gain.setValueAtTime(env.gain.value, t);
        env.gain.linearRampToValueAtTime(0, t + 0.06);
        try {
          src.stop(t + 0.08);
        } catch {
          /* already ended */
        }
      },
    };
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor({ latencyHint: 'interactive' });
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.masterVolume;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    void this.loadFiles(ctx);
    return ctx;
  }

  /** Fetches and decodes every recording in the manifest. Failures keep the synth placeholder. */
  private async loadFiles(ctx: AudioContext): Promise<void> {
    await Promise.all(
      Object.values(this.plans)
        .filter((p) => p.file)
        .map(async (p) => {
          try {
            const res = await fetch(p.file!);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
            if (this.ctx === ctx) this.buffers.set(p.id, buffer);
          } catch (err) {
            console.warn(`[audio] could not load "${p.file}" for "${p.id}", keeping the placeholder`, err);
          }
        }),
    );
  }

  private markUnlocked(): void {
    this.unlocked = true;
    this.removeGestureListeners();
  }

  /** Some browsers (iOS) refuse to resume without a new gesture: wait for one again. */
  private relock(): void {
    if (this.destroyed || this.listening) return;
    this.unlocked = false;
    this.addGestureListeners();
  }

  private readonly onGesture = (): void => this.unlock();

  /** Pause everything when the tab goes to the background, resume when it comes back. */
  private readonly onVisibility = (): void => {
    const ctx = this.ctx;
    if (!ctx || !this.unlocked) return;
    if (document.hidden) {
      this.stopAll();
      void ctx.suspend();
    } else {
      ctx.resume().then(
        () => {
          if (ctx.state !== 'running') this.relock();
        },
        () => this.relock(),
      );
    }
  };

  private addGestureListeners(): void {
    const target = this.opts.unlockTarget ?? window;
    for (const ev of GESTURES) target.addEventListener(ev, this.onGesture, { capture: true, passive: true });
    this.listening = true;
  }

  private removeGestureListeners(): void {
    if (!this.listening || typeof window === 'undefined') return;
    const target = this.opts.unlockTarget ?? window;
    for (const ev of GESTURES) target.removeEventListener(ev, this.onGesture, { capture: true });
    this.listening = false;
  }
}
