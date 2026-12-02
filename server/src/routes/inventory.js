import { Router } from 'express';
import { requireAuth, requireRole, logAudit } from '../middleware/auth.js';
import { toGrams, fromGrams } from '../utils/units.js';
import { generateCode, generateBarcode, addDaysISO } from '../utils/ids.js';

const router = Router();

router.get('/spices', requireAuth, (req, res) => {
  const spices = req.db
    .prepare(
      `SELECT s.*,
        COALESCE(SUM(CASE WHEN b.qa_status = 'Passed' THEN b.remaining_grams ELSE 0 END), 0) AS available_grams,
        COALESCE(SUM(CASE WHEN b.qa_status = 'Quarantine' THEN b.remaining_grams ELSE 0 END), 0) AS quarantine_grams,
        COALESCE(SUM(CASE WHEN b.qa_status = 'Pending' THEN b.remaining_grams ELSE 0 END), 0) AS pending_grams,
        COALESCE(SUM(b.remaining_grams), 0) AS total_grams,
        COUNT(CASE WHEN b.remaining_grams > 0 THEN 1 END) AS active_batches,
        MIN(CASE WHEN b.qa_status = 'Passed' AND b.remaining_grams > 0 THEN b.expiry_date END) AS nearest_expiry
       FROM spices s
       LEFT JOIN batches b ON b.spice_id = s.id
       GROUP BY s.id
       ORDER BY s.is_blend ASC, s.name ASC`
    )
    .all();

  const packStmt = req.db.prepare(
    `SELECT id, spice_id, label, grams, price_kes, is_default
     FROM spice_packs WHERE spice_id = ? ORDER BY grams ASC, id ASC`
  );

  const enriched = spices.map((s) => ({
    ...s,
    available_in_default_unit: fromGrams(s.available_grams, s.default_unit),
    low_stock: s.available_grams < s.reorder_level_grams,
    packs: packStmt.all(s.id),
  }));

  res.json({ spices: enriched });
});

