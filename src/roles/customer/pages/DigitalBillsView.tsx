import { useCallback, useEffect, useState } from 'react';
import { listCustomerBillsApi, type BillDocDto } from '../../../data/billingApi';
import { customerStore } from '../../../data/customerStore';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { PaymentSuccessReceiptModal } from '../components/PaymentSuccessReceiptModal';

interface Props {
  onReorder: (items: { name: string; qty: number }[], bill?: BillDocDto) => void;
  notify: (msg: string) => void;
}

export default function DigitalBillsView({ onReorder, notify }: Props) {
  const { isAuthenticated, realtimeTick, authUser } = useAppContext();
  const { t, formatRupeesFromPaise, formatIstDate } = useI18n();
  const [bills, setBills] = useState<BillDocDto[]>(() => customerStore.getCachedPaidBills(authUser?.id));
  const [offlineFallback, setOfflineFallback] = useState(false);
  const [selectedBill, setSelectedBill] = useState<BillDocDto | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const syncBills = useCallback(async () => {
    if (!isAuthenticated) {
      setBills(customerStore.getCachedPaidBills(authUser?.id));
      return;
    }
    try {
      const all = await listCustomerBillsApi();
      const paidOnly = customerStore.saveCachedPaidBills(all, authUser?.id);
      setBills(paidOnly);
      setOfflineFallback(false);
    } catch {
      setBills(customerStore.getCachedPaidBills(authUser?.id));
      setOfflineFallback(true);
    }
  }, [isAuthenticated, authUser?.id]);

  useEffect(() => {
    void syncBills();
  }, [syncBills, realtimeTick]);

  const term = searchQuery.trim().toLowerCase();
  const filteredBills = bills.filter((b) => {
    if (!term) return true;
    return (
      b.shopName.toLowerCase().includes(term) ||
      (b.billNo || '').toLowerCase().includes(term) ||
      formatIstDate(b.paidUtc || b.createdUtc).toLowerCase().includes(term)
    );
  });

  return (
    <div className="digital-bills-container">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t('bills.eyebrow')}</span>
          <h1>{t('bills.title')}</h1>
          <p>{t('bills.sub')}</p>
        </div>
      </div>

      {offlineFallback && (
        <div
          data-testid="bills-offline-cache-banner"
          style={{
            background: '#fff8ea',
            border: '1px solid #eed295',
            borderRadius: '9px',
            padding: '9px 12px',
            fontSize: '11.5px',
            color: '#7a510c',
            fontWeight: 600,
            marginBottom: '12px',
          }}
        >
          📶 {t('bills.offlineBanner', { count: bills.length })}
        </div>
      )}

      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '210px' }}>
          <input
            type="text"
            className="field"
            style={{ margin: 0, padding: '10px 14px', fontSize: '12px' }}
            placeholder={t('bills.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            data-testid="digital-bills-search"
          />
        </div>
        <span
          style={{
            background: '#e9f4de',
            color: '#2b633f',
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '11px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          📶 {t('bills.cachedCount', { count: bills.length })}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '25px' }}>
        {filteredBills.length === 0 ? (
          <div className="empty-state">
            <h2>{t('bills.emptyTitle')}</h2>
            <p>{t('bills.emptySub')}</p>
          </div>
        ) : (
          filteredBills.map((bill) => {
            const invLabel = bill.billNo || `#${bill.id.slice(0, 8).toUpperCase()}`;
            return (
              <div
                key={bill.id}
                onClick={() => setSelectedBill(bill)}
                data-testid={`digital-bill-card-${bill.id}`}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e1e8d7',
                  borderRadius: '12px',
                  padding: '16px 18px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                  boxShadow: '0 2px 8px rgba(36, 75, 45, 0.04)',
                }}
              >
                <div>
                  <strong style={{ fontSize: '14px', color: '#1b472d' }}>
                    {invLabel} · {bill.shopName}
                  </strong>
                  <div style={{ fontSize: '11.5px', color: '#617257', marginTop: '3px' }}>
                    {formatIstDate(bill.paidUtc || bill.createdUtc)} ·{' '}
                    {bill.billCat === 'gst' ? 'GST' : 'Local'} · {bill.lines.length}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <strong style={{ fontSize: '14.5px', color: '#1a492c' }}>
                    {formatRupeesFromPaise(bill.totalPaise)}
                  </strong>
                  <button
                    type="button"
                    className="outline"
                    style={{ padding: '6px 11px', borderRadius: '8px', fontSize: '11px' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedBill(bill);
                    }}
                  >
                    {t('bills.viewBtn')}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {selectedBill && (
        <PaymentSuccessReceiptModal
          bill={selectedBill}
          onClose={() => setSelectedBill(null)}
          notify={notify}
          onReorder={onReorder}
          showAdPlaceholder={true}
        />
      )}
    </div>
  );
}
