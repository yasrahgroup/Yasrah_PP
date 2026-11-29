# Mobile Offline Synchronization Architecture

## 1. Approved Offline Write Scope
Offline writes in `apps/mobile` are strictly limited to:
- **Inventory operations** (stock movements, packing batches)
- **QR scanning workflows** (start/close routing steps)
- **Site operations & measurements** (shift handovers, downtime, field records)

Offline financial transactions or unapproved workflows are explicitly prohibited.

## 2. Architecture (`apps/mobile/src/offline-sync/`)
- `queue/`: Persistent SQLite operation queue (`queue-manager.ts`, `draft-manager.ts`) with idempotency keys (`operation_id`).
- `engine/`: Pull/push synchronization (`sync-manager.ts`, `pull-service.ts`, `push-service.ts`) backed by `/api/v1/sync/pull` and `/api/v1/sync/push`.
- `conflict-resolution/`: Version-based optimistic conflict detection (`conflict-resolver.ts`) supporting `KEEP_SERVER`, `FORCE_CLIENT`, and `RETRY` via `/api/v1/sync/resolve`.
