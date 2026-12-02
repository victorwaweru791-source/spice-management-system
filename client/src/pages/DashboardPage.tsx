import { useEffect, useState } from 'react';
import {
  Boxes,
  DollarSign,
  AlertTriangle,
  ShieldAlert,
  TrendingUp,
  Clock,
  ArrowUpRight,
  GitBranch,
} from 'lucide-react';
import { api } from '../api/client';
import { formatCurrency, formatWeight, qaBadgeClass } from '../utils/format';
import { NavKey } from '../components/Layout';

export function DashboardPage({
  onNavigate,
  onOpenTraceability,
}: {
  onNavigate: (page: NavKey) => void;
  onOpenTraceability: (batchId: number) => void;
}) {
  const [dash, setDash] = useState<any>(null);
  const [alerts, setAlerts] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api('/analytics/dashboard'), api('/inventory/alerts')])
      .then(([d, a]) => {
        setDash(d);
        setAlerts(a);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !dash) {
    return <div className="py-16 text-center text-sm text-stone-500">Loading operations command center...</div>;
  }

  const { kpis, recentMovements } = dash;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>QA-Passed Stock On Hand</span>
            <Boxes className="w-4 h-4 text-saffron-600" />
          </div>
          <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
            {kpis.available_kg.toLocaleString()} kg
          </div>
          <div className="text-xs text-stone-500 mt-1">
            Across {kpis.active_batches} active batches · {kpis.quarantine_kg} kg quarantined
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Inventory Landed Valuation</span>
            <DollarSign className="w-4 h-4 text-cardamom-600" />
          </div>
          <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
            {formatCurrency(kpis.inventory_value)}
          </div>
          <div className="text-xs text-stone-500 mt-1">
            Includes freight &amp; customs landed basis
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Sales Revenue &amp; Margin</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
            {formatCurrency(kpis.total_revenue)}
          </div>
          <div className="text-xs text-emerald-700 font-medium mt-1 tabular-nums">
            {formatCurrency(kpis.gross_profit)} gross profit ({kpis.gross_margin_pct}% margin)
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>FEFO &amp; Compliance Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-stone-900 mt-2 tabular-nums">
            {kpis.expiring_soon_count + kpis.low_stock_count + kpis.qa_attention_count}
          </div>
          <div className="text-xs text-stone-500 mt-1">
            {kpis.expiring_soon_count} expiring · {kpis.low_stock_count} low stock · {kpis.qa_attention_count} QA hold
          </div>
        </div>
      </div>

      {/* Alerts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* FEFO Expiring Soon */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              FEFO Priority (Expiring ≤ 45d)
            </h3>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs text-saffron-700 font-medium hover:underline inline-flex items-center gap-0.5"
            >
              Batches <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {alerts.expiringBatches.length === 0 ? (
            <p className="text-xs text-stone-500 py-4">All active batches have &gt;45 days shelf life.</p>
          ) : (
            <div className="space-y-2">
              {alerts.expiringBatches.map((b: any) => (
                <div
                  key={b.id}
                  onClick={() => onOpenTraceability(b.id)}
                  className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between cursor-pointer hover:bg-amber-100/60 transition"
                >
                  <div>
                    <div className="text-xs font-semibold text-stone-900">{b.spice_name}</div>
                    <div className="text-[11px] font-mono text-stone-600">
                      {b.batch_number} · {formatWeight(b.remaining_grams)}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-950 text-[11px] font-bold tabular-nums">
                    {b.days_to_expiry}d left
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Reorder Alerts */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-saffron-600" />
              Low-Stock Reorder Triggers
            </h3>
            <button
              onClick={() => onNavigate('procurement')}
              className="text-xs text-saffron-700 font-medium hover:underline inline-flex items-center gap-0.5"
            >
              Create PO <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {alerts.lowStockSpices.length === 0 ? (
            <p className="text-xs text-stone-500 py-4">All spice SKUs are above reorder thresholds.</p>
          ) : (
            <div className="space-y-2">
              {alerts.lowStockSpices.map((s: any) => (
                <div
                  key={s.id}
                  className="p-2.5 rounded-xl bg-orange-50/70 border border-orange-200 flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-semibold text-stone-900">{s.name}</div>
                    <div className="text-[11px] font-mono text-stone-500">
                      Min: {formatWeight(s.reorder_level_grams)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-orange-800 tabular-nums">
                      {formatWeight(s.available_grams)}
                    </div>
                    <div className="text-[10px] text-orange-700">Below par</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* QA Quarantine & Pending Hold */}
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              QA Holds &amp; Quarantine
            </h3>
            <button
              onClick={() => onNavigate('quality')}
              className="text-xs text-saffron-700 font-medium hover:underline inline-flex items-center gap-0.5"
            >
              Inspect <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {alerts.qaAlerts.length === 0 ? (
            <p className="text-xs text-stone-500 py-4">Zero batches in Quarantine or Pending QA.</p>
          ) : (
            <div className="space-y-2">
              {alerts.qaAlerts.map((b: any) => (
                <div
                  key={b.id}
                  className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-semibold text-stone-900">{b.spice_name}</div>
                    <div className="text-[11px] font-mono text-stone-500">
                      {b.batch_number} · Moisture {b.moisture_pct}% (max {b.target_moisture_max}%)
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[11px] rounded-full border font-medium ${qaBadgeClass(b.qa_status)}`}>
                    {b.qa_status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Stock Movement Ledger */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-stone-900">Recent Supply Chain Movements</h3>
            <p className="text-xs text-stone-500">Real-time ledger of PO receipts, FEFO blend deductions, production outputs &amp; dispatches</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 text-left">
                <th className="py-2 px-2">Movement</th>
                <th className="py-2 px-2">Spice &amp; Batch</th>
                <th className="py-2 px-2">Reference</th>
                <th className="py-2 px-2">Notes</th>
                <th className="py-2 px-2 text-right">Weight Delta</th>
                <th className="py-2 px-2 text-right">Trace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {recentMovements.map((m: any) => (
                <tr key={m.id} className="hover:bg-stone-50/70">
                  <td className="py-2.5 px-2 font-mono font-medium text-stone-800">{m.movement_type}</td>
                  <td className="py-2.5 px-2">
                    <div className="font-medium text-stone-900">{m.spice_name}</div>
                    <div className="font-mono text-[11px] text-stone-400">{m.batch_number}</div>
                  </td>
                  <td className="py-2.5 px-2 font-mono text-stone-600">{m.reference_id}</td>
                  <td className="py-2.5 px-2 text-stone-600">{m.notes}</td>
                  <td className={`py-2.5 px-2 text-right font-mono font-semibold tabular-nums ${m.grams_delta >= 0 ? 'text-emerald-700' : 'text-stone-800'}`}>
                    {m.grams_delta >= 0 ? '+' : ''}
                    {formatWeight(m.grams_delta)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    <button
                      onClick={() => onOpenTraceability(m.batch_id)}
                      className="p-1.5 rounded-lg text-stone-500 hover:text-saffron-700 hover:bg-saffron-50 transition"
                      title="View Batch Traceability"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
