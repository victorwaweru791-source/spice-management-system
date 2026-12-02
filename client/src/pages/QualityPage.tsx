import React, { useEffect, useState } from 'react';
import { ShieldCheck, FlaskConical, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';
import { Batch, QAInspection } from '../types';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatWeight, qaBadgeClass } from '../utils/format';

export function QualityPage() {
  const { user } = useAuth();
  const canInspect = user?.role === 'Admin' || user?.role === 'Quality Assurance';

  const [inspections, setInspections] = useState<QAInspection[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [inspectBatch, setInspectBatch] = useState<Batch | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    moisture_pct: 8.5,
    aroma_score: 96,
    foreign_matter_pct: 0.02,
    microbial_pass: true,
    aflatoxin_ppb: 0.9,
    lab_certificate_ref: '',
    decision: 'Passed' as 'Passed' | 'Quarantine' | 'Failed',
    notes: '',
  });

  async function loadAll() {
    setLoading(true);
    try {
      const [iRes, bRes] = await Promise.all([
        api<{ inspections: QAInspection[] }>('/qa/inspections'),
        api<{ batches: Batch[] }>('/inventory/batches'),
      ]);
      setInspections(iRes.inspections);
      setBatches(bRes.batches);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openInspect(b: Batch) {
    setInspectBatch(b);
    setErrorMsg('');
    setForm({
      moisture_pct: b.moisture_pct,
      aroma_score: b.aroma_score,
      foreign_matter_pct: 0.02,
      microbial_pass: true,
      aflatoxin_ppb: 0.9,
      lab_certificate_ref: `COA-HACCP-${b.batch_number.slice(-4)}`,
      decision: b.moisture_pct <= b.target_moisture_max ? 'Passed' : 'Quarantine',
      notes: '',
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!inspectBatch) return;
    setErrorMsg('');
    try {
      await api('/qa/inspections', {
        method: 'POST',
        body: { batch_id: inspectBatch.id, ...form },
      });
      setInspectBatch(null);
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  const attentionBatches = batches.filter((b) => b.remaining_grams > 0 && b.qa_status !== 'Passed');

  return (
    <div className="space-y-6">
      {/* Batches Requiring QA Review */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Batches Awaiting QA Clearance or Under Quarantine ({attentionBatches.length})
            </h2>
            <p className="text-xs text-stone-500">
              Only batches marked Passed are eligible for FEFO production blending or customer dispatch
            </p>
          </div>
        </div>

        {attentionBatches.length === 0 ? (
          <div className="py-6 text-center text-xs text-emerald-700 bg-emerald-50/50 rounded-xl border border-emerald-200 flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            All active inventory batches have passed HACCP &amp; ISO moisture checks.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {attentionBatches.map((b) => (
              <div key={b.id} className="p-4 rounded-xl border border-stone-200 bg-[#FAF7F2] flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-stone-900">{b.batch_number}</span>
                    <span className={`px-2 py-0.5 text-[11px] rounded-full border font-medium ${qaBadgeClass(b.qa_status)}`}>
                      {b.qa_status}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-stone-900 mt-1">{b.spice_name}</div>
                  <div className="text-xs text-stone-600">
                    {formatWeight(b.remaining_grams)} · Moisture{' '}
                    <strong className={b.moisture_pct > b.target_moisture_max ? 'text-red-600' : ''}>
                      {b.moisture_pct}%
                    </strong>{' '}
                    (max {b.target_moisture_max}%)
                  </div>
                </div>
                {canInspect && (
                  <button
                    onClick={() => openInspect(b)}
                    className="px-3 py-2 rounded-xl bg-cardamom-600 hover:bg-cardamom-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    Inspect &amp; Decide
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inspection Ledger */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cardamom-600" />
            HACCP &amp; ISO Lab Certification Log
          </h3>
          {canInspect && batches.length > 0 && (
            <button
              onClick={() => openInspect(batches[0])}
              className="px-3 py-1.5 rounded-xl border border-stone-300 text-xs font-medium hover:bg-stone-50"
            >
              + Log Re-Inspection
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-stone-500">Loading QA records...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 text-left">
                  <th className="py-2.5 px-2">Lab Cert Ref &amp; Date</th>
                  <th className="py-2.5 px-2">Batch &amp; Spice</th>
                  <th className="py-2.5 px-2 text-right">Moisture</th>
                  <th className="py-2.5 px-2 text-right">Aroma Index</th>
                  <th className="py-2.5 px-2 text-right">Aflatoxin</th>
                  <th className="py-2.5 px-2">Microbial</th>
                  <th className="py-2.5 px-2">Decision</th>
                  <th className="py-2.5 px-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {inspections.map((q) => (
                  <tr key={q.id} className="hover:bg-stone-50/70">
                    <td className="py-2.5 px-2">
                      <div className="font-mono font-semibold text-stone-900">{q.lab_certificate_ref}</div>
                      <div className="text-[11px] text-stone-400">
                        {q.inspection_date} · {q.inspector_name}
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <div className="font-semibold text-stone-900">{q.spice_name}</div>
                      <div className="font-mono text-[11px] text-stone-500">{q.batch_number}</div>
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">
                      <span className={q.moisture_pct > q.target_moisture_max ? 'text-red-600 font-bold' : 'text-stone-800'}>
                        {q.moisture_pct}%
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">{q.aroma_score}/100</td>
                    <td className="py-2.5 px-2 text-right tabular-nums">{q.aflatoxin_ppb} ppb</td>
                    <td className="py-2.5 px-2">
                      {q.microbial_pass ? (
                        <span className="text-emerald-700 font-medium">Negative / Pass</span>
                      ) : (
                        <span className="text-red-600 font-medium">Fail</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${qaBadgeClass(q.decision)}`}>
                        {q.decision}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-stone-600 max-w-xs">{q.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log QA Inspection Modal */}
      <Modal
        open={Boolean(inspectBatch)}
        onClose={() => setInspectBatch(null)}
        title={`Log HACCP / ISO Lab Inspection — ${inspectBatch?.batch_number || ''}`}
        subtitle={inspectBatch ? `${inspectBatch.spice_name} (Target Moisture ≤ ${inspectBatch.target_moisture_max}%)` : ''}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Moisture (%)</label>
              <input
                type="number"
                step="0.1"
                required
                value={form.moisture_pct}
                onChange={(e) => setForm({ ...form, moisture_pct: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Aroma Potency (0–100)</label>
              <input
                type="number"
                step="0.5"
                required
                value={form.aroma_score}
                onChange={(e) => setForm({ ...form, aroma_score: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Aflatoxin (ppb)</label>
              <input
                type="number"
                step="0.1"
                value={form.aflatoxin_ppb}
                onChange={(e) => setForm({ ...form, aflatoxin_ppb: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Lab Certificate Ref</label>
              <input
                required
                value={form.lab_certificate_ref}
                onChange={(e) => setForm({ ...form, lab_certificate_ref: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">QA Decision</label>
              <select
                value={form.decision}
                onChange={(e) => setForm({ ...form, decision: e.target.value as any })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white font-semibold"
              >
                <option value="Passed">Passed (Release to FEFO Pool)</option>
                <option value="Quarantine">Quarantine (Hold for Remediation)</option>
                <option value="Failed">Failed (Reject Batch)</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={form.microbial_pass}
                  onChange={(e) => setForm({ ...form, microbial_pass: e.target.checked })}
                  className="rounded border-stone-300"
                />
                Microbial Screen Passed
              </label>
            </div>
          </div>
          <div>
            <label className="block font-medium text-stone-700 mb-1">Compliance Notes</label>
            <input
              required
              placeholder="Observations, volatile oil profile, corrective actions..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setInspectBatch(null)} className="px-4 py-2 rounded-lg bg-stone-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-cardamom-600 text-white font-medium">
              Submit QA Certificate
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
