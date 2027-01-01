# Tempo · Fitness app

[Open the workout log](https://andycheng233.github.io/fitness_app/) · [Development plan](fitness-app-plan.md)

A phone-first offline workout logger. Phase 1 uses React, TypeScript, Vite, Dexie and IndexedDB. Phase 2 adds optional Supabase accounts, private log sync, goals and progress charts. Phase 3 adds adaptive training plans, workout suggestions, a muscle map and weekly reviews. Phase 4 adds a food diary, USDA search, recipes, water tracking and nutrition trends. Phase 4.5 adds a workout calendar, manual and repeating sessions, and controls to remove workouts or end a generated plan. Phase 5 adds private profiles, friend invitations, shared summaries, group workouts, challenges and in-app reminders.

## Install

1. Open the link in Safari on iPhone or Chrome on Android.
2. On iPhone, choose Share → Add to Home Screen, enable Open as Web App if offered, then Add. On Android, choose Menu → Add to Home screen → Install.
3. Open the new icon while online. In Settings, check for **Ready offline** and choose pounds/miles or kilograms/kilometers. Use that installation consistently. A browser tab and an installed app may have separate storage.
4. Start a blank workout or select a routine. Tap a set number to mark a warm-up. Check off completed sets to start rest. Timed exercises accept seconds or mm:ss. Finish saves checked sets only.
5. Use Settings → Export to keep a JSON backup. Restore replaces the local log after confirmation. Backups contain personal data and should stay private.

Device-only data can be lost when clearing site data, uninstalling or through storage eviction. For optional sync, follow the Phase 2 log below. The timer uses wall time and catches up on reopen, with no lock-screen alarms. For real workouts avoid private browsing and simultaneous editing in different tabs. GitHub Pages projects on the same account share a web origin, so only host trusted projects there.

## Release logs

- [Phase 1 · Offline workout logging](docs/phase-1.md)
- [Phase 2 · Accounts, sync, progress and consistency](docs/phase-2.md)
- [Phase 3 · Adaptive training](docs/phase-3.md)
- [Phase 4 · Food and water](docs/phase-4.md)
- [Phase 4.5 · Manual workouts and calendar controls](docs/phase-4.5.md)
- [Phase 5 · Friends, group workouts and challenges](docs/phase-5.md)
- [Phase 5.1 · Sync reliability and custom exercise tracking](docs/phase-5.1.md)
- [Phase 5.2 · Rest days and daily streaks](docs/phase-5.2.md)

Every completed phase gets a Markdown file in docs/ and an entry here. Include the date, changes, migration steps, verification results and any outstanding checks. Keep personal logs, credentials and exports out of the repository.

## Development

Use Node 20.19+ or 22.12+ and npm. Install dependencies with `npm ci` then run `npm run dev`. The service worker only runs in a production build. Run `npm run build` followed by `npm run preview` for local offline testing on localhost. With Google Chrome installed, `npm test` exercises the built site in isolated Playwright profiles. Run `npm run test:db` for the isolated PostgreSQL policy test. Set APP_URL to test a remote deployment ending in a slash.

## Publishing

Only the contents of dist and a .nojekyll file belong at the root of the gh-pages branch. Build from main, review dist and publish it to that branch. The cache version is derived from the build contents. Close all open Tempo windows after an update and reopen online to activate it.


## Supabase

The production database has the migrations in supabase/001_log.sql, supabase/002_friends.sql and supabase/003_event_index.sql. For another deployment, apply those files in order to a fresh Supabase project, configure the app URL in Auth, and replace the public URL and publishable key in src/config.ts. Never include a service key in the client. The default email service is restricted to project team addresses.
