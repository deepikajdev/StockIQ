<div align="center">

# 📦 StockIQ

**Retail Inventory Visibility, Point of Sale, and Replenishment Intelligence**

[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=flat&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18.3-61DAFB?style=flat&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.4-646CFF?style=flat&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14+-4169E1?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1?style=flat&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

*A full-stack, multi-tenant inventory control system combining transactional retail workflows, append-only stock ledgers, point-of-sale checkout, and deterministic demand forecasting.*

[🌐 Live Frontend](https://stock-iq-6jzb.vercel.app) • [⚡ Backend API](https://stockiq-urno.onrender.com/health/ready) • [📖 Documentation](docs/)

</div>

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [Product Tour & Screenshots](#-product-tour--screenshots)
- [System Architecture](#-system-architecture)
- [Database & Relational Model](#-database--relational-model)
- [Core Workflows](#-core-workflows)
- [Security & Multi-Tenancy](#-security--multi-tenancy)
- [Technology Stack](#-technology-stack)
- [Local Development Setup](#-local-development-setup)
- [Environment Variables](#-environment-variables)
- [Testing & Quality Assurance](#-testing--quality-assurance)
- [Production Deployment](#-production-deployment)
- [Contributing & License](#-contributing--license)

---

## 🔍 Overview

Many small retail shops and independent wholesale businesses manage critical operations through error-prone spreadsheets or disconnected applications. This leads to stockouts, excess carrying costs, manual reconciliation delays, and fragmented transaction history.

**StockIQ** is an integrated operational platform built with FastAPI, React, and SQLAlchemy. It establishes a single source of truth across:
- **Product catalog & suppliers**: Structured pricing, reorder thresholds, and vendor directory.
- **Inventory tracking**: Deterministic stock balances tied to an append-only stock movement ledger.
- **Point of Sale (POS)**: Fast counter-sale checkout with real-time stock deductions and overselling guards.
- **Purchasing & receiving**: Two-phase procurement that increments warehouse stock upon verified delivery.
- **Replenishment intelligence**: Rule-based demand forecasting and stockout risk scoring to inform purchase decisions.

---

## ✨ Key Features

- **Multi-Tenant Data Isolation**: Native `business_id` scoping applied across all database models, join predicates, and search filters.
- **Role-Based Access Control (RBAC)**: Distinct permission sets for **Admin** (catalog authoring, staff management, supplier edits, PO creation) and **Staff** (POS sales execution, purchase receiving, inventory visibility).
- **Append-Only Stock Ledger**: Every inventory balance change is recorded as an immutable movement with movement types (`sale`, `purchase`, `adjustment`, `void`), reason codes, and user attribution.
- **Point of Sale (POS) Terminal**: Quick-search interface for counter sales, customer tagging, cash receipt generation, and atomic inventory decrement with pessimistic concurrency protection.
- **Deterministic Reorder Engine**: Algorithmic replenishment calculations considering daily sales velocity, supplier lead times, and configurable safety stock buffers.
- **Global Search (`Ctrl+K`)**: Fast, unified search across products, on-hand inventory, suppliers, purchases, and sales.
- **Real-Time Notification Cockpit**: Alert center prioritizing critical stockouts, low-stock reorder thresholds, and pending purchase receipts with user-scoped read tracking.
- **Safe Archival Rules**: Soft-deactivation safeguards for products and suppliers with existing transaction histories, preventing cascading relational corruption.

---

## 🖼️ Product Tour & Screenshots

*All screenshots are captured directly from the working StockIQ application.*

### 1. Operational Cockpit & Dashboard
Real-time KPI metrics, inclusive date-window filtering (Today, 7D, 30D, Custom), 30-day sales vs. purchase trend analysis, and active replenishment alerts.
![StockIQ Dashboard](frontend/stockiq_dashboard/screen.png)

---

### 2. Point of Sale (POS) Checkout
High-throughput sales interface with live SKU lookup, stock validation, and instant receipt generation.
![Point of Sale](frontend/stockiq_pos_new_sale/screen.png)

---

### 3. Product Catalog & Categorization
Structured catalog management with status badges, price/cost tracking, category grouping, and safe soft-deactivation.
![Product Catalog](frontend/stockiq_products/screen.png)

---

### 4. Product Detail & Replenishment Intelligence
Deep-dive view into individual product performance, margin calculations, warehouse distribution, and deterministic demand forecasting.
![Product Detail](frontend/stockiq_product_detail_classmate_notebook_a4/screen.png)

---

### 5. Multi-Warehouse Inventory Management
Live inventory balances across warehouses, stock health classification, and manual adjustment workflows with audit reason tagging.
![Inventory Ledger](frontend/stockiq_inventory/screen.png)

---

### 6. Alerts & Reorder Engine
Intelligent inventory alerts highlighting stockout risks, replenishment suggestions, and exact deficit metrics.
![Alerts and Reorder](frontend/stockiq_alerts_reorder_engine/screen.png)

---

### 7. Purchase Order Management & Receiving
Complete vendor purchasing flow supporting draft orders, vendor assignment, and goods receiving with automatic stock increments.
![Purchase Management](frontend/stockiq_purchases_po_management/screen.png)

---

### 8. Sales Ledger & Order History
Comprehensive chronological sales journal displaying customer names, totals, and receipt inspection.
![Sales Ledger](frontend/stockiq_sales_ledger_order_history/screen.png)

---

### 9. Supplier Directory
Centralized vendor directory maintaining contact information, linked products, and historical purchase orders.
![Supplier Directory](frontend/stockiq_suppliers_vendor_directory/screen.png)

---

### 10. Reports & Financial Analytics
Category-level revenue distributions, gross margins, inventory valuation breakdowns, and dead-stock identification.
![Reports and Analytics](frontend/stockiq_reports_analytics/screen.png)

---

### 11. Append-Only Movement History
Complete audit trail recording every inventory increment, decrement, and transfer with timestamps and user attribution.
![Movement History](frontend/stockiq_movement_history/screen.png)

---

### 12. Secure Authentication
Session-managed login with safe redirect preservation, token expiration handling, and query cache isolation.
![Login Screen](frontend/stockiq_login/screen.png)

---

## 🏗️ System Architecture

StockIQ uses a clean decoupled client-server architecture with strict separation between frontend presentation, REST APIs, and database persistence.

```mermaid
flowchart TD
    subgraph Client["Frontend Client (Vercel)"]
        UI["React 18 Single Page App\n(Vite + Tailwind CSS)"]
        Router["React Router\n(Role-Guarded Routes)"]
        QueryCache["TanStack Query Cache\n(Isolated Per Session)"]
        ApiClient["Axios / Fetch Client\n(Bearer JWT + Error Parser)"]
    end

    subgraph CDN["Edge & Security Layer"]
        VercelHeaders["Vercel Edge Headers\n(CSP + HSTS + X-Frame-Options)"]
        CORS["FastAPI CORS Middleware\n(Exact Origins, No Wildcards)"]
    end

    subgraph Backend["API Server (Render Docker Service)"]
        FastAPI["FastAPI 0.115 Application\n(Uvicorn ASGI Server)"]
        AuthLayer["Security & JWT Auth Layer\n(bcrypt + PyJWT)"]

        subgraph Routers["API Routers"]
            R_Auth["/auth & /admin"]
            R_Products["/products & /categories"]
            R_Inventory["/inventory & /movements"]
            R_POS["/sales (POS Checkout)"]
            R_Purchases["/purchases"]
            R_Intel["/intelligence & /dashboard"]
            R_Search["/search (Global Search)"]
        end

        StockService["Stock & Concurrency Service\n(Pessimistic Row-Level Locks)"]
        IntelService["Deterministic Intelligence Engine\n(Sales Velocity & Stockout Math)"]
    end

    subgraph Database["Relational Storage (PostgreSQL 14+ / MySQL 8.0)"]
        ORM["SQLAlchemy 2.0 ORM"]
        Tables[("15 Normalized Tables\n(Tenant-Scoped business_id)")]
        Triggers["Append-Only Ledger Triggers\n(Immutability Enforcement)"]
    end

    UI --> Router
    Router --> QueryCache
    QueryCache --> ApiClient
    ApiClient --> VercelHeaders
    VercelHeaders --> CORS
    CORS --> FastAPI
    FastAPI --> AuthLayer
    AuthLayer --> Routers
    R_POS --> StockService
    R_Purchases --> StockService
    R_Inventory --> StockService
    R_Intel --> IntelService
    StockService --> ORM
    IntelService --> ORM
    Routers --> ORM
    ORM --> Tables
    Tables -.-> Triggers
```

---

## 🗄️ Database & Relational Model

The database schema is fully normalized (3NF) and preserves point-in-time financial truth (e.g. historical `unit_cost` and `unit_price` are snapshotted on order lines, remaining decoupled from catalog price fluctuations).

```mermaid
erDiagram
    businesses ||--o{ users : "employs"
    businesses ||--o{ categories : "owns"
    businesses ||--o{ products : "catalogs"
    businesses ||--o{ suppliers : "contracts"
    businesses ||--o{ warehouses : "operates"
    businesses ||--o{ purchases : "executes"
    businesses ||--o{ sales : "transacts"
    businesses ||--o{ stock_movements : "audits"
    businesses ||--o{ audit_logs : "records"

    roles ||--o{ users : "assigns permissions"
    categories ||--o{ products : "classifies"
    warehouses ||--o{ inventory : "stores"
    warehouses ||--o{ purchases : "receives into"
    warehouses ||--o{ sales : "fulfills from"
    warehouses ||--o{ stock_movements : "tracks balance at"

    suppliers ||--o{ product_suppliers : "supplies"
    suppliers ||--o{ purchases : "fulfills orders"

    products ||--o{ product_suppliers : "sourced from"
    products ||--o{ inventory : "stocked in"
    products ||--o{ purchase_items : "itemized in"
    products ||--o{ sale_items : "sold in"
    products ||--o{ stock_movements : "ledgered by"

    purchases ||--|{ purchase_items : "contains"
    sales ||--|{ sale_items : "contains"

    users ||--o{ purchases : "created by"
    users ||--o{ sales : "serviced by"
    users ||--o{ stock_movements : "authorized by"
    users ||--o{ audit_logs : "performed by"

    businesses {
        int id PK
        string name
        datetime created_at
    }
    roles {
        int id PK
        string name UK
    }
    users {
        int id PK
        int business_id FK
        int role_id FK
        string email UK
        string full_name
        string password_hash
        boolean is_active
        datetime created_at
    }
    categories {
        int id PK
        int business_id FK
        string name
    }
    products {
        int id PK
        int business_id FK
        int category_id FK
        string sku
        string name
        string unit
        decimal selling_price
        decimal cost_price
        int reorder_point
        int safety_stock
        boolean is_active
        datetime created_at
        datetime updated_at
    }
    suppliers {
        int id PK
        int business_id FK
        string name
        string contact_name
        string email
        string phone
        string address
        boolean is_active
        datetime created_at
    }
    warehouses {
        int id PK
        int business_id FK
        string name
        boolean is_default
    }
    inventory {
        int id PK
        int product_id FK
        int warehouse_id FK
        int quantity
        datetime updated_at
    }
    purchases {
        int id PK
        int business_id FK
        int supplier_id FK
        int warehouse_id FK
        string status
        datetime order_date
        datetime expected_date
        decimal total_cost
        int created_by FK
    }
    purchase_items {
        int id PK
        int purchase_id FK
        int product_id FK
        int quantity
        decimal unit_cost
    }
    sales {
        int id PK
        int business_id FK
        int warehouse_id FK
        string status
        string customer_name
        decimal total_amount
        datetime sold_at
        int created_by FK
    }
    sale_items {
        int id PK
        int sale_id FK
        int product_id FK
        int quantity
        decimal unit_price
        decimal unit_cost
    }
    stock_movements {
        int id PK
        int product_id FK
        int warehouse_id FK
        string movement_type
        int quantity_change
        int quantity_before
        int quantity_after
        datetime created_at
        int user_id FK
    }
    audit_logs {
        int id PK
        int business_id FK
        int user_id FK
        string action
        string entity_type
        int entity_id
        datetime created_at
    }
```

---

## 🔄 Core Workflows

### 1. Point of Sale (POS) Checkout & Concurrency Control
Stock deductions are protected against race conditions and overselling using database-level pessimistic locking (`with_for_update`).

```mermaid
sequenceDiagram
    autonumber
    actor Staff as Store Staff
    participant POS as POS Interface (/pos)
    participant API as Sales API (POST /sales)
    participant Stock as Stock Service
    participant DB as PostgreSQL / MySQL

    Staff->>POS: Select Items & Enter Quantities
    Staff->>POS: Click "Complete Sale"
    POS->>API: POST /sales {items: [...], warehouse_id}
    API->>DB: BEGIN Transaction
    API->>Stock: Validate and Deduct Stock
    Stock->>DB: SELECT quantity FROM inventory WHERE product_id = X FOR UPDATE
    alt Available Stock < Requested Quantity
        DB-->>Stock: Current Balance
        Stock-->>API: InsufficientStockError
        API->>DB: ROLLBACK Transaction
        API-->>POS: HTTP 409 Conflict {"detail": "Insufficient stock"}
        POS-->>Staff: Display Inline Stock Error (Sale Blocked)
    else Available Stock >= Requested Quantity
        Stock->>DB: UPDATE inventory SET quantity = quantity - N
        Stock->>DB: INSERT INTO stock_movements (movement_type='sale', qty_change=-N)
        API->>DB: INSERT INTO sales & sale_items (snapshot unit_price & unit_cost)
        API->>DB: COMMIT Transaction
        API-->>POS: HTTP 201 Created {sale_id, receipt_details}
        POS-->>Staff: Render Completed Receipt & Reset Cart
    end
```

---

### 2. Purchase Order Procurement & Goods Receipt
Procurement is modeled as a two-phase lifecycle ensuring inventory balances are only increased upon verified delivery.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Store Admin
    actor Staff as Receiving Staff
    participant PO_UI as Purchases (/purchases)
    participant API as Purchase API
    participant DB as Database

    Admin->>PO_UI: Create Purchase Order (Supplier, Line Items)
    PO_UI->>API: POST /purchases
    API->>DB: INSERT INTO purchases (status='draft')
    API-->>PO_UI: Order Created (#101 Draft)

    Note over Admin,Staff: Supplier delivers items to warehouse

    Staff->>PO_UI: Open Order #101 & Click "Receive Goods"
    PO_UI->>API: POST /purchases/101/receive
    API->>DB: BEGIN Transaction
    API->>DB: UPDATE purchases SET status = 'received'
    API->>DB: UPDATE inventory SET quantity = quantity + N
    API->>DB: INSERT INTO stock_movements (movement_type='purchase', qty_change=+N)
    API->>DB: COMMIT Transaction
    API-->>PO_UI: Order Marked Received
    PO_UI-->>Staff: Updated Stock on Hand Reflected Instantly
```

---

## 🛡️ Security & Multi-Tenancy

### 1. Multi-Tenancy Enforced at Query Level
Multi-tenancy is native rather than logical:
- Every tenant table requires `business_id INT NOT NULL`.
- FastAPI route dependencies resolve the authenticated `User` from the verified JWT.
- All SQLAlchemy queries, joins, and aggregations bind `business_id == user.business_id`.
- Global search explicitly scopes cross-table queries (`Product`, `Inventory`, `Supplier`, `Purchase`, `Sale`) with business predicates, preventing cross-tenant information disclosure.

### 2. Role-Based Access Control (RBAC)
| Action / Resource | Admin | Staff | Unauthenticated |
|---|:---:|:---:|:---:|
| **View Dashboard, Catalog & Inventory** | ✅ | ✅ | ❌ (Redirect to `/login`) |
| **Execute POS Sales & View Receipts** | ✅ | ✅ | ❌ |
| **Receive Inbound Purchase Orders** | ✅ | ✅ | ❌ |
| **Create & Edit Catalog Products** | ✅ | ❌ | ❌ |
| **Create & Cancel Purchase Orders** | ✅ | ❌ | ❌ |
| **Manage Suppliers & Vendor Terms** | ✅ | ❌ | ❌ |
| **Manage Staff Accounts & Toggles** | ✅ | ❌ (Blocked by Guard) | ❌ |
| **Self-Service Password Change** | ✅ | ✅ | ❌ |

### 3. Safe Deletion & Archival Guardrails
- **Categories**: Blocked from deletion (`409 Conflict`) if any products remain categorized under them.
- **Products**: Default deletion soft-deactivates the product (`is_active = False`). Hard deletion (`?hard=true`) is blocked (`409 Conflict`) if any historical stock movements, sale line items, or purchase line items exist.
- **Suppliers**: Default deletion soft-deactivates the supplier. Hard deletion is blocked (`409 Conflict`) if associated purchase orders exist.

### 4. Transport & Session Security
- **Verified TLS**: Production database connections require certificate-verified TLS (`sslmode=verify-full` for PostgreSQL, `ssl_mode=VERIFY_IDENTITY` for MySQL). Unencrypted connections fail startup.
- **CORS Protection**: Wildcard origins (`*`) are rejected in production. `CORS_ORIGINS` requires explicit, trusted frontend origins.
- **Security Headers**: HSTS (`max-age=31536000`), X-Frame-Options (`DENY`), X-Content-Type-Options (`nosniff`), and strict Content Security Policy (`connect-src` locked to API URL).
- **Session Cache Isolation**: Logging out, session expiration, or password changes wipe React Query cache (`queryClient.clear()`) to prevent cache leakage across shared terminals.

---

## 💻 Technology Stack

| Layer | Technologies | Rationale |
|---|---|---|
| **Backend Framework** | Python 3.12, FastAPI 0.115, Uvicorn | High-performance asynchronous REST API with automatic OpenAPI validation. |
| **Data Layer** | SQLAlchemy 2.0, Pydantic 2.6 | Strongly typed data access, explicit migrations, and robust payload validation. |
| **Database Drivers** | `psycopg` (v3) for PostgreSQL, `pymysql` for MySQL | Modern PostgreSQL binary driver and pure-Python MySQL driver. |
| **Security & Auth** | PyJWT, bcrypt, cryptography | Stateless HMAC-SHA256 tokens and salted password hashing. |
| **Frontend Framework** | React 18.3, TypeScript 5.5, Vite 6.4 | Modern component architecture, strict type safety, and sub-second HMR. |
| **State & Cache** | TanStack Query v5 | Automatic background refetching, request deduplication, and cache invalidation. |
| **Styling & Icons** | Tailwind CSS 3.4, Lucide React, Google Fonts | Responsive utility-first styling, consistent iconography, and readable typography. |
| **Data Visualization** | Recharts 2.12 | Responsive SVG charting for revenue trends, margins, and forecast series. |

---

## 🚀 Local Development Setup

### Prerequisites
- **Python**: Version 3.12 or newer.
- **Node.js**: Version 18.x or newer (with `npm`).
- **Database**: Local MySQL 8.0, PostgreSQL 14+, or Docker.

---

### Step 1: Clone the Repository
```bash
git clone https://github.com/deepikajdev/StockIQ.git
cd StockIQ
```

---

### Step 2: Backend Setup
1. Create and activate a Python virtual environment:
   ```bash
   # Windows (PowerShell)
   python -m venv .venv
   .venv\Scripts\Activate.ps1

   # Linux / macOS
   python3 -m venv .venv
   source .venv/bin/activate
   ```
2. Install Python dependencies:
   ```bash
   cd backend
   pip install -r requirements.txt
   ```
3. Configure your local `.env` file (copy from example):
   ```bash
   # Inside backend/
   copy .env.example .env   # Windows
   cp .env.example .env     # Linux / macOS
   ```
4. Run the database bootstrap script (creates tables and seeds default roles and admin/staff users):
   ```bash
   python -m scripts.bootstrap
   ```
5. Start the backend development server:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   *The backend will be available at `http://localhost:8000` (Health: `http://localhost:8000/health/ready`).*

---

### Step 3: Frontend Setup
1. Open a new terminal and navigate to `frontend/`:
   ```bash
   cd frontend
   npm install
   ```
2. Configure your local `.env` file:
   ```bash
   copy .env.example .env   # Windows
   cp .env.example .env     # Linux / macOS
   ```
   Ensure `VITE_API_URL=http://localhost:8000`.
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   *The frontend will be available at `http://localhost:5173`.*

---

## ⚙️ Environment Variables

### Backend Configuration (`backend/.env`)

| Variable | Required in Production | Default (Development) | Purpose |
|---|:---:|---|---|
| `ENVIRONMENT` | Yes | `development` | Environment mode (`development`, `production`). Turns security validation strict when set to `production`. |
| `DATABASE_URL` | Yes | `mysql+pymysql://stockiq:stockiq@localhost:3306/stockiq` | Database connection string. Production requires verified TLS query parameters. |
| `JWT_SECRET` | Yes | `dev-only-change-me-...` | Secret key used to sign JWT tokens (minimum 32 characters in production). |
| `JWT_EXPIRE_MINUTES`| No | `480` (8 hours) | Token validity lifetime in minutes. |
| `CORS_ORIGINS` | Yes | `http://localhost:5173` | Comma-separated list of allowed frontend origins (no wildcards in production). |
| `ADMIN_PASSWORD` | Yes (in prod bootstrap)| None | Bootstrap password for the initial admin account (`admin@stockiq.example.com`). |
| `STAFF_PASSWORD` | Yes (in prod bootstrap)| None | Bootstrap password for the initial staff account (`staff@stockiq.example.com`). |
| `DOCS_ENABLED` | No | `true` in dev, `false` in prod | Toggles `/docs` and `/redoc` OpenAPI interfaces. |

### Frontend Configuration (`frontend/.env`)

| Variable | Required at Build Time | Default (Development) | Purpose |
|---|:---:|---|---|
| `VITE_API_URL` | Yes | `http://localhost:8000` | Target backend REST API URL. Baked into production bundle and CSP meta tags. |

---

## 🧪 Testing & Quality Assurance

StockIQ enforces quality across both backend APIs and frontend components through automated test suites.

### 1. Backend Automated Tests
Execute the isolated test suite using `pytest`:
```bash
# Run unit, regression, and safety tests
python -m pytest backend/tests/test_safe_actions.py backend/tests/test_search.py backend/tests/test_dashboard.py backend/tests/test_intelligence.py backend/tests/test_bootstrap_postgresql_objects.py backend/tests/test_database_url_hardening.py backend/tests/test_dialect_compatibility.py backend/tests/test_orm_metadata.py -v
```

> [!NOTE]
> Integration tests targeting live PostgreSQL instances (`backend/tests/test_postgresql_integration.py`) enforce the fail-fast `db_guard.py` harness. They require a dedicated local test database named `stockiq_pg_test` and skip execution when a live local test server is not running, preventing accidental connection to non-test databases.

### 2. Frontend Automated Tests
Execute the TypeScript compiler check and unit test suite:
```bash
cd frontend

# Run TypeScript type check
npx tsc --noEmit

# Run unit tests (Node.js test runner)
npm test

# Verify production bundle compilation
npm run build
```

---

## 🌐 Production Deployment

StockIQ is engineered for zero-cost, free-tier hosting using **Render** (FastAPI backend service) and **Vercel** (Vite React frontend).

### Live Deployment Links
- **Frontend Application**: [https://stock-iq-6jzb.vercel.app](https://stock-iq-6jzb.vercel.app)
- **Backend Health Check**: [https://stockiq-urno.onrender.com/health/ready](https://stockiq-urno.onrender.com/health/ready)

### Render Backend Service (`render.yaml`)
1. Create a Web Service connected to the GitHub repository using the Docker runtime.
2. Configure required environment variables:
   - `ENVIRONMENT=production`
   - `DATABASE_URL=postgresql+psycopg://<user>:<password>@<host>:5432/<database>?sslmode=verify-full&sslrootcert=/etc/ssl/certs/ca-certificates.crt`
   - `JWT_SECRET` (generate a strong 32+ character random string)
   - `CORS_ORIGINS=https://<your-vercel-domain>.vercel.app`
   - `ADMIN_PASSWORD` and `STAFF_PASSWORD` (strong non-default bootstrap passwords)

### Vercel Frontend Service (`vercel.json`)
1. Import the repository into Vercel and set the Root Directory to `frontend`.
2. Framework preset: **Vite**.
3. Set the build environment variable:
   - `VITE_API_URL=https://<your-render-service>.onrender.com`
4. Deploy. Vercel automatically handles client-side SPA route rewrites and security headers.

---

## 🤝 Contributing & License

Contributions, bug reports, and suggestions are welcome.

### How to Contribute:
1. Fork the repository.
2. Create a feature branch (`git checkout -b feat/inventory-barcode-scanner`).
3. Commit your changes using conventional commit standards (`git commit -m "feat(inventory): add camera barcode scanner"`).
4. Run all frontend and backend tests to verify zero regressions.
5. Push to your branch and submit a Pull Request.

### License
This project is open-source software licensed under the [MIT License](LICENSE).
Copyright (c) 2026 Deepika Jagadish.
