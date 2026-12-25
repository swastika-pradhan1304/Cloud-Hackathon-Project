import express from 'express';
import cors from 'cors';
import { db as defaultDb } from './db/database.js';
import { getEnvConfig } from './config/env.js';
import { SYSTEM_CONFIG } from './config/systemConfig.js';
import { createAuthMiddleware } from './middleware/authMiddleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createTenantRoutes } from './routes/tenantRoutes.js';
import { createFileRoutes } from './routes/fileRoutes.js';
import { createShareRoutes } from './routes/shareRoutes.js';
import { createActivityRoutes } from './routes/activityRoutes.js';

export function createApp(database = defaultDb) {
  const app = express();
  const env = getEnvConfig();

  // Trust reverse proxy headers (Render / Vercel) so req.protocol resolves to https
  app.set('trust proxy', 1);

  const allowedOrigins = env.frontendUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests with no Origin header (curl, direct browser GET /s/:token)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        // In local development, allow any localhost/127.0.0.1 port (e.g. Vite on 5174)
        if (
          env.nodeEnv !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} is not allowed by CORS.`));
      },
      credentials: false,
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const requireAuth = createAuthMiddleware(database);

  // Health check endpoint (stateless; checks Supabase PostgreSQL & Storage when available)
  app.get('/health', async (_req, res) => {
    try {
      const dependencies = database.checkHealth
        ? await database.checkHealth()
        : { database: 'ok', storageBucket: 'ok' };

      res.json({
        status: 'ok',
        service: 'CampusDrive API',
        timestamp: new Date().toISOString(),
        ...dependencies,
        limits: {
          storageQuotaMB: SYSTEM_CONFIG.STORAGE_QUOTA_MB,
          shareLinkExpiryMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
          maxFileVersions: SYSTEM_CONFIG.MAX_FILE_VERSIONS,
          allowedTypes: SYSTEM_CONFIG.ALLOWED_TYPE_LABELS,
        },
      });
    } catch (err) {
      res.status(503).json({
        status: 'error',
        service: 'CampusDrive API',
        timestamp: new Date().toISOString(),
        error: err.message || 'Supabase dependency check failed.',
      });
    }
  });

  // Public shareable download route
  app.use('/s', createShareRoutes(database));

  // API routes
  app.use('/api/auth', createAuthRoutes(database, requireAuth));
  app.use('/api/tenants', createTenantRoutes(database, requireAuth));
  app.use('/api/files', createFileRoutes(database, requireAuth));
  app.use('/api/activities', createActivityRoutes(database, requireAuth));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
