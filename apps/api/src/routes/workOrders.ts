import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db, withTransaction } from '../db/client.js';
import { assertPlantAccess, requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { convertUnit } from '../services/unitService.js';
import { cacheService } from '../utils/cache.js';
import { AppError } from '../utils/errors.js';

export const workOrdersRouter = Router();

workOrdersRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const ordersRes = await db.query(
      `SELECT wo.*, i.sku AS finished_sku, i.name AS finished_item_name,
              bh.bom_code, bh.version AS bom_version, w.code AS warehouse_code,
              bt.batch_number AS output_batch_number
       FROM work_orders wo
       JOIN items i ON i.id = wo.finished_item_id
       JOIN bom_headers bh ON bh.id = wo.bom_id
       JOIN warehouses w ON w.id = wo.warehouse_id
       LEFT JOIN batches bt ON bt.id = wo.output_batch_id
       ORDER BY wo.created_at DESC`,
    );

    const woIds = ordersRes.rows.map((r) => (r as { id: string }).id);
    const resMap = new Map<string, unknown[]>();
    if (woIds.length > 0) {
      const matRes = await db.query(
        `SELECT mr.*, i.sku, i.name AS item_name, i.base_unit_code, b.code AS bin_code
         FROM material_reservations mr
         JOIN items i ON i.id = mr.item_id
         JOIN bins b ON b.id = mr.bin_id
         WHERE mr.work_order_id = ANY($1::uuid[])`,
        [woIds],
      );
      for (const m of matRes.rows) {
        const woId = (m as { work_order_id: string }).work_order_id;
        const arr = resMap.get(woId) || [];
        arr.push(m);
        resMap.set(woId, arr);
      }
    }

    const data = ordersRes.rows.map((row) => ({
      ...row,
      reservations: resMap.get((row as { id: string }).id) || [],
    }));
    res.json({ success: true, data, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

workOrdersRouter.post(
  '/',
  requireAuth,
  requireRoles('production_planner', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = z.object({
        finishedItemId: z.string().uuid(),
        bomId: z.string().uuid(),
        warehouseId: z.string().uuid(),
        plannedQty: z.number().positive(),
        priority: z.number().int().min(1).max(5).default(2),
        scheduledStart: z.string().min(8),
        scheduledEnd: z.string().min(8),
      }).parse(req.body);

      const whRes = await db.query<{ plant_code: string }>('SELECT plant_code FROM warehouses WHERE id = $1', [
        body.warehouseId,
      ]);
      const warehouse = whRes.rows[0];
      if (!warehouse) throw new AppError(404, 'WAREHOUSE_NOT_FOUND', 'Warehouse not found.');
      assertPlantAccess(req, warehouse.plant_code);

      const bomRes = await db.query<{ id: string; finished_item_id: string; status: string }>(
        'SELECT id, finished_item_id, status FROM bom_headers WHERE id = $1',
        [body.bomId],
      );
      const bom = bomRes.rows[0];
      if (!bom || bom.finished_item_id !== body.finishedItemId) {
        throw new AppError(400, 'INVALID_BOM', 'Selected BOM does not match finished item.');
      }
      if (bom.status !== 'active') {
        throw new AppError(409, 'BOM_NOT_ACTIVE', 'Work orders must use an active BOM version.');
      }

      const id = uuidv4();
      const woNumber = `WO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      await db.query(
        `INSERT INTO work_orders (id, wo_number, finished_item_id, bom_id, warehouse_id, plant_code, planned_qty, status, priority, scheduled_start, scheduled_end, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'validated', $8, $9::date, $10::date, $11)`,
        [
          id,
          woNumber,
          body.finishedItemId,
          body.bomId,
          body.warehouseId,
          warehouse.plant_code,
          body.plannedQty,
          body.priority,
          body.scheduledStart,
          body.scheduledEnd,
          req.user!.id,
        ],
      );

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'work_order.created',
        entityType: 'work_order',
        entityId: woNumber,
        plantCode: warehouse.plant_code,
        requestId: req.requestId,
      });

      res.status(201).json({ success: true, data: { id, woNumber, status: 'validated' }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

// Atomic Material Reservation (Prevents Over-Allocation under concurrent orders)
workOrdersRouter.post(
  '/:id/reserve',
  requireAuth,
  requireRoles('production_planner', 'warehouse_operator', 'finance_officer'),
  async (req, res, next) => {
    try {
      const idempKey =
        (req.body?.idempotencyKey as string | undefined) || `res-${req.params.id}`;

      const result = await withTransaction(async (tx) => {
        const woRes = await tx.query<{
          id: string;
          wo_number: string;
          bom_id: string;
          warehouse_id: string;
          plant_code: string;
          planned_qty: string;
          status: string;
        }>('SELECT * FROM work_orders WHERE id = $1 FOR UPDATE', [req.params.id]);
        const wo = woRes.rows[0];
        if (!wo) throw new AppError(404, 'WO_NOT_FOUND', 'Work order not found.');

        if (wo.status === 'reserved' || wo.status === 'released') {
          return { deduplicated: true, status: wo.status };
        }
        if (!['planned', 'validated'].includes(wo.status)) {
          throw new AppError(409, 'INVALID_WO_STATE', `Cannot reserve materials in '${wo.status}' status.`);
        }

        const bomRes = await tx.query<{ output_qty: string }>('SELECT output_qty FROM bom_headers WHERE id = $1', [
          wo.bom_id,
        ]);
        const scale = Number(wo.planned_qty) / Number(bomRes.rows[0].output_qty);

        const bomLines = await tx.query<{
          component_item_id: string;
          sku: string;
          qty_per_output: string;
          unit_code: string;
          base_unit_code: string;
          scrap_pct: string;
        }>(
          `SELECT bl.component_item_id, i.sku, bl.qty_per_output, bl.unit_code, i.base_unit_code, bl.scrap_pct
           FROM bom_lines bl
           JOIN items i ON i.id = bl.component_item_id
           WHERE bl.bom_id = $1`,
          [wo.bom_id],
        );

        const allocatedSummary: { sku: string; reservedQty: number }[] = [];

        for (const line of bomLines.rows) {
          const rawNeed = Number(line.qty_per_output) * scale * (1 + Number(line.scrap_pct) / 100);
          const neededBase = Number((await convertUnit(rawNeed, line.unit_code, line.base_unit_code, tx)).toFixed(4));

          // Lock all stock balance rows for this component in this warehouse
          const balancesRes = await tx.query<{
            id: string;
            bin_id: string;
            on_hand_qty: string;
            reserved_qty: string;
          }>(
            `SELECT id, bin_id, on_hand_qty, reserved_qty
             FROM stock_balances
             WHERE item_id = $1 AND warehouse_id = $2 AND (on_hand_qty - reserved_qty) > 0
             ORDER BY (on_hand_qty - reserved_qty) DESC
             FOR UPDATE`,
            [line.component_item_id, wo.warehouse_id],
          );

          const totalAvailable = balancesRes.rows.reduce(
            (acc, r) => acc + (Number(r.on_hand_qty) - Number(r.reserved_qty)),
            0,
          );

          if (totalAvailable + 0.0001 < neededBase) {
            throw new AppError(
              409,
              'INSUFFICIENT_AVAILABLE_STOCK',
              `Cannot reserve ${neededBase} ${line.base_unit_code} of ${line.sku}; only ${totalAvailable.toFixed(2)} available after existing reservations.`,
            );
          }

          let remainingToReserve = neededBase;
          for (const bal of balancesRes.rows) {
            if (remainingToReserve <= 0) break;
            const freeInBin = Number(bal.on_hand_qty) - Number(bal.reserved_qty);
            const take = Number(Math.min(freeInBin, remainingToReserve).toFixed(4));
            if (take <= 0) continue;

            await tx.query(
              `UPDATE stock_balances SET reserved_qty = reserved_qty + $2, updated_at = NOW() WHERE id = $1`,
              [bal.id, take],
            );

            // Find an active batch for traceability if available
            const batchRes = await tx.query<{ id: string }>(
              `SELECT id FROM batches
               WHERE item_id = $1 AND warehouse_id = $2 AND quality_status != 'rejected' AND qty_available > 0
               ORDER BY created_at ASC LIMIT 1`,
              [line.component_item_id, wo.warehouse_id],
            );

            await tx.query(
              `INSERT INTO material_reservations (id, work_order_id, item_id, warehouse_id, bin_id, batch_id, reserved_qty, status, idempotency_key)
               VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)`,
              [
                uuidv4(),
                wo.id,
                line.component_item_id,
                wo.warehouse_id,
                bal.bin_id,
                batchRes.rows[0]?.id ?? null,
                take,
                `${idempKey}-${line.component_item_id}-${bal.bin_id}`,
              ],
            );

            await tx.query(
              `INSERT INTO stock_ledger (id, item_id, warehouse_id, bin_id, batch_id, movement_type, delta_on_hand, delta_reserved, balance_after, reference_type, reference_id, reason, actor_id, idempotency_key)
               VALUES ($1, $2, $3, $4, $5, 'reservation', 0, $6, $7, 'work_order', $8, $9, $10, $11)`,
              [
                uuidv4(),
                line.component_item_id,
                wo.warehouse_id,
                bal.bin_id,
                batchRes.rows[0]?.id ?? null,
                take,
                Number(bal.on_hand_qty),
                wo.wo_number,
                `Material reserved for ${wo.wo_number}`,
                req.user!.id,
                `led-${idempKey}-${line.component_item_id}-${bal.bin_id}`,
              ],
            );

            remainingToReserve = Number((remainingToReserve - take).toFixed(4));
          }

          allocatedSummary.push({ sku: line.sku, reservedQty: neededBase });
        }

        await tx.query(`UPDATE work_orders SET status = 'reserved', updated_at = NOW() WHERE id = $1`, [wo.id]);

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'work_order.materials_reserved',
            entityType: 'work_order',
            entityId: wo.wo_number,
            plantCode: wo.plant_code,
            details: { allocatedSummary },
            requestId: req.requestId,
          },
          tx,
        );

        return { deduplicated: false, status: 'reserved', allocatedSummary };
      });

      await cacheService.invalidatePrefix('inventory:');
      res.json({ success: true, data: result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

workOrdersRouter.post(
  '/:id/release',
  requireAuth,
  requireRoles('production_planner', 'warehouse_operator', 'finance_officer'),
  async (req, res, next) => {
    try {
      const woRes = await db.query<{ id: string; wo_number: string; status: string }>(
        'SELECT id, wo_number, status FROM work_orders WHERE id = $1',
        [req.params.id],
      );
      const wo = woRes.rows[0];
      if (!wo) throw new AppError(404, 'WO_NOT_FOUND', 'Work order not found.');
      if (wo.status !== 'reserved') {
        throw new AppError(409, 'INVALID_WO_STATE', `Work order must be 'reserved' before release (currently '${wo.status}').`);
      }

      await db.query(
        `UPDATE work_orders SET status = 'released', actual_start = NOW(), updated_at = NOW() WHERE id = $1`,
        [wo.id],
      );

      res.json({ success: true, data: { id: wo.id, status: 'released' }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

workOrdersRouter.post(
  '/:id/consume-and-complete',
  requireAuth,
  requireRoles('production_planner', 'warehouse_operator', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = z.object({
        producedQty: z.number().positive(),
        scrapQty: z.number().nonnegative().default(0),
        outputBinId: z.string().uuid(),
      }).parse(req.body);

      const result = await withTransaction(async (tx) => {
        const woRes = await tx.query<{
          id: string;
          wo_number: string;
          finished_item_id: string;
          warehouse_id: string;
          plant_code: string;
          status: string;
        }>('SELECT * FROM work_orders WHERE id = $1 FOR UPDATE', [req.params.id]);
        const wo = woRes.rows[0];
        if (!wo) throw new AppError(404, 'WO_NOT_FOUND', 'Work order not found.');
        if (!['released', 'in_progress'].includes(wo.status)) {
          throw new AppError(409, 'INVALID_WO_STATE', `Work order must be released or in progress (currently '${wo.status}').`);
        }

        const itemRes = await tx.query<{ sku: string; base_unit_code: string }>(
          'SELECT sku, base_unit_code FROM items WHERE id = $1',
          [wo.finished_item_id],
        );
        const finishedItem = itemRes.rows[0];

        const outputBatchId = uuidv4();
        const outputBatchNumber = `FG-${finishedItem.sku.slice(3, 8)}-${Math.floor(1000 + Math.random() * 9000)}`;

        await tx.query(
          `INSERT INTO batches (id, batch_number, item_id, warehouse_id, bin_id, source_type, source_ref_id, qty_initial, qty_available, quality_status)
           VALUES ($1, $2, $3, $4, $5, 'production', $6, $7, $7, 'pending')`,
          [
            outputBatchId,
            outputBatchNumber,
            wo.finished_item_id,
            wo.warehouse_id,
            body.outputBinId,
            wo.id,
            body.producedQty,
          ],
        );

        // Consume all active reservations and record batch genealogy
        const reservations = await tx.query<{
          id: string;
          item_id: string;
          warehouse_id: string;
          bin_id: string;
          batch_id: string | null;
          reserved_qty: string;
          issued_qty: string;
        }>(
          `SELECT * FROM material_reservations WHERE work_order_id = $1 AND status IN ('active', 'partially_issued') FOR UPDATE`,
          [wo.id],
        );

        for (const r of reservations.rows) {
          const toIssue = Number(r.reserved_qty) - Number(r.issued_qty);
          if (toIssue <= 0) continue;

          const balRes = await tx.query<{ id: string; on_hand_qty: string }>(
            `SELECT id, on_hand_qty FROM stock_balances WHERE item_id = $1 AND warehouse_id = $2 AND bin_id = $3 FOR UPDATE`,
            [r.item_id, r.warehouse_id, r.bin_id],
          );
          if (balRes.rows[0]) {
            const nextOnHand = Number(balRes.rows[0].on_hand_qty) - toIssue;
            await tx.query(
              `UPDATE stock_balances SET on_hand_qty = $2, reserved_qty = GREATEST(0, reserved_qty - $3), updated_at = NOW() WHERE id = $1`,
              [balRes.rows[0].id, nextOnHand, toIssue],
            );

            await tx.query(
              `INSERT INTO stock_ledger (id, item_id, warehouse_id, bin_id, batch_id, movement_type, delta_on_hand, delta_reserved, balance_after, reference_type, reference_id, reason, actor_id)
               VALUES ($1, $2, $3, $4, $5, 'issue', $6, $7, $8, 'work_order', $9, $10, $11)`,
              [
                uuidv4(),
                r.item_id,
                r.warehouse_id,
                r.bin_id,
                r.batch_id,
                -toIssue,
                -toIssue,
                nextOnHand,
                wo.wo_number,
                `Material consumed for ${wo.wo_number}`,
                req.user!.id,
              ],
            );
          }

          await tx.query(`UPDATE material_reservations SET issued_qty = reserved_qty, status = 'issued' WHERE id = $1`, [
            r.id,
          ]);

          if (r.batch_id) {
            await tx.query(
              `INSERT INTO batch_genealogy (id, parent_batch_id, child_batch_id, work_order_id, consumed_qty, unit_code)
               VALUES ($1, $2, $3, $4, $5, $6)`,
              [uuidv4(), r.batch_id, outputBatchId, wo.id, toIssue, finishedItem.base_unit_code],
            );
          }
        }

        // Add finished goods stock balance
        const fgBalRes = await tx.query<{ id: string; on_hand_qty: string }>(
          `SELECT id, on_hand_qty FROM stock_balances WHERE item_id = $1 AND warehouse_id = $2 AND bin_id = $3 FOR UPDATE`,
          [wo.finished_item_id, wo.warehouse_id, body.outputBinId],
        );
        let fgAfter = body.producedQty;
        if (fgBalRes.rows[0]) {
          fgAfter = Number(fgBalRes.rows[0].on_hand_qty) + body.producedQty;
          await tx.query(`UPDATE stock_balances SET on_hand_qty = $2, updated_at = NOW() WHERE id = $1`, [
            fgBalRes.rows[0].id,
            fgAfter,
          ]);
        } else {
          await tx.query(
            `INSERT INTO stock_balances (id, item_id, warehouse_id, bin_id, on_hand_qty, reserved_qty)
             VALUES ($1, $2, $3, $4, $5, 0)`,
            [uuidv4(), wo.finished_item_id, wo.warehouse_id, body.outputBinId, fgAfter],
          );
        }

        await tx.query(
          `INSERT INTO stock_ledger (id, item_id, warehouse_id, bin_id, batch_id, movement_type, delta_on_hand, delta_reserved, balance_after, reference_type, reference_id, reason, actor_id)
           VALUES ($1, $2, $3, $4, $5, 'production_output', $6, 0, $7, 'work_order', $8, $9, $10)`,
          [
            uuidv4(),
            wo.finished_item_id,
            wo.warehouse_id,
            body.outputBinId,
            outputBatchId,
            body.producedQty,
            fgAfter,
            wo.wo_number,
            `Finished batch ${outputBatchNumber} completed (pending QA inspection)`,
            req.user!.id,
          ],
        );

        await tx.query(
          `UPDATE work_orders
           SET status = 'completed', produced_qty = $2, scrap_qty = $3, output_batch_id = $4, actual_end = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [wo.id, body.producedQty, body.scrapQty, outputBatchId],
        );

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'work_order.completed',
            entityType: 'work_order',
            entityId: wo.wo_number,
            plantCode: wo.plant_code,
            details: { producedQty: body.producedQty, outputBatchNumber },
            requestId: req.requestId,
          },
          tx,
        );

        return { woNumber: wo.wo_number, outputBatchId, outputBatchNumber, status: 'completed' };
      });

      await cacheService.invalidatePrefix('inventory:');
      res.json({ success: true, data: result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

workOrdersRouter.post(
  '/:id/release-reservations',
  requireAuth,
  requireRoles('production_planner', 'finance_officer'),
  async (req, res, next) => {
    try {
      await withTransaction(async (tx) => {
        const resRows = await tx.query<{
          id: string;
          item_id: string;
          warehouse_id: string;
          bin_id: string;
          reserved_qty: string;
          issued_qty: string;
        }>(`SELECT * FROM material_reservations WHERE work_order_id = $1 AND status = 'active' FOR UPDATE`, [
          req.params.id,
        ]);

        for (const r of resRows.rows) {
          const unused = Number(r.reserved_qty) - Number(r.issued_qty);
          if (unused > 0) {
            await tx.query(
              `UPDATE stock_balances SET reserved_qty = GREATEST(0, reserved_qty - $4), updated_at = NOW()
               WHERE item_id = $1 AND warehouse_id = $2 AND bin_id = $3`,
              [r.item_id, r.warehouse_id, r.bin_id, unused],
            );
          }
          await tx.query(`UPDATE material_reservations SET status = 'released' WHERE id = $1`, [r.id]);
        }

        await tx.query(`UPDATE work_orders SET status = 'cancelled', updated_at = NOW() WHERE id = $1`, [req.params.id]);
      });

      res.json({ success: true, data: { cancelled: true }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);
