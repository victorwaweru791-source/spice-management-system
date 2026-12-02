import { useEffect, useState } from 'react';
import { TrendingUp, Flame, Gauge, AlertOctagon, Boxes, DollarSign, Clock } from 'lucide-react';
import { api } from '../api/client';
import { formatCurrency } from '../utils/format';

export function AnalyticsPage() {
  const [reports, setReports] = useState<any>(null);
  const [dash, setDash] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api('/analytics/reports'), api('/analytics/dashboard')])
      .then(([r, d]) => {
        setReports(r);
        setDash(d);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !reports) {
    return <div className="py-12 text-center text-sm text-stone-500">Generating spice analytics...</div>;
  }

  const { profitMargins, wastage, stockVelocity } = reports;
  const totalShrinkKg = wastage.productionShrinkage.reduce((s: number, r: any) => s + r.loss_kg, 0);
  const kpis = dash?.kpis;

  return (
    <div className="space-y-6">
      {kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-stone-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>Stock Ready</span>
              <Boxes className="w-4 h-4 text-saffron-500" />
            </div>
            <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
              {kpis.available_kg.toLocaleString()} kg
            </div>
            <div className="text-xs text-stone-500 mt-1">{kpis.active_batches} active batches</div>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>Inventory Valuation</span>
              <DollarSign className="w-4 h-4 text-cardamom-600" />
            </div>
            <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
              {formatCurrency(kpis.inventory_value)}
            </div>
            <div className="text-xs text-stone-500 mt-1">Landed KES cost basis</div>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>Revenue &amp; Gross Profit</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
              {formatCurrency(kpis.total_revenue)}
            </div>
            <div className="text-xs text-emerald-700 font-medium mt-1 tabular-nums">
              {formatCurrency(kpis.gross_profit)} profit ({kpis.gross_margin_pct}% margin)
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-stone-500">
              <span>FEFO &amp; Stock Alerts</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
              {kpis.expiring_soon_count + kpis.low_stock_count + kpis.qa_attention_count}
            </div>
            <div className="text-xs text-stone-500 mt-1">
              {kpis.expiring_soon_count} expiring · {kpis.low_stock_count} low · {kpis.qa_attention_count} QA hold
            </div>
          </div>
        </div>
      )}
      {/* 1. Profit Margin Analysis per Spice & Blend */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              Profit Margin Analysis per Spice &amp; Blend
            </h2>
            <p className="text-xs text-stone-500">Realized sales revenue vs landed batch COGS and target catalog margin</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 text-left">
                <th className="py-2.5 px-2">SKU &amp; Spice</th>
                <th className="py-2.5 px-2 text-right">Volume Sold</th>
                <th className="py-2.5 px-2 text-right">Revenue</th>
                <th className="py-2.5 px-2 text-right">Landed COGS</th>
                <th className="py-2.5 px-2 text-right">Gross Profit</th>
                <th className="py-2.5 px-2 w-44">Margin %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {profitMargins.map((m: any) => (
                <tr key={m.id} className="hover:bg-stone-50/70">
                  <td className="py-2.5 px-2">
                    <div className="font-semibold text-stone-900">
                      {m.name}{' '}
                      {m.is_blend ? (
                        <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-800">Blend</span>
                      ) : null}
                    </div>
                    <div className="font-mono text-[11px] text-stone-400">{m.sku}</div>
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums">{m.kg_sold} kg</td>
                  <td className="py-2.5 px-2 text-right tabular-nums font-medium">{formatCurrency(m.revenue)}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums text-stone-500">{formatCurrency(m.cogs)}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-emerald-700">
                    {formatCurrency(m.gross_profit)}
                  </td>
                  <td className="py-2.5 px-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-stone-100 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-cardamom-600 h-full rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, m.margin_pct))}%` }}
                        />
                      </div>
                      <span className="font-mono font-semibold tabular-nums w-11 text-right">{m.margin_pct}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. Fast vs Slow Moving Stock & Demand Forecasting */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-saffron-600" />
            Stock Velocity &amp; 30-Day Demand Forecasting
          </h2>
          <p className="text-xs text-stone-500">
            Classifies fast vs. slow movers based on 30-day production + sales outflow with +15% seasonal reorder buffer
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 text-left">
                <th className="py-2.5 px-2">Spice / Blend</th>
                <th className="py-2.5 px-2">Velocity Tier</th>
                <th className="py-2.5 px-2 text-right">On Hand</th>
                <th className="py-2.5 px-2 text-right">30d Outflow</th>
                <th className="py-2.5 px-2 text-right">Days of Supply</th>
                <th className="py-2.5 px-2 text-right">Projected 30d</th>
                <th className="py-2.5 px-2 text-right">Suggested Reorder</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {stockVelocity.map((v: any) => (
                <tr key={v.id} className="hover:bg-stone-50/70">
                  <td className="py-2.5 px-2">
                    <div className="font-semibold text-stone-900">{v.name}</div>
                    <div className="font-mono text-[11px] text-stone-400">{v.sku}</div>
                  </td>
                  <td className="py-2.5 px-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        v.velocity_tier === 'Fast-Moving'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : v.velocity_tier === 'Steady'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-stone-100 text-stone-600 border-stone-200'
                      }`}
                    >
                      {v.velocity_tier}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums">{v.current_kg} kg</td>
                  <td className="py-2.5 px-2 text-right tabular-nums font-medium">{v.outflow_30d_kg} kg</td>
                  <td className="py-2.5 px-2 text-right tabular-nums">
                    {v.days_of_supply >= 999 ? '∞' : `${v.days_of_supply}d`}
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums">{v.projected_30d_demand_kg} kg</td>
                  <td className="py-2.5 px-2 text-right tabular-nums">
                    {v.suggested_reorder_kg > 0 ? (
                      <span className="font-bold text-saffron-700">+{v.suggested_reorder_kg} kg</span>
                    ) : (
                      <span className="text-stone-400">Optimal</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Wastage & Shrinkage Report */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2 mb-3">
            <Flame className="w-4 h-4 text-amber-600" />
            Grinding &amp; Roasting Shrinkage ({totalShrinkKg.toFixed(2)} kg total)
          </h3>
          <div className="space-y-2 text-xs">
            {wastage.productionShrinkage.map((r: any) => (
              <div key={r.run_number} className="p-3 rounded-xl bg-[#FAF7F2] border border-stone-200 flex justify-between items-center">
                <div>
                  <div className="font-semibold text-stone-900">{r.recipe_name}</div>
                  <div className="font-mono text-[11px] text-stone-500">
                    {r.run_number} · Input {r.input_kg} kg → Output {r.output_kg} kg
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-amber-800 tabular-nums">-{r.loss_kg} kg loss</div>
                  <div className="text-[11px] text-emerald-700 font-medium">{r.yield_pct}% yield</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2 mb-3">
            <AlertOctagon className="w-4 h-4 text-red-600" />
            Lab Wastage &amp; Quarantine Risk Exposure
          </h3>
          <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs flex justify-between items-center mb-3">
            <span className="text-orange-900 font-medium">Quarantined / Failed Inventory at Risk</span>
            <strong className="text-orange-950 tabular-nums">
              {wastage.quarantined_kg} kg ({formatCurrency(wastage.quarantined_value)})
            </strong>
          </div>
          <div className="space-y-2 text-xs">
            {wastage.wastageEntries.length === 0 ? (
              <p className="text-stone-500">No wastage write-offs logged.</p>
            ) : (
              wastage.wastageEntries.map((w: any) => (
                <div key={w.id} className="p-2.5 rounded-xl border border-stone-200 flex justify-between items-center">
                  <div>
                    <div className="font-medium text-stone-900">
                      {w.spice_name} <span className="font-mono text-stone-400">({w.batch_number})</span>
                    </div>
                    <div className="text-stone-500">{w.notes}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-red-700">-{w.loss_kg} kg</div>
                    <div className="text-[11px] text-stone-500">{formatCurrency(w.loss_value)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
