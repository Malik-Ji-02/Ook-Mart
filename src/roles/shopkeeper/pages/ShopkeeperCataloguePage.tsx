import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { fetchShopInventoryApi, fetchShopMeApi, type ShopInventoryItemDto } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { resolveProductPhotoSrc } from '../../../shared/media';
import { RoleMapView } from '../../../shared/RoleMapView';
import { SectionHeading } from '../../../shared/SectionHeading';
import { useLiveResource } from '../../../shared/useLiveResource';
import { ShopkeeperInventoryEditModal } from '../components/ShopkeeperInventoryEditModal';
import { ShopkeeperRestockPanel } from '../components/ShopkeeperRestockPanel';
import { ShopkeeperServicesTab } from '../components/ShopkeeperServicesTab';
import { ShopkeeperWholesalePanel } from '../components/ShopkeeperWholesalePanel';

export function ShopkeeperCataloguePage() {
  const { setModal, realtimeTick, isAuthenticated, notify, search } = useAppContext();
  const { t, formatRupees } = useI18n();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'inventory' | 'services' | 'restock' | 'wholesale' | 'map'>('inventory');
  const [shop, setShop] = useState<{ gstinCode?: string | null; isSusp?: boolean } | null>(null);
  const [inventory, setInventory] = useState<ShopInventoryItemDto[]>([]);
  const [editingItem, setEditingItem] = useState<ShopInventoryItemDto | null>(null);
  const [wsPrefill, setWsPrefill] = useState<{ wsShopId: string; invItemId: string; qty: number } | null>(null);

  const loadShopAndInventory = useCallback(async () => {
    if (!getAccessToken()) return;
    try {
      const [meRes, invRes] = await Promise.all([fetchShopMeApi(), fetchShopInventoryApi()]);
      if (meRes.shop) setShop(meRes.shop);
      if (Array.isArray(invRes.items)) setInventory(invRes.items);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadShopAndInventory();
  }, [isAuthenticated, realtimeTick, loadShopAndInventory]);

  useLiveResource(loadShopAndInventory, [realtimeTick, isAuthenticated]);

  const filteredItems = inventory.filter(
    (item) =>
      !search ||
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.brand.toLowerCase().includes(search.toLowerCase()),
  );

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
          {t('services.productsTab')} ({inventory.length})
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
            <button type="button" className="outline" onClick={() => navigate('/shopkeeper/buy-goods')} data-testid="nav-buy-goods-btn">
              {t('buyGoods.heading')}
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
          {filteredItems.length === 0 ? (
            <div className="card" style={{ padding: '18px', color: '#64748b' }}>{t('catalogue.emptyInventory')}</div>
          ) : (
            <div className="products" data-testid="shopkeeper-inventory-grid">
              {filteredItems.map((item) => {
                const imgSrc = item.ownPreviewUrl || resolveProductPhotoSrc(item, 350);
                return (
                  <article className="product" key={item.id} data-testid={`shop-inv-card-${item.id}`}>
                    <div className="product-image">
                      <img src={imgSrc} alt={item.name} />
                      <span className="tiny-badge">
                        {item.isActive ? `${item.availableQty} ${t('common.inStock')}` : t('catalogue.needsPriceTag')}
                      </span>
                    </div>
                    <small>{item.brand}</small>
                    <h3>{item.name}</h3>
                    <p>{item.size}</p>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', margin: '6px 0', fontSize: '11px' }}>
                      {item.resvQty > 0 && (
                        <span className="pill">{t('catalogue.reservedLabel', { count: item.resvQty })}</span>
                      )}
                      {item.ownImgStatus && item.ownImgStatus !== 'none' && (
                        <span className="pill" style={{ background: item.ownImgStatus === 'rejected' ? '#fee2e2' : '#eef2ff' }}>
                          {item.ownImgStatus}
                        </span>
                      )}
                    </div>
                    <div className="product-bottom">
                      <div>
                        <strong>{formatRupees(item.sellPaise / 100)}</strong>
                        {item.mrpPaise > item.sellPaise && (
                          <small style={{ marginLeft: '6px', textDecoration: 'line-through', color: '#64748b' }}>
                            {formatRupees(item.mrpPaise / 100)}
                          </small>
                        )}
                      </div>
                      <button
                        type="button"
                        className="outline"
                        data-testid={`edit-inv-${item.id}`}
                        onClick={() => setEditingItem(item)}
                      >
                        {t('catalogue.editBtn')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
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
            void loadShopAndInventory();
          }}
        />
      )}

      {tab === 'map' && <RoleMapView height={340} />}

      {editingItem && (
        <ShopkeeperInventoryEditModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSaved={() => {
            void loadShopAndInventory();
          }}
          notify={notify}
        />
      )}
    </div>
  );
}
