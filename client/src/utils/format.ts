import { UnitType } from '../types';

export const UNIT_GRAMS: Record<UnitType, number> = {
  g: 1,
  kg: 1000,
  sack_25kg: 25000,
  sack_50kg: 50000,
  jar_100g: 100,
  pouch_500g: 500,
};

export const UNIT_SHORT: Record<UnitType, string> = {
  g: 'g',
  kg: 'kg',
  sack_25kg: '25kg Sack',
  sack_50kg: '50kg Sack',
  jar_100g: '100g Jar',
  pouch_500g: '500g Pouch',
};

export function formatWeight(grams: number, preferredUnit?: UnitType): string {
  if (preferredUnit && preferredUnit !== 'g' && preferredUnit !== 'kg') {
    const count = grams / UNIT_GRAMS[preferredUnit];
    return `${count.toFixed(1)} × ${UNIT_SHORT[preferredUnit]} (${(grams / 1000).toFixed(2)} kg)`;
  }
  if (Math.abs(grams) < 1000) {
    return `${grams.toFixed(0)} g`;
  }
  return `${(grams / 1000).toFixed(2)} kg`;
}

export function formatCurrency(val: number): string {
  const num = Number(val || 0);
  return `KSh ${new Intl.NumberFormat('en-KE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(num))}`;
}

export function qaBadgeClass(status: string): string {
  switch (status) {
    case 'Passed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Pending':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Quarantine':
      return 'bg-orange-50 text-orange-800 border-orange-300';
    case 'Failed':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
  }
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Delivered':
    case 'Received':
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Dispatched':
    case 'In Transit':
    case 'Blending':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Packing':
    case 'Ordered':
    case 'Confirmed':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Cancelled':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
  }
}
