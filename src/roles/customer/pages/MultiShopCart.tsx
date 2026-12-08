import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createCustomerBillApi,
  listAddressesApi,
  previewBillApi,
  submitCustomerBillApi,
  type BillDocDto,
  type CustomerAddressDto,
  type PreviewBillResult,
} from '../../../data/billingApi';
import type { Product, Shop } from '../../../data/shopDatabase';
import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { CheckoutSummaryCard } from '../components/CheckoutSummaryCard';
import { ShopCartGroupCard, type ShopCartGroup } from '../components/ShopCartGroupCard';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Props {
  cart: Record<string, number>;
  products: Product[];
  shops: Shop[];
  onUpdateQty: (productName: string, delta: number) => void;
  onRemoveProducts: (names: string[]) => void;
  onOrderPlaced: (bill: BillDocDto) => void;
  notify: (msg: string) => void;
  userLocation?: { lat: number; lng: number } | null;
  onBrowseShops?: () => void;
}

export default function MultiShopCart({
  cart,
  products,
  shops,
  onUpdateQty,
  onRemoveProducts,
  onOrderPlaced,
  notify,
  userLocation,
  onBrowseShops,
}: Props) {
  const { authUser, isAuthenticated, cartMeta } = useAppContext();
  const { formatRupees, formatRupeesFromPaise, t } = useI18n();
  const [fulfillment, setFulfillment] = useState<'Delivery' | 'Pickup'>('Delivery');
  const [addresses, setAddresses] = useState<CustomerAddressDto[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [previewsByShop, setPreviewsByShop] = useState<Record<string, PreviewBillResult>>({});
  const [previewErrorsByShop, setPreviewErrorsByShop] = useState<Record<string, string>>({});
  const [submittingShopId, setSubmittingShopId] = useState<string | null>(null);
  const [isPlacingAll, setIsPlacingAll] = useState(false);

  const refreshAddresses = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const list = await listAddressesApi();
      setAddresses(list);
      setSelectedAddressId((prev) => {
        if (prev && list.some((a) => a.id === prev)) return prev;
        return (list.find((a) => a.isDefault) || list[0])?.id ?? null;
      });
    } catch {
      // ignore initial address fetch error if guest
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshAddresses();
  }, [refreshAddresses]);

  const rawGroups = useMemo(() => {
    const fallbackShop = shops[0];
    const groups: { shop: Shop; items: { product: Product; qty: number }[] }[] = [];
    for (const name of Object.keys(cart)) {
      const qty = cart[name] || 0;
      if (qty <= 0) continue;
      const prod = cartMeta[name] || products.find((p) => p.name === name);
      if (!prod) continue;
      const shopObj = (prod.shopId ? shops.find((s) => s.id === prod.shopId) : null) || fallbackShop;
      if (!shopObj) continue;
      let grp = groups.find((g) => g.shop.id === shopObj.id);
      if (!grp) {
        grp = { shop: shopObj, items: [] };
        groups.push(grp);
      }
      grp.items.push({ product: prod, qty });
    }
    return groups;
  }, [cart, cartMeta, products, shops]);

  const getGroupBlocker = useCallback(
    (g: { shop: Shop; items: { product: Product; qty: number }[] }): string | null => {
      if (g.shop.isOpen === false) return t('cart.shopClosedBlock');
      if (fulfillment === 'Delivery' && g.shop.isDelivNow === false) return t('cart.notDeliveringBlock');
      const overStock = g.items.find((it) => typeof it.product.availableQty === 'number' && it.qty > it.product.availableQty);
      if (overStock) {
        return t('cart.stockExceeded', { avail: overStock.product.availableQty ?? 0, name: overStock.product.name });
      }
      if (g.shop.billCat === 'gst') {
        const unconf = g.items.filter((it) => it.product.hsnConf === false).map((it) => it.product.name);
        if (unconf.length > 0) return t('cart.hsnUnconfirmedBlock', { items: unconf.join(', ') });
      }
      if (fulfillment === 'Delivery') {
        const minPaise = (g.shop.min || 199) * 100;
        const rawEstPaise = g.items.reduce(
          (sum, it) => sum + (it.product.sellPaise ?? Math.round(it.product.price * 100)) * it.qty,
          0,
        );
        if (rawEstPaise < minPaise) {
          return t('cart.minOrderShortfall', {
            min: formatRupees(g.shop.min || 199),
            shortfall: formatRupeesFromPaise(minPaise - rawEstPaise),
          });
        }
      }
      return null;
    },
    [fulfillment, formatRupees, formatRupeesFromPaise, t],
  );

  const previewKey = useMemo(
    () =>
      JSON.stringify({
        fulfillment,
        uid: authUser?.id ?? null,
        groups: rawGroups.map((g) => ({
          shopId: g.shop.id,
          blocker: Boolean(getGroupBlocker(g)),
          items: g.items.map((it) => ({ id: it.product.id, qty: it.qty })),
        })),
      }),
    [rawGroups, fulfillment, authUser?.id, getGroupBlocker],
  );

  useEffect(() => {
    let cancelled = false;
    async function loadPreviews() {
      const next: Record<string, PreviewBillResult> = {};
      const nextErrs: Record<string, string> = {};
      for (const g of rawGroups) {
        if (getGroupBlocker(g)) continue;
        if (!UUID_RE.test(g.shop.id) || g.items.some((it) => !UUID_RE.test(it.product.id))) continue;
        try {
          const preview = await previewBillApi({
            shopId: g.shop.id,
            custUserId: authUser?.id ?? null,
            fulfillMode: fulfillment === 'Pickup' ? 'pickup' : 'delivery',
            items: g.items.map((it) => ({ invItemId: it.product.id, qty: it.qty })),
          });
          next[g.shop.id] = preview;
        } catch (err) {
          nextErrs[g.shop.id] = err instanceof Error ? err.message : t('cart.calculating');
        }
      }
      if (!cancelled) {
        setPreviewsByShop(next);
        setPreviewErrorsByShop(nextErrs);
      }
    }
    void loadPreviews();
    return () => {
      cancelled = true;
    };
  }, [previewKey]);

  const groups: ShopCartGroup[] = useMemo(
    () =>
      rawGroups.map((g) => ({
        ...g,
        preview: previewsByShop[g.shop.id] ?? null,
        blockReason: getGroupBlocker(g) || previewErrorsByShop[g.shop.id] || null,
      })),
    [rawGroups, previewsByShop, previewErrorsByShop, getGroupBlocker],
  );

  const totalItemCount = groups.reduce((acc, g) => acc + g.items.reduce((s, it) => s + it.qty, 0), 0);
  const eligibleGroups = groups.filter((g) => !g.blockReason && g.preview !== null);
  const addressReady = fulfillment === 'Pickup' || Boolean(selectedAddressId);

  async function submitOneGroup(g: ShopCartGroup): Promise<BillDocDto> {
    const draft = await createCustomerBillApi({
      shopId: g.shop.id,
      fulfillMode: fulfillment === 'Pickup' ? 'pickup' : 'delivery',
      addressId: fulfillment === 'Delivery' ? selectedAddressId : null,
      items: g.items.map((it) => ({ invItemId: it.product.id, qty: it.qty })),
    });
    const submitted = await submitCustomerBillApi(draft.id);
    onRemoveProducts(g.items.map((it) => it.product.name));
    return submitted;
  }

  async function handleSubmitShop(g: ShopCartGroup) {
    if (!addressReady) {
      notify(t('cart.needAddressHint'));
      return;
    }
    setSubmittingShopId(g.shop.id);
    try {
      const submitted = await submitOneGroup(g);
      onOrderPlaced(submitted);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.saveFailed'));
    } finally {
      setSubmittingShopId(null);
    }
  }

  async function handleCheckoutAll() {
    if (!addressReady || eligibleGroups.length === 0) {
      notify(t('cart.needAddressHint'));
      return;
    }
    setIsPlacingAll(true);
    try {
      let lastBill: BillDocDto | null = null;
      for (const g of eligibleGroups) {
        lastBill = await submitOneGroup(g);
      }
      if (lastBill) onOrderPlaced(lastBill);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.saveFailed'));
    } finally {
      setIsPlacingAll(false);
    }
  }

  if (totalItemCount === 0) {
    return (
      <div className="multi-shop-cart-view">
        <div className="page-heading">
          <div>
            <span className="eyebrow">{t('cart.emptyEyebrow')}</span>
            <h1>{t('cart.title')}</h1>
            <p>{t('cart.emptyBody')}</p>
          </div>
        </div>
        <div className="empty-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: '42px', marginBottom: '12px' }}>🛒</div>
          <h2>{t('cart.emptyHeading')}</h2>
          <p style={{ maxWidth: '400px', margin: '0 auto 20px auto', color: '#7a856f', fontSize: '13px' }}>
            {t('cart.emptyBody')}
          </p>
          {onBrowseShops && (
            <button type="button" className="primary" onClick={onBrowseShops} style={{ padding: '10px 18px', borderRadius: '10px' }}>
              {t('cart.browseShopsBtn')}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="multi-shop-cart-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t('cart.eyebrow')}</span>
          <h1>{t('cart.title')}</h1>
          <p>{t('cart.summarySub', { count: totalItemCount, shops: groups.length })}</p>
        </div>
      </div>

      <div className="multi-shop-cart-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
          {groups.map((group) => (
            <ShopCartGroupCard
              key={group.shop.id}
              group={group}
              fulfillMode={fulfillment}
              isSubmitting={isPlacingAll || submittingShopId === group.shop.id}
              canSubmit={addressReady}
              onUpdateQty={onUpdateQty}
              onSubmitShop={() => void handleSubmitShop(group)}
            />
          ))}
        </div>

        <CheckoutSummaryCard
          fulfillment={fulfillment}
          setFulfillment={setFulfillment}
          addresses={addresses}
          selectedAddressId={selectedAddressId}
          onSelectAddress={setSelectedAddressId}
          onRefreshAddresses={refreshAddresses}
          userLocation={userLocation}
          previews={eligibleGroups.map((g) => g.preview!)}
          eligibleShopCount={eligibleGroups.length}
          isPlacing={isPlacingAll}
          canSubmitAll={addressReady && eligibleGroups.length > 0 && !submittingShopId}
          onCheckoutAll={() => void handleCheckoutAll()}
          notify={notify}
        />
      </div>
    </div>
  );
}
