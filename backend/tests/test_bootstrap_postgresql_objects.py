"""Bootstrap gating tests for PostgreSQL object installation."""

from types import SimpleNamespace

from pydantic import SecretStr

from scripts import bootstrap


class _FakeSession:
    """Minimal session double that never opens a database connection."""

    def __init__(self):
        self.added = []
        self.flush_calls = 0
        self.commit_calls = 0

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def scalar(self, statement):
        return None

    def add(self, obj):
        self.added.append(obj)

    def flush(self):
        self.flush_calls += 1

    def commit(self):
        self.commit_calls += 1


def _patch_runtime(monkeypatch, *, production: bool):
    calls = {"create_all": 0, "install_objects": 0}
    session = _FakeSession()

    def fake_create_all(engine):
        calls["create_all"] += 1

    def fake_install_postgresql_objects(engine):
        calls["install_objects"] += 1

    monkeypatch.setattr(
        bootstrap,
        "settings",
        SimpleNamespace(
            is_production=production,
            admin_password=(
                SecretStr("Admin!Bootstrap-Passphrase-2026") if production else None
            ),
            staff_password=(
                SecretStr("Staff!Bootstrap-Passphrase-2026") if production else None
            ),
        ),
    )
    monkeypatch.setattr(bootstrap.Base.metadata, "create_all", fake_create_all)
    monkeypatch.setattr(
        bootstrap, "install_postgresql_objects", fake_install_postgresql_objects
    )
    monkeypatch.setattr(bootstrap, "SessionLocal", lambda: session)
    monkeypatch.setattr(bootstrap, "hash_password", lambda raw: f"hashed:{len(raw)}")
    for name in ("ADMIN_PASSWORD", "STAFF_PASSWORD", "BUSINESS_NAME"):
        monkeypatch.delenv(name, raising=False)
    return calls, session


def test_postgresql_object_gate_follows_environment(monkeypatch):
    monkeypatch.setattr(bootstrap, "settings", SimpleNamespace(is_production=False))
    assert bootstrap._should_install_postgresql_objects() is True

    monkeypatch.setattr(bootstrap, "settings", SimpleNamespace(is_production=True))
    assert bootstrap._should_install_postgresql_objects() is False


def test_development_bootstrap_still_installs_postgresql_objects(monkeypatch):
    calls, session = _patch_runtime(monkeypatch, production=False)

    bootstrap.run()

    assert calls == {"create_all": 1, "install_objects": 1}
    assert session.commit_calls == 1


def test_production_bootstrap_skips_postgresql_object_installation(monkeypatch):
    calls, session = _patch_runtime(monkeypatch, production=True)

    bootstrap.run()

    assert calls["create_all"] == 1
    assert calls["install_objects"] == 0
    assert session.commit_calls == 1
    assert session.flush_calls >= 1

    added_types = [type(obj).__name__ for obj in session.added]
    assert added_types.count("Business") == 1
    assert added_types.count("Role") == 2
    assert added_types.count("Warehouse") == 1
    assert added_types.count("User") == 2

    roles = [obj for obj in session.added if isinstance(obj, bootstrap.models.Role)]
    assert [role.name for role in roles] == ["admin", "staff"]

    warehouses = [
        obj for obj in session.added if isinstance(obj, bootstrap.models.Warehouse)
    ]
    assert warehouses[0].is_default is True

    users = [obj for obj in session.added if isinstance(obj, bootstrap.models.User)]
    assert {user.email for user in users} == {
        "admin@stockiq.example.com",
        "staff@stockiq.example.com",
    }
