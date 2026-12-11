import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import apiRouter from './routes';
import { initWebSocketServer } from './realtime/wsHub';
import { checkDatabaseConnection } from './config/database';
import { runMigrations } from './db/migrate';
import { runSeed } from './db/seed';
import { securityHeaders, buildCorsOptions, createRateLimiter } from './middleware/security';
import { apiAuthMiddleware } from './middleware/auth';
import { notFoundHandler, globalErrorHandler } from './middleware/errorHandler';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Baseline security headers, allowlisted CORS, and rate limiting
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
// Dedicated brute-force guard for login, plus clinic-LAN friendly ceiling for live multi-desk OPD sync
app.use('/api/auth/login', createRateLimiter({ windowMs: 60_000, max: 60 }));
app.use(createRateLimiter({ windowMs: 60_000, max: 1500 }));

// Scoped JSON payload limits: 2mb globally (DoS mitigation), 15mb only for procedure media routes
app.use('/api/procedures', express.json({ limit: '15mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Prevent caching of Protected Health Information (PHI) API responses
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  next();
});

// Static directory for uploaded procedure images & lab documents
app.use('/uploads', express.static(path.resolve(__dirname, '../../public/uploads')));

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (req.path !== '/api/health') {
      console.log(`[HTTP] ${req.method} ${req.path} -> ${res.statusCode} (${duration}ms)`);
    }
  });
  next();
});

// Root welcome & API health
app.get('/', (_req, res) => {
  res.json({
    name: 'MedFlow Clinical OS — Backend API Service',
    version: '1.0.0',
    documentation: '/api/health',
    endpoints: [
      '/api/patients',
      '/api/queue',
      '/api/vitals',
      '/api/consultations',
      '/api/billing',
      '/api/appointments',
      '/api/pharmacy/inventory',
      '/api/procedures',
      '/api/followup'
    ]
  });
});

// Mount all API routes under /api with configurable API auth protection
app.use('/api', apiAuthMiddleware, apiRouter);

// 404 & Global Error Handlers
app.use(notFoundHandler);
app.use(globalErrorHandler);

// Initialize and start server
async function startServer() {
  console.log('----------------------------------------------------');
  console.log('  MedFlow Clinical OS — Backend Starting up...');
  console.log('----------------------------------------------------');

  try {
    const isDbConnected = await checkDatabaseConnection();
    if (isDbConnected) {
      console.log('[PostgreSQL] ✅ Successfully connected to PostgreSQL database!');
      await runMigrations().catch(e => console.warn('[PostgreSQL] Migration notice:', e.message));
      if (process.env.SEED_DEMO_DATA === 'true') {
        await runSeed().catch(e => console.warn('[PostgreSQL] Seed notice:', e.message));
      }
    } else {
      console.warn('[PostgreSQL] ⚠️  PostgreSQL is not currently running on port 5432.');
      console.warn('[PostgreSQL] 💡 Running in resilient local cache mode. Start Docker or Postgres service to activate live PostgreSQL storage.');
      if (process.env.SEED_DEMO_DATA === 'true') {
        await runSeed().catch(() => {});
      }
    }
  } catch (err: any) {
    console.warn('[PostgreSQL] Startup probe notice:', err.message);
  }

  const httpServer = http.createServer(app);
  initWebSocketServer(httpServer);

  httpServer.listen(PORT, () => {
    console.log(`[Backend] 🚀 MedFlow REST API running on http://localhost:${PORT}`);
    console.log(`[Backend] ⚡ MedFlow WebSocket Hub running on ws://localhost:${PORT}/ws`);
    console.log(`[Backend] 📋 Health status: http://localhost:${PORT}/api/health`);
    console.log('----------------------------------------------------');
  });
}

startServer();

export default app;
