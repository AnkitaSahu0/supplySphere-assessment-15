import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db, withTransaction } from '../db/client.js';
import { assertWarehouseAccess, requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { convertUnit } from '../services/unitService.js';
import { cacheService } from '../utils/cache.js';
import { AppError } from '../utils/errors.js';

export const inventoryRouter = Router();

inventoryRouter.get('/items', requireAuth, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const itemType = String(req.query.itemType || '').trim();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(LOWER(i.sku) LIKE LOWER($${params.length}) OR LOWER(i.name) LIKE LOWER($${params.length}) OR LOWER(i.barcode) LIKE LOWER($${params.length}))`);
    }
    if (itemType) {
      params.push(itemType);
      conditions.push(`i.item_type = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await db.query(
      `SELECT i.*,
              COALESCE(SUM(sb.on_hand_qty), 0)::numeric AS total_on_hand,
              COALESCE(SUM(sb.reserved_qty), 0)::numeric AS total_reserved,
              COALESCE(SUM(sb.on_hand_qty - sb.reserved_qty), 0)::numeric AS total_available
       FROM items i
       LEFT JOIN stock_balances sb ON sb.item_id = i.id
       ${where}
       GROUP BY i.id
       ORDER BY i.sku ASC`,
      params,
    );

    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post(
  '/items',
  requireAuth,
  requireRoles('procurement_officer', 'production_planner', 'warehouse_operator', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = z.object({
        sku: z.string().min(3).max(48),
        name: z.string().min(2).max(160),
        description: z.string().max(400).default(''),
        itemType: z.enum(['raw_material', 'semi_finished', 'finished_good', 'consumable']),
        category: z.string().min(2).max(64),
        baseUnitCode: z.string().min(1).max(16),
        reorderPoint: z.number().nonnegative().default(0),
        safetyStock: z.number().nonnegative().default(0),
        standardCost: z.number().nonnegative().default(0),
        leadTimeDays: z.number().int().min(1).max(180).default(5),
        barcode: z.string().min(3).max(64).optional(),
      }).parse(req.body);

      const id = uuidv4();
      const barcode = body.barcode || `SS-${Math.floor(1000000 + Math.random() * 9000000)}`;
      await db.query(
        `INSERT INTO items (id, sku, name, description, item_type, category, base_unit_code, reorder_point, safety_stock, standard_cost, lead_time_days, barcode)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          id,
          body.sku.toUpperCase(),
          body.name,
          body.description,
          body.itemType,
          body.category,
          body.baseUnitCode.toUpperCase(),
          body.reorderPoint,
          body.safetyStock,
          body.standardCost,
          body.leadTimeDays,
          barcode,
        ],
      );

      await cacheService.invalidatePrefix('inventory:');
      res.status(201).json({ success: true, data: { id, sku: body.sku.toUpperCase(), barcode }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

inventoryRouter.get('/balances', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT sb.*, (sb.on_hand_qty - sb.reserved_qty)::numeric AS available_qty,
              i.sku, i.name AS item_name, i.base_unit_code, i.reorder_point, i.standard_cost,
              w.code AS warehouse_code, w.name AS warehouse_name, w.plant_code,
              b.code AS bin_code, b.zone
       FROM stock_balances sb
       JOIN items i ON i.id = sb.item_id
       JOIN warehouses w ON w.id = sb.warehouse_id
       JOIN bins b ON b.id = sb.bin_id
       ORDER BY i.sku ASC, w.code ASC`,
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/ledger', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(100, Number(req.query.limit || 40));
    const result = await db.query(
      `SELECT sl.*, i.sku, i.name AS item_name, i.base_unit_code,
              w.code AS warehouse_code, b.code AS bin_code, u.full_name AS actor_name
       FROM stock_ledger sl
       JOIN items i ON i.id = sl.item_id
       JOIN warehouses w ON w.id = sl.warehouse_id
       JOIN bins b ON b.id = sl.bin_id
       JOIN users u ON u.id = sl.actor_id
       ORDER BY sl.created_at DESC
       LIMIT $1`,
      [limit],
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/units', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM units ORDER BY category ASC, code ASC');
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/scan/:code', requireAuth, async (req, res, next) => {
  try {
    const code = req.params.code.trim();
    const itemRes = await db.query(
      `SELECT i.*,
              COALESCE(SUM(sb.on_hand_qty), 0)::numeric AS total_on_hand,
              COALESCE(SUM(sb.reserved_qty), 0)::numeric AS total_reserved
       FROM items i
       LEFT JOIN stock_balances sb ON sb.item_id = i.id
       WHERE UPPER(i.barcode) = UPPER($1) OR UPPER(i.sku) = UPPER($1)
       GROUP BY i.id`,
      [code],
    );
    if (itemRes.rows[0]) {
      res.json({ success: true, data: { matchType: 'item', item: itemRes.rows[0] }, requestId: req.requestId });
      return;
    }

    const batchRes = await db.query(
      `SELECT bt.*, i.sku, i.name AS item_name, i.base_unit_code, w.code AS warehouse_code, b.code AS bin_code
       FROM batches bt
       JOIN items i ON i.id = bt.item_id
       JOIN warehouses w ON w.id = bt.warehouse_id
       LEFT JOIN bins b ON b.id = bt.bin_id
       WHERE UPPER(bt.batch_number) = UPPER($1)`,
      [code],
    );
    if (batchRes.rows[0]) {
      res.json({ success: true, data: { matchType: 'batch', batch: batchRes.rows[0] }, requestId: req.requestId });
      return;
    }

    throw new AppError(404, 'BARCODE_NOT_FOUND', `No item or batch matches barcode/code '${code}'.`);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post(
  '/adjustments',
  requireAuth,
  requireRoles('warehouse_operator', 'finance_officer', 'quality_inspector'),
  async (req, res, next) => {
    try {
      const body = z.object({
        itemId: z.string().uuid(),
        warehouseId: z.string().uuid(),
        binId: z.string().uuid(),
        deltaQty: z.number().refine((v) => v !== 0, 'Adjustment delta cannot be zero'),
        unitCode: z.string().min(1).max(16),
        reason: z.string().min(5).max(300),
        idempotencyKey: z.string().min(4).max(120).optional(),
      }).parse(req.body);

      assertWarehouseAccess(req, body.warehouseId);

      const idempKey = body.idempotencyKey || `adj-${uuidv4()}`;

      const result = await withTransaction(async (tx) => {
        const dup = await tx.query('SELECT id FROM stock_ledger WHERE idempotency_key = $1', [idempKey]);
        if (dup.rows[0]) {
          return { deduplicated: true };
        }

        const itemRes = await tx.query<{ id: string; sku: string; base_unit_code: string; standard_cost: string }>(
          'SELECT id, sku, base_unit_code, standard_cost FROM items WHERE id = $1',
          [body.itemId],
        );
        const item = itemRes.rows[0];
        if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Inventory item not found.');

        const baseDelta = await convertUnit(body.deltaQty, body.unitCode.toUpperCase(), item.base_unit_code, tx);
        const financialImpact = Math.abs(baseDelta) * Number(item.standard_cost);

        if (financialImpact > req.user!.approvalLimit) {
          throw new AppError(
            403,
            'ADJUSTMENT_LIMIT_EXCEEDED',
            `Stock adjustment value $${financialImpact.toFixed(2)} exceeds your approval limit of $${req.user!.approvalLimit.toLocaleString()}.`,
          );
        }

        const balRes = await tx.query<{ id: string; on_hand_qty: string; reserved_qty: string }>(
          `SELECT id, on_hand_qty, reserved_qty
           FROM stock_balances
           WHERE item_id = $1 AND warehouse_id = $2 AND bin_id = $3
           FOR UPDATE`,
          [body.itemId, body.warehouseId, body.binId],
        );

        let newOnHand = baseDelta;
        if (balRes.rows[0]) {
          const currentOnHand = Number(balRes.rows[0].on_hand_qty);
          const currentReserved = Number(balRes.rows[0].reserved_qty);
          newOnHand = currentOnHand + baseDelta;
          if (newOnHand < 0) {
            throw new AppError(409, 'NEGATIVE_STOCK', 'Stock adjustment would result in negative inventory.');
          }
          if (newOnHand < currentReserved) {
            throw new AppError(
              409,
              'RESERVED_STOCK_CONFLICT',
              `Cannot reduce on-hand stock below reserved quantity (${currentReserved}).`,
            );
          }
          await tx.query(
            `UPDATE stock_balances SET on_hand_qty = $2, updated_at = NOW() WHERE id = $1`,
            [balRes.rows[0].id, newOnHand],
          );
        } else {
          if (newOnHand < 0) {
            throw new AppError(409, 'NEGATIVE_STOCK', 'Cannot create negative balance for unstocked bin.');
          }
          await tx.query(
            `INSERT INTO stock_balances (id, item_id, warehouse_id, bin_id, on_hand_qty, reserved_qty)
             VALUES ($1, $2, $3, $4, $5, 0)`,
            [uuidv4(), body.itemId, body.warehouseId, body.binId, newOnHand],
          );
        }

        await tx.query(
          `INSERT INTO stock_ledger (id, item_id, warehouse_id, bin_id, movement_type, delta_on_hand, delta_reserved, balance_after, reference_type, reference_id, reason, actor_id, idempotency_key)
           VALUES ($1, $2, $3, $4, 'adjustment', $5, 0, $6, 'stock_adjustment', $7, $8, $9, $10)`,
          [
            uuidv4(),
            body.itemId,
            body.warehouseId,
            body.binId,
            baseDelta,
            newOnHand,
            idempKey,
            body.reason,
            req.user!.id,
            idempKey,
          ],
        );

        await recordAudit(
          {
            actorId: req.user!.id,
            actorEmail: req.user!.email,
            actorRole: req.user!.role,
            action: 'inventory.stock_adjusted',
            entityType: 'item',
            entityId: item.sku,
            plantCode: req.user!.plantCode,
            reason: body.reason,
            details: { baseDelta, newOnHand, financialImpact },
            requestId: req.requestId,
          },
          tx,
        );

        return { deduplicated: false, newOnHand, financialImpact };
      });

      await cacheService.invalidatePrefix('inventory:');
      res.json({ success: true, data: result, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

inventoryRouter.post(
  '/import-csv',
  requireAuth,
  requireRoles('procurement_officer', 'warehouse_operator', 'production_planner'),
  async (req, res, next) => {
    try {
      const body = z.object({ csvContent: z.string().min(10) }).parse(req.body);
      const lines = body.csvContent
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        throw new AppError(400, 'INVALID_CSV', 'CSV must include a header row and at least one data row.');
      }

      const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const requiredCols = ['sku', 'name', 'item_type', 'category', 'base_unit_code'];
      for (const col of requiredCols) {
        if (!header.includes(col)) {
          throw new AppError(400, 'MISSING_CSV_COLUMN', `CSV missing required column '${col}'.`);
        }
      }

      let imported = 0;
      const errors: { row: number; message: string }[] = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim());
        const record: Record<string, string> = {};
        header.forEach((h, idx) => {
          record[h] = cols[idx] ?? '';
        });

        try {
          if (!record.sku || !record.name) throw new Error('SKU and name are required');
          await db.query(
            `INSERT INTO items (id, sku, name, item_type, category, base_unit_code, reorder_point, safety_stock, standard_cost, barcode)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             ON CONFLICT (sku) DO UPDATE SET name = EXCLUDED.name, standard_cost = EXCLUDED.standard_cost`,
            [
              uuidv4(),
              record.sku.toUpperCase(),
              record.name,
              record.item_type || 'raw_material',
              record.category || 'General',
              (record.base_unit_code || 'PCS').toUpperCase(),
              Number(record.reorder_point || 0),
              Number(record.safety_stock || 0),
              Number(record.standard_cost || 0),
              `SS-${Math.floor(1000000 + Math.random() * 9000000)}`,
            ],
          );
          imported++;
        } catch (e) {
          errors.push({ row: i + 1, message: e instanceof Error ? e.message : 'Row parse error' });
        }
      }

      res.json({ success: true, data: { imported, errors }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

inventoryRouter.get('/export-csv', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query<{
      sku: string;
      name: string;
      item_type: string;
      category: string;
      base_unit_code: string;
      reorder_point: string;
      standard_cost: string;
      total_on_hand: string;
    }>(
      `SELECT i.sku, i.name, i.item_type, i.category, i.base_unit_code, i.reorder_point, i.standard_cost,
              COALESCE(SUM(sb.on_hand_qty), 0)::text AS total_on_hand
       FROM items i
       LEFT JOIN stock_balances sb ON sb.item_id = i.id
       GROUP BY i.id
       ORDER BY i.sku ASC`,
    );

    const header = 'sku,name,item_type,category,base_unit_code,reorder_point,standard_cost,total_on_hand';
    const rows = result.rows.map(
      (r) =>
        `${r.sku},"${r.name.replace(/"/g, '""')}",${r.item_type},${r.category},${r.base_unit_code},${r.reorder_point},${r.standard_cost},${r.total_on_hand}`,
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="supplysphere-inventory.csv"');
    res.send([header, ...rows].join('\n'));
  } catch (err) {
    next(err);
  }
});
