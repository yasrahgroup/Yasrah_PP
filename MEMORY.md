---
name: critical-compilation-fixes
description: Fixed three compilation blockers preventing test execution in the Yasrah Glass ERP/MES 2.0 project
metadata:
  type: project
---

Fixed three critical compilation errors:

1. **CrmService.java** — Removed duplicate `LEAD_TRANSITIONS` redeclaration at line 271 that conflicted with the original declaration at line 35 (`Map<String, List<String>>`). Backend compilation now passes.

2. **CrmSalesCommercialPhase3Test.java** — Fixed `EntitlementPort` mock from lambda to `Mockito.mock()` since the interface has multiple non-functional abstract methods.

3. **H2DatabaseInitializer.java** — Added try/catch around `CREATE ALIAS set_config` to handle alias already existing from previous test runs. Resolves `BadSqlGrammarException: Function alias "set_config" already exists`.

**Build verification:** `mvn compile` and `npm run build` both pass. RLS enforcement tests (12) compile and pass. 196 tests: 4 pre-existing non-Docker failures (test logic issues), 5 Docker/Testcontainers environment errors, 28 skipped.