import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import {
  exportShopBillsCsvApi,
  listShopBillsApi,
  type BillDocDto,
} from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';
import { PaymentSuccessReceiptModal } from '../../customer/components/PaymentSuccessReceiptModal';

export function ShopkeeperBillHistoryPage() {
  const { isAuthenticated, realtimeTick, notify } = useAppContext();
  const { t, formatPaise, formatIstDate } = useI18n();
  const navigate = useNavigate();
  const [bills, setBills] = useState<BillDocDto[]>([]);
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [receiptBill, setReceiptBill] = useState<BillDocDto | null>(null);

  useEffect(() => {
    if (!getAccessToken()) return;
    listShopBillsApi()
      .then(setBills)
      .catch(() => {});
  }, [isAuthenticated, realtimeTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bills.filter((b) => {
      if (stateFilter !== 'all' && b.billState !== stateFilter) return false;
      if (catFilter !== 'all' && b.billCat !== catFilter) return false;
      if (!q) return true;
      return (
        (b.billNo || '').toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        (b.custPhone || '').toLowerCase().includes(q)
      );
    });
  }, [bills, query, stateFilter, catFilter]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const csv = await exportShopBillsCsvApi({
        state: stateFilter === 'all' ? undefined : stateFilter,
        cat: catFilter === 'all' ? undefined : catFilter,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shop-bills.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify(t('shopHistory.exportDone'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopHistory.exportError'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div data-testid="shopkeeper-bill-history">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('shopOrders.eyebrow')}</div>
          <h1>{t('shopHistory.title')}</h1>
          <p>{t('shopHistory.subtitle')}</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="outline" onClick={() => navigate('/shopkeeper/orders')}>
            ← {t('shopOrders.backToOrders')}
          </button>
          <button type="button" className="primary" disabled={exporting} onClick={() => void handleExportCsv()} data-testid="export-bills-csv">
            {exporting ? t('common.loading') : t('shopHistory.exportCsvBtn')}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('shopHistory.searchPlaceholder')}
          style={{ flex: '1 1 220px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
        />
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf', background: '#fff' }}
        >
          <option value="all">{t('shopHistory.allStates')}</option>
          <option value="paid">paid</option>
          <option value="closed">closed</option>
          <option value="cancelled">cancelled</option>
          <option value="submitted">submitted</option>
          <option value="verified">verified</option>
          <option value="payment_pending">payment_pending</option>
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf', background: '#fff' }}
        >
          <option value="all">{t('ledger.filterAllCats')}</option>
          <option value="gst">{t('ledger.filterGst')}</option>
          <option value="local">{t('ledger.filterLocal')}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '18px', fontSize: '13px', color: '#5c6e53' }}>
          {t('ledger.empty')}
        </div>
      ) : (
        <div className="data-table">
          <div className="table-row table-head">
            <span>{t('ledger.colInvoice')}</span>
            <span>{t('shopkeeper.colAmount')}</span>
            <span>{t('shopkeeper.colStatus')}</span>
            <span>{t('shopkeeper.colAction')}</span>
          </div>
          {filtered.map((b) => (
            <div className="table-row" key={b.id}>
              <span>
                <strong>{b.billNo || `#${b.id.slice(0, 8)}`}</strong>
                <small>{formatIstDate(b.paidUtc || b.createdUtc)}</small>
              </span>
              <span>{formatPaise(b.totalPaise)}</span>
              <span className="status">{b.billState}</span>
              <span style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="text-button" onClick={() => navigate(`/shopkeeper/orders/${encodeURIComponent(b.id)}`)}>
                  {t('shopOrders.viewDetailBtn')}
                </button>
                {(b.billState === 'paid' || b.billState === 'closed') && (
                  <button type="button" className="text-button" onClick={() => setReceiptBill(b)}>
                    {t('ledger.colReceipt')}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      {receiptBill && (
        <PaymentSuccessReceiptModal
          bill={receiptBill}
          onClose={() => setReceiptBill(null)}
          notify={notify}
          showAdPlaceholder={false}
        />
      )}
    </div>
  );
}
