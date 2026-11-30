// The services every scene can use, created once at boot and stored in the game registry
// (see engine/ui/context.ts). connectGameEvents() (./gameHooks.ts) wires them to the game.

import type { ShiftSummary, ThemeDefinition } from '../engine/core/types';
import { NoopAnalyticsService, type AnalyticsService } from './analytics';
import { AudioManager } from './audio';
import { createI18n, type I18n } from './i18n';
import { NoopMonetizationService, type MonetizationService } from './monetization';
import { copyText, receiptFileName, receiptShareText, renderReceiptPng, shareImage, type ShareImageResult } from './share';
import { createStorage, type KeyValueStore } from './storage';

/** Storage key of the mute switch. */
export const MUTED_KEY = 'muted';

export interface ShareService {
  /** Renders the receipt PNG (call when the receipt opens, so the tap can share at once). */
  renderPng(summary: ShiftSummary): Promise<Blob>;
  /** Opens the share sheet with a ready PNG, or downloads it. Call directly from the tap. */
  shareImage(blob: Blob, summary: ShiftSummary): Promise<ShareImageResult>;
  /** The Wordle-style emoji text of a shift. */
  text(summary: ShiftSummary): string;
  copyText(text: string): Promise<boolean>;
}

export interface Services {
  storage: KeyValueStore;
  i18n: I18n;
  audio: AudioManager;
  share: ShareService;
  monetization: MonetizationService;
  analytics: AnalyticsService;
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

  const analytics = new NoopAnalyticsService();
  const audio = new AudioManager(theme.sounds, {
    muted: storage.get<boolean>(MUTED_KEY, false) === true,
    onMutedChange: (muted) => {
      storage.set(MUTED_KEY, muted);
      analytics.track({ name: 'mute_change', muted });
    },
  });
  i18n.onChange((lang) => analytics.track({ name: 'lang_change', lang }));

  const share: ShareService = {
    renderPng: (summary) => renderReceiptPng(summary, { theme, lang: i18n.lang, t: i18n.t, formatMoney: i18n.money }),
    shareImage: (blob, summary) =>
      shareImage(blob, receiptFileName(theme, summary), { title: theme.title, text: share.text(summary) }),
    text: (summary) => receiptShareText(theme, summary, { t: i18n.t, lang: i18n.lang, formatMoney: i18n.money }),
    copyText,
  };

  return { storage, i18n, audio, share, monetization: new NoopMonetizationService(), analytics };
}
