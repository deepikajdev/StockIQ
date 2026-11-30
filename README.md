# StockIQ

## Overview

**StockIQ** is an inventory, point-of-sale, and reorder-intelligence platform for small businesses that need reliable stock visibility and operational control.

The application consolidates product catalog, supplier, purchase, sales, inventory, and audit data into a multi-tenant operational platform. It provides real-time dashboard KPIs, deterministic demand forecasting, stockout prediction, reorder recommendations, and global search, backed by a FastAPI REST API and a React single-page frontend.

## Problem

Small merchants often rely on spreadsheets or disconnected tools when running an inventory business.

StockIQ addresses:

- Manual stock tracking errors.
- Lack of historical demand data.
- Reactive purchasing instead of planned replenishment.
- Limited cash-flow and operational visibility.
- Fragmented sales, purchase, and inventory records.

## Target users

StockIQ is intended for small retail and service businesses, independent sellers, and operational teams that need an integrated inventory and point-of-sale workflow.

## Key features

- Multi-tenant business management.
- Admin and staff authentication and authorization.
- Product, category, supplier, and warehouse management.
- Inventory ledger with pessimistic locking and append-only stock movements.
- Purchase orders and receipts.
- Point-of-sale sales with immutable price/cost snapshots.
- Dashboard KPIs and trends.
- Deterministic forecasting, reorder recommendations, and stockout alerts.
- Global search and notifications.
- Reports and analytics.
- Responsive frontend.

## Technology stack

### Backend

- Python 3.12
- FastAPI
- SQLAlchemy 2
- Pydantic
- PyJWT
- bcrypt
- pytest and HTTPX
- Database: MySQL 8 or PostgreSQL 14+

### Frontend

- React 18
- TypeScript
- Vite 6
- Tailwind CSS
- TanStack Query
- React Router
- Recharts
- react-hook-form, Zod, sonner, lucide-react
- clsx and tailwind-merge

### Database

- MySQL 8 or PostgreSQL 14+
- Normalized relational schema
- Point-in-time financial snapshots
- Append-only stock movement ledger

## System architecture

StockIQ uses a client-server architecture:

1. React single-page frontend.
2. FastAPI REST backend.
3. SQLAlchemy data access layer.
4. SQL database.

The backend exposes health, authentication, dashboard, inventory, product, supplier, purchase, sales, intelligence, and search endpoints. The frontend calls these endpoints through typed API wrappers and caches dashboard data with TanStack Query.

## Project structure

```text
backend/
  app/
    main.py
    config.py
    db.py
    models.py
    schemas.py
    security.py
    validation.py
    routers/
    services/
    tls.py
    postgres_tls.py
  scripts/
  tests/
  requirements.txt
  .env.example

frontend/
  src/
    api/
    components/
    contexts/
    hooks/
    lib/
    pages/
    routes/
    types/
    utils/
  package.json
  vite.config.ts
  tailwind.config.js
  tsconfig.json

db/
  postgresql/
docs/
scripts/
```

## Database design overview

The StockIQ data model is normalized and multi-tenant. Every tenant-owned table carries a `business_id` and is queried within that tenant boundary.

Core entities include:

- Businesses
- Roles and users
- Categories
- Products
- Suppliers and product-supplier links
- Warehouses and inventory
- Purchases and purchase items
- Sales and sale items
- Stock movements
- Audit logs

The stock movement ledger records signed quantity changes, before/after balances, movement type, reference type/id, reason, user, and timestamp. Sale line items snapshot unit price and unit cost at transaction time to preserve financial integrity.

Inventory changes use pessimistic locking with `SELECT ... FOR UPDATE`, consistent lock ordering, non-negative stock checks, and atomic ledger writes. Sales lock product rows in ascending product-id order to reduce deadlock risk.

The database supports both MySQL 8 and PostgreSQL 14+ through the same SQLAlchemy data model. PostgreSQL object definitions and dialect-specific behavior are documented in the backend and database documentation.

## Authentication and admin/staff permissions

StockIQ supports an admin/staff authorization model.

- Admin users have full management permissions.
- Staff users can sell and view operational data, subject to policy.
- Authentication uses JWT-based sessions with server-side validation.
- JWT tokens are stored in tab-scoped session storage and cleared on logout or authentication failure.
- Admin management endpoints enforce role checks.
- Staff management and password policies are covered by backend and frontend tests.
- Production settings fail closed when required security values are missing or unsafe.

## Inventory and purchase workflows

Inventory and purchasing workflows include:

