import { useAppContext } from '../../../app/AppContext';
import { Icon } from '../../../shared/Icon';
import { categories, photo } from '../../../shared/media';
import { SectionHeading } from '../../../shared/SectionHeading';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';
import { ShopCardsGrid } from '../components/ShopCardsGrid';

export function CustomerDiscoverPage() {
  const {
    page,
    delivery,
    setDelivery,
    add,
    notify,
    go,
    setModal,
    category,
    setCategory,
    shops,
    shopFilter,
    setShopFilter,
    products,
    setSearch,
  } = useAppContext();

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {page === 'Discover' ? 'Good morning, Ananya' : 'Discover your neighbourhood'}
            <span className="greeting-sun">
              <Icon name="sun" size={25} />
            </span>
          </h1>
          <p>Your favourite local shops. A smarter way to shop.</p>
        </div>
        <div className="segmented">
          <button className={delivery === 'Delivery' ? 'selected' : ''} onClick={() => setDelivery('Delivery')}>
            <Icon name="truck" size={16} />
            Delivery
          </button>
          <button className={delivery === 'Visit store' ? 'selected' : ''} onClick={() => setDelivery('Visit store')}>
            <Icon name="shop" size={16} />
            Visit store
          </button>
        </div>
      </div>

      {page === 'Discover' && (
        <>
          {/* MOCK: replaced in WP-10 (real pantry depletion alert from forecasting API) */}
          <div
            style={{
              background: '#ffffff',
              border: '1.5px solid #dce8ce',
              borderRadius: '12px',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '18px',
              boxShadow: '0 2px 8px rgba(36,75,45,0.04)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '20px' }}>⏳</span>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#1c4a2e' }}>
                  Household Pantry Alert: Vita Full Cream Milk runs out tomorrow
                </div>
                <div style={{ fontSize: '10.5px', color: '#76856c' }}>
                  Estimated based on your family pace · In stock at Verma Kirana
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="primary"
                style={{ padding: '6px 12px', fontSize: '10.5px' }}
                onClick={() => {
                  add('Vita Full Cream Milk');
                  notify('Added Vita Milk to basket!');
                  go('Cart');
                }}
              >
                ⚡ 1-Tap Reorder (₹33)
              </button>
              <button className="outline" style={{ padding: '6px 12px', fontSize: '10.5px' }} onClick={() => setModal('Customer QR')}>
                📱 In-Store QR Pass
              </button>
            </div>
          </div>

          <section className="hero">
            <div className="hero-content">
              <span className="hero-kicker">
                <span />
                GOOD FOR YOU. GREAT FOR YOUR NEIGHBOURHOOD.
              </span>
              <h2>
                A little more local.
                <br />
                A lot more <em>caring.</em>
              </h2>
              <p>
                Fresh essentials, familiar faces, and better value.
                <br />
                Discover the best of your neighbourhood, all in one place with Ook Mart.
              </p>
              <button onClick={() => go('Nearby shops')}>
                Explore nearby shops
                <Icon name="arrow" size={17} />
              </button>
              <div className="hero-proof">
                <span className="mini-avatars">
                  <b>RK</b>
                  <b>PS</b>
                  <b>AM</b>
                </span>
                <span>
                  Join <strong>2,400+</strong> neighbours shopping local
                </span>
              </div>
            </div>
            <div className="hero-photo" />
            <div className="photo-note">
              <span className="note-icon">
                <Icon name="leaf" size={21} />
              </span>
              <div>
                <strong>Fresh from your neighbourhood</strong>
                <small>Not a warehouse miles away.</small>
              </div>
            </div>
            <span className="hero-pagination">
              <b />
              <i />
              <i />
            </span>
          </section>

          <section className="smart-strip">
            <div className="smart-strip-main">
              <span className="spark-box">
                <img src="/ook-mart-logo.svg" alt="Ook Mart logo" className="smart-strip-mascot" />
              </span>
              <div className="smart-strip-copy">
                <div className="smart-strip-header">
                  <h3>Your list. The best local deal.</h3>
                  <span className="smart-strip-badge">SMART CART AI</span>
                </div>
                <p>Compare your entire shopping list across nearby shops. Save money, not just time.</p>
              </div>
            </div>
            <div className="smart-strip-action">
              <button onClick={() => go('Smart Cart AI')} className="btn-smart-cart">
                <img src="/ook-mart-logo.svg" alt="" className="btn-mascot-inline" />
                <span>Build my smart cart</span>
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </section>

          <section className="category-section">
            <SectionHeading title="What’s on your list?" sub="Everyday essentials, just around the corner." />
            <div className="categories">
              {categories.map(([name, img]) => (
                <button
                  className={category === name ? 'category chosen' : 'category'}
                  key={name}
                  onClick={() => {
                    setCategory(name);
                    if (name !== 'All essentials') go('Search');
                  }}
                >
                  <div>
                    <img src={photo(img, 250)} alt="" />
                  </div>
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <section className="nearby">
        <SectionHeading
          title="Good shops. Great neighbours."
          sub="Trusted local shops, ready to serve you."
          action={page === 'Discover' ? 'View all shops' : undefined}
          fn={() => go('Nearby shops')}
        />
        <div className="filter-row">
          <div className="filter-buttons">
            {['All shops', 'Free delivery', 'Top rated', 'Open now'].map((f, i) => (
              <button key={f} onClick={() => setShopFilter(f)} className={shopFilter === f ? 'selected' : ''}>
                {i === 0 && <Icon name="shop" size={14} />} {f}
                {i === 2 && ' 4.7+'}
              </button>
            ))}
          </div>
          <span className="shop-count">
            <span />
            {page === 'Discover' ? `Showing 2 of ${shops.length} shops` : `${shops.length} shops near you`}
          </span>
        </div>
        <ShopCardsGrid limit={page === 'Discover' ? 2 : undefined} />
        {page === 'Discover' && (
          <div className="show-more-row">
            <button className="btn-show-all-shops" onClick={() => go('Nearby shops')}>
              <Icon name="shop" size={17} />
              <span>Show all {shops.length} shops nearby</span>
              <Icon name="arrow" size={16} />
            </button>
          </div>
        )}
      </section>

      {page === 'Discover' && (
        <>
          <section className="lower-grid">
            {/* MOCK: replaced in WP-5 (live per-shop loyalty summary) */}
            <div className="reward-banner">
              <span className="reward-symbol">
                <Icon name="gift" size={34} />
              </span>
              <div>
                <span className="eyebrow">A LITTLE THANK YOU FOR SHOPPING LOCAL</span>
                <h3>Your neighbourhood gives back.</h3>
                <p>
                  You’ve earned <strong>240 Ook Points.</strong> There’s more in store.
                </p>
                <button onClick={() => go('Rewards & loyalty')}>
                  Explore your rewards <Icon name="arrow" size={15} />
                </button>
              </div>
              <span className="points-art">
                240<small>OOK POINTS</small>
              </span>
            </div>
            <div className="list-banner">
              <Icon name="list" size={29} />
              <div>
                <h3>Forgot something? Not anymore.</h3>
                <p>Make a list. Leave the remembering to us.</p>
                <button onClick={() => go('Shopping lists')}>
                  Create a shopping list <Icon name="arrow" size={15} />
                </button>
              </div>
            </div>
          </section>
          <section className="home-products-section">
            <SectionHeading
              title="Your everyday favourites"
              sub="A little less searching. A little more living."
              action="Explore all products"
              fn={() => go('Search')}
            />
            <ProductCardsGrid limit={10} />
            <div className="show-more-row">
              <button
                className="btn-find-more-products"
                onClick={() => {
                  setSearch('');
                  setCategory('All essentials');
                  go('Search');
                }}
              >
                <Icon name="bag" size={17} />
                <span>Find more products ({products.length > 10 ? products.length - 10 : '+'} more essentials)</span>
                <Icon name="arrow" size={16} />
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}
