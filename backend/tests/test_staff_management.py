"""Admin-only staff account management."""
import uuid

from fastapi.testclient import TestClient

STRONG_PASSWORD = "StaffPass-2026-Secure!"


def _new_email() -> str:
    return f"staff-{uuid.uuid4().hex[:12]}@stockiq.example.com"


def _create(client: TestClient, admin: dict[str, str], email: str, extra: dict | None = None):
    payload = {
        "email": email,
        "full_name": "Managed Staff",
        "password": STRONG_PASSWORD,
    }
    if extra:
        payload.update(extra)
    return client.post("/admin/staff", headers=admin, json=payload)


def test_admin_can_list_and_create_staff(client: TestClient, admin: dict[str, str]):
    email = _new_email()
    created = _create(client, admin, email)

    assert created.status_code == 201, created.text
    body = created.json()
    assert body["email"] == email
    assert body["role"] == "staff"
    assert body["is_active"] is True
    assert "password_hash" not in body
    assert "password" not in body

    listed = client.get("/admin/staff", headers=admin)
    assert listed.status_code == 200
    assert any(item["id"] == body["id"] for item in listed.json())
    assert all(item["role"] == "staff" for item in listed.json())
    assert all("password_hash" not in item for item in listed.json())


def test_admin_cannot_create_admin_via_extra_field(client: TestClient, admin: dict[str, str]):
    created = _create(client, admin, _new_email(), {"role": "admin"})

    assert created.status_code == 201
    assert created.json()["role"] == "staff"


def test_duplicate_email_is_rejected(client: TestClient, admin: dict[str, str]):
    email = _new_email()
    assert _create(client, admin, email).status_code == 201

    duplicate = _create(client, admin, email.upper())

    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "An account with this email already exists"


def test_staff_cannot_access_staff_management(client: TestClient, staff: dict[str, str]):
    assert client.get("/admin/staff", headers=staff).status_code == 403
    assert _create(client, staff, _new_email()).status_code == 403


def test_unauthenticated_staff_management_requests_are_rejected(client: TestClient):
    assert client.get("/admin/staff").status_code == 401
    assert client.post(
        "/admin/staff",
        json={"email": _new_email(), "full_name": "Anonymous", "password": STRONG_PASSWORD},
    ).status_code == 401


def test_admin_can_edit_activate_and_deactivate_staff(client: TestClient, admin: dict[str, str]):
    staff = _create(client, admin, _new_email()).json()

    edited = client.patch(
        f"/admin/staff/{staff['id']}",
        headers=admin,
        json={"full_name": "Renamed Staff"},
    )
    assert edited.status_code == 200
    assert edited.json()["full_name"] == "Renamed Staff"
    assert edited.json()["is_active"] is True

    deactivated = client.patch(
        f"/admin/staff/{staff['id']}", headers=admin, json={"is_active": False}
    )
    assert deactivated.status_code == 200
    assert deactivated.json()["is_active"] is False

    login_while_inactive = client.post(
        "/auth/login", json={"email": staff["email"], "password": STRONG_PASSWORD}
    )
    assert login_while_inactive.status_code == 401

    reactivated = client.patch(
        f"/admin/staff/{staff['id']}", headers=admin, json={"is_active": True}
    )
    assert reactivated.status_code == 200
    assert reactivated.json()["is_active"] is True

    login_after_reactivation = client.post(
        "/auth/login", json={"email": staff["email"], "password": STRONG_PASSWORD}
    )
    assert login_after_reactivation.status_code == 200


def test_admin_cannot_modify_an_admin_as_staff(client: TestClient, admin: dict[str, str]):
    admin_id = client.get("/auth/me", headers=admin).json()["id"]

    response = client.patch(
        f"/admin/staff/{admin_id}", headers=admin, json={"is_active": False}
    )

    assert response.status_code == 404
