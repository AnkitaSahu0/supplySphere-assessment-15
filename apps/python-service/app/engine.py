from datetime import datetime, timezone
from typing import Any
from .models import FullReportRequest, MrpRequest


def calculate_mrp(req: MrpRequest) -> dict[str, Any]:
    item_map = {item.id: item for item in req.items}
    gross_demand: dict[str, float] = {item.id: 0.0 for item in req.items}

    # Explode open work order requirements using active BOM lines
    for wo in req.open_work_orders:
        remaining_output = max(0.0, wo.planned_qty - wo.produced_qty) * req.demand_multiplier
        if not wo.finished_item_id or remaining_output <= 0:
            continue
        for line in req.bom_lines:
            if line.finished_item_id == wo.finished_item_id:
                scale = remaining_output / line.output_qty
                req_qty = line.qty_per_output * scale * (1.0 + line.scrap_pct / 100.0)
                gross_demand[line.component_item_id] = gross_demand.get(line.component_item_id, 0.0) + req_qty

    # Add baseline forecast demand for finished goods / raw materials over horizon
    horizon_factor = req.horizon_days / 30.0
    shortages = []
    reorder_alerts = []
    mrp_rows = []
    total_shortage_cost = 0.0

    for item in req.items:
        available = max(0.0, item.on_hand_qty - item.reserved_qty)
        baseline_forecast = round((item.reorder_point * 0.45) * req.demand_multiplier * horizon_factor, 2)
        wo_demand = round(gross_demand.get(item.id, 0.0), 2)
        total_demand = round(wo_demand + (baseline_forecast if item.item_type == "raw_material" else 0.0), 2)
        projected_ending = round(available - total_demand, 2)
        net_requirement = round(max(0.0, (total_demand + item.safety_stock) - available), 2)

        below_reorder = available <= item.reorder_point and item.reorder_point > 0
        if net_requirement > 0:
            est_cost = round(net_requirement * item.standard_cost, 2)
            total_shortage_cost += est_cost
            shortages.append({
                "sku": item.sku,
                "name": item.name,
                "availableQty": round(available, 2),
                "totalDemandQty": total_demand,
                "safetyStock": item.safety_stock,
                "recommendedOrderQty": net_requirement,
                "estimatedCost": est_cost,
                "leadTimeDays": item.lead_time_days,
                "reason": (
                    f"Available ({available:.1f}) minus demand ({total_demand:.1f}) drops below "
                    f"safety stock ({item.safety_stock:.1f})."
                ),
            })

        if below_reorder:
            reorder_alerts.append({
                "sku": item.sku,
                "name": item.name,
                "availableQty": round(available, 2),
                "reorderPoint": item.reorder_point,
                "suggestedOrderQty": round(max(item.reorder_point * 1.5 - available, net_requirement), 2),
            })

        mrp_rows.append({
            "itemId": item.id,
            "sku": item.sku,
            "name": item.name,
            "itemType": item.item_type,
            "unit": item.base_unit_code,
            "onHandQty": round(item.on_hand_qty, 2),
            "reservedQty": round(item.reserved_qty, 2),
            "availableQty": round(available, 2),
            "woDemandQty": wo_demand,
            "forecastDemandQty": baseline_forecast,
            "safetyStock": item.safety_stock,
            "reorderPoint": item.reorder_point,
            "projectedEndingQty": projected_ending,
            "netRequirementQty": net_requirement,
            "status": "shortage" if net_requirement > 0 else ("reorder" if below_reorder else "healthy"),
        })

    # Production capacity baseline (e.g. 2400 standard shop hours/month across North & South lines)
    active_wo_units = sum(max(0.0, wo.planned_qty - wo.produced_qty) for wo in req.open_work_orders)
    monthly_capacity_units = 120.0 * horizon_factor
    capacity_utilization_pct = round(min(100.0, (active_wo_units * req.demand_multiplier / max(1.0, monthly_capacity_units)) * 100.0), 1)

    return {
        "horizonDays": req.horizon_days,
        "demandMultiplier": req.demand_multiplier,
        "capacityUtilizationPct": capacity_utilization_pct,
        "monthlyCapacityUnits": round(monthly_capacity_units, 1),
        "activeWorkOrderUnits": round(active_wo_units, 1),
        "totalShortageCost": round(total_shortage_cost, 2),
        "shortages": shortages,
        "reorderAlerts": reorder_alerts,
        "items": mrp_rows,
        "assumptions": [
            f"Planning horizon set to {req.horizon_days} days with demand multiplier {req.demand_multiplier}x.",
            "Net requirement = max(0, (Work-Order BOM Explosion + Forecast Baseline + Safety Stock) - Unreserved Available Stock).",
            "Active production capacity baseline modeled at 120 finished assembly units per 30-day cycle.",
        ],
    }


