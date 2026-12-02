import { Router } from 'express';
import { requireAuth, requireRole, logAudit } from '../middleware/auth.js';
import { allocateFEFO } from '../utils/units.js';
import { generateCode, generateBarcode, addDaysISO } from '../utils/ids.js';

const router = Router();

router.get('/recipes', requireAuth, (req, res) => {
  const recipes = req.db
    .prepare(
      `SELECT r.*, sp.name AS output_spice_name, sp.sku AS output_sku, sp.selling_price_per_kg, sp.image_url
       FROM recipes r
       JOIN spices sp ON sp.id = r.output_spice_id
       ORDER BY r.name ASC`
    )
    .all();

  const ingStmt = req.db.prepare(
    `SELECT ri.*, sp.name AS spice_name, sp.sku AS spice_sku, sp.standard_cost_per_kg,
            COALESCE((SELECT SUM(b.remaining_grams) FROM batches b WHERE b.spice_id = sp.id AND b.qa_status = 'Passed'), 0) AS available_grams
     FROM recipe_ingredients ri
     JOIN spices sp ON sp.id = ri.spice_id
     WHERE ri.recipe_id = ?
     ORDER BY ri.ratio_pct DESC`
  );

  const enriched = recipes.map((r) => {
    const ingredients = ingStmt.all(r.id);
    const estCostPerKg = ingredients.reduce(
      (sum, ing) => sum + (ing.ratio_pct / 100) * ing.standard_cost_per_kg,
      0
    );
    const yieldAdjCostPerKg = r.expected_yield_pct > 0 ? estCostPerKg / (r.expected_yield_pct / 100) : estCostPerKg;
    return {
      ...r,
      ingredients,
      estimated_cost_per_kg: Number(yieldAdjCostPerKg.toFixed(2)),
    };
  });

  res.json({ recipes: enriched });
});

