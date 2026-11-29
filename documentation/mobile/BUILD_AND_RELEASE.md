# YasrahPP Mobile App — Development, Sync & Release Guide

## 1. Tech Stack
- **Framework**: React Native + Expo SDK 52 + Expo Router (`apps/mobile`)
- **Language**: TypeScript (strict mode)
- **Local Persistence**: `expo-sqlite` (`yasrah_mes.db`) + `expo-secure-store` (JWT & refresh tokens)
- **State & Networking**: Zustand (`useAppStore`), TanStack Query, `@yasrah/api-client`, `@yasrah/shared-validation`
- **Hardware & Push**: `expo-camera` (QR Job Card scanning), `expo-network` (auto-sync on reconnect), `expo-notifications` (FCM/APNs)

## 2. Local Development Setup
1. Start the Java 17 backend on port `8000`:
   ```powershell
   cd backend/java
   .\mvnw.cmd spring-boot:run
   ```
2. Configure mobile API URL in `apps/mobile/.env`:
   - Android Emulator: `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000`
   - iOS Simulator: `EXPO_PUBLIC_API_URL=http://localhost:8000`
   - Physical Device (LAN): `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:8000`
3. Start Expo:
   ```powershell
   pnpm run dev:mobile
   ```

## 3. Offline SQLite Architecture
SQLite stores non-secret domain state across 4 tables in `src/database/schema.ts`:
- `cached_records`: Latest synced Orders, Workflows, Customers, Projects, Products, Work Centers, Notifications.
- `offline_drafts`: Unsubmitted Production Order drafts auto-saved immediately to survive app kills.
- `sync_queue`: Queued offline mutations (`operation_id` UUID, exponential backoff retries up to 5 attempts, permanent error isolation, conflict payloads).
- `sync_metadata`: Incremental pull cursor (`last_pull_cursor`) & `last_sync_at`.

Sync runs automatically on:
- App startup & session restoration
- Foreground resume (`AppState === 'active'`)
- Network restoration (`expo-network`)
- Manual tap on the top `SyncStatusBanner` or `Profile` diagnostics

## 4. EAS Build & Store Submission (Android & iOS)
Install EAS CLI (`npm install -g eas-cli`) and authenticate (`eas login`), then run from `apps/mobile`:
- **Development client**: `eas build --profile development --platform android` (or `ios`)
- **Internal QA APK/IPA**: `eas build --profile preview --platform all`
- **Production release**: `eas build --profile production --platform all`
- **Submit to stores**: `eas submit --platform android` / `eas submit --platform ios`

Update `apps/mobile/eas.json` `EXPO_PUBLIC_API_URL` and configure `extra.eas.projectId` in `apps/mobile/app.json` after running `eas init`.
