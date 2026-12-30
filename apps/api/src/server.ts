import './utils/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { db, getDatabaseSizeKb } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { rateLimiter } from './middleware/auth.js';
import { telemetryMiddleware, getTelemetry } from './utils/telemetry.js';
import { isDemoModeEnabled, isUsingDefaultJwtSecret, isSandboxEnvironment } from './utils/env.js';
import { assertNoLiveStripeKeyOnSandbox } from './services/payments.js';
import { metaRouter } from './routes/meta.js';
import { authRouter } from './routes/auth.js';
import { businessesRouter } from './routes/businesses.js';
import { commerceRouter } from './routes/commerce.js';
import { communityRouter } from './routes/community.js';
import { merchantRouter } from './routes/merchant.js';
import { adminRouter } from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize SQLite schema & seed global multi-vertical data if empty
seedDatabase(false);

if ((process.env.NODE_ENV === 'production' || isSandboxEnvironment()) && isUsingDefaultJwtSecret()) {
  console.error('[ORBIS Security Error] Refusing to start in production/sandbox with missing/weak JWT_SECRET (min 24 chars).');
  process.exit(1);
}

try {
  assertNoLiveStripeKeyOnSandbox(process.env.STRIPE_SECRET_KEY);
} catch (err) {
  console.error('[ORBIS Security Error]', err instanceof Error ? err.message : err);
  process.exit(1);
}

export const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);
app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(telemetryMiddleware);
app.use(rateLimiter(500, 60_000));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'orbis-global-api',
    version: '1.0.0',
    commitSha: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'local',
    environment: isDemoModeEnabled() ? 'sandbox' : process.env.NODE_ENV || 'development',
    demoMode: isDemoModeEnabled(),
    dbSizeKb: getDatabaseSizeKb(),
    telemetry: getTelemetry(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/meta', metaRouter);
app.use('/api/auth', rateLimiter(120, 60_000), authRouter);
app.use('/api/businesses', businessesRouter);
app.use('/api/commerce', commerceRouter);
app.use('/api/community', communityRouter);
app.use('/api/merchant', merchantRouter);
app.use('/api/admin', adminRouter);

// Serve built web app in production if present (reliable path + gzipped assets + dotfile-safe SPA fallback)
const webDist = path.resolve(__dirname, '../../web/dist');
const indexHtmlPath = path.join(webDist, 'index.html');
if (fs.existsSync(indexHtmlPath)) {
  const indexHtmlContent = fs.readFileSync(indexHtmlPath, 'utf8');
  app.use('/assets', (req, res, next) => {
    if (!req.headers['accept-encoding']?.includes('gzip')) {
      next();
      return;
    }
    const cleanRel = req.path.replace(/^\/+/, '');
    if (!cleanRel || cleanRel.includes('..')) {
      next();
      return;
    }
    const filePath = path.join(webDist, 'assets', cleanRel);
    if (!fs.existsSync(filePath) || !/\.(js|css|svg)$/i.test(filePath)) {
      next();
      return;
    }
    const mime = filePath.endsWith('.js')
      ? 'application/javascript; charset=utf-8'
      : filePath.endsWith('.css')
      ? 'text/css; charset=utf-8'
      : 'image/svg+xml';
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(mime).send(zlib.gzipSync(fs.readFileSync(filePath)));
  });
  app.use(express.static(webDist, { dotfiles: 'allow', index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.status(200).type('html').send(indexHtmlContent);
  });
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[ORBIS API Error]', err);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

const PORT = Number(process.env.PORT || 4000);
if (process.env.NODE_ENV !== 'test') {
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`ORBIS Global Super-App API listening on http://127.0.0.1:${PORT}`);
  });
  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // already closed
      }
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
