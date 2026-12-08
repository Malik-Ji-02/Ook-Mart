import { useMemo, useState } from 'react';
import type { BillDocDto } from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';

type DateRangeFilter = 'all' | 'today' | '7d';
type CatFilter = 'all' | 'gst' | 'local';

function toIstDateKey(isoUtc: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(isoUtc));
}

export function ShopkeeperSalesLedger({
  bills,
  onSelectReceipt,
}: {
  bills: BillDocDto[];
  onSelectReceipt: (bill: BillDocDto) => void;
}) {
  const { t, formatPaise, formatIstDate } = useI18n();
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [catFilter, setCatFilter] = useState<CatFilter>('all');

  const todayKey = toIstDateKey(new Date().toISOString());
  const cutoff7dMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const filtered = useMemo(() => {
    return bills
      .filter((b) => b.billState === 'paid' || b.billState === 'closed')
      .filter((b) => {
        if (catFilter !== 'all' && b.billCat !== catFilter) return false;
        const ts = b.paidUtc || b.createdUtc;
        if (dateFilter === 'today') return toIstDateKey(ts) === todayKey;
        if (dateFilter === '7d') return Date.parse(ts) >= cutoff7dMs;
        return true;
      });
  }, [bills, catFilter, dateFilter, todayKey, cutoff7dMs]);

  const totalCollectedPaise = filtered.reduce((s, b) => s + b.totalPaise, 0);
  const totalGstPaise = filtered.reduce(
    (s, b) => s + (b.billCat === 'gst' ? b.cgstPaise + b.sgstPaise + b.igstPaise + b.delivTaxPaise : 0),
    0,
  );

  return (
    <section data-testid="shopkeeper-sales-ledger" style={{ marginTop: '12px' }}>
      <div style={{ background: '#ffffff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '17px', color: '#1a492c' }}>{t('ledger.title')}</h2>
            <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#5f705b' }}>{t('ledger.sub')}</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <select
              aria-label={t('ledger.filterAllDates')}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateRangeFilter)}
              data-testid="ledger-date-filter"
              style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cdd9bf', background: '#fafcf8', fontSize: '12px' }}
            >
              <option value="all">{t('ledger.filterAllDates')}</option>
              <option value="today">{t('ledger.filterToday')}</option>
              <option value="7d">{t('ledger.filter7Days')}</option>
            </select>
            <select
              aria-label={t('ledger.filterAllCats')}
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as CatFilter)}
              data-testid="ledger-cat-filter"
              style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cdd9bf', background: '#fafcf8', fontSize: '12px' }}
            >
              <option value="all">{t('ledger.filterAllCats')}</option>
              <option value="gst">{t('ledger.filterGst')}</option>
              <option value="local">{t('ledger.filterLocal')}</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '16px' }}>
          <div style={{ background: '#f5f9f0', border: '1px solid #dce6d1', borderRadius: '10px', padding: '12px' }}>
            <div style={{ fontSize: '11px', color: '#586952' }}>{t('ledger.summaryBills')}</div>
            <strong style={{ fontSize: '19px', color: '#1a492c' }}>{filtered.length}</strong>
          </div>
          <div style={{ background: '#f5f9f0', border: '1px solid #dce6d1', borderRadius: '10px', padding: '12px' }}>
            <div style={{ fontSize: '11px', color: '#586952' }}>{t('ledger.summaryRevenue')}</div>
            <strong style={{ fontSize: '19px', color: '#1a492c' }}>{formatPaise(totalCollectedPaise)}</strong>
          </div>
          <div style={{ background: '#f5f9f0', border: '1px solid #dce6d1', borderRadius: '10px', padding: '12px' }}>
            <div style={{ fontSize: '11px', color: '#586952' }}>{t('ledger.summaryGst')}</div>
            <strong style={{ fontSize: '19px', color: '#1a492c' }}>{formatPaise(totalGstPaise)}</strong>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', fontSize: '12.5px', color: '#617257' }}>
            {t('ledger.empty')}
          </div>
        ) : (
          <div className="data-table">
            <div className="table-row table-head">
              <span>{t('ledger.colInvoice')}</span>
              <span>{t('ledger.colType')}</span>
              <span>{t('ledger.colTotal')}</span>
              <span>{t('ledger.colReceipt')}</span>
            </div>
            {filtered.map((b) => (
              <div className="table-row" key={b.id} data-testid={`ledger-row-${b.id}`}>
                <span>
                  <strong>{b.billNo || `#${b.id.slice(0, 8)}`}</strong>
                  <small>{formatIstDate(b.paidUtc || b.createdUtc)}</small>
                </span>
                <span>
                  {b.billCat === 'gst' ? 'GST' : 'Local'} · {b.activePayment?.payMethod === 'cash' ? 'Cash' : 'UPI'}
                  {b.activePayment?.utrRef ? <small>UTR: {b.activePayment.utrRef}</small> : null}
                </span>
                <span><strong>{formatPaise(b.totalPaise)}</strong></span>
                <span>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => onSelectReceipt(b)}
                    data-testid={`ledger-view-receipt-${b.id}`}
                  >
                    {t('ledger.colReceipt')}
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
