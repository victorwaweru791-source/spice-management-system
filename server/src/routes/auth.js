import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth, requireRole, signToken, logAudit } from '../middleware/auth.js';

const router = Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = req.db
    .prepare('SELECT id, name, email, password_hash, role, customer_id, active FROM users WHERE lower(email) = lower(?)')
    .get(email.trim());

  if (!user || !user.active || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = signToken(user);
  logAudit(req.db, user, 'USER_LOGIN', 'User', user.id, `${user.name} (${user.role}) signed in.`);
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, customer_id: user.customer_id },
  });
});

// Self-service Client registration: every client gets their own login & linked customer profile
router.post('/register', (req, res) => {
  const { name, email, password, company_name = '', phone = '', address = '' } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Full name, email, and password are required' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const existing = req.db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(email.trim());
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const customerName = company_name.trim() || name.trim();

  req.db.exec('BEGIN');
  try {
    const custRes = req.db
      .prepare(
        `INSERT INTO customers (name, contact_name, email, phone, address, pricing_tier, discount_pct, payment_terms)
         VALUES (?, ?, ?, ?, ?, 'Retail', 0.0, 'Prepaid')`
      )
      .run(customerName, name.trim(), email.trim(), phone.trim(), address.trim());

    const customerId = Number(custRes.lastInsertRowid);
    const userRes = req.db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, customer_id, active)
         VALUES (?, ?, ?, 'Client', ?, 1)`
      )
      .run(name.trim(), email.trim(), passwordHash, customerId);

    req.db.exec('COMMIT');

    const user = req.db
      .prepare('SELECT id, name, email, role, customer_id FROM users WHERE id = ?')
      .get(userRes.lastInsertRowid);
    const token = signToken(user);

    logAudit(req.db, user, 'REGISTER_CLIENT', 'User', user.id, `New client registered: ${user.email} (${customerName})`);
    res.status(201).json({ token, user });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

// Step 1 of Forgot Password: verify email and issue a 15-minute reset code
router.post('/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: 'Email address is required' });
  }

  const user = req.db
    .prepare('SELECT id, name, email, role, active FROM users WHERE lower(email) = lower(?)')
    .get(email.trim());

  if (!user || !user.active) {
    return res.status(404).json({ error: 'No active account found with that email address' });
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  req.db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0').run(user.id);
  req.db
    .prepare(
      `INSERT INTO password_resets (user_id, code, expires_at, used)
       VALUES (?, ?, datetime('now', '+15 minutes'), 0)`
    )
    .run(user.id, code);

  logAudit(req.db, user, 'REQUEST_PASSWORD_RESET', 'User', user.id, `Password reset code requested for ${user.email}`);
  res.json({
    message: 'Verification code generated. Proceed to change your password.',
    email: user.email,
    reset_code: code,
  });
});

// Step 2 of Forgot Password: verify code and change password
router.post('/reset-password', (req, res) => {
  const { email, code, new_password } = req.body || {};
  if (!email || !code || !new_password) {
    return res.status(400).json({ error: 'Email, verification code, and new password are required' });
  }
  if (String(new_password).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }

  const user = req.db
    .prepare('SELECT id, name, email, role, active FROM users WHERE lower(email) = lower(?)')
    .get(email.trim());

  if (!user || !user.active) {
    return res.status(404).json({ error: 'Account not found' });
  }

  const resetRow = req.db
    .prepare(
      `SELECT id FROM password_resets
       WHERE user_id = ? AND code = ? AND used = 0 AND expires_at > datetime('now')
       ORDER BY id DESC LIMIT 1`
    )
    .get(user.id, String(code).trim());

  if (!resetRow) {
    return res.status(400).json({ error: 'Invalid or expired verification code' });
  }

  const nextHash = bcrypt.hashSync(String(new_password), 10);
  req.db.exec('BEGIN');
  try {
    req.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, user.id);
    req.db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
    req.db.exec('COMMIT');
  } catch (err) {
    req.db.exec('ROLLBACK');
    return res.status(500).json({ error: err.message });
  }

  logAudit(req.db, user, 'PASSWORD_CHANGED', 'User', user.id, `${user.email} changed password via forgot-password flow.`);
  res.json({ message: 'Password updated successfully. You can now sign in.' });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.get('/users', requireAuth, requireRole('Admin'), (req, res) => {
  const users = req.db
    .prepare('SELECT id, name, email, role, customer_id, active, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

router.post('/users', requireAuth, requireRole('Admin'), (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'name, email, password, and role are required' });
  }
  const allowedRoles = ['Admin', 'Warehouse Manager', 'Quality Assurance', 'Sales', 'Client'];
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  const existing = req.db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(email.trim());
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  let customerId = null;

  req.db.exec('BEGIN');
  try {
    if (role === 'Client') {
      const custRes = req.db
        .prepare(
          `INSERT INTO customers (name, contact_name, email, phone, address, pricing_tier, discount_pct, payment_terms)
           VALUES (?, ?, ?, '', '', 'Retail', 0.0, 'Prepaid')`
        )
        .run(name.trim(), name.trim(), email.trim());
      customerId = Number(custRes.lastInsertRowid);
    }

    const result = req.db
      .prepare('INSERT INTO users (name, email, password_hash, role, customer_id, active) VALUES (?, ?, ?, ?, ?, 1)')
      .run(name.trim(), email.trim(), passwordHash, role, customerId);

    req.db.exec('COMMIT');

    const created = req.db
      .prepare('SELECT id, name, email, role, customer_id, active, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);

    logAudit(req.db, req.user, 'CREATE_USER', 'User', created.id, `Created user ${created.email} with role ${created.role}`);
    res.status(201).json({ user: created });
  } catch (err) {
    req.db.exec('ROLLBACK');
    res.status(500).json({ error: err.message });
  }
});

router.patch('/users/:id', requireAuth, requireRole('Admin'), (req, res) => {
  const userId = Number(req.params.id);
  const existing = req.db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!existing) {
    return res.status(404).json({ error: 'User not found' });
  }

  const { role, active } = req.body || {};
  const nextRole = role ?? existing.role;
  const nextActive = typeof active === 'boolean' ? (active ? 1 : 0) : existing.active;

  req.db.prepare('UPDATE users SET role = ?, active = ? WHERE id = ?').run(nextRole, nextActive, userId);
  const updated = req.db
    .prepare('SELECT id, name, email, role, customer_id, active, created_at FROM users WHERE id = ?')
    .get(userId);

  logAudit(req.db, req.user, 'UPDATE_USER', 'User', userId, `Updated user ${updated.email}: role=${updated.role}, active=${updated.active}`);
  res.json({ user: updated });
});

export default router;
