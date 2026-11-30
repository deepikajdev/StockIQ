"""Self-service password change and JWT invalidation."""
import uuid

from fastapi.testclient import TestClient

OLD_PASSWORD = "OldPass-2026-Secure!"
NEW_PASSWORD = "NewPass-2026-Secure!"


def _staff_with_token(client: TestClient, admin: dict[str, str]):
    email = f"password-{uuid.uuid4().hex[:12]}@stockiq.example.com"
    created = client.post(
        "/admin/staff",
        headers=admin,
        json={"email": email, "full_name": "Password Test Staff", "password": OLD_PASSWORD},
    )
    assert created.status_code == 201, created.text
    login = client.post("/auth/login", json={"email": email, "password": OLD_PASSWORD})
    assert login.status_code == 200
    return email, {"Authorization": f"Bearer {login.json()['access_token']}"}


def _change(client: TestClient, headers: dict[str, str], current: str, new: str, confirm: str):
    return client.post(
        "/auth/change-password",
        headers=headers,
        json={
            "current_password": current,
            "new_password": new,
            "confirm_password": confirm,
        },
    )


def test_incorrect_current_password_is_rejected(client: TestClient, admin: dict[str, str]):
    email, headers = _staff_with_token(client, admin)

    response = _change(client, headers, "not-the-current-password", NEW_PASSWORD, NEW_PASSWORD)

    assert response.status_code == 400
    assert response.json()["detail"] == "Current password is incorrect"
    assert client.post("/auth/login", json={"email": email, "password": OLD_PASSWORD}).status_code == 200


def test_invalid_new_password_is_rejected(client: TestClient, admin: dict[str, str]):
    _, headers = _staff_with_token(client, admin)

    assert _change(client, headers, OLD_PASSWORD, "short1", "short1").status_code == 422
    assert _change(client, headers, OLD_PASSWORD, "lettersOnlyHere", "lettersOnlyHere").status_code == 422
    assert _change(client, headers, OLD_PASSWORD, NEW_PASSWORD, "different-Confirmation1").status_code == 422


def test_successful_password_change_invalidates_existing_token(client: TestClient, admin: dict[str, str]):
    email, headers = _staff_with_token(client, admin)

    response = _change(client, headers, OLD_PASSWORD, NEW_PASSWORD, NEW_PASSWORD)

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert client.get("/auth/me", headers=headers).status_code == 401
    assert client.post("/auth/login", json={"email": email, "password": OLD_PASSWORD}).status_code == 401

    relogin = client.post("/auth/login", json={"email": email, "password": NEW_PASSWORD})
    assert relogin.status_code == 200
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {relogin.json()['access_token']}"}).status_code == 200


def test_password_endpoints_require_authentication(client: TestClient):
    response = client.post(
        "/auth/change-password",
        json={
            "current_password": OLD_PASSWORD,
            "new_password": NEW_PASSWORD,
            "confirm_password": NEW_PASSWORD,
        },
    )

    assert response.status_code == 401
