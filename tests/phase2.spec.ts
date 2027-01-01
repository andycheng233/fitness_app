import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import {
  consistency,
  weightPoints,
  performances,
  totals,
  shift,
  dayKey,
} from "../src/stats";
import {
  initial,
  records,
  validateBackup,
  type Data,
  type Session,
} from "../src/model";
import { equal, merge, Conflict } from "../src/merge";
const button = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" }).first();
const tap = (p: Page, name: string | RegExp) => button(p, name).click();
const nav = (p: Page, name: string) =>
  p.getByRole("navigation").getByRole("button", { name }).click();
const lift = (
  day: string,
  weight: string,
  unit: "lb" | "kg" = "lb",
): Session => {
  const start = new Date(day + "T12:00:00").getTime();
  return {
    day,
    name: "Upper",
    id: day,
    unit,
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
        sets: [
          { a: weight, b: "5", done: true, warm: false },
          { a: "350", b: "3", done: true, warm: true },
        ],
      },
    ],
  };
};
test("streaks, versioned goals, date gaps, personal records, units and warm-ups", () => {
  const d = initial();
  d.history = [lift("2026-03-08", "100"), lift("2026-03-07", "75", "kg")];
  d.tracking.goals = { "2026-03-02": 2, "2026-03-09": 4 };
  d.tracking.weights = {
    "2026-03-02": { unit: "lb", value: 150 },
    "2026-03-08": { unit: "lb", value: 160 },
    "2026-03-09": { unit: "lb", value: 162 },
  };
  const c = consistency(d, "2026-03-10");
  expect([c.daily, c.weekly, c.done, c.goal]).toEqual([3, 1, 0, 4]);
  expect(consistency(d, "2026-03-11").daily).toBe(0);
  expect(weightPoints(d.tracking, "lb").map((x) => x.average)).toEqual([
    150, 155, 161,
  ]);
  expect(records(lift("2026-03-09", "125"), d.history)).toEqual([]);
  expect(records(lift("2026-03-09", "170"), d.history)).toEqual([
    "Bench Press",
  ]);
  expect(performances(d.history, "Bench Press", "lift", "kg")[0].volume).toBe(
    375,
  );
  expect(totals(d.history, "kg").sets).toBe(2);
  const legacy: any = JSON.parse(JSON.stringify(d));
  delete legacy.tracking;
  delete legacy.history[0].day;
  expect(validateBackup(legacy).tracking.weights).toEqual({});
  expect(() =>
    validateBackup({
      ...legacy,
      tracking: { weights: [], goals: {}, rests: {} },
    }),
  ).toThrow();
});
test("merge retains independent changes, preserves deletions and flags competing edits", () => {
  const b = initial();
  b.history = [lift("2026-03-09", "115")];
  const a = structuredClone(b),
    r = structuredClone(b);
  r.history = [];
  a.history.unshift(lift("2026-03-10", "120"));
  r.tracking.weights["2026-03-10"] = { value: 140, unit: "lb" };
  const v = merge(b, a, r);
  expect(v.history.map((h) => h.day)).toEqual(["2026-03-10"]);
  expect(v.tracking.weights).toEqual(r.tracking.weights);
  expect(merge(b, a, v).history).toHaveLength(1);
  a.rest = 30;
  r.rest = 60;
  expect(() => merge(b, a, r)).toThrow(Conflict);
  expect(equal({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
});
test("weight, rest check-in and goals persist offline", async ({
  page: p,
  context,
}) => {
  await p.goto("./");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await tap(p, /Rest day/);
  await expect(button(p, /Rest logged/)).toBeVisible();
  await tap(p, /Rest logged/);
  await nav(p, "Progress");
  await tap(p, "Edit goals");
  await p.getByLabel("Workouts per week").selectOption("4");
  await p.getByLabel(/Goal weight/).fill("150");
  await tap(p, "Save goals");
  await tap(p, "Weigh in");
  await p.getByLabel("Body weight", { exact: true }).fill("165.5");
  await tap(p, "Save weight");
  await expect(p.locator(".graph strong")).toHaveText("165.5 lb");
  // The chart updates immediately, before the IndexedDB transaction completes.
  await expect(p.locator(".offline")).toContainText("Saved on device");
  await p.reload();
  await nav(p, "Progress");
  await expect(p.locator(".graph strong")).toHaveText("165.5 lb");
  await expect(p.locator(".score")).toContainText("0 / 4");
  await tap(p, "Weigh in");
  await tap(p, "Remove reading");
  await tap(p, "Confirm removal");
  await expect(p.getByText("Track your first reading")).toBeVisible();
});
test("Today centers the trophy message between stats and Nutrition, including wrapped records", async ({
  page: p,
}) => {
  await p.goto("./");
  const d = initial();
  const workout = lift(dayKey(Date.now()), "155");
  workout.blocks.push({ ...workout.blocks[0], name: "Incline Dumbbell Press" });
  d.history = [workout];
  await tap(p, "Settings");
  await p.getByLabel("Restore file").setInputFiles({
    name: "records.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "tempo-1", data: d })),
  });
  await tap(p, "Replace local data");
  const message = p.locator(".recordLine");
  await expect(message).toBeVisible();
  await p.evaluate(() => document.fonts.ready.then(() => true));
  for (const width of [320, 390, 430, 768, 1280]) {
    await p.setViewportSize({ width, height: 844 });
    const gaps = await message.evaluate((button) => {
      const stats = document.querySelector(".quick")!.getBoundingClientRect();
      const food = document
        .querySelector(".todayFood")!
        .getBoundingClientRect();
      const icon = button.querySelector("svg")!.getBoundingClientRect();
      const center = icon.top + icon.height / 2;
      return [center - stats.bottom, food.top - center];
    });
    expect(Math.abs(gaps[0] - gaps[1]), String(width)).toBeLessThan(1);
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
    if (process.env.SCREENSHOTS && width === 390) {
      await p
        .getByText("Backup restored", { exact: true })
        .waitFor({ state: "hidden" });
      await message.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await p.screenshot({ path: "test-results/trophy.png" });
    }
  }
  await message.click();
  await expect(p.locator(".score")).toBeVisible();
});

test("existing log survives upgrade and all phone widths", async ({
  page: p,
}) => {
  await p.goto("./");
  const old: any = initial();
  const today = dayKey(Date.now());
  old.history = Array.from({ length: 6 }, (_, i) =>
    lift(shift(today, -i * 2), String(155 - i * 5)),
  );
  delete old.tracking;
  for (const h of old.history) delete h.day;
  await tap(p, "Settings");
  await p.getByLabel("Restore file").setInputFiles({
    name: "old.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "tempo-1", data: old })),
  });
  await tap(p, "Replace local data");
  await nav(p, "Progress");
  await expect(p.getByLabel("Exercise", { exact: true })).toHaveValue(
    "Bench Press",
  );
  await expect(p.locator(".graph strong")).toHaveText("155 lb");
  await p.getByLabel("Metric").selectOption("volume");
  await expect(p.locator(".graph strong")).toHaveText("775 lb");
  for (const w of [320, 390, 667, 1024]) {
    await p.setViewportSize({ width: w, height: 844 });
    for (const name of ["Today", "Progress"]) {
      await nav(p, name);
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
        w,
      );
      if (process.env.SCREENSHOTS && w === 390)
        await p.screenshot({
          path: "test-results/" + name + ".png",
          fullPage: true,
        });
    }
  }
});

// Isolated, synthetic Auth and PostgREST responses. No email is sent.
test("account setup, offline edits and reconnect on two devices", async ({
  browser,
  context,
  page: p,
  baseURL,
}) => {
  let row: any = null;
  const uid = "11111111-1111-4111-8111-111111111111";
  const email = "tempo@example.invalid";
  async function mock(ctx: BrowserContext) {
    await ctx.route("https://*.supabase.co/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const ok = (json: any) => route.fulfill({ status: 200, json });
      if (url.pathname.endsWith("/token"))
        return ok({
          access_token: "synthetic-session",
          token_type: "bearer",
          expires_in: 3600,
          refresh_token: "synthetic-refresh",
          user: { id: uid, email },
        });
      if (url.pathname.endsWith("/logout")) return ok({});
      if (url.pathname.endsWith("/user")) return ok({ id: uid, email });
      if (!url.pathname.endsWith("/tempo_logs")) return route.abort();
      if (req.method() === "GET")
        return ok(
          url.searchParams.get("select") === "version"
            ? { version: row.version }
            : row
              ? [row]
              : [],
        );
      const body = req.postDataJSON();
      if (req.method() === "POST") expect(row).toBeNull();
      else expect(url.searchParams.get("version")).toEqual("eq." + row.version);
      row = { ...row, ...body };
      return ok({ version: row.version });
    });
  }
  async function login(page: Page) {
    if (page.url() === "about:blank") await page.goto(baseURL!);
    await tap(page, "Settings");
    await tap(page, "Sign in or create account");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("synthetic-only");
    await tap(page, "Sign in");
  }
  const other = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  try {
    await mock(context);
    await mock(other);
    await p.goto("./");
    await tap(p, /Rest day/);
    await expect(button(p, /Rest logged/)).toBeVisible();
    await login(p);
    await tap(p, "Copy my log and sync");
    await expect(button(p, "Synced")).toBeVisible();
    expect(Object.keys(row.payload.tracking.rests)).toHaveLength(1);
    await tap(p, "Build my plan");
    await tap(p, "Continue");
    await tap(p, "Continue");
    await tap(p, "Preview plan");
    await tap(p, "Use this plan");
    await expect.poll(() => row.payload.plans?.length).toBe(1);
    await nav(p, "Today");
    const second = await other.newPage();
    await login(second);
    await expect(button(second, /Rest logged/)).toBeVisible();
    await expect(button(second, "Review workout")).toBeVisible();
    await context.setOffline(true);
    await nav(p, "Train");
    await tap(p, "Schedule workout");
    await p
      .getByLabel("Workout date", { exact: true })
      .fill(shift(dayKey(Date.now()), 42));
    await tap(p, "Mark as rest day");
    await tap(p, "Schedule rest day");
    await nav(p, "Food");
    await tap(p, "Add to Lunch");
    await tap(p, "Quick calories");
    await p.getByLabel("Calories (kcal)").fill("425");
    await tap(p, "Log calories");
    await nav(p, "Today");
    await tap(p, /Weigh in/);
    await p.getByLabel("Body weight", { exact: true }).fill("151");
    await tap(p, "Save weight");
    await nav(second, "Train");
    await tap(second, "Schedule workout");
    await second
      .getByLabel("Workout date", { exact: true })
      .fill(shift(dayKey(Date.now()), 43));
    await tap(second, "Mark as rest day");
    await tap(second, "Schedule rest day");
    await nav(second, "Food");
    await tap(second, "+250 ml");
    await nav(second, "Today");
    await tap(second, /Rest logged/);
    await expect
      .poll(() => Object.keys(row.payload.tracking.rests).length)
      .toBe(0);
    await context.setOffline(false);
    await expect(button(p, "Synced")).toBeVisible();
    await expect(button(p, /Rest day/)).toBeVisible();
    await second.reload();
    await expect(button(second, /151 lb/)).toBeVisible();
    await expect(second.locator(".todayFood")).toContainText("425");
    await expect(p.locator(".todayFood")).toContainText("250 ml");
    expect(Object.keys(row.payload.nutrition.entries)).toHaveLength(1);
    expect(Object.keys(row.payload.nutrition.drinks)).toHaveLength(1);
    expect(Object.keys(row.payload.calendar)).toHaveLength(2);
    await nav(second, "Train");
    for (let i = 0; i < 6; i++) await tap(second, "Next week");
    await expect(
      second.locator(".calendarPanel").getByText("Reserved · Rest"),
    ).toHaveCount(2);
    await context.setOffline(true);
    await nav(p, "Progress");
    await tap(p, "Weigh in");
    await p.getByLabel("Body weight", { exact: true }).fill("160");
    await tap(p, "Update weight");
    await nav(p, "Food");
    await tap(p, "+250 ml");
    await nav(p, "Progress");
    await nav(second, "Progress");
    await tap(second, "Weigh in");
    await second.getByLabel("Body weight", { exact: true }).fill("170");
    await tap(second, "Update weight");
    await expect
      .poll(() => Object.values<any>(row.payload.tracking.weights)[0].value)
      .toBe(170);
    await context.setOffline(false);
    await tap(p, /Sync paused/);
    await tap(p, "Keep cloud changes");
    await tap(p, "Confirm keeping cloud changes");
    await expect(p.getByText(/Cloud log/).first()).toBeVisible();
    await tap(p, "Close");
    await expect(p.locator(".graph strong").first()).toHaveText("170 lb");
    await expect
      .poll(() => Object.keys(row.payload.nutrition.drinks).length)
      .toBe(2);
    await tap(second, "Settings");
    await tap(second, "Sign out");
    await expect(button(second, "Sign in or create account")).not.toBeVisible();
    await expect(button(second, /Weigh in/)).toBeVisible();
  } finally {
    await other.close();
  }
});
