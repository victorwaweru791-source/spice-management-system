import React, { useEffect, useState } from 'react';
import {
  Search,
  Plus,
  QrCode,
  GitBranch,
  SlidersHorizontal,
  AlertTriangle,
  Scale,
} from 'lucide-react';
import { api } from '../api/client';
import { Batch, Spice, Supplier, UnitType } from '../types';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatWeight, qaBadgeClass, UNIT_GRAMS, UNIT_SHORT } from '../utils/format';

export function InventoryPage({
  initialSearch = '',
  onOpenBarcodeLabel,
  onOpenTraceability,
}: {
  initialSearch?: string;
  onOpenBarcodeLabel: (batch: Batch) => void;
  onOpenTraceability: (batchId: number) => void;
}) {
  const { user } = useAuth();
  const canEdit = user?.role === 'Admin' || user?.role === 'Warehouse Manager';

  const [tab, setTab] = useState<'batches' | 'spices'>('batches');
  const [batches, setBatches] = useState<Batch[]>([]);
  const [spices, setSpices] = useState<Spice[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [qaFilter, setQaFilter] = useState('');
  const [displayUnit, setDisplayUnit] = useState<UnitType | 'auto'>('auto');
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAddSpice, setShowAddSpice] = useState(false);
  const [showAddBatch, setShowAddBatch] = useState(false);
  const [adjustBatch, setAdjustBatch] = useState<Batch | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Form states
  const [newSpice, setNewSpice] = useState({
    sku: '',
    name: '',
    botanical_name: '',
    category: 'Whole Spice',
    default_unit: 'kg' as UnitType,
    reorder_level_kg: 10,
    shelf_life_days: 540,
    target_moisture_max: 10,
    selling_price_per_kg: 32,
    standard_cost_per_kg: 16,
    storage_zone: 'Ambient Dry Vault A',
  });

  const [newBatch, setNewBatch] = useState({
    spice_id: '',
    supplier_id: '',
    origin_location: '',
    harvest_lot: '',
    quantity: 2,
    unit: 'sack_25kg' as UnitType,
    landed_cost_per_kg: 15,
    moisture_pct: 8.5,
    aroma_score: 96,
    qa_status: 'Pending',
    warehouse_bin: 'A-04',
  });

  const [adjustForm, setAdjustForm] = useState({
    adjustment_type: 'WASTAGE',
    quantity: 0.5,
    unit: 'kg' as UnitType,
    notes: '',
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [bRes, sRes, supRes] = await Promise.all([
        api<{ batches: Batch[] }>(`/inventory/batches${qaFilter ? `?qa_status=${qaFilter}` : ''}`),
        api<{ spices: Spice[] }>('/inventory/spices'),
        api<{ suppliers: Supplier[] }>('/procurement/suppliers'),
      ]);
      setBatches(bRes.batches);
      setSpices(sRes.spices);
      setSuppliers(supRes.suppliers);
      if (!newBatch.spice_id && sRes.spices.length > 0) {
        setNewBatch((prev) => ({ ...prev, spice_id: String(sRes.spices[0].id) }));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [qaFilter]);

  const filteredBatches = batches.filter((b) => {
    const q = search.toLowerCase();
    return (
      !q ||
      b.batch_number.toLowerCase().includes(q) ||
      b.barcode.toLowerCase().includes(q) ||
      b.spice_name.toLowerCase().includes(q) ||
      b.spice_sku.toLowerCase().includes(q) ||
      b.origin_location.toLowerCase().includes(q)
    );
  });

  const filteredSpices = spices.filter((s) => {
    const q = search.toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || s.sku.toLowerCase().includes(q) || s.category.toLowerCase().includes(q);
  });

  async function handleCreateSpice(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/inventory/spices', { method: 'POST', body: newSpice });
      setShowAddSpice(false);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  async function handleCreateBatch(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/inventory/batches', {
        method: 'POST',
        body: {
          ...newBatch,
          spice_id: Number(newBatch.spice_id),
          supplier_id: newBatch.supplier_id ? Number(newBatch.supplier_id) : null,
        },
      });
      setShowAddBatch(false);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  async function handleAdjustSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustBatch) return;
    setErrorMsg('');
    try {
      await api(`/inventory/batches/${adjustBatch.id}/adjust`, {
        method: 'POST',
        body: adjustForm,
      });
      setAdjustBatch(null);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  function renderConvertedWeight(grams: number, defaultUnit: UnitType) {
    if (displayUnit === 'auto') {
      return formatWeight(grams, defaultUnit);
    }
    const val = grams / UNIT_GRAMS[displayUnit];
    return `${val.toFixed(2)} ${UNIT_SHORT[displayUnit]}`;
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('batches')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === 'batches' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            FEFO Batch Ledger ({batches.length})
          </button>
          <button
            onClick={() => setTab('spices')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              tab === 'spices' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Spice &amp; Blend SKUs ({spices.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search batch, barcode, spice..."
              className="pl-9 pr-3 py-2 text-xs border border-stone-300 rounded-xl w-56 focus:outline-none focus:ring-2 focus:ring-saffron-500"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5 text-xs">
            <Scale className="w-3.5 h-3.5 text-saffron-600" />
            <span className="text-stone-500">Unit:</span>
            <select
              value={displayUnit}
              onChange={(e) => setDisplayUnit(e.target.value as any)}
              className="bg-transparent font-medium text-stone-800 focus:outline-none"
            >
              <option value="auto">Native / Auto</option>
              <option value="g">Grams (g)</option>
              <option value="kg">Kilograms (kg)</option>
              <option value="sack_25kg">25kg Sacks</option>
              <option value="sack_50kg">50kg Sacks</option>
              <option value="pouch_500g">500g Pouches</option>
              <option value="jar_100g">100g Jars</option>
            </select>
          </div>

          {tab === 'batches' && (
            <select
              value={qaFilter}
              onChange={(e) => setQaFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-stone-300 rounded-xl bg-white"
            >
              <option value="">All QA Statuses</option>
              <option value="Passed">QA Passed</option>
              <option value="Pending">Pending QA</option>
              <option value="Quarantine">Quarantine</option>
              <option value="Failed">Failed</option>
            </select>
          )}

          {canEdit && (
            <>
              <button
                onClick={() => {
                  setErrorMsg('');
                  setShowAddSpice(true);
                }}
                className="px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-medium text-stone-800 inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                New SKU
              </button>
              <button
                onClick={() => {
                  setErrorMsg('');
                  setShowAddBatch(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-saffron-600 hover:bg-saffron-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Intake Batch
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Table */}
      {loading ? (
        <div className="py-12 text-center text-sm text-stone-500">Loading inventory...</div>
      ) : tab === 'batches' ? (
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#FAF7F2] border-b border-stone-200 text-stone-500 text-left">
                  <th className="py-3 px-4">Batch &amp; Barcode</th>
                  <th className="py-3 px-3">Spice / Origin</th>
                  <th className="py-3 px-3 text-right">Remaining Stock</th>
                  <th className="py-3 px-3">FEFO Expiry</th>
                  <th className="py-3 px-3">Moisture / Aroma</th>
                  <th className="py-3 px-3">QA Status</th>
                  <th className="py-3 px-3 text-right">Landed Cost</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredBatches.map((b) => (
                  <tr key={b.id} className="hover:bg-stone-50/80">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-stone-900">{b.batch_number}</div>
                      <div className="font-mono text-[11px] text-stone-400">
                        {b.barcode} · Bin {b.warehouse_bin}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={b.image_url || '/images/spices/garam-masala.jpg'}
                          alt={b.spice_name}
                          className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0"
                        />
                        <div>
                          <div className="font-semibold text-stone-900 flex items-center gap-1.5">
                            {b.spice_name}
                            {b.batch_type === 'Blend' && (
                              <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800 font-medium">
                                Blend
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-500">{b.origin_location}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-medium tabular-nums text-stone-900">
                      {renderConvertedWeight(b.remaining_grams, b.storage_unit)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-stone-800">{b.expiry_date}</div>
                      {b.fefo_alert && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 mt-0.5">
                          FEFO Priority ({b.days_to_expiry}d)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 tabular-nums">
                      <span className={b.moisture_pct > b.target_moisture_max ? 'text-red-600 font-bold' : 'text-stone-700'}>
                        {b.moisture_pct}%
                      </span>
                      <span className="text-stone-400"> · </span>
                      <span className="text-stone-700">{b.aroma_score}/100</span>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${qaBadgeClass(b.qa_status)}`}>
                        {b.qa_status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-stone-800">
                      {formatCurrency(b.landed_cost_per_kg)}/kg
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onOpenBarcodeLabel(b)}
                          className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100"
                          title="QR & Barcode Label"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onOpenTraceability(b.id)}
                          className="p-1.5 rounded-lg text-stone-500 hover:text-saffron-700 hover:bg-saffron-50"
                          title="Batch Traceability Chain"
                        >
                          <GitBranch className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <button
                            onClick={() => {
                              setErrorMsg('');
                              setAdjustBatch(b);
                            }}
                            className="p-1.5 rounded-lg text-stone-500 hover:text-amber-700 hover:bg-amber-50"
                            title="Adjust / Log Wastage"
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#FAF7F2] border-b border-stone-200 text-stone-500 text-left">
                  <th className="py-3 px-4">SKU &amp; Spice Name</th>
                  <th className="py-3 px-3">Category &amp; Zone</th>
                  <th className="py-3 px-3 text-right">QA-Passed Stock</th>
                  <th className="py-3 px-3 text-right">Reorder Threshold</th>
                  <th className="py-3 px-3">Nearest FEFO Expiry</th>
                  <th className="py-3 px-4 text-right">Selling Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredSpices.map((s) => (
                  <tr key={s.id} className="hover:bg-stone-50/80">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-stone-900 flex items-center gap-2">
                        {s.name}
                        {s.low_stock && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded bg-orange-100 text-orange-800">
                            <AlertTriangle className="w-3 h-3" /> Low Stock
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-stone-400">
                        {s.sku} · <em>{s.botanical_name}</em>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-stone-800 font-medium">{s.category}</div>
                      <div className="text-[11px] text-stone-500">{s.storage_zone}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums text-stone-900">
                      {renderConvertedWeight(s.available_grams, s.default_unit)}
                      {s.quarantine_grams > 0 && (
                        <div className="text-[10px] text-orange-700">
                          +{formatWeight(s.quarantine_grams)} quarantined
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-stone-600">
                      {formatWeight(s.reorder_level_grams)}
                    </td>
                    <td className="py-3 px-3 font-mono text-stone-700">
                      {s.nearest_expiry || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-stone-900">
                      {formatCurrency(s.selling_price_per_kg)}/kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Spice SKU Modal */}
      <Modal open={showAddSpice} onClose={() => setShowAddSpice(false)} title="Register New Spice / Blend SKU" size="lg">
        <form onSubmit={handleCreateSpice} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">SKU Code</label>
              <input
                required
                placeholder="e.g. SPC-FEN-11"
                value={newSpice.sku}
                onChange={(e) => setNewSpice({ ...newSpice, sku: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Spice Name</label>
              <input
                required
                placeholder="e.g. Roasted Fenugreek Seeds"
                value={newSpice.name}
                onChange={(e) => setNewSpice({ ...newSpice, name: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Botanical Name</label>
              <input
                placeholder="Trigonella foenum-graecum"
                value={newSpice.botanical_name}
                onChange={(e) => setNewSpice({ ...newSpice, botanical_name: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Category</label>
              <select
                value={newSpice.category}
                onChange={(e) => setNewSpice({ ...newSpice, category: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option>Whole Spice</option>
                <option>Ground Spice</option>
                <option>Seed & Pod</option>
                <option>Herb & Leaf</option>
                <option>Signature Blend</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Default Storage Unit</label>
              <select
                value={newSpice.default_unit}
                onChange={(e) => setNewSpice({ ...newSpice, default_unit: e.target.value as UnitType })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="kg">Kilograms (kg)</option>
                <option value="g">Grams (g)</option>
                <option value="sack_25kg">25kg Bulk Sack</option>
                <option value="sack_50kg">50kg Bulk Sack</option>
                <option value="pouch_500g">500g Pouch</option>
                <option value="jar_100g">100g Jar</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Reorder Level (kg)</label>
              <input
                type="number"
                step="0.5"
                value={newSpice.reorder_level_kg}
                onChange={(e) => setNewSpice({ ...newSpice, reorder_level_kg: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Selling Price (KSh/kg)</label>
              <input
                type="number"
                step="0.5"
                value={newSpice.selling_price_per_kg}
                onChange={(e) => setNewSpice({ ...newSpice, selling_price_per_kg: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Max Moisture Target (%)</label>
              <input
                type="number"
                step="0.1"
                value={newSpice.target_moisture_max}
                onChange={(e) => setNewSpice({ ...newSpice, target_moisture_max: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddSpice(false)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">
              Save SKU
            </button>
          </div>
        </form>
      </Modal>

      {/* Direct Batch Intake Modal */}
      <Modal open={showAddBatch} onClose={() => setShowAddBatch(false)} title="Log Direct Batch Intake" size="lg">
        <form onSubmit={handleCreateBatch} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Spice SKU</label>
              <select
                value={newBatch.spice_id}
                onChange={(e) => setNewBatch({ ...newBatch, spice_id: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                {spices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sku} — {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Supplier</label>
              <select
                value={newBatch.supplier_id}
                onChange={(e) => setNewBatch({ ...newBatch, supplier_id: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="">Direct / Unassigned</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} ({sup.origin_country})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Quantity</label>
              <input
                type="number"
                step="0.01"
                required
                value={newBatch.quantity}
                onChange={(e) => setNewBatch({ ...newBatch, quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Unit</label>
              <select
                value={newBatch.unit}
                onChange={(e) => setNewBatch({ ...newBatch, unit: e.target.value as UnitType })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="sack_25kg">25kg Sack</option>
                <option value="sack_50kg">50kg Sack</option>
                <option value="kg">Kilograms (kg)</option>
                <option value="g">Grams (g)</option>
                <option value="pouch_500g">500g Pouch</option>
                <option value="jar_100g">100g Jar</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Origin Location</label>
              <input
                required
                placeholder="e.g. Idukki, Kerala, India"
                value={newBatch.origin_location}
                onChange={(e) => setNewBatch({ ...newBatch, origin_location: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Landed Cost (KSh/kg)</label>
              <input
                type="number"
                step="0.1"
                value={newBatch.landed_cost_per_kg}
                onChange={(e) => setNewBatch({ ...newBatch, landed_cost_per_kg: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Moisture (%)</label>
              <input
                type="number"
                step="0.1"
                value={newBatch.moisture_pct}
                onChange={(e) => setNewBatch({ ...newBatch, moisture_pct: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Warehouse Bin</label>
              <input
                value={newBatch.warehouse_bin}
                onChange={(e) => setNewBatch({ ...newBatch, warehouse_bin: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddBatch(false)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">
              Create Traceable Batch
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust / Wastage Modal */}
      <Modal
        open={Boolean(adjustBatch)}
        onClose={() => setAdjustBatch(null)}
        title={`Adjust Batch — ${adjustBatch?.batch_number || ''}`}
        subtitle={adjustBatch ? `${adjustBatch.spice_name} (Remaining: ${formatWeight(adjustBatch.remaining_grams)})` : ''}
        size="md"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Type</label>
              <select
                value={adjustForm.adjustment_type}
                onChange={(e) => setAdjustForm({ ...adjustForm, adjustment_type: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="WASTAGE">Wastage / Spillage</option>
                <option value="DEDUCT">Manual Deduction</option>
                <option value="ADD">Add Correction</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Quantity</label>
              <input
                type="number"
                step="0.01"
                required
                value={adjustForm.quantity}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Unit</label>
              <select
                value={adjustForm.unit}
                onChange={(e) => setAdjustForm({ ...adjustForm, unit: e.target.value as UnitType })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="kg">kg</option>
                <option value="g">g</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Reason / Audit Note</label>
            <input
              required
              placeholder="e.g. Lab moisture sample or sifting dust loss"
              value={adjustForm.notes}
              onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdjustBatch(null)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">
              Apply Adjustment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
