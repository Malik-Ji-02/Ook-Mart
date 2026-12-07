import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { shops as seedShops } from '../../../data/shopDatabase';
import { useAppContext } from '../../../app/AppContext';
import ShopMap from '../../../shared/ShopMap';
import { Icon } from '../../../shared/Icon';
import { photo } from '../../../shared/media';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';

export function CustomerShopDetailPage() {
  const { shopId } = useParams();
  const { shops, selectedShop, setSelectedShop, setModal, setCalcShop } = useAppContext();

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
        <span className="feature-pill">Open now · Closes at 10 pm</span>
        <h1>{selectedShop.name}</h1>
        <p>{selectedShop.tag}</p>
        <p>
          {selectedShop.address} · {selectedShop.distance} km from your live location
        </p>
        <div className="shop-meta">
          <span>★ {selectedShop.rating} (128 reviews)</span>
          <span>{selectedShop.time} min delivery</span>
          <span>Min. order ₹{selectedShop.min}</span>
        </div>
      </div>
      <div className="smart-strip">
        <Icon name="gift" size={26} />
        <div>
          <h3>{selectedShop.offer}</h3>
          <p>Fresh stock updated 5 minutes ago · Delivery and pickup available</p>
        </div>
        <button onClick={() => setModal('Shop information')}>
          Shop details <Icon name="arrow" size={16} />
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
          <span>📐 Calculate Route & Delivery Time ({selectedShop.distance} km)</span>
        </button>
      </div>
      <ShopMap name={selectedShop.name} />
      <SectionHeading title="Shop everyday essentials" sub="Current listed prices. Subject to availability." />
      <ProductCardsGrid />
    </>
  );
}
