import { useEffect, useState } from 'react';
import { listCustomerBillsApi, type BillDocDto } from '../data/billingApi';
import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { Button } from '../ui';

export function CustomerOrderUpdates() {
  const { authUser, role, realtimeTick, go, setModal } = useAppContext();
  const { t, formatIstDate } = useI18n();
  const [bills, setBills] = useState<BillDocDto[] | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!authUser?.id || role !== 'customer') return;
    let active = true;
    setError(false);
    listCustomerBillsApi().then(list => { if (active) setBills(list); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [authUser?.id, role, realtimeTick, retry]);
  if (!authUser?.id || role !== 'customer') return <p>{t('updates.customerOnly')}</p>;
  if (error) return <div><p role="alert">{t('updates.error')}</p><Button onClick={() => setRetry(n => n + 1)}>{t('profileEdit.retry')}</Button></div>;
  if (!bills) return <p role="status">{t('profileEdit.loading')}</p>;
  const recent = bills.filter(b => b.billState !== 'draft').slice(0, 10);
  return <div className="ui-stack ui-stack--md">
    <p>{t('updates.description')}</p>
    {recent.length === 0 ? <p>{t('updates.empty')}</p> : recent.map(b => <div className="ui-card" key={b.id}>
      <strong>{b.shopName}</strong>
      <p>{t(`orders.state.${b.billState}` as const)} · {formatIstDate(b.createdUtc)}</p>
    </div>)}
    <Button variant="secondary" onClick={() => { setModal(''); go('My orders'); }}>{t('updates.viewOrders')}</Button>
  </div>;
}
