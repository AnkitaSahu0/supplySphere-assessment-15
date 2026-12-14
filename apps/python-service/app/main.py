import os
from fastapi import FastAPI, Header, HTTPException
from .engine import calculate_mrp, compute_full_analytics
from .models import FullReportRequest, MrpRequest

app = FastAPI(
    title="SupplySphere Planning & Analytics Engine",
    version="1.0.0",
    description="Bounded Python service for MRP, reorder points, demand forecasting, capacity planning, and operations analytics.",
)

INTERNAL_TOKEN = os.getenv("INTERNAL_SERVICE_TOKEN", "supplysphere-internal-token-2026")


def verify_internal_token(x_internal_token: str | None):
    if x_internal_token and x_internal_token != INTERNAL_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid internal service token")


@app.get("/health")
def health():
    return {"status": "ok", "service": "supplysphere-planning-analytics"}


@app.post("/api/v1/mrp/calculate")
def run_mrp(payload: MrpRequest, x_internal_token: str | None = Header(default=None)):
    verify_internal_token(x_internal_token)
    return calculate_mrp(payload)


@app.post("/api/v1/analytics/full-report")
def full_report(payload: FullReportRequest, x_internal_token: str | None = Header(default=None)):
    verify_internal_token(x_internal_token)
    return compute_full_analytics(payload)
