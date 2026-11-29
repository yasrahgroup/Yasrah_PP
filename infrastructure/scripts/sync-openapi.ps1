# Sync OpenAPI specification from backend and regenerate @yasrah/api-client types
$ErrorActionPreference = "Stop"
Push-Location backend/java
./mvnw.cmd test -B "-Dtest=OpenApiExportTest"
Pop-Location
if (Test-Path documentation/api/openapi.json) {
    Copy-Item documentation/api/openapi.json contracts/openapi/openapi.json -Force
}
pnpm --filter @yasrah/api-client build
