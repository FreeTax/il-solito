import { withSoundFiles } from '../../engine/core/sounds';
import type { SoundDef } from '../../engine/core/types';

// Each sound is a Web Audio placeholder (`synth`). To use a real recording, drop a file named
// after the sound id in ./sounds/ (e.g. `sounds/steam.mp3`): it is picked up automatically and
// replaces the placeholder, no code change. See src/services/audio/README.md.
// The engine plays the generic ids (select, serve, trash, overflow, arrive, happy, neutral, angry, coin, click);
// stations add their own (espresso, steam, shake).
const placeholders: Record<string, SoundDef> = {
  espresso: { synth: 'espresso', loop: true },
  steam: { synth: 'steam', loop: true },
  shake: { synth: 'shake' },
  shaker: { synth: 'rattle', loop: true },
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

const files = import.meta.glob<string>('./sounds/*.{mp3,m4a,aac,ogg,opus,webm,wav}', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const sounds: Record<string, SoundDef> = withSoundFiles(placeholders, files);
