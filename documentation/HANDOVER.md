#  Multi-Platform Handover & Operations Guide

## 1. Delivered Components
| Component | Path | Technology | Status |
| --- | --- | --- | --- |
| Backend API | `backend/java` | Java 17.0.12 LTS, Spring Boot 3.4.5, Spring Security, Spring Data JPA, Flyway | Verified locally (11/11 tests) & against live Neon DB |
| Web Frontend | `frontend` | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query | Preserved UI + connected to Java APIs (16/16 Vitest passing, built) |
| Mobile App | `apps/mobile` | React Native, Expo SDK 52, Expo Router, TypeScript, Expo SQLite | Typechecked (0 errors), Jest passing (7/7 tests) |
| Shared Packages | `packages/*` | `@yasrah/shared-types`, `@yasrah/shared-validation`, `@yasrah/api-client` | Built & OpenAPI-synchronized |
| Infrastructure | `infrastructure/docker`, root compose & CI | Multi-stage Java 17 JRE + Nginx web Dockerfiles, GitHub Actions CI, `eas.json` | Configured & Python-free |

## 2. Database & Neon PostgreSQL Setup
- Existing Neon tables and records (`neondb`, including `alembic_version`, `users`, `customers`, `projects`, `products`, `work_centers`, `production_orders`, `job_cards`, `routing_steps`, `operation_runs`, `scan_events`, `qc_inspections`, `rework_items`, `packing_batches`, `raw_materials*`, `glass_cutting_patterns*`, `glass_products*`) are preserved cleanly.
- Flyway runs with `baseline-on-migrate: true` (`V1__baseline.sql` at version 1, `V2__sync_notifications_auth.sql` adding `version`, `updated_at`, `deleted_at`, and new tables `refresh_tokens`, `sync_operations`, `sync_changes`, `mobile_devices`, `notifications`, `security_audit_logs`).
- Always configure DB connectivity exclusively via `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE`.

## 3. Running Locally
1. **Backend**:
   - Ensure Java 17 (`java -version` = `17.0.12`) and environment variables (`DB_*`, `JWT_SECRET_KEY`).
   - Run `cd backend/java && .\mvnw.cmd spring-boot:run`.
   - Swagger UI: `http://localhost:8000/docs` • Health: `http://localhost:8000/health`.
2. **Web Portal**:
   - Run `pnpm install && pnpm run build:packages && pnpm run dev:web` (`http://localhost:5173`, proxying `/api` to `:8000`).
3. **Mobile App**:
   - Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` (`http://10.0.2.2:8000` for Android Emulator, `http://localhost:8000` for iOS Simulator, LAN IP for device).
   - Run `pnpm run dev:mobile`.

## 4. Production Deployment
- **Docker Compose**: Set required `.env` variables (`DB_*`, `JWT_SECRET_KEY`, `CORS_ORIGINS`), then run:
  ```bash
  docker compose -f docker-compose.prod.yml up --build -d
  ```
- **Mobile Stores (Android / iOS)**: Use Expo EAS profiles defined in `apps/mobile/eas.json` (`development`, `preview`, `production`), updating `EXPO_PUBLIC_API_URL` to your HTTPS API domain.

## 5. Security Checklist Before Go-Live
1. Rotate `JWT_SECRET_KEY` to a high-entropy 64+ byte production secret.
2. Restrict `CORS_ORIGINS` to exact production web/app origins.
3. Configure HTTPS/TLS termination in front of port `8000` / Nginx (`infrastructure/docker/nginx.web.conf`).
4. Reset any development/seed account passwords before exposing to public traffic.
