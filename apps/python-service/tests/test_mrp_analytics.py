from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_mrp_detects_shortage_and_explains_assumptions():
    payload = {
        "items": [
            {
                "id": "item-steel",
                "sku": "RM-STL-4140",
                "name": "4140 Alloy Steel",
                "item_type": "raw_material",
                "base_unit_code": "KG",
                "reorder_point": 500,
                "safety_stock": 200,
                "standard_cost": 14.5,
                "lead_time_days": 5,
                "on_hand_qty": 120,
                "reserved_qty": 20,
            },
            {
                "id": "item-motor",
                "sku": "FG-MTR-5KW",
                "name": "5kW Motor",
                "item_type": "finished_good",
                "base_unit_code": "PCS",
                "reorder_point": 20,
                "safety_stock": 10,
                "standard_cost": 460,
                "lead_time_days": 10,
                "on_hand_qty": 15,
                "reserved_qty": 0,
            },
        ],
        "bom_lines": [
            {
                "id": "b1",
                "finished_item_id": "item-motor",
                "output_qty": 1,
                "component_item_id": "item-steel",
                "qty_per_output": 20,
                "scrap_pct": 5,
            }
        ],
        "open_work_orders": [
            {
                "id": "wo1",
                "wo_number": "WO-100",
                "finished_item_id": "item-motor",
                "planned_qty": 10,
                "produced_qty": 0,
                "status": "released",
            }
        ],
        "demand_multiplier": 1.0,
        "horizon_days": 30,
    }
    resp = client.post("/api/v1/mrp/calculate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["shortages"]) >= 1
    assert data["shortages"][0]["sku"] == "RM-STL-4140"
    assert len(data["assumptions"]) >= 2


def test_mrp_rejects_invalid_multiplier():
    resp = client.post(
        "/api/v1/mrp/calculate",
        json={"items": [], "bom_lines": [], "open_work_orders": [], "demand_multiplier": -2},
    )
    assert resp.status_code == 422


def test_full_analytics_report():
    payload = {
        "suppliers": [
            {
                "id": "s1",
                "code": "SUP-01",
                "name": "Apex",
                "lead_time_days": 5,
                "rating": 4.8,
                "on_time_rate": 96.0,
                "quality_score": 98.0,
            }
        ],
        "items": [],
        "batches": [],
        "work_orders": [
            {"id": "w1", "wo_number": "WO-1", "planned_qty": 50, "produced_qty": 48, "scrap_qty": 2, "status": "completed"}
        ],
        "dispatches": [
            {"id": "d1", "dispatch_number": "DSP-1", "qty": 10, "status": "dispatched"},
            {"id": "d2", "dispatch_number": "DSP-2", "qty": 10, "status": "ready"},
        ],
        "downtime_logs": [
            {"id": "dt1", "plant_code": "PLT-NORTH", "line_name": "CNC-1", "reason_category": "Tooling", "duration_minutes": 40, "impact_units": 5}
        ],
    }
    resp = client.post("/api/v1/analytics/full-report", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["productionYield"]["yieldPct"] == 96.0
    assert data["orderFulfillment"]["fulfillmentRatePct"] == 50.0
    assert data["downtimeSummary"]["totalMinutes"] == 40
