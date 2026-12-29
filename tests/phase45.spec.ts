import { test, expect, type Page } from "@playwright/test";
import { initial, validateBackup, type Session, type Data } from "../src/model";
import {
  appointments,
  arrange,
  activePlan,
  endPlan,
  events,
  removeEvents,
  repeatDates,
  reserved,
  weekEvents,
} from "../src/calendar";
import { defaultPrefs, nextOpen, schedule } from "../src/planning";
import { consistency, dayKey, shift } from "../src/stats";
import { merge, Conflict } from "../src/merge";

const monday = "2026-12-28";
function book(d: Data, dates: string[], rest = false) {
  const r = arrange(d, {
    dates,
    workout: rest ? null : d.routines[0],
    copy: false,
    future: false,
  });
  if (!r.patch) throw Error(r.error);
  return { ...d, ...r.patch };
}
test("hybrid generation reserves manual workouts and rest days, ending keeps prior dates", () => {
  const base = initial();
  const dates = repeatDates(monday, "2027-01-10", ["Mon", "Thu"]);
  expect(dates).toEqual([monday, "2026-12-31", "2027-01-04", "2027-01-07"]);
  const d = book(book(base, dates), ["2026-12-30"], true);
  const program = schedule(defaultPrefs("lb", 3), monday, 0, reserved(d));
  expect(
    program.slots.some((s) => [...dates, "2026-12-30"].includes(s.day)),
  ).toBe(false);
  d.plans = [program, schedule(program.p, "2026-11-30")];
  expect(weekEvents(d, monday)).toHaveLength(3);
  expect(consistency(d, monday)).toMatchObject({ daily: 0, done: 0 });
  expect(validateBackup(JSON.parse(JSON.stringify(d)))).toEqual(d);
  const ended = { ...d, ...endPlan(d, "2027-01-04") };
  expect(activePlan(ended)).toBeUndefined();
  expect(events(ended)).toHaveLength(5);
  expect(weekEvents(ended, monday)).toHaveLength(3);
  expect(weekEvents(ended, "2027-01-04")).toHaveLength(2);
  expect(validateBackup(ended)).toEqual(ended);
});
test("manual and generated edits merge by session and conflicts protect live workouts", () => {
  const base = initial();
  const left = book(base, [monday]),
    right = book(base, [shift(monday, 2)]);
  expect(appointments(merge(base, left, right))).toHaveLength(2);
  expect(() => merge(base, left, book(base, [monday]))).toThrow(Conflict);
  const item = appointments(left)[0];
  const deleted = { ...left, ...removeEvents(left, [item]) };
  const active: Session = {
    ...item.workout!,
    slotId: item.id,
    start: 1,
    end: 0,
    notes: "",
    restEnd: 0,
  };
  const live = { ...left, active };
  expect(() => merge(left, deleted, live)).toThrow(Conflict);
  expect(removeEvents(live, [item])).toEqual({});
  expect(
    arrange(live, {
      dates: [monday],
      workout: null,
      copy: false,
      future: false,
    }).error,
  ).toBeTruthy();
  expect(appointments(merge(left, deleted, left))).toHaveLength(0);
  const plan = schedule(defaultPrefs("lb", 3), monday);
  const skipped = {
    ...plan,
    slots: plan.slots.map((s) => ({ ...s, skipped: true })),
  };
  expect(nextOpen(skipped, monday)).toBe(nextOpen(plan, monday));
  expect(nextOpen(skipped, monday)).not.toBe(monday);
  const d = { ...base, plans: [plan] };
  const a = { ...d, ...removeEvents(d, [plan.slots[0]]) },
    b = { ...d, ...removeEvents(d, [plan.slots[1]]) };
  expect(merge(d, a, b).plans?.[0].slots).toHaveLength(plan.slots.length - 2);
  expect(
    endPlan({ ...d, active: { ...active, slotId: plan.slots[0].id } }, monday),
  ).toBeUndefined();
  const invalid = structuredClone(left);
  invalid.calendar![item.id].day = "2026-02-31";
  expect(() => validateBackup(invalid)).toThrow();
});
const hit = (p: Page, name: string | RegExp) =>
  p
    .getByRole("button", { name, exact: typeof name === "string" })
    .first()
    .click();
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).first();
const nav = (p: Page, name: string) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
async function begin(p: Page) {
  p.on("pageerror", (err) => {
    throw err;
  });
  await p.goto("./");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await nav(p, "Train");
}
async function widths(p: Page, key: string) {
  for (const width of [320, 390, 651, 820, 1024]) {
    await p.setViewportSize({ width, height: 844 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
      key + " at " + width,
    ).toBe(width);
    if (process.env.SCREENSHOTS && width === 390)
      await p.screenshot({ path: "test-results/" + key + ".png" });
  }
  await p.setViewportSize({ width: 390, height: 844 });
}
test("build a workout offline, retain warm-ups, notes and lb after settings change, finish once", async ({
  page: p,
  context,
}) => {
  await begin(p);
  await context.setOffline(true);
  await p.locator(".currentDay").click();
  await widths(p, "scheduleDay");
  await hit(p, "Build from scratch");
  await field(p, "Routine name").fill("Test bench day");
  await hit(p, "Add exercise");
  await hit(p, /Bench Press.*Chest/);
  await hit(p, "Bench Press options");
  await field(p, "Exercise notes").fill("Slow descent");
  await hit(p, "Done");
  await hit(p, "Set 1 options");
  await hit(p, "Mark as warm-up");
  await field(p, "lb").fill("65");
  await field(p, "Reps").fill("10");
  await hit(p, "Add set");
  await p.getByLabel("lb", { exact: true }).nth(1).fill("115");
  await p.getByLabel("Reps", { exact: true }).nth(1).fill("8");
  await hit(p, "Continue");
  await p.getByLabel("Also save as a routine").check();
  await hit(p, "Save to calendar");
  await expect(p.locator(".currentDay")).toContainText("Test bench day");
  await widths(p, "manualCalendar");
  await p
    .locator("button.routine")
    .filter({ hasText: "Test bench day" })
    .click();
  await hit(p, "Delete routine");
  await p
    .locator("dialog")
    .getByRole("button", { name: "Delete routine" })
    .click();
  await hit(p, "Settings");
  await p.locator("dialog select").first().selectOption("kg");
  await hit(p, "Done");
  await expect(p.getByText(/Saved on device/).first()).toBeVisible();
  await p.reload();
  await hit(p, "Review workout");
  await expect(p.locator(".manualContents")).toContainText("Warm-up · 65 lb");
  await expect(p.locator(".manualContents")).toContainText("Slow descent");
  await widths(p, "manualDetail");
  await hit(p, "Start workout");
  await expect(field(p, "lb")).toHaveValue("65");
  await expect(p.getByLabel("lb", { exact: true }).nth(1)).toHaveValue("115");
  await hit(p, "Complete set 2");
  await expect(p.getByText(/Saved on device/).first()).toBeVisible();
  await p.reload();
  await hit(p, "Finish");
  await hit(p, "Save workout");
  await nav(p, "Train");
  await expect(p.locator(".currentDay")).toBeDisabled();
  await nav(p, "Progress");
  await hit(p, "Weekly review");
  await expect(
    p.getByText("1 of 1 scheduled sessions completed"),
  ).toBeVisible();
});
test("routine preview scheduling, repeat edits, skip, remove a series and undo", async ({
  page: p,
}) => {
  await begin(p);
  await hit(p, /Upper body/);
  await hit(p, "Schedule");
  await hit(p, /Repeat weekly/);
  await widths(p, "recurring");
  await hit(p, "Save to calendar");
  await p.locator(".currentDay").click();
  await hit(p, "Skip session");
  await expect(p.locator(".currentDay")).toContainText("Skipped");
  await p.locator(".currentDay").click();
  await hit(p, "Restore session");
  await p.locator(".currentDay").click();
  await hit(p, "Edit or reschedule");
  await hit(p, "Edit workout");
  await field(p, "Routine name").fill("One change");
  await hit(p, "Continue");
  await hit(p, "Save changes");
  await expect(p.locator(".currentDay")).toContainText("One change");
  await hit(p, "Next week");
  await p.locator("button.occupied").first().click();
  await hit(p, "Edit or reschedule");
  await field(p, "Apply changes to").selectOption("future");
  await hit(p, "Edit workout");
  await field(p, "Routine name").fill("Future change");
  await hit(p, "Continue");
  await hit(p, "Save changes");
  await hit(p, "Next week");
  await expect(p.locator("button.occupied").first()).toContainText(
    "Future change",
  );
  await p.locator("button.occupied").first().click();
  await hit(p, "Remove from calendar");
  await field(p, "Apply changes to").selectOption("future");
  await hit(p, /Confirm removal/);
  await expect(p.locator("button.occupied")).toHaveCount(0);
  await hit(p, "Undo");
  await expect(p.locator("button.occupied").first()).toContainText(
    "Future change",
  );
});
async function plan(p: Page) {
  await hit(p, "Build my plan");
  await hit(p, "Continue");
  await hit(p, "Continue");
  await hit(p, "Preview plan");
  await hit(p, "Use this plan");
}
test("remove generated sessions, replace a date, reserve rest and end plan", async ({
  page: p,
}) => {
  await begin(p);
  await plan(p);
  await p.locator(".currentDay").click();
  await hit(p, "Remove from calendar");
  await hit(p, "Confirm removal");
  await expect(p.locator(".currentDay")).toContainText("Open day");
  await hit(p, "Undo");
  await expect(p.locator(".currentDay")).toContainText("Full body");
  await hit(p, "Schedule workout");
  await hit(p, "Saved routine");
  await hit(p, /Lower body/);
  await hit(p, "Review replacement");
  await hit(p, "Confirm replacement");
  await expect(p.locator(".currentDay")).toContainText("Lower body");
  await p.locator("button.scheduleDay.muted").first().click();
  await hit(p, "Mark as rest day");
  await hit(p, "Schedule rest day");
  await expect(p.locator(".calendarPanel")).toContainText("Reserved");
  await widths(p, "hybrid");
  await p.context().setOffline(true);
  await hit(p, "End generated plan");
  await hit(p, "Confirm end plan");
  await expect(p.locator("button.occupied")).toHaveCount(2);
  await expect(p.locator(".offline")).toContainText("Saved on device");
  await p.reload();
  await nav(p, "Train");
  await expect(p.locator(".currentDay")).toContainText("Lower body");
  await expect(p.locator(".calendarPanel")).toContainText("Reserved");
  await plan(p);
  await expect(p.locator(".currentDay")).toContainText("Lower body");
  await expect(p.locator(".calendarPanel")).toContainText("Hybrid");
});
test("generate once for a future day, move outside plan and recover a backup", async ({
  page: p,
}) => {
  await begin(p);
  const future = shift(dayKey(Date.now()), 42);
  await hit(p, "Schedule workout");
  await field(p, "Workout date").fill(future);
  await hit(p, /Repeat weekly/);
  await p
    .locator(".chooseSource")
    .getByRole("button", { name: "Generate workout" })
    .click();
  await hit(p, "Schedule this workout");
  await expect(field(p, "Repeat until")).toHaveValue(shift(future, 55));
  await hit(p, /Repeat weekly/);
  await hit(p, "Save to calendar");
  await p.locator("button.occupied").first().click();
  await hit(p, "Edit or reschedule");
  await field(p, "Workout date").fill(shift(future, 7));
  await hit(p, "Save changes");
  await hit(p, "Settings");
  const dl = p.waitForEvent("download");
  await hit(p, "Export");
  const file = await (await dl).path();
  await hit(p, "Close");
  await p.locator("button.occupied").first().click();
  await hit(p, "Remove from calendar");
  await hit(p, "Confirm removal");
  await hit(p, "Settings");
  await field(p, "Restore file").setInputFiles(file);
  await hit(p, "Replace local data");
  await nav(p, "Train");
  for (let i = 0; i < 7; i++) await hit(p, "Next week");
  await expect(p.locator("button.occupied").first()).toHaveAttribute(
    "data-day",
    shift(future, 7),
  );
});
