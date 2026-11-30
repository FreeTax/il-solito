// Monetization behind an interface. The prototype ships the no-op version; a real one
// (e.g. AdMob + in-app purchases through Capacitor) implements the same interface later
// without touching the game.

export type RewardedAdPlacement = 'double_tips' | 'retry_daily' | 'extra_patience';
export type RewardedAdResult = 'rewarded' | 'skipped' | 'unavailable';

export interface MonetizationService {
  /** Shows a rewarded ad. 'rewarded' only when the player watched it to the end. */
  showRewardedAd(placement: RewardedAdPlacement): Promise<RewardedAdResult>;
  /** True after a successful "remove ads" purchase (or restore). */
  isAdsRemoved(): boolean;
  /** Starts the "remove ads" purchase. Resolves true when the purchase went through. */
  purchaseRemoveAds(): Promise<boolean>;
}

/** No ads, no purchases: every ad is 'unavailable' and nothing can be bought. */
export class NoopMonetizationService implements MonetizationService {
  async showRewardedAd(_placement: RewardedAdPlacement): Promise<RewardedAdResult> {
    return 'unavailable';
  }

  isAdsRemoved(): boolean {
    return false;
  }

  async purchaseRemoveAds(): Promise<boolean> {
    return false;
  }
}
