import time
from app.engine import calculate_mrp
from app.models import BomLineInput, ItemInput, MrpRequest, WorkOrderInput


def run_benchmark():
    items = [
        ItemInput(
            id=f"item-{i}",
            sku=f"SKU-{i:04d}",
            name=f"Component {i}",
            item_type="raw_material" if i > 10 else "finished_good",
            reorder_point=100,
            safety_stock=50,
            standard_cost=12.5,
            on_hand_qty=200,
            reserved_qty=20,
        )
        for i in range(250)
    ]
    bom_lines = [
        BomLineInput(
            id=f"bom-{i}",
            finished_item_id=f"item-{i % 10}",
            output_qty=1,
            component_item_id=f"item-{11 + (i % 200)}",
            qty_per_output=2.5,
            scrap_pct=3.0,
        )
        for i in range(500)
    ]
    work_orders = [
        WorkOrderInput(
            id=f"wo-{i}",
            wo_number=f"WO-{i}",
            finished_item_id=f"item-{i % 10}",
            planned_qty=25,
            produced_qty=5,
            status="released",
        )
        for i in range(50)
    ]

    req = MrpRequest(items=items, bom_lines=bom_lines, open_work_orders=work_orders)
    start = time.perf_counter()
    res = calculate_mrp(req)
    elapsed_ms = (time.perf_counter() - start) * 1000
    print(f"Processed {len(items)} items, {len(bom_lines)} BOM lines, {len(work_orders)} WOs in {elapsed_ms:.2f} ms")
    print(f"Shortages identified: {len(res['shortages'])}")


if __name__ == "__main__":
    run_benchmark()
