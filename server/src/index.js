import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './db/connection.js';
import { seedDatabase } from './db/seed.js';
import authRoutes from './routes/auth.js';
import inventoryRoutes from './routes/inventory.js';
import procurementRoutes from './routes/procurement.js';
import productionRoutes from './routes/production.js';
import qaRoutes from './routes/qa.js';
import salesRoutes from './routes/sales.js';
import analyticsRoutes from './routes/analytics.js';
import assistantRoutes from './routes/assistant.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const allowedOrigins = [
  'https://spice-management-system-z5lf.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  process.env.FRONTEND_URL,
].filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    // Allow requests with no origin (e.g., mobile apps, curl, Render health checks)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

export function createApp({ dbPath } = {}) {
  const db = getDb(dbPath);
  seedDatabase(db);

  const app = express();
  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));
  app.use(express.json({ limit: '2mb' }));

  // Attach database handle to request
  app.use((req, _res, next) => {
    req.db = db;
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Spice Management System API', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/procurement', procurementRoutes);
  app.use('/api/production', productionRoutes);
  app.use('/api/qa', qaRoutes);
  app.use('/api/sales', salesRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/assistant', assistantRoutes);

  // Serve built frontend if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  return { app, db };
}

if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  const port = Number(process.env.PORT || 4000);
  const { app } = createApp();
  app.listen(port, () => {
    console.log(`Spice Management System API running on http://localhost:${port}`);
  });
}
