import { useState } from 'react';
import type { Shop, Product } from '../../../data/shopDatabase';
import { customerStore, type CustomerOrder } from '../../../data/customerStore';
import { ShopCartGroupCard, type ShopCartGroup } from '../components/ShopCartGroupCard';
import { CheckoutSummaryCard } from '../components/CheckoutSummaryCard';

interface Props {
  cart: Record<string, number>;
  products: Product[];
  shops: Shop[];
  onUpdateQty: (productName: string, delta: number) => void;
  onClearCart: () => void;
  onOrderPlaced: (order: CustomerOrder) => void;
  notify: (msg: string) => void;
  userAddress: string;
}

export default function MultiShopCart({
  cart,
  products,
  shops,
  onUpdateQty,
  onClearCart,
  onOrderPlaced,
  notify,
  userAddress,
}: Props) {
  const [fulfillment, setFulfillment] = useState<'Delivery' | 'Pickup'>('Delivery');
  const [scheduledSlot, setScheduledSlot] = useState('Immediate (20-25 mins)');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Cash' | 'Card'>('UPI');
  const [isPlacing, setIsPlacing] = useState(false);

  const shopGroups: ShopCartGroup[] = [];
  // MOCK: replaced in WP-7c (real multi-shop grouping & server cart validation)
  const defaultShop: Shop =
    shops[0] ||
    ({
      id: '1',
      name: 'Verma Kirana & General Store',
      distance: '0.8',
      min: 199,
      fee: '₹20 (Free above ₹199)',
      time: '15–25',
    } as Shop);

  const itemNames = Object.keys(cart).filter((name) => (cart[name] || 0) > 0);

  itemNames.forEach((name) => {
    const qty = cart[name];
    const prod = products.find((p) => p.name === name);
    if (!prod) return;

    const lineTotal = prod.price * qty;
    const shopToAssign = (prod.shop_id ? shops.find((s) => s.id === prod.shop_id) : null) || defaultShop;

    let group = shopGroups.find((g) => g.shop.id === shopToAssign.id);
    if (!group) {
      group = { shop: shopToAssign, items: [], subtotal: 0 };
      shopGroups.push(group);
    }

    group.items.push({ product: prod, qty, lineTotal });
    group.subtotal += lineTotal;
  });

  const totalSubtotal = shopGroups.reduce((acc, g) => acc + g.subtotal, 0);
  const totalItemCount = shopGroups.reduce((acc, g) => acc + g.items.reduce((sum, it) => sum + it.qty, 0), 0);

  // MOCK: replaced in WP-7a (server-side delivery fee, loyalty discount, and back-calculated GST)
  const totalDeliveryFee =
    fulfillment === 'Pickup'
      ? 0
      : shopGroups.reduce((acc, g) => {
          const minFree = g.shop.min || 199;
          return acc + (g.subtotal >= minFree ? 0 : 20);
        }, 0);

  const loyaltyDiscount = totalSubtotal >= 300 ? 25 : 0;
  const taxes = Math.round(totalSubtotal * 0.05);
  const grandTotal = Math.max(0, totalSubtotal - loyaltyDiscount + totalDeliveryFee + taxes);

  const handleCheckout = () => {
    if (totalItemCount === 0) {
      notify('Your basket is empty. Add a few essentials to checkout.');
      return;
    }

    setIsPlacing(true);

    setTimeout(() => {
      const newOrder = customerStore.createOrder({
        shopName: shopGroups.length === 1 ? shopGroups[0].shop.name : `Multi-store (${shopGroups.length} shops)`,
        deliveryAddress: fulfillment === 'Delivery' ? userAddress : 'Self-pickup at store counters',
        paymentMethod: `${paymentMethod} (${fulfillment})`,
        items: shopGroups.flatMap((g) =>
          g.items.map((it) => ({
            name: it.product.name,
            qty: it.qty,
            price: it.product.price,
          })),
        ),
        total: grandTotal,
      });

      onClearCart();
      setIsPlacing(false);
      onOrderPlaced(newOrder);
    }, 700);
  };

  if (totalItemCount === 0) {
    return (
      <div className="multi-shop-cart-view">
        <div className="page-heading">
          <div>
            <span className="eyebrow">YOUR BASKET</span>
            <h1>Your Shopping Cart</h1>
            <p>Your local basket is empty.</p>
          </div>
        </div>
        <div className="empty-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: '42px', marginBottom: '12px' }}>🛒</div>
          <h2>Your basket is ready for something local</h2>
          <p style={{ maxWidth: '400px', margin: '0 auto 20px auto', color: '#7a856f', fontSize: '13px' }}>
            Explore fresh dairy, flour, spices, and groceries from your trusted neighbourhood shops.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="multi-shop-cart-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">SMART MULTI-STORE BASKET</span>
          <h1>Your Shopping Cart</h1>
          <p>{totalItemCount} essentials organized by local neighborhood shop.</p>
        </div>
      </div>

      <div className="multi-shop-cart-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' }}>
          {shopGroups.map((group) => (
            <ShopCartGroupCard key={group.shop.id} group={group} onUpdateQty={onUpdateQty} />
          ))}
        </div>

        <CheckoutSummaryCard
          fulfillment={fulfillment}
          setFulfillment={setFulfillment}
          userAddress={userAddress}
          scheduledSlot={scheduledSlot}
          setScheduledSlot={setScheduledSlot}
          deliveryNotes={deliveryNotes}
          setDeliveryNotes={setDeliveryNotes}
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          totalItemCount={totalItemCount}
          totalSubtotal={totalSubtotal}
          loyaltyDiscount={loyaltyDiscount}
          totalDeliveryFee={totalDeliveryFee}
          taxes={taxes}
          grandTotal={grandTotal}
          isPlacing={isPlacing}
          onCheckout={handleCheckout}
        />
      </div>
    </div>
  );
}
