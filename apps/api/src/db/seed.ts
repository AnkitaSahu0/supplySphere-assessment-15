import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { v4 as uuidv4 } from 'uuid';
import { db, withTransaction } from './client.js';
import { runMigrations } from './migrate.js';

const IDS = {
  whNorth: '11111111-1111-4111-8111-111111111101',
  whSouth: '11111111-1111-4111-8111-111111111102',
  binA1: '22222222-2222-4222-8222-222222222201',
  binA2: '22222222-2222-4222-8222-222222222202',
  binFG1: '22222222-2222-4222-8222-222222222203',
  binSouth1: '22222222-2222-4222-8222-222222222204',
  supApex: '33333333-3333-4333-8333-333333333301',
  supVanguard: '33333333-3333-4333-8333-333333333302',
  supHelios: '33333333-3333-4333-8333-333333333303',
  userProc: '44444444-4444-4444-8444-444444444401',
  userSup: '44444444-4444-4444-8444-444444444402',
  userWh: '44444444-4444-4444-8444-444444444403',
  userPlan: '44444444-4444-4444-8444-444444444404',
  userQa: '44444444-4444-4444-8444-444444444405',
  userFin: '44444444-4444-4444-8444-444444444406',
  itemSteel: '55555555-5555-4555-8555-555555555501',
  itemCopper: '55555555-5555-4555-8555-555555555502',
  itemBearing: '55555555-5555-4555-8555-555555555503',
  itemSensor: '55555555-5555-4555-8555-555555555504',
  itemCoolant: '55555555-5555-4555-8555-555555555505',
  itemMotor: '55555555-5555-4555-8555-555555555506',
  itemValve: '55555555-5555-4555-8555-555555555507',
  po1: '66666666-6666-4666-8666-666666666601',
  po2: '66666666-6666-4666-8666-666666666602',
  po3: '66666666-6666-4666-8666-666666666603',
  poLine1: '66666666-6666-4666-8666-666666666701',
  poLine2: '66666666-6666-4666-8666-666666666702',
  poLine3: '66666666-6666-4666-8666-666666666703',
  poLine4: '66666666-6666-4666-8666-666666666704',
  grn1: '77777777-7777-4777-8777-777777777701',
  batchSteel: '88888888-8888-4888-8888-888888888801',
  batchCopper: '88888888-8888-4888-8888-888888888802',
  batchBearing: '88888888-8888-4888-8888-888888888803',
  batchSensor: '88888888-8888-4888-8888-888888888804',
  batchMotorFg: '88888888-8888-4888-8888-888888888805',
  batchValveHold: '88888888-8888-4888-8888-888888888806',
  bomMotor: '99999999-9999-4999-8999-999999999901',
  bomValve: '99999999-9999-4999-8999-999999999902',
  wo1: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
  wo2: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
};

