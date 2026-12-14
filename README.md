# SupplySphere — Manufacturing & Supply Chain Operations Platform

SupplySphere is an operations platform for manufacturers to manage suppliers, purchase orders, goods receipt, bin-level warehouses, inventory ledgers, versioned bills of materials (BOM), material requirement planning (MRP), production work orders, batch traceability, quality holds, and customer dispatch.

## Architecture Overview

```mermaid
flowchart LR
  Web["Next.js Operations UI (:3000)"] -->|REST + JWT| Api["Express Core API (:4000)"]
  Api -->|SQL Transactions| Pg[("PostgreSQL / Embedded PGlite")]
  Api -->|Cache & Idempotent Jobs| Redis[("Redis / Queue Fallback")]
  Api -->|HTTP + Internal Token| Py["FastAPI MRP & Analytics (:8000)"]
```

### Service Boundaries & Data Ownership
- **Express Core API (`apps/api`)**: Authoritative owner of authentication, RBAC/plant/warehouse/approval-limit policies, suppliers, purchase orders, goods receipts, stock balances, immutable stock ledger, BOMs, work orders, material reservations, quality inspections, dispatches, incidents, and audit logs.
- **Python Planning & Analytics Engine (`apps/python-service`)**: Stateless, bounded computation service for MRP explosions, reorder-point netting, demand-multiplier forecasting, capacity utilization, supplier performance ranking, inventory aging, production yield, fulfillment, and downtime analytics.
- **PostgreSQL (`apps/api/src/db/schema.sql`)**: System of record enforcing `reserved_qty <= on_hand_qty`, `on_hand_qty >= 0`, unique `idempotency_key` constraints on receipts/reservations/dispatches, and `FOR UPDATE` row locking inside serializable/atomic transactions.

## Database ER Overview

```mermaid
erDiagram
  WAREHOUSES ||--o{ BINS : contains
  SUPPLIERS ||--o{ PURCHASE_ORDERS : fulfills
  PURCHASE_ORDERS ||--o{ PURCHASE_LINES : has
  PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : receives
  ITEMS ||--o{ STOCK_BALANCES : stocked_in
  ITEMS ||--o{ BOM_HEADERS : defines
  BOM_HEADERS ||--o{ BOM_LINES : requires
  WORK_ORDERS ||--o{ MATERIAL_RESERVATIONS : locks
  BATCHES ||--o{ QUALITY_INSPECTIONS : verified_by
  BATCHES ||--o{ DISPATCHES : shipped_via
```

## Prerequisites & Local Setup

- **Node.js** 20+ (tested on v24.15)
- **Python** 3.11+ (tested on v3.14)
- **Optional for Container Stack**: Docker & Docker Compose (`docker-compose.yml` provisions PostgreSQL 16 and Redis 7)

### 1. Install Dependencies
```bash
npm install
python -m venv apps/python-service/.venv
apps/python-service/.venv/Scripts/pip install -r apps/python-service/requirements.txt
```

### 2. Migrate & Seed Database
```bash
npm --workspace=apps/api run seed
```

### 3. Run All Services Locally
Terminal 1 (Python MRP & Analytics Service on `:8000`):
```bash
apps/python-service/.venv/Scripts/python -m uvicorn app.main:app --app-dir apps/python-service --port 8000
```
Terminal 2 (Express Business API on `:4000`):
```bash
npm run dev:api
```
Terminal 3 (Next.js Frontend on `:3000`):
```bash
npm run dev:web
```

### 4. Run Full Containerized Stack
```bash
docker compose up --build
```

## Testing & Verification
```bash
# Backend API & concurrency / QA gate / idempotency integration tests
npm --workspace=apps/api run test

# Python MRP & operations analytics tests + benchmark
apps/python-service/.venv/Scripts/pytest apps/python-service/tests -v
apps/python-service/.venv/Scripts/python apps/python-service/benchmark.py

# Frontend UI & hygiene tests
npm --workspace=apps/web run test
```

## API Documentation
- Interactive OpenAPI / Swagger UI: `http://127.0.0.1:4000/api/docs`
- OpenAPI 3.0 Spec: [`docs/openapi.yaml`](docs/openapi.yaml)
- Postman Collection: [`docs/postman-collection.json`](docs/postman-collection.json)

## Backup, Restore & Production Deployment Notes
- Database backups in containerized deployments run via `pg_dump -Fc supplysphere > backup.dump` and restore via `pg_restore -d supplysphere backup.dump`.
- Keep PostgreSQL and Redis on private internal networks; terminate TLS at the reverse proxy; never commit `.env` secrets.