router.post('/spices', requireAuth, requireRole('Admin'), (req, res) => {
  const {
    sku,
    name,
    botanical_name = '',
    category = 'Whole Spice',
    is_blend = false,
    default_unit = 'kg',
    reorder_level_kg = 5,
    shelf_life_days = 365,
    target_moisture_max = 10.0,
    selling_price_per_kg = 3200,
    standard_cost_per_kg = 1500,
    storage_zone = 'Ambient Dry Vault A',
    image_url = '/images/spices/garam-masala.jpg',
    description = '',
    culinary_uses = '',
    health_benefits = '',
  } = req.body || {};

  if (!sku || !name) {
    return res.status(400).json({ error: 'SKU and spice name are required' });
  }

  const existing = req.db.prepare('SELECT id FROM spices WHERE sku = ?').get(sku.trim());
  if (existing) {
    return res.status(409).json({ error: `SKU ${sku} already exists` });
  }

  const result = req.db
    .prepare(
      `INSERT INTO spices (sku, name, botanical_name, category, is_blend, default_unit, reorder_level_grams, shelf_life_days, target_moisture_max, selling_price_per_kg, standard_cost_per_kg, storage_zone, image_url, description, culinary_uses, health_benefits)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      sku.trim().toUpperCase(),
      name.trim(),
      botanical_name,
      category,
      is_blend ? 1 : 0,
      default_unit,
      Number(reorder_level_kg) * 1000,
      Number(shelf_life_days),
      Number(target_moisture_max),
      Number(selling_price_per_kg),
      Number(standard_cost_per_kg),
      storage_zone,
      image_url,
      description,
      culinary_uses,
      health_benefits
    );

  const spice = req.db.prepare('SELECT * FROM spices WHERE id = ?').get(result.lastInsertRowid);
  logAudit(req.db, req.user, 'CREATE_SPICE', 'Spice', spice.sku, `Added SKU ${spice.sku} (${spice.name})`);
  res.status(201).json({ spice });
});

router.get('/batches', requireAuth, requireRole('Admin'), (req, res) => {
  const { spice_id, qa_status, batch_type, search } = req.query;
  const conditions = [];
  const params = [];

  if (spice_id) {
    conditions.push('b.spice_id = ?');
    params.push(Number(spice_id));
  }
  if (qa_status) {
    conditions.push('b.qa_status = ?');
    params.push(qa_status);
  }
  if (batch_type) {
    conditions.push('b.batch_type = ?');
    params.push(batch_type);
  }
  if (search) {
    conditions.push('(b.batch_number LIKE ? OR b.barcode LIKE ? OR s.name LIKE ? OR s.sku LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = req.db
    .prepare(
      `SELECT b.*, s.name AS spice_name, s.sku AS spice_sku, s.category AS spice_category, s.image_url,
              s.target_moisture_max, s.selling_price_per_kg, sup.name AS supplier_name,
              CAST(julianday(b.expiry_date) - julianday('now') AS INTEGER) AS days_to_expiry
       FROM batches b
       JOIN spices s ON s.id = b.spice_id
       LEFT JOIN suppliers sup ON sup.id = b.supplier_id
       ${where}
       ORDER BY date(b.expiry_date) ASC, b.id ASC`
    )
    .all(...params);

  const batches = rows.map((b) => ({
    ...b,
    remaining_kg: Number((b.remaining_grams / 1000).toFixed(3)),
    remaining_in_unit: fromGrams(b.remaining_grams, b.storage_unit),
    fefo_alert: b.remaining_grams > 0 && b.days_to_expiry <= 45,
  }));

  res.json({ batches });
});

router.post('/batches', requireAuth, requireRole('Admin'), (req, res) => {
  const {
    spice_id,
    supplier_id = null,
    origin_location,
    harvest_lot = '',
    quantity,
    unit = 'kg',
    landed_cost_per_kg = 15,
    received_date,
    expiry_date,
    moisture_pct = 8.5,
    aroma_score = 95,
    qa_status = 'Pending',
    warehouse_bin = 'A-01',
  } = req.body || {};

  const spice = req.db.prepare('SELECT * FROM spices WHERE id = ?').get(Number(spice_id));
  if (!spice) {
    return res.status(404).json({ error: 'Spice not found' });
  }
  if (!quantity || Number(quantity) <= 0) {
    return res.status(400).json({ error: 'Positive quantity is required' });
  }

  const grams = toGrams(quantity, unit);
  const recDate = received_date || new Date().toISOString().slice(0, 10);
  const expDate = expiry_date || addDaysISO(recDate, spice.shelf_life_days);
  const batchNumber = generateCode('BCH');
  const barcode = generateBarcode(spice.sku, batchNumber);

  const result = req.db
    .prepare(
      `INSERT INTO batches (batch_number, barcode, spice_id, supplier_id, origin_location, harvest_lot, initial_grams, remaining_grams, storage_unit, landed_cost_per_kg, received_date, expiry_date, moisture_pct, aroma_score, qa_status, batch_type, warehouse_bin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      batchNumber,
      barcode,
      spice.id,
      supplier_id ? Number(supplier_id) : null,
      origin_location || 'Direct Warehouse Intake',
      harvest_lot,
      grams,
      grams,
      unit,
      Number(landed_cost_per_kg),
      recDate,
      expDate,
      Number(moisture_pct),
      Number(aroma_score),
      qa_status,
      spice.is_blend ? 'Blend' : 'Raw',
      warehouse_bin
    );

  const batch = req.db.prepare('SELECT * FROM batches WHERE id = ?').get(result.lastInsertRowid);
  req.db
    .prepare(
      `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes)
       VALUES (?, 'PO_RECEIPT', ?, 'ManualIntake', ?, ?, ?)`
    )
    .run(batch.id, grams, batchNumber, req.user.id, `Direct intake of ${quantity} ${unit}`);

  logAudit(req.db, req.user, 'CREATE_BATCH', 'Batch', batch.batch_number, `Logged batch ${batch.batch_number} (${grams}g of ${spice.name})`);
  res.status(201).json({ batch });
});

router.post('/batches/:id/adjust', requireAuth, requireRole('Admin'), (req, res) => {
  const batchId = Number(req.params.id);
  const { adjustment_type = 'WASTAGE', quantity, unit = 'kg', notes = '' } = req.body || {};
  const batch = req.db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId);
  if (!batch) {
    return res.status(404).json({ error: 'Batch not found' });
  }
  const deltaGrams = toGrams(quantity, unit);
  if (deltaGrams <= 0) {
    return res.status(400).json({ error: 'Quantity must be positive' });
  }

  const signedDelta = adjustment_type === 'ADD' ? deltaGrams : -deltaGrams;
  const nextRemaining = Number((batch.remaining_grams + signedDelta).toFixed(3));
  if (nextRemaining < 0) {
    return res.status(400).json({ error: 'Adjustment exceeds remaining batch stock' });
  }

  req.db.prepare('UPDATE batches SET remaining_grams = ? WHERE id = ?').run(nextRemaining, batchId);
  const moveType = adjustment_type === 'WASTAGE' ? 'WASTAGE' : 'ADJUSTMENT';
  req.db
    .prepare(
      `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes)
       VALUES (?, ?, ?, 'Adjustment', ?, ?, ?)`
    )
    .run(batchId, moveType, signedDelta, batch.batch_number, req.user.id, notes || `${moveType} (${quantity} ${unit})`);

  logAudit(req.db, req.user, 'ADJUST_BATCH', 'Batch', batch.batch_number, `${moveType}: ${signedDelta}g. ${notes}`);
  const updated = req.db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId);
  res.json({ batch: updated });
});

