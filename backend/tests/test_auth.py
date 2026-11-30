"""Login, session restoration, and expired-token behaviour."""
from datetime import datetime, timedelta, timezone
import uuid

import jwt
from fastapi.testclient import TestClient

from app.config import settings
from app.security import hash_password, password_version

STRONG_PASSWORD = "StaffPass-2026-Secure!"


def _login(client: TestClient, email: str, password: str):
    return client.post("/auth/login", json={"email": email, "password": password})


def _create_staff(client: TestClient, admin_headers: dict[str, str]):
    email = f"auth-{uuid.uuid4().hex[:12]}@stockiq.example.com"
    response = client.post(
        "/admin/staff",
        headers=admin_headers,
        json={"email": email, "full_name": "Auth Test Staff", "password": STRONG_PASSWORD},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_valid_admin_login(client: TestClient, admin: dict[str, str]):
    user = client.get("/auth/me", headers=admin).json()
    assert user["role"] == "admin"

    response = _login(client, "admin@stockiq.example.com", "admin12345")

    assert response.status_code == 200
    assert response.json()["user"]["role"] == "admin"
    assert response.json()["access_token"]


def test_valid_staff_login(client: TestClient, staff: dict[str, str]):
    user = client.get("/auth/me", headers=staff).json()
    assert user["role"] == "staff"

    response = _login(client, "staff@stockiq.example.com", "staff12345")

    assert response.status_code == 200
    assert response.json()["user"]["role"] == "staff"


def test_invalid_password_returns_credential_error(client: TestClient):
    response = _login(client, "admin@stockiq.example.com", "definitely-wrong-password")

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password"


def test_invalid_email_format_is_rejected(client: TestClient):
    response = client.post("/auth/login", json={"email": "not-an-email", "password": "x"})

    assert response.status_code == 422


def test_missing_credentials_are_rejected(client: TestClient):
    assert client.post("/auth/login", json={}).status_code == 422
    assert client.get("/auth/me").status_code == 401


def test_inactive_user_cannot_log_in(client: TestClient, admin: dict[str, str]):
    staff = _create_staff(client, admin)
    deactivated = client.patch(
        f"/admin/staff/{staff['id']}", headers=admin, json={"is_active": False}
    )
    assert deactivated.status_code == 200

    response = _login(client, staff["email"], STRONG_PASSWORD)

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password"


def test_expired_jwt_is_rejected(client: TestClient, admin: dict[str, str]):
    staff = _create_staff(client, admin)
    expired_payload = {
        "sub": str(staff["id"]),
        "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
        "pwd": password_version(hash_password(STRONG_PASSWORD)),
    }
    token = jwt.encode(expired_payload, settings.jwt_secret_value, algorithm="HS256")

    response = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401
    assert response.json()["detail"] == "Not authenticated"
