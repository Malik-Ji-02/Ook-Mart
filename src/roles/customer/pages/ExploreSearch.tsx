import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Product, Shop } from '../../../data/shopDatabase';

interface Props {
  products: Product[];
  shops: Shop[];
  cart: Record<string, number>;
  onAddToCart: (product: Product) => void;
  onOpenQualityModal: (productName: string) => void;
  onSelectShop: (shop: Shop) => void;
}

type SortOption =
  | 'Best value'
  | 'Lowest price'
  | 'Highest price'
  | 'Closest shop'
  | 'Most popular'
  | 'Highest rated'
  | 'Biggest discount';

export default function ExploreSearch({
  products,
  shops,
  cart,
  onAddToCart,
  onOpenQualityModal,
  onSelectShop,
}: Props) {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  useEffect(() => { setQuery(params.get('q') || ''); }, [params]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [priceTier, setPriceTier] = useState<'All' | 'Under100' | '100to300' | 'Above300'>('All');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('Best value');

  const categories = ['All', ...Array.from(new Set(products.map((p) => p.category)))];
  const brands = ['All', ...Array.from(new Set(products.map((p) => p.brand)))];

  // Filtering products
  let filteredProducts = products.filter((p) => {
    const matchesQuery =
      !query ||
      p.name.toLowerCase().includes(query.toLowerCase()) ||
      p.brand.toLowerCase().includes(query.toLowerCase()) ||
      p.category.toLowerCase().includes(query.toLowerCase());

    const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesBrand = selectedBrand === 'All' || p.brand === selectedBrand;

    const matchesPrice =
      priceTier === 'All' ||
      (priceTier === 'Under100' && p.price < 100) ||
      (priceTier === '100to300' && p.price >= 100 && p.price <= 300) ||
      (priceTier === 'Above300' && p.price > 300);

    return matchesQuery && matchesCategory && matchesBrand && matchesPrice;
  });

  // Sorting products
  filteredProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === 'Lowest price') return a.price - b.price;
    if (sortBy === 'Highest price') return b.price - a.price;
    if (sortBy === 'Biggest discount') {
      const discA = (a.original_price || a.price) - a.price;
      const discB = (b.original_price || b.price) - b.price;
      return discB - discA;
    }
    return 0; // Default best value
  });

  // Filtered shops
  const filteredShops = shops.filter((s) => {
    if (!query) return true;
    return (
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.address.toLowerCase().includes(query.toLowerCase()) ||
      s.tag.toLowerCase().includes(query.toLowerCase())
    );
  });

  return (
    <div className="explore-search-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">DISCOVERY & FILTERS</span>
          <h1>Explore Essentials & Local Stores</h1>
          <p>Find genuine groceries, search brands, filter by price and verified certifications.</p>
        </div>
      </div>

      {/* Main Search Input */}
      <div style={{ marginBottom: '16px' }}>
        <input
          type="text"
          className="field"
          style={{
            margin: 0,
            padding: '14px 18px',
            fontSize: '13px',
            background: '#ffffff',
            border: '1.5px solid #d8e4cc',
            borderRadius: '10px',
            color: '#1a492b',
          }}
          placeholder="Search products, brands (Vita, Amul, Aashirvaad), categories, or local shops..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filter Matrix Bar */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e1e7d8',
          borderRadius: '12px',
          padding: '16px',
          marginBottom: '22px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          {/* Category Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11px', color: '#68795e', fontWeight: 600 }}>Category:</span>
            <select
              aria-label="Filter by category"
              className="field"
              style={{ margin: 0, width: 'auto' }}
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Brand Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11px', color: '#68795e', fontWeight: 600 }}>Brand:</span>
            <select
              aria-label="Filter by brand"
              className="field"
              style={{ margin: 0, width: 'auto' }}
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
            >
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Price Range */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11px', color: '#68795e', fontWeight: 600 }}>Price:</span>
            <select
              aria-label="Filter by price"
              className="field"
              style={{ margin: 0, width: 'auto' }}
              value={priceTier}
              onChange={(e) => setPriceTier(e.target.value as any)}
            >
              <option value="All">All Prices</option>
              <option value="Under100">Under ₹100</option>
              <option value="100to300">₹100 – ₹300</option>
              <option value="Above300">Above ₹300</option>
            </select>
          </div>

          {/* Sorting */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto' }}>
            <span style={{ fontSize: '11px', color: '#68795e', fontWeight: 600 }}>Sort by:</span>
            <select
              aria-label="Sort products"
              className="field"
              style={{ margin: 0, width: 'auto' }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
            >
              <option value="Best value">Best Value</option>
              <option value="Lowest price">Lowest Price</option>
              <option value="Highest price">Highest Price</option>
              <option value="Biggest discount">Biggest Discount</option>
            </select>
          </div>
        </div>
      </div>

      {/* Matching Shops Row (if searching) */}
      {query && filteredShops.length > 0 && (
        <div style={{ marginBottom: '26px' }}>
          <strong style={{ fontSize: '13px', color: '#254e31', display: 'block', marginBottom: '10px' }}>
            Matching Local Shops ({filteredShops.length})
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
            {filteredShops.map((s) => (
              <div
                key={s.id}
                onClick={() => onSelectShop(s)}
                style={{
                  background: '#ffffff',
                  border: '1px solid #dce5ce',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <strong style={{ fontSize: '12.5px', color: '#1c492c' }}>{s.name}</strong>
                  <div style={{ fontSize: '10.5px', color: '#7b8a74' }}>
                    {s.distance != null ? `${s.distance} km away` : 'Distance unavailable'}{s.rating != null ? ` · ★ ${s.rating}` : ''}
                  </div>
                </div>
                <span className="outline" style={{ padding: '6px 10px', fontSize: '10px' }}>
                  View Shop →
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Products Grid */}
      <div style={{ marginBottom: '30px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <strong style={{ fontSize: '13px', color: '#254e31' }}>
            Products ({filteredProducts.length})
          </strong>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="empty-state">
            <h2>No products match your criteria</h2>
            <p>Try resetting the category, brand, or price filters.</p>
          </div>
        ) : (
          <div className="products">
            {filteredProducts.map((p) => {
              const inCartQty = cart[p.name] || 0;
              return (
                <div className="product" key={p.id || p.name} style={{ display: 'flex', flexDirection: 'column' }}>
                  <div className="product-image">
                    <img src={`https://images.unsplash.com/${p.img}?auto=format&fit=crop&w=400&q=80`} alt={p.name} />
                    {p.original_price && p.original_price > p.price && (
                      <span className="tiny-badge">
                        SAVE ₹{((Math.round(p.original_price * 100) - Math.round(p.price * 100)) / 100).toFixed(2)}
                      </span>
                    )}
                  </div>

                  <small>{p.brand} · {p.size}</small>
                  <h3>{p.name}</h3>

                  <div style={{ display: 'flex', gap: '6px', margin: '8px 0 12px 0' }}>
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
                      }}
                      onClick={() => onOpenQualityModal(p.name)}
                    >
                      Product details
                    </button>
                  </div>

                  <div className="product-bottom" style={{ marginTop: 'auto' }}>
                    <strong>₹{p.price}</strong>
                    <button
                      className="add"
                      disabled={p.inStock === false}
                      onClick={() => onAddToCart(p)}
                      style={{ cursor: 'pointer' }}
                    >
                      {inCartQty > 0 ? `✓ Added (${inCartQty})` : '+ Add'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

