# Phase 5.2 · Rest days and daily streaks

January 1, 2027 · Tempo 0.5.2

## What changed

Scheduled rest days now hold the daily streak even when you never open Tempo that day. This covers manual calendar entries and recovery days in generated plans. The app recalculates your streak from the existing calendar and log, so earlier scheduled rest days also count as protected.

For example, three workouts followed by a planned rest day leave you at three. Your next workout brings you to four. A rest check-in, weigh-in, meal or workout on the rest date advances the streak once for that date. Rest never adds to the weekly workout count.

- **Today** shows **Streak held** on a scheduled recovery day with an existing streak and no check-in.
- **Progress → Consistency** marks planned rest in blue. If you took an unplanned rest day, select the date and tap **Log rest**. Select **Undo rest** to reverse a check-in. Neither action changes the schedule.
- The seven-day milestone follows the same rules. An empty day without scheduled rest still breaks the streak once the day has passed.

## Updating

Open Tempo online, close all Tempo windows and reopen the app. Keep your existing installation and data. No database migration or account change is needed.

New generated plans remember their initial recovery dates so deleting a workout leaves an open date. Older plans only recorded workout dates. Within those plans, Tempo treats empty dates as recovery, including dates cleared before the update. An ended or replaced plan only protects the days before it ended or was replaced.

## Verification

The streak tests cover two rest days in an eight-day cycle, consecutive rest days, calendar overrides, skipped sessions, plan removal and end dates, old backups, duplicate activity, ordinary missed days and the seven-day milestone. A mobile browser test checks offline logging, reopening and undoing a past rest check-in.

All 42 automated tests passed locally, along with both isolated database suites. The 0.5.1 to 0.5.2 upgrade test preserved an active workout through an offline restart. The weekly review test now starts on a fixed Monday so its two scheduled workouts always fall in the same calendar week. Browser checks used isolated Chrome profiles. A physical phone was not tested.

## Today layout follow-up

The Last workout message has 14 pixels of padding above and below the text. Nutrition keeps its normal top margin when there is no message. An automated browser check verifies the trophy sits midway between the stats and Nutrition cards at widths of 320, 390, 430, 768 and 1280 pixels, including when the message wraps. Tapping it still opens Progress.
