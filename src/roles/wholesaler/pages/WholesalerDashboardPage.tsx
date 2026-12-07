import { useAppContext } from '../../../app/AppContext';
import { Icon } from '../../../shared/Icon';
import { ProductCardsGrid } from '../../../shared/ProductCardsGrid';
import { SectionHeading } from '../../../shared/SectionHeading';

export function WholesalerDashboardPage() {
  const { setModal, notify } = useAppContext();

  // MOCK: replaced in WP-9 (B2B wholesale metrics and restock requests from backend)
  const metrics: Array<[string, string, string]> = [
    ['B2B Volume today', '₹1,42,800', '18.4% from last week'],
    ['Retailer orders', '18', '4 ready for truck dispatch'],
    ['Bulk inventory', '850 sacks', 'Wheat, Rice & Oil in stock'],
    ['Partner Stores', '34 shops', 'Active Panipat accounts'],
  ];

  // MOCK: replaced in WP-9
  const restockRequests: Array<[string, string, string]> = [
    ['Sharma General Store', '10x 50kg Atta, 5x 15L Oil', '₹42,500'],
    ['Sri Balaji Stores', '20x 25kg Basmati Rice', '₹38,200'],
    ['Aggarwal Daily Needs', '15x Sugar Quintal Bags', '₹62,100'],
  ];

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">OOK MART B2B WHOLESALE</div>
          <h1>Wholesale Supply & Bulk Trading</h1>
          <p>Welcome back, Bharat ji. Bharat Wholesale Traders, Panipat Hub.</p>
        </div>
        <button className="primary" onClick={() => setModal('Add product')}>
          Add bulk SKU <Icon name="plus" size={17} />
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
      <SectionHeading
        title="Pending wholesale restock requests"
        sub="Retail stores requesting bulk supply"
      />
      <div className="data-table">
        <div className="table-row table-head">
          <span>Retail Shop</span>
          <span>Bulk Items</span>
          <span>Invoice Amount</span>
          <span>Action</span>
        </div>
        {restockRequests.map(([shop, items, amt]) => (
          <div className="table-row" key={shop}>
            <span>
              <strong>{shop}</strong>
              <small>{items}</small>
            </span>
            <span>{items}</span>
            <span><strong>{amt}</strong></span>
            <button
              className="text-button"
              onClick={() => notify(`GST invoice generated for ${shop}`)}
            >
              Dispatch & Bill <Icon name="check" size={15} />
            </button>
          </div>
        ))}
      </div>
      <SectionHeading
        title="Wholesale Bulk Catalogue"
        sub="Standard sack & case wholesale rates for merchants"
      />
      <ProductCardsGrid />
    </>
  );
}
