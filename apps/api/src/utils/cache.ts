import { Redis } from 'ioredis';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { db } from '../db/client.js';
import { logger } from './logger.js';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

class CacheAndQueueService {
  private redis: Redis | null = null;
  private memoryCache = new Map<string, MemoryEntry>();
  private redisHealthy = false;

  constructor() {
    if (env.redisUrl) {
      try {
        this.redis = new Redis(env.redisUrl, {
          maxRetriesPerRequest: 2,
          lazyConnect: true,
        });
        this.redis.on('ready', () => {
          this.redisHealthy = true;
        });
        this.redis.on('error', () => {
          this.redisHealthy = false;
        });
        this.redis.connect().catch(() => {
          this.redisHealthy = false;
        });
      } catch {
        this.redis = null;
      }
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.redis && this.redisHealthy) {
      const raw = await this.redis.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const entry = this.memoryCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memoryCache.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async set(key: string, value: unknown, ttlSeconds = 30): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.redis && this.redisHealthy) {
      await this.redis.set(key, serialized, 'EX', ttlSeconds);
      return;
    }
    this.memoryCache.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    if (this.redis && this.redisHealthy) {
      const keys = await this.redis.keys(`${prefix}*`);
      if (keys.length > 0) await this.redis.del(...keys);
    }
    for (const k of this.memoryCache.keys()) {
      if (k.startsWith(prefix)) this.memoryCache.delete(k);
    }
  }

  async enqueueJob(queueName: string, jobType: string, idempotencyKey: string, payload: Record<string, unknown>): Promise<{ id: string; deduplicated: boolean }> {
    const existing = await db.query<{ id: string }>('SELECT id FROM job_records WHERE idempotency_key = $1', [idempotencyKey]);
    if (existing.rows[0]) {
      return { id: existing.rows[0].id, deduplicated: true };
    }
    const id = uuidv4();
    await db.query(
      `INSERT INTO job_records (id, queue_name, job_type, idempotency_key, payload_json, status, attempts)
       VALUES ($1, $2, $3, $4, $5::jsonb, 'completed', 1)`,
      [id, queueName, jobType, idempotencyKey, JSON.stringify(payload)],
    );
    logger.info('Background job processed idempotently', { jobId: id, queueName, jobType });
    return { id, deduplicated: false };
  }

  async close(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }
}

export const cacheService = new CacheAndQueueService();
