# Glass ERP — Master Modular Monorepo

Enterprise-grade, domain-driven, module-wise segregated monorepo for the Glass ERP platform, spanning a React 18 web portal (`apps/web`), an Expo SDK 52 React Native mobile app (`apps/mobile`) with SQLite offline sync, a Java 17 Spring Boot 3.4 modular monolith (`backend/java`), Neon PostgreSQL (`neondb`), and Redis.

## Repository Structure

- `apps/web`: React 18 + TypeScript + Vite + Tailwind CSS + TanStack Query + React Router
- `apps/mobile`: Expo SDK 52 + React Native + Expo Router + SQLite offline sync
- `backend/java`: Java 17 + Spring Boot 3.4 + Spring Modulith + ArchUnit + Flyway + Redis + Springdoc OpenAPI
- `packages/*`: `@yasrah/api-client`, `@yasrah/ui`, `@yasrah/design-system`, `@yasrah/validation`, `@yasrah/utilities`, `@yasrah/configuration`
- `contracts/`: Authoritative OpenAPI spec (`contracts/openapi/openapi.json`), event schemas, and error envelope schemas
- `infrastructure/`: Docker, Redis, Prometheus monitoring, deployment templates, and OpenAPI sync scripts
- `database/`: Schema ownership docs, dev seeds, and maintenance SQL
- `docs/`: Architecture, ADRs, module docs, security, database, mobile-sync, and on-call runbooks
- `tools/`: Boundary audit (`audit-boundaries.mjs`), quality checks (`check-workspace.mjs`), and module generator (`scaffold-module.mjs`)

## Quick Start

```powershell
# 1. Install workspace dependencies & build shared packages
pnpm install
pnpm run build:packages

# 2. Verify repository boundaries & workspace quality
pnpm run audit:boundaries
pnpm run quality:check

# 3. Run backend tests (Spring Modulith, ArchUnit, Tenant Isolation, Unit/Integration)
cd backend/java
.\mvnw.cmd test -B

# 4. Run web & mobile tests
pnpm run test:web
pnpm --filter @yasrah/mobile typecheck
pnpm run test:mobile
```

## Key Documentation

- [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Migration Mapping](docs/architecture/MIGRATION_MAPPING.md)
- [Module Dependency Matrix](docs/architecture/MODULE_DEPENDENCY_MATRIX.md)
- [Security & Tenant Isolation](docs/security/SECURITY_AND_TENANT_ISOLATION.md)
- [Mobile Offline Sync](docs/mobile-sync/OFFLINE_SYNC_ARCHITECTURE.md)
- [On-Call Runbooks](docs/runbooks/INCIDENT_RESPONSE_AND_RUNBOOKS.md)
- [Contributing Guide](CONTRIBUTING.md)
