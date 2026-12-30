import { expect, test, type Page } from "@playwright/test";
const button = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" }).first();
const tap = (p: Page, name: string | RegExp) => button(p, name).click();
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).first();
const saved = (p: Page) =>
  expect(p.getByText(/Saved on device/).first()).toBeVisible();
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("./");
  await expect(button(page, "Start workout")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.evaluate(() => document.fonts.ready.then(() => true));
});
test("install assets, no overflow, routine preview and desktop", async ({
  page: p,
}) => {
  const manifest = await p.evaluate(
    async () => await (await fetch("./manifest.webmanifest")).json(),
  );
  expect(manifest.display).toBe("standalone");
  for (const width of [390, 320, 768, 1024, 1340]) {
    await p.setViewportSize({ width, height: 900 });
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
      width,
    );
    if (process.env.SCREENSHOTS)
      await p.screenshot({
        path: "test-results/home" + width + ".png",
        fullPage: true,
      });
  }
  await tap(p, /Upper body/);
  await tap(p, "Start routine");
  await expect(field(p, "Workout name")).toHaveValue("Upper body");
});
test("offline set, rest, recovery, finish, previous, export and restore", async ({
  page: p,
  context,
}) => {
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await p.reload();
  await tap(p, "Start workout");
  await tap(p, /Bench Press.*Chest/);
  await field(p, "lb").fill("135");
  await field(p, "Reps").fill("8");
  await tap(p, "Complete set 1");
  await tap(p, "Add set");
  await expect(p.getByLabel("Reps", { exact: true }).nth(1)).toHaveValue("8");
  await saved(p);
  if (process.env.SCREENSHOTS)
    await p.screenshot({ path: "test-results/log.png" });
  await p.reload();
  await expect(button(p, "Undo set 1")).toBeVisible();
  await expect(button(p, "Skip rest")).toBeVisible();
  await tap(p, "+15s");
  await tap(p, "Skip rest");
  await tap(p, "Finish");
  await tap(p, "Save workout");
  await expect(p.getByText("135 lb × 8")).toBeVisible();
  await expect(p.locator('nav [aria-current="page"]')).toHaveText("History");
  await tap(p, "Settings");
  const dl = p.waitForEvent("download");
  await tap(p, "Export");
  const file = await (await dl).path();
  await tap(p, "Close");
  await tap(p, "Repeat workout");
  await expect(field(p, "lb")).toHaveValue("135");
  await tap(p, "Discard workout");
  await tap(p, "Discard session");
  await tap(p, "Settings");
  await field(p, "Restore file").setInputFiles(file);
  await tap(p, "Replace local data");
  await tap(p, "History");
  await expect(p.locator(".item")).toHaveCount(1);
});
test("custom timed routine, warm-up, reorder, swap, kg and deletion", async ({
  page: p,
}) => {
  await tap(p, "Settings");
  await p.locator("select").first().selectOption("kg");
  await tap(p, "Done");
  await tap(p, "New routine");
  await field(p, "Routine name").fill("At home");
  await tap(p, "Add exercise");
  await tap(p, "Create custom exercise");
  await p.locator("dialog input").fill("Bag work");
  await p.getByRole("combobox", { name: "Track" }).selectOption("time");
  await tap(p, "Create and add");
  await field(p, "Duration").fill("90");
  await tap(p, "Add exercise");
  await tap(p, /Bench Press.*Chest/);
  await tap(p, "Bench Press options");
  await tap(p, "Move up");
  await tap(p, "Save");
  await tap(p, /At home/);
  await tap(p, "Start routine");
  await tap(p, "Bench Press options");
  await tap(p, "Swap exercise");
  await tap(p, /Incline Bench Press.*Chest/);
  await tap(p, "Set 1 options");
  await tap(p, "Mark as warm-up");
  await field(p, "kg").fill("50");
  await field(p, "Reps").fill("12");
  await tap(p, "Complete set 1");
  await p.getByRole("button", { name: "Complete set 1" }).click();
  await tap(p, "Finish");
  await tap(p, "Save workout");
  await expect(p.getByText("Warm-up", { exact: true })).toBeVisible();
  await expect(p.locator(".spread").filter({ hasText: "01:30" })).toBeVisible();
  await tap(p, "Delete workout");
  await tap(p, "Delete permanently");
  await expect(p.getByText("No workouts yet")).toBeVisible();
});
test("bodyweight, running distance, undo and unfinished set exclusion", async ({
  page: p,
}) => {
  await tap(p, "Start workout");
  await field(p, "Search exercises").fill("Push-Up");
  await tap(p, /Push-Up Bodyweight/);
  await field(p, "Reps").fill("10");
  await tap(p, "Complete set 1");
  await tap(p, "Undo set 1");
  await expect(button(p, "Finish")).toBeDisabled();
  await tap(p, "Complete set 1");
  await tap(p, "Add set");
  await tap(p, "Add exercise");
  await field(p, "Search exercises").fill("Run");
  await tap(p, /Run Cardio/);
  await field(p, "mi").fill("3.1");
  await field(p, "Duration").fill("25:00");
  await tap(p, "Complete set 1");
  await tap(p, "Finish");
  await expect(p.getByText(/Unchecked sets/)).toBeVisible();
  await tap(p, "Save workout");
  await expect(p.locator(".spread")).toHaveCount(2);
  await expect(p.getByText(/3.1 mi · 25:00/)).toBeVisible();
});

test("highlight follows the active tab and its detail screens", async ({
  page: p,
}) => {
  const nav = p.getByRole("navigation");
  const selected = async (name: string) => {
    const tab = buttonInNav(name);
    await expect(tab).toHaveCSS("color", "rgb(195, 249, 77)");
    await expect(nav.locator('button[aria-current="page"]')).toHaveText(name);
    await expect(nav.locator('button[aria-current="page"]')).toHaveCount(1);
  };
  const buttonInNav = (name: string) =>
    nav.getByRole("button", { name, exact: true });
  for (const width of [320, 390, 1024]) {
    await p.setViewportSize({ width, height: 844 });
    await buttonInNav("Train").click();
    await selected("Train");
    await tap(p, /Upper body/);
    await selected("Train");
    await buttonInNav("History").click();
    await selected("History");
    await buttonInNav("Today").click();
    await selected("Today");
  }
});
test("exercise filters contain every label and stay within the sheet", async ({
  page: p,
}) => {
  await tap(p, "Start workout");
  const chips = p.locator(".chips");
  for (const width of [320, 375, 390, 430, 768, 1024]) {
    await p.setViewportSize({ width, height: 844 });
    const overflow = await chips.evaluate((container) => {
      const bounds = container.getBoundingClientRect();
      return Array.from(container.querySelectorAll("button"))
        .filter((b) => {
          const rect = b.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(b);
          const text = range.getBoundingClientRect();
          return (
            text.left < rect.left ||
            text.right > rect.right ||
            rect.left < bounds.left - 1 ||
            rect.right > bounds.right + 1
          );
        })
        .map((b) => b.textContent);
    });
    expect(overflow).toEqual([]);
    if (process.env.SCREENSHOTS && width === 390)
      await p.screenshot({ path: "test-results/filters.png" });
  }
  await chips.getByRole("button", { name: "Shoulders" }).click();
  await expect(p.locator(".list .item").first()).toContainText("Shoulders");
  await chips.getByRole("button", { name: "All" }).click();
  await expect(p.locator(".list .item").first()).toContainText("Chest");
});
