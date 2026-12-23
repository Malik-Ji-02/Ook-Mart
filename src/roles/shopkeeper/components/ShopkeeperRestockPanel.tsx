import { useEffect, useState } from 'react';
import {
  fetchShopRestockSuggestionsApi,
  type ShopRestockItemDto,
} from '../../../data/intelligenceApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  realtimeTick: number;
  onOneTapWholesale: (wsShopId: string, invItemId: string, qty: number) => void;
}

export function ShopkeeperRestockPanel({ realtimeTick, onOneTapWholesale }: Props) {
  const { t, formatPaise } = useI18n();
  const [items, setItems] = useState<ShopRestockItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchShopRestockSuggestionsApi()
      .then((res) => {
        setItems(res.items || []);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to compute restock suggestions.'))
      .finally(() => setLoading(false));
  }, [realtimeTick]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }} data-testid="shopkeeper-restock-panel">
      <div>
        <h3 style={{ margin: 0, fontSize: '16px', color: '#174026' }}>{t('restock.title')}</h3>
        <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#5c6f58' }}>
          Computed from the last 28 days of paid bills plus 20% safety stock, paired with approved B2B wholesale offers.
        </p>
      </div>

      {loading && <div style={{ fontSize: '12.5px', color: '#5d7156' }}>Computing restock velocity…</div>}
      {error && <div style={{ fontSize: '12.5px', color: '#9c3624' }}>{error}</div>}

      {!loading && items.length === 0 && (
        <div style={{ background: '#ffffff', border: '1px solid #dce5cf', borderRadius: '12px', padding: '14px', fontSize: '12.5px', color: '#5e7057' }}>
          No active SKUs in inventory yet.
        </div>
      )}

      {items.map((item) => (
        <div
          key={item.invItemId}
          data-testid={`restock-card-${item.invItemId}`}
          style={{
            background: '#ffffff',
            border: item.status === 'reorder' ? '1.5px solid #d1854b' : '1px solid #dce5cf',
            borderRadius: '12px',
            padding: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <div>
              <strong style={{ fontSize: '13.5px', color: '#174026' }}>{item.itemName}</strong>{' '}
              <small style={{ color: '#6b7d64' }}>· {item.brandName}</small>
              <div style={{ fontSize: '11.5px', color: '#556850', marginTop: '3px' }}>
                Stock: <strong>{item.availableQty}</strong> (low threshold {item.lowThresh})
                {item.status === 'not_enough_data' ? (
                  <span style={{ marginLeft: '8px', color: '#796c45' }}>· {t('restock.thinData')} ({item.paidBillCount28d} paid bills)</span>
                ) : (
                  <span style={{ marginLeft: '8px' }}>
                    · {item.dailySalesRate}/day · ~{item.daysOfStockLeft}d left · Suggested reorder: <strong>{item.suggestedReorderQty}</strong>
                  </span>
                )}
              </div>
            </div>
            <span
              style={{
                padding: '3px 9px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 700,
                background: item.status === 'reorder' ? '#fff0e4' : item.status === 'ok' ? '#e7f4e4' : '#f2f3ee',
                color: item.status === 'reorder' ? '#9c4319' : item.status === 'ok' ? '#1f5e34' : '#656d5f',
              }}
            >
              {item.status === 'reorder' ? 'Reorder Recommended' : item.status === 'ok' ? 'Healthy Stock' : 'Insufficient History'}
            </span>
          </div>

          {item.wholesaleOffers.length > 0 && (
            <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid #eef2e7', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {item.wholesaleOffers.map((offer) => (
                <div
                  key={offer.invItemId}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f7faf3', padding: '6px 10px', borderRadius: '8px', fontSize: '11.5px' }}
                >
                  <span>
                    <strong>{offer.wsName}</strong> · {formatPaise(offer.unitPaise)} ({offer.priceInclTax ? 'incl' : '+'} GST) · {offer.availableQty} avail
                  </span>
                  <button
                    type="button"
                    className="primary"
                    data-testid={`one-tap-ws-${offer.invItemId}`}
                    style={{ padding: '4px 10px', fontSize: '11px' }}
                    onClick={() => onOneTapWholesale(offer.wsShopId, offer.invItemId, item.suggestedReorderQty || 5)}
                  >
                    {t('restock.oneTapWsBtn')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
