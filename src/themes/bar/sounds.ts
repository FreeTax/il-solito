import type { SoundDef } from '../../engine/core/types';

// Each sound is a Web Audio placeholder (`synth`). To use a real recording, drop the file in
// ./sounds/ and add e.g. `file: new URL('./sounds/steam.mp3', import.meta.url).href`.
// The engine plays the generic ids (select, serve, trash, overflow, arrive, happy, neutral, angry, coin, click);
// stations add their own (espresso, steam, shake).
export const sounds: Record<string, SoundDef> = {
  espresso: { synth: 'espresso', loop: true },
  steam: { synth: 'steam', loop: true },
  shake: { synth: 'shake' },
  select: { synth: 'clink' },
  serve: { synth: 'clink' },
  trash: { synth: 'trash' },
  overflow: { synth: 'splash' },
  arrive: { synth: 'bell' },
  happy: { synth: 'happy' },
  neutral: { synth: 'neutral' },
  angry: { synth: 'angry' },
  coin: { synth: 'coin' },
  click: { synth: 'click' },
  grind: { synth: 'grind' },
};
