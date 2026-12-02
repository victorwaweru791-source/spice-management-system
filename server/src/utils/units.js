export const UNIT_GRAMS = {
  g: 1,
  kg: 1000,
  sack_25kg: 25000,
  sack_50kg: 50000,
  jar_100g: 100,
  pouch_500g: 500,
};

export const UNIT_LABELS = {
  g: 'Grams (g)',
  kg: 'Kilograms (kg)',
  sack_25kg: 'Bulk Sack (25 kg)',
  sack_50kg: 'Bulk Sack (50 kg)',
  jar_100g: 'Retail Jar (100 g)',
  pouch_500g: 'Packaged Pouch (500 g)',
};

export function toGrams(qty, unit) {
  const factor = UNIT_GRAMS[unit];
  if (!factor) {
    throw new Error(`Unsupported unit: ${unit}`);
  }
  return Number((Number(qty) * factor).toFixed(3));
}

export function fromGrams(grams, unit) {
  const factor = UNIT_GRAMS[unit];
  if (!factor) {
    throw new Error(`Unsupported unit: ${unit}`);
  }
  return Number((Number(grams) / factor).toFixed(4));
}

/**
 * Allocate requested grams across eligible batches using First-Expired, First-Out (FEFO).
 * Only batches with qa_status = 'Passed' and remaining_grams > 0 are eligible.
 */
export function allocateFEFO(db, spiceId, requiredGrams) {
  const batches = db
    .prepare(
      `SELECT id, batch_number, remaining_grams, landed_cost_per_kg, expiry_date, qa_status
       FROM batches
       WHERE spice_id = ? AND qa_status = 'Passed' AND remaining_grams > 0.001
       ORDER BY date(expiry_date) ASC, date(received_date) ASC, id ASC`
    )
    .all(spiceId);

  let remainingNeeded = Number(requiredGrams);
  const allocations = [];

  for (const batch of batches) {
    if (remainingNeeded <= 0.0001) break;
    const take = Math.min(batch.remaining_grams, remainingNeeded);
    allocations.push({
      batch_id: batch.id,
      batch_number: batch.batch_number,
      grams: Number(take.toFixed(3)),
      cost_per_kg: batch.landed_cost_per_kg,
      line_cost: Number(((take / 1000) * batch.landed_cost_per_kg).toFixed(4)),
      expiry_date: batch.expiry_date,
    });
    remainingNeeded = Number((remainingNeeded - take).toFixed(3));
  }

  return {
    fulfilled: remainingNeeded <= 0.01,
    shortfall_grams: remainingNeeded > 0.01 ? remainingNeeded : 0,
    available_grams: Number(
      batches.reduce((sum, b) => sum + b.remaining_grams, 0).toFixed(3)
    ),
    allocations,
  };
}
