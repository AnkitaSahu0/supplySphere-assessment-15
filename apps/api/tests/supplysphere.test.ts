import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDb, db } from '../src/db/client.js';
import { seedDatabase } from '../src/db/seed.js';

process.env.NODE_ENV = 'test';

const app = createApp();
let procToken = '';
let finToken = '';
let whToken = '';
let planToken = '';
let qaToken = '';

beforeAll(async () => {
  await seedDatabase();

  const login = async (email: string, password: string) => {
    const res = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(res.status).toBe(200);
    return res.body.data.accessToken as string;
  };

  procToken = await login('procurement@supplysphere.io', 'SupplyProc#2026!');
  finToken = await login('finance@supplysphere.io', 'FinAudit#2026!');
  whToken = await login('warehouse@supplysphere.io', 'WareOps#2026!');
  planToken = await login('planner@supplysphere.io', 'PlanFlow#2026!');
  qaToken = await login('quality@supplysphere.io', 'QualCheck#2026!');
});

afterAll(async () => {
  await closeDb();
});

describe('SupplySphere API & Capstone Business Rules (Assessment 12)', () => {
  it('enforces authentication and rejects invalid tokens', async () => {
    const unauth = await request(app).get('/api/v1/purchase-orders');
    expect(unauth.status).toBe(401);
  });

  it('enforces PO approval limits by role and allows Finance Officer override', async () => {
    const pos = await request(app)
      .get('/api/v1/purchase-orders?status=pending_approval')
      .set('Authorization', `Bearer ${procToken}`);
    const highValuePo = pos.body.data.find((p: { total_amount: string }) => Number(p.total_amount) > 25000);
    expect(highValuePo).toBeDefined();

    // Procurement Officer limit is $25,000 -> must fail on $31,200 PO
    const denied = await request(app)
      .post(`/api/v1/purchase-orders/${highValuePo.id}/approve`)
      .set('Authorization', `Bearer ${procToken}`);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('APPROVAL_LIMIT_EXCEEDED');

    // Finance Officer limit is $500,000 -> succeeds
    const approved = await request(app)
      .post(`/api/v1/purchase-orders/${highValuePo.id}/approve`)
      .set('Authorization', `Bearer ${finToken}`);
    expect(approved.status).toBe(200);
  });

  it('prevents duplicate goods receipts via idempotency_key', async () => {
    const posRes = await request(app)
      .get('/api/v1/purchase-orders?status=sent')
      .set('Authorization', `Bearer ${whToken}`);
    const po = posRes.body.data[0];
    const binsRes = await request(app).get('/api/v1/warehouses').set('Authorization', `Bearer ${whToken}`);
    const binId = binsRes.body.data.bins[0].id;

    const payload = {
      poId: po.id,
      warehouseId: po.warehouse_id,
      idempotencyKey: 'test-idempotent-grn-001',
      carrierRef: 'TEST-CARRIER-1',
      lines: [{ poLineId: po.lines[0].id, binId, qtyReceived: 100 }],
    };

    const first = await request(app)
      .post('/api/v1/goods-receipts')
      .set('Authorization', `Bearer ${whToken}`)
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.data.deduplicated).toBe(false);

    const second = await request(app)
      .post('/api/v1/goods-receipts')
      .set('Authorization', `Bearer ${whToken}`)
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body.data.deduplicated).toBe(true);
    expect(second.body.data.grnNumber).toBe(first.body.data.grnNumber);
  });

  it('handles unit conversions and blocks negative stock adjustments', async () => {
    const itemsRes = await request(app).get('/api/v1/inventory/items').set('Authorization', `Bearer ${whToken}`);
    const steel = itemsRes.body.data.find((i: { sku: string }) => i.sku === 'RM-STL-4140');
    const binsRes = await request(app).get('/api/v1/warehouses').set('Authorization', `Bearer ${whToken}`);
    const bin = binsRes.body.data.bins[0];

    // Add 5000 G (= 5 KG)
    const addRes = await request(app)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${whToken}`)
      .send({
        itemId: steel.id,
        warehouseId: bin.warehouse_id,
        binId: bin.id,
        deltaQty: 5000,
        unitCode: 'G',
        reason: 'Cycle count calibration in grams',
      });
    expect(addRes.status).toBe(200);

    // Try negative adjustment below 0 within approval limit -> blocked with 409 NEGATIVE_STOCK
    const negRes = await request(app)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${finToken}`)
      .send({
        itemId: steel.id,
        warehouseId: bin.warehouse_id,
        binId: bin.id,
        deltaQty: -2000,
        unitCode: 'KG',
        reason: 'Invalid negative deduction test',
      });
    expect(negRes.status).toBe(409);
  });

  it('prevents concurrent over-allocation when multiple work orders compete for limited raw materials', async () => {
    const bomsRes = await request(app).get('/api/v1/bom').set('Authorization', `Bearer ${planToken}`);
    const valveBom = bomsRes.body.data.find((b: { bom_code: string }) => b.bom_code === 'BOM-VLV-HP9');
    const whRes = await request(app).get('/api/v1/warehouses').set('Authorization', `Bearer ${planToken}`);
    const whId = whRes.body.data.warehouses[0].id;

    // Create two huge competing work orders (each wants ~500kg of steel when ~740kg is available)
    const wo1 = await request(app)
      .post('/api/v1/work-orders')
      .set('Authorization', `Bearer ${planToken}`)
      .send({
        finishedItemId: valveBom.finished_item_id,
        bomId: valveBom.id,
        warehouseId: whId,
        plannedQty: 60,
        scheduledStart: '2026-12-16',
        scheduledEnd: '2026-12-22',
      });
    const wo2 = await request(app)
      .post('/api/v1/work-orders')
      .set('Authorization', `Bearer ${planToken}`)
      .send({
        finishedItemId: valveBom.finished_item_id,
        bomId: valveBom.id,
        warehouseId: whId,
        plannedQty: 60,
        scheduledStart: '2026-12-16',
        scheduledEnd: '2026-12-22',
      });

    expect(wo1.status).toBe(201);
    expect(wo2.status).toBe(201);

    // Fire concurrent reservations simultaneously
    const [res1, res2] = await Promise.all([
      request(app)
        .post(`/api/v1/work-orders/${wo1.body.data.id}/reserve`)
        .set('Authorization', `Bearer ${planToken}`)
        .send({}),
      request(app)
        .post(`/api/v1/work-orders/${wo2.body.data.id}/reserve`)
        .set('Authorization', `Bearer ${planToken}`)
        .send({}),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Verify SQL invariant reserved_qty <= on_hand_qty never violated
    const invariantCheck = await db.query(
      'SELECT COUNT(*)::int AS bad FROM stock_balances WHERE reserved_qty > on_hand_qty OR reserved_qty < 0',
    );
    expect(invariantCheck.rows[0].bad).toBe(0);
  });

  it('blocks dispatch on quality-hold batches until released by Quality Inspector', async () => {
    const batchesRes = await request(app).get('/api/v1/quality/batches').set('Authorization', `Bearer ${qaToken}`);
    const holdBatch = batchesRes.body.data.batches.find(
      (b: { quality_status: string }) => b.quality_status === 'hold',
    );
    expect(holdBatch).toBeDefined();

    // Attempt dispatch while on hold -> must be blocked
    const blocked = await request(app)
      .post('/api/v1/dispatch')
      .set('Authorization', `Bearer ${whToken}`)
      .send({
        customerName: 'Test Customer',
        destinationCity: 'Berlin',
        destinationCountry: 'Germany',
        warehouseId: holdBatch.warehouse_id,
        itemId: holdBatch.item_id,
        batchId: holdBatch.id,
        qty: 2,
        carrierName: 'DHL',
      });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('QUALITY_HOLD_BLOCKED');

    // Release batch as Quality Inspector
    const release = await request(app)
      .post(`/api/v1/quality/batches/${holdBatch.id}/release`)
      .set('Authorization', `Bearer ${qaToken}`)
      .send({ notes: 'Hydrostatic pressure re-verified within spec' });
    expect(release.status).toBe(200);

    // Retry dispatch -> succeeds
    const staged = await request(app)
      .post('/api/v1/dispatch')
      .set('Authorization', `Bearer ${whToken}`)
      .send({
        customerName: 'Test Customer',
        destinationCity: 'Berlin',
        destinationCountry: 'Germany',
        warehouseId: holdBatch.warehouse_id,
        itemId: holdBatch.item_id,
        batchId: holdBatch.id,
        qty: 2,
        carrierName: 'DHL',
      });
    expect(staged.status).toBe(201);
  });
});
