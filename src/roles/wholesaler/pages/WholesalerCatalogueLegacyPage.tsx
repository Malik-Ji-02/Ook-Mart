import { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { fetchWholesalerDashboardApi, updateWholesalerSettingsApi, type WholesalerDashboardDto } from '../../../data/wholesaleApi';
import { useI18n } from '../../../i18n/I18nContext';
import { useLiveResource } from '../../../shared/useLiveResource';

export function WholesalerCatalogueLegacyPage() {
  const { notify, realtimeTick, isAuthenticated } = useAppContext();
  const { formatRupees } = useI18n();
  const [data, setData] = useState<WholesalerDashboardDto | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await fetchWholesalerDashboardApi());
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, realtimeTick]);

  useLiveResource(load, [realtimeTick, isAuthenticated]);

  if (!data) return <div className="card">Loading wholesale catalogue…</div>;

  return (
    <div data-testid="wholesaler-catalogue-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">WHOLESALE CATALOGUE</div>
          <h1>{data.shop.storeName}</h1>
          <p>{data.inventory.length} wholesale bulk SKUs</p>
        </div>
        <button
          type="button"
          className="outline"
          onClick={async () => {
            await updateWholesalerSettingsApi({ wsPriceInclTax: !data.shop.wsPriceInclTax });
            notify(data.shop.wsPriceInclTax ? 'Switched to GST-exclusive pricing' : 'Switched to GST-inclusive pricing');
            await load();
          }}
        >
          Pricing: {data.shop.wsPriceInclTax ? 'Tax-Inclusive' : 'Tax-Exclusive'}
        </button>
      </div>

      <div className="products">
        {data.inventory.map((item) => (
          <article className="product" key={item.id}>
            <small>{item.brandName}</small>
            <h3>{item.itemName}</h3>
            <p>{item.packLabel} · Stock: {item.availableQty}</p>
            <div className="product-bottom">
              <strong>{formatRupees(item.unitPaise / 100)}</strong>
              <span className="pill">GST {item.gstBps / 100}%</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
