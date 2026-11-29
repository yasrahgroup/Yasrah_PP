# Glass Manufacturing Production Management System - Implementation Guide

## 3-Day MVP Delivery Plan

### Overview
This document provides a comprehensive implementation handbook for the Glass Manufacturing Production Management System, built from 19 reference screenshots contained in `Requirement.zip`. The system tracks glass manufacturing orders from order creation through final job closure using QR-code-based shop-floor events.

### Core Technology Stack
- **Frontend**: React + TypeScript + Vite + Tailwind CSS
- **Backend**: Python 3.12 + FastAPI + SQLAlchemy
- **Database**: PostgreSQL 16
- **QR Generation**: Python `qrcode` package + HTML5 QR code reader
- **Authentication**: JWT + bcrypt password hashing
- **Containerization**: Docker Compose
- **ORM/Migrations**: SQLAlchemy 2 + Alembic

### Project Structure
```
yasrah-pp/
├── backend/
│   ├── app/
│   │   ├── api/           # FastAPI route handlers
│   │   ├── core/          # Config, security, permissions
│   │   ├── db/            # Database session, base
│   │   ├── models/        # SQLAlchemy models (12 tables)
│   │   ├── schemas/       # Pydantic request/response contracts
│   │   ├── services/      # Business logic services
│   │   └── main.py        # FastAPI app entry point
│   ├── alembic/           # Database migrations
│   ├── requirements.txt   # Python dependencies
│   ├── Dockerfile         # Backend container
│   └── pyproject.toml     # Package config
├── frontend/
│   ├── src/
│   │   ├── api/           # API client functions
│   │   ├── app/           # Router, providers
│   │   ├── components/      # Shared UI components
│   │   ├── features/      # Feature modules (auth, orders, QC, packing, audit)
│   │   ├── pages/         # Page components
│   │   ├── types/         # TypeScript domain types
│   │   ├── main.tsx       # App entry point
│   │   └── index.html     # HTML entry point
│   ├── package.json       # NPM dependencies
│   ├── vite.config.ts     # Vite config
│   ├── tailwind.config.js # Tailwind config
│   └── postcss.config.js  # PostCSS config
├── infra/
│   └── docker-compose.yml # Docker Comfig (db + backend)
├── docs/
│   ├── implementation-guide.md  # This document
│   ├── api-contract.md          # API endpoint contracts
│   └── test-plan.md             # Test documentation
└── README.md    # Project overview
```

### Database Schema
The system uses 12 core tables:

1. **users** - Operator/manager/inspector identities with role-based access
2. **customers** - Customer master (e.g., Al Noor Contracting LLC)
3. **projects** - Production projects per customer
4. **products** - Glass products (e.g., DGU - Double Glazed Unit) with `lites_per_unit` conversion
5. **work_centers** - Six ordered operations: CUTTING, GRINDING, TEMPERING, ASSEMBLY, QC, PACKING
6. **production_orders** - Customer production commitments with order_no, dimensions, quantity
7. **job_cards** - Unique job card per order with opaque QR token
8. **routing_steps** - Six ordered operations per job card with planned quantities
9. **operation_runs** - Individual stage execution records (START/CLOSE timestamps, quantities)
10. **scan_events** - Append-only audit trail of all shop-floor scans
11. **qc_inspections** - QC inspection records with pass/hold/rework tracking
12. **rework_items** - Corrective action tracking with release/reject decisions
13. **packing_batches** - Packing records with rack numbers and quantities

### Key Functional Flows

#### 1. Order Creation
```
POST /api/v1/orders
- Validate customer/project/product references
- Calculate area: width_mm × height_mm ÷ 1,000,000 × quantity
- Generate order_no (MO-YYYY-NNNN)
- Create production order with status DRAFT
```

#### 2. Job Card Generation
```
POST /api/v1/orders/{id}/job-card
- Generate unique job_card_no (JC-YYYY-NNNN)
- Create opaque QR token (uuid)
- Create six routing steps with correct quantities:
  * Cutting/Grinding/Tempering: quantity × lites_per_unit (LITE unit)
  * Assembly/QC/Packing: quantity (UNIT unit)
- QR URL: https://Production Planning.example.com/scan/{opaque-token}
```

#### 3. Work Center Execution (START/CLOSE)
```
POST /api/v1/scans
- Scan QR code at assigned station
- Validate operator authorization for station
- Check route sequence prerequisites
- Server creates immutable timestamp (NOT client-supplied)
- Record operation run with quantities and comments
```

#### 4. Quality Control
```
POST /api/v1/qc/inspections
- Record checked_qty = approved_qty + hold_qty
- Create hold items with reference numbers
- Rework items auto-created for each hold
- Packable balance: approved - already_packed

POST /api/v1/qc/rework/{id}/resolve
- Record corrective action and reinspection decision
- RELEASED: adds to available QC-approved quantity
- REJECTED: marks for scrap
```

