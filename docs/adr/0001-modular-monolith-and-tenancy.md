# ADR-0001: Modular Monolith, Shared-Schema Tenancy, and Offline Sync Scope

- **Status**: Accepted
- **Date**: 2026-11-27

## Context
Glass ERP spans a Spring Boot 3.4 backend, React 18 web portal, Expo SDK 52 mobile app, and Neon PostgreSQL. We need strict module boundaries without introducing distributed microservice operational overhead.

## Decisions
1. **Spring Modulith + ArchUnit**: Backend remains a single deployable modular monolith under `com.project.modules.*`, with module boundaries verified at test time.
2. **Shared-Schema Multi-Tenancy**: Neon PostgreSQL (`neondb`) uses a shared schema with mandatory `tenant_id` columns, `TenantContext`, and `TenantFilter` (`X-Tenant-Id`), backed by Flyway migrations (`V1`–`V6`).
3. **Contract-First OpenAPI**: Springdoc OpenAPI (`contracts/openapi/openapi.json`) generates TypeScript types in `@yasrah/api-client`, verified in CI.
4. **Scoped Mobile Offline Writes**: Expo SQLite offline writes are scoped strictly to Inventory operations, QR scanning workflows, and Site operations/measurements. Offline financial transactions are explicitly prohibited.
