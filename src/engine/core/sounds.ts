// Sound manifest helpers: pure functions, no Web Audio.
// A theme lists each sound as a synth placeholder; a real recording named after the sound id
// (e.g. `steam.mp3` for the `steam` sound) replaces the placeholder without touching the manifest.

import type { SoundDef, SoundId } from './types';

/** Audio formats picked up from a theme's sounds folder. */
export const SOUND_FILE_EXTENSIONS = ['mp3', 'm4a', 'aac', 'ogg', 'opus', 'webm', 'wav'] as const;

/** './sounds/steam.mp3' → 'steam'; null when the extension is not an audio format. */
export function soundIdFromPath(path: string): SoundId | null {
  const m = /([^/\\]+)\.([a-z0-9]+)$/i.exec(path);
  if (!m) return null;
  const ext = m[2].toLowerCase() as (typeof SOUND_FILE_EXTENSIONS)[number];
  return SOUND_FILE_EXTENSIONS.includes(ext) ? m[1] : null;
}

/**
 * Returns a copy of the manifest where every sound with a matching file (path → URL map, as
 * produced by `import.meta.glob(..., { query: '?url' })`) gets `file` set.
 * A `file` already written in the manifest wins. Files that match no sound id are ignored.
 * When two files share an id (steam.mp3 and steam.ogg), the first in SOUND_FILE_EXTENSIONS order wins.
 */
export function withSoundFiles(
  sounds: Record<SoundId, SoundDef>,
  files: Record<string, string>,
): Record<SoundId, SoundDef> {
  const byId = new Map<SoundId, { url: string; rank: number }>();
  for (const [path, url] of Object.entries(files)) {
    const id = soundIdFromPath(path);
    if (!id) continue;
    const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase() as (typeof SOUND_FILE_EXTENSIONS)[number];
    const rank = SOUND_FILE_EXTENSIONS.indexOf(ext);
    const prev = byId.get(id);
    if (!prev || rank < prev.rank) byId.set(id, { url, rank });
  }
  const out: Record<SoundId, SoundDef> = {};
  for (const [id, def] of Object.entries(sounds)) {
    const found = byId.get(id);
    out[id] = def.file || !found ? { ...def } : { ...def, file: found.url };
  }
  return out;
}
