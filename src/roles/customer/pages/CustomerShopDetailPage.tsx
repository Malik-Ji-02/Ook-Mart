import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  fetchPublicShopDetailApi,
  type Shop,
  type ShopInventoryItemDto,
} from '../../../data/shopDatabase';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import ShopMap from '../../../shared/ShopMap';
import { Icon } from '../../../shared/Icon';
import { photo, resolveProductPhotoSrc } from '../../../shared/media';
import { SectionHeading } from '../../../shared/SectionHeading';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CustomerShopDetailPage() {
  const { shopId } = useParams();
  const { shops, selectedShop, setSelectedShop, setModal, setCalcShop, add, cart, realtimeTick, setQualityModalProduct, userLocation } = useAppContext();
  const { t, formatRupees } = useI18n();
  const [liveShop, setLiveShop] = useState<Shop | null>(null);
  const [inventory, setInventory] = useState<ShopInventoryItemDto[] | null>(null);

  useEffect(() => {
    if (shopId) {
      const found = shops.find(
        (s) =>
          s.id === shopId ||
          s.name.toLowerCase().includes(shopId.replace(/^panipat-/, '').replace(/-/g, ' ')),
      );
      if (found && found.id !== selectedShop?.id) {
        setSelectedShop(found);
      }
    }
  }, [shopId, shops]);

  const requestedShop = shopId ? shops.find((s) => s.id === shopId) || null : selectedShop;
  const activeShop = liveShop?.id === requestedShop?.id ? liveShop : requestedShop;

  useEffect(() => {
    if (!selectedShop?.id || !UUID_RE.test(selectedShop.id)) {
      setInventory(null);
      setLiveShop(null);
      return;
    }
    let cancelled = false;
    fetchPublicShopDetailApi(selectedShop.id, userLocation.lat, userLocation.lng)
      .then((res) => {
        if (!cancelled && res) {
          setLiveShop(res.shop);
          setInventory(res.inventory);
        }
      })
      .catch(() => { if (!cancelled) setInventory(null); });
    return () => {
      cancelled = true;
    };
  }, [selectedShop?.id, realtimeTick, userLocation.lat, userLocation.lng]);

  if (!activeShop) {
    return (
      <div className="empty-state">
        <h2>Shop details unavailable</h2>
        <p>Select a shop from the live directory after it loads.</p>
      </div>
    );
  }

  const shopClosed = activeShop.isOpen === false;
  const statusPill = shopClosed
    ? t('shopDetail.closedPill')
    : activeShop.isDelivNow === false
      ? t('shopDetail.pickupPill')
      : t('shopDetail.pill');

  return (
    <>
      <div
        className="shop-detail-hero"
        style={{
          backgroundImage: `linear-gradient(90deg,rgba(15,49,35,.92),rgba(15,49,35,.25)),url(${photo(activeShop.img, 1400)})`,
        }}
      >
        <span className="feature-pill">{statusPill}</span>
        <h1>{activeShop.name}</h1>
        <p>{activeShop.tag}</p>
        <p>
          {activeShop.address}{activeShop.distance != null ? ` · ${t('shopDetail.distanceFromLive', { distance: activeShop.distance })}` : ''}
        </p>
        <div className="shop-meta">
          {activeShop.rating != null && <span>★ {activeShop.rating} ({t('shopDetail.reviews')})</span>}
          <span>{shopClosed ? t('shopDetail.closedShort') : activeShop.isDelivNow === false ? t('shopDetail.pickupShort') : t('shopDetail.delivMins', { mins: activeShop.time })}</span>
          <span>{t('shopDetail.minOrder', { min: formatRupees(activeShop.min) })}</span>
        </div>
      </div>
      {shopClosed && (
        <div
          data-testid="shop-closed-banner"
          style={{
            marginTop: '14px',
            padding: '12px 16px',
            borderRadius: '11px',
            background: '#fff3f0',
            border: '1.5px solid #f0b5aa',
            color: '#9e2a1f',
            fontSize: '12.5px',
            fontWeight: 700,
          }}
        >
          🔒 {t('shopDetail.closedBanner')}
        </div>
      )}
      <div className="smart-strip">
        <Icon name="gift" size={26} />
        <div>
          <h3>{activeShop.offer}</h3>
          <p>{t('shopDetail.stripSub')}</p>
        </div>
        <button onClick={() => setModal('Shop information')}>
          {t('shopDetail.shopDetails')} <Icon name="arrow" size={16} />
        </button>
      </div>
      <div style={{ margin: '14px 0' }}>
        <button
          type="button"
          className="primary wide"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '12px',
            borderRadius: '11px',
          }}
          onClick={() => {
            setCalcShop(activeShop);
            setModal('Distance Calculator');
          }}
        >
          <Icon name="ruler" size={17} />
          <span>📐 {t('shopDetail.calcRouteBtn', { distance: activeShop.distance ?? '1.0' })}</span>
        </button>
      </div>
      <ShopMap name={activeShop.name} lat={activeShop.lat} lng={activeShop.lng} address={activeShop.address} />
      <SectionHeading title={t('shopDetail.itemsHeading')} sub={t('shopDetail.itemsSub')} />
      {inventory ? (
        <div className="products">
          {inventory.map((item) => {
            const outOfStock = !item.inStock;
            return (
              <article className="product" key={item.id}>
                <button className="product-image" onClick={() => setModal(item.name)}>
                  <img src={resolveProductPhotoSrc(item, 350)} alt={item.name} />
                  <span className="tiny-badge">
                    {outOfStock ? t('shopDetail.outOfStock') : t('shopDetail.leftCount', { count: item.availableQty })}
                  </span>
                </button>
                <small>{item.brand}</small>
                <h3 onClick={() => setModal(item.name)}>{item.name}</h3>
                <p>{item.size}</p>
                <div style={{ display: 'flex', gap: '6px', margin: '6px 0 8px' }}>
                  <button
                    type="button"
                    style={{
                      background: '#f2f6ee',
                      border: '1px solid #d8e5cb',
                      color: '#285e3c',
                      padding: '3px 7px',
                      borderRadius: '4px',
                      fontSize: '9.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                    onClick={() => setQualityModalProduct(item.name)}
                  >
                    🛡️ {t('common.quality')}
                  </button>
                </div>
                <div className="product-bottom">
                  <strong>{formatRupees(item.price)}</strong>
                  <button
                    className="add"
                    data-hsn-conf={item.hsnConf ? 'true' : 'false'}
                    disabled={outOfStock || shopClosed}
                    onClick={() =>
                      !shopClosed &&
                      add(item.name, {
                        id: item.id,
                        shopId: activeShop.id,
                        shopName: activeShop.name,
                        name: item.name,
                        size: item.size,
                        price: item.price,
                        mrpPaise: item.mrpPaise,
                        sellPaise: item.sellPaise,
                        availableQty: item.availableQty,
                        inStock: item.inStock,
                        hsnConf: item.hsnConf,
                        img: item.img,
                        brand: item.brand,
                        category: item.category,
                      })
                    }
                    style={outOfStock || shopClosed ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                  >
                    {shopClosed ? t('shopDetail.closedShort') : outOfStock ? t('shopDetail.outShort') : cart[item.name] ? t('common.added', { count: cart[item.name] }) : t('common.add')}
                    {!outOfStock && !shopClosed && <Icon name="plus" size={14} />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="empty-state">Live inventory is unavailable or still loading.</p>
      )}
    </>
  );
}
