import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAppContext } from '../../../app/AppContext';
import {
  adjustWholesalerOrderLinesApi,
  fetchWholesalerOrderDetailApi,
  markWholesalerOrderPaidApi,
  transitionWholesalerOrderApi,
  type WholesaleOrderDto,
} from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';

export function WholesalerOrderDetailPage() {
  const { orderId = '' } = useParams<{ orderId: string }>();
  const { notify, realtimeTick } = useAppContext();
  const { t, formatRupees } = useI18n();
  const navigate = useNavigate();

  const [order, setOrder] = useState<(WholesaleOrderDto & { fulfillMode: 'delivery' | 'pickup'; orderKind: 'online' | 'counter' | 'raw' }) | null>(null);
  const [buyerHist, setBuyerHist] = useState<{ buyerName: string; totalOrders: number; deliveredOrders: number; totalSpendPaise: number; unpaidPaise: number } | null>(null);
  const [qtyEdits, setQtyEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await fetchWholesalerOrderDetailApi(orderId);
      setOrder(res.order);
      setBuyerHist(res.buyerHistory);
      const map: Record<string, string> = {};
      for (const l of res.order.lines) map[l.id] = String(l.qty);
      setQtyEdits(map);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load order');
    }
  }, [orderId, notify]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, realtimeTick]);

  const canEditLines = Boolean(
    order &&
      (order.orderKind === 'counter' || order.fulfillMode === 'pickup') &&
      (order.wsState === 'submitted' || order.wsState === 'accepted') &&
      order.payState !== 'paid',
  );

  const runAction = async (action: 'accept' | 'reject' | 'dispatch' | 'deliver' | 'cancel') => {
    if (!order) return;
    let reason: string | undefined;
    if (action === 'reject') {
      const inp = window.prompt('Rejection reason:', 'Out of stock / unable to fulfill');
      if (!inp || inp.trim().length < 3) return;
      reason = inp.trim();
    }
    setBusy(true);
    try {
      await transitionWholesalerOrderApi(order.id, action, reason);
      notify(`Order ${action} completed.`);
      await loadDetail();
    } catch (err) {
      notify(err instanceof Error ? err.message : `Failed to ${action}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLines = async () => {
    if (!order) return;
    setBusy(true);
    try {
      const lines = order.lines.map((l) => ({
        lineId: l.id,
        qty: Math.max(1, Math.floor(Number(qtyEdits[l.id] ?? l.qty))),
      }));
      await adjustWholesalerOrderLinesApi(order.id, lines);
      notify('Order quantities adjusted.');
      await loadDetail();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to adjust quantities');
    } finally {
      setBusy(false);
    }
  };

  if (!order) {
    return (
      <div className="card" data-testid="ws-order-detail-loading">
        <button type="button" className="outline" onClick={() => navigate('/wholesaler/orders')}>← Back to Orders</button>
        <p style={{ marginTop: '12px' }}>Loading order details…</p>
      </div>
    );
  }

  return (
    <div data-testid="wholesaler-order-detail-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WHOLESALE ORDER DETAIL</div>
          <h1>{order.invNo || order.orderNo}</h1>
          <p>{order.buyerName} · {order.orderKind} / {order.fulfillMode}</p>
        </div>
        <button type="button" className="outline" onClick={() => navigate('/wholesaler/orders')}>
          ← {t('wsOrders.heading')}
        </button>
      </div>

      {buyerHist && (
        <div className="card" style={{ marginBottom: '12px' }} data-testid="ws-buyer-history-card">
          <strong>{buyerHist.buyerName}</strong>
          <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
            Orders: {buyerHist.totalOrders} ({buyerHist.deliveredOrders} delivered) · Lifetime Spend: {formatRupees(buyerHist.totalSpendPaise / 100)} · Unpaid Balance: {formatRupees(buyerHist.unpaidPaise / 100)}
          </div>
        </div>
      )}

      {order.orderKind === 'online' && order.fulfillMode === 'delivery' && (
        <div className="card" style={{ marginBottom: '12px', background: '#fff7ed', borderColor: '#fed7aa' }} data-testid="ws-delivery-edit-locked">
          {t('wsOrders.deliveryLockedNote')}
        </div>
      )}

      <div className="card" style={{ marginBottom: '12px' }}>
        <table className="adm-table" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Unit</th>
              <th>GST</th>
              <th>Line Total</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((l) => (
              <tr key={l.id}>
                <td>{l.itemTitle}</td>
                <td>
                  {canEditLines ? (
                    <input
                      type="number"
                      min="1"
                      style={{ width: '68px' }}
                      value={qtyEdits[l.id] ?? String(l.qty)}
                      onChange={(e) => setQtyEdits((prev) => ({ ...prev, [l.id]: e.target.value }))}
                      data-testid={`ws-line-qty-${l.id}`}
                    />
                  ) : (
                    l.qty
                  )}
                </td>
                <td>{formatRupees(l.unitPaise / 100)}</td>
                <td>{formatRupees(l.taxPaise / 100)} ({l.gstBps / 100}%)</td>
                <td><strong>{formatRupees(l.lineTotPaise / 100)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>

        {canEditLines && (
          <div style={{ marginTop: '10px', textAlign: 'right' }}>
            <button type="button" className="outline" disabled={busy} onClick={() => void handleSaveLines()} data-testid="ws-save-lines-btn">
              {t('wsOrders.saveLinesBtn')}
            </button>
          </div>
        )}
      </div>

      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <strong>Total: {formatRupees(order.totalPaise / 100)}</strong>
          <div style={{ fontSize: '12px', color: '#64748b' }}>State: {order.wsState} · Payment: {order.payState}</div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {order.wsState === 'submitted' && (
            <>
              <button type="button" className="primary" disabled={busy} onClick={() => void runAction('accept')}>Accept</button>
              <button type="button" className="outline" disabled={busy} onClick={() => void runAction('reject')}>Reject</button>
            </>
          )}
          {order.wsState === 'accepted' && (
            <button type="button" className="primary" disabled={busy} onClick={() => void runAction('dispatch')}>Mark Dispatched</button>
          )}
          {order.wsState === 'dispatched' && (
            <button type="button" className="primary" disabled={busy} onClick={() => void runAction('deliver')}>Mark Delivered</button>
          )}
          {order.payState !== 'paid' && ['accepted', 'dispatched', 'delivered'].includes(order.wsState) && (
            <button
              type="button"
              className="outline"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await markWholesalerOrderPaidApi(order.id, 'Bank transfer / Cash settled');
                  notify('Marked paid.');
                  await loadDetail();
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Failed to mark paid');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Mark Paid
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
