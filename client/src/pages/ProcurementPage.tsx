import React, { useEffect, useState } from 'react';
import { Ship, Plus, Star, PackageCheck, MapPin, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { PurchaseOrder, Spice, Supplier, UnitType } from '../types';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatWeight, statusBadgeClass, UNIT_SHORT } from '../utils/format';

export function ProcurementPage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'Admin' || user?.role === 'Warehouse Manager';

  const [tab, setTab] = useState<'orders' | 'suppliers'>('orders');
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [spices, setSpices] = useState<Spice[]>([]);
  const [loading, setLoading] = useState(true);

  const [showNewPO, setShowNewPO] = useState(false);
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [receivePO, setReceivePO] = useState<PurchaseOrder | null>(null);
  const [receiveForm, setReceiveForm] = useState({ qa_status: 'Pending', warehouse_bin: 'A-03', harvest_lot: '' });
  const [errorMsg, setErrorMsg] = useState('');

  const [poForm, setPoForm] = useState({
    supplier_id: '',
    shipping_cost: 220,
    customs_duty: 95,
    notes: '',
    items: [{ spice_id: '', ordered_qty: 2, unit: 'sack_25kg' as UnitType, unit_price: 410 }],
  });

  const [supForm, setSupForm] = useState({
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    origin_country: '',
    origin_region: '',
    quality_rating: 4.8,
    certifications: 'ISO 22000, HACCP',
    lead_time_days: 14,
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [poRes, supRes, spRes] = await Promise.all([
        api<{ purchaseOrders: PurchaseOrder[] }>('/procurement/purchase-orders'),
        api<{ suppliers: Supplier[] }>('/procurement/suppliers'),
        api<{ spices: Spice[] }>('/inventory/spices'),
      ]);
      setOrders(poRes.purchaseOrders);
      setSuppliers(supRes.suppliers);
      setSpices(spRes.spices);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleCreatePO(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/procurement/purchase-orders', {
        method: 'POST',
        body: {
          ...poForm,
          supplier_id: Number(poForm.supplier_id),
          items: poForm.items.map((i) => ({ ...i, spice_id: Number(i.spice_id) })),
        },
      });
      setShowNewPO(false);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  async function handleReceivePO(e: React.FormEvent) {
    e.preventDefault();
    if (!receivePO) return;
    setErrorMsg('');
    try {
      await api(`/procurement/purchase-orders/${receivePO.id}/receive`, {
        method: 'POST',
        body: receiveForm,
      });
      setReceivePO(null);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/procurement/suppliers', { method: 'POST', body: supForm });
      setShowNewSupplier(false);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  const rawSpices = spices.filter((s) => !s.is_blend);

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
            Purchase Orders ({orders.length})
          </button>
          <button
            onClick={() => setTab('suppliers')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === 'suppliers' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Supplier Directory ({suppliers.length})
          </button>
        </div>

        {canEdit && (
          <div className="flex gap-2">
            <button
              onClick={() => {
                setErrorMsg('');
                setShowNewSupplier(true);
              }}
              className="px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Supplier
            </button>
            <button
              onClick={() => {
                setErrorMsg('');
                setPoForm((p) => ({
                  ...p,
                  supplier_id: String(suppliers[0]?.id || ''),
                  items: [{ spice_id: String(rawSpices[0]?.id || ''), ordered_qty: 2, unit: 'sack_25kg', unit_price: 410 }],
                }));
                setShowNewPO(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-saffron-600 hover:bg-saffron-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> New Purchase Order
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-stone-500">Loading procurement data...</div>
      ) : tab === 'orders' ? (
        <div className="space-y-4">
          {orders.map((po) => (
            <div key={po.id} className="bg-white border border-stone-200 rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <Ship className="w-4 h-4 text-saffron-600" />
                    <span className="font-mono text-sm font-bold text-stone-900">{po.po_number}</span>
                    <span className={`px-2 py-0.5 text-[11px] rounded-full border font-medium ${statusBadgeClass(po.status)}`}>
                      {po.status}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-stone-900 mt-1">{po.supplier_name}</div>
                  <div className="text-xs text-stone-500">
                    Origin: {po.origin_region}, {po.origin_country} · Ordered {po.order_date} · Expected {po.expected_date}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right text-xs">
                    <div className="text-stone-400">
                      Subtotal {formatCurrency(po.subtotal)} + Freight/Duty{' '}
                      {formatCurrency(po.shipping_cost + po.customs_duty)}
                    </div>
                    <div className="text-base font-bold text-stone-900 tabular-nums">
                      Landed: {formatCurrency(po.total_landed_cost)}
                    </div>
                  </div>
                  {canEdit && po.status !== 'Received' && po.status !== 'Cancelled' && (
                    <button
                      onClick={() => {
                        setErrorMsg('');
                        setReceivePO(po);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-cardamom-600 hover:bg-cardamom-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <PackageCheck className="w-4 h-4" />
                      Receive to Batches
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-stone-400 text-left">
                      <th className="py-1.5">Spice</th>
                      <th className="py-1.5 text-right">Quantity</th>
                      <th className="py-1.5 text-right">Total Weight</th>
                      <th className="py-1.5 text-right">Unit Cost</th>
                      <th className="py-1.5 text-right">Line Total</th>
                      <th className="py-1.5 text-right">Batch Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {po.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 font-medium text-stone-800">
                          {item.spice_name} <span className="font-mono text-[11px] text-stone-400">({item.spice_sku})</span>
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {item.ordered_qty} × {UNIT_SHORT[item.unit]}
                        </td>
                        <td className="py-2 text-right tabular-nums text-stone-600">
                          {formatWeight(item.grams_total)}
                        </td>
                        <td className="py-2 text-right tabular-nums">{formatCurrency(item.unit_price)}</td>
                        <td className="py-2 text-right font-medium tabular-nums">{formatCurrency(item.line_total)}</td>
                        <td className="py-2 text-right font-mono text-saffron-700">
                          {item.batch_number || 'Awaiting receipt'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {suppliers.map((sup) => (
            <div key={sup.id} className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-stone-900 text-sm">{sup.name}</h3>
                    <div className="flex items-center gap-1 text-xs text-stone-500 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-saffron-600" />
                      {sup.origin_region}, {sup.origin_country}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {sup.quality_rating.toFixed(1)}
                  </div>
                </div>

                <div className="mt-3 text-xs text-stone-600 space-y-1">
                  <div>Contact: <strong>{sup.contact_person}</strong></div>
                  <div>{sup.email} · {sup.phone}</div>
                  <div className="flex items-center gap-1 text-emerald-700 font-medium pt-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {sup.certifications}
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-100 flex justify-between text-xs text-stone-500">
                <span>Lead time: <strong>{sup.lead_time_days}d</strong></span>
                <span>
                  {sup.total_orders} POs · <strong className="text-stone-900">{formatCurrency(sup.total_spend)}</strong>
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Receive PO Modal */}
      <Modal
        open={Boolean(receivePO)}
        onClose={() => setReceivePO(null)}
        title={`Receive Purchase Order — ${receivePO?.po_number || ''}`}
        subtitle="Generates traceable inventory batches & allocates freight/customs into landed cost per kg"
        size="md"
      >
        <form onSubmit={handleReceivePO} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div>
            <label className="block font-medium text-stone-700 mb-1">Initial QA Status on Intake</label>
            <select
              value={receiveForm.qa_status}
              onChange={(e) => setReceiveForm({ ...receiveForm, qa_status: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="Pending">Pending Lab Inspection (Recommended HACCP)</option>
              <option value="Passed">Pre-Certified Passed (Vendor COA Verified)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Warehouse Bin</label>
              <input
                value={receiveForm.warehouse_bin}
                onChange={(e) => setReceiveForm({ ...receiveForm, warehouse_bin: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Harvest Lot Ref</label>
              <input
                placeholder="Optional vendor lot"
                value={receiveForm.harvest_lot}
                onChange={(e) => setReceiveForm({ ...receiveForm, harvest_lot: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReceivePO(null)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-cardamom-600 text-white font-medium">
              Confirm Receipt &amp; Generate Batches
            </button>
          </div>
        </form>
      </Modal>

      {/* New PO Modal */}
      <Modal open={showNewPO} onClose={() => setShowNewPO(false)} title="Create Purchase Order" size="lg">
        <form onSubmit={handleCreatePO} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block font-medium text-stone-700 mb-1">Supplier</label>
              <select
                value={poForm.supplier_id}
                onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Freight / Shipping (KSh)</label>
              <input
                type="number"
                value={poForm.shipping_cost}
                onChange={(e) => setPoForm({ ...poForm, shipping_cost: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Customs Duty (KSh)</label>
              <input
                type="number"
                value={poForm.customs_duty}
                onChange={(e) => setPoForm({ ...poForm, customs_duty: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-stone-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-stone-800">Line Items</span>
              <button
                type="button"
                onClick={() =>
                  setPoForm((prev) => ({
                    ...prev,
                    items: [...prev.items, { spice_id: String(rawSpices[0]?.id || ''), ordered_qty: 1, unit: 'sack_25kg', unit_price: 300 }],
                  }))
                }
                className="text-saffron-700 font-semibold hover:underline"
              >
                + Add Line
              </button>
            </div>
            {poForm.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <select
                  value={item.spice_id}
                  onChange={(e) => {
                    const copy = [...poForm.items];
                    copy[idx].spice_id = e.target.value;
                    setPoForm({ ...poForm, items: copy });
                  }}
                  className="col-span-5 px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  {rawSpices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.5"
                  value={item.ordered_qty}
                  onChange={(e) => {
                    const copy = [...poForm.items];
                    copy[idx].ordered_qty = Number(e.target.value);
                    setPoForm({ ...poForm, items: copy });
                  }}
                  className="col-span-2 px-2.5 py-2 border border-stone-300 rounded-lg"
                />
                <select
                  value={item.unit}
                  onChange={(e) => {
                    const copy = [...poForm.items];
                    copy[idx].unit = e.target.value as UnitType;
                    setPoForm({ ...poForm, items: copy });
                  }}
                  className="col-span-3 px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  <option value="sack_25kg">25kg Sack</option>
                  <option value="sack_50kg">50kg Sack</option>
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  value={item.unit_price}
                  onChange={(e) => {
                    const copy = [...poForm.items];
                    copy[idx].unit_price = Number(e.target.value);
                    setPoForm({ ...poForm, items: copy });
                  }}
                  placeholder="KSh/unit"
                  className="col-span-2 px-2.5 py-2 border border-stone-300 rounded-lg"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewPO(false)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">
              Issue Purchase Order
            </button>
          </div>
        </form>
      </Modal>

      {/* New Supplier Modal */}
      <Modal open={showNewSupplier} onClose={() => setShowNewSupplier(false)} title="Add Spice Supplier" size="md">
        <form onSubmit={handleCreateSupplier} className="space-y-3 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-2 gap-3">
            <input required placeholder="Company Name" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="col-span-2 px-3 py-2 border border-stone-300 rounded-lg" />
            <input required placeholder="Contact Person" value={supForm.contact_person} onChange={(e) => setSupForm({ ...supForm, contact_person: e.target.value })} className="px-3 py-2 border border-stone-300 rounded-lg" />
            <input placeholder="Email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} className="px-3 py-2 border border-stone-300 rounded-lg" />
            <input required placeholder="Origin Country" value={supForm.origin_country} onChange={(e) => setSupForm({ ...supForm, origin_country: e.target.value })} className="px-3 py-2 border border-stone-300 rounded-lg" />
            <input placeholder="Origin Region" value={supForm.origin_region} onChange={(e) => setSupForm({ ...supForm, origin_region: e.target.value })} className="px-3 py-2 border border-stone-300 rounded-lg" />
            <input placeholder="Certifications (HACCP, ISO)" value={supForm.certifications} onChange={(e) => setSupForm({ ...supForm, certifications: e.target.value })} className="col-span-2 px-3 py-2 border border-stone-300 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewSupplier(false)} className="px-4 py-2 rounded-lg bg-stone-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">Save Supplier</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
