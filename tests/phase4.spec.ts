import { test, expect, type Page } from "@playwright/test";
import { initial, validateBackup } from "../src/model";
import {
  daily,
  emptyNutrition,
  emptyProfile,
  estimateMaintenance,
  measures,
  profile,
  recipeFood,
  totalsFor,
  value,
  stamp,
  asML,
  waterAmount,
  type Food,
  type Entry,
} from "../src/nutrition";
import { consistency } from "../src/stats";
import { Conflict, merge } from "../src/merge";
import { search } from "../src/catalog";

const food: Food = {
  id: "label",
  source: "Custom",
  name: "Oats",
  brand: "",
  per: 100,
  basis: "g",
  kcal: 120,
  protein: 5,
  fat: 0,
  carbs: 25,
  portions: [["Serving", 50]],
};
const example = { food, measure: "g", amount: 150 };
const day = "2026-12-28";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const hit = (p: Page, name: string) => button(p, name).click();
const field = (p: Page, name: string) =>
  p.getByLabel(name, { exact: true }).first();
const fill = (p: Page, name: string, v: string) => field(p, name).fill(v);
const nav = (p: Page, name: string) =>
  p.locator("nav").getByRole("button", { name, exact: true }).click();
async function inspect(p: Page, label: string) {
  for (const width of [320, 390, 651, 768, 981, 1100]) {
    await p.setViewportSize({ width, height: 844 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
      label + " at " + width,
    ).toBe(width);
    if (process.env.SCREENSHOTS && width === 390)
      await p.screenshot({
        path: "test-results/" + label + ".png",
        fullPage: true,
      });
  }
  await p.setViewportSize({ width: 390, height: 844 });
}
async function begin(p: Page) {
  p.on("pageerror", (error) => {
    throw error;
  });
  await p.goto("./");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await nav(p, "Food");
}
test("portions, recipe yields, incomplete macros, volume units and maintenance estimate", () => {
  expect(value(example)).toEqual({
    kcal: 180,
    protein: 7.5,
    fat: 0,
    carbs: 37.5,
  });
  expect(value({ ...example, amount: 3, measure: "Serving" })).toEqual(
    value(example),
  );
  expect(value({ ...example, measure: "oz", amount: 1 }).kcal).toBeCloseTo(
    34.0194,
  );
  expect(() => value({ ...example, measure: "ml" })).toThrow();
  expect(measures({ ...food, basis: "serving", portions: [] })).toEqual([
    ["serving", 1],
  ]);
  const parts = [example, { ...example, food: { ...food, protein: null } }];
  expect(totalsFor(parts).protein).toBeNull();
  expect(recipeFood("abc", "mix", parts, 4)).toMatchObject({
    protein: null,
    kcal: 90,
    fat: 0,
  });
  expect(waterAmount(asML(10, "fl oz"), "fl oz")).toBeCloseTo(10);
  const adult = {
    ...emptyProfile(),
    equation: "Female" as const,
    kg: 65,
    cm: 170,
    age: 30,
  };
  expect(estimateMaintenance(adult)?.kcal).toBe(2110);
  expect(estimateMaintenance({ ...adult, age: 18 })).toBeNull();
  expect(
    search([food, { ...food, name: "Whole oats organic" }], "oats")[0].name,
  ).toBe("Oats");
});
test("food streaks, past targets, backup compatibility and sync conflicts", () => {
  const n = emptyNutrition();
  const entry: Entry = { ...example, ...stamp(day), meal: "Lunch" };
  n.profiles[day] = { ...emptyProfile(), kcal: 2000 };
  n.profiles["2026-12-29"] = { ...emptyProfile(), kcal: 2300 };
  expect(profile(n, day).kcal).toBe(2000);
  const base = initial();
  const water = { ...stamp(day), ml: 500 };
  const right = { ...base, nutrition: { ...n, drinks: { [water.id]: water } } };
  expect(consistency(right, day).daily).toBe(0);
  const left = { ...base, nutrition: { ...n, entries: { [entry.id]: entry } } };
  const next = merge(base, left, right);
  expect(daily(next.nutrition!, day)).toMatchObject({ ml: 500, kcal: 180 });
  expect(consistency(next, day)).toMatchObject({ daily: 1, done: 0 });
  expect(validateBackup(JSON.parse(JSON.stringify(next)))).toEqual(next);
  expect(validateBackup(base).nutrition).toBeUndefined();
  const invalid = structuredClone(next);
  invalid.nutrition!.entries[entry.id].measure = "ml";
  expect(() => validateBackup(invalid)).toThrow();
  const other = structuredClone(next);
  other.nutrition!.entries[entry.id].amount = 300;
  expect(() => merge(next, right, other)).toThrow(Conflict);
  expect(merge(next, right, next).nutrition?.entries).toEqual({});
});
test("goals, logged meals, water changes, analytics and streaks offline", async ({
  page: p,
  context,
}) => {
  await begin(p);
  await context.setOffline(true);
  await hit(p, "Nutrition goals");
  await fill(p, "Current weight (lb)", "160");
  await fill(p, "Height (cm)", "178");
  await fill(p, "Age (years)", "29");
  await field(p, "Equation").selectOption("Male");
  await p.getByRole("checkbox").check();
  await hit(p, "Use estimate");
  await expect(field(p, "Calories (kcal)")).not.toHaveValue("");
  await fill(p, "Calories (kcal)", "2150");
  await fill(p, "Water target", "2000");
  await inspect(p, "foodProfile");
  await hit(p, "Save nutrition goals");
  await hit(p, "+250 ml");
  await hit(p, "+500 ml");
  await expect(p.locator(".waterCard")).toContainText("750 / 2,000 ml");
  await hit(p, "Manage");
  await hit(p, "Edit 500 ml");
  await fill(p, "Water (ml)", "400");
  await hit(p, "Update water");
  await hit(p, "Remove water");
  await expect(p.locator(".waterCard")).toContainText("250 / 2,000 ml");
  await nav(p, "Food");
  for (const meal of ["Breakfast", "Lunch", "Dinner", "Snacks"]) {
    await hit(p, "Add to " + meal);
    await hit(p, "Quick calories");
    await fill(p, "Calories (kcal)", "350");
    await hit(p, "Log calories");
  }
  await expect(p.locator(".energyRing")).toContainText("1,400");
  await expect(p.locator(".dailyFood")).toContainText("750 left");
  await expect(p.locator(".dailyFood")).toContainText("Some entries");
  await inspect(p, "foodDiary");
  await expect(p.getByText(/Saved on device/).first()).toBeVisible();
  await p.reload();
  await nav(p, "Food");
  await expect(p.locator(".energyRing")).toContainText("1,400");
  await expect(p.locator(".waterCard")).toContainText("250 / 2,000 ml");
  await hit(p, "Weekly nutrition");
  await expect(p.locator(".foodFigures").first()).toContainText("1,400");
  await inspect(p, "nutritionWeek");
  await nav(p, "Progress");
  await hit(p, "Nutrition trends");
  await expect(p.locator(".foodChart")).toBeVisible();
  await nav(p, "Today");
  await expect(p.locator(".todayFood")).toContainText("1,400");
});
test("custom labels, editing portions, recipes, meal copying and deletions", async ({
  page: p,
  context,
}) => {
  await begin(p);
  await context.setOffline(true);
  await hit(p, "Previous day");
  await hit(p, "Add to Lunch");
  await hit(p, "Custom food");
  await fill(p, "Food name", "Rice bowl");
  await field(p, "Label unit").selectOption("g");
  await fill(p, "One serving (g)", "50");
  await fill(p, "Calories (kcal)", "120");
  await fill(p, "Protein (g)", "5");
  await fill(p, "Carbs (g)", "25");
  await fill(p, "Fat (g)", "0");
  await hit(p, "Save & choose portion");
  await fill(p, "Quantity", "150");
  await expect(p.locator(".nutritionLine")).toContainText("180 kcal");
  await hit(p, "Favorite Rice bowl");
  await hit(p, "Add to Lunch");
  await hit(p, "Save as recipe");
  await fill(p, "Recipe name", "Twice the rice");
  await fill(p, "Servings made", "2");
  await hit(p, "Add ingredient");
  await hit(p, "Favorites");
  await p.locator(".foodResult .foodList").first().click();
  await field(p, "Portion unit").selectOption({ label: "Serving (50 g)" });
  await fill(p, "Quantity", "3");
  await hit(p, "Add ingredient");
  await expect(p.locator(".nutritionLine")).toContainText("180 kcal");
  await inspect(p, "recipe");
  await hit(p, "Save recipe");
  await hit(p, "Next day");
  await hit(p, "Copy into Lunch");
  await hit(p, "Copy to Lunch");
  await expect(p.locator(".energyRing")).toContainText("180");
  await hit(p, "Add to Dinner");
  await hit(p, "Recipes");
  await p.locator(".foodResult .foodList").first().click();
  await hit(p, "Add to Dinner");
  await expect(p.locator(".energyRing")).toContainText("360");
  await p.locator(".mealCard .foodList").first().click();
  await fill(p, "Quantity", "100");
  await hit(p, "Save changes");
  await expect(p.locator(".energyRing")).toContainText("300");
  await p.locator(".mealCard .foodList").first().click();
  await hit(p, "Delete entry");
  await hit(p, "Confirm deletion");
  await expect(p.locator(".energyRing")).toContainText("180");
  await nav(p, "Progress");
  await expect(p.locator(".score").first()).toContainText("2Day streak");
});
test("USDA packaged product cache, offline common foods and favorites", async ({
  page: p,
  context,
}) => {
  await begin(p);
  await hit(p, "Add to Breakfast");
  await hit(p, "Brands");
  await fill(p, "Find food", "Chobani");
  await p
    .locator("button.foodList")
    .filter({ hasText: /^CHOBANI\d+ products/ })
    .first()
    .click();
  await fill(p, "Find food", "yogurt");
  await expect(p.locator(".foodResult .foodList").first()).toContainText(
    "YOGURT",
  );
  await inspect(p, "brands");
  await p.locator(".foodResult .foodList").first().click();
  await expect(field(p, "Portion unit")).not.toHaveValue("g");
  await hit(p, "Add to Breakfast");
  await context.setOffline(true);
  await hit(p, "Add to Lunch");
  await fill(p, "Find food", "bananas raw");
  await p
    .locator(".foodResult .foodList")
    .filter({ hasText: /Bananas, raw/ })
    .first()
    .click();
  await expect(p.locator(".nutritionLine")).toContainText("89 kcal");
  await hit(p, "Add to Lunch");
  await expect(p.getByText(/Saved on device/).first()).toBeVisible();
  await p.reload();
  await nav(p, "Food");
  await hit(p, "Log food");
  await hit(p, "Brands");
  await fill(p, "Find food", "Chobani");
  await p
    .locator("button.foodList")
    .filter({ hasText: /^CHOBANI\d+ products/ })
    .first()
    .click();
  await expect(p.locator(".foodResult .foodList").first()).toBeVisible();
});
test("food and water export, restore and immutable label snapshots", async ({
  page: p,
}) => {
  await begin(p);
  await hit(p, "+500 ml");
  await hit(p, "Add to Dinner");
  await hit(p, "Custom food");
  await fill(p, "Food name", "Noodle soup");
  await fill(p, "Calories (kcal)", "240");
  await hit(p, "Save & choose portion");
  await hit(p, "Add to Dinner");
  await hit(p, "Log food");
  await hit(p, "My foods");
  await hit(p, "Edit");
  await fill(p, "Calories (kcal)", "300");
  await hit(p, "Update food");
  await nav(p, "Food");
  await expect(p.locator(".energyRing")).toContainText("240");
  await hit(p, "Settings");
  const downloading = p.waitForEvent("download");
  await hit(p, "Export");
  const file = await (await downloading).path();
  await hit(p, "Close");
  await hit(p, "+500 ml");
  await hit(p, "Settings");
  await field(p, "Restore file").setInputFiles(file);
  await hit(p, "Replace local data");
  await expect(p.locator(".todayFood")).toContainText("500 ml");
  await expect(p.locator(".todayFood")).toContainText("240");
  await nav(p, "Food");
  await hit(p, "Log food");
  await hit(p, "My foods");
  await expect(p.locator(".foodResult")).toContainText("300 kcal");
});
