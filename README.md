# Expense Tracker (Offline Edition)

A clean, fast, **100% offline** expense tracker designed for tablets and desktop browsers.

- **Zero internet required** — No cloud accounts, no Google Sign-In, no analytics, and no OTA updater.
- **Zero Android network permissions** — `INTERNET` and `REQUEST_INSTALL_PACKAGES` are completely removed from the Android manifest.
- **Private & local-first** — All folders, trackers, entries, and settings are stored strictly on your device (`localStorage`), with **Export / Import JSON** backups in Settings.
- **Features** — Folder & tracker organization, built-in calculator popup (`400*2 + 120`), customizable date formats, Spending Heatmap calendar, scrollable Monthly Spending bar chart, Breakdown by Tracker donut, Recent Entries grouped by date/month, and Light / Dark themes.

## Run Locally

```bash
npm install
npm run dev
```

*(On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.)*

## Build Android APK

```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

The generated APK (`com.expensetracker.offline`) can be installed side-by-side without conflicting with other builds.
