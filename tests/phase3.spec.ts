import { test, expect, type Page } from "@playwright/test";
import { initial, validateBackup, type Session } from "../src/model";
import {
  allowed,
  asRoutine,
  defaultPrefs,
  estimate,
  find,
  issue,
  movesFor,
  nextOpen,
  parseRequest,
  reducedGoal,
  schedule,
  suggestion,
} from "../src/planning";
import { days } from "../src/planTypes";
import { merge, Conflict } from "../src/merge";
const monday = "2026-12-28";
const parse = (request: string) =>
  parseRequest({ ...defaultPrefs("lb", 3), request });
test("four planning examples, fixed events and conflicting constraints", () => {
  const d = initial();
  const p = parse("Get stronger, twice a week, dumbbells only");
  expect(p.count).toBe(2);
  expect(p.goals).toEqual(["Strength"]);
  expect(p.equipment).toEqual(["Dumbbells"]);
  const plan = schedule(p, monday);
  expect(plan.slots).toHaveLength(8);
  for (const s of plan.slots) {
    expect(s.focus).toBe("Full body");
    const moves = movesFor(d, p, s);
    expect(moves.length).toBeGreaterThan(2);
    expect(new Set(moves.map((m) => m.name)).size).toBe(moves.length);
    expect(moves.every((m) => allowed(find(m.name, []), p, s))).toBe(true);
    expect(estimate(s, moves, d)).toBeLessThanOrEqual(45);
  }
  const run = parse("Run a 5K and keep lifting, three days total");
  expect(run.distanceKm).toBe(5);
  const preferences = parse(
    "Improve bench, prioritize chest and shoulders, play basketball Saturdays and don't want legs Fridays",
  );
  expect(preferences.focus).toEqual(["Chest", "Shoulders"]);
  expect(preferences.events.Sat).toBe("Basketball");
  expect(preferences.noLegs).toEqual(["Fri"]);
  expect(preferences.favorites).toEqual(["Bench Press"]);
  expect(
    schedule(run, monday)
      .slots.slice(0, 3)
      .map((s) => s.focus),
  ).toEqual(["Cardio", "Full body", "Cardio"]);
  const mobility = parse("I want 15 minutes of mobility on weekdays");
  expect(mobility.count).toBe(5);
  for (const s of schedule(mobility, monday).slots) {
    expect(s.focus).toBe("Mobility");
    expect(estimate(s, movesFor(d, mobility, s), d)).toBe(15);
  }
  const sport = parse(
    "I play badminton every Thursday and want to train around it",
  );
  const calendar = schedule(sport, monday);
  expect(calendar.slots.find((s) => s.day === "2026-12-31")?.event).toBe(
    "Badminton",
  );
  expect(nextOpen(calendar, monday)).toBeTruthy();
  expect(issue({ ...sport, available: ["Thu"] })).toContain("more available");
  const custom = { ...p, goals: ["Custom"], activity: "Fencing" };
  const s = schedule(custom, monday).slots[0];
  expect(asRoutine(d, custom, s, movesFor(d, custom, s)).blocks[0].mode).toBe(
    "time",
  );
});
test("all durations, exclusions, fatigue, progression and units", () => {
  const d = initial();
  const p = {
    ...defaultPrefs("lb", 7),
    noLegs: days,
    avoid: ["Bench Press"],
    favorites: ["Dumbbell Row"],
  };
  const s = schedule(p, monday).slots[0];
  for (const minutes of [10, 15, 20, 45, 60, 90]) {
    const slot = { ...s, minutes };
    const m = movesFor(d, p, slot);
    expect(estimate(slot, m, d)).toBeLessThanOrEqual(minutes);
    expect(m[0].name).toBe("Dumbbell Row");
    expect(m.map((m) => m.name)).not.toContain("Bench Press");
  }
  const m = { name: "Dumbbell Row", n: 2, low: 8, high: 12, seconds: 0 };
  const result = () => suggestion(d, p, s, m).sets[0];
  expect(result().a).toBe("");
  const prior: Session = {
    ...asRoutine(d, p, s, [m]),
    start: 1,
    end: 2,
    day: "2026-12-18",
    restEnd: 0,
    notes: "",
  };
  const b = prior.blocks[0];
  b.effort = "Moderate";
  b.sets = b.sets.map((r) => ({ ...r, a: "100", b: "12", done: true }));
  b.sets.unshift({ a: "10", b: "4", done: true, warm: true });
  d.history = [prior];
  expect(result().a).toBe("105");
  b.effort = "Failure";
  expect(result().a).toBe("95");
  b.effort = "Hard";
  expect(result().a).toBe("100");
  b.effort = "Easy";
  b.sets[1].b = "9";
  expect(result().b).toBe("10");
  b.sets[1].b = "12";
  d.unit = "kg";
  expect(+result().a).toBeCloseTo(47.63);
  b.sets.pop();
  expect(+result().a).toBeCloseTo(45.36);
  d.history.push({ ...prior, id: "other", day: "2026-12-25" });
  expect(reducedGoal(d, monday)).toBe(1);
});
test("plan edits survive backup and merge independently of history", () => {
  const d = initial(),
    p = defaultPrefs("lb", 3);
  const local = { ...d, plans: [schedule(p, monday)] };
  const remote = { ...d, tracking: { ...d.tracking, name: "Test" } };
  const merged = merge(d, local, remote);
  expect(validateBackup(JSON.parse(JSON.stringify(merged)))).toEqual({
    ...local,
    tracking: remote.tracking,
  });
  expect(() =>
    merge(d, local, { ...remote, plans: [schedule(p, monday)] }),
  ).toThrow(Conflict);
  local.plans[0].slots[0].moves = [
    { name: "Run", n: 999999, low: 1, high: 1, seconds: 40 },
  ];
  expect(() => validateBackup(local)).toThrow();
});
const tap = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function width(p: Page, key: string) {
  for (const width of [320, 390, 1024]) {
    await p.setViewportSize({ width, height: 844 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
      key,
    ).toBe(width);
    if (process.env.SCREENSHOTS && width === 390)
      await p.screenshot({ path: "test-results/" + key + ".png" });
  }
  await p.setViewportSize({ width: 390, height: 844 });
}
test("offline plan preview, adaptive workout, review and history", async ({
  page: p,
  context,
}) => {
  p.on("pageerror", (e) => {
    throw e;
  });
  // Start on Monday so both sessions land in the same calendar week.
  await p.clock.setFixedTime(new Date("2026-12-28T12:00:00"));
  await p.goto("./");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await tap(p, "Build my plan");
  await p
    .locator("textarea")
    .fill("Get stronger, twice a week, dumbbells only");
  await tap(p, "Fill from description");
  await width(p, "profile");
  await tap(p, "Continue");
  await expect(p.getByLabel("Days per week")).toHaveValue("2");
  await width(p, "schedule");
  await tap(p, "Continue");
  await p.locator("summary").filter({ hasText: "Exercise library" }).click();
  await tap(p, "Favorite Dumbbell Row");
  await tap(p, "Preview plan");
  await width(p, "preview");
  await tap(p, "Next week");
  await expect(p.getByText("Week 2 of 4")).toBeVisible();
  await tap(p, "Use this plan");
  await tap(p, "Today");
  await tap(p, "Review workout");
  await p.getByLabel("Minutes", { exact: true }).selectOption("20");
  await p.locator("summary").filter({ hasText: "Readiness" }).click();
  await tap(p, "Poor");
  await tap(p, "Try a shorter, easier session");
  await width(p, "adapt");
  await tap(p, "Start workout");
  await expect(p.locator(".block h3").first()).toHaveText("Dumbbell Row");
  await p.getByLabel("lb", { exact: true }).first().fill("50");
  await tap(p, "Complete set 1");
  await tap(p, "Moderate");
  await expect(p.getByText(/Saved on device/).first()).toBeVisible();
  await p.reload();
  await expect(
    p.getByRole("button", { name: "Moderate", exact: true }).first(),
  ).toHaveAttribute("aria-pressed", "true");
  await tap(p, "Finish");
  await tap(p, "Save workout");
  await expect(p.getByText(/Sleep · Poor/)).toBeVisible();
  await tap(p, "Progress");
  await tap(p, "Muscle map");
  await p
    .getByRole("button", { name: /Back.*1/ })
    .first()
    .click();
  await expect(p.getByText(/Last trained today/)).toBeVisible();
  await width(p, "map");
  await tap(p, "Weekly review");
  await expect(
    p.getByText("1 of 2 scheduled sessions completed"),
  ).toBeVisible();
  await width(p, "review");
  await tap(p, "Train");
  await expect(p.locator(".currentDay")).toContainText("Completed");
  await tap(p, "Edit training plan");
  await tap(p, "Continue");
  await tap(p, "Continue");
  await tap(p, "Preview plan");
  await tap(p, "Use this plan");
  await tap(p, "History");
  await expect(
    p.getByRole("button", { name: /Full body.*1 set/ }).first(),
  ).toBeVisible();
});
test("one-off generator, equipment, editable sets, swaps and movement budget", async ({
  page: p,
}) => {
  await p.goto("./");
  await tap(p, "Generate workout");
  await p.locator("summary").filter({ hasText: "Change equipment" }).click();
  await tap(p, "Travel");
  await p.getByLabel("Minutes", { exact: true }).selectOption("15");
  await tap(p, "Edit");
  await p.getByLabel("Swap exercise").selectOption("Knee Push-Up");
  await p.getByLabel("Sets", { exact: true }).selectOption("1");
  await p.getByLabel("Min reps").selectOption("6");
  await tap(p, "Done");
  await tap(p, "Start workout");
  await expect(p.locator(".block h3").first()).toHaveText("Knee Push-Up");
  await expect(p.getByLabel("Reps", { exact: true }).first()).toHaveValue("6");
});
test("missed session, future changes, skips and restored backup", async ({
  page: p,
}) => {
  const today = new Date();
  const start = new Date(+today - 86400000);
  const day = (d: Date) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  const d = initial();
  d.plans = [schedule(defaultPrefs("lb", 2), day(start))];
  await p.goto("./");
  await tap(p, "Settings");
  await p.getByLabel("Restore file").setInputFiles({
    name: "sample.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "tempo-1", data: d })),
  });
  await tap(p, "Replace local data");
  await tap(p, "Train");
  await p.getByRole("button", { name: /Move to / }).click();
  await p.locator(".currentDay").click();
  await p.getByLabel("Minutes", { exact: true }).selectOption("20");
  await tap(p, "Apply to future Full body sessions");
  await tap(p, "Next week");
  await expect(
    p.locator(".scheduleDay").filter({ hasText: "20 min" }),
  ).toHaveCount(2);
  await p.locator("button.scheduleDay.occupied").first().click();
  await p.getByText("Reschedule or skip").click();
  await tap(p, "Skip session");
  await expect(p.getByText("Skipped")).toBeVisible();
});
