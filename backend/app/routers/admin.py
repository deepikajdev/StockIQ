"""Admin-only account management. Uses the existing User/Role tables."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import admin_only
from ..models import Role, User
from ..schemas import StaffCreateIn, StaffUpdateIn, StaffUserOut
from ..security import hash_password
from ..services.audit import audit

router = APIRouter(prefix="/admin", tags=["admin"])


def _staff_out(user: User) -> StaffUserOut:
    return StaffUserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role.name,
        business_id=user.business_id,
        is_active=user.is_active,
        created_at=user.created_at,
    )


def _staff_role(db: Session) -> Role:
    role = db.scalar(select(Role).where(Role.name == "staff"))
    if not role:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "Staff role is not configured")
    return role


def _target_staff(db: Session, business_id: int, user_id: int) -> User:
    target = db.scalar(
        select(User).where(User.id == user_id, User.business_id == business_id)
    )
    if not target or target.role.name != "staff":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Staff account not found")
    return target


@router.get("/staff", response_model=list[StaffUserOut])
def list_staff(
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    return [
        _staff_out(row)
        for row in db.scalars(
            select(User)
            .join(Role)
            .where(User.business_id == admin.business_id, Role.name == "staff")
            .order_by(User.email)
        ).all()
    ]


@router.post("/staff", response_model=StaffUserOut, status_code=status.HTTP_201_CREATED)
def create_staff(
    body: StaffCreateIn,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    role = _staff_role(db)
    staff = User(
        business_id=admin.business_id,
        role_id=role.id,
        email=body.email,
        full_name=body.full_name,
        password_hash=hash_password(body.password),
        is_active=True,
    )
    db.add(staff)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")

    audit(db, admin, "staff.create", "user", staff.id, {"email": staff.email})
    db.commit()
    db.refresh(staff)
    return _staff_out(staff)


@router.patch("/staff/{user_id}", response_model=StaffUserOut)
def update_staff(
    user_id: int,
    body: StaffUpdateIn,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    target = _target_staff(db, admin.business_id, user_id)
    if body.is_active is False and target.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot deactivate your own account")

    changed = False
    details: dict[str, object] = {}
    if body.full_name is not None and body.full_name != target.full_name:
        target.full_name = body.full_name
        details["full_name_changed"] = True
        changed = True
    if body.is_active is not None and body.is_active != target.is_active:
        target.is_active = body.is_active
        details["is_active"] = body.is_active
        changed = True

    if changed:
        action = "staff.update"
        if "is_active" in details:
            action = "staff.activate" if details["is_active"] else "staff.deactivate"
        audit(db, admin, action, "user", target.id, details)
        db.commit()
        db.refresh(target)
    return _staff_out(target)
