# Expense Tracker — Agent & Contributor Guide (`AGENTS.md`)

**Origin Conversation:** `af40e770-7d63-40da-997b-8a9082a8c31e`  
**Primary Device:** Samsung Galaxy Tab A9+ (`SM_X216B`, ADB serial `R9TY101DSRZ`, Android 16 / API 36)  
**Design System:** Apple HIG Minimalist (Light-first + first-class Dark Mode, `tabular-nums`, 8pt spacing, hairline borders, frosted glass, zero clutter)

---

## Branch Strategy

| Branch | Remote | Purpose | App ID | Network / Cloud / OTA |
|---|---|---|---|---|
| `main` *(primary)* | `origin` → **Forgejo (private)** `ssh://git@192.168.1.103:222/ardzey/expense-tracker.git` (Tailscale: `100.124.80.41:222`) | Personal Tab A9+ build | `com.expensetracker.tablet` | Offline-first + Firebase Firestore sync + Google Sign-In (`tab-expenses-2026`) + wireless OTA via `updates.zeylabs.dev` & `tab-expenses-2026.web.app/releases/version.json` |
| `public-offline` *(fork of `main`)* | `public` → **GitHub (public)** `https://github.com/ardzeyFTW/expense-tracker-offline.git` | Public downloadable edition | `com.expensetracker.offline` | **100% offline / air-gapped.** Zero `INTERNET` / `REQUEST_INSTALL_PACKAGES` permissions, no Firebase SDK, no Google Sign-In, no OTA updater. Pure `localStorage` + Export/Import JSON backup. |

> **Never push `main` to `public` (GitHub).** `public` is strictly for `public-offline`. Push `main` to `origin` (Forgejo on `natnatserver`).

### Syncing UI/feature changes from `main` → `public-offline`
When you build a new UI feature or fix on `main` and want it in the public offline edition:
```powershell
git checkout public-offline
git merge main
```
Keep the offline-detached versions of these files when resolving conflicts:
- `src/lib/firebase.ts` (no-op stub)
- `src/lib/otaUpdater.ts` (no-op stub)
- `src/context/AppContext.tsx` (local-only, zero Firebase/Auth imports)
- `src/App.tsx` (no `AuthModal`, `AccountModal`, `UpdateModal`, or OTA check)
- `src/components/settings/SettingsView.tsx` (Local Storage & Backup only, no sign-in or App Updates)
- `android/app/src/main/AndroidManifest.xml` (no `INTERNET` / `REQUEST_INSTALL_PACKAGES`)
- `android/app/src/main/java/com/expensetracker/tablet/MainActivity.java` (no `AppUpdaterPlugin`)
- `android/app/build.gradle` (`applicationId "com.expensetracker.offline"`)
- `capacitor.config.ts` (`appId: 'com.expensetracker.offline'`, no `FirebaseAuthentication`)
- Keep deleted on `public-offline`: `AppUpdaterPlugin.java`, `scripts/publish-ota.mjs`, `scripts/push-firestore-rest.mjs`, `scripts/import-entries.mjs`

Always return to `main` after updating `public-offline`.

---

## Mandatory Project Rules

1. **No unrequested builds/installs/deploys** (`.gemini/rules/project-workflow.md`):
   - Do **NOT** run `npm.cmd run build`, `npx.cmd cap sync`, `.\gradlew.bat`, `adb install`, or `node scripts/publish-ota.mjs` unless the user explicitly asks.
2. **Windows PowerShell 5.1**:
   - Always use `npm.cmd` and `npx.cmd` (`npm`/`npx` fail ExecutionPolicy).
   - Never use `&&` / `||` — use `;` and check `$LASTEXITCODE`.
3. **Preserve Tablet Data**:
   - Always use `adb install -r` (in-place upgrade). **NEVER** run `pm clear`.
4. **Firestore Security Rules (`main` only)**:
   - Always delegate any `firestore.rules` changes to the `firestore-rules-author` subagent.
5. **Local Dev Preview**:
   - Run on port `5199` (port `5173` is used by another app): `npx.cmd vite --port 5199 --strictPort --host 127.0.0.1`.
   - Use `http://localhost:5199/` when testing Google Sign-In locally (authorized redirect URI in Firebase).
6. **Never commit secrets or personal data**:
   - `.env`, `android/app/google-services.json`, `scripts/ate-nene-2023-2026.json`, `*.apk`, and `*.keystore` are gitignored.

---

## Key Architecture (`main`)

- **State & Sync:** `src/context/AppContext.tsx` (offline-first `localStorage` + synchronous ref updates + Firestore LWW merge via `src/lib/offlineSync.ts`, `buildSettingsPayload()` strictly matches `firestore.rules`)
- **UI Views:**
  - `src/components/layout/Sidebar.tsx` — Folders, standalone trackers, Search, bottom-left Account & Settings (flush against solid dark Android nav bar)
  - `src/components/home/HomeDashboard.tsx` — Calendar-first Overview → Analytics → Recent Entries
  - `src/components/home/ExpenseCalendar.tsx` — Spending Heatmap default, clickable adjacent-month dates, 420ms vertical slide
  - `src/components/home/AnalyticsCharts.tsx` — Continuously scrollable Monthly Spending & Spending Trend (`trendLine` default OFF), Breakdown by Tracker donut (`This Month`, `Last 3 Months`, `Year (Jan–Dec)`, `All Time`), portal hover tooltips
  - `src/components/home/RecentEntries.tsx` — Latest 10 entries across trackers, grouped with date gaps and larger month gaps (no Show more button)
  - `src/components/tracker/TrackerView.tsx` — Full-width frosted sticky header (regular blur `blur(10px)`), per-year filter (default current year, persisted per tracker), filter-scoped `Total Sum`, single total card + inline bar chart (no Avg/entry, no Peak), Month/Year gaps
  - `src/components/tracker/EntryInspectorSheet.tsx` — Dedicated 2-column popup, standard calculator keypad, auto-focused `Final Amount`, left/right position setting, custom portaled `DatePicker`, 2-button footer & unsaved prompt
  - `src/components/settings/SettingsView.tsx` — Theme, Currency (`PHP` default), Date Format, Default Running Total, visual Calculator Position preview cards, Show Time (default OFF), Month/Year Gaps, Calendar Style previews, Overview Widgets preview, Cloud Backup / JSON Export & Import, App Updates
- **OTA Updater (`main` only):**
  - Native plugin: `android/app/src/main/java/com/expensetracker/tablet/AppUpdaterPlugin.java`
  - Web bridge & modal: `src/lib/otaUpdater.ts`, `src/components/modals/UpdateModal.tsx`
  - APK server: `expense-tracker-ota.service` on `natnatserver` (`127.0.0.1:8768`, `/home/ardzey/expense-tracker-releases/`) exposed via Cloudflare Tunnel at `https://updates.zeylabs.dev/expense-tracker.apk`
  - Manifest: `https://tab-expenses-2026.web.app/releases/version.json` (CORS `*`, `no-store`)
  - Publish command (only when asked): `node scripts/publish-ota.mjs --notes "What changed..."`
- **Android Build Tuning (`android/gradle.properties`):**
  - `org.gradle.jvmargs=-Xmx2048m`, `daemon=true`, `parallel=true`, `caching=true`, `configureondemand=true`, `org.gradle.java.home=C:/Program Files/Microsoft/jdk-21.0.13.103-hotspot`
  - Solid dark bottom taskbar in `MainActivity.java` & `styles.xml` with consumed bottom `navigationBars` inset (prevents double-padding on Android 16 / API 36).
