import { useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import {
  patchShopBillApi,
  rejectShopBillApi,
  verifyShopBillApi,
  type BillDocDto,
} from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  bills: BillDocDto[];
  onRefresh: () => void;
  onOpenPayment: (bill: BillDocDto) => void;
}

export function ShopkeeperCartQueue({ bills, onRefresh, onOpenPayment }: Props) {
  const { notify } = useAppContext();
  const { t, formatPaise } = useI18n();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [qtyEdits, setQtyEdits] = useState<Record<string, Record<string, number>>>({});
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const queueBills = bills.filter((b) =>
    b.billState === 'submitted' || b.billState === 'verified' || b.billState === 'payment_pending' || b.billState === 'draft',
  );

  const getQty = (bill: BillDocDto, invItemId: string, curQty: number) =>
    qtyEdits[bill.id]?.[invItemId] ?? curQty;

  const setLineQty = (billId: string, invItemId: string, next: number) => {
    setQtyEdits((prev) => ({
      ...prev,
      [billId]: { ...(prev[billId] || {}), [invItemId]: Math.max(0, next) },
    }));
  };

  const handleSaveEdits = async (bill: BillDocDto) => {
    const editedMap = qtyEdits[bill.id];
    if (!editedMap) return;
    const nextItems = bill.lines
      .map((l) => ({ invItemId: l.invItemId, qty: editedMap[l.invItemId] ?? l.qty }))
      .filter((x) => x.qty > 0);
    if (nextItems.length === 0) {
      notify('Use Reject Cart if removing all items.');
      return;
    }
    setBusyId(bill.id);
    try {
      await patchShopBillApi(bill.id, { items: nextItems });
      onRefresh();
      notify('Saved cart adjustments.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save cart adjustments');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerify = async (bill: BillDocDto) => {
    setBusyId(bill.id);
    try {
      await verifyShopBillApi(bill.id);
      onRefresh();
      notify('Bill verified cleanly.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to verify bill');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (bill: BillDocDto) => {
    const reason = (rejectReason[bill.id] || '').trim() || 'Rejected by shopkeeper';
    setBusyId(bill.id);
    try {
      await rejectShopBillApi(bill.id, reason);
      onRefresh();
      notify('Cart rejected.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reject bill');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', marginTop: '14px' }}>
      <strong style={{ display: 'block', fontSize: '14.5px', color: '#1a492c', marginBottom: '10px' }}>
        {t('pos.queueTitle', { count: queueBills.length })}
      </strong>
      {queueBills.length === 0 ? (
        <p style={{ fontSize: '12px', color: '#6b7a62', margin: 0 }}>{t('pos.queueEmpty')}</p>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {queueBills.map((bill) => {
            const isOpen = expandedId === bill.id;
            const origSnap = bill.custSnapJson ? (JSON.parse(bill.custSnapJson) as { totalPaise?: number; lines?: Array<{ invItemId: string; qty: number }> }) : null;
            const totalChanged = Boolean(origSnap?.totalPaise !== undefined && origSnap.totalPaise !== bill.totalPaise);

            return (
              <div key={bill.id} data-testid={`queue-bill-card-${bill.id}`} style={{ border: '1px solid #d9e4cb', borderRadius: '10px', padding: '12px', background: '#fbfdf9' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ fontSize: '13px', color: '#1a492c' }}>
                      #{bill.id.slice(0, 8)} · {formatPaise(bill.totalPaise)}
                    </strong>
                    <div style={{ fontSize: '11px', color: '#63755a' }}>
                      {bill.billState.toUpperCase()} · {bill.fulfillMode} · {bill.lines.length} items
                      {totalChanged && origSnap?.totalPaise !== undefined && (
                        <span style={{ marginLeft: '6px', color: '#8a4a05', fontWeight: 700 }}>
                          {t('pos.editedDiffBadge', { origTotal: formatPaise(origSnap.totalPaise) })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button type="button" className="outline" onClick={() => setExpandedId(isOpen ? null : bill.id)}>
                      {isOpen ? t('common.close') : 'Manage'}
                    </button>
                    {bill.billState === 'submitted' && (
                      <button type="button" className="primary" data-testid={`queue-verify-btn-${bill.id}`} disabled={busyId === bill.id} onClick={() => { void handleVerify(bill); }}>
                        {t('pos.verifyBtn')}
                      </button>
                    )}
                    {(bill.billState === 'verified' || bill.billState === 'payment_pending') && (
                      <button type="button" className="primary" data-testid={`queue-payqr-btn-${bill.id}`} disabled={busyId === bill.id} onClick={() => onOpenPayment(bill)}>
                        {t('pos.payQrBtn')}
                      </button>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div style={{ marginTop: '10px', borderTop: '1px solid #e4edd9', paddingTop: '10px', display: 'grid', gap: '8px' }}>
                    {bill.lines.map((line) => {
                      const curQty = getQty(bill, line.invItemId, line.qty);
                      const origLine = origSnap?.lines?.find((ol) => ol.invItemId === line.invItemId);
                      return (
                        <div key={line.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <div style={{ fontSize: '12px' }}>
                            <strong>{line.itemTitle}</strong> ({formatPaise(line.lineTotPaise)})
                            {origLine && origLine.qty !== curQty && (
                              <small style={{ marginLeft: '6px', color: '#8a4a05' }}>was {origLine.qty}</small>
                            )}
                          </div>
                          {(bill.billState === 'submitted' || bill.billState === 'verified' || bill.billState === 'draft') && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button type="button" className="outline" onClick={() => setLineQty(bill.id, line.invItemId, curQty - 1)}>−</button>
                              <strong>{curQty}</strong>
                              <button type="button" className="outline" onClick={() => setLineQty(bill.id, line.invItemId, curQty + 1)}>+</button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                      {qtyEdits[bill.id] && (
                        <button type="button" className="outline" disabled={busyId === bill.id} onClick={() => { void handleSaveEdits(bill); }}>
                          {t('pos.saveEditsBtn')}
                        </button>
                      )}
                      {bill.billState !== 'paid' && bill.billState !== 'closed' && (
                        <>
                          <input
                            className="field"
                            style={{ margin: 0, padding: '6px 10px', flex: 1, minWidth: '160px' }}
                            placeholder={t('pos.rejectReasonPlaceholder')}
                            value={rejectReason[bill.id] || ''}
                            onChange={(e) => setRejectReason((prev) => ({ ...prev, [bill.id]: e.target.value }))}
                          />
                          <button type="button" className="outline" disabled={busyId === bill.id} onClick={() => { void handleReject(bill); }}>
                            {t('pos.rejectBtn')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