def compute_full_analytics(req: FullReportRequest) -> dict[str, Any]:
    now = datetime.now(timezone.utc)

    # 1. Supplier performance ranking
    supplier_perf = []
    for s in req.suppliers:
        composite = round((s.on_time_rate * 0.45) + (s.quality_score * 0.40) + (max(0.0, (15 - s.lead_time_days) / 15.0) * 100 * 0.15), 1)
        supplier_perf.append({
            "code": s.code,
            "name": s.name,
            "leadTimeDays": s.lead_time_days,
            "onTimeRate": s.on_time_rate,
            "qualityScore": s.quality_score,
            "rating": s.rating,
            "compositeScore": composite,
        })
    supplier_perf.sort(key=lambda x: x["compositeScore"], reverse=True)

    # 2. Inventory aging & valuation
    fresh = 0
    aged = 0
    stale = 0
    for b in req.batches:
        age_days = 10
        if b.manufactured_at:
            try:
                dt = datetime.fromisoformat(b.manufactured_at.replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                age_days = max(0, (now - dt).days)
            except ValueError:
                age_days = 10
        if age_days <= 15:
            fresh += 1
        elif age_days <= 45:
            aged += 1
        else:
            stale += 1

    total_valuation = round(sum(i.on_hand_qty * i.standard_cost for i in req.items), 2)

    # 3. Production yield
    total_planned = sum(w.planned_qty for w in req.work_orders)
    total_produced = sum(w.produced_qty for w in req.work_orders)
    total_scrap = sum(w.scrap_qty for w in req.work_orders)
    yield_pct = round((total_produced / max(1.0, total_produced + total_scrap)) * 100.0, 1) if (total_produced + total_scrap) > 0 else 100.0

    # 4. Order fulfillment
    total_dispatches = len(req.dispatches)
    dispatched_count = sum(1 for d in req.dispatches if d.status in ("dispatched", "delivered"))
    fulfillment_pct = round((dispatched_count / max(1, total_dispatches)) * 100.0, 1) if total_dispatches > 0 else 100.0

    # 5. Downtime summary
    total_dt_minutes = sum(d.duration_minutes for d in req.downtime_logs)
    total_impact_units = sum(d.impact_units for d in req.downtime_logs)

    return {
        "supplierPerformance": supplier_perf,
        "inventoryAging": {
            "fresh0To15Days": fresh,
            "aged16To45Days": aged,
            "stale45PlusDays": stale,
            "totalValuation": total_valuation,
        },
        "productionYield": {
            "totalPlanned": round(total_planned, 2),
            "totalProduced": round(total_produced, 2),
            "totalScrap": round(total_scrap, 2),
            "yieldPct": yield_pct,
        },
        "orderFulfillment": {
            "totalDispatches": total_dispatches,
            "fulfilledCount": dispatched_count,
            "fulfillmentRatePct": fulfillment_pct,
        },
        "downtimeSummary": {
            "totalMinutes": total_dt_minutes,
            "totalImpactUnits": round(total_impact_units, 1),
            "logs": [d.model_dump() for d in req.downtime_logs],
        },
    }
