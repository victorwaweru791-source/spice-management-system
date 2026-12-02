import React, { useEffect, useState } from 'react';
import { Flame, Plus, Play, CheckCircle2, AlertCircle, GitBranch } from 'lucide-react';
import { api } from '../api/client';
import { ProductionRun, Recipe, Spice } from '../types';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatWeight, statusBadgeClass } from '../utils/format';

export function BlendingPage({ onOpenTraceability }: { onOpenTraceability: (batchId: number) => void }) {
  const { user } = useAuth();
  const canProduce = user?.role === 'Admin' || user?.role === 'Warehouse Manager';

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [runs, setRuns] = useState<ProductionRun[]>([]);
  const [spices, setSpices] = useState<Spice[]>([]);
  const [loading, setLoading] = useState(true);

  // Launch Production Modal
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [targetKg, setTargetKg] = useState(10);
  const [actualOutputKg, setActualOutputKg] = useState(9.6);
  const [fefoPreview, setFefoPreview] = useState<any>(null);
  const [runNotes, setRunNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // New Recipe Modal
  const [showNewRecipe, setShowNewRecipe] = useState(false);
  const [recipeForm, setRecipeForm] = useState({
    code: '',
    name: '',
    output_spice_id: '',
    expected_yield_pct: 96,
    process_steps: 'Dry Roast -> Cryo-Grind -> Ribbon Blend -> Sieve -> Pack',
    ingredients: [
      { spice_id: '', ratio_pct: 60, prep_note: 'Primary base' },
      { spice_id: '', ratio_pct: 40, prep_note: 'Secondary spice' },
    ],
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [recRes, runRes, spRes] = await Promise.all([
        api<{ recipes: Recipe[] }>('/production/recipes'),
        api<{ runs: ProductionRun[] }>('/production/runs'),
        api<{ spices: Spice[] }>('/inventory/spices'),
      ]);
      setRecipes(recRes.recipes);
      setRuns(runRes.runs);
      setSpices(spRes.spices);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function openRunModal(recipe: Recipe) {
    setSelectedRecipe(recipe);
    setTargetKg(10);
    setActualOutputKg(Number((10 * (recipe.expected_yield_pct / 100)).toFixed(2)));
    setRunNotes('');
    setErrorMsg('');
    setFefoPreview(null);
    await loadPreview(recipe.id, 10);
  }

  async function loadPreview(recipeId: number, kg: number) {
    if (kg <= 0) return;
    try {
      const res = await api('/production/preview-fefo', {
        method: 'POST',
        body: { recipe_id: recipeId, target_input_kg: kg },
      });
      setFefoPreview(res);
    } catch {
      setFefoPreview(null);
    }
  }

  async function handleExecuteRun(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRecipe) return;
    setErrorMsg('');
    try {
      await api('/production/runs', {
        method: 'POST',
        body: {
          recipe_id: selectedRecipe.id,
          target_input_kg: targetKg,
          actual_output_kg: actualOutputKg,
          complete_immediately: true,
          notes: runNotes,
        },
      });
      setSelectedRecipe(null);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  async function handleCreateRecipe(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/production/recipes', {
        method: 'POST',
        body: {
          ...recipeForm,
          output_spice_id: Number(recipeForm.output_spice_id),
          ingredients: recipeForm.ingredients.map((i) => ({
            spice_id: Number(i.spice_id),
            ratio_pct: Number(i.ratio_pct),
            prep_note: i.prep_note,
          })),
        },
      });
      setShowNewRecipe(false);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  const rawSpices = spices.filter((s) => !s.is_blend);
  const blendSpices = spices.filter((s) => s.is_blend);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-stone-900">Proprietary Blend Formulations (BOM)</h2>
          <p className="text-xs text-stone-500">
            Standardized spice ratios with automatic FEFO raw batch deduction and grinding/drying yield tracking
          </p>
        </div>
        {canProduce && (
          <button
            onClick={() => {
              setErrorMsg('');
              if (blendSpices[0] && rawSpices.length >= 2) {
                setRecipeForm((prev) => ({
                  ...prev,
                  output_spice_id: String(blendSpices[0].id),
                  ingredients: [
                    { spice_id: String(rawSpices[0].id), ratio_pct: 60, prep_note: 'Primary base' },
                    { spice_id: String(rawSpices[1].id), ratio_pct: 40, prep_note: 'Aromatic accent' },
                  ],
                }));
              }
              setShowNewRecipe(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New Blend BOM
          </button>
        )}
      </div>

      {/* Recipes Grid */}
      {loading ? (
        <div className="py-12 text-center text-sm text-stone-500">Loading formulations...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {recipes.map((r) => (
            <div key={r.id} className="bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={r.image_url || '/images/spices/garam-masala.jpg'}
                      alt={r.name}
                      className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0"
                    />
                    <div>
                      <span className="font-mono text-[11px] font-semibold text-saffron-700 bg-saffron-50 px-2 py-0.5 rounded-md border border-saffron-200">
                        {r.code}
                      </span>
                      <h3 className="text-base font-semibold text-stone-900 mt-1">{r.name}</h3>
                      <p className="text-xs text-stone-500">
                        SKU: <span className="font-mono">{r.output_sku}</span> · Est. Yield{' '}
                        <strong>{r.expected_yield_pct}%</strong>
                      </p>
                    </div>
                  </div>
                  <Flame className="w-5 h-5 text-saffron-600 shrink-0" />
                </div>

                <div className="mt-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    Bill of Materials (100%)
                  </div>
                  {r.ingredients.map((ing) => (
                    <div key={ing.id} className="text-xs">
                      <div className="flex justify-between text-stone-800">
                        <span className="truncate pr-2">{ing.spice_name}</span>
                        <span className="font-mono font-semibold tabular-nums">{ing.ratio_pct}%</span>
                      </div>
                      <div className="w-full bg-stone-100 h-1.5 rounded-full overflow-hidden mt-1">
                        <div className="bg-saffron-500 h-full rounded-full" style={{ width: `${ing.ratio_pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 pt-3 border-t border-stone-100 text-[11px] text-stone-500">
                  {r.process_steps}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-200 flex items-center justify-between">
                <div className="text-xs">
                  <span className="text-stone-400">Est. Cost / Sell:</span>{' '}
                  <strong className="tabular-nums text-stone-900">
                    {formatCurrency(r.estimated_cost_per_kg)} / {formatCurrency(r.selling_price_per_kg)}
                  </strong>
                </div>
                {canProduce && (
                  <button
                    onClick={() => openRunModal(r)}
                    className="px-3 py-1.5 rounded-xl bg-saffron-600 hover:bg-saffron-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Produce Batch
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Production Run History */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-stone-900 mb-3">Production Runs &amp; Yield Shrinkage Log</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 text-left">
                <th className="py-2.5 px-2">Run # &amp; Date</th>
                <th className="py-2.5 px-2">Formula / Output Batch</th>
                <th className="py-2.5 px-2 text-right">Raw Input</th>
                <th className="py-2.5 px-2 text-right">Actual Output</th>
                <th className="py-2.5 px-2 text-right">Yield / Loss</th>
                <th className="py-2.5 px-2">Source Raw Batches (FEFO)</th>
                <th className="py-2.5 px-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {runs.map((run) => (
                <tr key={run.id} className="hover:bg-stone-50/70 align-top">
                  <td className="py-3 px-2">
                    <div className="font-mono font-bold text-stone-900">{run.run_number}</div>
                    <div className="text-[11px] text-stone-400">{run.scheduled_date}</div>
                  </td>
                  <td className="py-3 px-2">
                    <div className="font-semibold text-stone-900">{run.recipe_name}</div>
                    {run.output_batch_id && (
                      user?.role === 'Admin' ? (
                        <button
                          onClick={() => onOpenTraceability(run.output_batch_id!)}
                          className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-saffron-700 hover:underline"
                        >
                          <GitBranch className="w-3 h-3" />
                          {run.output_batch_number}
                        </button>
                      ) : (
                        <span className="mt-0.5 block font-mono text-[11px] text-stone-500">
                          {run.output_batch_number}
                        </span>
                      )
                    )}
                  </td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums">
                    {formatWeight(run.target_input_grams)}
                  </td>
                  <td className="py-3 px-2 text-right font-mono font-semibold tabular-nums text-stone-900">
                    {run.actual_output_grams ? formatWeight(run.actual_output_grams) : '—'}
                  </td>
                  <td className="py-3 px-2 text-right tabular-nums">
                    <div className="font-semibold text-emerald-700">{run.yield_pct}%</div>
                    <div className="text-[11px] text-stone-500">-{formatWeight(run.weight_loss_grams)} loss</div>
                  </td>
                  <td className="py-3 px-2">
                    <div className="flex flex-wrap gap-1">
                      {run.consumptions.map((c) => (
                        <span
                          key={c.id}
                          className="px-1.5 py-0.5 bg-stone-100 border border-stone-200 rounded font-mono text-[10px] text-stone-700"
                        >
                          {c.batch_number} ({(c.grams_consumed / 1000).toFixed(2)}kg)
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-2 text-right">
                    <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${statusBadgeClass(run.status)}`}>
                      {run.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Execute Production Run Modal */}
      <Modal
        open={Boolean(selectedRecipe)}
        onClose={() => setSelectedRecipe(null)}
        title={`Execute Blend Production — ${selectedRecipe?.name || ''}`}
        subtitle="Automatically allocates QA-passed raw spices using FEFO and records yield/grinding shrinkage"
        size="lg"
      >
        {selectedRecipe && (
          <form onSubmit={handleExecuteRun} className="space-y-4 text-xs">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF7F2] p-4 rounded-xl border border-stone-200">
              <div>
                <label className="block font-medium text-stone-700 mb-1">Raw Input Weight (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={targetKg}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setTargetKg(val);
                    setActualOutputKg(Number((val * (selectedRecipe.expected_yield_pct / 100)).toFixed(2)));
                    loadPreview(selectedRecipe.id, val);
                  }}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Actual Output Yield (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={actualOutputKg}
                  onChange={(e) => setActualOutputKg(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Calculated Yield &amp; Loss</label>
                <div className="px-3 py-2 rounded-lg bg-white border border-stone-200 font-mono">
                  <strong className="text-emerald-700">
                    {targetKg > 0 ? ((actualOutputKg / targetKg) * 100).toFixed(1) : '0'}%
                  </strong>{' '}
                  <span className="text-stone-500">
                    (-{(targetKg - actualOutputKg).toFixed(2)} kg loss)
                  </span>
                </div>
              </div>
            </div>

            {/* Live FEFO Allocation Preview */}
            {fefoPreview && (
              <div className="border border-stone-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-stone-800">FEFO Raw Ingredient Allocation Plan</span>
                  {fefoPreview.canProduce ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Stock Sufficient
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                      <AlertCircle className="w-3.5 h-3.5" /> Insufficient QA-Passed Stock
                    </span>
                  )}
                </div>
                <div className="divide-y divide-stone-100">
                  {fefoPreview.plan.map((item: any) => (
                    <div key={item.spice_id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-stone-900">{item.spice_name}</span>{' '}
                        <span className="text-stone-400">({item.ratio_pct}%)</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {item.allocations.map((a: any) => (
                            <span key={a.batch_id} className="px-1.5 py-0.5 bg-amber-50 border border-amber-200 rounded font-mono text-[10px]">
                              {a.batch_number}: {(a.grams / 1000).toFixed(2)}kg (exp {a.expiry_date})
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <div className={item.fulfilled ? 'text-stone-900 font-semibold' : 'text-red-600 font-bold'}>
                          Need {(item.required_grams / 1000).toFixed(2)} kg
                        </div>
                        <div className="text-[10px] text-stone-400">
                          Avail: {(item.available_grams / 1000).toFixed(2)} kg
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block font-medium text-stone-700 mb-1">Production Notes</label>
              <input
                value={runNotes}
                onChange={(e) => setRunNotes(e.target.value)}
                placeholder="Roasting temp, sieve mesh, operator notes..."
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelectedRecipe(null)} className="px-4 py-2 rounded-lg bg-stone-100">
                Cancel
              </button>
              <button
                type="submit"
                disabled={fefoPreview && !fefoPreview.canProduce}
                className="px-4 py-2 rounded-lg bg-saffron-600 hover:bg-saffron-700 disabled:opacity-50 text-white font-medium"
              >
                Deduct FEFO &amp; Complete Blend Batch
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* New Blend Recipe Modal */}
      <Modal open={showNewRecipe} onClose={() => setShowNewRecipe(false)} title="Create Proprietary Blend BOM" size="lg">
        <form onSubmit={handleCreateRecipe} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">BOM Code</label>
              <input
                required
                placeholder="BOM-CHAI-04"
                value={recipeForm.code}
                onChange={(e) => setRecipeForm({ ...recipeForm, code: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Formula Name</label>
              <input
                required
                placeholder="Kashmiri Chai Masala"
                value={recipeForm.name}
                onChange={(e) => setRecipeForm({ ...recipeForm, name: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Output Blend SKU</label>
              <select
                required
                value={recipeForm.output_spice_id}
                onChange={(e) => setRecipeForm({ ...recipeForm, output_spice_id: e.target.value })}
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
              <label className="block font-medium text-stone-700 mb-1">Expected Yield (%)</label>
              <input
                type="number"
                step="0.5"
                value={recipeForm.expected_yield_pct}
                onChange={(e) => setRecipeForm({ ...recipeForm, expected_yield_pct: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-stone-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-stone-800">
                Ingredients (Total:{' '}
                {recipeForm.ingredients.reduce((s, i) => s + Number(i.ratio_pct || 0), 0)}%)
              </span>
              <button
                type="button"
                onClick={() =>
                  setRecipeForm((prev) => ({
                    ...prev,
                    ingredients: [
                      ...prev.ingredients,
                      { spice_id: String(rawSpices[0]?.id || ''), ratio_pct: 0, prep_note: '' },
                    ],
                  }))
                }
                className="text-saffron-700 font-semibold hover:underline"
              >
                + Add Ingredient
              </button>
            </div>
            {recipeForm.ingredients.map((ing, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={ing.spice_id}
                  onChange={(e) => {
                    const copy = [...recipeForm.ingredients];
                    copy[idx].spice_id = e.target.value;
                    setRecipeForm({ ...recipeForm, ingredients: copy });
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
                  value={ing.ratio_pct}
                  onChange={(e) => {
                    const copy = [...recipeForm.ingredients];
                    copy[idx].ratio_pct = Number(e.target.value);
                    setRecipeForm({ ...recipeForm, ingredients: copy });
                  }}
                  placeholder="%"
                  className="col-span-2 px-2.5 py-2 border border-stone-300 rounded-lg font-mono"
                />
                <input
                  value={ing.prep_note}
                  onChange={(e) => {
                    const copy = [...recipeForm.ingredients];
                    copy[idx].prep_note = e.target.value;
                    setRecipeForm({ ...recipeForm, ingredients: copy });
                  }}
                  placeholder="Prep note"
                  className="col-span-5 px-2.5 py-2 border border-stone-300 rounded-lg"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNewRecipe(false)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">
              Save Blend Formula
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
