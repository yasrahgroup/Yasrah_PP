# Contributing to Glass ERP Monorepo

## Module Rules
1. **Backend (`backend/java`)**: Place all new features under `com.project.modules.<module>`. Never access another module's `internal/` package or `infrastructure/repository/` directly. Add `@ApplicationModule` in `package-info.java` and verify with `ArchitectureTest`.
2. **Web (`apps/web/src/modules/*`)**: Keep business UI in `modules/<name>/` and shared technical primitives in `packages/*`.
3. **Mobile (`apps/mobile`)**: Offline writes are restricted to Inventory, QR Scanning, and Site Operations.
4. **Shared Packages (`packages/*`)**: Never add business-domain logic (sales, inventory, finance, production) to shared packages.

## Scaffolding & Verification
```powershell
node tools/generators/scaffold-module.mjs web <module-name>
node tools/generators/scaffold-module.mjs backend <module-name>
pnpm run audit:boundaries
pnpm run quality:check
pnpm run build:packages
```
