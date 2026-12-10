# YASRAH GLASS INTELLIGENCE — Domain Event & Outbox Catalog

**Document Status:** Phase 0 Baseline (Grounded in `contracts/events/domain-events.schema.json`, `IntegrationOutboxService`, `WebhookService`, and `procurement` events)  
**Primary Sources:** `contracts/events/domain-events.schema.json`, `V5__integrations_conformance.sql`, `V32__unified_lifecycle_missing_modules.sql`, `IntegrationOutboxService.java`, `WebhookService.java`, `WebhookDeliveryScheduler.java`

---

## 1. Event Architecture & Envelope Contract

YASRAH GLASS INTELLIGENCE uses a two-tier event backbone inside the Spring Modulith modular monolith:
1. **In-Process Domain Events (`ApplicationEventPublisher`)**:
   - **Baseline State**: `ProcurementService` publishes 4 domain events (`PurchaseOrderApprovedEvent`, `PurchaseOrderReceivedEvent`, `ProcurementGoodsAcceptedEvent`, `SupplierInvoiceApprovedEvent`), consumed synchronously by `ProcurementInventoryEventListener` and `FinanceProcurementEventListener` via `@EventListener` with best-effort `try/catch` warning logs.
   - **Target Hardening (M1)**: Transition critical cross-module reactions to `@ApplicationModuleListener` (transactional after-commit with Spring Modulith event publication tracking) AND write external/async-reliable events atomically to `integration_outbox_events` in the same database transaction as the business mutation.
2. **Transactional Outbox (`integration_outbox_events`, `V32`)**:
   - Canonical JSON envelope defined by `contracts/events/domain-events.schema.json`:
     ```json
     {
       "required": ["event_id", "event_type", "tenant_id", "occurred_at", "payload"],
       "properties": {
         "event_id": { "type": "string", "format": "uuid" },
         "event_type": { "type": "string" },
         "tenant_id": { "type": "string", "format": "uuid" },
         "correlation_id": { "type": "string" },
         "occurred_at": { "type": "string", "format": "date-time" },
         "payload": { "type": "object" }
       }
     }
     ```
   - **Correlation ID Propagation**: `CorrelationIdFilter` captures/generates `X-Correlation-Id` into SLF4J `MDC("correlationId")`; services/listeners MUST populate `IntegrationOutboxEventEntity.correlationId` from `MDC.get("correlationId")` so end-to-end traces span HTTP -> domain service -> outbox -> webhook/consumer.

---

## 2. Existing Outbox & Webhook Delivery Mechanics

### 2.1 `IntegrationOutboxService` (`reporting` module)
- **Table (`V32`)**: `integration_outbox_events` (`id`, `tenant_id`, `event_id` UNIQUE, `event_type`, `aggregate_type`, `aggregate_id`, `correlation_id`, `payload`, `status` IN `('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED', 'DEAD_LETTER')`, `attempts`, `next_attempt_at`, `published_at`, `last_error`, `created_at`, `updated_at`).
- **Idempotent Enqueue**: `publish(OutboxPublishRequest)` checks `findByTenantIdAndEventId(tenantId, eventId)` before inserting `status = PENDING`.
- **Current Gap**: `IntegrationOutboxController` (`/api/v1/integration/outbox`) only exposes manual `list`, `publish`, and `updateStatus`; there is **no automated `OutboxDispatcherScheduler`** draining `PENDING` rows to internal consumers or `WebhookService`.

### 2.2 `WebhookService` & `WebhookUrlPolicy` (`reporting` module, `V5`)
- **SSRF & Network Hardening (`WebhookUrlPolicy.java`)**:
  - Requires `https://` scheme, port `-1` or `443`, no userinfo/query/fragment, no IP literals, and rejects `.localhost`, `.local`, `.internal`.
  - Requires exact hostname match in `app.webhook-allowed-hosts` (`WEBHOOK_ALLOWED_HOSTS`).
  - Resolves DNS via `InetAddress.getAllByName(host)` and rejects loopback, link-local, site-local, multicast, RFC 1918, CGNAT (`100.64.0.0/10`), documentation/benchmark CIDRs, and IPv6 ULA/special-use addresses.
  - Disables HTTP redirects (`connection.setInstanceFollowRedirects(false)`), enforces 3s connect / 5s read timeouts, and caps response body at 1 KiB.
