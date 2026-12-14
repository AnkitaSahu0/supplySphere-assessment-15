-- SupplySphere PostgreSQL Schema (Migration 001)
-- Enforces referential integrity, non-negative stock invariants,
-- idempotent receipts/reservations, and full batch traceability.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS warehouses (
  id UUID PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  plant_code VARCHAR(32) NOT NULL,
  city VARCHAR(80) NOT NULL,
  country VARCHAR(80) NOT NULL,
  capacity_units NUMERIC(14, 2) NOT NULL DEFAULT 10000,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bins (
  id UUID PRIMARY KEY,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  code VARCHAR(32) NOT NULL,
  zone VARCHAR(40) NOT NULL,
  bin_type VARCHAR(40) NOT NULL DEFAULT 'standard',
  max_capacity NUMERIC(14, 2) NOT NULL DEFAULT 1000,
  current_occupancy NUMERIC(14, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(warehouse_id, code),
  CHECK (max_capacity >= 0),
  CHECK (current_occupancy >= 0)
);

CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  name VARCHAR(160) NOT NULL,
  contact_name VARCHAR(120) NOT NULL,
  contact_email VARCHAR(160) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  lead_time_days INTEGER NOT NULL DEFAULT 7,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.50,
  on_time_rate NUMERIC(5, 2) NOT NULL DEFAULT 95.00,
  quality_score NUMERIC(5, 2) NOT NULL DEFAULT 97.00,
  api_endpoint VARCHAR(255),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (lead_time_days >= 0)
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role VARCHAR(40) NOT NULL,
  plant_code VARCHAR(32) NOT NULL DEFAULT 'PLT-NORTH',
  warehouse_id UUID REFERENCES warehouses(id),
  department VARCHAR(64) NOT NULL DEFAULT 'operations',
  approval_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  supplier_id UUID REFERENCES suppliers(id),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (role IN (
    'procurement_officer',
    'supplier',
    'warehouse_operator',
    'production_planner',
    'quality_inspector',
    'finance_officer'
  ))
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS units (
  code VARCHAR(16) PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  category VARCHAR(32) NOT NULL,
  base_unit_code VARCHAR(16) NOT NULL,
  conversion_factor NUMERIC(16, 6) NOT NULL DEFAULT 1,
  CHECK (conversion_factor > 0)
);

CREATE TABLE IF NOT EXISTS items (
  id UUID PRIMARY KEY,
  sku VARCHAR(48) UNIQUE NOT NULL,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  item_type VARCHAR(32) NOT NULL,
  category VARCHAR(64) NOT NULL,
  base_unit_code VARCHAR(16) NOT NULL REFERENCES units(code),
  reorder_point NUMERIC(14, 4) NOT NULL DEFAULT 0,
  safety_stock NUMERIC(14, 4) NOT NULL DEFAULT 0,
  standard_cost NUMERIC(14, 4) NOT NULL DEFAULT 0,
  lead_time_days INTEGER NOT NULL DEFAULT 5,
  barcode VARCHAR(64) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (item_type IN ('raw_material', 'semi_finished', 'finished_good', 'consumable')),
  CHECK (reorder_point >= 0),
  CHECK (safety_stock >= 0),
  CHECK (standard_cost >= 0)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id UUID PRIMARY KEY,
  po_number VARCHAR(40) UNIQUE NOT NULL,
  supplier_id UUID NOT NULL REFERENCES suppliers(id),
  plant_code VARCHAR(32) NOT NULL,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  expected_date DATE NOT NULL,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  supplier_acknowledged_at TIMESTAMPTZ,
  supplier_asn_ref VARCHAR(80),
  notes TEXT NOT NULL DEFAULT '',
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (status IN ('draft', 'pending_approval', 'approved', 'sent', 'partially_received', 'received', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS purchase_lines (
  id UUID PRIMARY KEY,
  po_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  line_number INTEGER NOT NULL,
  item_id UUID NOT NULL REFERENCES items(id),
  ordered_qty NUMERIC(14, 4) NOT NULL,
  received_qty NUMERIC(14, 4) NOT NULL DEFAULT 0,
  unit_code VARCHAR(16) NOT NULL REFERENCES units(code),
  unit_price NUMERIC(14, 4) NOT NULL,
  line_total NUMERIC(14, 2) NOT NULL,
  expected_date DATE,
  UNIQUE(po_id, line_number),
  CHECK (ordered_qty > 0),
  CHECK (received_qty >= 0)
);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id UUID PRIMARY KEY,
  grn_number VARCHAR(40) UNIQUE NOT NULL,
  po_id UUID NOT NULL REFERENCES purchase_orders(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  received_by UUID NOT NULL REFERENCES users(id),
  idempotency_key VARCHAR(120) UNIQUE NOT NULL,
  carrier_ref VARCHAR(80) NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'completed',
  notes TEXT NOT NULL DEFAULT '',
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS batches (
  id UUID PRIMARY KEY,
  batch_number VARCHAR(48) UNIQUE NOT NULL,
  item_id UUID NOT NULL REFERENCES items(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  bin_id UUID REFERENCES bins(id),
  source_type VARCHAR(24) NOT NULL,
  source_ref_id UUID,
  qty_initial NUMERIC(14, 4) NOT NULL,
  qty_available NUMERIC(14, 4) NOT NULL,
  qty_reserved NUMERIC(14, 4) NOT NULL DEFAULT 0,
  quality_status VARCHAR(24) NOT NULL DEFAULT 'pending',
  manufactured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (source_type IN ('purchase', 'production')),
  CHECK (quality_status IN ('pending', 'passed', 'hold', 'rejected')),
  CHECK (qty_initial >= 0),
  CHECK (qty_available >= 0),
  CHECK (qty_reserved >= 0)
);

CREATE TABLE IF NOT EXISTS goods_receipt_lines (
  id UUID PRIMARY KEY,
  grn_id UUID NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  po_line_id UUID NOT NULL REFERENCES purchase_lines(id),
  item_id UUID NOT NULL REFERENCES items(id),
  bin_id UUID NOT NULL REFERENCES bins(id),
  batch_id UUID NOT NULL REFERENCES batches(id),
  qty_received NUMERIC(14, 4) NOT NULL,
  unit_code VARCHAR(16) NOT NULL REFERENCES units(code),
  base_qty_received NUMERIC(14, 4) NOT NULL,
  CHECK (qty_received > 0),
  CHECK (base_qty_received > 0)
);

CREATE TABLE IF NOT EXISTS stock_balances (
  id UUID PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES items(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  bin_id UUID NOT NULL REFERENCES bins(id),
  on_hand_qty NUMERIC(14, 4) NOT NULL DEFAULT 0,
  reserved_qty NUMERIC(14, 4) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(item_id, warehouse_id, bin_id),
  CHECK (on_hand_qty >= 0),
  CHECK (reserved_qty >= 0),
  CHECK (reserved_qty <= on_hand_qty)
);

CREATE TABLE IF NOT EXISTS stock_ledger (
  id UUID PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES items(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  bin_id UUID NOT NULL REFERENCES bins(id),
  batch_id UUID REFERENCES batches(id),
  movement_type VARCHAR(32) NOT NULL,
  delta_on_hand NUMERIC(14, 4) NOT NULL DEFAULT 0,
  delta_reserved NUMERIC(14, 4) NOT NULL DEFAULT 0,
  balance_after NUMERIC(14, 4) NOT NULL,
  reference_type VARCHAR(40) NOT NULL,
  reference_id VARCHAR(64) NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  actor_id UUID NOT NULL REFERENCES users(id),
  idempotency_key VARCHAR(120) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (movement_type IN (
    'receipt',
    'reservation',
    'release_reservation',
    'issue',
    'production_output',
    'adjustment',
    'dispatch'
  ))
);

CREATE TABLE IF NOT EXISTS bom_headers (
  id UUID PRIMARY KEY,
  bom_code VARCHAR(48) NOT NULL,
  finished_item_id UUID NOT NULL REFERENCES items(id),
  version INTEGER NOT NULL DEFAULT 1,
  status VARCHAR(24) NOT NULL DEFAULT 'active',
  output_qty NUMERIC(14, 4) NOT NULL DEFAULT 1,
  output_unit_code VARCHAR(16) NOT NULL REFERENCES units(code),
  notes TEXT NOT NULL DEFAULT '',
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(bom_code, version),
  CHECK (status IN ('draft', 'active', 'archived')),
  CHECK (output_qty > 0)
);

CREATE TABLE IF NOT EXISTS bom_lines (
  id UUID PRIMARY KEY,
  bom_id UUID NOT NULL REFERENCES bom_headers(id) ON DELETE CASCADE,
  component_item_id UUID NOT NULL REFERENCES items(id),
  qty_per_output NUMERIC(14, 4) NOT NULL,
  unit_code VARCHAR(16) NOT NULL REFERENCES units(code),
  scrap_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  sequence_no INTEGER NOT NULL DEFAULT 1,
  CHECK (qty_per_output > 0),
  CHECK (scrap_pct >= 0 AND scrap_pct < 100)
);

CREATE TABLE IF NOT EXISTS work_orders (
  id UUID PRIMARY KEY,
  wo_number VARCHAR(40) UNIQUE NOT NULL,
  finished_item_id UUID NOT NULL REFERENCES items(id),
  bom_id UUID NOT NULL REFERENCES bom_headers(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  plant_code VARCHAR(32) NOT NULL,
  planned_qty NUMERIC(14, 4) NOT NULL,
  produced_qty NUMERIC(14, 4) NOT NULL DEFAULT 0,
  scrap_qty NUMERIC(14, 4) NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'planned',
  priority INTEGER NOT NULL DEFAULT 2,
  scheduled_start DATE NOT NULL,
  scheduled_end DATE NOT NULL,
  actual_start TIMESTAMPTZ,
  actual_end TIMESTAMPTZ,
  output_batch_id UUID REFERENCES batches(id),
  failure_reason TEXT NOT NULL DEFAULT '',
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (planned_qty > 0),
  CHECK (produced_qty >= 0),
  CHECK (status IN ('planned', 'validated', 'reserved', 'released', 'in_progress', 'completed', 'failed', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS material_reservations (
  id UUID PRIMARY KEY,
  work_order_id UUID NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES items(id),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  bin_id UUID NOT NULL REFERENCES bins(id),
  batch_id UUID REFERENCES batches(id),
  reserved_qty NUMERIC(14, 4) NOT NULL,
  issued_qty NUMERIC(14, 4) NOT NULL DEFAULT 0,
  status VARCHAR(24) NOT NULL DEFAULT 'active',
  idempotency_key VARCHAR(120) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (reserved_qty > 0),
  CHECK (issued_qty >= 0),
  CHECK (issued_qty <= reserved_qty),
  CHECK (status IN ('active', 'partially_issued', 'issued', 'released'))
);

CREATE TABLE IF NOT EXISTS batch_genealogy (
  id UUID PRIMARY KEY,
  parent_batch_id UUID NOT NULL REFERENCES batches(id),
  child_batch_id UUID NOT NULL REFERENCES batches(id),
  work_order_id UUID NOT NULL REFERENCES work_orders(id),
  consumed_qty NUMERIC(14, 4) NOT NULL,
  unit_code VARCHAR(16) NOT NULL REFERENCES units(code),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (consumed_qty > 0)
);

CREATE TABLE IF NOT EXISTS quality_inspections (
  id UUID PRIMARY KEY,
  inspection_number VARCHAR(40) UNIQUE NOT NULL,
  batch_id UUID NOT NULL REFERENCES batches(id),
  item_id UUID NOT NULL REFERENCES items(id),
  inspector_id UUID NOT NULL REFERENCES users(id),
  inspection_type VARCHAR(24) NOT NULL,
  result VARCHAR(24) NOT NULL DEFAULT 'pending',
  defect_count INTEGER NOT NULL DEFAULT 0,
  sample_size INTEGER NOT NULL DEFAULT 10,
  measurements_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_by UUID REFERENCES users(id),
  released_at TIMESTAMPTZ,
  CHECK (inspection_type IN ('incoming', 'in_process', 'final')),
  CHECK (result IN ('pending', 'passed', 'hold', 'failed'))
);

CREATE TABLE IF NOT EXISTS dispatches (
  id UUID PRIMARY KEY,
  dispatch_number VARCHAR(40) UNIQUE NOT NULL,
  customer_name VARCHAR(160) NOT NULL,
  destination_city VARCHAR(80) NOT NULL,
  destination_country VARCHAR(80) NOT NULL,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id),
  item_id UUID NOT NULL REFERENCES items(id),
  batch_id UUID NOT NULL REFERENCES batches(id),
  qty NUMERIC(14, 4) NOT NULL,
  unit_code VARCHAR(16) NOT NULL REFERENCES units(code),
  carrier_name VARCHAR(80) NOT NULL,
  tracking_number VARCHAR(80) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'draft',
  qa_verified BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key VARCHAR(120) UNIQUE NOT NULL,
  dispatched_by UUID REFERENCES users(id),
  dispatched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (qty > 0),
  CHECK (status IN ('draft', 'ready', 'dispatched', 'delivered', 'blocked'))
);

CREATE TABLE IF NOT EXISTS downtime_logs (
  id UUID PRIMARY KEY,
  plant_code VARCHAR(32) NOT NULL,
  line_name VARCHAR(80) NOT NULL,
  reason_category VARCHAR(64) NOT NULL,
  duration_minutes INTEGER NOT NULL,
  impact_units NUMERIC(12, 2) NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT '',
  CHECK (duration_minutes >= 0)
);

CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY,
  incident_code VARCHAR(40) UNIQUE NOT NULL,
  incident_type VARCHAR(48) NOT NULL,
  severity VARCHAR(20) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open',
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  root_cause TEXT NOT NULL DEFAULT '',
  resolution_notes TEXT NOT NULL DEFAULT '',
  affected_entity_type VARCHAR(48) NOT NULL DEFAULT '',
  affected_entity_id VARCHAR(64) NOT NULL DEFAULT '',
  created_by UUID REFERENCES users(id),
  resolved_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  CHECK (status IN ('open', 'investigating', 'resolved'))
);

CREATE TABLE IF NOT EXISTS job_records (
  id UUID PRIMARY KEY,
  queue_name VARCHAR(64) NOT NULL,
  job_type VARCHAR(64) NOT NULL,
  idempotency_key VARCHAR(120) UNIQUE NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY,
  actor_id UUID REFERENCES users(id),
  actor_email VARCHAR(160) NOT NULL,
  actor_role VARCHAR(40) NOT NULL,
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(48) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  plant_code VARCHAR(32) NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  request_id VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_balances_item_wh ON stock_balances(item_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_item_created ON stock_ledger(item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_po_status_plant ON purchase_orders(status, plant_code);
CREATE INDEX IF NOT EXISTS idx_wo_status_plant ON work_orders(status, plant_code);
CREATE INDEX IF NOT EXISTS idx_batches_item_qa ON batches(item_id, quality_status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reservations_wo ON material_reservations(work_order_id);