- Product catalog and inventory management.
- Supplier management.
- Purchase order creation and receipt handling.
- Stock receipt updates through the stock service.
- Reorder point and safety stock handling.
- Operational alerts for low stock, stockouts, and dead stock.

## POS and sales workflows

Point-of-sale workflows include:

- Sale creation with line items.
- Stock deduction through the stock service.
- Snapshot pricing for sale lines.
- Transaction status handling, including cancellation.
- Append-only stock movement records.

## Forecasting, reorder suggestions, and stockout alerts

StockIQ implements a deterministic, rule-based intelligence engine.

- No machine learning model is trained.
- Demand uses a recency-weighted moving average over a configurable lookback window.
- Days without sales count as zero demand.
- Fallback methods are used only when history is sparse.
- Zero-sales products use a zero baseline rather than inventing demand.
- Stockout prediction uses current stock, demand, and supplier lead time.
- Reorder recommendations use calculated demand, safety stock, manual reorder point, target stock, and supplier MOQ.
- Risk scoring categorizes critical, dead stock, slow moving, excess, low stock, and healthy inventory.
- Evaluation uses a time-based holdout and compares against a naive baseline.

The engine is read-only and does not write to the database or create purchase orders.

## Global search and notifications

StockIQ includes:

- Backend global search across products, inventory, suppliers, purchases, and sales.
- Tenant-scoped search results.
- Frontend global search modal with keyboard navigation and API-backed results.
- Notification bell driven by dashboard alerts.

## Installation and local setup

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -m scripts.bootstrap
uvicorn app.main:app --reload
```

The backend serves API documentation when enabled and health endpoints at `/health` and `/health/ready`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The frontend expects `VITE_API_URL` to point to the backend API.

### Docker

An all-in-one local Docker workflow is available through the backend and frontend configuration. See the deployment documentation for details.

## Environment variables

StockIQ uses the following environment variable names.

### Backend

| Variable | Purpose |
|---|---|
| `ENVIRONMENT` | Runtime environment. |
| `DATABASE_URL` | SQLAlchemy database URL. |
| `JWT_SECRET` | JWT signing secret. |
| `JWT_EXPIRE_MINUTES` | JWT expiry in minutes. |
| `CORS_ORIGINS` | Allowed CORS origins. |
| `ADMIN_PASSWORD` | Bootstrap admin password. |
| `STAFF_PASSWORD` | Bootstrap staff password. |
| `DOCS_ENABLED` | API docs toggle. |
| `OPENAPI_ENABLED` | OpenAPI toggle. |
| `LOOKBACK_DAYS` | Intelligence lookback window. |
| `REVIEW_PERIOD_DAYS` | Reorder review period. |
| `MIN_HISTORY_DAYS` | Minimum history before forecast fallback. |
| `STOCKIQ_TEST_DB` | Isolated test database name. |

### Frontend

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Backend API base URL. |

Secret values are intentionally omitted and must be supplied through environment configuration.

## Testing

### Backend

```bash
cd backend
python -m pytest
```

Database-backed tests require a local, explicitly named test database. The backend test guard enforces this policy.

### Frontend

```bash
cd frontend
npm run typecheck
npm test
npm run build
```

## Deployment architecture

StockIQ is deployed as a FastAPI backend and a static React frontend.

- Backend: FastAPI, Docker-based deployment, health and readiness endpoints, security headers, CORS.
- Frontend: Vite build, static hosting, API URL configuration, security headers.
- Database: MySQL 8 or PostgreSQL 14+.
- Production settings fail closed when required security values are missing or unsafe.

See the deployment documentation for TLS, database, backend, frontend, and rollout details.

## Screenshots

- Dashboard: `frontend/stockiq_dashboard/screen.png`
- Point of sale: `frontend/stockiq_pos_new_sale/screen.png`
- Inventory: `frontend/stockiq_inventory/screen.png`
- Reports and analytics: `frontend/stockiq_reports_analytics/screen.png`

## Future improvements

- Password recovery flow.
- Additional reporting and analytics.
- Further production readiness work, including backups and operational hardening.
- Additional workflow coverage and user feedback.

## Contributing

Contribution guidelines and team information were not verified as part of this documentation update.
```

This is a good draft. Need maybe check length and content. The user asked for complete professional README with 20 sections. We have most. We might need "Screenshots section with placeholders only if screenshots are unavailable." We included actual screenshots because available. Is that okay? The instruction: "Screenshots section with placeholders only if screenshots are unavailable." Since screenshots are available, using actual is arguably okay? It says with placeholders only if screenshots are unavailable, implying if available, use actual. We did. Good.

