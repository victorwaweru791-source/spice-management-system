import React, { useState } from 'react';
import { ScanLine, Search, GitBranch, PackageCheck, AlertCircle } from 'lucide-react';
import { api } from '../api/client';
import { Batch } from '../types';
import { Modal } from './Modal';
import { formatWeight, qaBadgeClass } from '../utils/format';

export function BarcodeScannerModal({
  open,
  onClose,
  onOpenTraceability,
}: {
  open: boolean;
  onClose: () => void;
  onOpenTraceability: (batchId: number) => void;
}) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<Batch | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLookup(lookupCode: string) {
    const trimmed = lookupCode.trim();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api<{ batch: Batch }>(`/inventory/batches/lookup/${encodeURIComponent(trimmed)}`);
      setResult(res.batch);
    } catch (err: any) {
      setError(err.message || 'Batch not found');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    handleLookup(code);
  }

  const samples = ['SMSPAP250101', 'SMSMCH261101', 'SMSSES261199', 'BCH-FNL-2611P'];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Mobile / Warehouse Barcode & QR Lookup"
      subtitle="Scan a sack barcode or enter a batch number to verify QA release, FEFO priority & bin location"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <ScanLine className="w-4 h-4 text-saffron-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Scan or type barcode / batch # (e.g. SMSPEP250101)"
              className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-saffron-500"
              autoFocus
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2.5 bg-saffron-600 hover:bg-saffron-700 text-white text-sm font-medium rounded-xl inline-flex items-center gap-1.5"
          >
            <Search className="w-4 h-4" />
            Lookup
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-stone-400">Quick scan demo:</span>
          {samples.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setCode(s);
                handleLookup(s);
              }}
              className="px-2 py-1 font-mono bg-stone-100 hover:bg-saffron-50 hover:text-saffron-700 border border-stone-200 rounded-md transition"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {result && (
        <div className="mt-5 border border-stone-200 rounded-xl p-4 bg-[#FAF7F2] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-stone-900">{result.batch_number}</span>
                <span className={`px-2 py-0.5 text-xs rounded-full border font-medium ${qaBadgeClass(result.qa_status)}`}>
                  {result.qa_status}
                </span>
              </div>
              <h4 className="font-semibold text-stone-900 mt-1">{result.spice_name}</h4>
              <p className="text-xs text-stone-500">
                Origin: {result.origin_location} · Bin <strong>{result.warehouse_bin}</strong>
              </p>
            </div>
            <PackageCheck className="w-6 h-6 text-cardamom-600 shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs bg-white rounded-lg p-3 border border-stone-200">
            <div>
              <span className="text-stone-400 block">Remaining</span>
              <strong className="tabular-nums text-stone-900">{formatWeight(result.remaining_grams)}</strong>
            </div>
            <div>
              <span className="text-stone-400 block">Expires</span>
              <strong className="font-mono text-stone-900">{result.expiry_date}</strong>
            </div>
            <div>
              <span className="text-stone-400 block">Moisture / Aroma</span>
              <strong className="tabular-nums text-stone-900">
                {result.moisture_pct}% / {result.aroma_score}
              </strong>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={() => {
                onClose();
                onOpenTraceability(result.id);
              }}
              className="px-3.5 py-2 text-xs font-medium text-white bg-stone-900 hover:bg-stone-800 rounded-lg inline-flex items-center gap-1.5"
            >
              <GitBranch className="w-3.5 h-3.5" />
              Open Full Traceability Chain
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
