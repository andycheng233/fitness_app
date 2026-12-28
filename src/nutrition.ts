export const meals = ["Breakfast", "Lunch", "Dinner", "Snacks"] as const;
export type Meal = (typeof meals)[number];
export const nutrients = ["protein", "carbs", "fat"] as const;
export type Macro = (typeof nutrients)[number];
export type Values = { kcal: number } & Record<Macro, number | null>;
export type Food = Values & {
  id: string;
  name: string;
  brand: string;
  source: "USDA" | "Custom" | "Recipe" | "Quick";
  basis: "g" | "ml" | "serving";
  per: number;
  portions: [string, number][];
};
export type Portion = { food: Food; amount: number; measure: string };
export type SavedFood = {
  food: Food;
  favorite: boolean;
  recipe?: { parts: Portion[]; yield: number };
};
type Stamp = { id: string; day: string; zone: string; time: number };
export type Entry = Stamp & Portion & { meal: Meal };
export type Water = Stamp & { ml: number };
export const activities = ["Inactive", "Low active", "Active", "Very active"];
export const aims = [
  "Maintain",
  "Lose weight",
  "Gain muscle",
  "Body recomposition",
];
export type Profile = {
  aim: string;
  rate: string;
  age: number | null;
  cm: number | null;
  activity: number;
  equation: "Female" | "Male" | "";
  kg: number | null;
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  water: number | null;
  fluid: "ml" | "fl oz";
};
export type Nutrition = {
  entries: Record<string, Entry>;
  drinks: Record<string, Water>;
  saved: Record<string, SavedFood>;
  profiles: Record<string, Profile>;
};
export const emptyNutrition = (): Nutrition => ({
  entries: {},
  drinks: {},
  saved: {},
  profiles: {},
});
export const emptyProfile = (): Profile => ({
  aim: aims[0],
  rate: "",
  age: null,
  cm: null,
  activity: 0,
  equation: "",
  kg: null,
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
  water: null,
  fluid: "ml",
});
export function profile(n: Nutrition, day: string) {
  const since = Object.keys(n.profiles)
    .filter((x) => x <= day)
    .sort()
    .at(-1);
  return since ? n.profiles[since] : emptyProfile();
}
export const flOz = 29.5735295625;
export function measures(f: Food): [string, number][] {
  const base: [string, number][] = [[f.basis, 1]];
  if (f.basis === "g") base.push(["oz", 28.349523125]);
  if (f.basis === "ml") base.push(["fl oz", flOz]);
  return [...base, ...f.portions];
}
export function scale(v: Values, factor: number): Values {
  const mul = (n: number | null) => (n === null ? null : n * factor);
  return {
    kcal: v.kcal * factor,
    protein: mul(v.protein),
    carbs: mul(v.carbs),
    fat: mul(v.fat),
  };
}
export function value(p: Portion) {
  const unit = measures(p.food).find(([k]) => k === p.measure);
  if (!unit) throw Error("No conversion for this portion");
  return scale(p.food, (p.amount * unit[1]) / p.food.per);
}
export function totalsFor(items: Portion[]) {
  const v: Values = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const p of items) {
    const x = value(p);
    v.kcal += x.kcal;
    for (const k of nutrients) {
      const a = v[k],
        b = x[k];
      v[k] = a === null || b === null ? null : a + b;
    }
  }
  return v;
}
export function daily(n: Nutrition, day: string) {
  const entries = Object.values(n.entries)
    .filter((e) => e.day === day)
    .sort((a, b) => a.time - b.time);
  const drinks = Object.values(n.drinks)
    .filter((e) => e.day === day)
    .sort((a, b) => b.time - a.time);
  const ml = drinks.reduce((sum, e) => sum + e.ml, 0);
  const known = { protein: 0, carbs: 0, fat: 0 };
  for (const e of entries) {
    const row = value(e);
    for (const k of nutrients) known[k] += row[k] ?? 0;
  }
  return {
    entries,
    drinks,
    ml,
    known,
    day,
    goal: profile(n, day),
    ...totalsFor(entries),
  };
}
export function recipeFood(
  id: string,
  name: string,
  parts: Portion[],
  count: number,
): Food {
  return {
    id,
    name,
    brand: "",
    source: "Recipe",
    per: 1,
    basis: "serving",
    portions: [],
    ...scale(totalsFor(parts), 1 / count),
  };
}
export function stamp(day: string): Stamp {
  return {
    id: crypto.randomUUID(),
    day,
    time: Date.now(),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}
export const waterAmount = (ml: number, unit: Profile["fluid"]) =>
  ml / (unit === "ml" ? 1 : flOz);
export const asML = (n: number, unit: Profile["fluid"]) =>
  n * (unit === "ml" ? 1 : flOz);
// National Academies 2023 Dietary Reference Intakes for Energy, adult EER equations.
// Estimate maintenance only. Never translate a weight goal into an automatic deficit.
export function estimateMaintenance(p: Profile) {
  if (
    !p.age ||
    p.age < 19 ||
    p.age > 100 ||
    !p.kg ||
    !p.cm ||
    !p.equation ||
    p.cm < 100 ||
    p.cm > 250 ||
    p.kg < 30 ||
    p.kg > 350
  )
    return null;
  const male = p.equation === "Male";
  const [intercept, height, mass] = (
    male
      ? [
          [753.07, 6.5, 14.1],
          [581.47, 8.3, 14.94],
          [1004.82, 6.52, 15.91],
          [-517.88, 15.61, 19.11],
        ]
      : [
          [584.9, 5.72, 11.71],
          [575.77, 6.6, 12.14],
          [710.25, 6.54, 12.34],
          [511.83, 9.07, 12.56],
        ]
  )[p.activity];
  const kcal =
    Math.round(
      (intercept -
        (male ? 10.83 : 7.01) * p.age +
        height * p.cm +
        mass * p.kg) /
        10,
    ) * 10;
  if (kcal <= 0) return null;
  return {
    kcal,
    protein: Math.round((kcal * 0.25) / 4),
    carbs: Math.round((kcal * 0.45) / 4),
    fat: Math.round((kcal * 0.3) / 9),
  };
}
const positive = (n: number) => Number.isFinite(n) && n > 0;
const str = (s: unknown) => typeof s === "string";
const nullable = (v: number | null) =>
  v === null || (Number.isFinite(v) && v >= 0);
const validDay = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const validStamp = (s: Stamp, id: string) =>
  s.id === id && !!id && str(s.zone) && positive(s.time) && validDay(s.day);
const validFood = (f: Food) =>
  !!f &&
  str(f.id) &&
  !!f.id &&
  str(f.name) &&
  !!f.name.trim() &&
  str(f.brand) &&
  ["Recipe", "Quick", "Custom", "USDA"].includes(f.source) &&
  positive(f.per) &&
  ["g", "ml", "serving"].includes(f.basis) &&
  Array.isArray(f.portions) &&
  f.portions.every((p) => Array.isArray(p) && str(p[0]) && positive(p[1])) &&
  Number.isFinite(f.kcal) &&
  f.kcal >= 0 &&
  nutrients.every((k) => nullable(f[k]));
const validPortion = (p: Portion) =>
  validFood(p.food) &&
  positive(p.amount) &&
  measures(p.food).some(([k]) => k === p.measure) &&
  Object.values(value(p)).every(nullable);
export function validateNutrition(n?: Nutrition) {
  if (n === undefined) return;
  if (
    !n ||
    ![n.entries, n.saved, n.drinks, n.profiles].every(
      (o) => o && typeof o === "object" && !Array.isArray(o),
    ) ||
    !Object.entries(n.entries).every(
      ([k, v]) => validStamp(v, k) && meals.includes(v.meal) && validPortion(v),
    ) ||
    !Object.entries(n.drinks).every(
      ([k, v]) => validStamp(v, k) && positive(v.ml),
    ) ||
    !Object.entries(n.saved).every(
      ([k, v]) =>
        validFood(v.food) &&
        v.food.id === k &&
        typeof v.favorite === "boolean" &&
        (v.recipe === undefined ||
          (v.food.source === "Recipe" &&
            positive(v.recipe.yield) &&
            Array.isArray(v.recipe.parts) &&
            v.recipe.parts.length > 0 &&
            v.recipe.parts.every(validPortion))),
    ) ||
    !Object.entries(n.profiles).every(
      ([k, v]) =>
        validDay(k) &&
        aims.includes(v.aim) &&
        str(v.rate) &&
        ["Female", "Male", ""].includes(v.equation) &&
        Number.isInteger(v.activity) &&
        !!activities[v.activity] &&
        ["ml", "fl oz"].includes(v.fluid) &&
        [v.age, v.cm, v.kg, v.kcal, v.protein, v.carbs, v.fat, v.water].every(
          (x) => x === null || positive(x),
        ),
    )
  )
    throw Error("Invalid food or water data");
}
