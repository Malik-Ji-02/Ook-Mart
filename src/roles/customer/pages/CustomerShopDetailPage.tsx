import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { shops as seedShops } from '../../../data/shopDatabase';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import ShopMap from '../../../shared/ShopMap';
import { Icon } from '../../../shared/Icon';
import { photo } from '../../../shared/media';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';

export function CustomerShopDetailPage() {
  const { shopId } = useParams();
  const { shops, selectedShop, setSelectedShop, setModal, setCalcShop } = useAppContext();
  const { t, formatRupees } = useI18n();

  useEffect(() => {
    if (shopId) {
      const seedMatch = seedShops.find((s) => s.id === shopId);
      const found = shops.find((s) => s.id === shopId || (seedMatch && s.name === seedMatch.name));
      if (found && found.id !== selectedShop?.id) {
        setSelectedShop(found);
      }
    }
  }, [shopId, shops]);

  return (
    <>
      <div
        className="shop-detail-hero"
        style={{
          backgroundImage: `linear-gradient(90deg,rgba(15,49,35,.92),rgba(15,49,35,.25)),url(${photo(selectedShop.img, 1400)})`,
        }}
      >
        <span className="feature-pill">{t('shopDetail.pill')}</span>
        <h1>{selectedShop.name}</h1>
        <p>{selectedShop.tag}</p>
        <p>
          {selectedShop.address} · {t('shopDetail.distanceFromLive', { distance: selectedShop.distance ?? '1.0' })}
        </p>
        <div className="shop-meta">
          <span>★ {selectedShop.rating} ({t('shopDetail.reviews')})</span>
          <span>{t('shopDetail.deliveryTime', { time: selectedShop.time })}</span>
          <span>{t('shopDetail.minOrder', { min: formatRupees(selectedShop.min) })}</span>
        </div>
      </div>
      <div className="smart-strip">
        <Icon name="gift" size={26} />
        <div>
          <h3>{selectedShop.offer}</h3>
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
            setCalcShop(selectedShop);
            setModal('Distance Calculator');
          }}
        >
          <Icon name="ruler" size={17} />
          <span>📐 {t('shopDetail.calcRouteBtn', { distance: selectedShop.distance ?? '1.0' })}</span>
        </button>
      </div>
      <ShopMap name={selectedShop.name} />
      <SectionHeading title={t('shopDetail.itemsHeading')} sub={t('shopDetail.itemsSub')} />
      <ProductCardsGrid />
    </>
  );
}
