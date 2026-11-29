# Developer Onboarding & Architecture Guide

Welcome to **** (Glass Manufacturing Production Planning & MES). This guide helps developers—especially junior engineers and freshers—understand how the repository is organized, how data flows across platforms, and exactly where to place new code.

---

## 1. Repository Layout

```text
/
├── backend/java/                  # Java 17 Spring Boot 3 REST API
│   └── src/main/java/com/project/
│       ├── config/                # SecurityConfig, OpenApiConfig, AppProperties
│       ├── controller/            # REST endpoints (/api/v1/*)
│       ├── dto/                   # Java record request/response DTOs
│       ├── entity/                # JPA entities & domain enums
│       ├── exception/             # Custom exceptions + GlobalExceptionHandler
│       ├── notification/          # In-app notifications & Expo push dispatch
│       ├── repository/            # Spring Data JPA repositories
│       ├── security/              # JWT auth, filter, RateLimitService, RoleGuard
│       ├── service/               # Core business logic & transaction boundaries
│       └── sync/                  # Offline sync push/pull/conflict resolution
├── frontend/                      # React 18 + TypeScript + Vite web portal
│   └── src/
│       ├── api/                   # Axios client with refresh rotation & typed endpoints
│       ├── app/                   # React Router routes & AuthGuard
│       ├── components/            # Shared UI primitives (DataTable, ErrorBoundary, etc.)
│       ├── config/                # Categorized sidebar navigation & RBAC helpers
│       ├── features/              # Feature modules (auth, workflow steps)
│       ├── pages/                 # Route-level page components
│       └── utils/                 # Shared helpers (e.g., API error extraction)
├── apps/mobile/                   # Expo SDK 52 React Native Android/iOS app
│   ├── app/                       # Expo Router file-based screens
│   └── src/
│       ├── components/            # Reusable mobile UI components
│       ├── database/              # SQLite schema, migrations, and repositories
│       ├── features/              # Screen implementations per feature
│       ├── navigation/            # Role-based access checks
│       ├── offline/               # Draft manager & offline mutation queue
│       ├── services/              # API client, SecureStore, push notifications
│       ├── store/                 # Zustand global auth/sync state
│       └── sync/                  # Push, pull, conflict resolution, sync manager
├── packages/                      # Shared TypeScript workspace packages
│   ├── shared-types/              # Shared API & domain TypeScript contracts
│   ├── shared-validation/         # Shared Zod schemas aligned with Java Bean Validation
│   └── api-client/                # Typed Axios client used by mobile
├── infrastructure/docker/         # Production Dockerfiles & Nginx config
└── documentation/                 # System architecture, OpenAPI spec, handover docs
```

---

## 2. How Requests Flow

### Backend (Layered Monolith)
1. **Controller (`controller/*`)** — Validates request payloads (`@Valid`), enforces RBAC (`@PreAuthorize`), and extracts the authenticated `UserPrincipal`. No business rules live here.
2. **Service (`service/*`, `sync/*`, `notification/*`)** — Owns `@Transactional` boundaries, domain rules, optimistic/pessimistic locking, and publishes sync/notification events.
3. **Repository (`repository/*`)** — Spring Data JPA interfaces with batch `findAllById` / `In` methods to avoid N+1 queries.
4. **Database (`resources/db/migration/*`)** — Flyway SQL migrations are the source of truth for PostgreSQL schema changes (`spring.jpa.hibernate.ddl-auto: validate`).

### Web & Mobile Clients
- **Types & Validation First**: Shared TypeScript interfaces live in `@yasrah/shared-types`, and Zod schemas live in `@yasrah/shared-validation`.
- **Web (`frontend/`)**: Uses TanStack Query for server state, `sessionStorage` + silent refresh token rotation in `api/client.ts`, and `ErrorBoundary` at the root.
- **Mobile (`apps/mobile/`)**: Offline-first via `expo-sqlite`. Writes go directly to the API when online, or queue into `sync_queue` when offline and reconcile via `/api/v1/sync/push` and `/api/v1/sync/pull`.

---

## 3. Where to Add a New Feature

1. **Database Change**: Add a new Flyway migration `V{next}__description.sql` in `backend/java/src/main/resources/db/migration/` and update the matching JPA entity in `entity/`.
2. **API Contract**: Add/update Java record DTOs in `dto/`, implement business rules in `service/`, and expose routes in `controller/`.
3. **Shared TS Contract**: Mirror the new DTOs in `packages/shared-types/src/index.ts` (and Zod validation in `packages/shared-validation/src/index.ts`), then run `pnpm run build:packages`.
4. **Web UI**: Add endpoint wrappers in `frontend/src/api/endpoints.ts`, build feature components under `frontend/src/features/<feature>/`, wire the route in `frontend/src/app/router.tsx`, and register navigation in `frontend/src/config/navigation.ts`.
5. **Mobile UI**: Add offline cache/queue handling if needed, and build the screen under `apps/mobile/src/features/<feature>/` + route in `apps/mobile/app/`.
6. **Tests**:
   - Backend JUnit / MockMvc integration tests in `backend/java/src/test/java/com/project/`
   - Web Vitest tests in `frontend/src/__tests__/`
   - Mobile Jest tests in `apps/mobile/src/__tests__/`

## 4. Integrations & Conformance Certificates

- Admin-only webhook management is under `/api/v1/integrations/webhooks`; publish events at `/api/v1/integrations/events` with an `Idempotency-Key`. Delivery is durable and at-least-once; consumers should deduplicate by `X-Yasrah-Event-Id`. Requests carry an HMAC-SHA256 `X-Yasrah-Signature`. The signing secret is returned only once when registering a webhook, and encrypted at rest using `app.secret-key`.
- Configure `WEBHOOK_ALLOWED_HOSTS` as a comma-separated list of exact HTTPS destination hostnames before registering endpoints. The server rejects unallowlisted hosts, redirects, non-public DNS answers, and oversized event/response bodies. Set a strong, stable `SECRET_KEY`; rotating it requires re-registering webhooks because stored secrets are encrypted with it.
- Completed production orders emit `production_order.completed`. Delivery attempts retry with capped exponential backoff; after eight failed attempts a delivery is marked failed.
- Managers and admins can download a certificate at `GET /api/v1/orders/{orderId}/certificate.pdf`. It is only generated for a completed order with its job card locked after production, QC, and packing reconciliation.