#### 5. Partial Packing
```
POST /api/v1/packing/batches
- Verify packable balance (QC approved - already packed)
- Cannot pack held units
- Record rack number and comments
- Final close requires: all steps completed, assembly=order qty, QC released=order qty, packed=order qty
```

### Role-Based Access Control

| Role | Permissions |
|------|-------------|
| **Admin** | Manage users, customers, products, routing, system settings; full read access |
| **Manager/Supervisor** | Create orders, generate cards, view all WIP, authorize exceptions, close jobs |
| **Operator** | Scan START/CLOSE at assigned work center only |
| **QC Inspector** | Inspect quantities, create holds, approve rework, release approved quantities |
| **Packing Operator** | Record packing only against released QC quantities |
| **Auditor/Viewer** | Read dashboards, job cards, audit trail; no mutation |

### Acceptance Scenarios (Day 3 Test Cases)

| TC ID | Scenario | Expected |
|-------|----------|----------|
| TC-01 | Valid order creation | Order saved; area=86.40 m² for 40 units @ 1200×1800 mm |
| TC-02 | Invalid dimensions | Validation error; no order created |
| TC-03 | Generate card | One unique card with QR and six ordered routing rows |
| TC-04 | Lite conversion | Cutting/grinding/tempering plan=80 lites (40×2); later stages=40 units |
| TC-05 | Valid START | Accepted event; server timestamp saved; stage IN_PROGRESS |
| TC-06 | Duplicate START | 409/422; no second active run |
| TC-07 | Wrong station | Rejected; audit reason recorded |
| TC-09 | CLOSE without START | Rejected; no operation closure |
| TC-12 | QC partial pass | Inspect 24; approve 22; hold 2; totals reconcile |
| TC-13 | QC mismatch | Rejected because pass + hold != checked |
| TC-14 | Held quantity packing | Rejected; held stock unavailable |
| TC-15 | Rework release | Decision and actor recorded; released quantity increases |
| TC-16 | Partial packing | Pack 20 of 22 approved units to rack D-14 |
| TC-17 | Overpacking | Rejected by backend transaction |
| TC-18 | Premature close | Rejected with unmet gates listed |
| TC-19 | Final close | All 40 assembled, QC released and packed; all steps closed |
| TC-20 | Audit immutability | No update/delete route; DB permissions prevent mutation |
| TC-21 | Role access | Operator calls admin endpoint → 403 Forbidden |
| TC-24 | Responsive scanner UI | Camera permission and scan work on target tablet/mobile |

### Three-Day Implementation Plan

**Day 1**: Project setup, architecture, database models, Alembic migrations, seed data, authentication, order creation, job card generation with QR

**Day 2**: Scanner page, START/CLOSE APIs, production output forms, assembly progress, QC inspection, rework resolution, packing with balance enforcement, WIP dashboard, audit view

**Day 3**: Unit and integration tests, negative cases, Playwright E2E workflow (create→job card→all stages→QC→rework→packing→close→audit), device QR scan verification, production Docker deployment

### Deployment Checklist

- [ ] PostgreSQL database running with migrations applied
- [ ] Admin user created via secure bootstrap
- [ ] Frontend built and served via HTTPS
- [ ] CORS configured to frontend origin only
- [ ] Health endpoint accessible
- [ ] Database backup procedure documented
- [ ] Seed/demo data loaded
- [ ] User accounts: admin/manager/operator/QC/packing configured
- [ ] Demo workflow tested end-to-end
- [ ] Handover documentation delivered

### Known Limitations (Confirm Before Production)

1. **Plant time zone**: Currently Asia/Dubai - confirm site time zone
2. **Station assignments**: Operators assigned to one station, multiple stations, or shifts?
3. **Partial batches**: Can departments process partial batches or multiple runs per shift?
4. **QC approval level**: Unit level, batch level, or characteristic/checklist level?
5. **Packing scope**: Internal rack packing only, or actual dispatch/shipping?
6. **Partial completion**: Can orders be partially completed/closed and partially delivered?
7. **ERP integration**: Which systems must integrate after pilot (inventory, accounting, dispatch)?

### Recommendations for Production Use

- **After pilot**: Expand into material issue/return, BOM/inventory integration, multi-site routing, advanced production planning, dispatch documentation
- **Security**: HTTPS, secure headers, rate-limited login, token expiry, no client timestamps
- **Performance**: Paginate list APIs, index foreign keys, avoid N+1 queries, bounded dashboard aggregates
- **Maintainability**: Modular monolith, typed schemas, migrations, API docs, unit and E2E tests