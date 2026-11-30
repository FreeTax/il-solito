import { defineConfig, type Plugin } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Phaser is built from its source entry "phaser-core" (no physics, tilemaps,
// particles or Phaser sound): the game draws with Graphics/Images/Text and has
// its own Web Audio manager. Phaser's source checks build flags with
// `typeof FLAG`; this plugin replaces them the way Phaser's own webpack build does,
// so the bundler can drop the unused code.
const phaserCore = fileURLToPath(new URL('./node_modules/phaser/src/phaser-core.js', import.meta.url));
const phaserSrc = fileURLToPath(new URL('./node_modules/phaser/src/', import.meta.url));

const PHASER_FLAGS: Record<string, boolean> = {
  CANVAS_RENDERER: true,
  WEBGL_RENDERER: true,
  WEBGL_DEBUG: false,
  EXPERIMENTAL: false,
  FEATURE_SOUND: false,
  PLUGIN_CAMERA3D: false,
  PLUGIN_FBINSTANT: false,
};

function phaserFlags(): Plugin {
  const pattern = new RegExp(`typeof (${Object.keys(PHASER_FLAGS).join('|')})\\b`, 'g');
  return {
    name: 'phaser-build-flags',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('/node_modules/phaser/src/')) return null;
      let out = code.replace(pattern, (_m, flag: string) => (PHASER_FLAGS[flag] ? '"boolean"' : 'false'));
      out = out.replace(/\bglobal\.Phaser\s*=/g, 'globalThis.Phaser =');
      return out === code ? null : { code: out, map: null };
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [phaserFlags()],
  resolve: {
    alias: [
      { find: /^phaser$/, replacement: phaserCore },
      // Extra Phaser modules not in phaser-core, added in src/engine/ui/phaserExtras.ts.
      { find: /^phaser-src\//, replacement: phaserSrc },
    ],
  },
  optimizeDeps: {
    // Pre-bundle the CommonJS source once in dev, with the same flags.
    include: ['phaser', 'phaser-src/gameobjects/container/Container.js', 'phaser-src/gameobjects/container/ContainerFactory.js'],
    rolldownOptions: { plugins: [phaserFlags()] },
  },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'phaser', test: /node_modules[\\/]phaser/ }],
        },
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