router.get('/batches/lookup/:code', requireAuth, requireRole('Admin'), (req, res) => {
  const code = req.params.code.trim();
  const batch = req.db
    .prepare(
      `SELECT b.*, s.name AS spice_name, s.sku AS spice_sku, s.category AS spice_category, sup.name AS supplier_name,
              CAST(julianday(b.expiry_date) - julianday('now') AS INTEGER) AS days_to_expiry
       FROM batches b
       JOIN spices s ON s.id = b.spice_id
       LEFT JOIN suppliers sup ON sup.id = b.supplier_id
       WHERE lower(b.batch_number) = lower(?) OR lower(b.barcode) = lower(?)`
    )
    .get(code, code);

  if (!batch) {
    return res.status(404).json({ error: `No batch found matching "${code}"` });
  }
  res.json({ batch });
});

router.get('/batches/:id/traceability', requireAuth, requireRole('Admin'), (req, res) => {
  const batchId = Number(req.params.id);
  const batch = req.db
    .prepare(
      `SELECT b.*, s.name AS spice_name, s.sku AS spice_sku, s.botanical_name, s.category,
              sup.name AS supplier_name, sup.origin_country, sup.certifications,
              po.po_number, po.order_date AS po_order_date, po.received_date AS po_received_date
       FROM batches b
       JOIN spices s ON s.id = b.spice_id
       LEFT JOIN suppliers sup ON sup.id = b.supplier_id
       LEFT JOIN purchase_orders po ON po.id = b.po_id
       WHERE b.id = ?`
    )
    .get(batchId);

  if (!batch) {
    return res.status(404).json({ error: 'Batch not found' });
  }

  const qaInspections = req.db
    .prepare(
      `SELECT q.*, u.name AS inspector_name
       FROM qa_inspections q
       LEFT JOIN users u ON u.id = q.inspector_id
       WHERE q.batch_id = ?
       ORDER BY q.inspection_date DESC, q.id DESC`
    )
    .all(batchId);

  // If this batch was produced by a blending run, get the source raw batches
  const producedByRun = req.db
    .prepare(
      `SELECT pr.*, r.name AS recipe_name, r.code AS recipe_code, u.name AS operator_name
       FROM production_runs pr
       JOIN recipes r ON r.id = pr.recipe_id
       LEFT JOIN users u ON u.id = pr.operator_id
       WHERE pr.output_batch_id = ?`
    )
    .get(batchId);

  let sourceBatches = [];
  if (producedByRun) {
    sourceBatches = req.db
      .prepare(
        `SELECT pc.*, sb.batch_number, sb.origin_location, sb.harvest_lot, s.name AS spice_name, s.sku AS spice_sku, sup.name AS supplier_name
         FROM production_consumptions pc
         JOIN batches sb ON sb.id = pc.source_batch_id
         JOIN spices s ON s.id = pc.spice_id
         LEFT JOIN suppliers sup ON sup.id = sb.supplier_id
         WHERE pc.production_run_id = ?`
      )
      .all(producedByRun.id);
  }

  // Downstream production runs that consumed this raw batch
  const usedInRuns = req.db
    .prepare(
      `SELECT pr.id, pr.run_number, pr.status, pr.completed_date, r.name AS recipe_name,
              pc.grams_consumed, ob.id AS output_batch_id, ob.batch_number AS output_batch_number
       FROM production_consumptions pc
       JOIN production_runs pr ON pr.id = pc.production_run_id
       JOIN recipes r ON r.id = pr.recipe_id
       LEFT JOIN batches ob ON ob.id = pr.output_batch_id
       WHERE pc.source_batch_id = ?`
    )
    .all(batchId);

  // Sales orders this batch was dispatched to
  const salesOrders = req.db
    .prepare(
      `SELECT so.id, so.order_number, so.status, so.order_date, so.dispatch_date, so.tracking_number,
              c.name AS customer_name, c.pricing_tier, soi.quantity, soi.unit, soi.grams_total
       FROM sales_order_items soi
       JOIN sales_orders so ON so.id = soi.order_id
       JOIN customers c ON c.id = so.customer_id
       WHERE soi.batch_id = ?`
    )
    .all(batchId);

  const movements = req.db
    .prepare(
      `SELECT sm.*, u.name AS performed_by_name
       FROM stock_movements sm
       LEFT JOIN users u ON u.id = sm.performed_by
       WHERE sm.batch_id = ?
       ORDER BY sm.id DESC`
    )
    .all(batchId);

  res.json({
    batch,
    qaInspections,
    producedByRun,
    sourceBatches,
    usedInRuns,
    salesOrders,
    movements,
  });
});

