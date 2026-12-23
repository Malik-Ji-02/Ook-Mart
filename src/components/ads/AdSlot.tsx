import { Capacitor } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import {
  getAdProvider,
  getAdsConfig,
  isPlacementAllowed,
  type AdLoadResult,
  type AdsRuntimeConfig,
  type AllowedAdPlacement,
  type IAdProvider,
} from '../../config/ads';
import {
  getAdConsentStatus,
  hasAdRenderConsent,
  subscribeAdConsent,
  type AdConsentStatus,
} from './adConsent';

export interface AdSlotProps {
  placement: AllowedAdPlacement;
  role: string;
  routePath: string;
  insideReceiptModal?: boolean;
  isNativeOverride?: boolean;
  consentOverride?: AdConsentStatus;
  providerOverride?: IAdProvider;
  configOverride?: AdsRuntimeConfig;
  eagerForTest?: boolean;
}

/**
 * Strictly gated AdMob wrapper:
 * - Renders `null` on web, non-customer roles, unapproved routes, missing DPDP/UMP consent, kill switches, or load failure.
 * - Mounts asynchronously after receipt/content paint with >= 24px separation and explicit "Advertisement" label.
 */
export function AdSlot({
  placement,
  role,
  routePath,
  insideReceiptModal = false,
  isNativeOverride,
  consentOverride,
  providerOverride,
  configOverride,
  eagerForTest = false,
}: AdSlotProps) {
  const { t } = useI18n();
  const isNative = isNativeOverride ?? Capacitor.isNativePlatform();
  const [consent, setConsent] = useState<AdConsentStatus>(() => consentOverride ?? getAdConsentStatus());
  const [adResult, setAdResult] = useState<AdLoadResult | null>(null);

  useEffect(() => {
    if (consentOverride !== undefined) {
      setConsent(consentOverride);
      return;
    }
    return subscribeAdConsent(() => setConsent(getAdConsentStatus()));
  }, [consentOverride]);

  const effectiveConsent = consentOverride ?? consent;
  const allowed =
    isPlacementAllowed(placement, {
      isNative,
      role,
      routePath,
      insideReceiptModal,
      config: configOverride ?? getAdsConfig(),
    }) && hasAdRenderConsent(effectiveConsent);

  const provider = providerOverride ?? getAdProvider();

  useEffect(() => {
    if (!allowed || !provider.isSupported()) {
      setAdResult(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void provider
        .loadBanner(placement, effectiveConsent === 'granted')
        .then((res) => {
          if (!cancelled) setAdResult(res.loaded ? res : null);
        })
        .catch(() => {
          if (!cancelled) setAdResult(null);
        });
    }, eagerForTest ? 0 : 40);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      void provider.hideBanner(placement);
    };
  }, [allowed, provider, placement, effectiveConsent, eagerForTest]);

  if (!allowed || !adResult?.loaded) {
    return null;
  }

  return (
    <aside
      data-testid={`ad-slot-${placement}`}
      aria-label={t('ads.label')}
      style={{
        marginTop: '24px',
        padding: '10px 12px',
        borderRadius: '10px',
        border: '1px solid #d5e0ca',
        background: '#f8faf5',
        fontSize: '12px',
        color: '#3f563a',
      }}
    >
      <div style={{ fontSize: '9.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: '#6b7e64', marginBottom: '4px' }}>
        {t('ads.label')}
      </div>
      <div>{adResult.headline || placement}</div>
    </aside>
  );
}
