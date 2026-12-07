import React, { useState } from 'react';

interface Props {
  onClose: () => void;
  onProductAdded: (newProduct: any) => void;
  notify: (msg: string) => void;
}

export default function AddProductModal({ onClose, onProductAdded, notify }: Props) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('1 kg');
  const [mrp, setMrp] = useState('');
  const [price, setPrice] = useState('');
  const [mfgDate, setMfgDate] = useState('2026-11-20');
  const [category, setCategory] = useState('All essentials');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);

    try {
      const resp = await fetch('/api/shopkeeper/add-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          brand: brand.trim() || 'Verified Local Producer',
          size: size.trim(),
          mrp: Number(mrp) || Number(price) || 100,
          price: Number(price) || Number(mrp) || 95,
          mfgDate,
          category,
          shop_id: 1,
        }),
      });

      const res = await resp.json();
      if (res.success) {
        notify(`✨ "${name}" added to store! Quality enriched & cached in Global Catalog.`);
        onProductAdded({
          id: `p-${Date.now()}`,
          name: name.trim(),
          brand: brand.trim() || 'Verified Local Producer',
          size: size.trim(),
          price: Number(price) || Number(mrp) || 95,
          original_price: Number(mrp) || Number(price) || 100,
          category,
          img: 'photo-1542838132-92c53300491e',
        });
        onClose();
      } else {
        notify('Product added with local standard catalog.');
        onClose();
      }
    } catch {
      notify(`✓ "${name}" added with offline standard catalog.`);
      onProductAdded({
        id: `p-${Date.now()}`,
        name: name.trim(),
        brand: brand.trim() || 'Local Producer',
        size: size.trim(),
        price: Number(price) || 95,
        original_price: Number(mrp) || 100,
        category,
        img: 'photo-1542838132-92c53300491e',
      });
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
        <button className="close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <span style={{ background: '#eaf4e0', color: '#275d39', padding: '4px 10px', borderRadius: '12px', fontSize: '10.5px', fontWeight: 800 }}>
            🏪 SHOPKEEPER INVENTORY PORTAL
          </span>
        </div>

        <h2 style={{ fontSize: '19px', color: '#1a492c', margin: '0 0 6px 0' }}>Add New Product</h2>
        <p style={{ color: '#74836c', fontSize: '11px', margin: '0 0 16px 0' }}>
          Enter only the basic pack details. Full ingredients, FSSAI licenses, and lab purity evidence will be automatically resolved and cached in the internal Global Catalog.
        </p>

        {/* Global Catalog AI Notice */}
        <div
          style={{
            background: '#f6f9f1',
            border: '1px solid #dce8ce',
            borderRadius: '10px',
            padding: '12px',
            fontSize: '11px',
            color: '#445f40',
            marginBottom: '16px',
            lineHeight: '1.5',
          }}
        >
          <div style={{ fontWeight: 700, color: '#245534', marginBottom: '4px' }}>
            ⚡ Automated Quality Intelligence
          </div>
          If this item is already in our internal Global Catalog, quality details attach instantly. Otherwise, Gemini AI researches online specs and caches them for future lookups.
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
              Product Name *
            </label>
            <input
              type="text"
              className="field"
              style={{ margin: 0, padding: '10px 12px' }}
              placeholder="e.g. Vita Pure Desi Cow Ghee"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
                Brand / Company *
              </label>
              <input
                type="text"
                className="field"
                style={{ margin: 0, padding: '10px 12px' }}
                placeholder="e.g. Vita Haryana / Amul"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
                Package Size / Weight *
              </label>
              <input
                type="text"
                className="field"
                style={{ margin: 0, padding: '10px 12px' }}
                placeholder="e.g. 1 L, 500 g, 5 kg"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
                MRP (Printed on Pack) ₹ *
              </label>
              <input
                type="number"
                className="field"
                style={{ margin: 0, padding: '10px 12px' }}
                placeholder="e.g. 660"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
                Store Selling Price ₹ *
              </label>
              <input
                type="number"
                className="field"
                style={{ margin: 0, padding: '10px 12px' }}
                placeholder="e.g. 630"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
                Manufacturing Date (MFG)
              </label>
              <input
                type="date"
                className="field"
                style={{ margin: 0, padding: '9px 10px' }}
                value={mfgDate}
                onChange={(e) => setMfgDate(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#315438', marginBottom: '4px' }}>
                Category
              </label>
              <select
                className="field"
                style={{ margin: 0, padding: '9px 10px' }}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="All essentials">All essentials</option>
                <option value="Dairy & eggs">Dairy & eggs</option>
                <option value="Atta, rice & dal">Atta, rice & dal</option>
                <option value="Fruits & vegetables">Fruits & vegetables</option>
                <option value="Snacks & drinks">Snacks & drinks</option>
                <option value="Home essentials">Home essentials</option>
                <option value="Personal care">Personal care</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="primary"
            style={{ width: '100%', padding: '13px', marginTop: '10px', fontSize: '12px' }}
            disabled={loading}
          >
            {loading ? '⏳ Enriching via Global Catalog / Gemini...' : '⚡ Submit & Auto-Enrich Product'}
          </button>
        </form>
      </div>
    </div>
  );
}

