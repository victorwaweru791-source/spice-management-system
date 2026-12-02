import { Router } from 'express';
import { requireAuth, requireRole, logAudit } from '../middleware/auth.js';

const router = Router();

router.get('/inspections', requireAuth, requireRole('Admin'), (req, res) => {
  const inspections = req.db
    .prepare(
      `SELECT q.*, b.batch_number, b.remaining_grams, b.qa_status AS current_batch_status,
              s.name AS spice_name, s.sku AS spice_sku, s.target_moisture_max,
              u.name AS inspector_name
       FROM qa_inspections q
       JOIN batches b ON b.id = q.batch_id
       JOIN spices s ON s.id = b.spice_id
       LEFT JOIN users u ON u.id = q.inspector_id
       ORDER BY date(q.inspection_date) DESC, q.id DESC`
    )
    .all();
  res.json({ inspections });
});

router.post('/inspections', requireAuth, requireRole('Admin'), (req, res) => {
  const {
    batch_id,
    moisture_pct,
    aroma_score,
    foreign_matter_pct = 0.02,
    microbial_pass = true,
    aflatoxin_ppb = 1.0,
    lab_certificate_ref,
    decision,
    notes = '',
  } = req.body || {};

  const batch = req.db
    .prepare(
      `SELECT b.*, s.name AS spice_name, s.target_moisture_max
       FROM batches b JOIN spices s ON s.id = b.spice_id WHERE b.id = ?`
    )
    .get(Number(batch_id));

  if (!batch) {
    return res.status(404).json({ error: 'Batch not found' });
  }
  if (!['Passed', 'Quarantine', 'Failed'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Passed, Quarantine, or Failed' });
  }

  const inspectionDate = new Date().toISOString().slice(0, 10);
  const certRef = lab_certificate_ref || `COA-HACCP-${Date.now().toString().slice(-6)}`;

  req.db.exec('BEGIN');
  try {
    const insRes = req.db
      .prepare(
        `INSERT INTO qa_inspections (batch_id, inspector_id, inspection_date, moisture_pct, aroma_score, foreign_matter_pct, microbial_pass, aflatoxin_ppb, lab_certificate_ref, decision, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        batch.id,
        req.user.id,
        inspectionDate,
        Number(moisture_pct),
        Number(aroma_score),
        Number(foreign_matter_pct),
        microbial_pass ? 1 : 0,
        Number(aflatoxin_ppb),
        certRef,
        decision,
        notes
      );

    req.db
      .prepare(`UPDATE batches SET moisture_pct = ?, aroma_score = ?, qa_status = ? WHERE id = ?`)
      .run(Number(moisture_pct), Number(aroma_score), decision, batch.id);

    req.db.exec('COMMIT');

    logAudit(
      req.db,
      req.user,
      'QA_INSPECTION',
      'Batch',
      batch.batch_number,
      `QA ${decision} (${certRef}): Moisture ${moisture_pct}%, Aroma ${aroma_score}/100. ${notes}`
    );

    const inspection = req.db.prepare('SELECT * FROM qa_inspections WHERE id = ?').get(insRes.lastInsertRowid);
    res.status(201).json({ inspection });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

export default router;