- **Cryptographic & Idempotency Guarantees**:
  - Signing secret encrypted at rest with `AES/GCM/NoPadding` (`app.secret-key` SHA-256 derived key); outbound payloads signed with `X-Yasrah-Signature: sha256=<HMAC-SHA256>` plus `X-Yasrah-Event-Id` and `X-Yasrah-Event-Type`.
  - `Idempotency-Key` + SHA-256 payload hash prevents duplicate delivery (`409 Conflict` if same key is reused with different event/payload).
  - Payload max size: `64 KiB`.
- **Delivery Scheduler (`WebhookDeliveryScheduler`)**:
  - Polls every `5000ms` (`app.webhook-poll-delay-ms`), claims up to `20` due rows with `30s` `lease_token`/`lease_until`, retries up to `MAX_ATTEMPTS = 8` with exponential backoff `min(3600, 5 << min(attempts - 1, 9))` seconds (`5s, 10s, 20s, 40s, 80s, 160s, 320s, 640s`), transitioning to `DELIVERED` or `FAILED`.

### 2.3 Planned `OutboxDispatcherScheduler` (Milestone M1)
- **Tenant-Safe Polling**: Must iterate distinct `tenant_id` batches explicitly setting `TenantContext.setTenantId(tenantId)` and clearing in `finally` (required by PostgreSQL RLS `rls_tenant_isolation_check(tenant_id)`).
- **State Machine & Lease**: `PENDING` -> `PROCESSING` (optimistic claim with `next_attempt_at <= now()`) -> `PUBLISHED` on success, or `FAILED` with exponential backoff (`10s * 2^attempts`, capped at `3600s`).
- **Dead-Letter Queue (DLQ)**: After `attempts >= 10` (or non-retryable payload/schema error), transition to `DEAD_LETTER`, record truncated `last_error`, emit operational alert metric (`yasrah_outbox_dead_letter_total`), and expose replay action via `IntegrationOutboxController` (DTO-based).

---

## 3. Canonical Domain Event Catalog (Baseline + M1–M6)

### 3.1 Existing Baseline Events (`procurement` + `reporting`)

| Event Type / Class | Producer Module | Consumer(s) | Delivery Mode | Payload / Key Fields |
|---|---|---|---|---|
| `PurchaseOrderApprovedEvent` | `procurement` (`ProcurementService`) | Audit/Reporting (planned outbox bridge M1) | Spring `ApplicationEventPublisher` (sync) | `purchaseOrderId`, `tenantId`, `poNumber`, `supplierId`, `branchCode`, `totalAmount`, `approvedBy`, `occurredAt` |
| `PurchaseOrderReceivedEvent` | `procurement` (`ProcurementService`) | Audit/Reporting (planned outbox bridge M1) | Spring `ApplicationEventPublisher` (sync) | `purchaseOrderId`, `tenantId`, `poNumber`, `supplierId`, `branchCode`, `occurredAt` |
| `ProcurementGoodsAcceptedEvent` | `procurement` (`ProcurementService`) | `inventory` (`ProcurementInventoryEventListener`) | `@EventListener` (upgrade to `@ApplicationModuleListener` + outbox in M1) | `tenantId`, `grnId`, `grnNumber`, `materialCode`, `acceptedQty`, `batchNo`, `actorId` |
| `SupplierInvoiceApprovedEvent` | `procurement` (`ProcurementService`) | `finance` (`FinanceProcurementEventListener`) | `@EventListener` (upgrade to `@ApplicationModuleListener` + outbox in M1) | `tenantId`, `invoiceId`, `invoiceNumber`, `supplierId`, `totalAmount`, `taxAmount`, `invoiceDate`, `actorId` |

### 3.2 Milestone M1 Events (Domain B & Domain A Extensions)

