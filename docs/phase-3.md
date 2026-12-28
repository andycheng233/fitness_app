# Phase 3 · Adaptive training

**December 28, 2026 · v0.3.0** · Implementation log for [Tempo](https://andycheng233.github.io/fitness_app/).

## Get started

1. Open the existing Tempo installation online, close all Tempo windows after the update downloads, then reopen it. Keep your current installation and storage. Settings → Export saves a private backup.
2. On Today choose **Build my plan** or **Generate workout**. Routines now live under **Train**.
3. Optionally enter a description and choose **Fill from description**. Review the goals in priority order, days, minutes, sports, equipment, split, favorite exercises and exclusions. Preview the calendar and tap **Use this plan** to save. Profile drafts and preview changes are temporary until you accept them.
4. Choose **Review workout** on a scheduled day. Adjust the session if needed and start logging. Review the suggested weights, reps and times before checking off sets. Finish saves checked sets. Wait for **Saved on device** before closing, and for **Synced** before switching devices.
5. Open **Progress → Muscle map** or **Weekly review**. Return to Train to move a missed day or reuse a prior plan’s settings.

## 3A · Preferences and activities

Added training plan types, exercise options, backup checks and sync support. Plans are optional on older logs. Each saved schedule has an ID and a template version. A finished workout keeps its own exercises and results. Conflicting plan edits pause for review through the existing sync mechanism.

## 3B · Scheduling and templates

- Added Train with a three-step profile, an equipment-aware exercise library, saved routines, editable previews, 4–12 week schedules and a one-off workout generator on Today.
- Automatic scheduling counts fixed activities first, then spreads training across available days. Weeks in the plan start on the day it is accepted. Weekly goals and reviews use Monday through Sunday.
- Unknown activities become timed blocks. Saved routines can supply working sets. Time budgets reserve a warm-up, transitions and rest. The user can replace, remove, reorder or add movements, edit sets and rep ranges, and change the time budget.

## 3C · Progression

- Uses completed non-warm-up sets, unit conversion and an optional per-exercise effort rating. There is no inferred first load. Review the suggestion before starting, clear it, or type your own results while logging.
- Suggests one configured load step after all expected working sets reach the top at a consistent load with Easy or Moderate effort. Large steps are held back. Assistance moves in the opposite direction. A shortfall, failure or easy day can lower the target. Timed work shows previous duration and pace where available.

## 3D · Changes of plan

- Optional energy, sleep, soreness and motivation check-in. The shorter, easier option requires a tap. Changes can apply to the workout being started, one scheduled session or future matching sessions.
- Move missed workouts to an available date, skip them, or review a smaller commitment after two missed weekly goals. Accepted plans retain previous profiles for reuse. Completed workouts stay in History.

## 3E · Review

- Progress includes front and back views of working sets, last training dates, lifting volume and priority muscles. Each mapped movement counts once for its primary muscle. This is a simplified view of activity. It does not measure readiness or injury.
- Weekly review shows goal and schedule completion, minutes, sets, lifting volume compared with the preceding week, best loads, untrained priorities and a link to adjust next week.

## Scope and limits

- The profile uses local rules for common phrases. Confirm the structured fields. Limitation notes are reminders and do not automatically exclude exercises. Mark exclusions explicitly. No conversational coach, external model, new subscription or database migration was added.
- The templates, time estimates, effort and load rules are editable product defaults. They do not assess injuries or give medical clearance. See the [ACSM overview of individualizing resistance training](https://acsm.org/resistance-training-guidelines-update-2026/) for general background.
- Data remains in the current device log or syncs as part of the signed-in account snapshot. Plans, free text and ratings are included in private JSON backups. Simultaneous changes to plans on separate devices can pause sync for review. Existing tracking and history stay in their original units.

## Verification

- Built with TypeScript and Vite. Tested desktop and phone layouts including 320 px, offline generation and reload, saved effort, target changes, substitutions, calendar moves and skips, prior logs, backup validation, and a simulated two-device account.
- Tested all four examples from the original plan and checked database policies in an isolated PostgreSQL instance. Tested a cached Phase 2 installation upgrading with a live workout and finishing offline.
- Browser tests use temporary Chrome profiles and synthetic data. Physical iPhone and Android installation behavior and real cross-device account delivery remain field checks.
