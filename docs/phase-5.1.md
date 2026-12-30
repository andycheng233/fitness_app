# Phase 5.1 · Sync reliability and custom exercise tracking

**December 30, 2026 · v0.5.1** · [Open Tempo](https://andycheng233.github.io/fitness_app/)

## Updating an existing installation

Keep the installation and its local data. If sync is already paused, export a JSON backup from Settings before refreshing. Let local saves finish, open Tempo online, close all Tempo windows and reopen. Stay signed in to the same account. Check for **Settings → Custom exercises** if your library has custom entries. Wait for **Synced** before switching devices.

If a conflict is still present, open Settings and use **Retry sync**. Tempo identifies the affected type of entry. Choosing **Keep device changes** or **Keep cloud changes** resolves conflicting entries together and keeps independent edits from both copies. For incompatible calendar operations, such as two different workouts on the same day, the app still offers whole-log replacement after confirmation. Export before using that option.

## Sync changes

- The device records a pending upload version in its existing IndexedDB record before sending. New edits are retained during a slow upload. An acknowledged write advances the sync baseline even when the user is already editing the next set.
- After an interrupted request or reload, a matching cloud version identifies the device’s own write. Compare optional fields the way they survive JSON serialization. Preserve the server version check for actual concurrent edits.
- Merge independent incoming edits before uploading. A device can adjust a scheduled day and start it before the next sync. A conflicting deletion or replacement from another device still needs review.
- A completed workout takes precedence over a stale draft with the same ID. No automatic whole-log replacement was added. No database schema migration is required.

## Muscle groups

**Add exercise → Create custom exercise** includes a primary muscle selector. A recognizable movement name can suggest a group. Check it before saving. Choose **No muscle group** for activities that should stay outside muscle totals.

Use **Settings → Custom exercises** to change assignments. The muscle map and weekly review use the current library assignment for matching exercise names and tracking modes, including past workouts. No rewrite of completed sets or calendar entries is needed. Each completed working set contributes to one primary muscle. Warm-ups remain excluded.

## Checks

Regression scenarios include continuing to type during an upload, losing the response and reloading, resolving a conflicting weigh-in while keeping independent hydration entries, editing a scheduled workout before starting, and correcting historical custom exercise totals after an offline reload. Browser tests use synthetic accounts and simulated network responses. A physical phone with an existing unresolved conflict still requires a field check.

All 38 automated checks passed locally, alongside the isolated database suites and the Phase 5 to Phase 5.1 upgrade check. The upgrade retained a workout in progress across an offline restart.
