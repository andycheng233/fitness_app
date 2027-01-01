import { test, expect, type Page } from "@playwright/test";
import { initial, type Session, validateBackup } from "../src/model";
import {
  consistency,
  dayKey,
  shift,
  toggleRest,
  scheduledRest,
} from "../src/stats";
import { schedule, defaultPrefs } from "../src/planning";
import { endPlan, removeEvents } from "../src/calendar";

const start = "2026-12-28";
function lift(day: string): Session {
  const start = new Date(day + "T12:00:00").getTime();
  return {
    day,
    id: day,
    name: "Upper",
    unit: "lb",
    start,
    end: start + 1800000,
    restEnd: 0,
    notes: "",
    blocks: [
      {
        name: "Bench Press",
        group: "Chest",
        mode: "lift",
        note: "",
        sets: [{ a: "50", b: "8", done: true, warm: false }],
      },
    ],
  };
}
const rest = (day: string) => ({ day, id: day, workout: null });

test("an eight-day rotation holds at three and six, then earns seven on the next workout", () => {
  const d = initial();
  d.calendar = {};
  for (const i of [3, 7]) {
    const day = shift(start, i);
    d.calendar[day] = rest(day);
  }
  for (const [i, n] of [1, 2, 3, 3, 4, 5, 6, 6, 7].entries()) {
    const day = shift(start, i);
    if (!d.calendar[day]) d.history.unshift(lift(day));
    const c = consistency(d, day);
    expect(c.daily).toBe(n);
    expect(c.earnedSeven()).toBe(i === 8);
    expect(c.done).toBe(i < 7 ? n : n - 6);
    expect(c.restDays.size).toBe(Math.floor((i + 1) / 4));
    expect(c.weekly).toBe(i < 2 ? 0 : 1);
  }
  expect(consistency(d, shift(start, 10)).daily).toBe(0);
  expect(consistency(d, shift(start, 10)).earnedSeven()).toBe(true);
});

test("consecutive rest, manual check-ins, duplicate activity and real gaps", () => {
  const d = initial(),
    a = shift(start, 1),
    b = shift(start, 2),
    next = shift(start, 3);
  d.calendar = { [a]: rest(a), [b]: rest(b) };
  expect(consistency(d, next).daily).toBe(0);
  d.history = [lift(start)];
  expect(consistency(d, next).daily).toBe(1);
  d.tracking = toggleRest(d.tracking, b);
  expect(consistency(d, next).daily).toBe(2);
  d.tracking.weights[b] = { unit: "lb", value: 140 };
  expect(consistency(d, next).daily).toBe(2);
  d.tracking = toggleRest(d.tracking, b);
  expect(consistency(d, next).daily).toBe(2);
  d.calendar[a].skipped = true;
  expect(consistency(d, next).daily).toBe(1);
  d.calendar = {
    replacement: { ...rest(a), id: "replacement" },
    ...d.calendar,
  };
  expect(consistency(d, next).daily).toBe(2);
  delete d.calendar.replacement;
  delete d.calendar[a];
  d.tracking = toggleRest(d.tracking, a);
  expect(consistency(d, next).daily).toBe(3);
  expect(consistency(d, next).done).toBe(1);
});

test("generated recovery respects plan dates, removals, skipped sessions and legacy backups", () => {
  const d = initial(),
    plan = schedule(defaultPrefs("lb", 2), start);
  d.plans = [plan];
  const [first, second] = plan.recoveryDays!,
    [one, two] = plan.slots;
  const end = shift(start, plan.p.weeks * 7);
  const copy = validateBackup(JSON.parse(JSON.stringify(d)));
  expect(scheduledRest(copy, end)).toEqual(new Set(plan.recoveryDays));
  delete copy.plans![0].recoveryDays;
  expect(scheduledRest(copy, end)).toEqual(new Set(plan.recoveryDays));
  two.skipped = true;
  Object.assign(d, removeEvents(d, [one]));
  const dates = scheduledRest(d, end);
  expect(dates.has(one.day)).toBe(false);
  expect(dates.has(two.day)).toBe(false);
  expect(dates.has(end)).toBe(false);
  Object.assign(d, endPlan(d, second));
  expect(scheduledRest(d, end)).toEqual(new Set([first]));
});

const tap = (p: Page, name: string | RegExp) =>
  p
    .getByRole("button", { name, exact: typeof name === "string" })
    .first()
    .click();
test("offline Today and Progress hold planned rest and let you correct a missed rest", async ({
  page: p,
  context,
}) => {
  const d = initial(),
    today = dayKey(Date.now()),
    yesterday = shift(today, -1),
    gap = shift(today, -3);
  d.history = [lift(shift(today, -2)), lift(shift(today, -4))];
  d.calendar = { [today]: rest(today), [yesterday]: rest(yesterday) };
  await p.goto("./");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await tap(p, "Settings");
  await p.getByLabel("Restore file").setInputFiles({
    name: "sample.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "tempo-1", data: d })),
  });
  await tap(p, "Replace local data");
  const streak = p.locator(".quick button").first();
  await expect(streak).toContainText("1 dayStreak held");
  await tap(p, /Rest day/);
  await expect(streak).toContainText("2 days");
  await tap(p, /Rest logged/);
  await expect(streak).toContainText("1 dayStreak held");
  await streak.click();
  await expect(p.locator('.heat [data-status="rest"]')).toHaveCount(2);
  const score = p.locator(".score strong").first();
  await p.locator('.heat button[title="' + gap + '"]').click();
  await tap(p, /Log rest ·/);
  await expect(score).toHaveText("3");
  await expect(p.locator(".offline")).toContainText("Saved on device");
  await p.reload();
  await expect(streak).toContainText("3 daysStreak held");
  await streak.click();
  await p.locator('.heat button[title="' + gap + '"]').click();
  await tap(p, /Undo rest ·/);
  await expect(score).toHaveText("1");
});