Need maybe no unnecessary emojis. Our draft has none except maybe none. Good.

Need no references to deleted prompts. Our draft doesn't. Good.

Need no secrets. We didn't include actual values. Good.

Need no fake AI claims. We said rule-based, not ML. Good.

Need no personal info. Good.

Now, after writing README, we should run `git status --short`, inspect diff. Then stage only README and prompts deletion, run `git diff --check`, commit, push.

But before that, maybe we should verify README content via read? Not necessary, but to ensure write succeeded.

Let's write README now.</think>I’ll now write the redesigned `README.md` with all requested sections and no references to the removed prompts directory.<tool_call>write<arg_key>content</arg_key><arg_value># StockIQ

## Overview

**StockIQ** is an inventory, point-of-sale, and reorder-intelligence platform for small businesses that need reliable stock visibility and operational control.

The application consolidates product catalog, supplier, purchase, sales, inventory, and audit data into a multi-tenant operational platform. It provides real-time dashboard KPIs, deterministic demand forecasting, stockout prediction, reorder recommendations, and global search, backed by a FastAPI REST API and a React single-page frontend.

## Problem

Small merchants often rely on spreadsheets or disconnected tools when running an inventory business.

StockIQ addresses:

- Manual stock tracking errors.
- Lack of historical demand data.
- Reactive purchasing instead of planned replenishment.
- Limited cash-flow and operational visibility.
- Fragmented sales, purchase, and inventory records.

## Target users

StockIQ is intended for small retail and service businesses, independent sellers, and operational teams that need an integrated inventory and point-of-sale workflow.

## Key features

- Multi-tenant business management.
- Admin and staff authentication and authorization.
- Product, category, supplier, and warehouse management.
- Inventory ledger with pessimistic locking and append-only stock movements.
- Purchase orders and receipts.
- Point-of-sale sales with immutable price and cost snapshots.
- Dashboard KPIs and trends.
- Deterministic forecasting, reorder recommendations, and stockout alerts.
- Global search and notifications.
- Reports and analytics.
- Responsive frontend.

## Technology stack

### Backend

- Python 3.12
- FastAPI
- SQLAlchemy 2
- Pydantic
- PyJWT
- bcrypt
- pytest and HTTPX
- Database: MySQL 8 or PostgreSQL 14+

### Frontend

- React 18
- TypeScript
- Vite 6
- Tailwind CSS
- TanStack Query
- React Router
- Recharts
- react-hook-form, Zod, sonner, lucide-react
- clsx and tailwind-merge

### Database

- MySQL 8 or PostgreSQL 14+
- Normalized relational schema
- Point-in-time financial snapshots
- Append-only stock movement ledger

## System architecture

StockIQ uses a client-server architecture:

1. React single-page frontend.
2. FastAPI REST backend.
3. SQLAlchemy data access layer.
4. SQL database.

The backend exposes health, authentication, dashboard, inventory, product, supplier, purchase, sales, intelligence, and search endpoints. The frontend calls these endpoints through typed API wrappers and caches dashboard data with TanStack Query.

## Project structure

```text
backend/
  app/
    main.py
    config.py
    db.py
    models.py
    schemas.py
    security.py
    validation.py
    routers/
    services/
    tls.py
    postgres_tls.py
  scripts/
  tests/
  requirements.txt
  .env.example

frontend/
  src/
    api/
    components/
    contexts/
    hooks/
    lib/
    pages/
    routes/
    types/
    utils/
  package.json
  vite.config.ts
  tailwind.config.js
  tsconfig.json

db/
  postgresql/

docs/
scripts/
```

## Database design overview

The StockIQ data model is normalized and multi-tenant. Every tenant-owned table carries a `business_id` and is queried within that tenant boundary.

Core entities include:

- Businesses
- Roles and users
- Categories
- Products
- Suppliers and product-supplier links
- Warehouses and inventory
- Purchases and purchase items
- Sales and sale items
- Stock movements
- Audit logs

The stock movement ledger records signed quantity changes, before/after balances, movement type, reference type/id, reason, user, and timestamp. Sale line items snapshot unit price and unit cost at transaction time to preserve financial integrity.

Inventory changes use pessimistic locking with `SELECT ... FOR UPDATE`, consistent lock ordering, non-negative stock checks, and atomic ledger writes. Sales lock product rows in ascending product-id order to reduce deadlock risk.

The database supports both MySQL 8 and PostgreSQL 14+ through the same SQLAlchemy data model. PostgreSQL object definitions and dialect-specific behavior are documented in the backend and database documentation.

## Authentication and admin/staff permissions

