// The services every scene can use, created once at boot and stored in the game registry
// (see engine/ui/context.ts). Other services (audio, share, ...) are added here as fields.

import type { ThemeDefinition } from '../engine/core/types';
import { createI18n, type I18n } from './i18n';
import { createStorage, type KeyValueStore } from './storage';

export interface Services {
  storage: KeyValueStore;
  i18n: I18n;
}

export function createServices(theme: ThemeDefinition): Services {
  const storage = createStorage(theme.storageNamespace);
  const i18n = createI18n({
    storage,
    theme: theme.i18n,
    warn: import.meta.env.DEV ? (m) => console.warn(m) : undefined,
  });
  const syncHtmlLang = () => {
    if (typeof document !== 'undefined') document.documentElement.lang = i18n.lang;
  };
  syncHtmlLang();
  i18n.onChange(syncHtmlLang);
  return { storage, i18n };
}
