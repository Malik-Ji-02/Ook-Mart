import { useEffect, useMemo, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import {
  listShopBillsApi,
  type BillDocDto,
} from '../../../data/billingApi';
import {
  fetchShopInventoryApi,
  fetchShopMeApi,
  type ShopInventoryItemDto,
} from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ShopkeeperCartQueue } from '../components/ShopkeeperCartQueue';
import { ShopkeeperDeliveryPanel } from '../components/ShopkeeperDeliveryPanel';
import { ShopkeeperLiveControls } from '../components/ShopkeeperLiveControls';
import { ShopkeeperPaymentModal } from '../components/ShopkeeperPaymentModal';
import { ShopkeeperPosPanel } from '../components/ShopkeeperPosPanel';
import { ShopkeeperRestockPanel } from '../components/ShopkeeperRestockPanel';
import { ShopkeeperSalesLedger } from '../components/ShopkeeperSalesLedger';
import { ShopkeeperWholesalePanel } from '../components/ShopkeeperWholesalePanel';
import { RoleMapView } from '../../../shared/RoleMapView';
import { PaymentSuccessReceiptModal } from '../../customer/components/PaymentSuccessReceiptModal';

function isTodayIst(isoUtc: string | null): boolean {
  if (!isoUtc) return false;
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
  return fmt.format(new Date(isoUtc)) === fmt.format(new Date());
}

