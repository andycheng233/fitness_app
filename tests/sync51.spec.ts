import { test, expect, type Page } from "@playwright/test";
import { initial, type Data } from "../src/model";
import { loggedMuscle, suggestMuscle } from "../src/planning";
import { merge, Conflict, sameLog } from "../src/merge";
import { arrange, appointments } from "../src/calendar";
import { dayKey } from "../src/stats";

test("legacy exercises use the library, suggestions and explicit opt-out", () => {
  for (const [name, group] of Object.entries({
    "Lying Hamstring Curls": "Hamstrings",
    "Weighted Crunches": "Core",
    "Rear Delt Machine": "Shoulders",
    "Rope Triceps Extension": "Triceps",
    "Straight Bar Pushdown": "Triceps",
  })) {
    const e = { name, mode: "lift" as const, group: "Custom" };
    expect(suggestMuscle(name)).toBe(group);
    expect(loggedMuscle(e, [])).toBe(group);
    expect(loggedMuscle(e, [{ ...e, group: "Chest" }])).toBe("Chest");
    expect(loggedMuscle(e, [{ ...e, group: "Other" }])).toBe("");
  }
});
test("own schedule edits can be started before syncing while other device changes still merge", () => {
  const b = initial(),
    today = dayKey(Date.now());
  Object.assign(
    b,
    arrange(b, {
      dates: [today],
      workout: b.routines[0],
      future: false,
      copy: false,
    }).patch,
  );
  const l = structuredClone(b);
  const a = appointments(l)[0];
  a.workout!.name = "Adjusted day";
  l.active = {
    ...a.workout!,
    id: "mine",
    slotId: a.id,
    start: 1,
    end: 0,
    restEnd: 0,
    notes: "",
  };
  expect(merge(b, l, b)).toEqual(l);
  const r = structuredClone(b);
  r.tracking.rests[today] = true;
  expect(merge(b, l, r).active?.name).toBe("Adjusted day");
  expect(merge(b, l, r).tracking.rests[today]).toBe(true);
  r.calendar = {};
  expect(() => merge(b, l, r)).toThrow(Conflict);
  l.active.blocks[0].effort = undefined;
  expect(sameLog(l, JSON.parse(JSON.stringify(l)))).toBe(true);
});
const tap = (p: Page, name: string | RegExp) =>
  p
    .getByRole("button", { name, exact: typeof name === "string" })
    .first()
    .click();
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).first();
async function login(
  p: Page,
  received: (n: number) => Promise<boolean>,
  d: Data,
) {
  const uid = "11111111-1111-4111-8111-111111111111",
    email = "sample@example.invalid";
  let row = { payload: d, version: "initial" },
    writes = 0;
  await p.context().route("https://*.supabase.co/**", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    const ok = (json: any) => r.fulfill({ status: 200, json });
    if (url.pathname.endsWith("/token"))
      return ok({
        access_token: "synthetic",
        refresh_token: "synthetic",
        token_type: "bearer",
        expires_in: 3600,
        user: { id: uid, email },
      });
    if (url.pathname.endsWith("/user")) return ok({ id: uid, email });
    if (url.pathname.endsWith("/tempo_friends"))
      return ok({ me: null, links: [], posts: [], teams: [] });
    if (!url.pathname.endsWith("/tempo_logs")) return r.abort();
    if (req.method() === "GET")
      return ok(
        url.searchParams.get("select") === "version"
          ? { version: row.version }
          : [row],
      );
    expect(url.searchParams.get("version")).toBe("eq." + row.version);
    row = req.postDataJSON();
    if (!(await received(++writes))) return r.abort();
    return ok({ version: row.version });
  });
  await p.goto("./");
  await tap(p, "Settings");
  await tap(p, "Sign in or create account");
  await field(p, "Email").fill(email);
  await field(p, "Password").fill("synthetic-only");
  await tap(p, "Sign in");
  await expect(p.getByRole("button", { name: "Synced" })).toBeVisible();
  return {
    data: () => row.payload,
    writes: () => writes,
    peerEdit: () => {
      row = {
        version: "peer-update",
        payload: {
          ...row.payload,
          tracking: { ...row.payload.tracking, name: "Example" },
        },
      };
    },
  };
}
for (const lost of [false, true])
  test(
    lost
      ? "lost response and reload recover the accepted upload"
      : "typing while a write is in flight preserves the newest set and independent cloud changes",
    async ({ page: p }) => {
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const d = initial();
      const cloud = await login(
        p,
        async (n) => {
          if (n === 1) {
            await gate;
            return !lost;
          }
          return true;
        },
        d,
      );
      await tap(p, "Start workout");
      cloud.peerEdit();
      await tap(p, /Bench Press Chest/);
      await field(p, "lb").fill("100");
      await field(p, "Reps").fill("5");
      await expect.poll(cloud.writes, { timeout: 6000 }).toBe(1);
      await field(p, "lb").fill("120");
      await field(p, "Reps").fill("8");
      await expect(p.getByText(/Saved on device/).first()).toBeVisible();
      release();
      if (lost) {
        await p.reload();
        await expect(field(p, "lb")).toHaveValue("120");
      }
      await expect
        .poll(() => cloud.data().active?.blocks[0].sets[0].a, { timeout: 8500 })
        .toBe("120");
      expect(cloud.data().active?.blocks[0].sets[0].b).toBe("8");
      await tap(p, "Complete set 1");
      await tap(p, "Finish");
      await tap(p, "Save workout");
      await expect(p.getByRole("button", { name: "Synced" })).toBeVisible({
        timeout: 9500,
      });
      expect(cloud.data().history).toHaveLength(1);
      expect(cloud.data().active).toBeNull();
      expect(cloud.data().tracking.name).toBe("Example");
      expect(cloud.data().history[0].blocks[0].sets[0].a).toBe("120");
    },
  );
test("custom muscle selection, warm-up exclusion and reclassification of past sets", async ({
  page: p,
  context,
}) => {
  await p.goto("./");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await tap(p, "Start workout");
  await tap(p, "Create custom exercise");
  await field(p, "Exercise name").fill("Weighted Crunches");
  await expect(field(p, "Primary muscle")).toHaveValue("Core");
  await field(p, "Primary muscle").selectOption("Shoulders");
  await tap(p, "Create and add");
  await field(p, "lb").fill("40");
  await field(p, "Reps").fill("10");
  await tap(p, "Set 1 options");
  await tap(p, "Mark as warm-up");
  await tap(p, "Complete set 1");
  await tap(p, "Add set");
  await p.getByLabel("lb", { exact: true }).nth(1).fill("50");
  await p.getByLabel("Reps", { exact: true }).nth(1).fill("8");
  await tap(p, "Complete set 2");
  await tap(p, "Finish");
  await tap(p, "Save workout");
  await tap(p, "Progress");
  await tap(p, "Muscle map");
  const group = (name: string) =>
    p.locator(".muscleCounts button").filter({ hasText: name });
  await expect(group("Shoulders")).toHaveText(/Shoulders\s*1$/);
  await tap(p, "Settings");
  await tap(p, "Custom exercises");
  await field(p, "Weighted Crunches").selectOption("Core");
  await tap(p, "Save muscle groups");
  await expect(p.locator(".offline")).toContainText("Saved on device");
  await p.reload();
  await tap(p, "Progress");
  await tap(p, "Muscle map");
  await expect(group("Shoulders")).toHaveText(/Shoulders\s*0$/);
  await expect(group("Core")).toHaveText(/Core\s*1$/);
  await group("Core").click();
  await expect(p.getByText(/400 lb lifted/)).toBeVisible();
});
