import { useI18n } from '../../../i18n/I18nContext';
import type { DriverFeedDto } from '../../../data/deliveryApi';
import { Icon } from '../../../shared/Icon';

interface Props {
  feed: DriverFeedDto | null;
  go: (page: string) => void;
}

export function DriverWalletAndDocs({ feed, go }: Props) {
  const { t, formatPaise } = useI18n();
  const profile = feed?.profile;
  const ledger = feed?.ledger;

  return (
    <>
      <div className="dp-section-card dp-wallet-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="chart" size={17} />
            <span>{t('delivery.ledgerTitle')}</span>
          </div>
          <span className="dp-pill green">{t('delivery.prepaidNote')}</span>
        </div>

        <div className="dp-wallet-grid">
          <div className="dp-wallet-tile">
            <small>{t('delivery.ledgerOwed')}</small>
            <strong>{formatPaise(ledger?.owedPaise ?? 0)}</strong>
            <span>Paid externally by merchant</span>
          </div>
          <div className="dp-wallet-tile">
            <small>{t('delivery.ledgerSettled')}</small>
            <strong>{formatPaise(ledger?.settledPaise ?? 0)}</strong>
            <span>{(ledger?.rows.length ?? 0)} trip(s) in ledger</span>
          </div>
        </div>

        <div className="dp-bank-row">
          <div className="dp-bank-info">
            <Icon name="check" size={14} />
            <span>
              Bank/UPI: <b>{profile?.bankIfsc || '—'} {profile?.bankAcctMask || ''}</b> · {profile?.upiVpa || 'No UPI VPA set'}
            </span>
          </div>
          <button type="button" className="dp-text-link" onClick={() => go('Onboarding')}>
            Update KYC
          </button>
        </div>

        <div style={{ marginTop: '10px' }}>
          <button
            type="button"
            className="primary wide"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 14px', borderRadius: '10px' }}
            onClick={() => go('Earnings')}
          >
            <Icon name="chart" size={16} />
            <span>View Full Ledger ➜</span>
          </button>
        </div>
      </div>

      <div className="dp-section-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="bike" size={17} />
            <span>Vehicle & Driving Compliance</span>
          </div>
          <span className={`dp-pill ${profile?.eligible ? 'blue' : 'green'}`}>
            {profile?.eligible ? 'Eligible Online' : 'Action Needed'}
          </span>
        </div>

        <div className="dp-doc-list">
          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="bike" size={16} /></span>
              <div>
                <strong>{profile?.vehKind || 'two_wheeler'} ({profile?.vehRegNo || '—'})</strong>
                <small>Verified vehicle registration</small>
              </div>
            </div>
            <span className="dp-status-tag verified">{profile?.isApproved ? 'Approved' : 'Pending'}</span>
          </div>

          {(profile?.docs ?? []).map((doc) => (
            <div className="dp-doc-item" key={doc.kind}>
              <div className="dp-doc-left">
                <span className="dp-doc-icon"><Icon name="shield" size={16} /></span>
                <div>
                  <strong>{doc.kind.toUpperCase()}</strong>
                  <small>
                    {doc.expiresUtc ? `Expires ${doc.expiresUtc.slice(0, 10)}` : 'No expiry'} · {doc.verifyState || 'missing'}
                  </small>
                </div>
              </div>
              <span className="dp-status-tag verified">
                {doc.expired ? 'EXPIRED' : doc.verifyState || 'Missing'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
