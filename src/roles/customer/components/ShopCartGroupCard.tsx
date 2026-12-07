import type { Product, Shop } from '../../../data/shopDatabase';

export interface ShopCartGroup {
  shop: Shop;
  items: {
    product: Product;
    qty: number;
    lineTotal: number;
  }[];
  subtotal: number;
}

export function ShopCartGroupCard({
  group,
  onUpdateQty,
}: {
  group: ShopCartGroup;
  onUpdateQty: (productName: string, delta: number) => void;
}) {
  const minReq = group.shop.min || 199;
  const diff = minReq - group.subtotal;

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1.5px solid #dce5cf',
        borderRadius: '14px',
        padding: '20px',
        boxShadow: '0 2px 10px rgba(36, 75, 45, 0.04)',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '14px',
        }}
      >
        <div>
          <strong style={{ fontSize: '15px', color: '#1a492b' }}>{group.shop.name}</strong>
          <div style={{ fontSize: '11px', color: '#7a8972', marginTop: '2px' }}>
            {group.shop.distance || '0.8'} km away · {group.shop.time} mins
          </div>
        </div>
        <span
          style={{
            background: '#edf4e7',
            color: '#285e3c',
            padding: '4px 10px',
            borderRadius: '6px',
            fontSize: '11px',
            fontWeight: 750,
          }}
        >
          Subtotal: ₹{group.subtotal}
        </span>
      </div>

      {diff > 0 ? (
        <div
          style={{
            background: '#fff9eb',
            border: '1px solid #fae8c3',
            borderRadius: '7px',
            padding: '8px 12px',
            fontSize: '11px',
            color: '#8f6314',
            marginBottom: '14px',
          }}
        >
          Add <strong>₹{diff}</strong> more for free delivery from this store!
        </div>
      ) : (
        <div
          style={{
            background: '#eff7eb',
            border: '1px solid #d4eac9',
            borderRadius: '7px',
            padding: '8px 12px',
            fontSize: '11px',
            color: '#2b653c',
            marginBottom: '14px',
            fontWeight: 600,
          }}
        >
          ✓ Free neighbourhood delivery unlocked for {group.shop.name}!
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {group.items.map((it) => (
          <div
            key={it.product.name}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid #edf1e6',
              paddingBottom: '10px',
              gap: '12px',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#244d32' }}>{it.product.name}</div>
              <div style={{ fontSize: '11px', color: '#7a8873', marginTop: '2px' }}>
                {it.product.size} · ₹{it.product.price} each
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: '#f2f6ee',
                  border: '1px solid #d4e2ca',
                  borderRadius: '20px',
                  padding: '3px',
                  gap: '4px',
                }}
              >
                <button
                  type="button"
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    border: '1px solid #c7d8bd',
                    background: '#ffffff',
                    color: '#285e3c',
                    fontWeight: 800,
                    fontSize: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    lineHeight: 1,
                    padding: 0,
                  }}
                  onClick={() => onUpdateQty(it.product.name, -1)}
                  aria-label={`Decrease ${it.product.name}`}
                >
                  −
                </button>
                <strong style={{ fontSize: '13px', minWidth: '22px', textAlign: 'center', color: '#1a492c' }}>
                  {it.qty}
                </strong>
                <button
                  type="button"
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    border: '1px solid #c7d8bd',
                    background: '#ffffff',
                    color: '#285e3c',
                    fontWeight: 800,
                    fontSize: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    lineHeight: 1,
                    padding: 0,
                  }}
                  onClick={() => onUpdateQty(it.product.name, 1)}
                  aria-label={`Increase ${it.product.name}`}
                >
                  +
                </button>
              </div>
              <strong style={{ fontSize: '13.5px', color: '#1e4b2d', minWidth: '55px', textAlign: 'right' }}>
                ₹{it.lineTotal}
              </strong>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
