import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || '',
  pgDataDir:
    process.env.PG_DATA_DIR ||
    (process.env.VERCEL ? '/tmp/supplysphere-pgdata' : path.resolve(__dirname, '../../../../data/pgdata')),
  redisUrl: process.env.REDIS_URL || '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'supplysphere-dev-access-secret-key-2026-min32',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'supplysphere-dev-refresh-secret-key-2026-min32',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '30m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  pythonServiceUrl: process.env.PYTHON_SERVICE_URL || 'http://127.0.0.1:8000',
  internalServiceToken: process.env.INTERNAL_SERVICE_TOKEN || 'supplysphere-internal-token-2026',
  supplierWebhookSecret: process.env.SUPPLIER_WEBHOOK_SECRET || 'supplysphere-webhook-hmac-2026',
  carrierSandboxMode: process.env.CARRIER_SANDBOX_MODE !== 'false',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
};
