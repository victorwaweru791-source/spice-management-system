import { useEffect, useState } from 'react';
import { X, ShoppingCart, Trash2, CheckCircle2, AlertCircle, Lock } from 'lucide-react';
import { api } from '../api/client';
import { Customer, SalesOrder } from '../types';
import { CartItem } from '../pages/ShopPage';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, UNIT_GRAMS, UNIT_SHORT } from '../utils/format';

export function CartDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemove,
  onClear,
  onOrderCreated,
  onRequireLogin,
}: {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (idx: number, qty: number) => void;
  onRemove: (idx: number) => void;
  onClear: () => void;
  onOrderCreated: (order: SalesOrder) => void;
  onRequireLogin?: () => void;
}) {
  const { user } = useAuth();
  const isClient = user?.role === 'Client';
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [channel, setChannel] = useState('Wholesale');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    // Only fetch customers if the drawer is open AND a user is logged in
    if (!open || !user) return;
    api<{ customers: Customer[] }>('/sales/customers')
      .then((res) => {
        setCustomers(res.customers);
        if (res.customers[0]) {
          setCustomerId(String(res.customers[0].id));
        }
      })
      .catch(() => {});
  }, [open, user]);

  if (!open) return null;

  const selectedCustomer = customers.find((c) => String(c.id) === customerId);
  // Default guests & clients to Retail pricing preview
  const effectiveChannel = !user || isClient ? 'Retail' : channel;

  const getItemUnitPrice = (item: CartItem) =>
    item.pack
      ? item.pack.price_kes
      : (UNIT_GRAMS[item.unit] / 1000) * item.spice.selling_price_per_kg;

  const subtotal = items.reduce((sum, item) => sum + getItemUnitPrice(item) * item.quantity, 0);
  const discount = selectedCustomer ? (subtotal * selectedCustomer.discount_pct) / 100 : 0;
  const tax = effectiveChannel === 'Retail' ? (subtotal - discount) * 0.08 : 0;
  const total = subtotal - discount + tax;

  async function handleCheckout() {
    // If guest is not signed in, send them to Sign In / Register first
    if (!user) {
      onRequireLogin?.();
      return;
    }

    if (items.length === 0 || !customerId) return;
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api<{ order: SalesOrder }>('/sales/orders', {
        method: 'POST',
        body: {
          customer_id: Number(customerId),
          channel: effectiveChannel,
          items: items.map((i) => ({
            spice_id: i.spice.id,
            pack_id: i.pack?.id,
            quantity: i.quantity,
            unit: i.unit,
          })),
        },
      });
      onClear();
      setSuccessMsg(`Order ${res.order.order_number} placed!`);
      setTimeout(() => {
        setSuccessMsg('');
        onClose();
        onOrderCreated(res.order);
      }, 900);
    } catch (err: any) {
      setError(err.message || 'Could not place order');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-[#ECFDF5]">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-saffron-500" />
            <h3 className="font-bold text-stone-900">Quick Order Cart ({items.length})</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-stone-200/60 text-stone-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {successMsg}
            </div>
          )}

          {items.length === 0 ? (
            <div className="py-16 text-center text-sm text-stone-400">
              Your cart is empty. Click <strong>Add to Cart</strong> on any spice!
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item, idx) => {
                const unitPrice = getItemUnitPrice(item);
                const lineTotal = unitPrice * item.quantity;
                return (
                  <div
                    key={`${item.spice.id}-${item.pack?.id ?? item.unit}`}
                    className="flex items-center gap-3 p-3 rounded-xl border border-stone-200 bg-white"
                  >
                    <img
                      src={item.spice.image_url || '/images/spices/garam-masala.jpg'}
                      alt={item.spice.name}
                      className="w-14 h-14 rounded-lg object-cover border border-stone-100 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-stone-900 truncate">{item.spice.name}</div>
                      <div className="text-[11px] text-stone-500">
                        {item.pack ? `${item.pack.label} pack (${formatCurrency(unitPrice)})` : UNIT_SHORT[item.unit]}
                      </div>
                      <div className="text-xs font-bold text-saffron-600 mt-1 tabular-nums">
                        {formatCurrency(lineTotal)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={item.quantity}
                        onChange={(e) => onUpdateQty(idx, Math.max(1, Number(e.target.value)))}
                        className="w-14 px-2 py-1 text-xs border border-stone-300 rounded-lg text-center font-semibold"
                      />
                      <button
                        onClick={() => onRemove(idx)}
                        className="p-1.5 text-stone-400 hover:text-red-600 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-stone-200 bg-stone-50 space-y-3">
            {!user ? (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0 text-amber-600" />
                <span>Sign in or create a free account to complete your purchase.</span>
              </div>
            ) : isClient ? (
              <div className="p-2.5 rounded-lg bg-white border border-stone-200 text-xs flex items-center justify-between">
                <div>
                  <span className="text-stone-400">Ordering as: </span>
                  <strong className="text-stone-900">{selectedCustomer?.name || user?.name}</strong>
                </div>
                {selectedCustomer && selectedCustomer.discount_pct > 0 && (
                  <span className="text-emerald-700 font-semibold">{selectedCustomer.discount_pct}% Tier Discount</span>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-stone-500 mb-1">Customer</label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.discount_pct}% off)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-stone-500 mb-1">Order Type</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="Wholesale">Wholesale</option>
                    <option value="Retail">Retail (8% VAT)</option>
                  </select>
                </div>
              </div>
            )}

            <div className="space-y-1 text-xs pt-1">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Tier Discount ({selectedCustomer?.discount_pct}%)</span>
                  <span className="tabular-nums">-{formatCurrency(discount)}</span>
                </div>
              )}
              {tax > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>Tax (8%)</span>
                  <span className="tabular-nums">{formatCurrency(tax)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-stone-900 pt-1.5 border-t border-stone-200">
                <span>Total</span>
                <span className="tabular-nums text-saffron-600">{formatCurrency(total)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white font-bold text-sm shadow-sm transition"
            >
              {!user
                ? `Sign In to Checkout • ${formatCurrency(total)}`
                : submitting
                ? 'Allocating FEFO Batches...'
                : `Checkout • ${formatCurrency(total)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
