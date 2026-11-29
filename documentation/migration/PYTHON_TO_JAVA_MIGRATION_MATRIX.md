# Python/FastAPI to Java 17/Spring Boot 3 Migration Matrix

## 1. Module & Infrastructure Mapping

| Legacy Python Module | Responsibility | Target Java 17 / Spring Boot Package | Status |
|---|---|---|---|
| `backend/app/main.py` | FastAPI app, CORS, TrustedHost, RateLimiter, `/health`, `/` | `com.project.ProjectApplication`, `config/WebConfig`, `config/SecurityConfig`, `controller/HealthController` | Planned |
| `backend/app/core/config.py` | Env settings, DB URL normalization, CORS, QR config | `config/AppProperties.java`, `resources/application.yml` | Planned |
| `backend/app/core/security.py` | BCrypt (cost 12), HS256 JWT access/refresh tokens | `security/JwtService.java`, `security/SecurityConfig.java` (`BCryptPasswordEncoder(12)`) | Planned |
| `backend/app/core/permissions.py` | `Role` enum (`ADMIN`, `MANAGER`, `OPERATOR`, `QC`, `PACKING`, `AUDITOR`), `@PreAuthorize` | `security/Role.java`, `security/UserPrincipal.java`, `@EnableMethodSecurity` | Planned |
| `backend/app/db/base.py`, `session.py` | SQLAlchemy `SessionLocal`, Hikari/Neon pooling | Spring Data JPA + HikariCP (`application.yml`) | Planned |
| `backend/alembic/*` | Schema migrations (`0001`–`0004`) | Flyway (`db/migration/V1__baseline.sql`, `V2__sync_notifications_auth.sql`) | Planned |
| `backend/app/models/*.py` (13 files) | SQLAlchemy ORM entities | `entity/*.java` (JPA entities mapped to exact Neon tables/columns) | Planned |
| `backend/app/schemas/*.py` (14 files) | Pydantic request/response DTOs | `dto/*.java` (records/classes with Jakarta Validation) | Planned |
| `backend/app/services/order_service.py` | Order creation, area calc, listing, job card + routing generation | `service/OrderService.java` | Planned |
| `backend/app/services/job_card_service.py` | Job card detail, QR URL/rotation/expiry, `attempt_final_close` gates | `service/JobCardService.java` | Planned |
| `backend/app/services/scan_service.py` | QR scan `START`/`CLOSE`, sequence checks, `OperationRun`, `ScanEvent` | `service/ScanService.java` | Planned |
| `backend/app/services/qc_service.py` | QC inspection validation, holds, packable balance, rework resolution | `service/QcService.java` | Planned |
| `backend/app/services/packing_service.py` | Packing batch creation, balance check, step/job card completion | `service/PackingService.java` | Planned |
| `backend/app/api/auth.py` | `/api/v1/auth/login`, `/refresh`, `/me` (+ new `/logout`, rate limit) | `controller/AuthController.java` | Planned |
| `backend/app/api/customers.py` | `/api/v1/customers` CRUD | `controller/CustomerController.java` | Planned |
| `backend/app/api/projects.py` | `/api/v1/projects` CRUD | `controller/ProjectController.java` | Planned |
| `backend/app/api/products.py` | `/api/v1/products` CRUD | `controller/ProductController.java` | Planned |
| `backend/app/api/work_centers.py` | `/api/v1/work-centers` CRUD | `controller/WorkCenterController.java` | Planned |
| `backend/app/api/orders.py` | `/api/v1/orders` CRUD, job-card generation, QR | `controller/OrderController.java` | Planned |
| `backend/app/api/job_cards.py` | `/api/v1/job-cards` list, detail, QR, rotate, close, audit-events | `controller/JobCardController.java` | Planned |
| `backend/app/api/scans.py` | `/api/v1/scans`, `/lookup/{qr_token}`, `/audit` | `controller/ScanController.java` | Planned |
| `backend/app/api/qc.py` | `/api/v1/qc` inspections, packable-balance, rework resolve | `controller/QcController.java` | Planned |
| `backend/app/api/packing.py` | `/api/v1/packing` batches, balance | `controller/PackingController.java` | Planned |
| `backend/app/api/reports.py` | `/api/v1/reports/production-summary`, `/job-card/{id}/audit` | `controller/ReportController.java` | Planned |
| `backend/app/api/raw_materials.py` | `/api/v1/raw-materials` CRUD, stock, movements, availability, cutting patterns | `controller/RawMaterialController.java`, `service/RawMaterialService.java` | Planned |
| `backend/seed.py` | Initial seed data | Java `CommandLineRunner` (dev/seed profile only, non-destructive) | Planned |

## 2. New Cross-Platform Modules Required

| Feature | Endpoints / Modules | Target Package |
|---|---|---|
| Refresh Token Rotation & Logout | `POST /api/v1/auth/logout`, `refresh_tokens` table, revocation | `security/RefreshTokenService.java` |
| Unified Dashboard & Records & Workflows API | `GET /api/v1/dashboard`, `/api/v1/records/**`, `/api/v1/workflows/**` (wrapping/exposing MES domain cleanly for both web & mobile) | `controller/DashboardController.java`, `controller/RecordController.java`, `controller/WorkflowController.java` |
| Notifications & Push | `GET /api/v1/notifications`, `POST /api/v1/notifications/{id}/read`, `POST /api/v1/devices/register`, `DELETE /api/v1/devices/{id}` | `notification/*` |
| Offline Synchronization & Conflicts | `POST /api/v1/sync/push`, `GET /api/v1/sync/pull`, `GET /api/v1/sync/status`, `POST /api/v1/sync/resolve` | `sync/*` |
| Consistent Error Envelope | `@RestControllerAdvice` returning RFC-compatible JSON with `detail` (for existing web compatibility) + structured `code`/`fieldErrors` | `exception/GlobalExceptionHandler.java` |
