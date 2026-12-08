import { useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ShopkeeperLiveControls } from '../components/ShopkeeperLiveControls';

export function ShopkeeperDashboardPage() {
  const { role, setModal, notify } = useAppContext();
  const { t, formatRupees } = useI18n();
  const [liveStoreName, setLiveStoreName] = useState<string | null>(null);

  // MOCK: replaced in WP-5 / WP-7b (live shop metrics and orders from backend)
  const metrics: Array<[string, string, string]> = [
    [t('shopkeeper.metricRevenue'), formatRupees(24580), t('shopkeeper.metricRevenueSub')],
    [t('shopkeeper.metricActiveOrders'), '28', t('shopkeeper.metricActiveOrdersSub')],
    [t('shopkeeper.metricInStock'), '342', t('shopkeeper.metricInStockSub')],
    [t('shopkeeper.metricCustomers'), '186', t('shopkeeper.metricCustomersSub')],
  ];

  // MOCK: replaced in WP-7b
  const recentOrders = ['Ananya Sharma', 'Sri Balaji Stores', 'Priya Nair', 'Aarav Patel'];
  const recentAmounts = [845, 12450, 1320, 4580];

  const storeSubtitle =
    liveStoreName ||
    (role === 'shopkeeper'
      ? 'Verma Kirana & General Store'
      : role === 'wholesaler'
        ? 'Bharat Wholesale Traders'
        : 'Prakash Foods Pvt. Ltd.');

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('shopkeeper.eyebrow')}</div>
          <h1>{t('shopkeeper.dashTitle')}</h1>
          <p>{t('shopkeeper.dashWelcome', { store: storeSubtitle })}</p>
        </div>
        <button className="primary" onClick={() => setModal('Add product')}>
          {t('shopkeeper.addProduct')} <Icon name="plus" size={17} />
        </button>
      </div>
      <div className="metric-grid">
        {metrics.map(([a, b, c]) => (
          <div className="metric" key={a}>
            <Icon name="chart" />
            <p>{a}</p>
            <h2>{b}</h2>
            <small>{c}</small>
          </div>
        ))}
      </div>
      <SectionHeading title={t('shopkeeper.recentOrdersHeading')} sub={t('shopkeeper.recentOrdersSub')} />
      <div className="data-table">
        <div className="table-row table-head">
          <span>{t('shopkeeper.colOrderCustomer')}</span>
          <span>{t('shopkeeper.colAmount')}</span>
          <span>{t('shopkeeper.colStatus')}</span>
          <span>{t('shopkeeper.colAction')}</span>
        </div>
        {recentOrders.map((n, i) => (
          <div className="table-row" key={n}>
            <span>
              <strong>#OOK-{1042 + i}</strong>
              <small>{n}</small>
            </span>
            <span>{formatRupees(recentAmounts[i])}</span>
            <span className="status"> {i === 0 ? t('shopkeeper.statusNew') : t('shopkeeper.statusProcessing')}</span>
            <button className="text-button" onClick={() => notify(t('shopkeeper.markedReadyToast'))}>
              {t('shopkeeper.markReady')} <Icon name="check" size={15} />
            </button>
          </div>
        ))}
      </div>
      <SectionHeading title={t('shopkeeper.catHeading')} sub={t('shopkeeper.catSub')} />
      <ProductCardsGrid />
      <ShopkeeperLiveControls onStoreLoaded={setLiveStoreName} />
    </>
  );
}
