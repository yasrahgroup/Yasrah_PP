# Glass ERP — Master Monorepo Architecture

## 1. Repository Layout

```text
glass-erp/
  apps/
    web/                 # React 18 + TypeScript + Vite + TanStack Query + React Router
    mobile/              # Expo SDK 52 + React Native + Expo Router + SQLite offline sync
  backend/
    java/                # Java 17 + Spring Boot 3.4 + Spring Modulith + Flyway + Redis
  packages/
    api-client/          # Generated OpenAPI types (contracts/openapi/openapi.json) + Axios client
    ui/                  # Reusable UI status/table contracts & helpers
    design-system/       # Colors, spacing, radii, typography, CSS tokens
    validation/          # Shared Zod schemas aligned with Jakarta Bean Validation
    utilities/           # Generic domain-agnostic helpers (dates, errors, idempotency)
    configuration/       # Shared Zod environment & contract header schemas
  contracts/
    openapi/             # Authoritative OpenAPI 3 specification (openapi.json)
    events/              # Domain & integration event JSON schemas
    schemas/             # Standard API error envelope & shared JSON schemas
  infrastructure/
    docker/              # Dockerfiles and Nginx config
    redis/               # Redis configuration for cache, rate-limiting & token revocation
    deployment/          # Deployment templates
    monitoring/          # Prometheus scrape config for /actuator/prometheus
    scripts/             # OpenAPI sync & verification scripts
  database/
    documentation/       # Schema ownership & RLS documentation
    seeds/               # Sanitized development seed SQL
    maintenance/         # Operational SQL maintenance queries
  docs/
    architecture/        # System architecture, migration mapping, dependency matrix
    adr/                 # Architecture Decision Records
    modules/             # Platform & business module documentation
    security/            # Security, JWT, RBAC & tenant isolation
    database/            # Neon PostgreSQL & Flyway ownership
    mobile-sync/         # Offline sync architecture
    deployment/          # CI/CD & deployment guides
    runbooks/            # On-call troubleshooting runbooks
  tools/
    generators/          # Module scaffolding generator (scaffold-module.mjs)
    repository-audit/    # Boundary & structure audit (audit-boundaries.mjs)
    code-quality/        # Workspace import hygiene checks (check-workspace.mjs)
```

## 2. Backend Modular Monolith (`backend/java`)

All backend modules reside under `com.project.modules.<module>` and are verified by **Spring Modulith** and **ArchUnit** (`ArchitectureTest.java`):

- **Platform Core (10 modules)**: `identity`, `security`, `authorization`, `tenancy`, `companymanagement`, `featuremanagement`, `subscriptionmanagement`, `auditmanagement`, `platformsettings`, `observability`.
- **Business Modules (11 modules)**: `organization`, `crm`, `sales`, `procurement`, `inventory`, `glassengineering`, `production`, `projects`, `qualitymanagement`, `finance`, `reporting`.

Each module follows `api/`, `domain/{model,service,event,exception}/`, `application/{command,query,service,dto}/`, `infrastructure/{persistence,repository,adapter}/`, `web/{controller,request,response}/`, `internal/`, and `package-info.java`.

## 3. OpenAPI Contract Workflow

1. Backend Springdoc OpenAPI serves `/openapi.json` and `OpenApiExportTest` exports `contracts/openapi/openapi.json`.
2. `@yasrah/api-client` runs `openapi-typescript ../../contracts/openapi/openapi.json -o src/generated/openapi.ts`.
3. CI verifies `git diff --exit-code packages/api-client/src/generated/openapi.ts` to prevent contract drift.

## 4. Observability

- `CorrelationIdFilter` propagates `X-Correlation-Id` in HTTP headers and SLF4J `MDC`.
- `TenantFilter` binds `X-Tenant-Id` into `TenantContext` and SLF4J `MDC`.
- Spring Boot Actuator exposes `/actuator/health`, `/actuator/info`, `/actuator/metrics`, and `/actuator/prometheus`.
