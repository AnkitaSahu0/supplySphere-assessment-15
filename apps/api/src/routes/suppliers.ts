import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db } from '../db/client.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/errors.js';

export const suppliersRouter = Router();

const createSupplierSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(160),
  contactName: z.string().min(2).max(120),
  contactEmail: z.string().email(),
  phone: z.string().min(4).max(40),
  leadTimeDays: z.number().int().min(1).max(180).default(7),
});

suppliersRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const params: unknown[] = [];
    let where = '';
    if (req.user!.role === 'supplier' && req.user!.supplierId) {
      where = 'WHERE s.id = $1';
      params.push(req.user!.supplierId);
    } else if (search) {
      where = 'WHERE LOWER(s.name) LIKE LOWER($1) OR LOWER(s.code) LIKE LOWER($1)';
      params.push(`%${search}%`);
    }

    const result = await db.query(
      `SELECT s.*, COUNT(po.id)::int AS total_orders
       FROM suppliers s
       LEFT JOIN purchase_orders po ON po.supplier_id = s.id
       ${where}
       GROUP BY s.id
       ORDER BY s.name ASC`,
      params,
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

suppliersRouter.post(
  '/',
  requireAuth,
  requireRoles('procurement_officer', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = createSupplierSchema.parse(req.body);
      const id = uuidv4();
      await db.query(
        `INSERT INTO suppliers (id, code, name, contact_name, contact_email, phone, lead_time_days)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, body.code.toUpperCase(), body.name, body.contactName, body.contactEmail, body.phone, body.leadTimeDays],
      );

      await recordAudit({
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'supplier.created',
        entityType: 'supplier',
        entityId: id,
        plantCode: req.user!.plantCode,
        details: body,
        requestId: req.requestId,
      });

      const created = await db.query('SELECT * FROM suppliers WHERE id = $1', [id]);
      res.status(201).json({ success: true, data: created.rows[0], requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  },
);

suppliersRouter.get('/portal/orders', requireAuth, requireRoles('supplier', 'procurement_officer', 'finance_officer'), async (req, res, next) => {
  try {
    const supplierId = req.user!.role === 'supplier' ? req.user!.supplierId : (req.query.supplierId as string | undefined);
    const params: unknown[] = [];
    const where = supplierId ? 'WHERE po.supplier_id = $1' : '';
    if (supplierId) params.push(supplierId);

    const orders = await db.query(
      `SELECT po.*, s.name AS supplier_name, s.code AS supplier_code, w.name AS warehouse_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN warehouses w ON w.id = po.warehouse_id
       ${where}
       ORDER BY po.created_at DESC`,
      params,
    );
    res.json({ success: true, data: orders.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

suppliersRouter.post('/portal/orders/:poId/acknowledge', requireAuth, requireRoles('supplier', 'procurement_officer'), async (req, res, next) => {
  try {
    const body = z.object({
      asnRef: z.string().min(3).max(80),
      confirmedDate: z.string().optional(),
    }).parse(req.body);

    const poRes = await db.query<{ id: string; supplier_id: string; status: string }>(
      'SELECT id, supplier_id, status FROM purchase_orders WHERE id = $1',
      [req.params.poId],
    );
    const po = poRes.rows[0];
    if (!po) throw new AppError(404, 'PO_NOT_FOUND', 'Purchase order not found.');
    if (req.user!.role === 'supplier' && po.supplier_id !== req.user!.supplierId) {
      throw new AppError(403, 'SUPPLIER_SCOPE_DENIED', 'You can only acknowledge purchase orders assigned to your supplier account.');
    }
    if (!['approved', 'sent'].includes(po.status)) {
      throw new AppError(409, 'INVALID_PO_STATE', `Cannot acknowledge purchase order in '${po.status}' status.`);
    }

    await db.query(
      `UPDATE purchase_orders
       SET supplier_acknowledged_at = NOW(), supplier_asn_ref = $2, status = 'sent',
           expected_date = COALESCE($3::date, expected_date), updated_at = NOW()
       WHERE id = $1`,
      [po.id, body.asnRef, body.confirmedDate ?? null],
    );

    await recordAudit({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'supplier.po_acknowledged',
      entityType: 'purchase_order',
      entityId: po.id,
      details: body,
      requestId: req.requestId,
    });

    res.json({ success: true, data: { acknowledged: true, asnRef: body.asnRef }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
