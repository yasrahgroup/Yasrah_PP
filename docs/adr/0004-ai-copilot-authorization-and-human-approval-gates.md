# ADR-0004: AI Copilot Authorization, Zero Raw SQL, and Human Approval Gates

- **Status**: Accepted
- **Date**: 2026-12-08
- **Related**: R2 (AI Guardrail), Milestone M5 (`V61`), `YASRAH_PERMISSION_MATRIX.md`

## Context
Domain G introduces **Yasrah AI Copilot**, Document Intelligence (BOQ/drawing PDF/OCR extraction), Sales & Demand Forecasting, Operational Anomaly Detection, and Workflow Automation inside a new `com.project.modules.aiintelligence` Spring Modulith module.

Allowing an LLM or AI agent to generate SQL queries, hold unrestricted database credentials, or directly execute mutations against financial, inventory, procurement, or administrative entities creates critical security and data-integrity risks:
- Cross-tenant data leakage bypassing `TenantContext` or PostgreSQL RLS.
- Privilege escalation bypassing `RbacPermissionEngine`, `RecordScope`, and `FeatureAccessService`.
- Unintended financial postings, stock deductions, PO approvals, or user/role changes without accountability.

## Decisions
1. **Typed RBAC-Scoped Tool Facades Only (Zero LLM-Generated SQL):**
   - `aiintelligence` MUST NOT inject `JdbcTemplate`, `EntityManager`, or external module `infrastructure.repository.*` classes to run ad-hoc or dynamic queries.
   - All AI read retrieval executes exclusively through typed Java service ports (`AiQueryPort` / `RbacScopedAiToolFacade`) calling existing module `@NamedInterface("api")` services.
   - Every tool invocation runs under the calling user's active `SecurityContext` (`UserPrincipal`) + `TenantContext`, explicitly checking `@authz.allow(...)` and `AuthorizationEvaluator.hasRecordAccess(...)` before invoking the underlying domain service and filtering returned fields by user permission/scope.
   - Any AI-generated SQL string, dynamic `createNativeQuery(...)` with concatenated parameters, or separate high-privilege DB role for AI is strictly prohibited and enforced via ArchUnit / security tests.
2. **Mandatory Human Approval Checkpoints (`PENDING_APPROVAL`):**
   - AI Copilot and automation pipelines **never mutate ERP business state directly** (including quotations, sales orders, POs, stock adjustments/issues, production schedules, invoices/journals, or RBAC/settings).
   - Every AI-recommended action persists an immutable `ai_action_proposals` record (`V61`) with `status = 'PENDING_APPROVAL'`, `requested_by`, `tenant_id`, `target_module`, `payload_json`, and `@Version`.
   - Execution occurs ONLY when an authorized human user (distinct from automated system triggers and holding the target domain's approval permission, e.g., `AI.APPROVAL.DECIDE` + target domain permission) explicitly confirms the proposal via `/api/v1/ai/proposals/{id}/approve`.
   - Document Intelligence extractions (`ai_document_extractions`) similarly require explicit human review/confirmation before creating `estimation_records` or `boq_records`.
3. **Immutable AI Audit Trail & Provider Abstraction:**
   - Every Copilot prompt, tool call list, proposal creation, and approval/rejection decision is logged to `ai_conversation_audits` (tenant-scoped RLS) and `SecurityAuditService` (`security_audit_logs`).
   - External LLM / OCR calls go through `AiProviderAdapter` (configurable HTTP/OpenAI-compatible/local deterministic fallback — never hardcoded fake ERP answers).

## Consequences
- **Positive:** Eliminates SQL injection and cross-tenant prompt-injection blast radius, guarantees full `RecordScope` & `DENY`-override compliance, and satisfies enterprise auditability for automated recommendations.
- **Trade-off:** Adds a deterministic two-step (`PROPOSE` → `APPROVE`) UX flow in `apps/web/src/modules/ai-copilot` and requires explicit `@NamedInterface("api")` read ports on domain modules queried by Copilot.

## Verification
- `AiAuthorizationAndNoRawSqlGuardrailTest` verifies: (a) ArchUnit rule forbidding `EntityManager`/`JdbcTemplate` SQL string interpolation or external repository access inside `aiintelligence`; (b) user without `FINANCE.READ` cannot retrieve financial summaries via Copilot; (c) cross-tenant queries are denied; (d) AI proposals cannot transition to `EXECUTED` without a valid authorized human approval call.
