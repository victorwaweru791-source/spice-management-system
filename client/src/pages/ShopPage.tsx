import React, { useEffect, useState } from 'react';
import {
  ShoppingCart,
  Plus,
  Boxes,
  AlertTriangle,
  ShieldCheck,
  Check,
  HeartPulse,
  Utensils,
  Info,
} from 'lucide-react';
import { api } from '../api/client';
import { Spice, SpicePack, UnitType } from '../types';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatWeight, UNIT_GRAMS, UNIT_SHORT } from '../utils/format';

export interface CartItem {
  spice: Spice;
  pack?: SpicePack;
  quantity: number;
  unit: UnitType;
}

const CATEGORIES = ['All', 'Whole Spice', 'Ground Spice', 'Seed & Pod', 'Herb & Leaf', 'Signature Blend', 'Cereal & Grain'];

export function ShopPage({
  searchQuery,
  onAddToCart,
  onViewBatches,
}: {
  searchQuery: string;
  onAddToCart: (spice: Spice, quantity: number, unit: UnitType, pack?: SpicePack) => void;
  onViewBatches: (spiceName: string) => void;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [spices, setSpices] = useState<Spice[]>([]);
  const [category, setCategory] = useState('All');
  const [selectedPacks, setSelectedPacks] = useState<Record<number, number>>({});
  const [selectedUnits, setSelectedUnits] = useState<Record<number, UnitType>>({});
  const [justAddedId, setJustAddedId] = useState<number | null>(null);
  const [detailSpice, setDetailSpice] = useState<Spice | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const [showAddSpice, setShowAddSpice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [newSpice, setNewSpice] = useState({
    sku: '',
    name: '',
    botanical_name: '',
    category: 'Whole Spice',
    default_unit: 'g' as UnitType,
    reorder_level_kg: 5,
    selling_price_per_kg: 1500,
    standard_cost_per_kg: 800,
    image_url: '/images/spices/smoked-paprika.jpg',
    description: '',
    culinary_uses: '',
    health_benefits: '',
  });

  async function loadAll() {
    setLoading(true);
    setFetchError('');
    try {
      const sRes = await api<{ spices: Spice[] }>('/inventory/spices');
      setSpices(Array.isArray(sRes.spices) ? sRes.spices : []);
    } catch (err: any) {
      setFetchError(
        err?.message || 'Could not load spices from the server. Check VITE_API_URL and backend status.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const filtered = spices.filter((s) => {
    const matchCat = category === 'All' || s.category === category;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.sku.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      (s.culinary_uses || '').toLowerCase().includes(q) ||
      (s.health_benefits || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  function getSelectedPack(spice: Spice): SpicePack | undefined {
    const packs = spice.packs || [];
    if (packs.length === 0) return undefined;
    const chosenId = selectedPacks[spice.id];
    return packs.find((p) => p.id === chosenId) || packs.find((p) => p.is_default) || packs[0];
  }

  function getUnit(spice: Spice): UnitType {
    return selectedUnits[spice.id] || spice.default_unit || 'kg';
  }

  function handleQuickAdd(spice: Spice) {
    const pack = getSelectedPack(spice);
    const unit = pack ? 'g' : getUnit(spice);
    onAddToCart(spice, 1, unit, pack);
    setJustAddedId(spice.id);
    setTimeout(() => setJustAddedId((curr) => (curr === spice.id ? null : curr)), 1100);
  }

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

  return (
    <div className="space-y-5">
      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                category === cat
                  ? 'bg-saffron-500 text-white shadow-2xs'
                  : 'bg-white border border-stone-200 text-stone-700 hover:border-saffron-500'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {isAdmin && (
          <button
            onClick={() => {
              setErrorMsg('');
              setShowAddSpice(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Spice Product
          </button>
        )}
      </div>

      {/* Product Cards Grid */}
      {loading ? (
        <div className="py-16 text-center text-sm text-stone-500">Loading spice catalog...</div>
      ) : fetchError ? (
        <div className="py-12 px-4 text-center bg-white rounded-2xl border border-red-200 space-y-3">
          <div className="text-sm font-semibold text-red-700">{fetchError}</div>
          <button
            type="button"
            onClick={loadAll}
            className="px-4 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs font-bold"
          >
            Retry Loading Spices
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-stone-200 text-sm text-stone-500">
          No spices matched "{searchQuery}".
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((spice) => {
            const pack = getSelectedPack(spice);
            const unit = getUnit(spice);
            const price = pack
              ? pack.price_kes
              : spice.selling_price_per_kg * (UNIT_GRAMS[unit] / 1000);
            const isAdded = justAddedId === spice.id;
            const outOfStock = spice.available_grams <= 0;

            return (
              <div
                key={spice.id}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden hover:shadow-md transition flex flex-col justify-between group"
              >
                <div>
                  {/* Product Image (click to read full Uses & Health Benefits) */}
                  <div
                    onClick={() => setDetailSpice(spice)}
                    className="relative h-48 bg-[#FAF7F2] overflow-hidden border-b border-stone-100 cursor-pointer"
                  >
                    <img
                      src={spice.image_url || '/images/spices/garam-masala.jpg'}
                      alt={spice.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white/90 backdrop-blur text-[10px] font-semibold text-stone-700 border border-stone-200">
                      {spice.category}
                    </span>
                    {spice.low_stock ? (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-bold inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Low Stock
                      </span>
                    ) : (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> QA Ready
                      </span>
                    )}
                  </div>

                  {/* Product Info */}
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        onClick={() => setDetailSpice(spice)}
                        className="font-bold text-base text-stone-900 line-clamp-1 cursor-pointer hover:text-saffron-600"
                      >
                        {spice.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setDetailSpice(spice)}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold hover:bg-emerald-100 transition"
                      >
                        <Info className="w-3.5 h-3.5" /> Description
                      </button>
                    </div>

                    <div className="flex items-baseline justify-between pt-0.5">
                      <div>
                        <div className="text-xl font-extrabold text-saffron-700 tabular-nums">
                          {formatCurrency(price)}
                        </div>
                        <div className="text-[11px] text-stone-500 font-medium">
                          {pack ? `${pack.label} pack` : `per ${UNIT_SHORT[unit]}`}
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="text-right text-[11px] text-stone-600 tabular-nums">
                          <strong className="text-stone-900">{formatWeight(spice.available_grams)}</strong>
                          <div>in stock</div>
                        </div>
                      )}
                    </div>

                    {/* Pack Size Selector Pills */}
                    {spice.packs && spice.packs.length > 0 ? (
                      <div className="pt-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-1.5">
                          Select Pack Size
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {spice.packs.map((p) => {
                            const active = pack?.id === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  setSelectedPacks((prev) => ({ ...prev, [spice.id]: p.id }))
                                }
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition tabular-nums ${
                                  active
                                    ? 'bg-saffron-500 text-white border-saffron-500 shadow-2xs'
                                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-saffron-500'
                                }`}
                              >
                                {p.label} · KSh {p.price_kes}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="pt-1">
                        <select
                          value={unit}
                          onChange={(e) =>
                            setSelectedUnits((prev) => ({ ...prev, [spice.id]: e.target.value as UnitType }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-stone-50 font-medium text-stone-800 focus:outline-none focus:ring-1 focus:ring-saffron-500"
                        >
                          <option value="kg">1 kg ({formatCurrency(spice.selling_price_per_kg)})</option>
                          <option value="pouch_500g">500g ({formatCurrency(spice.selling_price_per_kg * 0.5)})</option>
                          <option value="jar_100g">100g ({formatCurrency(spice.selling_price_per_kg * 0.1)})</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="px-4 pb-4 flex items-center gap-2">
                  <button
                    disabled={outOfStock}
                    onClick={() => handleQuickAdd(spice)}
                    className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shadow-2xs ${
                      isAdded
                        ? 'bg-emerald-600 text-white'
                        : 'bg-saffron-500 hover:bg-saffron-600 disabled:bg-stone-200 disabled:text-stone-400 text-white'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-4 h-4" /> Added!
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="w-4 h-4" />
                        {outOfStock ? 'Out of Stock' : `Add ${pack ? pack.label : ''} to Cart`}
                      </>
                    )}
                  </button>
                  {isAdmin && (
                    <button
                      onClick={() => onViewBatches(spice.name)}
                      className="p-2.5 rounded-xl border border-stone-200 hover:border-saffron-500 text-stone-600 hover:text-saffron-600 transition"
                      title="View Batches & QR Codes"
                    >
                      <Boxes className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Spice Guide: How It Is Used & Body Benefits Modal */}
      <Modal
        open={Boolean(detailSpice)}
        onClose={() => setDetailSpice(null)}
        title={detailSpice?.name || ''}
        subtitle={detailSpice ? `${detailSpice.category} · ${detailSpice.botanical_name}` : ''}
        size="lg"
      >
        {detailSpice && (() => {
          const pack = getSelectedPack(detailSpice);
          const price = pack ? pack.price_kes : detailSpice.selling_price_per_kg;
          return (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <img
                  src={detailSpice.image_url || '/images/spices/garam-masala.jpg'}
                  alt={detailSpice.name}
                  className="sm:col-span-5 w-full h-48 object-cover rounded-2xl border border-stone-200"
                />
                <div className="sm:col-span-7 space-y-3">
                  <p className="text-sm text-stone-700 leading-relaxed">{detailSpice.description}</p>

                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-stone-500">Selected Pack Price</span>
                      <span className="text-xl font-extrabold text-saffron-700 tabular-nums">
                        {formatCurrency(price)} {pack ? `(${pack.label})` : ''}
                      </span>
                    </div>
                    {detailSpice.packs && detailSpice.packs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {detailSpice.packs.map((p) => {
                          const active = pack?.id === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                setSelectedPacks((prev) => ({ ...prev, [detailSpice.id]: p.id }))
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                                active
                                  ? 'bg-saffron-500 text-white border-saffron-500'
                                  : 'bg-white text-stone-700 border-stone-200 hover:border-saffron-500'
                              }`}
                            >
                              {p.label} · KSh {p.price_kes}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-stone-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-saffron-700">
                    <Utensils className="w-4 h-4" />
                    How It Is Used
                  </div>
                  <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                    {detailSpice.culinary_uses || 'Use in everyday cooking, teas, marinades, and seasoning.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                    <HeartPulse className="w-4 h-4 text-emerald-600" />
                    What It Helps in the Body
                  </div>
                  <p className="text-xs sm:text-sm text-emerald-950 leading-relaxed">
                    {detailSpice.health_benefits || 'Provides natural botanical antioxidants and wellness support.'}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDetailSpice(null)}
                  className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={detailSpice.available_grams <= 0}
                  onClick={() => {
                    handleQuickAdd(detailSpice);
                    setDetailSpice(null);
                  }}
                  className="px-5 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ShoppingCart className="w-4 h-4" />
                  Add {pack ? pack.label : ''} to Cart
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Add Spice Modal */}
      <Modal open={showAddSpice} onClose={() => setShowAddSpice(false)} title="Add New Spice Product" size="lg">
        <form onSubmit={handleCreateSpice} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">SKU Code</label>
              <input
                required
                placeholder="e.g. SUN-COR-16"
                value={newSpice.sku}
                onChange={(e) => setNewSpice({ ...newSpice, sku: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Product Name</label>
              <input
                required
                placeholder="e.g. Coriander Powder"
                value={newSpice.name}
                onChange={(e) => setNewSpice({ ...newSpice, name: e.target.value })}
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
                <option>Seed &amp; Pod</option>
                <option>Herb &amp; Leaf</option>
                <option>Signature Blend</option>
                <option>Cereal &amp; Grain</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Product Photo</label>
              <select
                value={newSpice.image_url}
                onChange={(e) => setNewSpice({ ...newSpice, image_url: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="/images/spices/smoked-paprika.jpg">Paprika</option>
                <option value="/images/spices/mchuzi-mix.jpg">Mchuzi Mix</option>
                <option value="/images/spices/turmeric.jpg">Turmeric</option>
                <option value="/images/spices/hibiscus-powder.jpg">Hibiscus Powder</option>
                <option value="/images/spices/chia-seeds.jpg">Chia</option>
                <option value="/images/spices/flax-seeds.jpg">Flax</option>
                <option value="/images/spices/sea-salt.jpg">Sea Salt</option>
                <option value="/images/spices/sesame-seeds.jpg">Sesame</option>
                <option value="/images/spices/mint.jpg">Mint</option>
                <option value="/images/spices/star-anise.jpg">Star Anise</option>
                <option value="/images/spices/fenugreek.jpg">Fenugreek</option>
                <option value="/images/spices/garam-masala.jpg">Pilau</option>
                <option value="/images/spices/rosemary.jpg">Rosemary</option>
                <option value="/images/spices/fennel.jpg">Fennel</option>
                <option value="/images/spices/ceylon-cinnamon.jpg">Cinnamon</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Selling Price (KSh / kg)</label>
              <input
                type="number"
                required
                value={newSpice.selling_price_per_kg}
                onChange={(e) => setNewSpice({ ...newSpice, selling_price_per_kg: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Standard Cost (KSh / kg)</label>
              <input
                type="number"
                required
                value={newSpice.standard_cost_per_kg}
                onChange={(e) => setNewSpice({ ...newSpice, standard_cost_per_kg: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Short Description</label>
            <input
              placeholder="Aroma, origin, summary..."
              value={newSpice.description}
              onChange={(e) => setNewSpice({ ...newSpice, description: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">How It Is Used (Cooking &amp; Drinks)</label>
            <textarea
              rows={2}
              placeholder="Describe how customers use it in dishes or teas..."
              value={newSpice.culinary_uses}
              onChange={(e) => setNewSpice({ ...newSpice, culinary_uses: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">What It Helps in the Human Body</label>
            <textarea
              rows={2}
              placeholder="Describe key nutrients & wellness benefits..."
              value={newSpice.health_benefits}
              onChange={(e) => setNewSpice({ ...newSpice, health_benefits: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddSpice(false)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-500 text-white font-semibold">
              Save Product
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
