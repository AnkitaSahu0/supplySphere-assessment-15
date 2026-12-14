import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { db, withTransaction } from '../db/client.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { convertUnit } from '../services/unitService.js';
import { AppError } from '../utils/errors.js';

export const bomRouter = Router();

bomRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const headersRes = await db.query(
      `SELECT bh.*, i.sku AS finished_sku, i.name AS finished_item_name
       FROM bom_headers bh
       JOIN items i ON i.id = bh.finished_item_id
       ORDER BY bh.bom_code ASC, bh.version DESC`,
    );

    const bomIds = headersRes.rows.map((b) => (b as { id: string }).id);
    const linesByBom = new Map<string, unknown[]>();
    if (bomIds.length > 0) {
      const linesRes = await db.query(
        `SELECT bl.*, ci.sku AS component_sku, ci.name AS component_name, ci.base_unit_code, ci.standard_cost
         FROM bom_lines bl
         JOIN items ci ON ci.id = bl.component_item_id
         WHERE bl.bom_id = ANY($1::uuid[])
         ORDER BY bl.sequence_no ASC`,
        [bomIds],
      );
      for (const line of linesRes.rows) {
        const bomId = (line as { bom_id: string }).bom_id;
        const arr = linesByBom.get(bomId) || [];
        arr.push(line);
        linesByBom.set(bomId, arr);
      }
    }

    const data = headersRes.rows.map((h) => ({
      ...h,
      lines: linesByBom.get((h as { id: string }).id) || [],
    }));
    res.json({ success: true, data, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

bomRouter.post(
  '/',
  requireAuth,
  requireRoles('production_planner', 'finance_officer'),
  async (req, res, next) => {
    try {
      const body = z.object({
        bomCode: z.string().min(3).max(48),
        finishedItemId: z.string().uuid(),
        outputQty: z.number().positive().default(1),
        outputUnitCode: z.string().min(1).max(16).default('PCS'),
        notes: z.string().max(400).default(''),
        lines: z
          .array(
            z.object({
              componentItemId: z.string().uuid(),
              qtyPerOutput: z.number().positive(),
              unitCode: z.string().min(1).max(16),
              scrapPct: z.number().min(0).max(50).default(0),
            }),
          )
          .min(1),
      }).parse(req.body);

      // Guard against circular BOM (finished item listed as its own component)
      if (body.lines.some((l) => l.componentItemId === body.finishedItemId)) {
        throw new AppError(400, 'CIRCULAR_BOM', 'A finished good cannot reference itself as a component.');
      }

      const bomId = uuidv4();
      const version = await withTransaction(async (tx) => {
        const verRes = await tx.query<{ max_ver: number | null }>(
          'SELECT MAX(version) AS max_ver FROM bom_headers WHERE bom_code = $1',
          [body.bomCode.toUpperCase()],
        );
        const nextVersion = Number(verRes.rows[0]?.max_ver || 0) + 1;

        await tx.query(
          `UPDATE bom_headers SET status = 'archived' WHERE bom_code = $1 AND status = 'active'`,
          [body.bomCode.toUpperCase()],
        );

        await tx.query(
          `INSERT INTO bom_headers (id, bom_code, finished_item_id, version, status, output_qty, output_unit_code, notes, created_by)
           VALUES ($1, $2, $3, $4, 'active', $5, $6, $7, $8)`,
          [
            bomId,
            body.bomCode.toUpperCase(),
            body.finishedItemId,
            nextVersion,
            body.outputQty,
            body.outputUnitCode.toUpperCase(),
            body.notes,
            req.user!.id,
          ],
        );

        for (let i = 0; i < body.lines.length; i++) {
          const line = body.lines[i];
          await tx.query(
            `INSERT INTO bom_lines (id, bom_id, component_item_id, qty_per_output, unit_code, scrap_pct, sequence_no)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              uuidv4(),
              bomId,
              line.componentItemId,
              line.qtyPerOutput,
              line.unitCode.toUpperCase(),
              line.scrapPct,
              i + 1,
            ],
          );
        }
        return nextVersion;
      });

      res.status(201).json({
        success: true,
        data: { id: bomId, bomCode: body.bomCode.toUpperCase(), version, status: 'active' },
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  },
);

bomRouter.post('/:id/explode', requireAuth, async (req, res, next) => {
  try {
    const qty = z.object({ quantity: z.number().positive() }).parse(req.body).quantity;
    const bomRes = await db.query<{ id: string; output_qty: string; bom_code: string; version: number }>(
      'SELECT id, output_qty, bom_code, version FROM bom_headers WHERE id = $1',
      [req.params.id],
    );
    const bom = bomRes.rows[0];
    if (!bom) throw new AppError(404, 'BOM_NOT_FOUND', 'BOM not found.');

    const linesRes = await db.query<{
      component_item_id: string;
      sku: string;
      name: string;
      qty_per_output: string;
      unit_code: string;
      base_unit_code: string;
      scrap_pct: string;
      standard_cost: string;
    }>(
      `SELECT bl.component_item_id, i.sku, i.name, bl.qty_per_output, bl.unit_code, i.base_unit_code, bl.scrap_pct, i.standard_cost
       FROM bom_lines bl
       JOIN items i ON i.id = bl.component_item_id
       WHERE bl.bom_id = $1
       ORDER BY bl.sequence_no ASC`,
      [bom.id],
    );

    const scale = qty / Number(bom.output_qty);
    const explosion = [];
    let totalEstimatedCost = 0;

    for (const line of linesRes.rows) {
      const rawRequired = Number(line.qty_per_output) * scale * (1 + Number(line.scrap_pct) / 100);
      const baseRequired = await convertUnit(rawRequired, line.unit_code, line.base_unit_code);
      const lineCost = baseRequired * Number(line.standard_cost);
      totalEstimatedCost += lineCost;
      explosion.push({
        componentItemId: line.component_item_id,
        sku: line.sku,
        name: line.name,
        requiredQty: Number(baseRequired.toFixed(4)),
        unitCode: line.base_unit_code,
        scrapPct: Number(line.scrap_pct),
        estimatedCost: Number(lineCost.toFixed(2)),
      });
    }

    res.json({
      success: true,
      data: {
        bomCode: bom.bom_code,
        version: bom.version,
        targetQty: qty,
        totalEstimatedCost: Number(totalEstimatedCost.toFixed(2)),
        requirements: explosion,
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});
