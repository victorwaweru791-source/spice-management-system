import { Router } from 'express';
import { requireAuth, requireRole, logAudit } from '../middleware/auth.js';
import { toGrams } from '../utils/units.js';
import { generateCode, generateBarcode, addDaysISO } from '../utils/ids.js';

const router = Router();

router.get('/suppliers', requireAuth, requireRole('Admin'), (req, res) => {
  const suppliers = req.db
    .prepare(
      `SELECT s.*,
        COUNT(DISTINCT po.id) AS total_orders,
        COALESCE(SUM(po.total_landed_cost), 0) AS total_spend
       FROM suppliers s
       LEFT JOIN purchase_orders po ON po.supplier_id = s.id AND po.status != 'Cancelled'
       GROUP BY s.id
       ORDER BY s.quality_rating DESC, s.name ASC`
    )
    .all();
  res.json({ suppliers });
});

router.post('/suppliers', requireAuth, requireRole('Admin'), (req, res) => {
  const {
    name,
    contact_person,
    email,
    phone,
    origin_country,
    origin_region,
    quality_rating = 4.5,
    certifications = 'HACCP, ISO 22000',
    lead_time_days = 14,
    notes = '',
  } = req.body || {};

  if (!name || !contact_person || !origin_country) {
    return res.status(400).json({ error: 'Supplier name, contact person, and origin country are required' });
  }

  const result = req.db
    .prepare(
      `INSERT INTO suppliers (name, contact_person, email, phone, origin_country, origin_region, quality_rating, certifications, lead_time_days, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name.trim(),
      contact_person.trim(),
      email || '',
      phone || '',
      origin_country.trim(),
      origin_region || origin_country.trim(),
      Number(quality_rating),
      certifications,
      Number(lead_time_days),
      notes
    );

  const supplier = req.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(result.lastInsertRowid);
  logAudit(req.db, req.user, 'CREATE_SUPPLIER', 'Supplier', supplier.id, `Added vendor ${supplier.name} (${supplier.origin_country})`);
  res.status(201).json({ supplier });
});

router.get('/purchase-orders', requireAuth, requireRole('Admin'), (req, res) => {
  const orders = req.db
    .prepare(
      `SELECT po.*, s.name AS supplier_name, s.origin_country, s.origin_region, u.name AS created_by_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       LEFT JOIN users u ON u.id = po.created_by
       ORDER BY date(po.order_date) DESC, po.id DESC`
    )
    .all();

  const itemsStmt = req.db.prepare(
    `SELECT pi.*, sp.name AS spice_name, sp.sku AS spice_sku, b.batch_number
     FROM po_items pi
     JOIN spices sp ON sp.id = pi.spice_id
     LEFT JOIN batches b ON b.id = pi.received_batch_id
     WHERE pi.po_id = ?`
  );

  const enriched = orders.map((po) => ({
    ...po,
    items: itemsStmt.all(po.id),
  }));

  res.json({ purchaseOrders: enriched });
});

router.post('/purchase-orders', requireAuth, requireRole('Admin'), (req, res) => {
  const {
    supplier_id,
    expected_date,
    shipping_cost = 0,
    customs_duty = 0,
    status = 'Ordered',
    notes = '',
    items = [],
  } = req.body || {};

  const supplier = req.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(Number(supplier_id));
  if (!supplier) {
    return res.status(404).json({ error: 'Supplier not found' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one line item is required' });
  }

  const orderDate = new Date().toISOString().slice(0, 10);
  const expDate = expected_date || addDaysISO(orderDate, supplier.lead_time_days);
  const poNumber = generateCode('PO');

  let subtotal = 0;
  const normalizedItems = items.map((item) => {
    const qty = Number(item.ordered_qty);
    const unitPrice = Number(item.unit_price);
    if (!item.spice_id || qty <= 0 || unitPrice < 0) {
      throw new Error('Invalid PO line item');
    }
    const grams = toGrams(qty, item.unit || 'kg');
    const lineTotal = Number((qty * unitPrice).toFixed(2));
    subtotal += lineTotal;
    return {
      spice_id: Number(item.spice_id),
      ordered_qty: qty,
      unit: item.unit || 'kg',
      grams_total: grams,
      unit_price: unitPrice,
      line_total: lineTotal,
    };
  });

  const totalLanded = Number((subtotal + Number(shipping_cost) + Number(customs_duty)).toFixed(2));

  req.db.exec('BEGIN');
  try {
    const poRes = req.db
      .prepare(
        `INSERT INTO purchase_orders (po_number, supplier_id, status, order_date, expected_date, shipping_cost, customs_duty, subtotal, total_landed_cost, created_by, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        poNumber,
        supplier.id,
        status,
        orderDate,
        expDate,
        Number(shipping_cost),
        Number(customs_duty),
        Number(subtotal.toFixed(2)),
        totalLanded,
        req.user.id,
        notes
      );

    const insertItem = req.db.prepare(
      `INSERT INTO po_items (po_id, spice_id, ordered_qty, unit, grams_total, unit_price, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of normalizedItems) {
      insertItem.run(poRes.lastInsertRowid, item.spice_id, item.ordered_qty, item.unit, item.grams_total, item.unit_price, item.line_total);
    }

    req.db.exec('COMMIT');
    logAudit(req.db, req.user, 'CREATE_PO', 'PurchaseOrder', poNumber, `Created ${poNumber} for ${supplier.name} (Landed: KSh ${totalLanded.toLocaleString()})`);

    const created = req.db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poRes.lastInsertRowid);
    res.status(201).json({ purchaseOrder: created });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

router.post('/purchase-orders/:id/receive', requireAuth, requireRole('Admin'), (req, res) => {
  const poId = Number(req.params.id);
  const { qa_status = 'Pending', warehouse_bin = 'A-01', harvest_lot = '' } = req.body || {};

  const po = req.db
    .prepare(
      `SELECT po.*, s.origin_region, s.origin_country, s.name AS supplier_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       WHERE po.id = ?`
    )
    .get(poId);

  if (!po) {
    return res.status(404).json({ error: 'Purchase Order not found' });
  }
  if (po.status === 'Received') {
    return res.status(400).json({ error: 'Purchase Order has already been received' });
  }

  const items = req.db
    .prepare(
      `SELECT pi.*, sp.sku, sp.name AS spice_name, sp.shelf_life_days, sp.target_moisture_max
       FROM po_items pi
       JOIN spices sp ON sp.id = pi.spice_id
       WHERE pi.po_id = ?`
    )
    .all(poId);

  const totalGrams = items.reduce((s, i) => s + i.grams_total, 0);
  const overhead = Number(po.shipping_cost) + Number(po.customs_duty);
  const receivedDate = new Date().toISOString().slice(0, 10);

  req.db.exec('BEGIN');
  try {
    const createdBatches = [];
    for (const item of items) {
      const weightShare = totalGrams > 0 ? item.grams_total / totalGrams : 1 / items.length;
      const allocatedOverhead = overhead * weightShare;
      const itemLandedTotal = item.line_total + allocatedOverhead;
      const landedCostPerKg = Number(((itemLandedTotal / item.grams_total) * 1000).toFixed(2));
      const batchNumber = generateCode('BCH');
      const barcode = generateBarcode(item.sku, batchNumber);
      const expiryDate = addDaysISO(receivedDate, item.shelf_life_days);

      const batchRes = req.db
        .prepare(
          `INSERT INTO batches (batch_number, barcode, spice_id, supplier_id, po_id, origin_location, harvest_lot, initial_grams, remaining_grams, storage_unit, landed_cost_per_kg, received_date, expiry_date, moisture_pct, aroma_score, qa_status, batch_type, warehouse_bin)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Raw', ?)`
        )
        .run(
          batchNumber,
          barcode,
          item.spice_id,
          po.supplier_id,
          po.id,
          `${po.origin_region}, ${po.origin_country}`,
          harvest_lot || `LOT-${po.po_number.slice(-4)}`,
          item.grams_total,
          item.grams_total,
          item.unit,
          landedCostPerKg,
          receivedDate,
          expiryDate,
          Number((item.target_moisture_max - 1.2).toFixed(1)),
          96.0,
          qa_status,
          warehouse_bin
        );

      const batchId = batchRes.lastInsertRowid;
      req.db.prepare('UPDATE po_items SET received_batch_id = ? WHERE id = ?').run(batchId, item.id);
      req.db
        .prepare(
          `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes)
           VALUES (?, 'PO_RECEIPT', ?, 'PurchaseOrder', ?, ?, ?)`
        )
        .run(batchId, item.grams_total, po.po_number, req.user.id, `Received via ${po.po_number} (KSh ${landedCostPerKg}/kg landed)`);

      createdBatches.push({ id: batchId, batch_number: batchNumber, spice_name: item.spice_name, landed_cost_per_kg: landedCostPerKg });
    }

    req.db.prepare(`UPDATE purchase_orders SET status = 'Received', received_date = ? WHERE id = ?`).run(receivedDate, poId);
    req.db.exec('COMMIT');

    logAudit(req.db, req.user, 'RECEIVE_PO', 'PurchaseOrder', po.po_number, `Received ${po.po_number} from ${po.supplier_name}; generated ${createdBatches.length} traceable batches.`);
    res.json({ message: 'Purchase order received into inventory', createdBatches });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

export default router;
