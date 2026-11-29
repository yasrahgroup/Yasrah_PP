# Security, Tenant Isolation & Database Ownership

## 1. Authentication & Token Lifecycle
- **JWT + Refresh Token Rotation**: Short-lived JWT access tokens + rotating refresh tokens stored hashed in `refresh_tokens`.
- **Redis Token Revocation**: `TokenRevocationService` records revoked JTIs in Redis (`tenant:{tenantId}:revoked-token:{jti}`) with automatic TTL expiration and an in-memory fallback when `REDIS_ENABLED=false`.
- **RBAC**: `RoleGuard` + `PermissionService` enforce role and fine-grained `Permission` checks across all endpoints.

## 2. Multi-Tenant Isolation
- Every HTTP request passes through `TenantFilter`, which resolves `X-Tenant-Id` (defaulting to `00000000-0000-0000-0000-000000000001` for legacy single-tenant clients), sets `TenantContext`, and binds `tenantId` to SLF4J `MDC`.
- `V6__multi_tenancy_and_platform_core.sql` adds `tenants`, `tenant_id` columns and tenant-aware indexes across core business tables, plus `company_settings`, `platform_features`, `tenant_features`, and `tenant_subscriptions`.

## 3. Database Ownership & Flyway
- **Neon PostgreSQL (`neondb`)** is configured exclusively via environment variables (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE`).
- **Flyway** (`backend/java/src/main/resources/db/migration`) owns 100% of schema migrations (`V1`–`V6`).
- **Hibernate** runs in `validate` mode in production (`spring.jpa.hibernate.ddl-auto: validate`).
