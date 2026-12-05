# On-Call Incident Response & Module Runbooks

## 1. Triage Checklist
1. Check `/actuator/health` and `/actuator/prometheus`.
2. Correlate logs using `X-Correlation-Id` and `tenantId` in SLF4J MDC.
3. Verify Neon PostgreSQL connectivity (`DB_HOST`, `DB_SSLMODE=require`) and Redis availability (`REDIS_ENABLED`).

## 2. Module Runbooks

### Security & Tenancy (`security`, `tenancy`)
- **Symptom**: `401 Unauthorized` or `400 Invalid X-Tenant-Id`.
- **Checks**: Verify `JWT_SECRET_KEY` consistency across instances, check `refresh_tokens` revocation and Redis `tenant:{id}:revoked-token:*` keys.

### Production & QR Scanning (`production`)
- **Symptom**: Duplicate/conflicting `START` or `CLOSE` scan errors (`409 Conflict`).
- **Checks**: Inspect `operation_runs` (`uq_operation_runs_one_in_progress_per_step`) and `scan_events` for the `job_card_id`.

### Inventory & Packing (`inventory`)
- **Symptom**: Negative stock or packing balance mismatch.
- **Checks**: Audit `raw_material_movements` ledger and `packing_batches` for the `tenant_id`.

### Quality Management & Certificates (`qualitymanagement`)
- **Symptom**: Certificate PDF generation fails (`422` / `500`).
- **Checks**: Confirm `production_orders.status = COMPLETED` and `qc_inspections` exist for the job card.

### Reporting, Sync & Webhooks (`reporting`)
- **Symptom**: Mobile sync queue stuck or webhook deliveries `FAILED`.
- **Checks**: Query `sync_operations` by `user_id` and `webhook_deliveries` (`status`, `last_error`, `next_attempt_at`).
