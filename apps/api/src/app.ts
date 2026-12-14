import compression from 'compression';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { env } from './config/env.js';
import { checkDbHealth } from './db/client.js';
import { seedDatabase } from './db/seed.js';
import { metrics, requestContext } from './middleware/requestContext.js';
import { authRouter } from './routes/auth.js';
import { bomRouter } from './routes/bom.js';
import { dispatchRouter } from './routes/dispatch.js';
import { goodsReceiptRouter } from './routes/goodsReceipt.js';
import { integrationsRouter } from './routes/integrations.js';
import { inventoryRouter } from './routes/inventory.js';
import { procurementRouter } from './routes/procurement.js';
import { qualityRouter } from './routes/quality.js';
import { suppliersRouter } from './routes/suppliers.js';
import { warehousesRouter } from './routes/warehouses.js';
import { workOrdersRouter } from './routes/workOrders.js';
import { errorHandler } from './utils/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let initPromise: Promise<void> | null = null;
function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = seedDatabase().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export function createApp() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || process.env.VERCEL === '1') return cb(null, true);
        const allowed = env.corsOrigin.split(',').map((o) => o.trim());
        if (allowed.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(requestContext);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'supplysphere-api', uptimeSeconds: Math.floor((Date.now() - metrics.startedAt) / 1000) });
  });

  app.use(async (_req, _res, next) => {
    try {
      await ensureInitialized();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get('/ready', async (_req, res) => {
    const dbOk = await checkDbHealth();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ready' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
    });
  });

  app.get('/metrics', (_req, res) => {
    res.json({
      totalRequests: metrics.totalRequests,
      failedRequests: metrics.failedRequests,
      uptimeSeconds: Math.floor((Date.now() - metrics.startedAt) / 1000),
    });
  });

  // OpenAPI / Swagger UI (Assessment 13)
  const openApiPath = path.resolve(__dirname, '../../../docs/openapi.yaml');
  if (fs.existsSync(openApiPath)) {
    const doc = YAML.parse(fs.readFileSync(openApiPath, 'utf-8'));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(doc));
  }

  // Versioned Business APIs
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/suppliers', suppliersRouter);
  app.use('/api/v1/purchase-orders', procurementRouter);
  app.use('/api/v1/warehouses', warehousesRouter);
  app.use('/api/v1/inventory', inventoryRouter);
  app.use('/api/v1/goods-receipts', goodsReceiptRouter);
  app.use('/api/v1/bom', bomRouter);
  app.use('/api/v1/work-orders', workOrdersRouter);
  app.use('/api/v1/quality', qualityRouter);
  app.use('/api/v1/dispatch', dispatchRouter);
  app.use('/api/v1/integrations', integrationsRouter);

  app.use(errorHandler);
  return app;
}

export default createApp();
