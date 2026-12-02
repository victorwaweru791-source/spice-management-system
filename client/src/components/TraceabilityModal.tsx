import { useEffect, useState } from 'react';
import { Globe, FlaskConical, Flame, Truck, ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from './Modal';
import { formatCurrency, formatWeight, qaBadgeClass } from '../utils/format';

interface TraceData {
  batch: any;
  qaInspections: any[];
  producedByRun: any;
  sourceBatches: any[];
  usedInRuns: any[];
  salesOrders: any[];
  movements: any[];
}

export function TraceabilityModal({
  batchId,
  onClose,
}: {
  batchId: number | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<TraceData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!batchId) return;
    setLoading(true);
    api<TraceData>(`/inventory/batches/${batchId}/traceability`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [batchId]);

  if (!batchId) return null;

  return (
    <Modal
      open={Boolean(batchId)}
      onClose={onClose}
      title="End-to-End Batch Traceability Genealogy"
      subtitle="Full chain of custody from farm origin through QA, blending, and order dispatch"
      size="xl"
    >
      {loading || !data ? (
        <div className="py-12 text-center text-stone-500 text-sm">Loading batch genealogy...</div>
      ) : (
        <div className="space-y-6">
          {/* Core Batch Header */}
          <div className="rounded-xl border border-stone-200 bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-saffron-700">{data.batch.batch_number}</span>
                <span className={`px-2 py-0.5 text-xs rounded-full border font-medium ${qaBadgeClass(data.batch.qa_status)}`}>
                  {data.batch.qa_status}
                </span>
                <span className="px-2 py-0.5 text-xs rounded-full bg-stone-200/70 text-stone-700 font-medium">
                  {data.batch.batch_type}
                </span>
              </div>
              <h4 className="text-lg font-semibold text-stone-900 mt-1">
                {data.batch.spice_name} <span className="text-xs font-mono text-stone-500">({data.batch.spice_sku})</span>
              </h4>
              <p className="text-xs text-stone-600 mt-0.5">
                Received: {data.batch.received_date} · Expires: {data.batch.expiry_date} · Remaining:{' '}
                <strong className="tabular-nums">{formatWeight(data.batch.remaining_grams)}</strong> /{' '}
                {formatWeight(data.batch.initial_grams)}
              </p>
            </div>
            <div className="text-right text-xs">
              <div className="text-stone-500">Landed Cost</div>
              <div className="text-base font-bold text-stone-900 tabular-nums">
                {formatCurrency(data.batch.landed_cost_per_kg)} / kg
              </div>
              <div className="text-stone-500 font-mono">Bin {data.batch.warehouse_bin}</div>
            </div>
          </div>

          {/* 1. Upstream Origin / Blend Source */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                <Globe className="w-4 h-4 text-saffron-600" />
                1. Origin & Intake Source
              </div>
              {data.producedByRun ? (
                <div className="space-y-2 text-sm">
                  <div className="font-medium text-stone-900">
                    Produced In-House via <span className="font-mono text-saffron-700">{data.producedByRun.run_number}</span>
                  </div>
                  <p className="text-xs text-stone-600">
                    Formula: {data.producedByRun.recipe_name} ({data.producedByRun.yield_pct}% actual yield)
                  </p>
                  <div className="mt-2 space-y-1.5">
                    <div className="text-xs font-semibold text-stone-500">Consumed Raw Source Batches (FEFO):</div>
                    {data.sourceBatches.map((sb) => (
                      <div key={sb.id} className="text-xs bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1.5 flex justify-between">
                        <div>
                          <span className="font-mono font-semibold text-stone-800">{sb.batch_number}</span> · {sb.spice_name}
                          <div className="text-[11px] text-stone-500">{sb.supplier_name || sb.origin_location}</div>
                        </div>
                        <span className="font-mono font-medium text-stone-700 tabular-nums">
                          {formatWeight(sb.grams_consumed)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 text-xs text-stone-700">
                  <div>
                    <span className="text-stone-400">Supplier:</span>{' '}
                    <strong>{data.batch.supplier_name || 'Direct Intake'}</strong>
                  </div>
                  <div>
                    <span className="text-stone-400">Origin Location:</span> {data.batch.origin_location}
                  </div>
                  <div>
                    <span className="text-stone-400">Harvest Lot:</span>{' '}
                    <span className="font-mono">{data.batch.harvest_lot || 'N/A'}</span>
                  </div>
                  {data.batch.po_number && (
                    <div>
                      <span className="text-stone-400">Purchase Order:</span>{' '}
                      <span className="font-mono font-semibold text-saffron-700">{data.batch.po_number}</span> (Received{' '}
                      {data.batch.po_received_date})
                    </div>
                  )}
                  {data.batch.certifications && (
                    <div className="pt-1 text-[11px] text-emerald-700 font-medium">
                      Certs: {data.batch.certifications}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2. QA & HACCP Lab Compliance */}
            <div className="border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                <FlaskConical className="w-4 h-4 text-cardamom-600" />
                2. Quality & HACCP Inspections
              </div>
              {data.qaInspections.length === 0 ? (
                <p className="text-xs text-stone-500">
                  No formal lab inspection logged yet. Current moisture: {data.batch.moisture_pct}%, Aroma: {data.batch.aroma_score}/100.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.qaInspections.map((q) => (
                    <div key={q.id} className="text-xs bg-stone-50 border border-stone-200 rounded-lg p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-stone-800">{q.lab_certificate_ref}</span>
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${qaBadgeClass(q.decision)}`}>
                          {q.decision}
                        </span>
                      </div>
                      <div className="mt-1 text-stone-600">
                        Moisture: <strong>{q.moisture_pct}%</strong> · Aroma: <strong>{q.aroma_score}/100</strong> · Aflatoxin:{' '}
                        {q.aflatoxin_ppb} ppb
                      </div>
                      <div className="mt-1 text-stone-500">
                        {q.inspection_date} by {q.inspector_name} — {q.notes}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. Downstream Utilization & Distribution */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                <Flame className="w-4 h-4 text-amber-600" />
                3. Downstream Blending Runs
              </div>
              {data.usedInRuns.length === 0 ? (
                <p className="text-xs text-stone-500">Not yet consumed in downstream blend production runs.</p>
              ) : (
                <div className="space-y-2">
                  {data.usedInRuns.map((r, i) => (
                    <div key={i} className="text-xs bg-amber-50/50 border border-amber-200/80 rounded-lg p-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-mono font-semibold text-stone-900">{r.run_number}</div>
                        <div className="text-stone-600">
                          {r.recipe_name} <ArrowRight className="inline w-3 h-3" />{' '}
                          <span className="font-mono">{r.output_batch_number || 'Pending'}</span>
                        </div>
                      </div>
                      <span className="font-mono font-semibold text-amber-900 tabular-nums">
                        {formatWeight(r.grams_consumed)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-stone-200 rounded-xl p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                <Truck className="w-4 h-4 text-sky-600" />
                4. Customer Order Dispatches
              </div>
              {data.salesOrders.length === 0 ? (
                <p className="text-xs text-stone-500">No customer orders dispatched from this batch yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.salesOrders.map((so, i) => (
                    <div key={i} className="text-xs bg-sky-50/50 border border-sky-200/80 rounded-lg p-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-mono font-semibold text-stone-900">
                          {so.order_number} · {so.status}
                        </div>
                        <div className="text-stone-600">
                          {so.customer_name} ({so.pricing_tier})
                        </div>
                        {so.tracking_number && (
                          <div className="text-[11px] font-mono text-stone-500">Tracking: {so.tracking_number}</div>
                        )}
                      </div>
                      <span className="font-mono font-semibold text-sky-900 tabular-nums">
                        {formatWeight(so.grams_total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4. Movement Ledger */}
          <div className="border border-stone-200 rounded-xl p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
              Batch Stock Movement Audit Ledger
            </div>
            <div className="divide-y divide-stone-100 text-xs">
              {data.movements.map((m) => (
                <div key={m.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {m.grams_delta >= 0 ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    )}
                    <span className="font-mono font-medium text-stone-800">{m.movement_type}</span>
                    <span className="text-stone-500">
                      ({m.reference_id}) — {m.notes}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`font-mono font-semibold tabular-nums ${m.grams_delta >= 0 ? 'text-emerald-700' : 'text-stone-800'}`}>
                      {m.grams_delta >= 0 ? '+' : ''}
                      {formatWeight(m.grams_delta)}
                    </span>
                    <span className="text-stone-400 ml-2">{m.created_at.slice(0, 10)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
