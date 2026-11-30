"""Unified global search router across products, inventory, suppliers, purchases, and sales.

Tenant-isolated and scoped to the authenticated user's business_id.
"""
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user, default_warehouse
from ..models import Inventory, Product, Purchase, Sale, Supplier, User

router = APIRouter(prefix="/search", tags=["search"])


class SearchItem(BaseModel):
    id: str
    type: str  # "product" | "inventory" | "supplier" | "purchase" | "sale"
    title: str = ""
    subtitle: str
    url: str
    badge: str | None = None


class SearchResponse(BaseModel):
    query: str
    total: int
    items: list[SearchItem]


@router.get("", response_model=SearchResponse)
def global_search(
    q: str = Query(..., min_length=1, max_length=100),
    limit: int = Query(5, ge=1, le=20),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    query_str = q.strip()
    if not query_str:
        return SearchResponse(query="", total=0, items=[])

    like_pattern = f"%{query_str}%"
    bid = user.business_id
    results: list[SearchItem] = []

    # 1. Products
    products = db.scalars(
        select(Product)
        .where(
            Product.business_id == bid,
            or_(Product.name.like(like_pattern), Product.sku.like(like_pattern)),
        )
        .order_by(Product.is_active.desc(), Product.name)
        .limit(limit)
    ).all()

    for p in products:
        results.append(
            SearchItem(
                id=f"product:{p.id}",
                type="product",
                title=p.name,
                subtitle=f"SKU: {p.sku} · ₹{p.selling_price}",
                url=f"/products/{p.id}",
                badge="Active" if p.is_active else "Archived",
            )
        )

    # 2. Inventory (with default warehouse stock on hand)
    try:
        wh = default_warehouse(db, bid)
        inv_rows = db.execute(
            select(Product, func.coalesce(Inventory.quantity, 0).label("qty"))
            .outerjoin(
                Inventory,
                (Inventory.product_id == Product.id) & (Inventory.warehouse_id == wh.id),
            )
            .where(
                Product.business_id == bid,
                or_(Product.name.like(like_pattern), Product.sku.like(like_pattern)),
            )
            .order_by(Product.name)
            .limit(limit)
        ).all()

        for p, qty in inv_rows:
            stock_qty = int(qty or 0)
            status_badge = "Healthy"
            if stock_qty <= 0:
                status_badge = "Out of Stock"
            elif stock_qty <= p.reorder_point:
                status_badge = "Low Stock"

            results.append(
                SearchItem(
                    id=f"inventory:{p.id}",
                    type="inventory",
                    title=f"{p.name} (Stock)",
                    subtitle=f"{wh.name}: {stock_qty} {p.unit} on hand (Reorder at {p.reorder_point})",
                    url="/inventory",
                    badge=status_badge,
                )
            )
    except Exception:
        # If no default warehouse exists, skip inventory section safely
        pass

    # 3. Suppliers
    suppliers = db.scalars(
        select(Supplier)
        .where(
            Supplier.business_id == bid,
            or_(
                Supplier.name.like(like_pattern),
                Supplier.contact_name.like(like_pattern),
                Supplier.email.like(like_pattern),
            ),
        )
        .order_by(Supplier.is_active.desc(), Supplier.name)
        .limit(limit)
    ).all()

    for s in suppliers:
        contact_info = s.contact_name or s.email or s.phone or "No contact details"
        results.append(
            SearchItem(
                id=f"supplier:{s.id}",
                type="supplier",
                title=s.name,
                subtitle=f"Contact: {contact_info}",
                url="/suppliers",
                badge="Active" if s.is_active else "Inactive",
            )
        )

    # 4. Purchases (by ID or supplier name)
    purchase_cond = [Purchase.business_id == bid]
    if query_str.isdigit():
        purchase_cond.append(
            or_(
                Purchase.id == int(query_str),
                Purchase.supplier.has(Supplier.name.like(like_pattern)),
            )
        )
    else:
        purchase_cond.append(Purchase.supplier.has(Supplier.name.like(like_pattern)))

    purchases = db.scalars(
        select(Purchase)
        .where(*purchase_cond)
        .order_by(Purchase.id.desc())
        .limit(limit)
    ).all()

    for po in purchases:
        results.append(
            SearchItem(
                id=f"purchase:{po.id}",
                type="purchase",
                title=f"Purchase Order #{po.id}",
                subtitle=f"{po.supplier.name} · ₹{po.total_cost} · Ordered: {po.order_date.date()}",
                url="/purchases",
                badge=po.status.capitalize(),
            )
        )

    # 5. Sales (by ID or customer name)
    sale_cond = [Sale.business_id == bid]
    if query_str.isdigit():
        sale_cond.append(
            or_(
                Sale.id == int(query_str),
                Sale.customer_name.like(like_pattern),
            )
        )
    else:
        sale_cond.append(Sale.customer_name.like(like_pattern))

    sales = db.scalars(
        select(Sale)
        .where(*sale_cond)
        .order_by(Sale.id.desc())
        .limit(limit)
    ).all()

    for s in sales:
        cust = s.customer_name or "Walk-in Customer"
        results.append(
            SearchItem(
                id=f"sale:{s.id}",
                type="sale",
                title=f"Sale #{s.id}",
                subtitle=f"{cust} · ₹{s.total_amount} · {s.sold_at.strftime('%Y-%m-%d')}",
                url="/sales",
                badge=s.status.capitalize(),
            )
        )

    return SearchResponse(
        query=query_str,
        total=len(results),
        items=results,
    )
