import { describe, expect, it } from 'vitest';
import { soundIdFromPath, withSoundFiles } from '../src/engine/core/sounds';
import type { SoundDef } from '../src/engine/core/types';
import { planSounds } from '../src/services/audio/soundPlan';
import { FALLBACK_PRESET, SYNTH_PRESETS } from '../src/services/audio/synthPresets';
import theme from '../src/themes/bar';

const PRESETS = Object.keys(SYNTH_PRESETS);

describe('sound manifest → files', () => {
  it('reads the sound id from a file path', () => {
    expect(soundIdFromPath('./sounds/steam.mp3')).toBe('steam');
    expect(soundIdFromPath('/src/themes/bar/sounds/happy.OGG')).toBe('happy');
    expect(soundIdFromPath('./sounds/notes.txt')).toBeNull();
    expect(soundIdFromPath('./sounds/README')).toBeNull();
  });

  it('a file named after an id replaces that placeholder, the rest stays synth', () => {
    const sounds: Record<string, SoundDef> = { steam: { synth: 'steam', loop: true }, coin: { synth: 'coin' } };
    const out = withSoundFiles(sounds, { './sounds/steam.mp3': '/assets/steam-abc.mp3', './sounds/unused.mp3': '/x.mp3' });
    expect(out.steam).toEqual({ synth: 'steam', loop: true, file: '/assets/steam-abc.mp3' });
    expect(out.coin).toEqual({ synth: 'coin' });
    expect(out).not.toHaveProperty('unused');
    expect(sounds.steam.file).toBeUndefined(); // input not mutated
  });

  it('a file written in the manifest wins; mp3 wins over wav for the same id', () => {
    const sounds: Record<string, SoundDef> = { steam: { synth: 'steam', file: '/hand.mp3' }, coin: { synth: 'coin' } };
    const out = withSoundFiles(sounds, {
      './sounds/steam.mp3': '/auto.mp3',
      './sounds/coin.wav': '/coin.wav',
      './sounds/coin.mp3': '/coin.mp3',
    });
    expect(out.steam.file).toBe('/hand.mp3');
    expect(out.coin.file).toBe('/coin.mp3');
  });
});

describe('sound manifest → plans', () => {
  it('every sound of the bar theme has a synth preset', () => {
    const { plans, unknownPresets } = planSounds(theme.sounds, PRESETS, FALLBACK_PRESET);
    expect(unknownPresets).toEqual([]);
    expect(Object.keys(plans).sort()).toEqual(Object.keys(theme.sounds).sort());
  });

  it('covers the placeholders of the spec: grinder, steam, clink, pour loop, happy, angry, coins', () => {
    const { plans } = planSounds(theme.sounds, PRESETS, FALLBACK_PRESET);
    expect(plans.grind.preset).toBe('grind');
    expect(plans.steam).toMatchObject({ preset: 'steam', loop: true });
    expect(plans.espresso).toMatchObject({ loop: true });
    expect(plans.serve.preset).toBe('clink');
    expect(plans.happy.preset).toBe('happy');
    expect(plans.angry.preset).toBe('angry');
    expect(plans.coin.preset).toBe('coin');
  });

  it('every station sound exists in the manifest', () => {
    for (const s of theme.stations) if (s.sound) expect(theme.sounds).toHaveProperty(s.sound);
  });

  it('unknown presets fall back, volume is clamped, file and loop pass through', () => {
    const { plans, unknownPresets } = planSounds(
      { a: { synth: 'nope' }, b: { synth: 'coin', volume: 9, file: '/b.mp3', loop: true }, c: { synth: 'coin', volume: Number.NaN } },
      PRESETS,
      FALLBACK_PRESET,
    );
    expect(unknownPresets).toEqual(['a']);
    expect(plans.a).toEqual({ id: 'a', preset: FALLBACK_PRESET, file: undefined, loop: false, volume: 1 });
    expect(plans.b).toEqual({ id: 'b', preset: 'coin', file: '/b.mp3', loop: true, volume: 2 });
    expect(plans.c.volume).toBe(1);
  });
});
