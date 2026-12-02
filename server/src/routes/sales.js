import { Router } from 'express';
import { requireAuth, requireRole, logAudit } from '../middleware/auth.js';
import { toGrams, allocateFEFO } from '../utils/units.js';
import { generateCode } from '../utils/ids.js';

const router = Router();

router.get('/customers', requireAuth, (req, res) => {
  if (req.user.role === 'Client') {
    const customers = req.db
      .prepare(
        `SELECT c.*,
          COUNT(so.id) AS total_orders,
          COALESCE(SUM(CASE WHEN so.status != 'Cancelled' THEN so.total_amount ELSE 0 END), 0) AS lifetime_spend
         FROM customers c
         LEFT JOIN sales_orders so ON so.customer_id = c.id
         WHERE c.id = ?
         GROUP BY c.id`
      )
      .all(req.user.customer_id);
    return res.json({ customers });
  }

  const customers = req.db
    .prepare(
      `SELECT c.*,
        COUNT(so.id) AS total_orders,
        COALESCE(SUM(CASE WHEN so.status != 'Cancelled' THEN so.total_amount ELSE 0 END), 0) AS lifetime_spend
       FROM customers c
       LEFT JOIN sales_orders so ON so.customer_id = c.id
       GROUP BY c.id
       ORDER BY lifetime_spend DESC, c.name ASC`
    )
    .all();
  res.json({ customers });
});

