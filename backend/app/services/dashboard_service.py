"""Read-only dashboard aggregations built from existing StockIQ tables.

All queries are scoped to one business and the default warehouse where stock is
involved. There is no cash/payment table, so the "cash flow" section is an
operating-flow indicator derived only from completed sales and received
purchase orders; it is explicitly labelled as such in the API response.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from ..deps import default_warehouse
from ..models import Category, Inventory, Product, Purchase, Sale
from . import intelligence_service

MAX_RANGE_DAYS = 366
_CENT = Decimal("0.01")
_SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2, "info": 3}


def resolve_range(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    """Return an inclusive UTC date window, defaulting to the last 30 days."""
    today = datetime.now(timezone.utc).date()
    if date_from is None and date_to is None:
        return today - timedelta(days=29), today
    if date_from is None or date_to is None:
        raise ValueError("date_from and date_to must be provided together")
    if date_from > date_to:
        raise ValueError("date_from must be on or before date_to")
    if (date_to - date_from).days + 1 > MAX_RANGE_DAYS:
        raise ValueError(f"Date range cannot exceed {MAX_RANGE_DAYS} days")
    return date_from, date_to


def _money(value: Any) -> Decimal:
    return Decimal(str(value if value is not None else 0)).quantize(_CENT)


def _as_date(value: Any) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def _bounds(date_from: date, date_to: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(date_from, time.min),
        datetime.combine(date_to + timedelta(days=1), time.min),
    )


def _inventory_rows(db: Session, business_id: int) -> list[tuple[Product, int, int | None, str]]:
    """Active products with stock from the deterministically resolved default warehouse.

    Category data is joined with an explicit tenant predicate so a malformed
    product row cannot expose another business's category name.
    """
    warehouse = default_warehouse(db, business_id)
    quantity = func.coalesce(Inventory.quantity, 0).label("quantity")
    category_id = Category.id.label("category_id")
    category_name = Category.name.label("category_name")
    rows = db.execute(
        select(Product, quantity, category_id, category_name)
        .outerjoin(
            Category,
            and_(
                Category.id == Product.category_id,
                Category.business_id == business_id,
            ),
        )
        .outerjoin(
            Inventory,
            and_(
                Inventory.product_id == Product.id,
                Inventory.warehouse_id == warehouse.id,
            ),
        )
        .where(Product.business_id == business_id, Product.is_active.is_(True))
        .order_by(Product.name)
    ).all()
    return [
        (
            product,
            int(qty or 0),
            int(cid) if cid is not None else None,
            name or "Uncategorized",
        )
        for product, qty, cid, name in rows
    ]


def _inventory_section(rows: list[tuple[Product, int, int | None, str]]) -> dict[str, Any]:
    total_value = sum((_money(product.cost_price) * qty for product, qty, _, _ in rows), Decimal("0"))
    out_of_stock = [(product, qty) for product, qty, _, _ in rows if qty <= 0]
    low_stock = [
        (product, qty)
        for product, qty, _, _ in rows
        if 0 < qty <= product.reorder_point
    ]

    by_category: dict[tuple[int | None, str], dict[str, Any]] = defaultdict(
        lambda: {"product_count": 0, "stock_quantity": 0, "stock_value": Decimal("0")}
    )
    for product, qty, category_id, name in rows:
        key = (category_id, name)
        bucket = by_category[key]
        bucket["product_count"] += 1
        bucket["stock_quantity"] += qty
        bucket["stock_value"] += _money(product.cost_price) * qty

    category_items = [
        {
            "category_id": category_id,
            "category_name": name,
            "product_count": bucket["product_count"],
            "stock_quantity": bucket["stock_quantity"],
            "stock_value": _money(bucket["stock_value"]),
        }
        for (category_id, name), bucket in by_category.items()
    ]
    category_items.sort(key=lambda item: (-item["stock_value"], item["category_name"]))

    def status_slice(label: str, status: str, items: list[tuple]) -> dict[str, Any]:
        return {
            "status": status,
            "label": label,
            "product_count": len(items),
            "stock_value": _money(
                sum((_money(item[0].cost_price) * item[1] for item in items), Decimal("0"))
            ),
        }

    healthy = [
        item for item in rows
        if not any(item[0].id == low[0].id for low in low_stock)
        and not any(item[0].id == out[0].id for out in out_of_stock)
    ]

    return {
        "total_products": len(rows),
        "total_inventory_value": _money(total_value),
        "low_stock_products": len(low_stock),
        "out_of_stock_products": len(out_of_stock),
        "inventory_by_category": category_items,
        "inventory_by_status": [
            status_slice("Out of stock", "out_of_stock", out_of_stock),
            status_slice("Low stock", "low_stock", low_stock),
            status_slice("Healthy", "healthy", healthy),
        ],
    }


def _daily_rows(
    db: Session,
    model: type,
    column: Any,
    business_id: int,
    start: datetime,
    end: datetime,
    conditions: list[Any],
) -> dict[date, dict[str, Any]]:
    # func.date() is available on both SQLite and MySQL and returns a plain
    # date/string, avoiding driver-specific CAST result processing.
    day = func.date(column).label("day")
    stmt = (
        select(day, func.count(model.id).label("count"), func.coalesce(func.sum(model.total_amount if model is Sale else model.total_cost), 0).label("value"))
        .where(
            model.business_id == business_id,
            column >= start,
            column < end,
            *conditions,
        )
        .group_by(day)
        .order_by(day)
    )
    return {
        _as_date(day_value): {
            "count": int(count),
            "value": _money(value),
        }
        for day_value, count, value in db.execute(stmt).all()
    }


def _series(
    date_from: date,
    date_to: date,
    sales: dict[date, dict[str, Any]],
    orders: dict[date, dict[str, Any]],
    received: dict[date, dict[str, Any]],
    drafts: dict[date, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Build one point per UTC day for every series used by the dashboard."""
    points: list[dict[str, Any]] = []
    current = date_from
    empty = {"count": 0, "value": Decimal("0")}
    while current <= date_to:
        sale = sales.get(current, empty)
        order = orders.get(current, empty)
        receipt = received.get(current, empty)
        draft = drafts.get(current, empty)
        points.append(
            {
                "date": current,
                "sales_revenue": _money(sale["value"]),
                "sales_count": sale["count"],
                # All non-cancelled orders, grouped by order date.
                "purchase_order_value": _money(order["value"]),
                "purchase_order_count": order["count"],
                # Only draft orders, grouped by order date. This is the real
                # source for the draft-PO KPI sparkline.
                "draft_purchase_value": _money(draft["value"]),
                "draft_purchase_count": draft["count"],
                # Received orders, grouped by receipt date.
                "received_purchase_value": _money(receipt["value"]),
                "received_purchase_count": receipt["count"],
            }
        )
        current += timedelta(days=1)
    return points


