import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { env } from '../config/env.js';
import { db } from '../db/client.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/errors.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(2).max(120),
  role: z.enum([
    'procurement_officer',
    'supplier',
    'warehouse_operator',
    'production_planner',
    'quality_inspector',
    'finance_officer',
  ]),
  plantCode: z.string().min(2).max(32).default('PLT-NORTH'),
  department: z.string().min(2).max(64).default('operations'),
});

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function signTokens(user: { id: string; email: string; role: string }) {
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'access' },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn as jwt.SignOptions['expiresIn'] },
  );
  const refreshToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'refresh', jti: uuidv4() },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn as jwt.SignOptions['expiresIn'] },
  );
  return { accessToken, refreshToken };
}

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const userRes = await db.query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: string;
      plant_code: string;
      warehouse_id: string | null;
      department: string;
      approval_limit: string;
      supplier_id: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, password_hash, full_name, role, plant_code, warehouse_id, department, approval_limit, supplier_id, is_active
       FROM users WHERE LOWER(email) = LOWER($1)`,
      [body.email],
    );

    const user = userRes.rows[0];
    if (!user || !user.is_active) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const valid = await bcrypt.compare(body.password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const { accessToken, refreshToken } = signTokens({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    await db.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '7 days')`,
      [uuidv4(), user.id, hashToken(refreshToken)],
    );

    await recordAudit({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      plantCode: user.plant_code,
      requestId: req.requestId,
    });

    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
          plantCode: user.plant_code,
          warehouseId: user.warehouse_id,
          department: user.department,
          approvalLimit: Number(user.approval_limit),
          supplierId: user.supplier_id,
        },
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const existing = await db.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [body.email]);
    if (existing.rows[0]) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const id = uuidv4();
    const passwordHash = await bcrypt.hash(body.password, 10);
    // New self-registered users start with conservative approval limits until elevated by a Finance Officer
    const defaultLimit = body.role === 'finance_officer' ? 5000 : 2500;

    await db.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, plant_code, department, approval_limit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, body.email.toLowerCase(), passwordHash, body.fullName, body.role, body.plantCode, body.department, defaultLimit],
    );

    const { accessToken, refreshToken } = signTokens({
      id,
      email: body.email.toLowerCase(),
      role: body.role,
    });

    await db.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '7 days')`,
      [uuidv4(), id, hashToken(refreshToken)],
    );

    await recordAudit({
      actorId: id,
      actorEmail: body.email.toLowerCase(),
      actorRole: body.role,
      action: 'auth.register',
      entityType: 'user',
      entityId: id,
      plantCode: body.plantCode,
      requestId: req.requestId,
    });

    res.status(201).json({
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id,
          email: body.email.toLowerCase(),
          fullName: body.fullName,
          role: body.role,
          plantCode: body.plantCode,
          warehouseId: null,
          department: body.department,
          approvalLimit: defaultLimit,
          supplierId: null,
        },
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const refreshToken = z.object({ refreshToken: z.string().min(10) }).parse(req.body).refreshToken;
    let payload: { sub: string; email: string; role: string; type: string };
    try {
      payload = jwt.verify(refreshToken, env.jwtRefreshSecret) as typeof payload;
    } catch {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.');
    }
    if (payload.type !== 'refresh') {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid token type.');
    }

    const tokenHash = hashToken(refreshToken);
    const stored = await db.query<{ id: string; revoked_at: string | null; expires_at: string }>(
      `SELECT id, revoked_at, expires_at FROM refresh_tokens WHERE token_hash = $1 AND user_id = $2`,
      [tokenHash, payload.sub],
    );
    const row = stored.rows[0];
    if (!row || row.revoked_at || new Date(row.expires_at) < new Date()) {
      throw new AppError(401, 'TOKEN_REVOKED', 'Refresh token has been revoked or expired.');
    }

    // Rotate refresh token
    await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [row.id]);
    const tokens = signTokens({ id: payload.sub, email: payload.email, role: payload.role });
    await db.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '7 days')`,
      [uuidv4(), payload.sub, hashToken(tokens.refreshToken)],
    );

    res.json({ success: true, data: tokens, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    const refreshToken = req.body?.refreshToken as string | undefined;
    if (refreshToken) {
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [
        hashToken(refreshToken),
      ]);
    } else if (req.user) {
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
        req.user.id,
      ]);
    }
    res.json({ success: true, data: { loggedOut: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json({ success: true, data: req.user, requestId: req.requestId });
});

authRouter.get('/users', requireAuth, requireRoles('finance_officer', 'procurement_officer', 'production_planner'), async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.email, u.full_name, u.role, u.plant_code, u.warehouse_id, w.code AS warehouse_code,
              u.department, u.approval_limit, u.supplier_id, u.is_active, u.created_at
       FROM users u
       LEFT JOIN warehouses w ON w.id = u.warehouse_id
       ORDER BY u.created_at ASC`,
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/users/:id/permissions', requireAuth, requireRoles('finance_officer'), async (req, res, next) => {
  try {
    const schema = z.object({
      plantCode: z.string().min(2).max(32).optional(),
      warehouseId: z.string().uuid().nullable().optional(),
      department: z.string().min(2).max(64).optional(),
      approvalLimit: z.number().min(0).max(5000000).optional(),
      isActive: z.boolean().optional(),
    });
    const body = schema.parse(req.body);

    const existing = await db.query<{ id: string; email: string }>(
      'SELECT id, email FROM users WHERE id = $1',
      [req.params.id],
    );
    if (!existing.rows[0]) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found.');
    }

    await db.query(
      `UPDATE users SET
        plant_code = COALESCE($2, plant_code),
        warehouse_id = COALESCE($3, warehouse_id),
        department = COALESCE($4, department),
        approval_limit = COALESCE($5, approval_limit),
        is_active = COALESCE($6, is_active)
       WHERE id = $1`,
      [
        req.params.id,
        body.plantCode ?? null,
        body.warehouseId === undefined ? null : body.warehouseId,
        body.department ?? null,
        body.approvalLimit ?? null,
        body.isActive ?? null,
      ],
    );

    if (body.isActive === false) {
      await db.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
        req.params.id,
      ]);
    }

    await recordAudit({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'access.permissions_updated',
      entityType: 'user',
      entityId: req.params.id,
      plantCode: body.plantCode ?? req.user!.plantCode,
      reason: 'Access policy and approval limit update',
      details: body,
      requestId: req.requestId,
    });

    res.json({ success: true, data: { updated: true }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/audit-logs', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit || 50), 200);
    const result = await db.query(
      `SELECT id, actor_email, actor_role, action, entity_type, entity_id, plant_code, reason, details_json, request_id, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    res.json({ success: true, data: result.rows, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
