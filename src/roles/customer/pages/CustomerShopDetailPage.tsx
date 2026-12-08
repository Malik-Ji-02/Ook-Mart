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
import { photo } from '../../../shared/media';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CustomerShopDetailPage() {
  const { shopId } = useParams();
  const { shops, selectedShop, setSelectedShop, setModal, setCalcShop, add, cart, realtimeTick, setQualityModalProduct } = useAppContext();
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

  const activeShop = liveShop?.id === selectedShop?.id ? liveShop : selectedShop;

  useEffect(() => {
    if (!selectedShop?.id || !UUID_RE.test(selectedShop.id)) {
      setInventory(null);
      setLiveShop(null);
      return;
    }
    let cancelled = false;
    fetchPublicShopDetailApi(selectedShop.id, selectedShop.lat, selectedShop.lng)
      .then((res) => {
        if (!cancelled && res) {
          setLiveShop(res.shop);
          setInventory(res.inventory);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedShop?.id, realtimeTick]);

  const statusPill = activeShop.isOpen === false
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
          {activeShop.address} · {t('shopDetail.distanceFromLive', { distance: activeShop.distance ?? '1.0' })}
        </p>
        <div className="shop-meta">
          <span>★ {activeShop.rating} ({t('shopDetail.reviews')})</span>
          <span>{activeShop.isOpen === false ? t('shopDetail.closedShort') : activeShop.isDelivNow === false ? t('shopDetail.pickupShort') : t('shopDetail.delivMins', { mins: activeShop.time })}</span>
          <span>{t('shopDetail.minOrder', { min: formatRupees(activeShop.min) })}</span>
        </div>
      </div>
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
      <ShopMap name={activeShop.name} />
      <SectionHeading title={t('shopDetail.itemsHeading')} sub={t('shopDetail.itemsSub')} />
      {inventory ? (
        <div className="products">
          {inventory.map((item) => {
            const outOfStock = !item.inStock;
            return (
              <article className="product" key={item.id}>
                <button className="product-image" onClick={() => setModal(item.name)}>
                  <img src={photo(item.img, 350)} alt={item.name} />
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
                    disabled={outOfStock}
                    onClick={() => add(item.name)}
                    style={outOfStock ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                  >
                    {outOfStock ? t('shopDetail.outShort') : cart[item.name] ? t('common.added', { count: cart[item.name] }) : t('common.add')}
                    {!outOfStock && <Icon name="plus" size={14} />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <ProductCardsGrid />
      )}
    </>
  );
}
