import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db, withTransaction } from '../db/client.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/errors.js';

export const qualityRouter = Router();

qualityRouter.get('/inspections', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT qi.*, bt.batch_number, bt.quality_status AS batch_quality_status,
              i.sku, i.name AS item_name, u.full_name AS inspector_name
       FROM quality_inspections qi
       JOIN batches bt ON bt.id = qi.batch_id
       JOIN items i ON i.id = qi.item_id
       JOIN users u ON u.id = qi.inspector_id
       ORDER BY qi.inspected_at DESC`,
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

qualityRouter.get('/batches', requireAuth, async (req, res, next) => {
  try {
    const batchesRes = await db.query(
      `SELECT bt.*, i.sku, i.name AS item_name, i.item_type, i.base_unit_code,
              w.code AS warehouse_code, b.code AS bin_code
       FROM batches bt
       JOIN items i ON i.id = bt.item_id
       JOIN warehouses w ON w.id = bt.warehouse_id
       LEFT JOIN bins b ON b.id = bt.bin_id
       ORDER BY bt.created_at DESC`,
    );

    const genealogyRes = await db.query(
      `SELECT bg.*, pb.batch_number AS parent_batch_number, pi.sku AS parent_sku,
              cb.batch_number AS child_batch_number, wo.wo_number
       FROM batch_genealogy bg
       JOIN batches pb ON pb.id = bg.parent_batch_id
       JOIN items pi ON pi.id = pb.item_id
       JOIN batches cb ON cb.id = bg.child_batch_id
       JOIN work_orders wo ON wo.id = bg.work_order_id`,
    );

    res.json({
      success: true,
      data: { batches: batchesRes.rows, genealogy: genealogyRes.rows },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

qualityRouter.post(
  '/inspections',
  requireAuth,
  requireRoles('quality_inspector', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = z.object({
        batchId: z.string().uuid(),
        inspectionType: z.enum(['incoming', 'in_process', 'final']),
        result: z.enum(['passed', 'hold', 'failed']),
        defectCount: z.number().int().min(0).default(0),
        sampleSize: z.number().int().min(1).default(10),
        measurements: z.record(z.union([z.number(), z.string()])).default({}),
        notes: z.string().max(500).default(''),
      }).parse(req.body);

      const inspectionNumber = `QA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const inspectionId = uuidv4();

      await withTransaction(async (tx) => {
        const batchRes = await tx.query<{ id: string; item_id: string; batch_number: string }>(
          'SELECT id, item_id, batch_number FROM batches WHERE id = $1 FOR UPDATE',
          [body.batchId],
        );
        const batch = batchRes.rows[0];
        if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');

        const batchStatus = body.result === 'passed' ? 'passed' : body.result === 'hold' ? 'hold' : 'rejected';

        await tx.query(
          `INSERT INTO quality_inspections (id, inspection_number, batch_id, item_id, inspector_id, inspection_type, result, defect_count, sample_size, measurements_json, notes, released_by, released_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13)`,
          [
            inspectionId,
            inspectionNumber,
            batch.id,
            batch.item_id,
            req.user!.id,
            body.inspectionType,
            body.result,
            body.defectCount,
            body.sampleSize,
            JSON.stringify(body.measurements),
            body.notes,
            body.result === 'passed' ? req.user!.id : null,
            body.result === 'passed' ? new Date() : null,
          ],
        );

        await tx.query(`UPDATE batches SET quality_status = $2 WHERE id = $1`, [batch.id, batchStatus]);

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: `quality.${body.result}`,
            entityType: 'batch',
            entityId: batch.batch_number,
            plantCode: req.user!.plantCode,
            reason: body.notes,
            details: { inspectionNumber, defectCount: body.defectCount },
            requestId: req.requestId,
          },
          tx,
        );
      });

      res.status(201).json({
        success: true,
        data: { id: inspectionId, inspectionNumber, result: body.result },
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  },
);

qualityRouter.post(
  '/batches/:batchId/release',
  requireAuth,
  requireRoles('quality_inspector', 'finance_officer'),
  async (req, res, next) => {
    try {
      const notes = z.object({ notes: z.string().min(3).max(400) }).parse(req.body).notes;

      await withTransaction(async (tx) => {
        const batchRes = await tx.query<{ id: string; batch_number: string; quality_status: string }>(
          'SELECT id, batch_number, quality_status FROM batches WHERE id = $1 FOR UPDATE',
          [req.params.batchId],
        );
        const batch = batchRes.rows[0];
        if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Batch not found.');

        await tx.query(`UPDATE batches SET quality_status = 'passed' WHERE id = $1`, [batch.id]);
        await tx.query(
          `UPDATE quality_inspections
           SET result = 'passed', released_by = $2, released_at = NOW(), notes = notes || ' | Release: ' || $3
           WHERE batch_id = $1 AND result IN ('hold', 'pending')`,
          [batch.id, req.user!.id, notes],
        );

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'quality.batch_released',
            entityType: 'batch',
            entityId: batch.batch_number,
            plantCode: req.user!.plantCode,
            reason: notes,
            requestId: req.requestId,
          },
          tx,
        );
      });

      res.json({ success: true, data: { released: true }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);
