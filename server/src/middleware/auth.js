import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.SMS_JWT_SECRET || 'sms-spicecraft-dev-secret-2026';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role, customer_id: user.customer_id ?? null },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = req.db
      .prepare('SELECT id, name, email, role, customer_id, active FROM users WHERE id = ?')
      .get(payload.id);
    if (!user || !user.active) {
      return res.status(401).json({ error: 'User account is inactive or missing' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied for role "${req.user.role}". Required: ${allowedRoles.join(', ')}`,
      });
    }
    next();
  };
}

export function logAudit(db, user, action, entityType, entityId, details) {
  db.prepare(
    `INSERT INTO audit_logs (user_id, user_name, user_role, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    user?.id ?? null,
    user?.name ?? 'System',
    user?.role ?? 'System',
    action,
    entityType,
    String(entityId),
    details
  );
}
