import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { fetchShopMeApi } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';
import { RoleMapView } from '../../../shared/RoleMapView';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ShopkeeperRestockPanel } from '../components/ShopkeeperRestockPanel';
import { ShopkeeperServicesTab } from '../components/ShopkeeperServicesTab';
import { ShopkeeperWholesalePanel } from '../components/ShopkeeperWholesalePanel';

export function ShopkeeperCataloguePage() {
  const { setModal, realtimeTick, isAuthenticated, notify } = useAppContext();
  const { t } = useI18n();
  const [tab, setTab] = useState<'inventory' | 'services' | 'restock' | 'wholesale' | 'map'>('inventory');
  const [shop, setShop] = useState<{ gstinCode?: string | null; isSusp?: boolean } | null>(null);
  const [wsPrefill, setWsPrefill] = useState<{ wsShopId: string; invItemId: string; qty: number } | null>(null);

  const loadShop = async () => {
    if (!getAccessToken()) return;
    try {
      const res = await fetchShopMeApi();
      if (res.shop) setShop(res.shop);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadShop();
  }, [isAuthenticated, realtimeTick]);

  return (
    <div data-testid="shopkeeper-catalogue-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('shopkeeper.eyebrow')}</div>
          <h1>{t('shopkeeper.catHeading')}</h1>
          <p>{t('shopkeeper.catSub')}</p>
        </div>
        <button type="button" className="primary" onClick={() => setModal('Add product')}>
          {t('shopkeeper.addProduct')} <Icon name="plus" size={17} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <button type="button" className={tab === 'inventory' ? 'primary' : 'outline'} onClick={() => setTab('inventory')}>
          {t('services.productsTab')}
        </button>
        <button type="button" className={tab === 'services' ? 'primary' : 'outline'} onClick={() => setTab('services')} data-testid="shopkeeper-services-tab-btn">
          {t('discover.modeServices')}
        </button>
        {shop && !shop.isSusp && (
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
      </div>

      {tab === 'inventory' && (
        <>
          <SectionHeading title={t('shopkeeper.catHeading')} sub={t('shopkeeper.catSub')} />
          <ProductCardsGrid />
        </>
      )}

      {tab === 'services' && <ShopkeeperServicesTab />}

      {tab === 'restock' && (
        <ShopkeeperRestockPanel
          realtimeTick={realtimeTick}
          onOneTapWholesale={(wsShopId, invItemId, qty) => {
            setWsPrefill({ wsShopId, invItemId, qty });
            setTab('wholesale');
            notify(t('restock.addedToWs'));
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
            void loadShop();
          }}
        />
      )}

      {tab === 'map' && <RoleMapView height={340} />}
    </div>
  );
}
