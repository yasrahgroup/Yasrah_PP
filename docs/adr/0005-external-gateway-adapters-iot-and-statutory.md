# ADR-0005: External Gateway Adapters for IoT (OPC UA / MQTT) and Statutory Compliance (India GST)

- **Status**: Accepted
- **Date**: 2026-12-08
- **Related**: R4 (External Gateways), Milestones M4 (`V55`) & M6 (`V65`), ADR-0003

## Context
YASRAH GLASS INTELLIGENCE must integrate with external systems not yet provisioned in the local development environment:
1. **Shop-Floor IoT Gateways (Domain C, M4):** OPC UA servers and MQTT brokers connected to glass cutting tables, CNC centers, tempering furnaces, and IGU lines.
2. **Statutory Gateways (Domain H, M6):** India GST Invoice Registration Portal (IRP) for e-Invoicing (IRN/QR) and NIC e-Way Bill (EWB) generation, plus EDI (X12/EDIFACT) and OIDC/SAML identity providers.

Per R4 and R2:
- Machine networks MUST NEVER be exposed publicly.
- The codebase MUST NOT replace real business logic with hardcoded dummy success responses, while still running cleanly and deterministically when external sandbox/production gateways are unprovisioned locally.

## Decisions
1. **Clean Spring Adapter / Gateway Interfaces (`Port & Adapter` Pattern):**
   - **IoT (`com.project.modules.smartfactory.api`):** Define `TelemetryIngestionAdapter` with protocol-specific implementations `MqttTelemetryAdapter` and `OpcUaTelemetryAdapter` configured via `iot_gateway_endpoints` and `app.iot.*` properties.
   - **Statutory India GST (`com.project.modules.finance.api` / `infrastructure`):** Define `EinvoiceGatewayAdapter` (IRP JSON schema builder, IRN request/cancel) and `EwayBillGatewayAdapter` (EWB generation/cancel/validity extension), alongside `EdiGatewayAdapter` in `reporting`.
2. **Three Explicit Runtime Modes (No Silent Fake Business Logic):**
   - `GATEWAY_HTTP` / `PROTOCOL_CLIENT`: Production/sandbox mode invoking the real configured HTTPS/OPC-UA/MQTT endpoint with mTLS/HMAC/token auth, strict timeouts, circuit-breaker/retry via `integration_outbox_events`, and SSRF/private-network policy checks.
   - `LOOPBACK_SIGNED_EMULATOR` (dev/test-only when explicitly configured via `app.gateways.*.mode=emulated`): Executes full local schema validation, GST HSN/tax calculation, IRN hash/payload assembly, or deterministic OPC-UA/MQTT message framing and records explicit `EMULATED` status metadata — never impersonating a live statutory clearance in `production` profile (`app.env=production` fails fast if live credentials are missing when enabled).
   - `DISABLED` (default when feature flag is off): Fails closed with HTTP 403 (`FEATURE_DISABLED`) or `503 Gateway Not Configured`.
3. **Private Network Isolation for Industrial IoT:**
   - `iot_gateway_endpoints` rejects public internet schemes/endpoints for OT polling (`OpcUaTelemetryAdapter`) and enforces outbound-only broker/edge-collector connections (`MqttTelemetryAdapter` subscribing to plant-local/VPN-tunneled brokers, authenticated per tenant/machine, validated by `WebhookUrlPolicy`-style CIDR/host allowlists).
   - Inbound edge push endpoints (`/api/v1/smart-factory/telemetry/ingest`) require dedicated scoped gateway credentials bound to a single `tenant_id` and `iot_gateway_endpoints.id`.

## Consequences
- **Positive:** Enables end-to-end deterministic testing of payload building, validation, error handling, outbox retries, and UI workflows locally while keeping production gateway swaps purely configuration-driven.
- **Trade-off:** Requires strict profile validation (`app.env=production`) so emulated gateway modes can never accidentally run in production.

## Verification
- `TelemetryRingBufferAndOeeTest` (M4) verifies private-network endpoint validation, tenant-bound gateway ingestion, and protocol adapter contract.
- `GstGatewayAndEdiAdapterTest` (M6) verifies full GST invoice payload validation, HSN/CGST/SGST/IGST math, signed/emulated vs HTTP adapter dispatch, idempotency, and audit logging.
