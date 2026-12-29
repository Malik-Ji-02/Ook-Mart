import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import { fetchShopInventoryApi, fetchShopMeApi, type ShopInventoryItemDto } from '../../../data/shopDatabase';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { hasCustomProductPhoto, resolveProductPhotoSrc } from '../../../shared/media';
import { RoleMapView } from '../../../shared/RoleMapView';
import { useLiveResource } from '../../../shared/useLiveResource';
import { Badge, Button, Card, EmptyState, PageHeader, SegmentedControl } from '../../../ui';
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
    <div className="ui-stack ui-stack--md" data-testid="shopkeeper-catalogue-page">
      <PageHeader
        title={t('shopkeeper.catHeading')}
        subtitle={t('shopkeeper.catSub')}
        actions={
          <Button variant="primary" onClick={() => setModal('Add product')}>
            {t('shopkeeper.addProduct')} <Icon name="plus" size={17} />
          </Button>
        }
      />

      <SegmentedControl<'inventory' | 'services'>
        value={tab === 'services' ? 'services' : 'inventory'}
        onChange={(next) => setTab(next)}
        options={[
          { value: 'inventory', label: `${t('services.productsTab')} (${inventory.length})` },
          { value: 'services', label: t('discover.modeServices'), testId: 'shopkeeper-services-tab-btn' },
        ]}
      />

      <div className="ui-tool-grid" data-testid="shopkeeper-tool-grid">
        {shop && !shop.isSusp && (
          <>
            <Button variant={tab === 'restock' ? 'primary' : 'secondary'} onClick={() => setTab('restock')}>
              {t('restock.title')}
            </Button>
            <Button variant={tab === 'wholesale' ? 'primary' : 'secondary'} onClick={() => setTab('wholesale')}>
              {t('ws.tabLabel')}
            </Button>
            <Button variant="secondary" onClick={() => navigate('/shopkeeper/buy-goods')} data-testid="nav-buy-goods-btn">
              {t('buyGoods.heading')}
            </Button>
          </>
        )}
        <Button variant={tab === 'map' ? 'primary' : 'secondary'} onClick={() => setTab('map')}>
          {t('map.sharedTitle')}
        </Button>
      </div>

      {tab === 'inventory' && (
        <>
          {filteredItems.length === 0 ? (
            <EmptyState title={t('catalogue.emptyInventory')} />
          ) : (
            <div className="products" data-testid="shopkeeper-inventory-grid">
              {filteredItems.map((item) => {
                const showPhoto = Boolean(item.ownPreviewUrl || hasCustomProductPhoto(item));
                const imgSrc = item.ownPreviewUrl || resolveProductPhotoSrc(item, 350);
                const monogram = (item.name || 'OK').slice(0, 2).toUpperCase();
                return (
                  <Card key={item.id} testId={`shop-inv-card-${item.id}`}>
                    <div className="ui-stack ui-stack--sm">
                      <div className="ui-row-between">
                        {showPhoto ? (
                          <div className="product-image" style={{ width: '56px', height: '56px', flexShrink: 0, borderRadius: '10px', overflow: 'hidden' }}>
                            <img src={imgSrc} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          </div>
                        ) : (
                          <div className="ui-monogram-thumb" aria-hidden="true">{monogram}</div>
                        )}
                        <Badge tone={item.isActive ? 'success' : 'warning'}>
                          {item.isActive ? `${item.availableQty} ${t('common.inStock')}` : t('catalogue.needsPriceTag')}
                        </Badge>
                      </div>
                      <div>
                        <small className="ui-text-muted">{item.brand}</small>
                        <h3 style={{ margin: '2px 0' }}>{item.name}</h3>
                        <p className="ui-text-muted">{item.size}</p>
                      </div>
                      <div className="ui-row-wrap">
                        {item.resvQty > 0 && (
                          <Badge tone="neutral">{t('catalogue.reservedLabel', { count: item.resvQty })}</Badge>
                        )}
                        {item.ownImgStatus && item.ownImgStatus !== 'none' && (
                          <Badge tone={item.ownImgStatus === 'rejected' ? 'danger' : 'info'}>
                            {item.ownImgStatus}
                          </Badge>
                        )}
                      </div>
                      <div className="ui-row-between">
                        <div>
                          <strong>{formatRupees(item.sellPaise / 100)}</strong>
                          {item.mrpPaise > item.sellPaise && (
                            <small style={{ marginLeft: '6px', textDecoration: 'line-through', color: 'var(--text-muted)' }}>
                              {formatRupees(item.mrpPaise / 100)}
                            </small>
                          )}
                        </div>
                        <Button
                          variant="secondary"
                          data-testid={`edit-inv-${item.id}`}
                          onClick={() => setEditingItem(item)}
                        >
                          {t('catalogue.editBtn')}
                        </Button>
                      </div>
                    </div>
                  </Card>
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
