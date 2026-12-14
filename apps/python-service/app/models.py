from typing import Any, Optional
from pydantic import BaseModel, Field


class ItemInput(BaseModel):
    id: str
    sku: str
    name: str
    item_type: str
    base_unit_code: str = "PCS"
    reorder_point: float = Field(ge=0, default=0)
    safety_stock: float = Field(ge=0, default=0)
    standard_cost: float = Field(ge=0, default=0)
    lead_time_days: int = Field(ge=0, default=5)
    on_hand_qty: float = Field(ge=0, default=0)
    reserved_qty: float = Field(ge=0, default=0)


class BomLineInput(BaseModel):
    id: str
    finished_item_id: str
    output_qty: float = Field(gt=0, default=1)
    component_item_id: str
    qty_per_output: float = Field(gt=0)
    scrap_pct: float = Field(ge=0, lt=100, default=0)


class WorkOrderInput(BaseModel):
    id: str
    wo_number: str
    finished_item_id: Optional[str] = None
    planned_qty: float = Field(gt=0)
    produced_qty: float = Field(ge=0, default=0)
    scrap_qty: float = Field(ge=0, default=0)
    status: str


class MrpRequest(BaseModel):
    items: list[ItemInput]
    bom_lines: list[BomLineInput]
    open_work_orders: list[WorkOrderInput]
    demand_multiplier: float = Field(ge=0.1, le=5.0, default=1.0)
    horizon_days: int = Field(ge=1, le=365, default=30)


class SupplierInput(BaseModel):
    id: str
    code: str
    name: str
    lead_time_days: int = Field(ge=0)
    rating: float = Field(ge=0, le=5)
    on_time_rate: float = Field(ge=0, le=100)
    quality_score: float = Field(ge=0, le=100)


class BatchInput(BaseModel):
    id: str
    batch_number: str
    item_id: str
    qty_available: float = Field(ge=0)
    quality_status: str
    manufactured_at: Optional[str] = None


class DispatchInput(BaseModel):
    id: str
    dispatch_number: str
    qty: float = Field(gt=0)
    status: str


class DowntimeInput(BaseModel):
    id: str
    plant_code: str
    line_name: str
    reason_category: str
    duration_minutes: int = Field(ge=0)
    impact_units: float = Field(ge=0, default=0)


class FullReportRequest(BaseModel):
    suppliers: list[SupplierInput] = []
    items: list[ItemInput] = []
    batches: list[BatchInput] = []
    work_orders: list[WorkOrderInput] = []
    dispatches: list[DispatchInput] = []
    downtime_logs: list[DowntimeInput] = []
    purchase_orders: list[dict[str, Any]] = []
