import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import {
  listShopBillsApi,
  verifyShopBillApi,
  type BillDocDto,
} from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';
import { ShopkeeperPaymentModal } from '../components/ShopkeeperPaymentModal';
import { PaymentSuccessReceiptModal } from '../../customer/components/PaymentSuccessReceiptModal';

type OrderTab = 'submitted' | 'verified' | 'payment_pending' | 'paid' | 'cancelled';

export function ShopkeeperOrdersPage() {
  const { realtimeTick, isAuthenticated, notify } = useAppContext();
  const { t, formatPaise, formatIstDate } = useI18n();
  const navigate = useNavigate();
  const [tab, setTab] = useState<OrderTab>('submitted');
  const [bills, setBills] = useState<BillDocDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [paymentBill, setPaymentBill] = useState<BillDocDto | null>(null);
  const [receiptBill, setReceiptBill] = useState<BillDocDto | null>(null);

  const loadBills = async () => {
    if (!getAccessToken()) {
      setLoading(false);
      return;
    }
    try {
      const list = await listShopBillsApi();
      setBills(list);
    } catch {
      // keep current
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBills();
  }, [isAuthenticated, realtimeTick]);

  const counts = useMemo(() => {
    const c: Record<OrderTab, number> = {
      submitted: 0,
      verified: 0,
      payment_pending: 0,
      paid: 0,
      cancelled: 0,
    };
    for (const b of bills) {
      if (b.billState === 'submitted' || b.billState === 'draft') c.submitted += 1;
      else if (b.billState === 'verified') c.verified += 1;
      else if (b.billState === 'payment_pending') c.payment_pending += 1;
      else if (b.billState === 'paid' || b.billState === 'closed') c.paid += 1;
      else if (b.billState === 'cancelled') c.cancelled += 1;
    }
    return c;
  }, [bills]);

  const filtered = useMemo(() => {
    return bills.filter((b) => {
      if (tab === 'submitted') return b.billState === 'submitted' || b.billState === 'draft';
      if (tab === 'paid') return b.billState === 'paid' || b.billState === 'closed';
      return b.billState === tab;
    });
  }, [bills, tab]);

  const handleQuickVerify = async (billId: string) => {
    setBusyId(billId);
    try {
      await verifyShopBillApi(billId);
      notify(t('shopOrders.verifiedToast'));
      await loadBills();
    } catch (err) {
      notify(err instanceof Error ? err.message : t('shopOrders.verifyError'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div data-testid="shopkeeper-orders-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('shopOrders.eyebrow')}</div>
          <h1>{t('shopOrders.title')}</h1>
          <p>{t('shopOrders.subtitle')}</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="outline" onClick={() => navigate('/shopkeeper/orders/history')}>
            {t('shopDash.billHistoryBtn')}
          </button>
          <button type="button" className="primary" onClick={() => navigate('/shopkeeper/create-bill')}>
            {t('nav.createBill')}
          </button>
        </div>
      </div>

      {/* 5-state tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        {(['submitted', 'verified', 'payment_pending', 'paid', 'cancelled'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={tab === k ? 'primary' : 'outline'}
            onClick={() => setTab(k)}
            data-testid={`orders-tab-${k}`}
          >
            {t(`shopOrders.tab_${k}`)} ({counts[k]})
          </button>
        ))}
      </div>

      {loading && bills.length === 0 ? (
        <p style={{ fontSize: '13px', color: '#5c6e53' }}>{t('common.loading')}</p>
      ) : filtered.length === 0 ? (
        <div style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '18px', fontSize: '13px', color: '#5c6e53' }}>
          {t('shopOrders.emptyTab')}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {filtered.map((b) => {
            const locked = b.billState === 'paid' || b.billState === 'closed' || b.billState === 'cancelled';
            return (
              <article
                key={b.id}
                data-testid={`shop-order-card-${b.id}`}
                style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '14px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong style={{ fontSize: '14px', color: '#1a492c' }}>
                      {b.billNo || `#${b.id.slice(0, 8)}`}
                    </strong>
                    <div style={{ fontSize: '12px', color: '#5c6e53', marginTop: '2px' }}>
                      {b.originKind === 'walk_in' ? t('shopOrders.originWalkIn') : t('shopOrders.originCustomer')} · {b.fulfillMode} · {b.lines.length} {t('shopOrders.itemsCount')}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#6b7a62', marginTop: '2px' }}>
                      {formatIstDate(b.createdUtc)}
                      {b.custPhone ? ` · ${b.custPhone}` : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#1a492c' }}>{formatPaise(b.totalPaise)}</div>
                    <span className="status" style={{ fontSize: '11px' }}>
                      {b.billState} {locked ? `· ${t('shopOrders.lockedBadge')}` : ''}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => navigate(`/shopkeeper/orders/${encodeURIComponent(b.id)}`)}
                  >
                    {t('shopOrders.viewDetailBtn')}
                  </button>
                  {b.billState === 'submitted' && (
                    <button
                      type="button"
                      className="primary"
                      data-testid={`queue-verify-btn-${b.id}`}
                      disabled={busyId === b.id}
                      onClick={() => void handleQuickVerify(b.id)}
                    >
                      {t('pos.verifyBtn')}
                    </button>
                  )}
                  {(b.billState === 'verified' || b.billState === 'payment_pending') && (
                    <button type="button" className="primary" data-testid={`queue-payqr-btn-${b.id}`} onClick={() => setPaymentBill(b)}>
                      {t('pos.payQrBtn')}
                    </button>
                  )}
                  {(b.billState === 'paid' || b.billState === 'closed') && (
                    <button type="button" className="outline" onClick={() => setReceiptBill(b)}>
                      {t('ledger.colReceipt')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {paymentBill && (
        <ShopkeeperPaymentModal
          bill={paymentBill}
          onClose={() => setPaymentBill(null)}
          onPaid={(paidBill) => {
            void loadBills();
            setReceiptBill(paidBill);
          }}
        />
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
