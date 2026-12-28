# Tempo · Fitness app

[Open the workout log](https://andycheng233.github.io/fitness_app/) · [Development plan](fitness-app-plan.md)

A phone-first offline workout logger. Phase 1 uses React, TypeScript, Vite, Dexie and IndexedDB. There is no account, telemetry or workout backend.

## Install

1. Open the link in Safari on iPhone or Chrome on Android.
2. On iPhone, choose Share → Add to Home Screen, enable Open as Web App if offered, then Add. On Android, choose Menu → Add to Home screen → Install.
3. Open the new icon while online. In Settings, check for **Ready offline** and choose pounds/miles or kilograms/kilometers. Use that installation consistently. A browser tab and an installed app may have separate storage.
4. Start a blank workout or select a routine. Tap a set number to mark a warm-up. Check off completed sets to start rest. Timed exercises accept seconds or mm:ss. Finish saves checked sets only.
5. Use Settings → Export to keep a JSON backup. Restore replaces the local log after confirmation. Backups contain personal data and should stay private.

Data stays on the device. Clearing site data, uninstalling, or device storage eviction can remove it. There is no cloud sync. The timer uses wall time and catches up on reopen, with no lock-screen alarms. For real workouts avoid private browsing and simultaneous editing in different tabs. GitHub Pages projects on the same account share a web origin, so only host trusted projects there.

## Development

Use Node 20.19+ or 22.12+ and npm. Install dependencies with `npm ci` then run `npm run dev`. The service worker only runs in a production build. Run `npm run build` followed by `npm run preview` for local offline testing on localhost. With Google Chrome installed, `npm test` exercises the built site in isolated Playwright profiles. Set APP_URL to test a remote deployment ending in a slash.

## Publishing

Only the contents of dist and a .nojekyll file belong at the root of the gh-pages branch. Build from main, review dist and publish it to that branch. The cache version is derived from the build contents. Close all open Tempo windows after an update and reopen online to activate it.
