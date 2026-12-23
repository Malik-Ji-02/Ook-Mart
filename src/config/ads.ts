export type AllowedAdPlacement =
  | 'home_banner'
  | 'payment_success_1'
  | 'payment_success_2'
  | 'payment_success_3'
  | 'payment_success_4'
  | 'payment_success_5';

export interface AdLoadResult {
  loaded: boolean;
  reason?: string;
  headline?: string;
}

export interface IAdProvider {
  readonly id: string;
  isSupported(): boolean;
  loadBanner(placement: AllowedAdPlacement, personalized: boolean): Promise<AdLoadResult>;
  hideBanner(placement: AllowedAdPlacement): Promise<void>;
}

/**
 * Default v1 provider while @capacitor-community/admob@8.5.1 native SDK & App/Unit IDs are pending owner setup.
 * Always collapses cleanly to zero height on web and unconfigured native builds.
 */
export class NullAdProvider implements IAdProvider {
  readonly id = 'null_ad_provider';

  isSupported(): boolean {
    return false;
  }

  async loadBanner(_placement: AllowedAdPlacement, _personalized: boolean): Promise<AdLoadResult> {
    return { loaded: false, reason: 'native_sdk_pending' };
  }

  async hideBanner(_placement: AllowedAdPlacement): Promise<void> {
    // no-op
  }
}

export interface AdsRuntimeConfig {
  globalEnabled: boolean;
  killHomeBanner: boolean;
  killPaymentSuccess: boolean;
  paymentSuccessSlotCount: number;
}

function readEnvFlag(name: string, fallback: boolean): boolean {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const val = env[name];
  if (val === undefined) return fallback;
  return val === 'true' || val === '1';
}

function readEnvInt(name: string, fallback: number, min: number, max: number): number {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const raw = Number(env[name]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(raw)));
}

export function getAdsConfig(): AdsRuntimeConfig {
  return {
    globalEnabled: readEnvFlag('VITE_ADMOB_ENABLED', true),
    killHomeBanner: readEnvFlag('VITE_ADMOB_KILL_HOME_BANNER', false),
    killPaymentSuccess: readEnvFlag('VITE_ADMOB_KILL_PAYMENT_SUCCESS', false),
    paymentSuccessSlotCount: readEnvInt('VITE_ADMOB_RECEIPT_SLOTS', 3, 1, 5),
  };
}

export function isPlacementAllowed(
  placement: AllowedAdPlacement,
  params: {
    isNative: boolean;
    role: string;
    routePath: string;
    insideReceiptModal?: boolean;
    config?: AdsRuntimeConfig;
  },
): boolean {
  const cfg = params.config ?? getAdsConfig();
  if (!params.isNative || !cfg.globalEnabled || params.role !== 'customer') {
    return false;
  }

  if (placement === 'home_banner') {
    if (cfg.killHomeBanner) return false;
    return params.routePath === '/customer/discover' || params.routePath === '/';
  }

  const m = /^payment_success_([1-5])$/.exec(placement);
  if (!m) return false;
  if (cfg.killPaymentSuccess || !params.insideReceiptModal) return false;
  const idx = Number(m[1]);
  return idx >= 1 && idx <= cfg.paymentSuccessSlotCount;
}

let activeProvider: IAdProvider = new NullAdProvider();

export function getAdProvider(): IAdProvider {
  return activeProvider;
}

export function setAdProvider(provider: IAdProvider): void {
  activeProvider = provider;
}
