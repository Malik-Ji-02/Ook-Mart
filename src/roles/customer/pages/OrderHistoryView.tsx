import { useCallback, useEffect, useState } from 'react';
import {
  cancelCustomerBillApi,
  listCustomerBillsApi,
  patchCustomerBillApi,
  type BillDocDto,
} from '../../../data/billingApi';
import {
  fetchCustomerDeliveryTrackingApi,
  type CustomerDeliveryTrackingDto,
} from '../../../data/deliveryApi';
import { customerStore } from '../../../data/customerStore';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { CustomerPaymentModal } from '../components/CustomerPaymentModal';
import { CustomerTrackingMap } from '../components/CustomerTrackingMap';
import { PaymentSuccessReceiptModal } from '../components/PaymentSuccessReceiptModal';

interface Props {
  onReorder: (items: { name: string; qty: number }[], bill?: BillDocDto) => void;
  notify: (msg: string) => void;
  onViewInvoice?: (billId: string) => void;
  onPayBill?: (bill: BillDocDto) => void;
}

interface SnapshotData {
  totalPaise?: number;
  lines?: { itemTitle?: string; qty?: number }[];
}

function parseSnapshot(raw: string | null): SnapshotData | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SnapshotData;
  } catch {
    return null;
  }
}

export default function OrderHistoryView({ onReorder, notify }: Props) {
  const { isAuthenticated, realtimeTick, authUser } = useAppContext();
  const { t, formatRupeesFromPaise, formatIstDate } = useI18n();
  const [bills, setBills] = useState<BillDocDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payingBill, setPayingBill] = useState<BillDocDto | null>(null);
  const [receiptBill, setReceiptBill] = useState<BillDocDto | null>(null);
  const [tracking, setTracking] = useState<CustomerDeliveryTrackingDto | null>(null);

  const loadBills = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const list = await listCustomerBillsApi();
      setBills(list);
      customerStore.saveCachedPaidBills(list, authUser?.id);
      setSelectedId((prev) => (prev && list.some((b) => b.id === prev) ? prev : list[0]?.id ?? null));
    } catch {
      // leave current list if offline
    }
  }, [isAuthenticated, authUser?.id]);

  useEffect(() => {
    void loadBills();
  }, [loadBills, realtimeTick]);

  const selected = bills.find((b) => b.id === selectedId) ?? bills[0] ?? null;

  useEffect(() => {
    if (!isAuthenticated || !selected || selected.fulfillMode !== 'delivery' || !['paid', 'closed'].includes(selected.billState)) {
      setTracking(null);
      return;
    }
    fetchCustomerDeliveryTrackingApi(selected.id).then(setTracking).catch(() => setTracking(null));
  }, [isAuthenticated, selected, realtimeTick]);
  const canCancel = Boolean(selected && ['draft', 'submitted', 'verified'].includes(selected.billState));
  const snap = selected?.needsCustAck ? parseSnapshot(selected.custSnapJson) : null;

  async function handleAckEdits(billId: string) {
    setBusyId(billId);
    try {
      await patchCustomerBillApi(billId, { ackShopEdits: true });
      await loadBills();
      notify(t('orders.ackedToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.saveFailed'));
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(billId: string) {
    setBusyId(billId);
    try {
      await cancelCustomerBillApi(billId, t('orders.cancelDefaultReason'));
      await loadBills();
      notify(t('orders.cancelConfirm'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.saveFailed'));
    } finally {
      setBusyId(null);
    }
  }

  if (bills.length === 0) {
    return (
      <div className="order-history-view">
        <div className="page-heading">
          <div>
            <span className="eyebrow">{t('orders.eyebrow')}</span>
            <h1>{t('orders.title')}</h1>
            <p>{t('orders.sub')}</p>
          </div>
        </div>
        <div className="empty-state" style={{ padding: '48px 20px', textAlign: 'center' }}>
          <h2>{t('orders.emptyTitle')}</h2>
          <p>{t('orders.emptyBody')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="order-history-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t('orders.eyebrow')}</span>
          <h1>{t('orders.title')}</h1>
          <p>{t('orders.sub')}</p>
        </div>
      </div>

      <div className="order-history-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <strong style={{ fontSize: '12px', color: '#394d36' }}>
            {t('orders.listHeading', { count: bills.length })}
          </strong>
          {bills.map((bill) => {
            const isSelected = selected?.id === bill.id;
            const stateLabel = t(`orders.state.${bill.billState}` as const);
            return (
              <div
                key={bill.id}
                onClick={() => setSelectedId(bill.id)}
                data-testid={`customer-order-card-${bill.id}`}
                style={{
                  background: isSelected ? '#f2f7ec' : '#ffffff',
                  border: isSelected ? '2px solid #578647' : '1px solid #e2e8da',
                  borderRadius: '11px',
                  padding: '14px 16px',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <strong style={{ fontSize: '13px', color: '#1c4a2f' }}>
                    {bill.billNo || `#${bill.id.slice(0, 8).toUpperCase()}`}
                  </strong>
                  <span
                    data-testid={`customer-order-state-${bill.id}`}
                    style={{
                      background:
                        bill.billState === 'cancelled'
                          ? '#fbe9e7'
                          : bill.billState === 'paid' || bill.billState === 'closed'
                            ? '#e1f2e0'
                            : '#fff3dc',
                      color:
                        bill.billState === 'cancelled'
                          ? '#a12e21'
                          : bill.billState === 'paid' || bill.billState === 'closed'
                            ? '#1d5e31'
                            : '#8f5d11',
                      padding: '3px 8px',
                      borderRadius: '5px',
                      fontSize: '10px',
                      fontWeight: 700,
                    }}
                  >
                    {stateLabel}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: '#334830', fontWeight: 600 }}>{bill.shopName}</div>
                {bill.needsCustAck && (
                  <div style={{ fontSize: '10.5px', color: '#9c4c10', fontWeight: 700, marginTop: '3px' }}>
                    ⚠️ {t('orders.editedBadge')}
                  </div>
                )}
                <div style={{ fontSize: '10.5px', color: '#7e8a75', marginTop: '4px' }}>
                  {formatIstDate(bill.createdUtc)} · {bill.lines.length} · <strong>{formatRupeesFromPaise(bill.totalPaise)}</strong>
                </div>
              </div>
            );
          })}
        </div>

        {selected && (
          <div
            data-testid="selected-customer-order-panel"
            style={{
              background: '#ffffff',
              border: '1.5px solid #dce5cf',
              borderRadius: '14px',
              padding: '22px',
              boxShadow: '0 4px 18px rgba(36, 75, 45, 0.05)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '18px', color: '#1b472d' }}>{selected.shopName}</h2>
                <div style={{ fontSize: '12px', color: '#5f705b', marginTop: '4px' }}>
                  {selected.fulfillMode === 'pickup'
                    ? t('orders.fulfillmentPickup')
                    : t('orders.fulfillmentDelivery', { addr: selected.dropAddr || '—' })}
                </div>
              </div>
              <span style={{ background: '#edf5e8', color: '#1f5a35', padding: '5px 10px', borderRadius: '8px', fontSize: '11.5px', fontWeight: 700 }}>
                {t(`orders.state.${selected.billState}` as const)}
              </span>
            </div>

            {selected.needsCustAck && (
              <div
                data-testid="shopkeeper-edit-diff-box"
                style={{
                  background: '#fff8ea',
                  border: '1.5px solid #f0c97a',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  marginBottom: '16px',
                }}
              >
                <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#8a520b', marginBottom: '4px' }}>
                  {t('orders.diffHeading')}
                </div>
                {snap && (
                  <div style={{ fontSize: '11.5px', color: '#6b4914', marginBottom: '4px' }}>
                    {t('orders.diffOriginal', {
                      count: snap.lines?.length ?? 0,
                      total: formatRupeesFromPaise(snap.totalPaise ?? 0),
                    })}
                  </div>
                )}
                <div style={{ fontSize: '11.5px', color: '#1b4a2c', fontWeight: 700, marginBottom: '8px' }}>
                  {t('orders.diffUpdated', { total: formatRupeesFromPaise(selected.totalPaise) })}
                </div>
                <button
                  type="button"
                  className="primary"
                  disabled={busyId === selected.id}
                  onClick={() => void handleAckEdits(selected.id)}
                  data-testid="ack-shop-edits-btn"
                  style={{ padding: '7px 12px', borderRadius: '8px', fontSize: '11.5px' }}
                >
                  {t('orders.ackBtn')}
                </button>
              </div>
            )}

            {selected.billState === 'cancelled' && selected.cancelReason && (
              <div style={{ background: '#fdf0ee', border: '1px solid #ecc0b9', borderRadius: '9px', padding: '10px 12px', fontSize: '12px', color: '#9c2d21', marginBottom: '14px' }}>
                {t('orders.cancelledReasonLabel', { reason: selected.cancelReason })}
              </div>
            )}

            {tracking && (
              <div
                data-testid="customer-delivery-tracking-box"
                style={{ background: '#edf5e8', border: '1px solid #cfe0bf', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', fontSize: '12px', color: '#1b4a2c' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                  <span>Delivery Status: {tracking.delivState} ({tracking.delivMode})</span>
                  <span>{t('delivery.customerEtaLabel', { eta: tracking.etaLabel })}</span>
                </div>
                {tracking.driverName && (
                  <div style={{ marginTop: '4px' }}>
                    Rider: <strong>{tracking.driverName}</strong> ({tracking.vehRegNo || tracking.vehKind || '—'})
                  </div>
                )}
                {tracking.deliveryPin && (
                  <div style={{ marginTop: '6px', fontWeight: 800, background: '#ffffff', padding: '6px 10px', borderRadius: '6px', display: 'inline-block' }}>
                    {t('delivery.customerPinBanner', { pin: tracking.deliveryPin })}
                  </div>
                )}
                {tracking.codeLocked && (
                  <div style={{ marginTop: '6px', color: '#9c2d21', fontWeight: 700 }}>
                    {t('delivery.customerPinLocked')}
                  </div>
                )}
                {(tracking.delivState === 'assigned' || tracking.delivState === 'picked_up') && (
                  <CustomerTrackingMap tracking={tracking} />
                )}
              </div>
            )}

            <div style={{ marginBottom: '16px' }}>
              <strong style={{ fontSize: '12px', color: '#2b4a33', display: 'block', marginBottom: '8px' }}>
                {t('orders.itemsHeading', { count: selected.lines.length })}
              </strong>
              {selected.lines.map((line) => (
                <div key={line.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #eef2e8', fontSize: '12.5px' }}>
                  <span>{line.itemTitle} × {line.qty} <small style={{ color: '#788773' }}>({line.packLabel})</small></span>
                  <strong>{formatRupeesFromPaise(line.lineTotPaise)}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12px', color: '#455a44', background: '#f7faf3', padding: '12px', borderRadius: '10px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{t('cart.subtotalLabel')}</span>
                <span>{formatRupeesFromPaise(selected.subtotalPaise)}</span>
              </div>
              {selected.tierDiscPaise > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#1f6a3b' }}>
                  <span>{t('pos.tierDiscount')}</span>
                  <span>−{formatRupeesFromPaise(selected.tierDiscPaise)}</span>
                </div>
              )}
              {selected.discPaise > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#1f6a3b' }}>
                  <span>{t('pos.shopDiscount')}</span>
                  <span>−{formatRupeesFromPaise(selected.discPaise)}</span>
                </div>
              )}
              {selected.delivFeePaise > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{t('cart.deliveryFeeLabel')}</span>
                  <span>{formatRupeesFromPaise(selected.delivFeePaise)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #dce6d2', paddingTop: '6px', fontWeight: 800, fontSize: '14px', color: '#174428' }}>
                <span>{t('cart.totalPayableLabel')}</span>
                <span>{formatRupeesFromPaise(selected.totalPaise)}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {selected.billState === 'payment_pending' && (
                <button
                  type="button"
                  className="primary"
                  data-testid="order-pay-now-btn"
                  onClick={() => setPayingBill(selected)}
                  style={{ padding: '9px 14px', borderRadius: '8px', fontSize: '12px' }}
                >
                  {t('orders.payNowBtn', { total: formatRupeesFromPaise(selected.totalPaise) })}
                </button>
              )}
              {(selected.billState === 'paid' || selected.billState === 'closed') && (
                <button
                  type="button"
                  className="primary"
                  data-testid="order-view-receipt-btn"
                  onClick={() => setReceiptBill(selected)}
                  style={{ padding: '9px 14px', borderRadius: '8px', fontSize: '12px' }}
                >
                  {t('orders.viewReceiptBtn')}
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  className="outline"
                  disabled={busyId === selected.id}
                  data-testid="cancel-customer-order-btn"
                  onClick={() => void handleCancel(selected.id)}
                  style={{ padding: '9px 14px', borderRadius: '8px', fontSize: '12px', color: '#9c2d21', borderColor: '#e4b3ad' }}
                >
                  {t('orders.cancelBtn')}
                </button>
              )}
              <button
                type="button"
                className="outline"
                onClick={() => onReorder(selected.lines.map((l) => ({ name: l.itemTitle, qty: l.qty })), selected)}
                style={{ padding: '9px 14px', borderRadius: '8px', fontSize: '12px' }}
              >
                {t('orders.reorderBtn')}
              </button>
            </div>
          </div>
        )}
      </div>

      {payingBill && (
        <CustomerPaymentModal
          bill={payingBill}
          onClose={() => setPayingBill(null)}
          onPaid={(paid) => {
            setPayingBill(null);
            setReceiptBill(paid);
            void loadBills();
          }}
        />
      )}

      {receiptBill && (
        <PaymentSuccessReceiptModal
          bill={receiptBill}
          onClose={() => setReceiptBill(null)}
          notify={notify}
          onReorder={onReorder}
          showAdPlaceholder={true}
        />
      )}
    </div>
  );
}
