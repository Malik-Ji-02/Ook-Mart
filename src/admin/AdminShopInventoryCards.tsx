import { useMemo, useState } from 'react';
import { formatInr } from './adminApi';

interface InventoryRow {
  id: string;
  item_name?: string | null;
  brand?: string | null;
  pack_qty?: string | null;
  pack_unit?: string | null;
  photo_url?: string | null;
  sell_paise: number;
  mrp_paise: number;
  stock_qty: number;
  resv_qty: number;
  low_thresh?: number;
  is_active: number | boolean;
  hsn_conf?: number | boolean;
}

interface Summary {
  total: number;
  active: number;
  inactive: number;
  lowStock: number;
  outOfStock: number;
}

type FilterMode = 'all' | 'active' | 'inactive' | 'low_stock' | 'out_of_stock';

export function AdminShopInventoryCards({ items, summary }: { items: InventoryRow[]; summary?: Summary }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [page, setPage] = useState(1);
  const perPage = 24;

  const computedSummary = useMemo<Summary>(() => {
    if (summary) return summary;
    let active = 0;
    let inactive = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const it of items) {
      const isAct = it.is_active === true || Number(it.is_active) === 1;
      const avail = Number(it.stock_qty || 0) - Number(it.resv_qty || 0);
      const thresh = Number(it.low_thresh ?? 3);
      if (isAct) active += 1;
      else inactive += 1;
      if (avail <= 0) outOfStock += 1;
      else if (avail <= thresh) lowStock += 1;
    }
    return { total: items.length, active, inactive, lowStock, outOfStock };
  }, [items, summary]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      const isAct = it.is_active === true || Number(it.is_active) === 1;
      const avail = Number(it.stock_qty || 0) - Number(it.resv_qty || 0);
      const thresh = Number(it.low_thresh ?? 3);
      if (filter === 'active' && !isAct) return false;
      if (filter === 'inactive' && isAct) return false;
      if (filter === 'out_of_stock' && avail > 0) return false;
      if (filter === 'low_stock' && (avail <= 0 || avail > thresh)) return false;
      if (!q) return true;
      return `${it.brand || ''} ${it.item_name || ''}`.toLowerCase().includes(q);
    });
  }, [items, search, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  return (
    <div style={{ marginTop: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
        <h3 style={{ margin: 0 }} data-testid="admin-shop-inv-summary">
          Inventory ({computedSummary.total}) · Active {computedSummary.active} · Inactive {computedSummary.inactive} · Low {computedSummary.lowStock} · Out {computedSummary.outOfStock}
        </h3>
      </div>

      <div className="adm-toolbar" style={{ marginBottom: '10px' }}>
        <input
          className="adm-input"
          placeholder="Search shop inventory…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
        {([
          ['all', 'All'],
          ['active', 'Active'],
          ['inactive', 'Inactive'],
          ['low_stock', 'Low stock'],
          ['out_of_stock', 'Out of stock'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`adm-btn ${filter === key ? '' : 'outline'}`}
            onClick={() => { setFilter(key); setPage(1); }}
          >
            {label}
          </button>
        ))}
      </div>

      {pageItems.length === 0 ? (
        <p style={{ fontSize: '12.5px', color: '#5c6e5e' }}>No inventory items match this filter.</p>
      ) : (
        <div
          data-testid="admin-shop-inv-grid"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '10px' }}
        >
          {pageItems.map((it) => {
            const isAct = it.is_active === true || Number(it.is_active) === 1;
            const avail = Number(it.stock_qty || 0) - Number(it.resv_qty || 0);
            const thresh = Number(it.low_thresh ?? 3);
            const isHsn = it.hsn_conf === true || Number(it.hsn_conf) === 1;
            const pack = [it.pack_qty, it.pack_unit].filter(Boolean).join(' ') || 'Not provided';
            return (
              <div
                key={it.id}
                style={{ border: '1px solid #d5e0d5', borderRadius: '10px', padding: '10px', background: '#fafcfa', display: 'grid', gap: '6px' }}
              >
                <div style={{ height: '72px', borderRadius: '6px', background: '#eaf1ea', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', fontSize: '11px', color: '#5c6e5e' }}>
                  {it.photo_url ? <img src={it.photo_url} alt={it.item_name || 'Product'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : 'No photo'}
                </div>
                <strong style={{ fontSize: '13px', color: '#143620' }}>{it.item_name || 'Unnamed item'}</strong>
                <div style={{ fontSize: '11.5px', color: '#5c6e5e' }}>
                  {it.brand || 'Not provided'} · {pack}
                </div>
                <div style={{ fontSize: '12px' }}>
                  <strong>{formatInr(it.sell_paise)}</strong> <small style={{ color: '#6b7a62' }}>MRP {formatInr(it.mrp_paise)}</small>
                </div>
                <div style={{ fontSize: '11.5px' }}>Stock: <strong>{avail}</strong> (Total {it.stock_qty})</div>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  <span className={`adm-badge ${isAct ? '' : 'bad'}`}>{isAct ? 'Active' : 'Inactive'}</span>
                  {avail <= 0 ? (
                    <span className="adm-badge bad">Out of stock</span>
                  ) : avail <= thresh ? (
                    <span className="adm-badge warn">Low stock</span>
                  ) : null}
                  {isHsn && <span className="adm-badge">Tax confirmed</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="adm-toolbar" style={{ marginTop: '10px' }}>
          <button type="button" className="adm-btn outline" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
          <span>Page {safePage} / {totalPages}</span>
          <button type="button" className="adm-btn outline" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
