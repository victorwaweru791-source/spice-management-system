import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/dashboard', requireAuth, requireRole('Admin'), (req, res) => {
  const stockSummary = req.db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN qa_status = 'Passed' THEN remaining_grams ELSE 0 END), 0) / 1000.0 AS available_kg,
        COALESCE(SUM(CASE WHEN qa_status = 'Passed' THEN (remaining_grams / 1000.0) * landed_cost_per_kg ELSE 0 END), 0) AS inventory_value,
        COALESCE(SUM(CASE WHEN qa_status = 'Quarantine' THEN remaining_grams ELSE 0 END), 0) / 1000.0 AS quarantine_kg,
        COUNT(CASE WHEN remaining_grams > 0 THEN 1 END) AS active_batches,
        COUNT(CASE WHEN remaining_grams > 0 AND julianday(expiry_date) - julianday('now') <= 45 THEN 1 END) AS expiring_soon_count,
        COUNT(CASE WHEN qa_status IN ('Pending', 'Quarantine') AND remaining_grams > 0 THEN 1 END) AS qa_attention_count
       FROM batches`
    )
    .get();

  const lowStockCount = req.db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM (
        SELECT s.id, s.reorder_level_grams,
               COALESCE(SUM(CASE WHEN b.qa_status = 'Passed' THEN b.remaining_grams ELSE 0 END), 0) AS avail
        FROM spices s LEFT JOIN batches b ON b.spice_id = s.id
        GROUP BY s.id
        HAVING avail < s.reorder_level_grams
      )`
    )
    .get().cnt;

  const salesSummary = req.db
    .prepare(
      `SELECT
        COUNT(*) AS order_count,
        COALESCE(SUM(total_amount), 0) AS total_revenue
       FROM sales_orders WHERE status != 'Cancelled'`
    )
    .get();

  const cogsSummary = req.db
    .prepare(
      `SELECT COALESCE(SUM((soi.grams_total / 1000.0) * soi.cost_per_kg), 0) AS total_cogs
       FROM sales_order_items soi
       JOIN sales_orders so ON so.id = soi.order_id
       WHERE so.status != 'Cancelled'`
    )
    .get();

  const grossProfit = Number((salesSummary.total_revenue - cogsSummary.total_cogs).toFixed(2));
  const grossMarginPct = salesSummary.total_revenue > 0
    ? Number(((grossProfit / salesSummary.total_revenue) * 100).toFixed(1))
    : 0;

  const recentMovements = req.db
    .prepare(
      `SELECT sm.*, b.batch_number, s.name AS spice_name, u.name AS performed_by_name
       FROM stock_movements sm
       JOIN batches b ON b.id = sm.batch_id
       JOIN spices s ON s.id = b.spice_id
       LEFT JOIN users u ON u.id = sm.performed_by
       ORDER BY sm.id DESC LIMIT 8`
    )
    .all();

  res.json({
    kpis: {
      available_kg: Number(stockSummary.available_kg.toFixed(2)),
      inventory_value: Number(stockSummary.inventory_value.toFixed(2)),
      quarantine_kg: Number(stockSummary.quarantine_kg.toFixed(2)),
      active_batches: stockSummary.active_batches,
      expiring_soon_count: stockSummary.expiring_soon_count,
      qa_attention_count: stockSummary.qa_attention_count,
      low_stock_count: lowStockCount,
      order_count: salesSummary.order_count,
      total_revenue: Number(salesSummary.total_revenue.toFixed(2)),
      gross_profit: grossProfit,
      gross_margin_pct: grossMarginPct,
    },
    recentMovements,
  });
});

