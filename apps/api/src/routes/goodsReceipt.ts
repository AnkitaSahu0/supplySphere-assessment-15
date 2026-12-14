import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db, withTransaction } from '../db/client.js';
import { assertWarehouseAccess, requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { convertUnit } from '../services/unitService.js';
import { cacheService } from '../utils/cache.js';
import { AppError } from '../utils/errors.js';

export const goodsReceiptRouter = Router();

const createGrnSchema = z.object({
  poId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  idempotencyKey: z.string().min(4).max(120),
  carrierRef: z.string().max(80).default(''),
  notes: z.string().max(400).default(''),
  lines: z
    .array(
      z.object({
        poLineId: z.string().uuid(),
        binId: z.string().uuid(),
        qtyReceived: z.number().positive(),
        batchNumber: z.string().min(3).max(48).optional(),
      }),
    )
    .min(1),
});

goodsReceiptRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT gr.*, po.po_number, w.code AS warehouse_code, w.name AS warehouse_name,
              u.full_name AS received_by_name, COUNT(grl.id)::int AS line_count
       FROM goods_receipts gr
       JOIN purchase_orders po ON po.id = gr.po_id
       JOIN warehouses w ON w.id = gr.warehouse_id
       JOIN users u ON u.id = gr.received_by
       LEFT JOIN goods_receipt_lines grl ON grl.grn_id = gr.id
       GROUP BY gr.id, po.po_number, w.code, w.name, u.full_name
       ORDER BY gr.received_at DESC`,
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

goodsReceiptRouter.post(
  '/',
  requireAuth,
  requireRoles('warehouse_operator', 'procurement_officer', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = createGrnSchema.parse(req.body);
      assertWarehouseAccess(req, body.warehouseId);

      const result = await withTransaction(async (tx) => {
        // Idempotent duplicate receipt guard
        const existingGrn = await tx.query<{ id: string; grn_number: string }>(
          'SELECT id, grn_number FROM goods_receipts WHERE idempotency_key = $1',
          [body.idempotencyKey],
        );
        if (existingGrn.rows[0]) {
          return {
            deduplicated: true,
            id: existingGrn.rows[0].id,
            grnNumber: existingGrn.rows[0].grn_number,
          };
        }

        const poRes = await tx.query<{ id: string; po_number: string; status: string; plant_code: string }>(
          'SELECT id, po_number, status, plant_code FROM purchase_orders WHERE id = $1 FOR UPDATE',
          [body.poId],
        );
        const po = poRes.rows[0];
        if (!po) throw new AppError(404, 'PO_NOT_FOUND', 'Purchase order not found.');
        if (!['approved', 'sent', 'partially_received'].includes(po.status)) {
          throw new AppError(
            409,
            'INVALID_PO_FOR_RECEIPT',
            `Purchase order ${po.po_number} is in '${po.status}' status and cannot receive goods.`,
          );
        }

        const grnId = uuidv4();
        const grnNumber = `GRN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        await tx.query(
          `INSERT INTO goods_receipts (id, grn_number, po_id, warehouse_id, received_by, idempotency_key, carrier_ref, notes)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [grnId, grnNumber, body.poId, body.warehouseId, req.user!.id, body.idempotencyKey, body.carrierRef, body.notes],
        );

        for (const line of body.lines) {
          const poLineRes = await tx.query<{
            id: string;
            item_id: string;
            ordered_qty: string;
            received_qty: string;
            unit_code: string;
            base_unit_code: string;
            sku: string;
          }>(
            `SELECT pl.id, pl.item_id, pl.ordered_qty, pl.received_qty, pl.unit_code, i.base_unit_code, i.sku
             FROM purchase_lines pl
             JOIN items i ON i.id = pl.item_id
             WHERE pl.id = $1 AND pl.po_id = $2 FOR UPDATE`,
            [line.poLineId, body.poId],
          );
          const poLine = poLineRes.rows[0];
          if (!poLine) throw new AppError(404, 'PO_LINE_NOT_FOUND', 'Purchase order line not found.');

          const remaining = Number(poLine.ordered_qty) - Number(poLine.received_qty);
          if (line.qtyReceived > remaining + 0.0001) {
            throw new AppError(
              409,
              'OVER_RECEIPT_BLOCKED',
              `Cannot receive ${line.qtyReceived} for ${poLine.sku}; only ${remaining} remaining on PO line.`,
            );
          }

          const baseQty = await convertUnit(line.qtyReceived, poLine.unit_code, poLine.base_unit_code, tx);
          const batchId = uuidv4();
          const batchNumber =
            line.batchNumber ||
            `LOT-${poLine.sku.slice(0, 6)}-${Math.floor(1000 + Math.random() * 9000)}`;

          await tx.query(
            `INSERT INTO batches (id, batch_number, item_id, warehouse_id, bin_id, source_type, source_ref_id, qty_initial, qty_available, quality_status)
             VALUES ($1, $2, $3, $4, $5, 'purchase', $6, $7, $7, 'pending')`,
            [batchId, batchNumber, poLine.item_id, body.warehouseId, line.binId, grnId, baseQty],
          );

          await tx.query(
            `INSERT INTO goods_receipt_lines (id, grn_id, po_line_id, item_id, bin_id, batch_id, qty_received, unit_code, base_qty_received)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [uuidv4(), grnId, poLine.id, poLine.item_id, line.binId, batchId, line.qtyReceived, poLine.unit_code, baseQty],
          );

          await tx.query(
            `UPDATE purchase_lines SET received_qty = received_qty + $2 WHERE id = $1`,
            [poLine.id, line.qtyReceived],
          );

          const balRes = await tx.query<{ id: string; on_hand_qty: string }>(
            `SELECT id, on_hand_qty FROM stock_balances WHERE item_id = $1 AND warehouse_id = $2 AND bin_id = $3 FOR UPDATE`,
            [poLine.item_id, body.warehouseId, line.binId],
          );

          let balanceAfter = baseQty;
          if (balRes.rows[0]) {
            balanceAfter = Number(balRes.rows[0].on_hand_qty) + baseQty;
            await tx.query(`UPDATE stock_balances SET on_hand_qty = $2, updated_at = NOW() WHERE id = $1`, [
              balRes.rows[0].id,
              balanceAfter,
            ]);
          } else {
            await tx.query(
              `INSERT INTO stock_balances (id, item_id, warehouse_id, bin_id, on_hand_qty, reserved_qty)
               VALUES ($1, $2, $3, $4, $5, 0)`,
              [uuidv4(), poLine.item_id, body.warehouseId, line.binId, balanceAfter],
            );
          }

          await tx.query(`UPDATE bins SET current_occupancy = current_occupancy + $2 WHERE id = $1`, [
            line.binId,
            baseQty,
          ]);

          await tx.query(
            `INSERT INTO stock_ledger (id, item_id, warehouse_id, bin_id, batch_id, movement_type, delta_on_hand, delta_reserved, balance_after, reference_type, reference_id, reason, actor_id, idempotency_key)
             VALUES ($1, $2, $3, $4, $5, 'receipt', $6, 0, $7, 'goods_receipt', $8, $9, $10, $11)`,
            [
              uuidv4(),
              poLine.item_id,
              body.warehouseId,
              line.binId,
              batchId,
              baseQty,
              balanceAfter,
              grnNumber,
              `PO ${po.po_number} receipt`,
              req.user!.id,
              `${body.idempotencyKey}-${poLine.id}`,
            ],
          );
        }

        // Update PO status to received or partially_received
        const allLinesRes = await tx.query<{ ordered_qty: string; received_qty: string }>(
          'SELECT ordered_qty, received_qty FROM purchase_lines WHERE po_id = $1',
          [body.poId],
        );
        const fullyReceived = allLinesRes.rows.every(
          (l) => Number(l.received_qty) >= Number(l.ordered_qty) - 0.0001,
        );
        await tx.query(`UPDATE purchase_orders SET status = $2, updated_at = NOW() WHERE id = $1`, [
          body.poId,
          fullyReceived ? 'received' : 'partially_received',
        ]);

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'goods_receipt.created',
            entityType: 'goods_receipt',
            entityId: grnNumber,
            plantCode: po.plant_code,
            details: { poNumber: po.po_number, lineCount: body.lines.length },
            requestId: req.requestId,
          },
          tx,
        );

        return { deduplicated: false, id: grnId, grnNumber, poStatus: fullyReceived ? 'received' : 'partially_received' };
      });

      await cacheService.invalidatePrefix('inventory:');
      res.status(result.deduplicated ? 200 : 201).json({ success: true, data: result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);
