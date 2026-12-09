import { useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { fetchDriverDispatchApi, type DriverFeedDto } from '../../../data/deliveryApi';
import { useI18n } from '../../../i18n/I18nContext';
import { EarningsIcon as Icon } from '../components/EarningsIcon';

interface DriverEarningsProps {
  riderName: string;
  completedDeliveries: string[];
  deliveryOnline: boolean;
  notify: (msg: string) => void;
  go: (page: string) => void;
}

export function DriverEarningsPage({
  riderName,
  deliveryOnline,
  go,
}: DriverEarningsProps) {
  const { isAuthenticated, realtimeTick } = useAppContext();
  const { t, formatPaise, formatIstDate } = useI18n();
  const [feed, setFeed] = useState<DriverFeedDto | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchDriverDispatchApi().then(setFeed).catch(() => {});
  }, [isAuthenticated, realtimeTick]);

  const owedPaise = feed?.ledger.owedPaise ?? 0;
  const settledPaise = feed?.ledger.settledPaise ?? 0;
  const totalEarnedPaise = feed?.ledger.totalEarnedPaise ?? 0;
  const rows = feed?.ledger.rows ?? [];

  return (
    <div className="delivery-earnings-page">
      <section className="earnings-top-section">
        <div className="earnings-hero-card">
          <div className="eh-kicker-row">
            <span className="eh-badge">
              <Icon name="wallet" size={14} /> LIVE DRIVER LEDGER
            </span>
            <span className={`eh-online-pill ${deliveryOnline ? 'online' : 'offline'}`}>
              <span className="eh-dot" />
              {deliveryOnline ? 'Duty Online' : 'Duty Offline'}
            </span>
          </div>

          <div className="eh-amount-block">
            <span className="eh-label">TODAY'S TOTAL EARNINGS</span>
            <div className="eh-value-wrap">
              <h1 className="eh-amount" style={{ fontSize: '32px' }}>{formatPaise(totalEarnedPaise)}</h1>
            </div>
            <p className="eh-sub">
              {feed?.profile.fullName || riderName} · {rows.length} ledger entry(ies) · Settlements handled directly by shops outside app
            </p>
          </div>

          <div className="dp-scorecard" style={{ marginTop: '14px' }}>
            <div className="dp-score-item">
              <div className="dp-score-val">{formatPaise(owedPaise)}</div>
              <div className="dp-score-lbl">{t('delivery.ledgerOwed')}</div>
            </div>
            <div className="dp-score-item">
              <div className="dp-score-val">{formatPaise(settledPaise)}</div>
              <div className="dp-score-lbl">{t('delivery.ledgerSettled')}</div>
            </div>
          </div>
        </div>
      </section>

      <div className="dp-section-card" style={{ marginTop: '16px' }}>
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="chart" size={17} />
            <span>{t('delivery.ledgerTitle')}</span>
          </div>
          <button type="button" className="outline" onClick={() => go('Discover')}>Dispatch Board</button>
        </div>

        {rows.length === 0 ? (
          <p style={{ fontSize: '12.5px', color: '#68775e', margin: '10px 0' }}>
            No completed platform delivery payouts yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
            {rows.map((r) => (
              <div
                key={r.id}
                style={{
                  background: '#f8faf5',
                  border: '1px solid #e1e7d8',
                  borderRadius: '10px',
                  padding: '10px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '12.5px',
                }}
              >
                <div>
                  <strong>{r.storeName}</strong>
                  <div style={{ fontSize: '11px', color: '#68775e' }}>
                    {formatIstDate(r.createdUtc)} · {r.note || 'Platform payout'}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{formatPaise(r.amountPaise)}</strong>
                  <div style={{ fontSize: '10.5px', color: r.ledgerState === 'settled' ? '#166534' : '#92400e', fontWeight: 700 }}>
                    {r.ledgerState.toUpperCase()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
