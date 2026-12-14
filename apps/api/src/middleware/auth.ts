import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db } from '../db/client.js';
import { AppError } from '../utils/errors.js';

export type UserRole =
  | 'procurement_officer'
  | 'supplier'
  | 'warehouse_operator'
  | 'production_planner'
  | 'quality_inspector'
  | 'finance_officer';

interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access' | 'refresh';
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.');
    }
    const token = authHeader.slice(7);
    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret) as JwtPayload;
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired.');
    }
    if (payload.type !== 'access') {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid token type.');
    }

    const userRes = await db.query<{
      id: string;
      email: string;
      full_name: string;
      role: UserRole;
      plant_code: string;
      warehouse_id: string | null;
      department: string;
      approval_limit: string;
      supplier_id: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, full_name, role, plant_code, warehouse_id, department, approval_limit, supplier_id, is_active
       FROM users WHERE id = $1`,
      [payload.sub],
    );

    const user = userRes.rows[0];
    if (!user || !user.is_active) {
      throw new AppError(401, 'USER_INACTIVE', 'User account is inactive or missing.');
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      plantCode: user.plant_code,
      warehouseId: user.warehouse_id,
      department: user.department,
      approvalLimit: Number(user.approval_limit),
      supplierId: user.supplier_id,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Role '${req.user.role}' is not authorized to perform this operation.`,
        ),
      );
      return;
    }
    next();
  };
}

export function assertPlantAccess(req: Request, targetPlantCode: string): void {
  if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  if (req.user.plantCode === 'ALL' || req.user.role === 'finance_officer') return;
  if (req.user.plantCode !== targetPlantCode) {
    throw new AppError(
      403,
      'PLANT_SCOPE_DENIED',
      `Your account is scoped to plant ${req.user.plantCode} and cannot modify ${targetPlantCode}.`,
    );
  }
}

export function assertWarehouseAccess(req: Request, targetWarehouseId: string): void {
  if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  if (req.user.plantCode === 'ALL' || req.user.role === 'finance_officer') return;
  if (req.user.warehouseId && req.user.warehouseId !== targetWarehouseId) {
    throw new AppError(
      403,
      'WAREHOUSE_SCOPE_DENIED',
      'Your account does not have operational permission for the selected warehouse.',
    );
  }
}
