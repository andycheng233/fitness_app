# Phase 1 · Offline workout logger

**Completed December 28, 2026** · [Launch](https://github.com/andycheng233/fitness_app/commit/7f66409) · [Phone layout fixes](https://github.com/andycheng233/fitness_app/commit/8c703b0)

## What shipped

- Installed Tempo from GitHub Pages with a home-screen icon and an offline cache. The first launch needs internet access.
- Added a blank workout, three editable starter routines, custom exercises, substitutions, reordering, warm-ups, notes and previous set values.
- Supported weight, assisted and bodyweight movements, time and distance. Rest timers track elapsed time across screen locks. No background alarm was added.
- Saved live drafts, preferences, routines and completed sessions in IndexedDB. Added JSON export and restore, repeat workout, local history and best-load summaries.
- Corrected the selected tab and made exercise categories wrap on smaller screens after the first release.

## Verification

Six Chrome tests passed locally and on GitHub Pages. They covered responsive navigation, exercise filters, offline reload, recovery, completion, export and restore, custom routines, units, warm-ups, timed activities and exclusion of unchecked sets. A clean Chrome profile also passed the installability check. Testing used simulated phone screens. Physical iOS and Android installs still need device checks.

## Handoff

Each installation owned a separate log. Clearing site storage could remove that log. Phase 2 must keep the existing database and accept Phase 1 backups. Cloud storage should require an explicit account action.