def _alerts(
    intelligence: dict[str, Any],
    pending: list[Purchase],
    cancelled_count: int,
    cancelled: list[Sale],
    today: date,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Map the shared intelligence summary plus operational records to alerts."""
    alerts: list[dict[str, Any]] = []

    # The dashboard makes exactly one intelligence pass and reuses the same
    # risk/reorder logic exposed by GET /intelligence/summary.
    for item in intelligence["items"]:
        risk = item["risk"]
        reorder = item["reorder_recommendation"]
        stockout = item["stockout_prediction"]["stockout_risk"]
        category = risk["risk_category"]

        if category == "critical" or stockout in {"critical", "high"}:
            alert_type, severity = "stockout_risk", "high"
            title = f"{item['name']} needs immediate replenishment"
            detail = " ".join([*risk["reasons"], risk["recommended_action"]])
            score = int(risk["risk_score"])
        elif reorder["needs_reorder"]:
            alert_type, severity = "reorder", "medium"
            title = f"{item['name']} is at its reorder point"
            detail = " ".join(reorder["explanation"][:2])
            score = int(risk["risk_score"])
        elif category in {"dead_stock", "slow_moving", "excess"}:
            alert_type, severity = "inventory_risk", "low"
            title = f"{item['name']} needs an inventory review"
            detail = " ".join([*risk["reasons"], risk["recommended_action"]])
            score = int(risk["risk_score"])
        else:
            continue

        alerts.append(
            {
                "id": f"{alert_type}:{item['product_id']}",
                "type": alert_type,
                "severity": severity,
                "title": title,
                "detail": detail,
                "entity_id": item["product_id"],
                "date": None,
                # _money(None) would turn an unknown supplier cost into 0.00.
                # Preserve null so the UI can say the cost is unavailable.
                "value": (
                    _money(reorder["estimated_order_cost"])
                    if reorder["needs_reorder"]
                    and reorder["estimated_order_cost"] is not None
                    else None
                ),
                "_score": score,
            }
        )

    for purchase in pending[:5]:
        age_days = max((today - purchase.order_date.date()).days, 0)
        alerts.append(
            {
                "id": f"pending_purchase:{purchase.id}",
                "type": "pending_purchase",
                "severity": "medium",
                "title": f"Purchase order #{purchase.id} is still a draft",
                "detail": f"Pending for {age_days} day(s); order value {_money(purchase.total_cost)}.",
                "entity_id": purchase.id,
                "date": purchase.order_date.date(),
                "value": _money(purchase.total_cost),
                "_score": min(age_days, 100),
            }
        )

    for sale in cancelled[:5]:
        alerts.append(
            {
                "id": f"cancelled_sale:{sale.id}",
                "type": "cancelled_sale",
                "severity": "low",
                "title": f"Sale #{sale.id} was cancelled",
                "detail": f"Reversed sale valued at {_money(sale.total_amount)}; review stock restoration.",
                "entity_id": sale.id,
                "date": sale.sold_at.date(),
                "value": _money(sale.total_amount),
                "_score": 10,
            }
        )

    alerts.sort(key=lambda alert: (_SEVERITY_ORDER[alert["severity"]], -alert["_score"]))
    for alert in alerts[:20]:
        alert.pop("_score", None)

    counts = intelligence["counts"]
    # "critical" keeps its intelligence-rule meaning for API compatibility.
    # "high" is the actual high-severity alert count, which also includes
    # critical/high stockout predictions that are not critical risk categories.
    alert_counts = {
        "critical": counts["critical"],
        "high": sum(1 for alert in alerts if alert["severity"] == "high"),
        "needs_reorder": counts["needs_reorder"],
        "inventory_risk": (
            counts["dead_stock"] + counts["slow_moving"] + counts["excess"]
        ),
        "pending_purchase": len(pending),
        "cancelled_sale": cancelled_count,
    }
    return alerts[:20], alert_counts


def build_summary(db: Session, business_id: int, date_from: date, date_to: date) -> dict[str, Any]:
    """Assemble every dashboard section from tenant-scoped, real database rows."""
    now = datetime.now(timezone.utc)
    today = now.date()
    start, end = _bounds(date_from, date_to)

    inventory = _inventory_section(_inventory_rows(db, business_id))
    sales_by_day = _daily_rows(db, Sale, Sale.sold_at, business_id, start, end, [Sale.status == "completed"])
    orders_by_day = _daily_rows(db, Purchase, Purchase.order_date, business_id, start, end, [Purchase.status != "cancelled"])
    drafts_by_day = _daily_rows(db, Purchase, Purchase.order_date, business_id, start, end, [Purchase.status == "draft"])
    received_by_day = _daily_rows(db, Purchase, Purchase.received_at, business_id, start, end, [Purchase.status == "received"])
    trend = _series(date_from, date_to, sales_by_day, orders_by_day, received_by_day, drafts_by_day)

    # Draft PO metrics are deliberately window-scoped so the KPI, sparkline,
    # chart and cash-flow panel all describe the same selected dates.
    pending = db.scalars(
        select(Purchase)
        .where(
            Purchase.business_id == business_id,
            Purchase.status == "draft",
            Purchase.order_date >= start,
            Purchase.order_date < end,
        )
        .order_by(Purchase.order_date)
    ).all()
    pending_value = sum((_money(purchase.total_cost) for purchase in pending), Decimal("0"))

    sale_total = sum((point["sales_revenue"] for point in trend), Decimal("0"))
    sales_count = sum(point["sales_count"] for point in trend)
    received_value = sum((point["received_purchase_value"] for point in trend), Decimal("0"))

    cancelled_count = db.scalar(
        select(func.count())
        .select_from(Sale)
        .where(
            Sale.business_id == business_id,
            Sale.status == "cancelled",
            Sale.sold_at >= start,
            Sale.sold_at < end,
        )
    ) or 0
    cancelled = db.scalars(
        select(Sale)
        .where(
            Sale.business_id == business_id,
            Sale.status == "cancelled",
            Sale.sold_at >= start,
            Sale.sold_at < end,
        )
        .order_by(Sale.sold_at.desc())
        .limit(5)
    ).all()

    intelligence = intelligence_service.run_intelligence_summary(db, business_id)
    alerts, alert_counts = _alerts(
        intelligence, pending, int(cancelled_count), cancelled, today
    )

    return {
        "range": {
            "date_from": date_from,
            "date_to": date_to,
            "days": (date_to - date_from).days + 1,
            "timezone": "UTC",
            "generated_at": now,
        },
        "kpis": {
            "total_products": inventory["total_products"],
            "total_inventory_value": inventory["total_inventory_value"],
            "total_sales": _money(sale_total),
            "sales_count": sales_count,
            "low_stock_products": inventory["low_stock_products"],
            "out_of_stock_products": inventory["out_of_stock_products"],
            "pending_purchase_orders": len(pending),
            "pending_purchase_value": _money(pending_value),
        },
        "sales_trend": trend,
        "purchase_trend": trend,
        "cash_flow": {
            "sales_revenue": _money(sale_total),
            "received_purchase_value": _money(received_value),
            "pending_purchase_value": _money(pending_value),
            "net_operational_flow": _money(sale_total - received_value),
            "source_note": (
                "Derived from completed sales and received purchase orders. StockIQ has no "
                "cash/payment ledger, so this is an operating-flow indicator, not bank cash movement."
            ),
        },
        "inventory_by_category": inventory["inventory_by_category"],
        "inventory_by_status": inventory["inventory_by_status"],
        "alerts": alerts,
        "alert_counts": alert_counts,
    }