router.get('/reports', requireAuth, requireRole('Admin'), (req, res) => {
  // 1. Profit margin per spice / blend
  const profitMargins = req.db
    .prepare(
      `SELECT s.id, s.sku, s.name, s.is_blend, s.selling_price_per_kg, s.standard_cost_per_kg,
              COALESCE(SUM(CASE WHEN so.status != 'Cancelled' THEN soi.grams_total ELSE 0 END), 0) / 1000.0 AS kg_sold,
              COALESCE(SUM(CASE WHEN so.status != 'Cancelled' THEN soi.line_total ELSE 0 END), 0) AS revenue,
              COALESCE(SUM(CASE WHEN so.status != 'Cancelled' THEN (soi.grams_total / 1000.0) * soi.cost_per_kg ELSE 0 END), 0) AS cogs
       FROM spices s
       LEFT JOIN sales_order_items soi ON soi.spice_id = s.id
       LEFT JOIN sales_orders so ON so.id = soi.order_id
       GROUP BY s.id
       ORDER BY revenue DESC, s.selling_price_per_kg DESC`
    )
    .all()
    .map((r) => {
      const grossProfit = Number((r.revenue - r.cogs).toFixed(2));
      const realizedMarginPct = r.revenue > 0 ? Number(((grossProfit / r.revenue) * 100).toFixed(1)) : Number((((r.selling_price_per_kg - r.standard_cost_per_kg) / r.selling_price_per_kg) * 100).toFixed(1));
      return {
        ...r,
        kg_sold: Number(r.kg_sold.toFixed(2)),
        revenue: Number(r.revenue.toFixed(2)),
        cogs: Number(r.cogs.toFixed(2)),
        gross_profit: grossProfit,
        margin_pct: realizedMarginPct,
      };
    });

  // 2. Wastage & production shrinkage report
  const productionShrinkage = req.db
    .prepare(
      `SELECT pr.run_number, r.name AS recipe_name, pr.target_input_grams / 1000.0 AS input_kg,
              pr.actual_output_grams / 1000.0 AS output_kg, pr.weight_loss_grams / 1000.0 AS loss_kg,
              pr.yield_pct, pr.completed_date
       FROM production_runs pr
       JOIN recipes r ON r.id = pr.recipe_id
       WHERE pr.status = 'Completed'
       ORDER BY pr.id DESC`
    )
    .all();

  const wastageEntries = req.db
    .prepare(
      `SELECT sm.id, sm.grams_delta, sm.notes, sm.created_at, b.batch_number, b.landed_cost_per_kg, s.name AS spice_name
       FROM stock_movements sm
       JOIN batches b ON b.id = sm.batch_id
       JOIN spices s ON s.id = b.spice_id
       WHERE sm.movement_type = 'WASTAGE'
       ORDER BY sm.id DESC`
    )
    .all()
    .map((w) => ({
      ...w,
      loss_kg: Number((Math.abs(w.grams_delta) / 1000).toFixed(3)),
      loss_value: Number(((Math.abs(w.grams_delta) / 1000) * w.landed_cost_per_kg).toFixed(2)),
    }));

  const quarantinedValue = req.db
    .prepare(
      `SELECT COALESCE(SUM(remaining_grams) / 1000.0, 0) AS kg,
              COALESCE(SUM((remaining_grams / 1000.0) * landed_cost_per_kg), 0) AS value
       FROM batches WHERE qa_status IN ('Quarantine', 'Failed') AND remaining_grams > 0`
    )
    .get();

  // 3. Fast vs slow-moving stock & demand forecasting (30-day consumption + sales)
  const stockVelocity = req.db
    .prepare(
      `SELECT s.id, s.sku, s.name, s.category, s.is_blend, s.reorder_level_grams,
              COALESCE((SELECT SUM(b.remaining_grams) FROM batches b WHERE b.spice_id = s.id AND b.qa_status = 'Passed'), 0) AS current_grams,
              COALESCE((SELECT SUM(ABS(sm.grams_delta))
                        FROM stock_movements sm
                        JOIN batches b ON b.id = sm.batch_id
                        WHERE b.spice_id = s.id
                          AND sm.movement_type IN ('ORDER_DISPATCH', 'PRODUCTION_CONSUME')
                          AND julianday('now') - julianday(sm.created_at) <= 30), 0) AS outflow_30d_grams
       FROM spices s
       ORDER BY outflow_30d_grams DESC`
    )
    .all()
    .map((v) => {
      const currentKg = Number((v.current_grams / 1000).toFixed(2));
      const outflow30dKg = Number((v.outflow_30d_grams / 1000).toFixed(2));
      const dailyBurnKg = outflow30dKg / 30;
      const daysOfSupply = dailyBurnKg > 0 ? Math.round(currentKg / dailyBurnKg) : 999;
      const projectedNext30dKg = Number((outflow30dKg * 1.15).toFixed(2)); // +15% seasonal buffer
      const suggestedReorderKg = Math.max(0, Number((projectedNext30dKg + v.reorder_level_grams / 1000 - currentKg).toFixed(1)));
      const velocityTier = outflow30dKg >= 10 ? 'Fast-Moving' : outflow30dKg >= 2 ? 'Steady' : 'Slow-Moving';
      return {
        id: v.id,
        sku: v.sku,
        name: v.name,
        category: v.category,
        current_kg: currentKg,
        outflow_30d_kg: outflow30dKg,
        days_of_supply: daysOfSupply,
        projected_30d_demand_kg: projectedNext30dKg,
        suggested_reorder_kg: suggestedReorderKg,
        velocity_tier: velocityTier,
      };
    });

  res.json({
    profitMargins,
    wastage: {
      productionShrinkage,
      wastageEntries,
      quarantined_kg: Number(quarantinedValue.kg.toFixed(2)),
      quarantined_value: Number(quarantinedValue.value.toFixed(2)),
    },
    stockVelocity,
  });
});

router.get('/audit-logs', requireAuth, requireRole('Admin'), (req, res) => {
  const logs = req.db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
    .all();
  res.json({ logs });
});

export default router;
