import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db } from '../db/client.js';
import { assertPlantAccess, requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';

export const warehousesRouter = Router();

warehousesRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const whRes = await db.query(
      `SELECT w.*, COUNT(b.id)::int AS bin_count,
              COALESCE(SUM(b.current_occupancy), 0)::numeric AS total_occupancy
       FROM warehouses w
       LEFT JOIN bins b ON b.warehouse_id = w.id
       GROUP BY w.id
       ORDER BY w.code ASC`,
    );

    const binsRes = await db.query(
      `SELECT b.*, w.code AS warehouse_code, w.plant_code
       FROM bins b
       JOIN warehouses w ON w.id = b.warehouse_id
       ORDER BY w.code ASC, b.code ASC`,
    );

    res.json({
      success: true,
      data: { warehouses: whRes.rows, bins: binsRes.rows },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

warehousesRouter.post(
  '/bins',
  requireAuth,
  requireRoles('warehouse_operator', 'production_planner', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = z.object({
        warehouseId: z.string().uuid(),
        code: z.string().min(2).max(32),
        zone: z.string().min(2).max(40),
        binType: z.string().min(2).max(40).default('pallet_rack'),
        maxCapacity: z.number().positive().default(1000),
      }).parse(req.body);

      const whRes = await db.query<{ plant_code: string }>('SELECT plant_code FROM warehouses WHERE id = $1', [
        body.warehouseId,
      ]);
      if (whRes.rows[0]) assertPlantAccess(req, whRes.rows[0].plant_code);

      const id = uuidv4();
      await db.query(
        `INSERT INTO bins (id, warehouse_id, code, zone, bin_type, max_capacity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, body.warehouseId, body.code.toUpperCase(), body.zone, body.binType, body.maxCapacity],
      );

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'warehouse.bin_created',
        entityType: 'bin',
        entityId: body.code.toUpperCase(),
        details: body,
        requestId: req.requestId,
      });

      res.status(201).json({ success: true, data: { id, code: body.code.toUpperCase() }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);
