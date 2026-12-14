import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db, withTransaction } from '../db/client.js';
import { assertPlantAccess, requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/errors.js';

export const procurementRouter = Router();

const createPoSchema = z.object({
  supplierId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  expectedDate: z.string().min(8),
  notes: z.string().max(500).default(''),
  lines: z
    .array(
      z.object({
        itemId: z.string().uuid(),
        orderedQty: z.number().positive(),
        unitCode: z.string().min(1).max(16),
        unitPrice: z.number().nonnegative(),
      }),
    )
    .min(1),
});

procurementRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const status = req.query.status ? String(req.query.status) : '';
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (req.user!.role === 'supplier' && req.user!.supplierId) {
      params.push(req.user!.supplierId);
      conditions.push(`po.supplier_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`po.status = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit, offset);

    const rowsRes = await db.query(
      `SELECT po.*, s.name AS supplier_name, s.code AS supplier_code, w.name AS warehouse_name, w.code AS warehouse_code
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN warehouses w ON w.id = po.warehouse_id
       ${whereClause}
       ORDER BY po.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    const poIds = rowsRes.rows.map((r) => (r as { id: string }).id);
    let linesByPo = new Map<string, unknown[]>();
    if (poIds.length > 0) {
      const linesRes = await db.query(
        `SELECT pl.*, i.sku, i.name AS item_name
         FROM purchase_lines pl
         JOIN items i ON i.id = pl.item_id
         WHERE pl.po_id = ANY($1::uuid[])
         ORDER BY pl.line_number ASC`,
        [poIds],
      );
      for (const line of linesRes.rows) {
        const poId = (line as { po_id: string }).po_id;
        const arr = linesByPo.get(poId) || [];
        arr.push(line);
        linesByPo.set(poId, arr);
      }
    }

    const data = rowsRes.rows.map((row) => ({
      ...row,
      lines: linesByPo.get((row as { id: string }).id) || [],
    }));

    res.json({ success: true, data, meta: { page, limit }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

procurementRouter.post(
  '/',
  requireAuth,
  requireRoles('procurement_officer', 'production_planner', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = createPoSchema.parse(req.body);

      const whRes = await db.query<{ id: string; plant_code: string }>(
        'SELECT id, plant_code FROM warehouses WHERE id = $1',
        [body.warehouseId],
      );
      const warehouse = whRes.rows[0];
      if (!warehouse) throw new AppError(404, 'WAREHOUSE_NOT_FOUND', 'Warehouse not found.');
      assertPlantAccess(req, warehouse.plant_code);

      const poId = uuidv4();
      const poNumber = `PO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const totalAmount = Number(
        body.lines.reduce((sum, l) => sum + l.orderedQty * l.unitPrice, 0).toFixed(2),
      );

      await withTransaction(async (tx) => {
        await tx.query(
          `INSERT INTO purchase_orders (id, po_number, supplier_id, plant_code, warehouse_id, status, total_amount, expected_date, notes, created_by)
           VALUES ($1, $2, $3, $4, $5, 'pending_approval', $6, $7::date, $8, $9)`,
          [
            poId,
            poNumber,
            body.supplierId,
            warehouse.plant_code,
            body.warehouseId,
            totalAmount,
            body.expectedDate,
            body.notes,
            req.user!.id,
          ],
        );

        for (let idx = 0; idx < body.lines.length; idx++) {
          const line = body.lines[idx];
          await tx.query(
            `INSERT INTO purchase_lines (id, po_id, line_number, item_id, ordered_qty, unit_code, unit_price, line_total, expected_date)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date)`,
            [
              uuidv4(),
              poId,
              idx + 1,
              line.itemId,
              line.orderedQty,
              line.unitCode,
              line.unitPrice,
              Number((line.orderedQty * line.unitPrice).toFixed(2)),
              body.expectedDate,
            ],
          );
        }

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'po.created',
            entityType: 'purchase_order',
            entityId: poNumber,
            plantCode: warehouse.plant_code,
            details: { totalAmount, lineCount: body.lines.length },
            requestId: req.requestId,
          },
          tx,
        );
      });

      res.status(201).json({
        success: true,
        data: { id: poId, poNumber, totalAmount, status: 'pending_approval' },
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  },
);

procurementRouter.post(
  '/:id/approve',
  requireAuth,
  requireRoles('procurement_officer', 'finance_officer'),
  async (req, res, next) => {
    try {
      const poRes = await db.query<{
        id: string;
        po_number: string;
        total_amount: string;
        plant_code: string;
        status: string;
      }>('SELECT id, po_number, total_amount, plant_code, status FROM purchase_orders WHERE id = $1', [
        req.params.id,
      ]);
      const po = poRes.rows[0];
      if (!po) throw new AppError(404, 'PO_NOT_FOUND', 'Purchase order not found.');

      assertPlantAccess(req, po.plant_code);

      if (!['draft', 'pending_approval'].includes(po.status)) {
        throw new AppError(409, 'INVALID_PO_STATE', `Cannot approve PO in status '${po.status}'.`);
      }

      const amount = Number(po.total_amount);
      if (amount > req.user!.approvalLimit) {
        throw new AppError(
          403,
          'APPROVAL_LIMIT_EXCEEDED',
          `PO amount $${amount.toLocaleString()} exceeds your role approval limit of $${req.user!.approvalLimit.toLocaleString()}. Escalate to Finance Officer.`,
        );
      }

      await db.query(
        `UPDATE purchase_orders
         SET status = 'sent', approved_by = $2, approved_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [po.id, req.user!.id],
      );

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'po.approved_and_sent',
        entityType: 'purchase_order',
        entityId: po.po_number,
        plantCode: po.plant_code,
        details: { amount },
        requestId: req.requestId,
      });

      res.json({ success: true, data: { id: po.id, status: 'sent' }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);
