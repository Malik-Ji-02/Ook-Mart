import { useAppContext } from '../../../app/AppContext';
import { Icon } from '../../../shared/Icon';

export function WholesalerProfilePage() {
  const { authName, go, setModal, loginWithRole, notify } = useAppContext();

  // MOCK: replaced in WP-9 (wholesale merchant profile stats & GSTIN loaded from server)
  return (
    <section className="merchant-profile">
      <div className="mp-hero-card">
        <div className="mp-hero-top">
          <span className="mp-avatar">BA</span>
          <div className="mp-identity">
            <div className="mp-title-row">
              <h1>{authName || 'Bharat Aggarwal'}</h1>
              <span className="mp-verified-badge"><Icon name="shield" size={12} /> Business Verified</span>
            </div>
            <p className="mp-sub">
              <span>📦 Bharat Wholesale Traders</span>
            </p>
            <div className="mp-hub-tag">
              <Icon name="pin" size={12} /> GT Road, Panipat · GST: 06BBBBB1111B1Z2
            </div>
          </div>
        </div>
      </div>

      <div className="dp-scorecard">
        <div className="dp-score-item">
          <div className="dp-score-val">₹1,84,000</div>
          <div className="dp-score-lbl">Today's Sales</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">42</div>
          <div className="dp-score-lbl">Active Orders</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">86</div>
          <div className="dp-score-lbl">Products</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val gold"><span>★</span> 4.8</div>
          <div className="dp-score-lbl">Rating</div>
        </div>
      </div>

      <div className="dp-menu-card">
        <button type="button" onClick={() => go('Discover')}>
          <Icon name="chart" size={17} />
          <div>
            <strong>Store Dashboard & Orders</strong>
            <small>Manage inventory, orders and store revenue</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => setModal('Add product')}>
          <Icon name="plus" size={17} />
          <div>
            <strong>Add New Product to Catalogue</strong>
            <small>Upload items, update prices & stock</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => setModal('Switch account')}>
          <Icon name="shop" size={17} />
          <div>
            <strong>Switch Business Role / Account</strong>
            <small>Customer, Shopkeeper, Delivery Partner</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => go('Landing')}>
          <Icon name="home" size={17} />
          <div>
            <strong>Welcome & Login Portal</strong>
            <small>Return to front gateway</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button
          type="button"
          className="dp-logout-btn"
          onClick={() => {
            loginWithRole('customer');
            go('Landing');
            notify('Logged out of merchant account.');
          }}
        >
          <Icon name="logout" size={17} />
          <div>
            <strong>Log out of Store Account</strong>
            <small>End session and return to guest mode</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>
      </div>

      <p className="account-demo">Ook Mart Merchant Portal · Panipat v2.4</p>
    </section>
  );
}
