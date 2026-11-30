"""Dashboard summary tests against a temporary SQLite database.

The endpoint is read-only and tenant-scoped; these fixtures seed real ORM rows
with controlled dates so revenue, purchase, stock and alert calculations can be
verified without touching a shared or production database.
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db import Base, get_db
from app.deps import current_user, default_warehouse
from app.main import app
from app.models import (
    Business,
    Category,
    Inventory,
    Product,
    ProductSupplier,
    Purchase,
    Role,
    Sale,
    SaleItem,
    StockMovement,
    Supplier,
    User,
    Warehouse,
)
from app.services import dashboard_service, intelligence_service


def _at(day: date, hour: int = 10) -> datetime:
    return datetime.combine(day, time(hour=hour))


@pytest.fixture()
def today() -> date:
    return datetime.now(timezone.utc).date()


@pytest.fixture()
def seeded_db(today: date, tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'dashboard.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with Session() as db:
        db.add_all(
            [
                Business(id=1, name="Test Shop"),
                Business(id=2, name="Other Shop"),
                Role(id=1, name="admin"),
                Role(id=2, name="staff"),
            ]
        )
        db.flush()
        db.add_all(
            [
                User(id=1, business_id=1, role_id=1, email="admin@test.example.com",
                     full_name="Admin", password_hash="x"),
                User(id=2, business_id=1, role_id=2, email="staff@test.example.com",
                     full_name="Staff", password_hash="x"),
                User(id=3, business_id=2, role_id=1, email="other@test.example.com",
                     full_name="Other", password_hash="x"),
                Warehouse(id=1, business_id=1, name="Main Store", is_default=True),
                Warehouse(id=2, business_id=2, name="Other Store", is_default=True),
                Category(id=1, business_id=1, name="Stationery"),
                Category(id=2, business_id=1, name="Art"),
                Category(id=3, business_id=2, name="Other Category"),
                Supplier(id=1, business_id=1, name="Test Supplier", is_active=True),
                Supplier(id=2, business_id=2, name="Other Supplier", is_active=True),
            ]
        )
        db.flush()
        products = [
            Product(id=1, business_id=1, category_id=1, sku="LOW-1", name="Low Stock",
                    unit="pcs", selling_price=Decimal("10.00"), cost_price=Decimal("6.00"),
                    reorder_point=20, safety_stock=5),
            Product(id=2, business_id=1, category_id=1, sku="OUT-1", name="Out Of Stock",
                    unit="pcs", selling_price=Decimal("8.00"), cost_price=Decimal("5.00"),
                    reorder_point=0, safety_stock=0),
            Product(id=3, business_id=1, category_id=2, sku="OK-1", name="Healthy",
                    unit="pcs", selling_price=Decimal("15.00"), cost_price=Decimal("10.00"),
                    reorder_point=5, safety_stock=2),
            Product(id=4, business_id=2, category_id=3, sku="OTHER-1", name="Other Shop Item",
                    unit="pcs", selling_price=Decimal("99.00"), cost_price=Decimal("50.00"),
                    reorder_point=1, safety_stock=0),
        ]
        db.add_all(products)
        db.flush()
        db.add_all(
            [
                Inventory(product_id=1, warehouse_id=1, quantity=8),
                Inventory(product_id=2, warehouse_id=1, quantity=0),
                Inventory(product_id=3, warehouse_id=1, quantity=30),
                Inventory(product_id=4, warehouse_id=2, quantity=1),
            ]
        )
        db.add_all(
            [
                Sale(id=1, business_id=1, warehouse_id=1, status="completed",
                     sold_at=_at(today, 9), total_amount=Decimal("100.00"), created_by=1),
                Sale(id=2, business_id=1, warehouse_id=1, status="completed",
                     sold_at=_at(today - timedelta(days=3)), total_amount=Decimal("50.00"), created_by=1),
                Sale(id=3, business_id=1, warehouse_id=1, status="completed",
                     sold_at=_at(today - timedelta(days=10)), total_amount=Decimal("25.00"), created_by=1),
                Sale(id=4, business_id=1, warehouse_id=1, status="cancelled",
                     sold_at=_at(today - timedelta(days=2)), total_amount=Decimal("70.00"), created_by=1),
                Sale(id=5, business_id=2, warehouse_id=2, status="completed",
                     sold_at=_at(today), total_amount=Decimal("999.00"), created_by=3),
            ]
        )
        db.add_all(
            [
                Purchase(id=1, business_id=1, supplier_id=1, warehouse_id=1, status="draft",
                         order_date=_at(today), total_cost=Decimal("200.00"), created_by=1),
                Purchase(id=2, business_id=1, supplier_id=1, warehouse_id=1, status="draft",
                         order_date=_at(today - timedelta(days=5)), total_cost=Decimal("100.00"), created_by=1),
                Purchase(id=3, business_id=1, supplier_id=1, warehouse_id=1, status="received",
                         order_date=_at(today - timedelta(days=6)),
                         received_at=_at(today - timedelta(days=2)),
                         total_cost=Decimal("80.00"), created_by=1),
                Purchase(id=4, business_id=1, supplier_id=1, warehouse_id=1, status="received",
                         order_date=_at(today - timedelta(days=11)),
                         received_at=_at(today - timedelta(days=10)),
                         total_cost=Decimal("40.00"), created_by=1),
                Purchase(id=5, business_id=1, supplier_id=1, warehouse_id=1, status="cancelled",
                         order_date=_at(today), total_cost=Decimal("500.00"), created_by=1),
                Purchase(id=6, business_id=2, supplier_id=2, warehouse_id=2, status="draft",
                         order_date=_at(today), total_cost=Decimal("777.00"), created_by=3),
            ]
        )
        db.commit()
    yield engine, Session
    engine.dispose()


@pytest.fixture()
def client(seeded_db):
    engine, Session = seeded_db

    def override_db():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    def override_user():
        return SimpleNamespace(
            id=1, business_id=1, role=SimpleNamespace(name="admin"), is_active=True
        )

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[current_user] = override_user
    yield TestClient(app)
    app.dependency_overrides.clear()


def _get(client: TestClient, date_from: date | None = None, date_to: date | None = None):
    params = {}
    if date_from:
        params["date_from"] = date_from.isoformat()
    if date_to:
        params["date_to"] = date_to.isoformat()
    return client.get("/dashboard/summary", params=params)


def test_range_defaults_to_last_30_days_and_validates_inputs(today: date):
    assert dashboard_service.resolve_range(None, None) == (today - timedelta(days=29), today)

    with pytest.raises(ValueError, match="provided together"):
        dashboard_service.resolve_range(today, None)
    with pytest.raises(ValueError, match="on or before"):
        dashboard_service.resolve_range(today, today - timedelta(days=1))
    with pytest.raises(ValueError, match="366 days"):
        dashboard_service.resolve_range(today - timedelta(days=400), today)


def test_summary_kpis_use_default_warehouse_and_only_this_business(client, today):
    response = _get(client)
    assert response.status_code == 200, response.text
    body = response.json()

    kpis = body["kpis"]
    assert kpis["total_products"] == 3
    assert kpis["total_inventory_value"] == "348.00"
    assert kpis["total_sales"] == "175.00"
    assert kpis["sales_count"] == 3
    assert kpis["low_stock_products"] == 1
    assert kpis["out_of_stock_products"] == 1
    assert kpis["pending_purchase_orders"] == 2
    assert kpis["pending_purchase_value"] == "300.00"
    assert body["range"]["timezone"] == "UTC"
    assert body["range"]["days"] == 30

    categories = {item["category_name"]: item for item in body["inventory_by_category"]}
    assert categories["Stationery"]["stock_value"] == "48.00"
    assert categories["Art"]["stock_value"] == "300.00"
    assert "Other Category" not in categories

    statuses = {item["status"]: item["product_count"] for item in body["inventory_by_status"]}
    assert statuses == {"out_of_stock": 1, "low_stock": 1, "healthy": 1}


def test_seven_day_window_filters_trends_alerts_and_cash_flow(client, today):
    response = _get(client, today - timedelta(days=6), today)
    assert response.status_code == 200, response.text
    body = response.json()

    assert len(body["sales_trend"]) == 7
    assert body["kpis"]["total_sales"] == "150.00"
    assert body["kpis"]["sales_count"] == 2

    purchase_totals = [point["purchase_order_value"] for point in body["purchase_trend"]]
    assert sum(Decimal(value) for value in purchase_totals) == Decimal("380.00")
    assert all(Decimal(point["purchase_order_value"]) >= 0 for point in body["purchase_trend"])

    cash = body["cash_flow"]
    assert cash["sales_revenue"] == "150.00"
    assert cash["received_purchase_value"] == "80.00"
    assert cash["pending_purchase_value"] == "300.00"
    assert cash["net_operational_flow"] == "70.00"
    assert "no cash/payment ledger" in cash["source_note"]

    counts = body["alert_counts"]
    assert counts == {
        "critical": 0,
        "high": 0,
        "needs_reorder": 2,
        "inventory_risk": 2,
        "pending_purchase": 2,
        "cancelled_sale": 1,
    }
    types = {alert["type"] for alert in body["alerts"]}
    assert types == {"reorder", "inventory_risk", "pending_purchase", "cancelled_sale"}
    assert any("reorder point" in alert["detail"] for alert in body["alerts"])


def test_custom_single_day_range_is_inclusive_and_excludes_other_days(client, today):
    response = _get(client, today, today)
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["range"]["days"] == 1
    assert len(body["sales_trend"]) == 1
    assert body["kpis"]["total_sales"] == "100.00"
    assert body["cash_flow"]["received_purchase_value"] == "0.00"
    assert body["kpis"]["pending_purchase_orders"] == 1

    point = body["sales_trend"][0]
    assert point["date"] == today.isoformat()
    assert point["purchase_order_count"] == 1
    assert point["purchase_order_value"] == "200.00"


def test_staff_can_read_summary_without_admin_only_data(client):
    app.dependency_overrides[current_user] = lambda: SimpleNamespace(
        id=2, business_id=1, role=SimpleNamespace(name="staff"), is_active=True
    )
    response = _get(client)
    assert response.status_code == 200, response.text
    assert response.json()["kpis"]["total_products"] == 3


def test_invalid_date_windows_return_422(client, today):
    assert client.get(
        "/dashboard/summary", params={"date_from": today.isoformat()}
    ).status_code == 422
    assert client.get(
        "/dashboard/summary",
        params={"date_from": today.isoformat(), "date_to": (today - timedelta(days=1)).isoformat()},
    ).status_code == 422


def test_unknown_reorder_cost_is_null_in_dashboard_alerts(client, today):
    response = _get(client, today - timedelta(days=6), today)
    assert response.status_code == 200, response.text

    reorder_alerts = [
        alert for alert in response.json()["alerts"]
        if alert["type"] in {"reorder", "stockout_risk"}
    ]
    assert reorder_alerts
    assert all(alert["value"] is None for alert in reorder_alerts)


def test_multiple_default_warehouses_use_one_deterministic_scope(client, seeded_db):
    _, Session = seeded_db
    with Session() as db:
        db.add(Warehouse(id=3, business_id=1, name="Second Default", is_default=True))
        db.flush()
        db.add_all(
            [
                Inventory(product_id=1, warehouse_id=3, quantity=100),
                Inventory(product_id=3, warehouse_id=3, quantity=200),
            ]
        )
        db.commit()

    with Session() as db:
        assert default_warehouse(db, 1).id == 1
        assert intelligence_service._load_stock(db, 1)[1] == 8

    response = _get(client)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["kpis"]["total_inventory_value"] == "348.00"
    assert body["kpis"]["low_stock_products"] == 1

    intelligence = client.get("/intelligence/summary")
    assert intelligence.status_code == 200, intelligence.text
    product = next(
        item for item in intelligence.json()["items"] if item["product_id"] == 1
    )
    assert product["current_stock"] == 8


def test_missing_default_warehouse_fails_loudly_for_both_read_models(client, seeded_db):
    _, Session = seeded_db
    with Session() as db:
        db.get(Warehouse, 1).is_default = False
        db.commit()

    response = _get(client)
    assert response.status_code == 500
    assert "No default warehouse configured" in response.text

    intelligence = client.get("/intelligence/summary")
    assert intelligence.status_code == 500
    assert "No default warehouse configured" in intelligence.text


def test_cross_business_category_supplier_and_activity_are_ignored(client, seeded_db):
    _, Session = seeded_db
    with Session() as db:
        # Malformed links to another tenant's records must not leak through joins.
        db.get(Product, 1).category_id = 3
        db.add_all(
            [
                ProductSupplier(
                    product_id=1, supplier_id=2, unit_cost=Decimal("0.01"),
                    lead_time_days=1, min_order_qty=1, is_preferred=True,
                ),
                ProductSupplier(
                    product_id=1, supplier_id=1, unit_cost=Decimal("9.00"),
                    lead_time_days=7, min_order_qty=50, is_preferred=True,
                ),
                SaleItem(
                    sale_id=1, product_id=4, quantity=999,
                    unit_price=Decimal("1.00"), unit_cost=Decimal("1.00"),
                ),
                StockMovement(
                    business_id=1, product_id=4, warehouse_id=1,
                    movement_type="adjustment", quantity_change=1,
                    quantity_before=0, quantity_after=1,
                    reference_type="adjustment", user_id=1,
                ),
            ]
        )
        db.commit()

        products = intelligence_service._load_products(db, 1)
        product_one = next(item for item in products if item["id"] == 1)
        assert product_one["category_name"] is None

        suppliers = intelligence_service._load_suppliers(db, 1)
        assert suppliers[1]["supplier_id"] == 1
        assert Decimal(suppliers[1]["unit_cost"]) == Decimal("9.00")

        first_activity = intelligence_service._load_first_activity(db, 1)
        assert 4 not in first_activity

    response = _get(client)
    assert response.status_code == 200, response.text
    category_names = {
        item["category_name"] for item in response.json()["inventory_by_category"]
    }
    assert "Other Category" not in category_names
    assert "Uncategorized" in category_names

    intelligence = client.get("/intelligence/summary")
    assert intelligence.status_code == 200, intelligence.text
    items = {
        item["product_id"]: item for item in intelligence.json()["items"]
    }
    assert 4 not in items
    assert items[1]["category_name"] is None
    assert items[1]["reorder_recommendation"]["supplier"]["supplier_id"] == 1


def test_dashboard_range_validation_is_structured_and_generated_at_is_utc(client, today):
    response = client.get("/dashboard/summary", params={"date_from": today.isoformat()})
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "invalid_dashboard_range"
    assert "provided together" in detail["message"]

    valid = _get(client, today, today)
    assert valid.status_code == 200
    assert valid.json()["range"]["generated_at"].endswith("Z") or valid.json()["range"]["generated_at"].endswith("+00:00")


def test_draft_purchase_trend_and_cancelled_sales_are_window_scoped(client, today):
    response = _get(client, today - timedelta(days=6), today)
    assert response.status_code == 200
    body = response.json()

    draft_points = [point for point in body["purchase_trend"] if point["draft_purchase_count"] > 0]
    assert draft_points
    assert sum(point["draft_purchase_value"] and 1 for point in draft_points) >= 1
    assert any(point["date"] == today.isoformat() and point["draft_purchase_value"] == "200.00" for point in body["purchase_trend"])

    # The cancelled sale in the fixture is inside this window but does not count.
    assert body["kpis"]["total_sales"] == "150.00"
    assert body["kpis"]["sales_count"] == 2
    assert all(point["sales_revenue"] != "70.00" for point in body["sales_trend"])


def test_dashboard_alert_counts_include_high_severity_alerts(today):
    intel = {
        "items": [
            {
                "product_id": 1,
                "name": "Critical item",
                "risk": {
                    "risk_category": "critical",
                    "risk_score": 95,
                    "reasons": ["Critical stock"],
                    "recommended_action": "Replenish now",
                },
                "reorder_recommendation": {
                    "needs_reorder": True,
                    "estimated_order_cost": None,
                    "explanation": ["Reorder now"],
                },
                "stockout_prediction": {"stockout_risk": "none"},
            },
            {
                "product_id": 2,
                "name": "Stockout item",
                "risk": {
                    "risk_category": "low_stock",
                    "risk_score": 70,
                    "reasons": ["Low stock"],
                    "recommended_action": "Review",
                },
                "reorder_recommendation": {
                    "needs_reorder": False,
                    "estimated_order_cost": None,
                    "explanation": [],
                },
                "stockout_prediction": {"stockout_risk": "high"},
            },
        ],
        "counts": {
            "critical": 1,
            "needs_reorder": 1,
            "dead_stock": 0,
            "slow_moving": 0,
            "excess": 0,
        },
    }
    alerts, counts = dashboard_service._alerts(intel, [], 0, [], today)
    assert counts["critical"] == 1
    assert counts["high"] == 2
    assert sum(1 for alert in alerts if alert["severity"] == "high") == 2
