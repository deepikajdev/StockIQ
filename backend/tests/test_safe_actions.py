"""Tests for safe delete, archive, and deactivation rules."""
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db import Base, get_db
from app.deps import admin_only, current_user
from app.main import app
from app.models import (
    Business,
    Category,
    Inventory,
    Product,
    Purchase,
    Role,
    Sale,
    SaleItem,
    StockMovement,
    Supplier,
    User,
    Warehouse,
)


@pytest.fixture()
def seeded_actions_db(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'actions_test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    with Session() as db:
        db.add_all(
            [
                Business(id=1, name="Safe Action Store"),
                Role(id=1, name="admin"),
                Role(id=2, name="staff"),
            ]
        )
        db.flush()

        admin_user = User(
            id=1, business_id=1, role_id=1, email="admin@safe.example.com",
            full_name="Admin", password_hash="x", is_active=True
        )
        db.add(admin_user)

        wh = Warehouse(id=1, business_id=1, name="Main Warehouse", is_default=True)
        db.add(wh)

        cat_used = Category(id=1, business_id=1, name="Used Category")
        cat_empty = Category(id=2, business_id=1, name="Empty Category")
        db.add_all([cat_used, cat_empty])
        db.flush()

        sup_used = Supplier(id=1, business_id=1, name="Supplier With POs", is_active=True)
        sup_empty = Supplier(id=2, business_id=1, name="Supplier Without POs", is_active=True)
        db.add_all([sup_used, sup_empty])
        db.flush()

        # Product with history
        p_hist = Product(
            id=1, business_id=1, category_id=1, sku="HIST-1", name="Product With Sales",
            unit="pcs", selling_price=Decimal("20.00"), cost_price=Decimal("10.00"),
            reorder_point=5, safety_stock=2, is_active=True
        )
        # Unused Product
        p_fresh = Product(
            id=2, business_id=1, category_id=1, sku="FRESH-1", name="Product Without History",
            unit="pcs", selling_price=Decimal("30.00"), cost_price=Decimal("15.00"),
            reorder_point=5, safety_stock=2, is_active=True
        )
        db.add_all([p_hist, p_fresh])
        db.flush()

        now = datetime.now(timezone.utc).replace(tzinfo=None)

        # Movement and sale for p_hist
        sm = StockMovement(
            id=1, business_id=1, product_id=1, warehouse_id=1, movement_type="sale",
            quantity_change=-2, quantity_before=10, quantity_after=8,
            created_at=now, user_id=1
        )
        s = Sale(
            id=1, business_id=1, warehouse_id=1, status="completed",
            customer_name="Client", total_amount=Decimal("40.00"),
            sold_at=now, created_by=1
        )
        db.add_all([sm, s])
        db.flush()

        si = SaleItem(id=1, sale_id=1, product_id=1, quantity=2, unit_price=Decimal("20.00"), unit_cost=Decimal("10.00"))
        db.add(si)

        # Purchase for sup_used
        po = Purchase(
            id=1, business_id=1, supplier_id=1, warehouse_id=1, status="received",
            order_date=now, total_cost=Decimal("100.00"), created_by=1
        )
        db.add(po)
        db.commit()

    return Session


@pytest.fixture()
def client(seeded_actions_db):
    Session = seeded_actions_db

    def _get_db_override():
        with Session() as s:
            yield s

    def _admin_override():
        with Session() as s:
            return s.get(User, 1)

    app.dependency_overrides[get_db] = _get_db_override
    app.dependency_overrides[current_user] = _admin_override
    app.dependency_overrides[admin_only] = _admin_override
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_category_delete_succeeds_when_unused(client):
    res = client.delete("/categories/2")
    assert res.status_code == 200
    assert res.json()["status"] == "deleted"


def test_category_delete_blocked_when_products_exist(client):
    res = client.delete("/categories/1")
    assert res.status_code == 409
    assert "associated with it" in res.json()["detail"]


def test_product_soft_deactivates_when_has_history(client):
    # Default delete without ?hard=true deactivates
    res = client.delete("/products/1")
    assert res.status_code == 200
    assert res.json()["is_active"] is False


def test_product_hard_delete_blocked_when_has_history(client):
    res = client.delete("/products/1", params={"hard": "true"})
    assert res.status_code == 409
    assert "historical movements" in res.json()["detail"]


def test_product_hard_delete_allowed_when_unused(client):
    res = client.delete("/products/2", params={"hard": "true"})
    assert res.status_code == 200
    assert res.json()["status"] == "deleted"


def test_supplier_soft_deactivates_when_has_purchases(client):
    res = client.delete("/suppliers/1")
    assert res.status_code == 200
    assert res.json()["is_active"] is False


def test_supplier_hard_delete_blocked_when_has_purchases(client):
    res = client.delete("/suppliers/1", params={"hard": "true"})
    assert res.status_code == 409
    assert "purchase order" in res.json()["detail"]


def test_supplier_hard_delete_allowed_when_unused(client):
    res = client.delete("/suppliers/2", params={"hard": "true"})
    assert res.status_code == 200
    assert res.json()["status"] == "deleted"
