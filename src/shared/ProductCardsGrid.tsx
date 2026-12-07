import { useAppContext } from '../app/AppContext';
import { Icon } from './Icon';
import { photo } from './media';

export function ProductCardsGrid({ limit }: { limit?: number }) {
  const { products, search, setModal, setQualityModalProduct, add, cart } = useAppContext();
  const filtered = products.filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()));
  const displayed = limit ? filtered.slice(0, limit) : filtered;
  return (
    <div className="products">
      {displayed.map((p) => (
        <article className="product" key={p.name}>
          <button
            className="product-image"
            onClick={() => {
              setModal(p.name);
            }}
          >
            <img src={photo(p.img, 350)} alt={p.name} />
            <span className="tiny-badge">In stock</span>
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
              🛡️ Quality
            </button>
          </div>
          <div className="product-bottom">
            <strong>₹{p.price}</strong>
            <button className="add" onClick={() => add(p.name)}>
              {cart[p.name] ? `${cart[p.name]} added` : 'ADD'}
              <Icon name="plus" size={14} />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
