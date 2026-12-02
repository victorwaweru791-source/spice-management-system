import { QRCodeSVG } from 'qrcode.react';
import { Printer, MapPin, Calendar, ShieldCheck } from 'lucide-react';
import { Batch } from '../types';
import { Modal } from './Modal';
import { formatWeight, qaBadgeClass } from '../utils/format';

function LinearBarcode({ value }: { value: string }) {
  // Deterministic visual Code-128 style bar pattern derived from character codes
  const bars: { x: number; w: number }[] = [];
  let cursor = 4;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const pattern = [
      (code % 3) + 1,
      ((code >> 2) % 2) + 1,
      ((code >> 4) % 3) + 1,
      ((code >> 1) % 2) + 1,
    ];
    pattern.forEach((w, idx) => {
      if (idx % 2 === 0) bars.push({ x: cursor, w });
      cursor += w + 1;
    });
  }
  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${cursor + 4} 38`} className="w-full max-w-[240px] h-10">
        {bars.map((b, i) => (
          <rect key={i} x={b.x} y={2} width={b.w} height={34} fill="#1F1916" />
        ))}
      </svg>
      <span className="font-mono text-xs tracking-[0.22em] text-stone-700 mt-0.5">{value}</span>
    </div>
  );
}

export function BarcodeLabelModal({
  batch,
  onClose,
}: {
  batch: Batch | null;
  onClose: () => void;
}) {
  if (!batch) return null;

  const qrPayload = JSON.stringify({
    sms: 'SpiceCraft',
    batch: batch.batch_number,
    barcode: batch.barcode,
    sku: batch.spice_sku,
    expiry: batch.expiry_date,
    qa: batch.qa_status,
  });

  return (
    <Modal
      open={Boolean(batch)}
      onClose={onClose}
      title="Batch QR & Barcode Label"
      subtitle="Print and affix to bulk sacks, totes, or finished spice cartons"
      size="md"
    >
      <div className="border-2 border-dashed border-stone-300 rounded-xl p-5 bg-[#FAF7F2]">
        <div className="bg-white border border-stone-300 rounded-lg p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-saffron-600">
                Sun Organics Traceable Lot · 0113 440 576
              </span>
              <h4 className="text-lg font-bold text-stone-900 mt-0.5">{batch.spice_name}</h4>
              <p className="text-xs font-mono text-stone-500">
                SKU: {batch.spice_sku} · {batch.batch_type}
              </p>
            </div>
            <QRCodeSVG value={qrPayload} size={86} level="M" bgColor="#FFFFFF" fgColor="#1F1916" />
          </div>

          <div className="grid grid-cols-2 gap-3 py-4 text-xs border-b border-stone-200">
            <div>
              <span className="text-stone-400 block">Batch Number</span>
              <span className="font-mono font-semibold text-stone-900">{batch.batch_number}</span>
            </div>
            <div>
              <span className="text-stone-400 block">Available Net Weight</span>
              <span className="font-semibold text-stone-900 tabular-nums">
                {formatWeight(batch.remaining_grams, batch.storage_unit)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-stone-400" />
              <div>
                <span className="text-stone-400 block">Origin / Bin</span>
                <span className="font-medium text-stone-800">
                  {batch.origin_location} · Bin {batch.warehouse_bin}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-stone-400" />
              <div>
                <span className="text-stone-400 block">Best Before (FEFO)</span>
                <span className="font-mono font-semibold text-stone-900">{batch.expiry_date}</span>
              </div>
            </div>
          </div>

          <div className="pt-4 flex flex-col items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${qaBadgeClass(batch.qa_status)}`}>
                QA: {batch.qa_status}
              </span>
              <span className="text-stone-500">Moisture: {batch.moisture_pct}%</span>
              <span className="text-stone-500">Aroma: {batch.aroma_score}/100</span>
            </div>
            <LinearBarcode value={batch.barcode} />
          </div>
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-3 no-print">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition"
        >
          Close
        </button>
        <button
          onClick={() => window.print()}
          className="px-4 py-2 text-sm font-medium text-white bg-saffron-600 hover:bg-saffron-700 rounded-lg inline-flex items-center gap-2 transition"
        >
          <Printer className="w-4 h-4" />
          Print Batch Label
        </button>
      </div>
    </Modal>
  );
}
