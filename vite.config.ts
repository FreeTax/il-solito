import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VitePWA } from 'vite-plugin-pwa';
import { loadEnv } from 'vite';
import { defineConfig, type Plugin } from 'vitest/config';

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

/** The theme to build: VITE_THEME=<folder in src/themes> (default "bar"). Only that theme is bundled. */
function themeEntry(mode: string): string {
  const name = loadEnv(mode, process.cwd(), 'VITE_').VITE_THEME || process.env.VITE_THEME || 'bar';
  const entry = fileURLToPath(new URL(`./src/themes/${name}/index.ts`, import.meta.url));
  if (!existsSync(entry)) throw new Error(`VITE_THEME="${name}": src/themes/${name}/index.ts not found`);
  return entry;
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    phaserFlags(),
    VitePWA({
      // The app registers the service worker itself (src/services/pwa.ts): no extra client code.
      injectRegister: false,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon.svg', 'icons/apple-touch-icon-180.png'],
      manifest: {
        name: 'Il Solito',
        short_name: 'Il Solito',
        description: 'Il bar sotto casa, un caffè alla volta: gioco casual del barista.',
        lang: 'it',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#3b2a22',
        theme_color: '#3b2a22',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,mp3,m4a,ogg,opus,wav}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  resolve: {
    alias: [
      { find: /^@theme$/, replacement: themeEntry(mode) },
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
}));
