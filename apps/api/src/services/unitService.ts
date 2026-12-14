import type { DbExecutor } from '../db/client.js';
import { db } from '../db/client.js';
import { AppError } from '../utils/errors.js';

export async function convertUnit(
  qty: number,
  fromUnit: string,
  toUnit: string,
  executor: DbExecutor = db,
): Promise<number> {
  if (fromUnit === toUnit) return qty;

  const res = await executor.query<{
    code: string;
    category: string;
    base_unit_code: string;
    conversion_factor: string;
  }>(`SELECT code, category, base_unit_code, conversion_factor FROM units WHERE code IN ($1, $2)`, [
    fromUnit,
    toUnit,
  ]);

  const fromRow = res.rows.find((r) => r.code === fromUnit);
  const toRow = res.rows.find((r) => r.code === toUnit);

  if (!fromRow || !toRow) {
    throw new AppError(400, 'INVALID_UNIT', `Unknown unit conversion from ${fromUnit} to ${toUnit}.`);
  }
  if (fromRow.category !== toRow.category) {
    throw new AppError(
      400,
      'INCOMPATIBLE_UNITS',
      `Cannot convert ${fromUnit} (${fromRow.category}) to ${toUnit} (${toRow.category}).`,
    );
  }

  const baseQty = qty * Number(fromRow.conversion_factor);
  return Number((baseQty / Number(toRow.conversion_factor)).toFixed(6));
}
