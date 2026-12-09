import React, { useCallback, useEffect, useState } from 'react';
import {
  broadcastShopDeliveryApi,
  cancelShopDeliveryApi,
  completeShopDeliveryApi,
  fetchShopDeliveriesApi,
  settleShopDriverLedgerApi,
  startOwnShopDeliveryApi,
  type ShopDeliveryJobDto,
  type ShopDriverLedgerDto,
} from '../../../data/deliveryApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  realtimeTick: number;
  notify: (msg: string) => void;
}

export function ShopkeeperDeliveryPanel({ realtimeTick, notify }: Props) {
  const { t, formatPaise } = useI18n();
  const [jobs, setJobs] = useState<ShopDeliveryJobDto[]>([]);
  const [ledger, setLedger] = useState<ShopDriverLedgerDto[]>([]);
  const [etaByJob, setEtaByJob] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetchShopDeliveriesApi();
      setJobs(res.jobs || []);
      setLedger(res.ledger || []);
    } catch {
      // silent refresh failure
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, realtimeTick]);

  async function runAction(id: string, fn: () => Promise<unknown>, successMsg: string) {
    setBusyId(id);
    try {
      await fn();
      notify(successMsg);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delivery action failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} data-testid="shopkeeper-delivery-panel">
      <div>
        <h3 style={{ margin: 0, fontSize: '16px', color: '#174026' }}>{t('delivery.shopSectionTitle')}</h3>
        <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#68775e' }}>{t('delivery.shopSectionSub')}</p>
      </div>

      {jobs.length === 0 ? (
        <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '16px', fontSize: '12.5px', color: '#68775e' }}>
          {t('delivery.noDeliveries')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {jobs.map((job) => {
            const etaMins = etaByJob[job.id] ?? 25;
            const canDispatch = job.delivState === 'requested' || job.delivState === 'broadcasting';
            const canCancel = ['requested', 'broadcasting', 'assigned', 'picked_up'].includes(job.delivState);
            return (
              <div
                key={job.id}
                data-testid={`shop-deliv-job-${job.id}`}
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #dce5cf',
                  borderRadius: '12px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <strong style={{ fontSize: '14px', color: '#174026' }}>
                      {job.billNo || `#${job.billId.slice(0, 8)}`} · {formatPaise(job.totalPaise)}
                    </strong>
                    <div style={{ fontSize: '11.5px', color: '#68775e' }}>
                      {job.dropAddr} · Fee {formatPaise(job.feePaise)} · Mode: {job.delivMode}
                    </div>
                    {job.driverName && (
                      <div style={{ fontSize: '11.5px', color: '#285e3c', marginTop: '2px' }}>
                        Rider: <strong>{job.driverName}</strong> ({job.driverVehReg || '—'})
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', background: '#edf5e8', color: '#1c4a2e' }}>
                    {job.delivState}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {canDispatch && (
                    <>
                      <button
                        type="button"
                        className="primary"
                        disabled={busyId === job.id}
                        style={{ padding: '6px 12px', fontSize: '11.5px' }}
                        onClick={() => {
                          void runAction(job.id, () => broadcastShopDeliveryApi(job.id, 0), 'Broadcast sent to eligible nearby drivers.');
                        }}
                      >
                        {t('delivery.broadcastBtn')}
                      </button>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
                        <span>{t('delivery.etaMinsLabel')}:</span>
                        <input
                          type="number"
                          min={5}
                          max={240}
                          value={etaMins}
                          onChange={(e) => setEtaByJob((prev) => ({ ...prev, [job.id]: Number(e.target.value) || 25 }))}
                          style={{ width: '58px', padding: '4px 6px', border: '1px solid #cbd5c0', borderRadius: '6px' }}
                        />
                      </label>
                      <button
                        type="button"
                        className="outline"
                        disabled={busyId === job.id}
                        style={{ padding: '6px 12px', fontSize: '11.5px' }}
                        onClick={() => {
                          void runAction(job.id, () => startOwnShopDeliveryApi(job.id, etaMins), 'Dispatched via own delivery.');
                        }}
                      >
                        {t('delivery.ownStartBtn')}
                      </button>
                    </>
                  )}

                  {job.delivState === 'picked_up' && (job.delivMode === 'own' || job.codeLocked) && (
                    <button
                      type="button"
                      className="primary"
                      disabled={busyId === job.id}
                      style={{ padding: '6px 12px', fontSize: '11.5px' }}
                      onClick={() => {
                        void runAction(job.id, () => completeShopDeliveryApi(job.id), 'Marked delivery completed.');
                      }}
                    >
                      {job.codeLocked ? t('delivery.overrideCompleteBtn') : t('delivery.ownCompleteBtn')}
                    </button>
                  )}

                  {canCancel && (
                    <button
                      type="button"
                      className="outline"
                      disabled={busyId === job.id}
                      style={{ padding: '6px 10px', fontSize: '11px', color: '#9c2d21' }}
                      onClick={() => {
                        const reason = window.prompt(t('delivery.cancelRefundPrompt'), 'No driver available; manual UPI refund sent');
                        if (reason && reason.trim().length >= 3) {
                          void runAction(
                            job.id,
                            () => cancelShopDeliveryApi(job.id, reason.trim(), `Manual refund recorded: ${reason.trim()}`),
                            'Delivery cancelled and manual refund note logged.',
                          );
                        }
                      }}
                    >
                      {t('delivery.cancelJobBtn')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ledger.length > 0 && (
        <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '14px' }}>
          <strong style={{ fontSize: '13px', color: '#174026', display: 'block', marginBottom: '8px' }}>
            {t('delivery.ledgerTitle')}
          </strong>
          {ledger.map((l) => (
            <div
              key={l.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 0',
                borderBottom: '1px solid #f1f5ea',
                fontSize: '12px',
              }}
            >
              <span>
                {l.driverName || 'Driver'} ({l.vehRegNo || '—'}) · <strong>{formatPaise(l.amountPaise)}</strong> · {l.ledgerState}
              </span>
              {l.ledgerState === 'owed' && (
                <button
                  type="button"
                  className="outline"
                  disabled={busyId === l.id}
                  style={{ padding: '4px 10px', fontSize: '11px' }}
                  onClick={() => {
                    void runAction(l.id, () => settleShopDriverLedgerApi(l.id), 'Marked driver payout settled.');
                  }}
                >
                  {t('delivery.settleBtn')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
