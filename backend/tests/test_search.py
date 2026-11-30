"""Tests for the global search endpoint."""
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db import Base, get_db
from app.deps import current_user
from app.main import app
from app.models import (
    Business,
    Category,
    Inventory,
    Product,
    Purchase,
    Role,
    Sale,
    Supplier,
    User,
    Warehouse,
)


@pytest.fixture()
def seeded_search_db(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'search_test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with Session() as db:
        db.add_all(
            [
                Business(id=1, name="My Store"),
                Business(id=2, name="Competitor Store"),
                Role(id=1, name="admin"),
                Role(id=2, name="staff"),
            ]
        )
        db.flush()

        admin_user = User(
            id=1, business_id=1, role_id=1, email="admin@store.example.com",
            full_name="Store Admin", password_hash="x", is_active=True
        )
        competitor_user = User(
            id=2, business_id=2, role_id=1, email="admin@competitor.example.com",
            full_name="Competitor Admin", password_hash="x", is_active=True
        )
        db.add_all([admin_user, competitor_user])

        wh1 = Warehouse(id=1, business_id=1, name="Main Warehouse", is_default=True)
        wh2 = Warehouse(id=2, business_id=2, name="Other Warehouse", is_default=True)
        db.add_all([wh1, wh2])

        cat = Category(id=1, business_id=1, name="Stationery")
        db.add(cat)
        db.flush()

        sup1 = Supplier(
            id=1, business_id=1, name="Acme Supplies", contact_name="Alice Smith",
            email="alice@acme.example.com", is_active=True
        )
        sup2 = Supplier(
            id=2, business_id=2, name="Acme Secret Branch", contact_name="Bob Jones",
            email="bob@acme-secret.example.com", is_active=True
        )
        db.add_all([sup1, sup2])
        db.flush()

        p1 = Product(
            id=1, business_id=1, category_id=1, sku="PEN-BLUE", name="Blue Ballpoint Pen",
            unit="pcs", selling_price=Decimal("15.00"), cost_price=Decimal("10.00"),
            reorder_point=10, safety_stock=5, is_active=True
        )
        p2 = Product(
            id=2, business_id=1, category_id=1, sku="PEN-RED", name="Red Ballpoint Pen",
            unit="pcs", selling_price=Decimal("15.00"), cost_price=Decimal("10.00"),
            reorder_point=5, safety_stock=2, is_active=False
        )
        p_other = Product(
            id=3, business_id=2, category_id=None, sku="PEN-SECRET", name="Secret Blue Pen",
            unit="pcs", selling_price=Decimal("20.00"), cost_price=Decimal("12.00"),
            reorder_point=5, safety_stock=2, is_active=True
        )
        db.add_all([p1, p2, p_other])
        db.flush()

        db.add_all([
            Inventory(product_id=1, warehouse_id=1, quantity=25),
            Inventory(product_id=2, warehouse_id=1, quantity=0),
            Inventory(product_id=3, warehouse_id=2, quantity=100),
        ])

        now = datetime.now(timezone.utc).replace(tzinfo=None)
        po1 = Purchase(
            id=101, business_id=1, supplier_id=1, warehouse_id=1, status="draft",
            order_date=now, total_cost=Decimal("250.00"), notes="Urgent replenishment",
            created_by=1
        )
        po_other = Purchase(
            id=202, business_id=2, supplier_id=2, warehouse_id=2, status="draft",
            order_date=now, total_cost=Decimal("999.00"), notes="Competitor order",
            created_by=2
        )
        db.add_all([po1, po_other])

        s1 = Sale(
            id=501, business_id=1, warehouse_id=1, status="completed",
            customer_name="Corporate Client", total_amount=Decimal("150.00"),
            sold_at=now, created_by=1
        )
        s_other = Sale(
            id=602, business_id=2, warehouse_id=2, status="completed",
            customer_name="Secret Client", total_amount=Decimal("999.00"),
            sold_at=now, created_by=2
        )
        db.add_all([s1, s_other])
        db.commit()

    return Session


@pytest.fixture()
def client(seeded_search_db):
    Session = seeded_search_db

    def _get_db_override():
        with Session() as s:
            yield s

    def _current_user_override():
        with Session() as s:
            return s.get(User, 1)

    app.dependency_overrides[get_db] = _get_db_override
    app.dependency_overrides[current_user] = _current_user_override
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_global_search_finds_products_by_name_and_sku(client):
    res = client.get("/search", params={"q": "PEN"})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] > 0

    item_ids = [item["id"] for item in data["items"]]
    assert "product:1" in item_ids
    assert "product:2" in item_ids
    assert "product:3" not in item_ids  # Tenant isolated


def test_global_search_finds_inventory_stock(client):
    res = client.get("/search", params={"q": "Blue Ballpoint"})
    assert res.status_code == 200
    data = res.json()

    inv_items = [i for i in data["items"] if i["type"] == "inventory"]
    assert len(inv_items) >= 1
    assert "25 pcs on hand" in inv_items[0]["subtitle"]
    assert inv_items[0]["badge"] == "Healthy"


def test_global_search_finds_suppliers(client):
    res = client.get("/search", params={"q": "Acme"})
    assert res.status_code == 200
    data = res.json()

    supplier_items = [i for i in data["items"] if i["type"] == "supplier"]
    assert len(supplier_items) == 1
    assert supplier_items[0]["title"] == "Acme Supplies"
    assert "Acme Secret Branch" not in [i["title"] for i in supplier_items]


def test_global_search_finds_purchases_and_sales(client):
    # Search purchase by ID
    res = client.get("/search", params={"q": "101"})
    assert res.status_code == 200
    data = res.json()
    assert any(i["id"] == "purchase:101" for i in data["items"])
    assert not any(i["id"] == "purchase:202" for i in data["items"])

    # Search sale by customer name
    res_sale = client.get("/search", params={"q": "Corporate"})
    assert res_sale.status_code == 200
    data_sale = res_sale.json()
    assert any(i["id"] == "sale:501" for i in data_sale["items"])
    assert not any(i["id"] == "sale:602" for i in data_sale["items"])


def test_global_search_empty_and_whitespace(client):
    res = client.get("/search", params={"q": "   "})
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 0
    assert len(data["items"]) == 0