| Event Type (`event_type`) | Producer | Consumer(s) | Channel | Key Payload |
|---|---|---|---|---|
| `crm.opportunity.converted` | `crm` | `sales`, `reporting` (outbox) | `@ApplicationModuleListener` + Outbox | `opportunity_id`, `sales_order_id`, `customer_id`, `estimated_value` |
| `glass.configuration.approved` | `glassengineering` | `estimation`, `sales`, `glass3dstudio` | `@ApplicationModuleListener` + Outbox | `configuration_id`, `product_id`, `bom_version`, `routing_template_id` |
| `cutting.optimization.completed` | `glassengineering` | `inventory` (remnants), `estimation` (yield/cost), `reporting` | `@ApplicationModuleListener` + Outbox | `run_id`, `estimation_id`, `sheets_used`, `waste_percent`, `remnants_created[]` |
| `production.schedule.updated` | `production` | `reporting` (notifications), `projects` | `@ApplicationModuleListener` + Outbox | `schedule_id`, `production_order_id`, `work_center_id`, `reason`, `new_window` |
| `passport.stage.recorded` | `production` / `qualitymanagement` / `inventory` | `production` (`GlassPassportService`), `customerportal` (M3) | `@ApplicationModuleListener` + Outbox | `passport_id`, `lite_code`, `stage`, `work_center_code`, `operator_id`, `metadata` |
| `quality.ncr.created` / `quality.scrap.recorded` | `qualitymanagement` | `inventory` (scrap stock movement), `finance` (scrap cost line), `reporting` | `@ApplicationModuleListener` + Outbox | `ncr_id`, `job_card_id`, `material_id`, `scrap_qty`, `defect_code`, `estimated_loss` |
| `cost.ledger.updated` | `finance` | `reporting`, `estimation` | Outbox | `order_id`, `planned_cost`, `actual_cost`, `variance_amount` |

### 3.3 Milestone M3 Events (Domain D — Customer & Dealer Portal)

| Event Type (`event_type`) | Producer | Consumer(s) | Channel | Key Payload |
|---|---|---|---|---|
| `portal.quotation.decided` | `customerportal` | `sales`, `reporting` (notifications + webhook) | `@ApplicationModuleListener` + Outbox | `quotation_id`, `customer_id`, `decision` (`APPROVED`/`REJECTED`), `decided_by_user_id` |
| `portal.ticket.created` | `customerportal` | `projects` (`AfterSalesServiceTicket`), `reporting` | `@ApplicationModuleListener` + Outbox | `ticket_id`, `customer_id`, `project_id`, `priority` |

### 3.4 Milestone M4 Events (Domain C Smart Factory, B2B CPQ, Domain E Facade/Fleet)

| Event Type (`event_type`) | Producer | Consumer(s) | Channel | Key Payload |
|---|---|---|---|---|
| `smartfactory.oee.shift_computed` | `smartfactory` | `reporting`, `finance` (energy/cost) | Outbox | `machine_id`, `shift_date`, `availability`, `performance`, `quality`, `oee_score` |
| `smartfactory.maintenance.alert_raised` | `smartfactory` | `production` (rescheduler), `reporting` (notifications + webhook) | `@ApplicationModuleListener` + Outbox | `alert_id`, `machine_id`, `severity`, `anomaly_metric`, `recommended_action` |
| `cpq.submittal.generated` | `customerportal` | `sales`, `projects` | Outbox | `cpq_session_id`, `customer_id`, `quotation_id`, `submittal_doc_id` |
| `dispatch.loading_plan.confirmed` / `warranty.claim.submitted` | `inventory` / `projects` | `customerportal`, `reporting` (webhook) | Outbox | `loading_plan_id`/`claim_id`, `vehicle_id`, `customer_id` |

### 3.5 Milestone M5 & M6 Events (Domain F/G BI & AI, Domain H Enterprise)

| Event Type (`event_type`) | Producer | Consumer(s) | Channel | Key Payload |
|---|---|---|---|---|
| `ai.proposal.created` / `ai.proposal.approved` / `ai.proposal.rejected` | `aiintelligence` | Target domain service (`procurement`/`production`/`sales` on approval only), `auditmanagement` | `@ApplicationModuleListener` + Outbox | `proposal_id`, `proposal_type`, `target_module`, `requested_by`, `approved_by`, `correlation_id` |
| `ai.anomaly.detected` | `aiintelligence` | `reporting` (notifications), `finance`/`production` | Outbox | `anomaly_id`, `domain`, `severity`, `metric_value`, `baseline_value` |
| `gst.einvoice.generated` / `gst.eway_bill.generated` | `finance` | `reporting` (outbox/webhook), `inventory` (`dispatch_notes`) | Outbox | `invoice_id`, `irn`/`ewb_no`, `ack_date`, `status` |
| `edi.transaction.received` / `edi.transaction.sent` | `reporting` | `sales`, `procurement`, `finance` | Outbox | `edi_id`, `standard` (`X12`/`EDIFACT`), `message_type`, `partner_id`, `status` |
