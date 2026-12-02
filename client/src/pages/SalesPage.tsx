import React, { useEffect, useState } from 'react';
import { ShoppingBag, Plus, FileText, Truck, Users } from 'lucide-react';
import { api } from '../api/client';
import { Customer, SalesOrder, Spice, UnitType } from '../types';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatCurrency, statusBadgeClass, UNIT_GRAMS, UNIT_SHORT } from '../utils/format';

export function SalesPage({ onOpenInvoice }: { onOpenInvoice: (order: SalesOrder) => void }) {
  const { user } = useAuth();
  const isClient = user?.role === 'Client';
  const canManage = user?.role === 'Admin' || user?.role === 'Sales' || user?.role === 'Warehouse Manager';

  const [tab, setTab] = useState<'orders' | 'customers'>('orders');
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [spices, setSpices] = useState<Spice[]>([]);
  const [loading, setLoading] = useState(true);

  const [showNewOrder, setShowNewOrder] = useState(false);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [orderForm, setOrderForm] = useState({
    customer_id: '',
    channel: 'Wholesale',
    notes: '',
    items: [{ spice_id: '', quantity: 5, unit: 'kg' as UnitType }],
  });

  const [custForm, setCustForm] = useState({
    name: '',
    contact_name: '',
    email: '',
    phone: '',
    address: '',
    pricing_tier: 'Wholesale Tier A' as Customer['pricing_tier'],
    discount_pct: 12,
    payment_terms: 'Net 30',
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [oRes, cRes, sRes] = await Promise.all([
        api<{ orders: SalesOrder[] }>('/sales/orders'),
        api<{ customers: Customer[] }>('/sales/customers'),
        api<{ spices: Spice[] }>('/inventory/spices'),
      ]);
      setOrders(oRes.orders);
      setCustomers(cRes.customers);
      setSpices(sRes.spices);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/sales/orders', {
        method: 'POST',
        body: {
          ...orderForm,
          customer_id: Number(orderForm.customer_id),
          items: orderForm.items.map((i) => ({ ...i, spice_id: Number(i.spice_id) })),
        },
      });
      setShowNewOrder(false);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  async function advanceStatus(order: SalesOrder, nextStatus: SalesOrder['status']) {
    await api(`/sales/orders/${order.id}/status`, {
      method: 'PATCH',
      body: { status: nextStatus },
    });
    await loadAll();
  }

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/sales/customers', { method: 'POST', body: custForm });
      setShowNewCustomer(false);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  const selectedCustomer = customers.find((c) => String(c.id) === orderForm.customer_id);
  const estSubtotal = orderForm.items.reduce((sum, item) => {
    const sp = spices.find((s) => String(s.id) === item.spice_id);
    if (!sp) return sum;
    const kg = (UNIT_GRAMS[item.unit] / 1000) * Number(item.quantity || 0);
    return sum + kg * sp.selling_price_per_kg;
  }, 0);
  const estDiscount = selectedCustomer ? (estSubtotal * selectedCustomer.discount_pct) / 100 : 0;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('orders')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === 'orders' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {isClient ? 'My Orders' : 'Sales Orders'} ({orders.length})
          </button>
          {!isClient && (
            <button
              onClick={() => setTab('customers')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                tab === 'customers' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              Customers &amp; Pricing Tiers ({customers.length})
            </button>
          )}
        </div>

        {canManage && (
          <div className="flex gap-2">
            {(user?.role === 'Admin' || user?.role === 'Sales') && (
              <button
                onClick={() => {
                  setErrorMsg('');
                  setShowNewCustomer(true);
                }}
                className="px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 inline-flex items-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5" /> Add Customer
              </button>
            )}
            <button
              onClick={() => {
                setErrorMsg('');
                setOrderForm({
                  customer_id: String(customers[0]?.id || ''),
                  channel: 'Wholesale',
                  notes: '',
                  items: [{ spice_id: String(spices[0]?.id || ''), quantity: 5, unit: 'kg' }],
                });
                setShowNewOrder(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-saffron-600 hover:bg-saffron-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> New Sales Order
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-stone-500">Loading orders...</div>
      ) : tab === 'orders' ? (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="bg-white border border-stone-200 rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <ShoppingBag className="w-4 h-4 text-saffron-600" />
                    <span className="font-mono text-sm font-bold text-stone-900">{order.order_number}</span>
                    <span className={`px-2 py-0.5 text-[11px] rounded-full border font-medium ${statusBadgeClass(order.status)}`}>
                      {order.status}
                    </span>
                    <span className="px-2 py-0.5 text-[11px] rounded-full bg-stone-100 text-stone-700 font-medium">
                      {order.channel}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-stone-900 mt-1">{order.customer_name}</div>
                  <div className="text-xs text-stone-500">
                    {order.pricing_tier} ({order.discount_pct}% off) · Ordered {order.order_date}
                    {order.tracking_number && ` · Tracking: ${order.tracking_number}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-right mr-2">
                    <div className="text-[11px] text-stone-400">Order Total</div>
                    <div className="text-base font-bold text-stone-900 tabular-nums">
                      {formatCurrency(order.total_amount)}
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenInvoice(order)}
                    className="px-3 py-1.5 rounded-xl border border-stone-300 hover:bg-stone-50 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" /> Invoice
                  </button>
                  {canManage && order.status === 'Confirmed' && (
                    <button
                      onClick={() => advanceStatus(order, 'Packing')}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-medium"
                    >
                      Mark Packing
                    </button>
                  )}
                  {canManage && order.status === 'Packing' && (
                    <button
                      onClick={() => advanceStatus(order, 'Dispatched')}
                      className="px-3 py-1.5 rounded-xl bg-sky-600 text-white text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Truck className="w-3.5 h-3.5" /> Dispatch
                    </button>
                  )}
                  {canManage && order.status === 'Dispatched' && (
                    <button
                      onClick={() => advanceStatus(order, 'Delivered')}
                      className="px-3 py-1.5 rounded-xl bg-cardamom-600 text-white text-xs font-medium"
                    >
                      Mark Delivered
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-stone-200 text-xs flex items-center gap-2"
                  >
                    <span className="font-medium text-stone-900">{item.spice_name}</span>
                    <span className="text-stone-500">
                      {item.quantity} × {item.pack_label || UNIT_SHORT[item.unit]}
                    </span>
                    <span className="font-mono text-[11px] text-saffron-700 bg-white px-1.5 py-0.5 rounded border border-stone-200">
                      {item.batch_number}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#FAF7F2] border-b border-stone-200 text-stone-500 text-left">
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-3">Pricing Tier</th>
                <th className="py-3 px-3 text-right">Tier Discount</th>
                <th className="py-3 px-3">Terms</th>
                <th className="py-3 px-3 text-right">Orders</th>
                <th className="py-3 px-4 text-right">Lifetime Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-stone-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-stone-900">{c.name}</div>
                    <div className="text-[11px] text-stone-500">
                      {c.contact_name} · {c.email}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-medium text-saffron-700">{c.pricing_tier}</td>
                  <td className="py-3 px-3 text-right font-mono">{c.discount_pct}%</td>
                  <td className="py-3 px-3 text-stone-600">{c.payment_terms}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{c.total_orders}</td>
                  <td className="py-3 px-4 text-right font-bold tabular-nums text-stone-900">
                    {formatCurrency(c.lifetime_spend)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* New Order Modal */}
      <Modal
        open={showNewOrder}
        onClose={() => setShowNewOrder(false)}
        title="Create Sales Order (FEFO Auto-Allocation)"
        subtitle="Applies customer tier discounts and deducts earliest-expiring QA-passed batches"
        size="lg"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Customer</label>
              <select
                value={orderForm.customer_id}
                onChange={(e) => setOrderForm({ ...orderForm, customer_id: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.pricing_tier} · {c.discount_pct}% off)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Channel</label>
              <select
                value={orderForm.channel}
                onChange={(e) => setOrderForm({ ...orderForm, channel: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="Wholesale">Wholesale</option>
                <option value="Retail">Retail (8% tax)</option>
                <option value="Export">Export</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 border-t border-stone-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-stone-800">Order Items</span>
              <button
                type="button"
                onClick={() =>
                  setOrderForm((prev) => ({
                    ...prev,
                    items: [...prev.items, { spice_id: String(spices[0]?.id || ''), quantity: 2, unit: 'kg' }],
                  }))
                }
                className="text-saffron-700 font-semibold hover:underline"
              >
                + Add Item
              </button>
            </div>
            {orderForm.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <select
                  value={item.spice_id}
                  onChange={(e) => {
                    const copy = [...orderForm.items];
                    copy[idx].spice_id = e.target.value;
                    setOrderForm({ ...orderForm, items: copy });
                  }}
                  className="col-span-6 px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  {spices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Avail: {(s.available_grams / 1000).toFixed(1)}kg · KSh {s.selling_price_per_kg.toLocaleString()}/kg)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.5"
                  min="0.1"
                  value={item.quantity}
                  onChange={(e) => {
                    const copy = [...orderForm.items];
                    copy[idx].quantity = Number(e.target.value);
                    setOrderForm({ ...orderForm, items: copy });
                  }}
                  className="col-span-3 px-2.5 py-2 border border-stone-300 rounded-lg"
                />
                <select
                  value={item.unit}
                  onChange={(e) => {
                    const copy = [...orderForm.items];
                    copy[idx].unit = e.target.value as UnitType;
                    setOrderForm({ ...orderForm, items: copy });
                  }}
                  className="col-span-3 px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="pouch_500g">500g Pouch</option>
                  <option value="jar_100g">100g Jar</option>
                  <option value="sack_25kg">25kg Sack</option>
                </select>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-[#FAF7F2] border border-stone-200 flex justify-between items-center">
            <span className="text-stone-600">
              Subtotal {formatCurrency(estSubtotal)} − Tier Discount {formatCurrency(estDiscount)}
            </span>
            <strong className="text-sm text-stone-900 tabular-nums">
              Est. Net: {formatCurrency(estSubtotal - estDiscount)}
            </strong>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewOrder(false)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">
              Confirm &amp; Allocate FEFO Stock
            </button>
          </div>
        </form>
      </Modal>

      {/* New Customer Modal */}
      <Modal open={showNewCustomer} onClose={() => setShowNewCustomer(false)} title="Add Customer Account" size="md">
        <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Business / Customer Name" value={custForm.name} onChange={(e) => setCustForm({ ...custForm, name: e.target.value })} className="col-span-2 px-3 py-2 border border-stone-300 rounded-lg" />
            <input required placeholder="Contact Person" value={custForm.contact_name} onChange={(e) => setCustForm({ ...custForm, contact_name: e.target.value })} className="px-3 py-2 border border-stone-300 rounded-lg" />
            <input required type="email" placeholder="Email" value={custForm.email} onChange={(e) => setCustForm({ ...custForm, email: e.target.value })} className="px-3 py-2 border border-stone-300 rounded-lg" />
            <select value={custForm.pricing_tier} onChange={(e) => setCustForm({ ...custForm, pricing_tier: e.target.value as any })} className="px-3 py-2 border border-stone-300 rounded-lg bg-white">
              <option>Retail</option>
              <option>Wholesale Tier A</option>
              <option>Wholesale Tier B</option>
              <option>Distributor</option>
            </select>
            <input type="number" placeholder="Discount %" value={custForm.discount_pct} onChange={(e) => setCustForm({ ...custForm, discount_pct: Number(e.target.value) })} className="px-3 py-2 border border-stone-300 rounded-lg" />
            <input placeholder="Shipping Address" value={custForm.address} onChange={(e) => setCustForm({ ...custForm, address: e.target.value })} className="col-span-2 px-3 py-2 border border-stone-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewCustomer(false)} className="px-4 py-2 rounded-lg bg-stone-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">Create Customer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