router.post('/recipes', requireAuth, requireRole('Admin', 'Warehouse Manager', 'Quality Assurance'), (req, res) => {
  const {
    code,
    name,
    output_spice_id,
    expected_yield_pct = 96.0,
    process_steps = 'Clean -> Roast -> Grind -> Blend -> Sieve -> Pack',
    notes = '',
    ingredients = [],
  } = req.body || {};

  if (!code || !name || !output_spice_id) {
    return res.status(400).json({ error: 'code, name, and output_spice_id are required' });
  }
  const totalPct = ingredients.reduce((s, i) => s + Number(i.ratio_pct || 0), 0);
  if (Math.abs(totalPct - 100) > 0.1) {
    return res.status(400).json({ error: `Ingredient ratios must sum to 100% (got ${totalPct}%)` });
  }

  req.db.exec('BEGIN');
  try {
    const recRes = req.db
      .prepare(
        `INSERT INTO recipes (code, name, output_spice_id, expected_yield_pct, process_steps, notes)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(code.trim().toUpperCase(), name.trim(), Number(output_spice_id), Number(expected_yield_pct), process_steps, notes);

    const insIng = req.db.prepare(
      `INSERT INTO recipe_ingredients (recipe_id, spice_id, ratio_pct, prep_note) VALUES (?, ?, ?, ?)`
    );
    for (const ing of ingredients) {
      insIng.run(recRes.lastInsertRowid, Number(ing.spice_id), Number(ing.ratio_pct), ing.prep_note || '');
    }
    req.db.exec('COMMIT');

    logAudit(req.db, req.user, 'CREATE_RECIPE', 'Recipe', code, `Created blend BOM ${code} (${name})`);
    const recipe = req.db.prepare('SELECT * FROM recipes WHERE id = ?').get(recRes.lastInsertRowid);
    res.status(201).json({ recipe });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(400).json({ error: err.message });
  }
});

router.get('/runs', requireAuth, (req, res) => {
  const runs = req.db
    .prepare(
      `SELECT pr.*, r.name AS recipe_name, r.code AS recipe_code, r.expected_yield_pct,
              sp.name AS output_spice_name, sp.sku AS output_sku,
              ob.batch_number AS output_batch_number, u.name AS operator_name
       FROM production_runs pr
       JOIN recipes r ON r.id = pr.recipe_id
       JOIN spices sp ON sp.id = r.output_spice_id
       LEFT JOIN batches ob ON ob.id = pr.output_batch_id
       LEFT JOIN users u ON u.id = pr.operator_id
       ORDER BY date(pr.scheduled_date) DESC, pr.id DESC`
    )
    .all();

  const consStmt = req.db.prepare(
    `SELECT pc.*, b.batch_number, sp.name AS spice_name, sp.sku AS spice_sku
     FROM production_consumptions pc
     JOIN batches b ON b.id = pc.source_batch_id
     JOIN spices sp ON sp.id = pc.spice_id
     WHERE pc.production_run_id = ?`
  );

  res.json({
    runs: runs.map((run) => ({
      ...run,
      consumptions: consStmt.all(run.id),
    })),
  });
});

/**
 * Preview FEFO allocation for a recipe and target batch input weight (kg or g)
 */
router.post('/preview-fefo', requireAuth, (req, res) => {
  const { recipe_id, target_input_kg } = req.body || {};
  const targetGrams = Number(target_input_kg) * 1000;
  if (!recipe_id || targetGrams <= 0) {
    return res.status(400).json({ error: 'recipe_id and positive target_input_kg required' });
  }

  const ingredients = req.db
    .prepare(
      `SELECT ri.*, sp.name AS spice_name, sp.sku AS spice_sku
       FROM recipe_ingredients ri
       JOIN spices sp ON sp.id = ri.spice_id
       WHERE ri.recipe_id = ?`
    )
    .all(Number(recipe_id));

  const plan = ingredients.map((ing) => {
    const reqGrams = Number(((ing.ratio_pct / 100) * targetGrams).toFixed(3));
    const fefo = allocateFEFO(req.db, ing.spice_id, reqGrams);
    return {
      spice_id: ing.spice_id,
      spice_name: ing.spice_name,
      spice_sku: ing.spice_sku,
      ratio_pct: ing.ratio_pct,
      required_grams: reqGrams,
      ...fefo,
    };
  });

  const canProduce = plan.every((p) => p.fulfilled);
  res.json({ canProduce, plan });
});

/**
 * Create and optionally complete a blending production run immediately with FEFO deduction
 */
router.post('/runs', requireAuth, requireRole('Admin', 'Warehouse Manager'), (req, res) => {
  const {
    recipe_id,
    target_input_kg,
    actual_output_kg,
    complete_immediately = true,
    warehouse_bin = 'F1-01',
    notes = '',
  } = req.body || {};

  const recipe = req.db
    .prepare(
      `SELECT r.*, sp.sku AS output_sku, sp.name AS output_name, sp.shelf_life_days, sp.default_unit, sp.target_moisture_max
       FROM recipes r
       JOIN spices sp ON sp.id = r.output_spice_id
       WHERE r.id = ?`
    )
    .get(Number(recipe_id));

  if (!recipe) {
    return res.status(404).json({ error: 'Recipe not found' });
  }

  const targetInputGrams = Number((Number(target_input_kg) * 1000).toFixed(3));
  if (targetInputGrams <= 0) {
    return res.status(400).json({ error: 'Target input kg must be positive' });
  }

  const ingredients = req.db
    .prepare('SELECT * FROM recipe_ingredients WHERE recipe_id = ?')
    .all(recipe.id);

  // Check FEFO availability for all ingredients first
  const allocationsByIng = [];
  for (const ing of ingredients) {
    const reqGrams = Number(((ing.ratio_pct / 100) * targetInputGrams).toFixed(3));
    const fefo = allocateFEFO(req.db, ing.spice_id, reqGrams);
    if (!fefo.fulfilled) {
      const sp = req.db.prepare('SELECT name FROM spices WHERE id = ?').get(ing.spice_id);
      return res.status(400).json({
        error: `Insufficient QA-passed stock for ${sp.name}: need ${(reqGrams / 1000).toFixed(2)} kg, available ${(fefo.available_grams / 1000).toFixed(2)} kg`,
      });
    }
    allocationsByIng.push({ spice_id: ing.spice_id, allocations: fefo.allocations });
  }

  const runNumber = generateCode('RUN');
  const today = new Date().toISOString().slice(0, 10);
  const actualOutputGrams = complete_immediately
    ? Number(((actual_output_kg ? Number(actual_output_kg) : Number(target_input_kg) * (recipe.expected_yield_pct / 100)) * 1000).toFixed(3))
    : null;

  if (complete_immediately && (actualOutputGrams <= 0 || actualOutputGrams > targetInputGrams * 1.05)) {
    return res.status(400).json({ error: 'Invalid actual output weight' });
  }

  req.db.exec('BEGIN');
  try {
    const runRes = req.db
      .prepare(
        `INSERT INTO production_runs (run_number, recipe_id, target_input_grams, actual_output_grams, yield_pct, weight_loss_grams, status, scheduled_date, completed_date, operator_id, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        runNumber,
        recipe.id,
        targetInputGrams,
        actualOutputGrams,
        complete_immediately ? Number(((actualOutputGrams / targetInputGrams) * 100).toFixed(2)) : null,
        complete_immediately ? Number((targetInputGrams - actualOutputGrams).toFixed(3)) : 0,
        complete_immediately ? 'Completed' : 'Scheduled',
        today,
        complete_immediately ? today : null,
        req.user.id,
        notes
      );

    const runId = runRes.lastInsertRowid;
    let totalMaterialCost = 0;

    // Deduct FEFO batches and log production consumptions
    const updBatch = req.db.prepare('UPDATE batches SET remaining_grams = round(remaining_grams - ?, 3) WHERE id = ?');
    const insCons = req.db.prepare(
      `INSERT INTO production_consumptions (production_run_id, source_batch_id, spice_id, grams_consumed, cost_allocated)
       VALUES (?, ?, ?, ?, ?)`
    );
    const insMove = req.db.prepare(
      `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes)
       VALUES (?, 'PRODUCTION_CONSUME', ?, 'ProductionRun', ?, ?, ?)`
    );

    for (const item of allocationsByIng) {
      for (const alloc of item.allocations) {
        updBatch.run(alloc.grams, alloc.batch_id);
        insCons.run(runId, alloc.batch_id, item.spice_id, alloc.grams, alloc.line_cost);
        insMove.run(alloc.batch_id, -alloc.grams, runNumber, req.user.id, `FEFO consumed for ${recipe.name}`);
        totalMaterialCost += alloc.line_cost;
      }
    }

    let outputBatch = null;
    if (complete_immediately) {
      const outputCostPerKg = Number(((totalMaterialCost / actualOutputGrams) * 1000).toFixed(2));
      const outBatchNumber = generateCode('BCH');
      const outBarcode = generateBarcode(recipe.output_sku, outBatchNumber);
      const expDate = addDaysISO(today, recipe.shelf_life_days);

      const batchRes = req.db
        .prepare(
          `INSERT INTO batches (batch_number, barcode, spice_id, origin_location, harvest_lot, initial_grams, remaining_grams, storage_unit, landed_cost_per_kg, received_date, expiry_date, moisture_pct, aroma_score, qa_status, batch_type, warehouse_bin)
           VALUES (?, ?, ?, 'In-House Blending Facility', ?, ?, ?, ?, ?, ?, ?, ?, 98.0, 'Passed', 'Blend', ?)`
        )
        .run(
          outBatchNumber,
          outBarcode,
          recipe.output_spice_id,
          runNumber,
          actualOutputGrams,
          actualOutputGrams,
          recipe.default_unit,
          outputCostPerKg,
          today,
          expDate,
          Number((recipe.target_moisture_max - 0.8).toFixed(1)),
          warehouse_bin
        );

      req.db.prepare('UPDATE production_runs SET output_batch_id = ? WHERE id = ?').run(batchRes.lastInsertRowid, runId);
      req.db
        .prepare(
          `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes)
           VALUES (?, 'PRODUCTION_OUTPUT', ?, 'ProductionRun', ?, ?, ?)`
        )
        .run(batchRes.lastInsertRowid, actualOutputGrams, runNumber, req.user.id, `Produced ${recipe.output_name} (${((actualOutputGrams / targetInputGrams) * 100).toFixed(1)}% yield)`);

      outputBatch = req.db.prepare('SELECT * FROM batches WHERE id = ?').get(batchRes.lastInsertRowid);
    }

    req.db.exec('COMMIT');
    logAudit(req.db, req.user, 'CREATE_PRODUCTION_RUN', 'ProductionRun', runNumber, `Executed ${runNumber} for ${recipe.name} (${target_input_kg} kg input)`);

    const run = req.db.prepare('SELECT * FROM production_runs WHERE id = ?').get(runId);
    res.status(201).json({ run, outputBatch });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.post('/runs/:id/complete', requireAuth, requireRole('Admin', 'Warehouse Manager'), (req, res) => {
  const runId = Number(req.params.id);
  const { actual_output_kg, warehouse_bin = 'F1-01' } = req.body || {};

  const run = req.db.prepare('SELECT * FROM production_runs WHERE id = ?').get(runId);
  if (!run) {
    return res.status(404).json({ error: 'Production run not found' });
  }
  if (run.status === 'Completed') {
    return res.status(400).json({ error: 'Production run already completed' });
  }

  const recipe = req.db
    .prepare(
      `SELECT r.*, sp.sku AS output_sku, sp.name AS output_name, sp.shelf_life_days, sp.default_unit, sp.target_moisture_max
       FROM recipes r JOIN spices sp ON sp.id = r.output_spice_id WHERE r.id = ?`
    )
    .get(run.recipe_id);

  const actualGrams = actual_output_kg
    ? Number((Number(actual_output_kg) * 1000).toFixed(3))
    : Number((run.target_input_grams * (recipe.expected_yield_pct / 100)).toFixed(3));

  const totalCostRow = req.db
    .prepare('SELECT COALESCE(SUM(cost_allocated), 0) AS total FROM production_consumptions WHERE production_run_id = ?')
    .get(runId);

  const costPerKg = Number(((totalCostRow.total / actualGrams) * 1000).toFixed(2));
  const yieldPct = Number(((actualGrams / run.target_input_grams) * 100).toFixed(2));
  const weightLoss = Number((run.target_input_grams - actualGrams).toFixed(3));
  const today = new Date().toISOString().slice(0, 10);
  const batchNumber = generateCode('BCH');
  const barcode = generateBarcode(recipe.output_sku, batchNumber);

  req.db.exec('BEGIN');
  try {
    const batchRes = req.db
      .prepare(
        `INSERT INTO batches (batch_number, barcode, spice_id, origin_location, harvest_lot, initial_grams, remaining_grams, storage_unit, landed_cost_per_kg, received_date, expiry_date, moisture_pct, aroma_score, qa_status, batch_type, warehouse_bin)
         VALUES (?, ?, ?, 'In-House Blending Facility', ?, ?, ?, ?, ?, ?, ?, ?, 98.0, 'Passed', 'Blend', ?)`
      )
      .run(
        batchNumber,
        barcode,
        recipe.output_spice_id,
        run.run_number,
        actualGrams,
        actualGrams,
        recipe.default_unit,
        costPerKg,
        today,
        addDaysISO(today, recipe.shelf_life_days),
        Number((recipe.target_moisture_max - 0.8).toFixed(1)),
        warehouse_bin
      );

    req.db
      .prepare(
        `UPDATE production_runs
         SET actual_output_grams = ?, yield_pct = ?, weight_loss_grams = ?, status = 'Completed', completed_date = ?, output_batch_id = ?
         WHERE id = ?`
      )
      .run(actualGrams, yieldPct, weightLoss, today, batchRes.lastInsertRowid, runId);

    req.db
      .prepare(
        `INSERT INTO stock_movements (batch_id, movement_type, grams_delta, reference_type, reference_id, performed_by, notes)
         VALUES (?, 'PRODUCTION_OUTPUT', ?, 'ProductionRun', ?, ?, ?)`
      )
      .run(batchRes.lastInsertRowid, actualGrams, run.run_number, req.user.id, `Completed run (${yieldPct}% yield)`);

    req.db.exec('COMMIT');
    logAudit(req.db, req.user, 'COMPLETE_PRODUCTION', 'ProductionRun', run.run_number, `Completed ${run.run_number}, output batch ${batchNumber}, yield ${yieldPct}%`);
    res.json({ message: 'Production run completed', yield_pct: yieldPct, output_batch_number: batchNumber });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

export default router;