export function ShopkeeperDashboardPage() {
  const { role, setModal, realtimeTick, isAuthenticated, notify } = useAppContext();
  const { t, formatPaise } = useI18n();
  const [tab, setTab] = useState<'overview' | 'pos' | 'deliveries' | 'restock' | 'wholesale' | 'ledger' | 'map' | 'controls'>('overview');
  const [wsPrefill, setWsPrefill] = useState<{ wsShopId: string; invItemId: string; qty: number } | null>(null);
  const [receiptBill, setReceiptBill] = useState<BillDocDto | null>(null);
  const [shop, setShop] = useState<{
    id: string;
    storeName: string;
    billCat: 'local' | 'gst';
    gstinCode?: string | null;
    isSusp?: boolean;
    minDelivFeePaise: number;
    minOrderPaise: number;
    upiVpa?: string | null;
  } | null>(null);
  const [inventory, setInventory] = useState<ShopInventoryItemDto[]>([]);
  const [bills, setBills] = useState<BillDocDto[]>([]);
  const [paymentBill, setPaymentBill] = useState<BillDocDto | null>(null);

  const loadDashboard = async () => {
    if (!getAccessToken()) return;
    try {
      const [meRes, invRes, billsRes] = await Promise.all([
        fetchShopMeApi(),
        fetchShopInventoryApi(),
        listShopBillsApi(),
      ]);
      if (meRes.shop) setShop(meRes.shop);
      setInventory(invRes.items || []);
      setBills(billsRes || []);
    } catch {
      // Unowned/loading state shows honest empty metrics
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [isAuthenticated, realtimeTick]);

  const paidToday = useMemo(
    () => bills.filter((b) => (b.billState === 'paid' || b.billState === 'closed') && isTodayIst(b.paidUtc || b.createdUtc)),
    [bills],
  );
  const todaySalesPaise = useMemo(
    () => paidToday.reduce((acc, b) => acc + b.totalPaise, 0),
    [paidToday],
  );
  const pendingCarts = useMemo(
    () => bills.filter((b) => b.billState === 'submitted' || b.billState === 'verified' || b.billState === 'payment_pending'),
    [bills],
  );
  const lowStockCount = useMemo(
    () => inventory.filter((it) => it.availableQty <= (it.lowThresh || 3)).length,
    [inventory],
  );

  const metrics: Array<[string, string, string]> = [
    [t('pos.metricPaidToday'), formatPaise(todaySalesPaise), t('pos.metricPaidBills', { count: paidToday.length })],
    [t('pos.metricPendingCarts'), String(pendingCarts.length), t('pos.metricPendingSub')],
    [t('pos.metricLowStock'), String(lowStockCount), t('pos.metricTotalSkus', { count: inventory.length })],
    [
      t('shopkeeper.metricInStock'),
      String(inventory.filter((it) => it.inStock).length),
      shop?.billCat === 'gst' ? t('pos.modeGst') : t('pos.modeLocal'),
    ],
  ];

  const storeSubtitle =
    shop?.storeName ||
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

      {/* Mode Switch Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <button type="button" className={tab === 'overview' ? 'primary' : 'outline'} onClick={() => setTab('overview')}>
          {t('pos.tabOverview')}
        </button>
        <button type="button" className={tab === 'pos' ? 'primary' : 'outline'} onClick={() => setTab('pos')}>
          {t('pos.tabBuilder')}
        </button>
        <button type="button" className={tab === 'ledger' ? 'primary' : 'outline'} onClick={() => setTab('ledger')}>
          {t('pos.tabLedger')}
        </button>
        <button type="button" className={tab === 'deliveries' ? 'primary' : 'outline'} onClick={() => setTab('deliveries')}>
          {t('nav.deliveries')}
        </button>
        {role === 'shopkeeper' && shop && !shop.isSusp && (
          <>
            <button type="button" className={tab === 'restock' ? 'primary' : 'outline'} onClick={() => setTab('restock')}>
              {t('restock.title')}
            </button>
            <button type="button" className={tab === 'wholesale' ? 'primary' : 'outline'} onClick={() => setTab('wholesale')}>
              {t('ws.tabLabel')}
            </button>
          </>
        )}
        <button type="button" className={tab === 'map' ? 'primary' : 'outline'} onClick={() => setTab('map')}>
          {t('map.sharedTitle')}
        </button>
        <button type="button" className={tab === 'controls' ? 'primary' : 'outline'} onClick={() => setTab('controls')}>
          {t('pos.tabSettings')}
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

      {tab === 'pos' && shop && (
        <ShopkeeperPosPanel
          shop={shop}
          inventory={inventory}
          onInventoryUpdated={() => {
            void loadDashboard();
          }}
          onBillCreated={(bill, openQr) => {
            void loadDashboard();
            setTab('overview');
            if (openQr) setPaymentBill(bill);
          }}
        />
      )}

      {tab === 'overview' && (
        <>
          <ShopkeeperCartQueue
            bills={bills}
            onRefresh={() => {
              void loadDashboard();
            }}
            onOpenPayment={(bill) => setPaymentBill(bill)}
          />

          <SectionHeading title={t('shopkeeper.recentOrdersHeading')} sub={t('shopkeeper.recentOrdersSub')} />
          {bills.length === 0 ? (
            <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '16px', fontSize: '12.5px', color: '#5c6e53' }}>
              {t('pos.recentBillsEmpty')}
            </div>
          ) : (
            <div className="data-table">
              <div className="table-row table-head">
                <span>{t('shopkeeper.colOrderCustomer')}</span>
                <span>{t('shopkeeper.colAmount')}</span>
                <span>{t('shopkeeper.colStatus')}</span>
                <span>{t('shopkeeper.colAction')}</span>
              </div>
              {bills.slice(0, 6).map((b) => (
                <div className="table-row" key={b.id}>
                  <span>
                    <strong>{b.billNo || `#${b.id.slice(0, 8)}`}</strong>
                    <small>{b.originKind === 'walk_in' ? 'Walk-in POS' : 'Customer Cart'}</small>
                  </span>
                  <span>{formatPaise(b.totalPaise)}</span>
                  <span className="status">{b.billState}</span>
                  {(b.billState === 'verified' || b.billState === 'payment_pending') ? (
                    <button type="button" className="text-button" onClick={() => setPaymentBill(b)}>
                      {t('pos.payQrBtn')}
                    </button>
                  ) : (b.billState === 'paid' || b.billState === 'closed') ? (
                    <button type="button" className="text-button" onClick={() => setReceiptBill(b)}>
                      {t('ledger.colReceipt')}
                    </button>
                  ) : (
                    <span style={{ fontSize: '11px', color: '#6b7a62' }}>{b.fulfillMode}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          <SectionHeading title={t('shopkeeper.catHeading')} sub={t('shopkeeper.catSub')} />
          <ProductCardsGrid />
          <ShopkeeperLiveControls />
        </>
      )}

      {tab === 'deliveries' && (
        <ShopkeeperDeliveryPanel realtimeTick={realtimeTick} notify={notify} />
      )}

      {tab === 'restock' && shop && (
        <ShopkeeperRestockPanel
          realtimeTick={realtimeTick}
          onOneTapWholesale={(wsShopId, invItemId, qty) => {
            setWsPrefill({ wsShopId, invItemId, qty });
            setTab('wholesale');
            notify('Added suggested reorder SKU to wholesale cart.');
          }}
        />
      )}

      {tab === 'wholesale' && shop && (
        <ShopkeeperWholesalePanel
          shopGstin={shop.gstinCode}
          realtimeTick={realtimeTick}
          notify={notify}
          prefill={wsPrefill}
          onInventoryUpdated={() => {
            void loadDashboard();
          }}
        />
      )}

      {tab === 'map' && (
        <RoleMapView height={340} />
      )}

      {tab === 'ledger' && (
        <ShopkeeperSalesLedger
          bills={bills}
          onSelectReceipt={(b) => setReceiptBill(b)}
        />
      )}

      {tab === 'controls' && <ShopkeeperLiveControls />}

      {paymentBill && (
        <ShopkeeperPaymentModal
          bill={paymentBill}
          onClose={() => setPaymentBill(null)}
          onPaid={(paidBill) => {
            void loadDashboard();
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
    </>
  );
}
