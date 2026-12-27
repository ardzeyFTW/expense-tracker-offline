# Expense Tracker (Offline Edition)

A clean, fast, **100% offline** expense tracker **optimized for Android tablets** and desktop browsers.

- **Website & Feature Tour:** https://ardzeyftw.github.io/expense-tracker-offline/
- **Download Android Tablet APK:** https://github.com/ardzeyFTW/expense-tracker-offline/releases/latest

> **Note:** The Android APK is currently optimized for **tablets** (large-screen layout). Phone-sized screens are not fully polished yet.

## Highlights

- **Zero internet required** — No cloud accounts, no Google Sign-In, no analytics, and no OTA updater.
- **Zero Android network permissions** — `INTERNET` and `REQUEST_INSTALL_PACKAGES` are completely removed from `AndroidManifest.xml`.
- **Private & local-first** — All folders, trackers, entries, and settings are stored strictly on your device (`localStorage`), with **Export / Import JSON** backups in Settings.
- **Built for daily clarity** — Folder & tracker organization, built-in arithmetic calculator popup, auto-focused Final Amount, customizable date formats, Spending Heatmap calendar, scrollable Monthly Spending bar chart, Breakdown by Tracker donut, Recent Entries grouped by date/month, and Light / Dark themes.

## Screenshots

| Analytics | Heatmap Calendar |
|---|---|
| ![Analytics](docs/images/analytics.png) | ![Calendar](docs/images/calendar.png) |

| Built-in Calculator | Ledger Table |
|---|---|
| ![Calculator](docs/images/calculator.png) | ![Table](docs/images/table.png) |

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
