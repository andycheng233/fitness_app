# Phase 4.5 · Manual workouts and calendar controls

**December 28, 2026 · v0.4.5** · [Open Tempo](https://andycheng233.github.io/fitness_app/)

## Schedule your own week

1. Open **Train → Schedule workout**, or tap any open day on the calendar. Pick today or a future date. The calendar works without a generated plan.
2. Choose **Saved routine** or **Build from scratch**. For a new workout, add exercises and sets, tap **Continue** and optionally select **Also save as a routine**. You can also open a routine and tap **Schedule**.
3. For a repeating workout, turn on **Repeat weekly**, select weekdays and check the end date. The default is eight weeks. The end date can be up to 365 days after the start. Check the number of dates before saving.
4. Tap **Save to calendar**. Tempo allows one booking per date. If dates are occupied, choose other dates or review and confirm the replacements. Active and completed workouts are protected.
5. On the workout day, open **Today → Review workout → Start workout**. The calendar keeps its own copy of exercise order, sets, warm-ups, weights, reps, durations, distances, notes and units. Editing or deleting a source routine leaves the scheduled copy intact. Weight suggestions are optional for that start.

For a single generated workout, choose **Generate workout → Schedule this workout**. To keep a day free, choose **Mark as rest day**. Generating a new plan respects these reservations and counts manual workouts toward the requested number of workouts in each plan week. Adding a manual day to an existing plan leaves its other dates in place.

## Change or remove a booking

- Open a manual workout and select **Edit or reschedule** or **Replace workout**. For repeats, choose one date or **This and future occurrences**. Moving the remaining series shifts those dates by the same number of days. A single edited occurrence becomes independent.
- On a manual or generated workout, **Skip session** keeps a visible entry that you can restore. **Remove from calendar → Confirm removal** frees the date. A missed workout can also be removed. For a repeat you can remove one date or the remaining series.
- Use **Train → End generated plan** to review the number of remaining generated dates and confirm. Finish or discard any active workout tied to that plan first. Manual dates, saved routines, logged workouts, past reviews and the weekly goal remain. An older plan will stay archived.
- Use **Undo** in the confirmation notice immediately after removal or ending a plan. Leaving Train or changing the calendar can clear the option.

## Progress, storage and upgrade

Today, Train and the weekly review use the same calendar. A completed workout links to its booking by ID. Skipped, removed and reserved rest days are left out of workout totals. Making a reservation alone earns no streak credit. Log your workout or check in on Today when the day arrives.

The existing offline log, optional account sync and JSON export include the calendar. Changes on different dates can merge after reconnecting. Conflicting changes to the same booking or competing bookings on one date pause sync for review. Export a backup before resolving conflicts or restoring an older log. An older backup replaces the local calendar along with the rest of the log.

Open each installation online, let the update download, close all Tempo windows and reopen. Check **Settings → Ready offline**. No reinstall, account migration, database change or new paid service is required. When offline, wait for **Saved on device** before closing or refreshing. Wait for **Synced** before switching devices. Long series store a copy per date and increase the size of the log sent during sync.

## Verification

The production build, 31 automated tests and isolated database policy checks passed locally. The upgrade check loaded a Phase 4 workout, installed the new release, reopened offline and finished the original set. Scheduling tests cover manual creation, repeated weekdays, individual and future edits, conflicts, removal and undo, ending and regenerating a plan, backup restore, offline recovery, weekly totals and reconnecting two simulated devices. Layout checks cover widths from 320 to 1024 pixels.

The published site passed all 31 checks and Chrome reported no installation or manifest errors. The installed site reopened offline. During the first live run, reloading while an offline weight entry was still saving lost that entry. The test now waits for the storage confirmation and passed four additional local runs. Closing during a pending write can still interrupt it.

Browser tests use synthetic workouts and simulated account responses in isolated Chrome profiles. Physical phones and sync across two real signed-in devices remain field checks.