router.get('/alerts', requireAuth, requireRole('Admin'), (req, res) => {
  const expiringBatches = req.db
    .prepare(
      `SELECT b.id, b.batch_number, b.remaining_grams, b.expiry_date, b.qa_status, s.name AS spice_name, s.sku,
              CAST(julianday(b.expiry_date) - julianday('now') AS INTEGER) AS days_to_expiry
       FROM batches b
       JOIN spices s ON s.id = b.spice_id
       WHERE b.remaining_grams > 0 AND julianday(b.expiry_date) - julianday('now') <= 45
       ORDER BY date(b.expiry_date) ASC`
    )
    .all();

  const lowStockSpices = req.db
    .prepare(
      `SELECT s.id, s.sku, s.name, s.reorder_level_grams, s.default_unit,
              COALESCE(SUM(CASE WHEN b.qa_status = 'Passed' THEN b.remaining_grams ELSE 0 END), 0) AS available_grams
       FROM spices s
       LEFT JOIN batches b ON b.spice_id = s.id
       GROUP BY s.id
       HAVING available_grams < s.reorder_level_grams`
    )
    .all();

  const qaAlerts = req.db
    .prepare(
      `SELECT b.id, b.batch_number, b.qa_status, b.moisture_pct, b.remaining_grams, s.name AS spice_name, s.target_moisture_max
       FROM batches b
       JOIN spices s ON s.id = b.spice_id
       WHERE b.qa_status IN ('Pending', 'Quarantine') AND b.remaining_grams > 0`
    )
    .all();

  res.json({ expiringBatches, lowStockSpices, qaAlerts });
});

export default router;
