import { Printer } from 'lucide-react';
import { SalesOrder } from '../types';
import { Modal } from './Modal';
import { formatCurrency, UNIT_SHORT } from '../utils/format';

export function InvoiceModal({
  order,
  onClose,
}: {
  order: SalesOrder | null;
  onClose: () => void;
}) {
  if (!order) return null;

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title={`Invoice — ${order.order_number}`}
      subtitle={`${order.channel} · ${order.pricing_tier}`}
      size="lg"
    >
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-6 text-sm">
        <div className="flex flex-wrap justify-between gap-4 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-3">
            <img
              src="/images/sun-organics-logo.jpg"
              alt="Sun Organics"
              className="h-14 w-auto rounded-lg bg-black border border-stone-200 object-contain"
            />
            <div>
              <h2 className="font-serif text-2xl text-stone-900">Sun Organics</h2>
              <p className="text-xs text-stone-500">Healthy Traditions, Wholesome Living · Herbs, Spices, Cereals &amp; Packaging</p>
              <p className="text-xs text-stone-500">Tel: 0113 440 576 · Currency: KES (KSh)</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs uppercase tracking-wider text-stone-400">Commercial Invoice</div>
            <div className="font-mono text-lg font-bold text-stone-900">{order.order_number}</div>
            <div className="text-xs text-stone-500">Date: {order.order_date}</div>
            <div className="text-xs text-stone-500">Terms: {order.payment_terms}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <div className="uppercase tracking-wider text-stone-400 mb-1">Bill / Ship To</div>
            <div className="font-semibold text-stone-900 text-sm">{order.customer_name}</div>
            <div className="text-stone-600">{order.contact_name}</div>
            <div className="text-stone-600">{order.customer_address}</div>
            <div className="text-stone-500">{order.customer_email}</div>
          </div>
          <div className="text-right">
            <div className="uppercase tracking-wider text-stone-400 mb-1">Dispatch Details</div>
            <div className="text-stone-700">Status: <strong>{order.status}</strong></div>
            <div className="text-stone-700">Tier: {order.pricing_tier} ({order.discount_pct}% off)</div>
            {order.tracking_number && (
              <div className="font-mono text-stone-700">Tracking: {order.tracking_number}</div>
            )}
          </div>
        </div>

        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-y border-stone-200 bg-stone-50 text-stone-600">
              <th className="py-2 px-2 text-left">Item / Spice</th>
              <th className="py-2 px-2 text-left">Traceable Batch</th>
              <th className="py-2 px-2 text-right">Qty</th>
              <th className="py-2 px-2 text-right">Unit Price</th>
              <th className="py-2 px-2 text-right">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-2.5 px-2">
                  <div className="font-medium text-stone-900">{item.spice_name}</div>
                  <div className="font-mono text-[11px] text-stone-400">{item.spice_sku}</div>
                </td>
                <td className="py-2.5 px-2 font-mono text-stone-700">{item.batch_number || 'FEFO'}</td>
                <td className="py-2.5 px-2 text-right tabular-nums">
                  {item.quantity} × {item.pack_label || UNIT_SHORT[item.unit]}
                </td>
                <td className="py-2.5 px-2 text-right tabular-nums">{formatCurrency(item.unit_price)}</td>
                <td className="py-2.5 px-2 text-right font-medium tabular-nums">
                  {formatCurrency(item.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end border-t border-stone-200 pt-4">
          <div className="w-64 space-y-1.5 text-xs">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Tier Discount ({order.discount_pct}%)</span>
              <span className="tabular-nums">-{formatCurrency(order.discount_amount)}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Tax</span>
              <span className="tabular-nums">{formatCurrency(order.tax_amount)}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-stone-900 border-t border-stone-200 pt-2">
              <span>Total Due</span>
              <span className="tabular-nums">{formatCurrency(order.total_amount)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-3 no-print">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg"
        >
          Close
        </button>
        <button
          onClick={() => window.print()}
          className="px-4 py-2 text-sm font-medium text-white bg-saffron-600 hover:bg-saffron-700 rounded-lg inline-flex items-center gap-2"
        >
          <Printer className="w-4 h-4" />
          Print Invoice
        </button>
      </div>
    </Modal>
  );
}
