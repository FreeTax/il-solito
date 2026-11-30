// The active theme, chosen at build time with VITE_THEME (see vite.config.ts).
declare module '@theme' {
  import type { ThemeDefinition } from './engine/core/types';
  const theme: ThemeDefinition;
  export default theme;
}
