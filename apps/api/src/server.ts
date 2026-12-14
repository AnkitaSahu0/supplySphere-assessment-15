import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDb } from './db/client.js';
import { seedDatabase } from './db/seed.js';
import { cacheService } from './utils/cache.js';
import { logger } from './utils/logger.js';

async function start() {
  await seedDatabase();
  const app = createApp();

  const server = app.listen(env.port, () => {
    logger.info(`SupplySphere API listening on port ${env.port}`, { env: env.nodeEnv });
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}; shutting down gracefully`);
    server.close(async () => {
      await cacheService.close();
      await closeDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  logger.error('Failed to start SupplySphere API', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
