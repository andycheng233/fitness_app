# Phase 2 · Accounts, progress and consistency

**December 28, 2026 · Implementation log** · [Open Tempo](https://andycheng233.github.io/fitness_app/)

## Using the release

1. Open Tempo from the home-screen icon while online. After the update downloads, close all Tempo windows and reopen. Keep the installation that contains your workouts.
2. Use Settings → Export to keep a private JSON backup. You can continue using Tempo without an account.
3. To sync, open Settings → Sign in or create account → Create a new account. Use the email associated with your Supabase organization. Confirm the email, then return to the original installation and sign in. If confirmation opens an empty browser log, leave the setup screen there and finish on your phone.
4. On that phone, choose **Copy my log and sync**. This copies workouts, routines, notes, measurements, goals, preferences and any open workout. The original device-only copy remains separate and appears again after sign-out. Do not start a fresh cloud log from another device first.
5. Wait for **Synced** before switching devices. Sign in on a second device with the same account to load the cloud copy. Existing accounts load their cloud log without merging an unrelated guest log.
6. Set your commitment under Progress → Edit goals. Log a weight from Today or Progress. To correct a reading, select its original date. Mark a rest day on Today.

## 2A · Accounts and sync

- Created the Tempo Supabase project in US East on the free tier. Set the authentication return URL to the GitHub Pages app and chose email and password. No Google Cloud setup or billing change.
- Added owner-only access policies, an account-specific local cache, a separate guest log, and a version check on cloud writes. Only the publishable key is used by the web app.
- The app saves to IndexedDB first. When online it checks for changes after edits, reconnects, reopening the app, and once a minute while visible. Settings also offers Sync now.
- Independent entries merge using the last shared version. Concurrent changes to the same entry pause sync. Export before resolving a conflict. Choosing a version replaces the **whole** competing log. Restoring a backup when signed in also changes the account log.
- The current implementation stores a versioned JSON snapshot per account. This keeps each update atomic. Large histories will eventually require smaller per-entry updates. A cloud copy does not replace independent backups.

## 2B · Progress

- Added a Progress tab with interactive date ranges, weight history, optional target, seven-day average, exercise trends, sets by group, exercise frequency, time, weekly volume and a 12-week activity calendar.
- Daily weight entries retain their original units. A new reading for the same date replaces the old one. Averages use only recorded days in the trailing seven days.
- Working sets exclude warm-ups. Best load compares with all earlier completed sessions after conversion. Estimated one-rep maximum uses Epley for 2–10 reps and the actual load for singles. Running and other distance events show distance, duration and pace.

## 2C · Consistency

- Added daily and weekly streaks, goal history, check-ins, workout milestones and records. The default goal is three completed sessions per week, editable from Progress.
- A completed workout, a weigh-in or a rest check-in earns one day. Weeks start Monday. A current day or week still in progress keeps the previous streak alive until the period closes. Only workouts count toward the weekly target.
- New workouts retain their local completion date and time zone. Phase 1 sessions contain timestamps only. Tempo derives their dates in the installation’s current zone when the log is upgraded.

## Verification and remaining checks

The browser suite covers the six original phone flows and new tests for legacy backups, measurements, goals, streaks, personal records, unit conversion, offline behavior and cross-device conflict handling. Two browser profiles use simulated authentication and database responses. The local PostgreSQL test checks row ownership, denied anonymous access and stale writes. The hosted database has row-level security enabled and denies anonymous reads.

Real email delivery and an authenticated round trip between physical devices still need a user account. The [Supabase default email service](https://supabase.com/docs/guides/auth/auth-smtp) restricts delivery to team members. Configure production email before inviting friends. Keep JSON exports private. No Google login, nutrition or social features are included.

## Release check · 0.2.0

[Source 5afa0ee](https://github.com/andycheng233/fitness_app/commit/5afa0ee) · [Pages build ae76874](https://github.com/andycheng233/fitness_app/commit/ae76874)

- All 11 tests passed against the local production build and the published site. Chrome reported no manifest or installation errors. A new window reopened offline.
- The live Supabase endpoint returned HTTP 401 for an anonymous read. The local policy checks passed.
- A separate upgrade test loaded the previous release, saved an unfinished set, installed the new cache, reopened offline, finished the session and found the correct load in Progress. An immediate reopen can still show the previous interface. Allow the download to finish, close all Tempo windows and wait a few seconds before reopening. Do not clear site data to force an update.
- A transaction on the hosted database verified insert, update and readback for a synthetic owner, rejected an outdated version, and blocked a second synthetic user from reading or updating that log. The transaction was rolled back. It used no personal workout data or email login.

## Google sign-in follow-up

The account screen checks Supabase’s provider settings when it opens. Once Google is enabled, **Continue with Google** starts an OAuth redirect to the project's Google provider. The first sign-in requires account selection or consent as requested by Google. Tempo restores and refreshes the saved session on later launches in the same installation. Signing out leaves the app signed out. Cloud log setup still asks before copying any workouts. No Google client secret belongs in this repository.

The simulated browser flow covers the return to the app, session restoration, sign-out, a cancelled redirect and email fallback. Google Cloud client setup and a real consent round trip are separate checks.
