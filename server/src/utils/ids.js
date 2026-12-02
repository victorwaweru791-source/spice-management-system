export function generateCode(prefix) {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function generateBarcode(sku, batchNumber) {
  const cleanSku = (sku || 'SPC').replace(/[^A-Z0-9]/gi, '').slice(0, 6).toUpperCase();
  const suffix = batchNumber.replace(/[^A-Z0-9]/gi, '').slice(-6);
  return `SMS${cleanSku}${suffix}`;
}

export function addDaysISO(dateStr, days) {
  const dt = new Date(dateStr);
  dt.setUTCDate(dt.getUTCDate() + Number(days));
  return dt.toISOString().slice(0, 10);
}
