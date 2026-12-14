import { v4 as uuidv4 } from 'uuid';
import type { DbExecutor } from '../db/client.js';
import { db } from '../db/client.js';

export interface AuditEntry {
  actorId?: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  plantCode?: string;
  reason?: string;
  details?: Record<string, unknown>;
  requestId?: string;
}

export async function recordAudit(entry: AuditEntry, executor: DbExecutor = db): Promise<void> {
  await executor.query(
    `INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, plant_code, reason, details_json, request_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)`,
    [
      uuidv4(),
      entry.actorId ?? null,
      entry.actorEmail,
      entry.actorRole,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.plantCode ?? '',
      entry.reason ?? '',
      JSON.stringify(entry.details ?? {}),
      entry.requestId ?? '',
    ],
  );
}
