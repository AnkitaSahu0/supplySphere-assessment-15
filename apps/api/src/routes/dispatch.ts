import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db, withTransaction } from '../db/client.js';
import { assertWarehouseAccess, requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { cacheService } from '../utils/cache.js';
import { AppError } from '../utils/errors.js';

export const dispatchRouter = Router();

dispatchRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT d.*, i.sku, i.name AS item_name, bt.batch_number, bt.quality_status AS batch_quality_status,
              w.code AS warehouse_code, w.name AS warehouse_name
       FROM dispatches d
       JOIN items i ON i.id = d.item_id
       JOIN batches bt ON bt.id = d.batch_id
       JOIN warehouses w ON w.id = d.warehouse_id
       ORDER BY d.created_at DESC`,
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.post(
  '/',
  requireAuth,
  requireRoles('warehouse_operator', 'production_planner', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = z.object({
        customerName: z.string().min(2).max(160),
        destinationCity: z.string().min(2).max(80),
        destinationCountry: z.string().min(2).max(80),
        warehouseId: z.string().uuid(),
        itemId: z.string().uuid(),
        batchId: z.string().uuid(),
        qty: z.number().positive(),
        carrierName: z.string().min(2).max(80),
        idempotencyKey: z.string().min(4).max(120).optional(),
      }).parse(req.body);

      assertWarehouseAccess(req, body.warehouseId);
      const idempKey = body.idempotencyKey || `dsp-${uuidv4()}`;

      const result = await withTransaction(async (tx) => {
        const dup = await tx.query<{ id: string; dispatch_number: string }>(
          'SELECT id, dispatch_number FROM dispatches WHERE idempotency_key = $1',
          [idempKey],
        );
        if (dup.rows[0]) {
          return { deduplicated: true, id: dup.rows[0].id, dispatchNumber: dup.rows[0].dispatch_number };
        }

        const batchRes = await tx.query<{
          id: string;
          batch_number: string;
          item_id: string;
          bin_id: string | null;
          qty_available: string;
          quality_status: string;
        }>('SELECT * FROM batches WHERE id = $1 FOR UPDATE', [body.batchId]);
        const batch = batchRes.rows[0];
        if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Target batch not found.');
        if (batch.item_id !== body.itemId) {
          throw new AppError(400, 'BATCH_ITEM_MISMATCH', 'Selected batch does not belong to the specified item.');
        }

        // Enforce QA Release Gate!
        if (batch.quality_status !== 'passed') {
          throw new AppError(
            409,
            'QUALITY_HOLD_BLOCKED',
            `Batch ${batch.batch_number} has quality status '${batch.quality_status}' and cannot be scheduled for dispatch until released by Quality Assurance.`,
          );
        }

        if (Number(batch.qty_available) < body.qty) {
          throw new AppError(
            409,
            'INSUFFICIENT_BATCH_QTY',
            `Batch ${batch.batch_number} only has ${batch.qty_available} units available.`,
          );
        }

        const itemRes = await tx.query<{ base_unit_code: string }>('SELECT base_unit_code FROM items WHERE id = $1', [
          body.itemId,
        ]);
        const dispatchId = uuidv4();
        const dispatchNumber = `DSP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const trackingNumber = `${body.carrierName.slice(0, 3).toUpperCase()}-SS-${Math.floor(1000000 + Math.random() * 9000000)}`;

        await tx.query(
          `INSERT INTO dispatches (id, dispatch_number, customer_name, destination_city, destination_country, warehouse_id, item_id, batch_id, qty, unit_code, carrier_name, tracking_number, status, qa_verified, idempotency_key)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'ready', TRUE, $13)`,
          [
            dispatchId,
            dispatchNumber,
            body.customerName,
            body.destinationCity,
            body.destinationCountry,
            body.warehouseId,
            body.itemId,
            body.batchId,
            body.qty,
            itemRes.rows[0].base_unit_code,
            body.carrierName,
            trackingNumber,
            idempKey,
          ],
        );

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'dispatch.staged',
            entityType: 'dispatch',
            entityId: dispatchNumber,
            plantCode: req.user!.plantCode,
            details: { batchNumber: batch.batch_number, qty: body.qty, trackingNumber },
            requestId: req.requestId,
          },
          tx,
        );

        return { deduplicated: false, id: dispatchId, dispatchNumber, trackingNumber, status: 'ready' };
      });

      res.status(result.deduplicated ? 200 : 201).json({ success: true, data: result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

dispatchRouter.post(
  '/:id/ship',
  requireAuth,
  requireRoles('warehouse_operator', 'finance_officer'),
  async (req, res, next) => {
    try {
      const result = await withTransaction(async (tx) => {
        const dspRes = await tx.query<{
          id: string;
          dispatch_number: string;
          warehouse_id: string;
          item_id: string;
          batch_id: string;
          qty: string;
          status: string;
        }>('SELECT * FROM dispatches WHERE id = $1 FOR UPDATE', [req.params.id]);
        const dsp = dspRes.rows[0];
        if (!dsp) throw new AppError(404, 'DISPATCH_NOT_FOUND', 'Dispatch record not found.');
        if (dsp.status !== 'ready') {
          throw new AppError(409, 'INVALID_DISPATCH_STATE', `Dispatch is in '${dsp.status}' status.`);
        }

        const batchRes = await tx.query<{
          id: string;
          bin_id: string | null;
          qty_available: string;
          quality_status: string;
        }>('SELECT id, bin_id, qty_available, quality_status FROM batches WHERE id = $1 FOR UPDATE', [dsp.batch_id]);
        const batch = batchRes.rows[0];
        if (!batch || batch.quality_status !== 'passed') {
          throw new AppError(409, 'QA_GATE_FAILED', 'Batch failed or lost QA release status.');
        }
        const shipQty = Number(dsp.qty);
        if (Number(batch.qty_available) < shipQty) {
          throw new AppError(409, 'INSUFFICIENT_BATCH_QTY', 'Insufficient quantity left in batch.');
        }

        await tx.query(`UPDATE batches SET qty_available = qty_available - $2 WHERE id = $1`, [batch.id, shipQty]);

        // Deduct from stock_balances
        const balRes = await tx.query<{ id: string; on_hand_qty: string; bin_id: string }>(
          `SELECT id, on_hand_qty, bin_id FROM stock_balances
           WHERE item_id = $1 AND warehouse_id = $2 AND (on_hand_qty - reserved_qty) >= $3
           ORDER BY on_hand_qty DESC LIMIT 1 FOR UPDATE`,
          [dsp.item_id, dsp.warehouse_id, shipQty],
        );
        if (!balRes.rows[0]) {
          throw new AppError(409, 'INSUFFICIENT_STOCK', 'Insufficient unreserved stock in warehouse to ship.');
        }
        const after = Number(balRes.rows[0].on_hand_qty) - shipQty;
        await tx.query(`UPDATE stock_balances SET on_hand_qty = $2, updated_at = NOW() WHERE id = $1`, [
          balRes.rows[0].id,
          after,
        ]);

        await tx.query(
          `INSERT INTO stock_ledger (id, item_id, warehouse_id, bin_id, batch_id, movement_type, delta_on_hand, delta_reserved, balance_after, reference_type, reference_id, reason, actor_id)
           VALUES ($1, $2, $3, $4, $5, 'dispatch', $6, 0, $7, 'dispatch', $8, $9, $10)`,
          [
            uuidv4(),
            dsp.item_id,
            dsp.warehouse_id,
            balRes.rows[0].bin_id,
            dsp.batch_id,
            -shipQty,
            after,
            dsp.dispatch_number,
            `Dispatched ${dsp.dispatch_number}`,
            req.user!.id,
          ],
        );

        await tx.query(
          `UPDATE dispatches SET status = 'dispatched', dispatched_by = $2, dispatched_at = NOW() WHERE id = $1`,
          [dsp.id, req.user!.id],
        );

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'dispatch.shipped',
            entityType: 'dispatch',
            entityId: dsp.dispatch_number,
            plantCode: req.user!.plantCode,
            requestId: req.requestId,
          },
          tx,
        );

        return { dispatchNumber: dsp.dispatch_number, status: 'dispatched' };
      });

      await cacheService.invalidatePrefix('inventory:');
      res.json({ success: true, data: result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);