export async function seedDatabase(): Promise<void> {
  await runMigrations();

  const existing = await db.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users');
  if (Number(existing.rows[0]?.count ?? 0) > 0) {
    return;
  }

  const passwords = {
    procurement: await bcrypt.hash('SupplyProc#2026!', 10),
    supplier: await bcrypt.hash('ApexSupply#2026!', 10),
    warehouse: await bcrypt.hash('WareOps#2026!', 10),
    planner: await bcrypt.hash('PlanFlow#2026!', 10),
    quality: await bcrypt.hash('QualCheck#2026!', 10),
    finance: await bcrypt.hash('FinAudit#2026!', 10),
  };

  await withTransaction(async (tx) => {
    // Warehouses
    await tx.query(
      `INSERT INTO warehouses (id, code, name, plant_code, city, country, capacity_units) VALUES
       ($1, 'WH-NORTH-01', 'North Plant Primary Hub', 'PLT-NORTH', 'Detroit', 'United States', 25000),
       ($2, 'WH-SOUTH-02', 'South Assembly Depot', 'PLT-SOUTH', 'Austin', 'United States', 18000)`,
      [IDS.whNorth, IDS.whSouth],
    );

    // Bins
    await tx.query(
      `INSERT INTO bins (id, warehouse_id, code, zone, bin_type, max_capacity, current_occupancy) VALUES
       ($1, $5, 'A-01-R1', 'Raw Metals', 'pallet_rack', 4000, 1250),
       ($2, $5, 'B-04-C2', 'Components', 'shelving', 2500, 820),
       ($3, $5, 'FG-09-S1', 'Finished Goods', 'staging', 3000, 340),
       ($4, $6, 'S-02-R1', 'South Buffer', 'pallet_rack', 3500, 500)`,
      [IDS.binA1, IDS.binA2, IDS.binFG1, IDS.binSouth1, IDS.whNorth, IDS.whSouth],
    );

    // Suppliers
    await tx.query(
      `INSERT INTO suppliers (id, code, name, contact_name, contact_email, phone, lead_time_days, rating, on_time_rate, quality_score, api_endpoint) VALUES
       ($1, 'SUP-APX-01', 'Apex Precision Metals', 'Elena Rostova', 'orders@apexmetals.io', '+1-313-555-0142', 5, 4.82, 96.40, 98.50, '/api/v1/integrations/supplier-mock'),
       ($2, 'SUP-VAN-02', 'Vanguard Electro Components', 'Marcus Vance', 'fulfillment@vanguard-ec.io', '+1-512-555-0198', 8, 4.55, 91.20, 95.80, '/api/v1/integrations/supplier-mock'),
       ($3, 'SUP-HEL-03', 'Helios Industrial Fluids', 'Priya Nair', 'dispatch@heliosfluids.io', '+1-713-555-0177', 4, 4.70, 94.50, 99.10, '/api/v1/integrations/supplier-mock')`,
      [IDS.supApex, IDS.supVanguard, IDS.supHelios],
    );

    // 6 Role Users (No demo accounts — real RBAC accounts matching PDF roles)
    await tx.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, plant_code, warehouse_id, department, approval_limit, supplier_id) VALUES
       ($1, 'procurement@supplysphere.io', $7, 'Clara Hendricks', 'procurement_officer', 'PLT-NORTH', $13, 'procurement', 25000, NULL),
       ($2, 'supplier@apexmetals.io', $8, 'Elena Rostova', 'supplier', 'PLT-NORTH', NULL, 'external_supplier', 0, $14),
       ($3, 'warehouse@supplysphere.io', $9, 'Devon Brooks', 'warehouse_operator', 'PLT-NORTH', $13, 'warehouse', 5000, NULL),
       ($4, 'planner@supplysphere.io', $10, 'Soren Lindqvist', 'production_planner', 'PLT-NORTH', $13, 'production', 15000, NULL),
       ($5, 'quality@supplysphere.io', $11, 'Nadia Al-Mansoor', 'quality_inspector', 'PLT-NORTH', $13, 'quality', 10000, NULL),
       ($6, 'finance@supplysphere.io', $12, 'Julian Mercer', 'finance_officer', 'ALL', NULL, 'finance', 500000, NULL)`,
      [
        IDS.userProc,
        IDS.userSup,
        IDS.userWh,
        IDS.userPlan,
        IDS.userQa,
        IDS.userFin,
        passwords.procurement,
        passwords.supplier,
        passwords.warehouse,
        passwords.planner,
        passwords.quality,
        passwords.finance,
        IDS.whNorth,
        IDS.supApex,
      ],
    );

    // Units
    await tx.query(
      `INSERT INTO units (code, name, category, base_unit_code, conversion_factor) VALUES
       ('KG', 'Kilogram', 'weight', 'KG', 1),
       ('G', 'Gram', 'weight', 'KG', 0.001),
       ('TON', 'Metric Ton', 'weight', 'KG', 1000),
       ('L', 'Liter', 'volume', 'L', 1),
       ('ML', 'Milliliter', 'volume', 'L', 0.001),
       ('PCS', 'Pieces', 'count', 'PCS', 1),
       ('BOX', 'Carton Box (10 pcs)', 'count', 'PCS', 10),
       ('M', 'Meter', 'length', 'M', 1)`,
    );

    // Items
    await tx.query(
      `INSERT INTO items (id, sku, name, description, item_type, category, base_unit_code, reorder_point, safety_stock, standard_cost, lead_time_days, barcode) VALUES
       ($1, 'RM-STL-4140', '4140 Alloy Steel Bar', 'High-tensile chromium-molybdenum steel stock', 'raw_material', 'Metals', 'KG', 500, 200, 14.50, 5, 'SS-8901001'),
       ($2, 'RM-COP-C110', 'C110 Electrolytic Copper Winding', 'High-conductivity copper coil for stator windings', 'raw_material', 'Conductors', 'KG', 250, 100, 28.00, 6, 'SS-8901002'),
       ($3, 'RM-BRG-6205', '6205-2RS Sealed Ball Bearing', 'Precision deep-groove sealed rotor bearing', 'raw_material', 'Mechanical', 'PCS', 300, 120, 9.25, 7, 'SS-8901003'),
       ($4, 'RM-SNS-TH4', 'Industrial Thermal Sensor Probe', 'PT1000 embedded stator temperature probe', 'raw_material', 'Electronics', 'PCS', 180, 60, 22.00, 8, 'SS-8901004'),
       ($5, 'RM-CLN-SYN', 'Synthetic Cutting Fluid', 'Biodegradable CNC machining coolant', 'consumable', 'Fluids', 'L', 150, 50, 8.40, 4, 'SS-8901005'),
       ($6, 'FG-MTR-5KW', '5kW Brushless Servo Drive Motor', 'Flagship industrial CNC spindle drive motor', 'finished_good', 'Actuators', 'PCS', 40, 15, 460.00, 10, 'SS-8902001'),
       ($7, 'FG-VLV-HP9', 'HP9 Hydraulic Control Manifold', 'High-pressure proportional manifold assembly', 'finished_good', 'Hydraulics', 'PCS', 35, 12, 310.00, 9, 'SS-8902002')`,
      [
        IDS.itemSteel,
        IDS.itemCopper,
        IDS.itemBearing,
        IDS.itemSensor,
        IDS.itemCoolant,
        IDS.itemMotor,
        IDS.itemValve,
      ],
    );

    // Purchase Orders
    await tx.query(
      `INSERT INTO purchase_orders (id, po_number, supplier_id, plant_code, warehouse_id, status, total_amount, expected_date, approved_by, approved_at, supplier_acknowledged_at, notes, created_by) VALUES
       ($1, 'PO-2026-1001', $4, 'PLT-NORTH', $6, 'received', 14250.00, '2026-12-05', $7, NOW() - INTERVAL '12 days', NOW() - INTERVAL '11 days', 'Q4 steel and copper replenishment', $8),
       ($2, 'PO-2026-1002', $4, 'PLT-NORTH', $6, 'sent', 9250.00, '2026-12-22', $7, NOW() - INTERVAL '2 days', NULL, 'Urgent bearing & steel restock for Line B', $8),
       ($3, 'PO-2026-1003', $5, 'PLT-NORTH', $6, 'pending_approval', 31200.00, '2026-12-28', NULL, NULL, NULL, 'High-value sensor allocation (requires Finance approval)', $8)`,
      [
        IDS.po1,
        IDS.po2,
        IDS.po3,
        IDS.supApex,
        IDS.supVanguard,
        IDS.whNorth,
        IDS.userFin,
        IDS.userProc,
      ],
    );

    await tx.query(
      `INSERT INTO purchase_lines (id, po_id, line_number, item_id, ordered_qty, received_qty, unit_code, unit_price, line_total, expected_date) VALUES
       ($1, $5, 1, $8, 600, 600, 'KG', 14.50, 8700.00, '2026-12-05'),
       ($2, $5, 2, $9, 200, 200, 'KG', 27.75, 5550.00, '2026-12-05'),
       ($3, $6, 1, $10, 1000, 0, 'PCS', 9.25, 9250.00, '2026-12-22'),
       ($4, $7, 1, $11, 1400, 0, 'PCS', 22.2857, 31200.00, '2026-12-28')`,
      [
        IDS.poLine1,
        IDS.poLine2,
        IDS.poLine3,
        IDS.poLine4,
        IDS.po1,
        IDS.po2,
        IDS.po3,
        IDS.itemSteel,
        IDS.itemCopper,
        IDS.itemBearing,
        IDS.itemSensor,
      ],
    );

    // Goods Receipt for PO-1001
    await tx.query(
      `INSERT INTO goods_receipts (id, grn_number, po_id, warehouse_id, received_by, idempotency_key, carrier_ref, status, notes, received_at) VALUES
       ($1, 'GRN-2026-5001', $2, $3, $4, 'seed-grn-po-1001', 'FEDEX-FR-88321', 'completed', 'Verified weight and mill test certs', NOW() - INTERVAL '9 days')`,
      [IDS.grn1, IDS.po1, IDS.whNorth, IDS.userWh],
    );

    // Batches
    await tx.query(
      `INSERT INTO batches (id, batch_number, item_id, warehouse_id, bin_id, source_type, source_ref_id, qty_initial, qty_available, qty_reserved, quality_status, manufactured_at) VALUES
       ($1, 'LOT-STL-2612A', $7, $13, $14, 'purchase', $17, 800, 800, 60, 'passed', NOW() - INTERVAL '18 days'),
       ($2, 'LOT-COP-2612B', $8, $13, $14, 'purchase', $17, 320, 320, 25, 'passed', NOW() - INTERVAL '14 days'),
       ($3, 'LOT-BRG-2612C', $9, $13, $15, 'purchase', NULL, 420, 420, 40, 'passed', NOW() - INTERVAL '35 days'),
       ($4, 'LOT-SNS-2612D', $10, $13, $15, 'purchase', NULL, 95, 95, 0, 'passed', NOW() - INTERVAL '48 days'),
       ($5, 'FG-MTR-2612-01', $11, $13, $16, 'production', $18, 28, 28, 0, 'passed', NOW() - INTERVAL '4 days'),
       ($6, 'FG-VLV-2612-02', $12, $13, $16, 'production', NULL, 14, 14, 0, 'hold', NOW() - INTERVAL '2 days')`,
      [
        IDS.batchSteel,
        IDS.batchCopper,
        IDS.batchBearing,
        IDS.batchSensor,
        IDS.batchMotorFg,
        IDS.batchValveHold,
        IDS.itemSteel,
        IDS.itemCopper,
        IDS.itemBearing,
        IDS.itemSensor,
        IDS.itemMotor,
        IDS.itemValve,
        IDS.whNorth,
        IDS.binA1,
        IDS.binA2,
        IDS.binFG1,
        IDS.grn1,
        IDS.wo1,
      ],
    );

    await tx.query(
      `INSERT INTO goods_receipt_lines (id, grn_id, po_line_id, item_id, bin_id, batch_id, qty_received, unit_code, base_qty_received) VALUES
       ($1, $3, $4, $6, $8, $9, 600, 'KG', 600),
       ($2, $3, $5, $7, $8, $10, 200, 'KG', 200)`,
      [
        uuidv4(),
        uuidv4(),
        IDS.grn1,
        IDS.poLine1,
        IDS.poLine2,
        IDS.itemSteel,
        IDS.itemCopper,
        IDS.binA1,
        IDS.batchSteel,
        IDS.batchCopper,
      ],
    );

    // Stock Balances (enforcing reserved_qty <= on_hand_qty)
    await tx.query(
      `INSERT INTO stock_balances (id, item_id, warehouse_id, bin_id, on_hand_qty, reserved_qty) VALUES
       ($1, $7, $13, $14, 800, 60),
       ($2, $8, $13, $14, 320, 25),
       ($3, $9, $13, $15, 420, 40),
       ($4, $10, $13, $15, 95, 0),
       ($5, $11, $13, $16, 28, 0),
       ($6, $12, $13, $16, 14, 0)`,
      [
        uuidv4(),
        uuidv4(),
        uuidv4(),
        uuidv4(),
        uuidv4(),
        uuidv4(),
        IDS.itemSteel,
        IDS.itemCopper,
        IDS.itemBearing,
        IDS.itemSensor,
        IDS.itemMotor,
        IDS.itemValve,
        IDS.whNorth,
        IDS.binA1,
        IDS.binA2,
        IDS.binFG1,
      ],
    );

    // Initial Stock Ledger Entries
    await tx.query(
      `INSERT INTO stock_ledger (id, item_id, warehouse_id, bin_id, batch_id, movement_type, delta_on_hand, delta_reserved, balance_after, reference_type, reference_id, reason, actor_id, idempotency_key) VALUES
       ($1, $5, $9, $10, $13, 'receipt', 800, 0, 800, 'goods_receipt', 'GRN-2026-5001', 'Initial alloy steel receipt', $17, 'seed-led-1'),
       ($2, $6, $9, $10, $14, 'receipt', 320, 0, 320, 'goods_receipt', 'GRN-2026-5001', 'Electrolytic copper receipt', $17, 'seed-led-2'),
       ($3, $7, $9, $11, $15, 'receipt', 420, 0, 420, 'goods_receipt', 'GRN-2026-4988', 'Sealed ball bearing stock', $17, 'seed-led-3'),
       ($4, $8, $9, $12, $16, 'production_output', 28, 0, 28, 'work_order', 'WO-2026-3001', 'Completed motor production batch', $17, 'seed-led-4')`,
      [
        uuidv4(),
        uuidv4(),
        uuidv4(),
        uuidv4(),
        IDS.itemSteel,
        IDS.itemCopper,
        IDS.itemBearing,
        IDS.itemMotor,
        IDS.whNorth,
        IDS.binA1,
        IDS.binA2,
        IDS.binFG1,
        IDS.batchSteel,
        IDS.batchCopper,
        IDS.batchBearing,
        IDS.batchMotorFg,
        IDS.userWh,
      ],
    );

    // BOMs
    await tx.query(
      `INSERT INTO bom_headers (id, bom_code, finished_item_id, version, status, output_qty, output_unit_code, notes, created_by) VALUES
       ($1, 'BOM-MTR-5KW', $3, 2, 'active', 1, 'PCS', 'Rev 2: Upgraded high-temp stator probe and dual 6205 bearings', $5),
       ($2, 'BOM-VLV-HP9', $4, 1, 'active', 1, 'PCS', 'Standard high-pressure hydraulic manifold assembly', $5)`,
      [IDS.bomMotor, IDS.bomValve, IDS.itemMotor, IDS.itemValve, IDS.userPlan],
    );

    await tx.query(
      `INSERT INTO bom_lines (id, bom_id, component_item_id, qty_per_output, unit_code, scrap_pct, sequence_no) VALUES
       ($1, $6, $8, 12.5, 'KG', 4.0, 1),
       ($2, $6, $9, 4.2, 'KG', 2.0, 2),
       ($3, $6, $10, 2, 'PCS', 0.0, 3),
       ($4, $6, $11, 1, 'PCS', 1.0, 4),
       ($5, $7, $8, 8.0, 'KG', 3.0, 1)`,
      [
        uuidv4(),
        uuidv4(),
        uuidv4(),
        uuidv4(),
        uuidv4(),
        IDS.bomMotor,
        IDS.bomValve,
        IDS.itemSteel,
        IDS.itemCopper,
        IDS.itemBearing,
        IDS.itemSensor,
      ],
    );

    // Work Orders
    await tx.query(
      `INSERT INTO work_orders (id, wo_number, finished_item_id, bom_id, warehouse_id, plant_code, planned_qty, produced_qty, status, priority, scheduled_start, scheduled_end, actual_start, actual_end, output_batch_id, created_by) VALUES
       ($1, 'WO-2026-3001', $3, $5, $7, 'PLT-NORTH', 28, 28, 'completed', 1, '2026-12-01', '2026-12-10', NOW() - INTERVAL '10 days', NOW() - INTERVAL '4 days', $8, $9),
       ($2, 'WO-2026-3002', $4, $6, $7, 'PLT-NORTH', 20, 0, 'released', 1, '2026-12-14', '2026-12-20', NOW() - INTERVAL '1 day', NULL, NULL, $9)`,
      [
        IDS.wo1,
        IDS.wo2,
        IDS.itemMotor,
        IDS.itemValve,
        IDS.bomMotor,
        IDS.bomValve,
        IDS.whNorth,
        IDS.batchMotorFg,
        IDS.userPlan,
      ],
    );

    // Quality Inspections
    await tx.query(
      `INSERT INTO quality_inspections (id, inspection_number, batch_id, item_id, inspector_id, inspection_type, result, defect_count, sample_size, measurements_json, notes, inspected_at, released_by, released_at) VALUES
       ($1, 'QA-2026-7001', $3, $5, $7, 'final', 'passed', 0, 10, '{"torqueNm": 42.4, "insulationMohm": 520}', 'All 10 sampled drives passed thermal and load burn-in', NOW() - INTERVAL '3 days', $7, NOW() - INTERVAL '3 days'),
       ($2, 'QA-2026-7002', $4, $6, $7, 'final', 'hold', 2, 14, '{"pressureBar": 310, "leakRateMlMin": 1.8}', 'Micro-seepage detected on port 3; hold pending rework verification', NOW() - INTERVAL '1 day', NULL, NULL)`,
      [
        uuidv4(),
        uuidv4(),
        IDS.batchMotorFg,
        IDS.batchValveHold,
        IDS.itemMotor,
        IDS.itemValve,
        IDS.userQa,
      ],
    );

    // Dispatches
    await tx.query(
      `INSERT INTO dispatches (id, dispatch_number, customer_name, destination_city, destination_country, warehouse_id, item_id, batch_id, qty, unit_code, carrier_name, tracking_number, status, qa_verified, idempotency_key, dispatched_by, dispatched_at) VALUES
       ($1, 'DSP-2026-9001', 'Kestrel Automation GmbH', 'Stuttgart', 'Germany', $3, $4, $5, 10, 'PCS', 'DHL Global Forwarding', 'DHL-SS-7719204', 'dispatched', TRUE, 'seed-dsp-1', $6, NOW() - INTERVAL '2 days'),
       ($2, 'DSP-2026-9002', 'Nordic Robotics AB', 'Gothenburg', 'Sweden', $3, $4, $5, 8, 'PCS', 'Maersk Air Cargo', 'MSK-SS-8821049', 'ready', TRUE, 'seed-dsp-2', NULL, NULL)`,
      [
        uuidv4(),
        uuidv4(),
        IDS.whNorth,
        IDS.itemMotor,
        IDS.batchMotorFg,
        IDS.userWh,
      ],
    );

    // Downtime Logs
    await tx.query(
      `INSERT INTO downtime_logs (id, plant_code, line_name, reason_category, duration_minutes, impact_units, started_at, resolved_at, notes) VALUES
       ($1, 'PLT-NORTH', 'CNC-CELL-02', 'Tooling Changeover', 45, 6, NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days' + INTERVAL '45 minutes', 'Scheduled spindle collet swap'),
       ($2, 'PLT-NORTH', 'ASSY-LINE-B', 'Sensor Calibration', 30, 4, NOW() - INTERVAL '2 days', NOW() - INTERVAL '2 days' + INTERVAL '30 minutes', 'Torque transducer zero-drift recalibration')`,
      [uuidv4(), uuidv4()],
    );

    // Incidents
    await tx.query(
      `INSERT INTO incidents (id, incident_code, incident_type, severity, status, title, description, root_cause, resolution_notes, affected_entity_type, affected_entity_id, created_by) VALUES
       ($1, 'INC-2026-001', 'quality_hold', 'high', 'investigating', 'HP9 Manifold Batch Pressure Seepage', 'Batch FG-VLV-2612-02 placed on automatic QA hold after hydrostatic test variance.', 'O-ring seat chamfer tolerance drift on CNC-CELL-02', 'Batch blocked from dispatch; CNC fixture inspection underway.', 'batch', $2, $3)`,
      [uuidv4(), IDS.batchValveHold, IDS.userQa],
    );

    // Audit Log
    await tx.query(
      `INSERT INTO audit_logs (id, actor_id, actor_email, actor_role, action, entity_type, entity_id, plant_code, reason, request_id) VALUES
       ($1, $2, 'finance@supplysphere.io', 'finance_officer', 'po.approved', 'purchase_order', 'PO-2026-1001', 'PLT-NORTH', 'Approved Q4 steel & copper replenishment', 'req-seed-01'),
       ($3, $4, 'quality@supplysphere.io', 'quality_inspector', 'batch.quality_hold', 'batch', 'FG-VLV-2612-02', 'PLT-NORTH', 'Hydrostatic leak threshold exceeded', 'req-seed-02')`,
      [uuidv4(), IDS.userFin, uuidv4(), IDS.userQa],
    );
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  seedDatabase()
    .then(() => {
      console.log('[db] Seed completed successfully');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[db] Seed failed:', err);
      process.exit(1);
    });
}
