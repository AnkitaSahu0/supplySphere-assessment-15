import type { NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: {
        id: string;
        email: string;
        fullName: string;
        role:
          | 'procurement_officer'
          | 'supplier'
          | 'warehouse_operator'
          | 'production_planner'
          | 'quality_inspector'
          | 'finance_officer';
        plantCode: string;
        warehouseId: string | null;
        department: string;
        approvalLimit: number;
        supplierId: string | null;
      };
    }
  }
}

export const metrics = {
  totalRequests: 0,
  failedRequests: 0,
  startedAt: Date.now(),
};

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const reqId = (req.headers['x-request-id'] as string) || uuidv4();
  req.requestId = reqId;
  res.setHeader('X-Request-Id', reqId);
  metrics.totalRequests += 1;

  res.on('finish', () => {
    if (res.statusCode >= 500) {
      metrics.failedRequests += 1;
    }
  });
  next();
}
