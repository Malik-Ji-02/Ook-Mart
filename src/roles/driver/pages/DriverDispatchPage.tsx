import { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import {
  acceptDriverOfferApi,
  declineDriverOfferApi,
  deliverDriverJobApi,
  fetchDriverDispatchApi,
  pickupDriverJobApi,
  setDriverOnlineApi,
  type DriverFeedDto,
} from '../../../data/deliveryApi';
import { useI18n } from '../../../i18n/I18nContext';
import { useDriverForegroundTracking } from '../useDriverForegroundTracking';
import { Icon } from '../../../shared/Icon';
import { SectionHeading } from '../../../shared/SectionHeading';

export function DriverDispatchPage() {
  const {
    authName,
    deliveryOnline,
    setDeliveryOnline,
    setActiveDeliveryId,
    setModal,
    notify,
    go,
    realtimeTick,
    isAuthenticated,
  } = useAppContext();
  const { t, formatPaise } = useI18n();

  const [feed, setFeed] = useState<DriverFeedDto | null>(null);
  const [pinByJob, setPinByJob] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await fetchDriverDispatchApi();
      setFeed(res);
      setDeliveryOnline(res.profile.isOnline);
      const liveJob = res.activeJobs.find((j) => j.delivState === 'assigned' || j.delivState === 'picked_up');
      setActiveDeliveryId(liveJob ? liveJob.id : null);
    } catch {
      // silent fallback
    }
  }, [isAuthenticated, setDeliveryOnline, setActiveDeliveryId]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed, realtimeTick]);

  async function toggleOnline() {
    setBusyId('online');
    try {
      const next = !deliveryOnline;
      await setDriverOnlineApi(next);
      setDeliveryOnline(next);
      notify(next ? 'You are now online & accepting orders!' : 'You are now offline');
      await loadFeed();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update duty status.');
    } finally {
      setBusyId(null);
    }
  }

  async function runJobAction(jobId: string, fn: () => Promise<unknown>, successMsg: string) {
    setBusyId(jobId);
    try {
      await fn();
      notify(successMsg);
      await loadFeed();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  const liveActiveJob = feed?.activeJobs.find((j) => j.delivState === 'assigned' || j.delivState === 'picked_up') ?? null;
  const completedCount = feed?.activeJobs.filter((j) => j.delivState === 'delivered').length ?? 0;
  const totalEarnedPaise = feed?.ledger.totalEarnedPaise ?? 0;

  useDriverForegroundTracking(
    liveActiveJob?.id ?? null,
    liveActiveJob ? { lat: liveActiveJob.shopLat, lng: liveActiveJob.shopLng } : { lat: 29.3885, lng: 76.9652 },
    Boolean(isAuthenticated && liveActiveJob),
  );

  return (
    <div className="delivery-fleet-panel">
      <div className="page-heading">
        <div>
          <div className="eyebrow">OOK MART DELIVERY FLEET</div>
          <h1>Fleet Dispatch & Active Orders</h1>
          <p>
            Delivery Partner: {feed?.profile.fullName || authName || 'Driver'} · {feed?.profile.vehKind || 'two_wheeler'} ({feed?.profile.vehRegNo || '—'})
          </p>
        </div>
        <button className="primary" onClick={() => go('Route')}>
          <Icon name="ruler" size={16} /> View Full Route Map (Live)
        </button>
      </div>

      <div className="fleet-status-banner">
        <div className="fleet-status-left">
          <span className={`fleet-online-dot ${deliveryOnline ? 'active' : ''}`} />
          <div>
            <strong>{deliveryOnline ? 'Online & Available for Orders' : 'Offline'}</strong>
            <small>
              {feed && !feed.profile.eligible
                ? `Gating blocker: ${feed.profile.blockers.join(', ')}`
                : deliveryOnline
                  ? 'Receiving nearby dispatch offers'
                  : t('delivery.driverOfflineBanner')}
            </small>
          </div>
        </div>
        <button
          className="fleet-toggle-btn"
          disabled={busyId === 'online'}
          onClick={() => { void toggleOnline(); }}
        >
          {deliveryOnline ? 'GO OFFLINE' : 'GO ONLINE'}
        </button>
      </div>

      <div className="fleet-stat-strip">
        <div className="fleet-stat-card">
          <span>Completed</span>
          <strong>{completedCount}</strong>
        </div>
        <div
          className="fleet-stat-card"
          style={{ cursor: 'pointer' }}
          onClick={() => go('Earnings')}
          title="View detailed daywise and monthly earnings"
        >
          <span>Earnings ➜</span>
          <strong>{formatPaise(totalEarnedPaise)}</strong>
        </div>
        <div className="fleet-stat-card">
          <span>{t('delivery.ledgerOwed')}</span>
          <strong>{formatPaise(feed?.ledger.owedPaise ?? 0)}</strong>
        </div>
      </div>

      {(feed?.offers.length ?? 0) > 0 && (
        <>
          <SectionHeading title={t('delivery.driverOffersTitle')} sub={t('delivery.prepaidNote')} />
          {feed!.offers.map((offer) => (
            <div className="delivery-order-card" key={offer.jobId} data-testid={`driver-offer-${offer.jobId}`}>
              <div className="doc-top">
                <div>
                  <strong>{offer.billNo || `#${offer.jobId.slice(0, 8)}`} · {offer.storeName}</strong>
                  <small style={{ display: 'block', color: '#7d8f71', fontSize: '10.5px' }}>
                    {offer.distKm} km · {offer.shopAddr} → {offer.dropAddr}
                  </small>
                </div>
                <span className="doc-payout" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>+{formatPaise(offer.payoutPaise)}</span>
              </div>
              <div className="doc-actions" style={{ marginTop: '8px' }}>
                <button
                  className="primary"
                  disabled={busyId === offer.jobId}
                  onClick={() => { void runJobAction(offer.jobId, () => acceptDriverOfferApi(offer.jobId), 'Job accepted! Head to store pickup.'); }}
                >
                  {t('delivery.acceptOfferBtn')}
                </button>
                <button
                  className="outline"
                  disabled={busyId === offer.jobId}
                  onClick={() => { void runJobAction(offer.jobId, () => declineDriverOfferApi(offer.jobId), 'Offer declined.'); }}
                >
                  {t('delivery.declineOfferBtn')}
                </button>
              </div>
            </div>
          ))}
        </>
      )}

      <SectionHeading title={t('delivery.driverActiveTitle')} sub={t('delivery.prepaidNote')} />
      {liveActiveJob && (
        <div
          data-testid="driver-wakelock-banner"
          style={{
            background: '#fff8e1',
            border: '1.5px solid #f0c97a',
            borderRadius: '10px',
            padding: '10px 12px',
            marginBottom: '12px',
            fontSize: '12px',
            color: '#754605',
            fontWeight: 600,
          }}
        >
          📍 {t('tracking.driverWakeBanner')}
        </div>
      )}
      {(feed?.activeJobs.length ?? 0) === 0 ? (
        <div className="delivery-order-card" style={{ color: '#68775e', fontSize: '13px' }}>
          {t('delivery.noActiveJobs')}
        </div>
      ) : (
        feed!.activeJobs.map((job) => {
          const pinVal = pinByJob[job.id] ?? '';
          return (
            <div className="delivery-order-card" key={job.id} data-testid={`driver-active-job-${job.id}`}>
              <div className="doc-top">
                <div>
                  <strong>{job.billNo || `#${job.billId.slice(0, 8)}`} · {job.delivState}</strong>
                  <small style={{ display: 'block', color: '#7d8f71', fontSize: '10.5px' }}>
                    {t('delivery.prepaidNote')} · Order {formatPaise(job.totalPaise)}
                  </small>
                </div>
                <span className="doc-payout" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>+{formatPaise(job.feePaise)}</span>
              </div>
              <div className="doc-route">
                <div className="doc-point pickup">
                  <Icon name="shop" size={16} />
                  <div>
                    <b>PICKUP: {job.storeName}</b>
                    <span style={{ display: 'block', fontSize: '9.5px', color: '#718365' }}>{job.shopAddr}</span>
                  </div>
                </div>
                <div className="doc-point drop">
                  <Icon name="pin" size={16} />
                  <div>
                    <b>DROP: {job.dropAddr}</b>
                  </div>
                </div>
              </div>
              <div className="doc-actions" style={{ flexWrap: 'wrap', gap: '8px' }}>
                {job.delivState === 'assigned' && (
                  <button
                    className="primary"
                    disabled={busyId === job.id}
                    onClick={() => { void runJobAction(job.id, () => pickupDriverJobApi(job.id), 'Marked picked up from store.'); }}
                  >
                    {t('delivery.markPickedUpBtn')}
                  </button>
                )}
                {job.delivState === 'picked_up' && (
                  <>
                    <input
                      type="text"
                      maxLength={4}
                      placeholder={t('delivery.enterPinLabel')}
                      value={pinVal}
                      onChange={(e) => setPinByJob((prev) => ({ ...prev, [job.id]: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                      style={{ width: '170px', padding: '7px 10px', border: '1px solid #cbd5c0', borderRadius: '8px', fontSize: '12px' }}
                    />
                    <button
                      className="primary"
                      disabled={busyId === job.id || job.codeLocked}
                      onClick={() => { void runJobAction(job.id, () => deliverDriverJobApi(job.id, pinVal), 'Delivery completed & added to payout ledger!'); }}
                    >
                      {t('delivery.completePinBtn')}
                    </button>
                  </>
                )}
                <button className="outline" onClick={() => setModal('Switch account')}>Switch role</button>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