router.post('/customers', requireAuth, requireRole('Admin', 'Sales'), (req, res) => {
  const {
    name,
    contact_name,
    email,
    phone = '',
    address = '',
    pricing_tier = 'Wholesale Tier A',
    discount_pct = 10,
    payment_terms = 'Net 30',
  } = req.body || {};

  if (!name || !contact_name || !email) {
    return res.status(400).json({ error: 'Customer name, contact_name, and email are required' });
  }

  const result = req.db
    .prepare(
      `INSERT INTO customers (name, contact_name, email, phone, address, pricing_tier, discount_pct, payment_terms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(name.trim(), contact_name.trim(), email.trim(), phone, address, pricing_tier, Number(discount_pct), payment_terms);

  const customer = req.db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid);
  logAudit(req.db, req.user, 'CREATE_CUSTOMER', 'Customer', customer.id, `Added ${customer.name} (${customer.pricing_tier})`);
  res.status(201).json({ customer });
});

router.get('/orders', requireAuth, (req, res) => {
  const whereClause = req.user.role === 'Client' ? 'WHERE so.customer_id = ?' : '';
  const params = req.user.role === 'Client' ? [req.user.customer_id] : [];

  const orders = req.db
    .prepare(
      `SELECT so.*, c.name AS customer_name, c.contact_name, c.email AS customer_email, c.address AS customer_address,
              c.pricing_tier, c.discount_pct, c.payment_terms, u.name AS created_by_name
       FROM sales_orders so
       JOIN customers c ON c.id = so.customer_id
       LEFT JOIN users u ON u.id = so.created_by
       ${whereClause}
       ORDER BY date(so.order_date) DESC, so.id DESC`
    )
    .all(...params);

  const itemStmt = req.db.prepare(
    `SELECT soi.*, sp.name AS spice_name, sp.sku AS spice_sku, b.batch_number
     FROM sales_order_items soi
     JOIN spices sp ON sp.id = soi.spice_id
     LEFT JOIN batches b ON b.id = soi.batch_id
     WHERE soi.order_id = ?`
  );

  res.json({
    orders: orders.map((o) => ({
      ...o,
      items: itemStmt.all(o.id),
    })),
  });
});

router.post('/orders', requireAuth, requireRole('Admin', 'Sales', 'Warehouse Manager', 'Client'), (req, res) => {
  const { customer_id, channel = 'Wholesale', notes = '', items = [] } = req.body || {};

  const targetCustomerId = req.user.role === 'Client' ? req.user.customer_id : Number(customer_id);
  const effectiveChannel = req.user.role === 'Client' ? 'Retail' : channel;

  const customer = req.db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(targetCustomerId));
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one order item is required' });
  }

  const orderNumber = generateCode('SO');
  const orderDate = new Date().toISOString().slice(0, 10);

  // Validate & pre-allocate FEFO stock
  const preparedLines = [];
  let subtotal = 0;

  for (const item of items) {
    const spice = req.db.prepare('SELECT * FROM spices WHERE id = ?').get(Number(item.spice_id));
    if (!spice) {
      return res.status(404).json({ error: `Spice ID ${item.spice_id} not found` });
    }
    const qty = Number(item.quantity);
    if (qty <= 0) {
      return res.status(400).json({ error: 'Item quantity must be positive' });
    }

    let unit = item.unit || 'kg';
    let packLabel = '';
    let grams = 0;
    let unitPrice = 0;

    if (item.pack_id) {
      const pack = req.db
        .prepare('SELECT * FROM spice_packs WHERE id = ? AND spice_id = ?')
        .get(Number(item.pack_id), spice.id);
      if (!pack) {
        return res.status(400).json({ error: `Pack option not found for ${spice.name}` });
      }
      unit = 'g';
      packLabel = pack.label;
      grams = Number((pack.grams * qty).toFixed(3));
      unitPrice = Number(pack.price_kes);
    } else {
      grams = toGrams(qty, unit);
      const unitWeightKg = toGrams(1, unit) / 1000;
      unitPrice = item.unit_price ? Number(item.unit_price) : Number((spice.selling_price_per_kg * unitWeightKg).toFixed(2));
    }

    const fefo = allocateFEFO(req.db, spice.id, grams);
    if (!fefo.fulfilled) {
      return res.status(400).json({
        error: `Insufficient QA-passed stock for ${spice.name}: need ${(grams / 1000).toFixed(2)} kg, available ${(fefo.available_grams / 1000).toFixed(2)} kg`,
      });
    }

    const lineTotal = Number((qty * unitPrice).toFixed(2));
    subtotal += lineTotal;

    preparedLines.push({
      spice_id: spice.id,
      spice_name: spice.name,
      unit,
      pack_label: packLabel,
      requested_qty: qty,
      requested_grams: grams,
      unit_price: unitPrice,
      allocations: fefo.allocations,
    });
  }

  const discountAmount = Number(((subtotal * customer.discount_pct) / 100).toFixed(2));
  const taxable = subtotal - discountAmount;
  const taxAmount = effectiveChannel === 'Retail' ? Number((taxable * 0.08).toFixed(2)) : 0;
  const totalAmount = Number((taxable + taxAmount).toFixed(2));

  req.db.exec('BEGIN');
  try {
    const orderRes = req.db
      .prepare(
        `INSERT INTO sales_orders (order_number, customer_id, channel, status, order_date, subtotal, discount_amount, tax_amount, total_amount, created_by, notes)
         VALUES (?, ?, ?, 'Confirmed', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        orderNumber,
        customer.id,
        effectiveChannel,
        orderDate,
        Number(subtotal.toFixed(2)),
        discountAmount,
        taxAmount,
        totalAmount,
        req.user.id,
        notes
      );

    const orderId = orderRes.lastInsertRowid;
    const insItem = req.db.prepare(
      `INSERT INTO sales_order_items (order_id, spice_id, batch_id, quantity, unit, pack_label, grams_total, unit_price, cost_per_kg, line_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updBatch = req.db.prepare('UPDATE batches SET remaining_grams = round(remaining_grams - ?, 3) WHERE id = ?');
    const insMove = req.db.prepare(
      `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes)
       VALUES (?, 'ORDER_DISPATCH', ?, 'SalesOrder', ?, ?, ?)`
    );

    for (const line of preparedLines) {
      for (const alloc of line.allocations) {
        const share = alloc.grams / line.requested_grams;
        const allocQty = Number((line.requested_qty * share).toFixed(3));
        const allocLineTotal = Number((allocQty * line.unit_price).toFixed(2));
        insItem.run(
          orderId,
          line.spice_id,
          alloc.batch_id,
          allocQty,
          line.unit,
          line.pack_label || '',
          alloc.grams,
          line.unit_price,
          alloc.cost_per_kg,
          allocLineTotal
        );
        updBatch.run(alloc.grams, alloc.batch_id);
        insMove.run(alloc.batch_id, -alloc.grams, orderNumber, req.user.id, `FEFO allocated for ${customer.name}`);
      }
    }

    req.db.exec('COMMIT');
    logAudit(req.db, req.user, 'CREATE_ORDER', 'SalesOrder', orderNumber, `Created order ${orderNumber} for ${customer.name} (KSh ${totalAmount.toLocaleString()})`);

    const created = req.db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(orderId);
    res.status(201).json({ order: created });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.patch('/orders/:id/status', requireAuth, requireRole('Admin', 'Sales', 'Warehouse Manager'), (req, res) => {
  const orderId = Number(req.params.id);
  const { status, tracking_number } = req.body || {};
  const allowed = ['Draft', 'Confirmed', 'Packing', 'Dispatched', 'Delivered', 'Cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid order status' });
  }

  const order = req.db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(orderId);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const dispatchDate = status === 'Dispatched' && !order.dispatch_date
    ? new Date().toISOString().slice(0, 10)
    : order.dispatch_date;

  const nextTracking = tracking_number ?? (status === 'Dispatched' && !order.tracking_number ? generateCode('TRK') : order.tracking_number);

  req.db
    .prepare('UPDATE sales_orders SET status = ?, dispatch_date = ?, tracking_number = ? WHERE id = ?')
    .run(status, dispatchDate, nextTracking, orderId);

  logAudit(req.db, req.user, 'UPDATE_ORDER_STATUS', 'SalesOrder', order.order_number, `Status changed ${order.status} -> ${status}`);
  const updated = req.db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(orderId);
  res.json({ order: updated });
});

export default router;
