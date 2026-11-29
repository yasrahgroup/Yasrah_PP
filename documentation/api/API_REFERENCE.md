#  Java 17 REST API Reference

Base URL: `http://localhost:8000` (local) / reverse-proxied at `/api` in web Docker setup.
All JSON payloads use `snake_case` naming (`spring.jackson.property-naming-strategy: SNAKE_CASE`).
Machine-readable OpenAPI 3.1 spec: [`openapi.json`](./openapi.json) (`GET /openapi.json`, Swagger UI at `GET /docs`).

## 1. Authentication & Devices
| Method | Endpoint | Purpose | Auth |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | Authenticate user, return JWT access + refresh tokens & user profile | Public |
| POST | `/api/v1/auth/refresh` | Rotate refresh token and issue new access token (detects reuse) | Public |
| POST | `/api/v1/auth/logout` | Revoke active refresh token session and audit logout | Authenticated |
| GET | `/api/v1/auth/me` | Return authenticated user profile & role | Authenticated |
| POST | `/api/v1/devices/register` | Register/update mobile device & Expo/FCM/APNs push token | Authenticated |
| DELETE | `/api/v1/devices/{id}` | Unregister device push token on sign out | Authenticated |

## 2. Dashboard, Records & Master Data
| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/dashboard` | KPI counts, unread notifications, recent orders, active workflows |
| GET/POST/PUT/DELETE | `/api/v1/records`, `/api/v1/records/{id}` | Cross-platform paginated records CRUD (optimistic locking via `expected_version`) |
| GET/POST/PUT/DELETE | `/api/v1/orders`, `/api/v1/orders/{orderId}` | Production Orders CRUD + area calculation ($W \times H / 10^6 \times Q$) |
| POST / GET | `/api/v1/orders/{orderId}/job-card`, `/qr` | Generate Job Card + 6-stage routing steps & retrieve QR token URL |
| GET/POST/DELETE | `/api/v1/customers`, `/api/v1/projects`, `/api/v1/products`, `/api/v1/work-centers` | Master data catalog; DELETE soft-deletes records to retain historical references |
| GET/POST/PATCH/DELETE | `/api/v1/raw-materials/**` | Raw glass/material inventory, stock movements & cutting patterns |

## 3. Floor Scanning, Workflows, QC & Packing
| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/workflows`, `/api/v1/workflows/{id}` | Workflow summary & full Job Card detail (steps, QC, rework, packing, audit) |
| POST | `/api/v1/workflows/{id}/actions` | Unified workflow actions (`SCAN_START`, `SCAN_CLOSE`, `QC_INSPECT`, `REWORK_RESOLVE`, `PACK_BATCH`, `CLOSE_JOB_CARD`) |
| GET | `/api/v1/scans/lookup/{qrToken}` | Lookup Job Card & current step state by QR UUID |
| POST | `/api/v1/scans` | Record station `START` or `CLOSE` scan with atomic lock & sequence enforcement |
| GET | `/api/v1/scans/audit` | Query floor scan audit trail |
| POST / GET | `/api/v1/qc/inspections`, `/api/v1/qc/{jobCardId}/*`, `/api/v1/qc/rework/{reworkId}/resolve` | Record QC inspection + holds, resolve rework (`RELEASED`/`REJECTED`) |
| POST / GET | `/api/v1/packing/batches`, `/api/v1/packing/{jobCardId}/balance` | Record packing batch validated against `packable_balance = qc_approved - total_packed` |
| POST | `/api/v1/job-cards/{jobCardId}/close`, `/qr/rotate` | Lock completed Job Card or rotate QR token |

## 4. Offline Synchronization & Notifications
| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/v1/sync/push` | Idempotent batched push (`operation_id`) returning `APPLIED`, `DUPLICATE`, `CONFLICT`, or `FAILED` per item |
| GET | `/api/v1/sync/pull?cursor=0&limit=100` | Incremental cursor-based delta pull from `sync_changes` |
| GET | `/api/v1/sync/status` | Server cursor, unread notifications & recent client sync operations |
| POST | `/api/v1/sync/resolve` | Resolve conflict (`KEEP_SERVER`, `FORCE_CLIENT`, `RETRY`) |
| GET / POST | `/api/v1/notifications`, `/api/v1/notifications/{id}/read` | Notification inbox & read acknowledgment |

## 5. Shift Handovers & Work Center Downtime
| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET / POST | `/api/v1/shift-handovers` | List recent handovers or record outgoing/incoming shift notes, open issues, safety notes, and accountable user |
| GET | `/api/v1/work-centers/downtime?work_center_id={id}` | List recent downtime records, optionally filtered by work center |
| POST | `/api/v1/work-centers/{workCenterId}/downtime` | Record downtime start, reason, and notes for a work center |
| PATCH | `/api/v1/work-centers/downtime/{id}/end` | Close an open downtime event and record resolution notes |
