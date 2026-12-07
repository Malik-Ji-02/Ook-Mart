import { useAppContext } from '../../../app/AppContext';
import { Icon } from '../../../shared/Icon';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';
import { SectionHeading } from '../../../shared/SectionHeading';

export function ShopkeeperDashboardPage() {
  const { role, setModal, notify } = useAppContext();

  // MOCK: replaced in WP-5 / WP-7b (live shop metrics and orders from backend)
  const metrics: Array<[string, string, string]> = [
    ['Revenue today', '₹24,580', '12.8% from yesterday'],
    ['Active orders', '28', '8 awaiting fulfilment'],
    ['Products in stock', '342', '12 running low'],
    ['Business customers', '186', '6 new this week'],
  ];

  // MOCK: replaced in WP-7b
  const recentOrders = ['Ananya Sharma', 'Sri Balaji Stores', 'Priya Nair', 'Aarav Patel'];
  const recentAmounts = [845, 12450, 1320, 4580];

  const storeSubtitle =
    role === 'Shopkeeper' || role === 'Retail Shopkeeper'
      ? 'Sharma General Store'
      : role === 'Wholesale Shopkeeper' || role === 'Wholesaler / Distributor'
        ? 'Bharat Wholesale Traders'
        : 'Prakash Foods Pvt. Ltd.';

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">OOK MART FOR BUSINESS</div>
          <h1>Your business, at a glance.</h1>
          <p>Welcome back. Here’s what’s happening at {storeSubtitle}.</p>
        </div>
        <button className="primary" onClick={() => setModal('Add product')}>
          Add product <Icon name="plus" size={17} />
        </button>
      </div>
      <div className="metric-grid">
        {metrics.map(([a, b, c]) => (
          <div className="metric" key={a}>
            <Icon name="chart" />
            <p>{a}</p>
            <h2>{b}</h2>
            <small>{c}</small>
          </div>
        ))}
      </div>
      <SectionHeading title="Recent orders" sub="Manage your latest customer orders" />
      <div className="data-table">
        <div className="table-row table-head">
          <span>Order / Customer</span>
          <span>Amount</span>
          <span>Status</span>
          <span>Action</span>
        </div>
        {recentOrders.map((n, i) => (
          <div className="table-row" key={n}>
            <span>
              <strong>#OOK-{1042 + i}</strong>
              <small>{n}</small>
            </span>
            <span>₹{recentAmounts[i]}</span>
            <span className="status"> {i === 0 ? 'New order' : 'Processing'}</span>
            <button className="text-button" onClick={() => notify('Order marked ready for fulfilment')}>
              Mark ready <Icon name="check" size={15} />
            </button>
          </div>
        ))}
      </div>
      <SectionHeading title="Your product catalogue" sub="Keep your inventory fresh and up to date" />
      <ProductCardsGrid />
    </>
  );
}
