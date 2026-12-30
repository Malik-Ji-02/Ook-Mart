import { useAppContext } from '../app/AppContext';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from './Icon';
import { resolveProductPhotoSrc } from './media';

export function ProductCardsGrid({ limit }: { limit?: number }) {
  const { products, search, setModal, setQualityModalProduct, add, cart } = useAppContext();
  const { t, formatRupees } = useI18n();
  const filtered = products.filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()));
  const displayed = limit ? filtered.slice(0, limit) : filtered;
  return (
    <div className="products">
      {displayed.length === 0 && (
        <p className="empty-state">{filtered.length === 0 ? 'No live products are available right now.' : 'No products match your search.'}</p>
      )}
      {displayed.map((p) => (
        <article className="product" key={p.id || p.name}>
          <button
            className="product-image"
            onClick={() => {
              setModal(p.name);
            }}
          >
            <img src={resolveProductPhotoSrc(p, 350)} alt={p.name} />
            {p.inStock !== undefined && <span className="tiny-badge">{p.inStock ? t('common.inStock') : 'Out of stock'}</span>}
          </button>
          <small>{p.brand}</small>
          <h3 onClick={() => setModal(p.name)}>{p.name}</h3>
          <p>{p.size}</p>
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
              onClick={() => setQualityModalProduct(p.name)}
            >
              🛡️ {t('common.quality')}
            </button>
          </div>
          <div className="product-bottom">
            <strong>{formatRupees(p.price)}</strong>
            <button className="add" disabled={p.inStock === false} onClick={() => add(p.name, p)}>
              {cart[p.name] ? t('common.added', { count: cart[p.name] }) : t('common.add')}
              <Icon name="plus" size={14} />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
