// Pure mapping from the theme's sound manifest to what the AudioManager plays. No Web Audio here.

import type { SoundDef, SoundId } from '../../engine/core/types';

export interface SoundPlan {
  id: SoundId;
  /** Synth preset name, always valid (falls back when the manifest names an unknown one). */
  preset: string;
  /** Recording to fetch and decode; while it loads, or if it fails, the preset plays instead. */
  file?: string;
  loop: boolean;
  volume: number;
}

/** Resolves every sound of a manifest. `unknownPresets` lists the ids whose synth name was not found. */
export function planSounds(
  sounds: Record<SoundId, SoundDef>,
  presetNames: readonly string[],
  fallbackPreset: string,
): { plans: Record<SoundId, SoundPlan>; unknownPresets: SoundId[] } {
  const known = new Set(presetNames);
  const plans: Record<SoundId, SoundPlan> = {};
  const unknownPresets: SoundId[] = [];
  for (const [id, def] of Object.entries(sounds)) {
    const ok = known.has(def.synth);
    if (!ok) unknownPresets.push(id);
    plans[id] = {
      id,
      preset: ok ? def.synth : fallbackPreset,
      file: def.file || undefined,
      loop: def.loop ?? false,
      volume: clampVolume(def.volume ?? 1),
    };
  }
  return { plans, unknownPresets };
}

export function clampVolume(v: number): number {
  return Number.isFinite(v) ? Math.min(2, Math.max(0, v)) : 1;
}