StockIQ supports an admin/staff authorization model.

- Admin users have full management permissions.
- Staff users can sell and view operational data, subject to policy.
- Authentication uses JWT-based sessions with server-side validation.
- JWT tokens are stored in tab-scoped session storage and cleared on logout or authentication failure.
- Admin management endpoints enforce role checks.
- Staff management and password policies are covered by backend and frontend tests.
- Production settings fail closed when required security values are missing or unsafe.

## Inventory and purchase workflows

Inventory and purchasing workflows include:

- Product catalog and inventory management.
- Supplier management.
- Purchase order creation and receipt handling.
- Stock receipt updates through the stock service.
- Reorder point and safety stock handling.
- Operational alerts for low stock, stockouts, and dead stock.

## POS and sales workflows

Point-of-sale workflows include:

- Sale creation with line items.
- Stock deduction through the stock service.
- Snapshot pricing for sale lines.
- Transaction status handling, including cancellation.
- Append-only stock movement records.

## Forecasting, reorder suggestions, and stockout alerts

StockIQ implements a deterministic, rule-based intelligence engine.

- No machine learning model is trained.
- Demand uses a recency-weighted moving average over a configurable lookback window.
- Days without sales count as zero demand.
- Fallback methods are used only when history is sparse.
- Zero-sales products use a zero baseline rather than inventing demand.
- Stockout prediction uses current stock, demand, and supplier lead time.
- Reorder recommendations use calculated demand, safety stock, manual reorder point, target stock, and supplier MOQ.
- Risk scoring categorizes critical, dead stock, slow moving, excess, low stock, and healthy inventory.

The engine is read-only and does not write to the database or create purchase orders.

## Global search and notifications

StockIQ includes:

- Backend global search across products, inventory, suppliers, purchases, and sales.
- Tenant-scoped search results.
- Frontend global search modal with keyboard navigation and API-backed results.
- Notification bell driven by dashboard alerts.

## Installation and local setup

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -m scripts.bootstrap
uvicorn app.main:app --reload
```

The backend serves API documentation when enabled and health endpoints at `/health` and `/health/ready`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The frontend expects `VITE_API_URL` to point to the backend API.

### Docker

An all-in-one local Docker workflow is available through the backend and frontend configuration. See the deployment documentation for details.

## Environment variables

### Backend

| Variable | Purpose |
|---|---|
| `ENVIRONMENT` | Runtime environment. |
| `DATABASE_URL` | SQLAlchemy database URL. |
| `JWT_SECRET` | JWT signing secret. |
| `JWT_EXPIRE_MINUTES` | JWT expiry in minutes. |
| `CORS_ORIGINS` | Allowed CORS origins. |
| `ADMIN_PASSWORD` | Bootstrap admin password. |
| `STAFF_PASSWORD` | Bootstrap staff password. |
| `DOCS_ENABLED` | API docs toggle. |
| `OPENAPI_ENABLED` | OpenAPI toggle. |
| `LOOKBACK_DAYS` | Intelligence lookback window. |
| `REVIEW_PERIOD_DAYS` | Reorder review period. |
| `MIN_HISTORY_DAYS` | Minimum history before forecast fallback. |
| `STOCKIQ_TEST_DB` | Isolated test database name. |

### Frontend

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Backend API base URL. |

Secret values are intentionally omitted and must be supplied through environment configuration.

## Testing

### Backend

```bash
cd backend
python -m pytest
```

Database-backed tests require a local, explicitly named test database. The backend test guard enforces this policy.

### Frontend

```bash
cd frontend
npm run typecheck
npm test
npm run build
```

## Deployment architecture

StockIQ is deployed as a FastAPI backend and a static React frontend.

- Backend: FastAPI, Docker-based deployment, health and readiness endpoints, security headers, CORS.
- Frontend: Vite build, static hosting, API URL configuration, security headers.
- Database: MySQL 8 or PostgreSQL 14+.
- Production settings fail closed when required security values are missing or unsafe.

See the deployment documentation for TLS, database, backend, frontend, and rollout details.

## Screenshots

- Dashboard: `frontend/stockiq_dashboard/screen.png`
- Point of sale: `frontend/stockiq_pos_new_sale/screen.png`
- Inventory: `frontend/stockiq_inventory/screen.png`
- Reports and analytics: `frontend/stockiq_reports_analytics/screen.png`

## Future improvements

- Password recovery flow.
- Additional reporting and analytics.
- Further production readiness work, including backups and operational hardening.
- Additional workflow coverage and user feedback.

## Contributing

Contribution guidelines and team information were not verified as part of this documentation update.
