import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Droplets,
  Target,
  Copy,
  BookOpen,
  Utensils,
  Sunrise,
  Sun,
  Moon,
  Apple,
  X,
} from "lucide-react";
import {
  daily,
  emptyNutrition,
  meals,
  nutrients,
  recipeFood,
  stamp,
  totalsFor,
  value,
  asML,
  waterAmount,
  type Nutrition,
  type Food,
  type Portion,
  type Meal,
  type SavedFood,
  type Entry,
  type Water,
} from "./nutrition";
import { type Data } from "./model";
import { fmt, shift, shortDate } from "./stats";
import {
  Back,
  Finder,
  Favorite,
  FoodLabel,
  PortionForm,
  NumberField,
  NutritionLine,
  macroLabels,
} from "./FoodSearch";
import { NutritionProfile, NutritionReview } from "./NutritionProgress";
import "./food.css";

export type FoodPage =
  | "diary"
  | "find"
  | "water"
  | "goals"
  | "portion"
  | "create"
  | "quick"
  | "recipe"
  | "copy"
  | "review";
type Props = {
  d: Data;
  today: string;
  commit: (patch: Partial<Data>) => void;
  toast: (s: string) => void;
};
type RecipeDraft = {
  id: string;
  name: string;
  parts: Portion[];
  count: string;
};
const mealNow = (): Meal => {
  const h = new Date().getHours();
  return h < 11 ? "Breakfast" : h < 15 ? "Lunch" : h < 21 ? "Dinner" : "Snacks";
};
const toPortion = (p: Portion): Portion => ({
  food: p.food,
  measure: p.measure,
  amount: p.amount,
});
const remove = <T,>(list: Record<string, T>, id: string) => {
  const next = { ...list };
  delete next[id];
  return next;
};
const startPortion = (food: Food): Portion =>
  food.brand && food.portions.length
    ? { food, measure: food.portions[0][0], amount: 1 }
    : { food, amount: food.per, measure: food.basis };
const calories = (x: number) => fmt(Math.round(x)) + " kcal";
function amountText(p: Portion) {
  const amount = String(+p.amount.toFixed(3));
  if (p.measure === "Serving" || p.measure === "serving")
    return amount + (p.amount === 1 ? " serving" : " servings");
  if (p.food.portions.some(([label]) => p.measure === label))
    return (p.amount === 1 ? "" : amount + " × ") + p.measure;
  return amount + " " + p.measure;
}
function grams(row: ReturnType<typeof daily>, k: (typeof nutrients)[number]) {
  if (row[k] !== null) return fmt(row[k]) + " g";
  return row.entries.some((e) => e.food[k] !== null)
    ? fmt(row.known[k]) + "+ g"
    : "—";
}
function MealSelect({
  meal,
  pick,
  label = "Meal",
}: {
  meal: Meal;
  pick: (m: Meal) => void;
  label?: string;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={meal}
        onChange={(e) => pick(e.target.value as Meal)}
      >
        {meals.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
function Meter({ amount, target }: { amount: number; target: number | null }) {
  return (
    <div className="foodMeter">
      <span
        style={{
          width: target ? Math.min(100, (amount / target) * 100) + "%" : "0%",
        }}
      />
    </div>
  );
}
function WaterCard({
  n,
  day,
  save,
  manage,
}: {
  n: Nutrition;
  day: string;
  save: (data: Nutrition) => void;
  manage?: () => void;
}) {
  const { drinks, ml, goal } = daily(n, day);
  const [edit, select] = useState<Water>(),
    [amount, set] = useState("");
  const unit = goal.fluid;
  function add(v: number, existing?: Water) {
    if (!Number.isFinite(v) || v <= 0) return;
    const e = { ...(existing ?? stamp(day)), ml: asML(v, unit) };
    save({ ...n, drinks: { ...n.drinks, [e.id]: e } });
    set("");
    select(undefined);
  }
  return (
    <section className="panel foodCard waterCard">
      <div className="foodRow">
        <h3>
          <Droplets size={19} />
          Water
        </h3>
        {manage && (
          <button className="link" onClick={manage}>
            Manage
          </button>
        )}
      </div>
      <strong>
        {fmt(waterAmount(ml, unit))}
        {goal.water ? " / " + fmt(waterAmount(goal.water, unit)) : ""} {unit}
      </strong>
      {goal.water && <Meter target={goal.water} amount={ml} />}
      <div className="waterQuick">
        {(unit === "ml" ? [250, 500, 750] : [8, 12, 16]).map((v) => (
          <button key={v} className="secondary" onClick={() => add(v)}>
            +{v} {unit}
          </button>
        ))}
      </div>
      {!manage && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add(+amount, edit);
            }}
          >
            <NumberField
              label={"Water (" + unit + ")"}
              min={0.01}
              v={amount}
              set={set}
              required
            />
            <button className="primary wide">
              {edit ? "Update water" : "Add water"}
            </button>
            {edit && (
              <button
                type="button"
                className="link wide"
                onClick={() => {
                  select(undefined);
                  set("");
                }}
              >
                Cancel edit
              </button>
            )}
          </form>
          {drinks.map((w) => (
            <div className="foodRow foodResult" key={w.id}>
              <button
                className="link"
                onClick={() => {
                  select(w);
                  set(String(+waterAmount(w.ml, unit).toFixed(4)));
                }}
              >
                Edit {fmt(waterAmount(w.ml, unit))} {unit}
              </button>
              <button
                className="icon"
                aria-label="Remove water"
                onClick={() => {
                  save({ ...n, drinks: remove(n.drinks, w.id) });
                  if (edit?.id === w.id) {
                    select(undefined);
                    set("");
                  }
                }}
              >
                <X size={18} />
              </button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
export function FoodToday({
  d,
  today,
  open,
}: {
  d: Data;
  today: string;
  open: (page: FoodPage) => void;
}) {
  const row = daily(d.nutrition ?? emptyNutrition(), today),
    g = row.goal;
  return (
    <div className="food">
      <section className="panel foodCard todayFood">
        <div className="foodRow">
          <h3>
            <Utensils size={17} />
            Nutrition
          </h3>
          <button className="link" onClick={() => open("find")}>
            <Plus size={17} />
            Log food
          </button>
        </div>
        <div className="todayNutrients">
          <button onClick={() => open("diary")}>
            <strong>{fmt(Math.round(row.kcal))}</strong>
            <small>kcal{g.kcal ? " / " + fmt(g.kcal) : ""}</small>
          </button>
          <button onClick={() => open("diary")}>
            <strong>{grams(row, "protein")}</strong>
            <small>
              Protein{g.protein ? " / " + fmt(g.protein) + " g" : ""}
            </small>
          </button>
          <button onClick={() => open("water")}>
            <strong>
              {fmt(waterAmount(row.ml, g.fluid))} {g.fluid}
            </strong>
            <small>Add water</small>
          </button>
        </div>
        {g.kcal && (
          <small>
            {calories(Math.abs(g.kcal - row.kcal))}{" "}
            {row.kcal > g.kcal ? "over target" : "remaining"}
            {g.protein && row.protein !== null
              ? " · " +
                fmt(Math.max(0, g.protein - row.protein)) +
                " g protein left"
              : ""}
          </small>
        )}
      </section>
    </div>
  );
}
function DailySummary({ row }: { row: ReturnType<typeof daily> }) {
  const g = row.goal;
  return (
    <section className="panel foodCard dailyFood">
      <div className="energyRow">
        <div
          className="energyRing"
          style={{
            background:
              "conic-gradient(var(--lime) " +
              (g.kcal ? Math.min(100, (row.kcal / g.kcal) * 100) : 0) +
              "%,#353a3a 0)",
          }}
        >
          <div>
            <strong>{fmt(Math.round(row.kcal))}</strong>
            <small>kcal</small>
          </div>
        </div>
        <div>
          <div className="foodCaption">Energy</div>
          <h2>
            {g.kcal
              ? fmt(Math.round(Math.abs(g.kcal - row.kcal))) +
                " " +
                (row.kcal > g.kcal ? "over" : "left")
              : "Calories logged"}
          </h2>
          <small>
            {g.kcal
              ? "Daily target · " + calories(g.kcal)
              : "Set a daily goal anytime"}
          </small>
        </div>
      </div>
      <div className="foodMacros">
        {nutrients.map((k) => (
          <div key={k}>
            <small>{macroLabels[k]}</small>
            <strong>{grams(row, k)}</strong>
            {g[k] && (
              <>
                <Meter amount={row.known[k]} target={g[k]} />
                <small>of {fmt(g[k])} g</small>
              </>
            )}
          </div>
        ))}
      </div>
      {nutrients.some((k) => row[k] === null) && (
        <small>
          Some entries are missing macros. A dash means unknown. A plus marks a
          partial total.
        </small>
      )}
    </section>
  );
}

export function FoodDiary({
  d,
  today,
  commit,
  toast,
  first,
}: { first: FoodPage } & Props) {
  const n = d.nutrition ?? emptyNutrition();
  const [page, show] = useState(first),
    [chosen, date] = useState(""),
    [meal, pick] = useState<Meal>(mealNow);
  const day = chosen || today,
    row = daily(n, day);
  const [entry, edit] = useState<Entry>(),
    [portion, set] = useState<Portion>(),
    [custom, manage] = useState<SavedFood>(),
    [recipe, draft] = useState<RecipeDraft>();
  const [index, part] = useState(-1),
    [from, source] = useState(shift(today, -1)),
    [sourceMeal, select] = useState<Meal>(meal);
  const [confirm, ask] = useState(false);
  function go(next: FoodPage) {
    show(next);
    ask(false);
    window.scrollTo(0, 0);
  }
  function close() {
    edit(undefined);
    set(undefined);
    draft(undefined);
    manage(undefined);
    part(-1);
    go("diary");
  }
  function save(data: Nutrition) {
    commit({ nutrition: data });
  }
  function favorite(food: Food) {
    const prev = n.saved[food.id];
    const saved =
      prev?.favorite && prev.food.source !== "Custom" && !prev.recipe
        ? remove(n.saved, food.id)
        : {
            ...n.saved,
            [food.id]: { ...(prev ?? { food }), favorite: !prev?.favorite },
          };
    save({ ...n, saved });
  }
  function record(p: Portion, destination = meal) {
    const e: Entry = {
      ...(entry ?? stamp(day)),
      ...toPortion(p),
      meal: destination,
    };
    save({ ...n, entries: { ...n.entries, [e.id]: e } });
    toast(entry ? "Entry updated" : "Food logged");
    close();
  }
  function choose(food: Food) {
    set(startPortion(food));
    go("portion");
  }
  function addMeal(m: Meal) {
    pick(m);
    go("find");
  }
  function build(items: Portion[] = [], saved?: SavedFood) {
    draft({
      id: saved?.food.id ?? crypto.randomUUID(),
      name: saved?.food.name ?? "",
      parts: items.map(toPortion),
      count: String(saved?.recipe?.yield ?? 1),
    });
    go("recipe");
  }
  function erase(id: string) {
    if (!confirm) {
      ask(true);
      return;
    }
    save({ ...n, saved: remove(n.saved, id) });
    close();
    toast("Removed from library");
  }
  const back = (name: string, on: () => void = close) => (
    <Back label={name} on={on} />
  );
  if (page === "goals")
    return (
      <div className="food narrow">
        {back("Food")}
        <h1>Nutrition goals</h1>
        <NutritionProfile
          d={d}
          today={today}
          n={n}
          save={(patch) => {
            commit(patch);
            toast("Nutrition goals saved");
            close();
          }}
        />
      </div>
    );
  if (page === "review")
    return (
      <div className="food narrow">
        {back("Food")}
        <NutritionReview d={d} today={today} />
      </div>
    );
  if (page === "water")
    return (
      <div className="food narrow">
        {back("Food")}
        <h1>Water log</h1>
        <small>{shortDate(day)}</small>
        <WaterCard n={n} day={day} save={save} />
      </div>
    );
  if (page === "find")
    return (
      <div className="food narrow">
        {back(recipe ? "Recipe" : "Food", () =>
          recipe ? go("recipe") : close(),
        )}
        <h1>{recipe ? "Add ingredient" : "Log food"}</h1>
        {!recipe && (
          <>
            <small>{shortDate(day)}</small>
            <MealSelect meal={meal} pick={pick} />
          </>
        )}
        <Finder
          n={n}
          ingredient={!!recipe}
          choose={choose}
          favorite={favorite}
          create={() => {
            manage(undefined);
            go("create");
          }}
          quick={() => go("quick")}
          recipe={() => build()}
          manage={(s) => {
            if (s.recipe) build(s.recipe.parts, s);
            else {
              manage(s);
              go("create");
            }
          }}
        />
      </div>
    );
  if (page === "create" || page === "quick")
    return (
      <div className="food narrow">
        {back("Food list", () => {
          manage(undefined);
          go("find");
        })}
        <h1>
          {custom
            ? "Edit food"
            : page === "quick"
              ? "Quick calories"
              : "Custom food"}
        </h1>
        {!custom && !recipe && (
          <small>
            {meal} · {shortDate(day)}
          </small>
        )}
        <FoodLabel
          initial={custom?.food}
          quick={page === "quick"}
          save={(food) => {
            if (page === "quick") {
              record(startPortion(food));
              return;
            }
            save({
              ...n,
              saved: {
                ...n.saved,
                [food.id]: { food, favorite: custom?.favorite ?? false },
              },
            });
            if (custom) {
              manage(undefined);
              go("find");
              toast("Food updated");
              return;
            }
            choose(food);
          }}
        />
        {custom && (
          <button className="danger wide" onClick={() => erase(custom.food.id)}>
            {confirm ? "Confirm removal" : "Delete saved food"}
          </button>
        )}
      </div>
    );
  if (page === "portion" && portion)
    return (
      <div className="food narrow">
        {back(
          entry ? "Food" : recipe && index >= 0 ? "Recipe" : "Food list",
          () => {
            if (entry) close();
            else go(recipe && index >= 0 ? "recipe" : "find");
          },
        )}
        <div className="foodRow">
          <h2>{portion.food.name}</h2>
          <Favorite
            name={portion.food.name}
            selected={!!n.saved[portion.food.id]?.favorite}
            on={() => favorite(portion.food)}
          />
        </div>
        <PortionForm
          initial={portion}
          label={
            recipe
              ? index >= 0
                ? "Update ingredient"
                : "Add ingredient"
              : entry
                ? "Save changes"
                : "Add to " + meal
          }
          submit={(p) => {
            if (recipe) {
              draft({
                ...recipe,
                parts:
                  index < 0
                    ? [...recipe.parts, p]
                    : recipe.parts.map((v, i) => (i === index ? p : v)),
              });
              part(-1);
              go("recipe");
            } else record(p);
          }}
        >
          {!recipe && <MealSelect meal={meal} pick={pick} />}
        </PortionForm>
        {entry && (
          <button
            className="danger wide"
            onClick={() => {
              if (!confirm) {
                ask(true);
                return;
              }
              save({ ...n, entries: remove(n.entries, entry.id) });
              close();
              toast("Entry removed");
            }}
          >
            {confirm ? "Confirm deletion" : "Delete entry"}
          </button>
        )}
      </div>
    );
  if (page === "recipe" && recipe) {
    const existing = n.saved[recipe.id]?.recipe;
    const food = recipeFood(
      recipe.id,
      recipe.name.trim(),
      recipe.parts,
      +recipe.count || 1,
    );
    return (
      <div className="food narrow">
        {back("Cancel recipe")}
        <h1>{existing ? "Edit recipe" : "New recipe"}</h1>
        <section className="panel foodCard">
          <label>
            Recipe name
            <input
              maxLength={100}
              value={recipe.name}
              placeholder="Chicken rice bowl"
              onChange={(e) => draft({ ...recipe, name: e.target.value })}
            />
          </label>
          <NumberField
            label="Servings made"
            v={recipe.count}
            set={(count) => draft({ ...recipe, count })}
            min={0.01}
          />
          <h3>Ingredients</h3>
          {recipe.parts.map((p, i) => (
            <div key={i} className="foodRow foodResult">
              <button
                className="foodList"
                onClick={() => {
                  part(i);
                  set(p);
                  go("portion");
                }}
              >
                <span>
                  {p.food.name}
                  <small>
                    {amountText(p)} · {calories(value(p).kcal)}
                  </small>
                </span>
              </button>
              <button
                className="icon"
                aria-label={"Remove " + p.food.name}
                onClick={() =>
                  draft({
                    ...recipe,
                    parts: recipe.parts.filter((_, j) => i !== j),
                  })
                }
              >
                <X size={17} />
              </button>
            </div>
          ))}
          <button
            className="secondary wide"
            onClick={() => {
              part(-1);
              go("find");
            }}
          >
            <Plus size={18} />
            Add ingredient
          </button>
          {!!recipe.parts.length && +recipe.count > 0 && (
            <>
              <h3 className="foodGap">Per serving</h3>
              <NutritionLine v={food} />
            </>
          )}
          <button
            className="primary wide"
            disabled={
              !food.name ||
              !recipe.parts.length ||
              !(+recipe.count >= 0.01 && +recipe.count <= 100000)
            }
            onClick={() => {
              save({
                ...n,
                saved: {
                  ...n.saved,
                  [food.id]: {
                    food,
                    recipe: { parts: recipe.parts, yield: +recipe.count },
                    favorite: n.saved[food.id]?.favorite ?? false,
                  },
                },
              });
              close();
              toast("Recipe saved in Recipes");
            }}
          >
            Save recipe
          </button>
        </section>
        {existing && (
          <button className="danger wide" onClick={() => erase(recipe.id)}>
            {confirm ? "Confirm removal" : "Delete recipe"}
          </button>
        )}
      </div>
    );
  }
  if (page === "copy") {
    const items = daily(n, from).entries.filter((e) => e.meal === sourceMeal);
    return (
      <div className="food narrow">
        {back("Food")}
        <h1>Copy meal</h1>
        <section className="panel foodCard">
          <label>
            Copy from
            <input
              type="date"
              max={today}
              value={from}
              onChange={(e) => source(e.target.value)}
            />
          </label>
          <MealSelect meal={sourceMeal} pick={select} label="Source meal" />
          {items.map((e) => (
            <small key={e.id}>
              {e.food.name} · {amountText(e)}
            </small>
          ))}
          {!items.length && <small>No entries for that meal.</small>}
          <MealSelect meal={meal} pick={pick} label="Destination meal" />
          <small>
            Add to {shortDate(day)} · {calories(totalsFor(items).kcal)}
          </small>
          <button
            className="primary wide"
            disabled={!items.length || (from === day && sourceMeal === meal)}
            onClick={() => {
              const entries = { ...n.entries };
              for (const item of items) {
                const e = { ...toPortion(item), ...stamp(day), meal };
                entries[e.id] = e;
              }
              save({ ...n, entries });
              close();
              toast("Meal copied");
            }}
          >
            Copy to {meal}
          </button>
        </section>
      </div>
    );
  }
  const recipes = Object.values(n.saved)
    .filter((x) => x.recipe)
    .sort((a, b) => Number(b.favorite) - Number(a.favorite));
  return (
    <div className="food">
      <div className="foodRow">
        <h1>Food</h1>
        <button className="link" onClick={() => go("goals")}>
          <Target size={17} />
          Nutrition goals
        </button>
      </div>
      <div className="foodDate">
        <button
          className="icon"
          aria-label="Previous day"
          onClick={() => date(shift(day, -1))}
        >
          <ChevronLeft size={21} />
        </button>
        <label>
          {day === today ? "Today · " : ""}
          {shortDate(day)}
          <input
            aria-label="Food date"
            type="date"
            max={today}
            value={day}
            onChange={(e) => {
              const v = e.target.value;
              if (v && v <= today) date(v === today ? "" : v);
            }}
          />
        </label>
        <button
          className="icon"
          aria-label="Next day"
          disabled={day === today}
          onClick={() => date(shift(day, 1) === today ? "" : shift(day, 1))}
        >
          <ChevronRight size={21} />
        </button>
      </div>
      <div className="foodGrid">
        <div>
          <DailySummary row={row} />
          <button
            className="primary wide logFood"
            onClick={() => addMeal(mealNow())}
          >
            <Plus size={19} />
            Log food
          </button>
          {!!recipes.length && (
            <section className="panel foodCard">
              <div className="foodRow">
                <h3>Saved recipes</h3>
                <small>1 serving</small>
              </div>
              {recipes.slice(0, 3).map(({ food }) => (
                <div key={food.id} className="foodRow foodResult">
                  <button
                    className="foodList"
                    onClick={() => {
                      pick(mealNow());
                      choose(food);
                    }}
                  >
                    <span>
                      {food.name}
                      <small>{calories(food.kcal)}</small>
                    </span>
                  </button>
                  <button
                    className="link"
                    aria-label={
                      "Log one serving of " + food.name + " at " + mealNow()
                    }
                    onClick={() => record(startPortion(food), mealNow())}
                  >
                    <Plus size={16} />
                    {mealNow()}
                  </button>
                </div>
              ))}
            </section>
          )}
          <WaterCard
            key={day}
            n={n}
            day={day}
            save={save}
            manage={() => go("water")}
          />
          <button className="secondary wide" onClick={() => go("review")}>
            Weekly nutrition
            <ChevronRight size={18} />
          </button>
        </div>
        <div>
          <div className="foodRow">
            <h2>Meals</h2>
            <button className="link" onClick={() => build()}>
              <BookOpen size={16} />
              New recipe
            </button>
          </div>
          {meals.map((m, i) => {
            const list = row.entries.filter((e) => e.meal === m),
              Icon = [Sunrise, Sun, Moon, Apple][i];
            return (
              <section className="panel foodCard mealCard" key={m}>
                <div className="foodRow">
                  <button className="mealTitle" onClick={() => addMeal(m)}>
                    <Icon size={20} />
                    <span>
                      {m}
                      <small>{calories(totalsFor(list).kcal)}</small>
                    </span>
                  </button>
                  <button
                    className="icon"
                    aria-label={"Copy into " + m}
                    onClick={() => {
                      source(shift(day, -1));
                      select(m);
                      pick(m);
                      go("copy");
                    }}
                  >
                    <Copy size={17} />
                  </button>
                  <button
                    className="icon"
                    aria-label={"Add to " + m}
                    onClick={() => addMeal(m)}
                  >
                    <Plus size={21} />
                  </button>
                </div>
                {list.map((e) => (
                  <button
                    className="foodList"
                    key={e.id}
                    onClick={() => {
                      edit(e);
                      set(toPortion(e));
                      pick(e.meal);
                      go("portion");
                    }}
                  >
                    <span>
                      {e.food.name}
                      <small>
                        {e.food.brand && e.food.brand + " · "}
                        {amountText(e)}
                      </small>
                    </span>
                    <small>{calories(value(e).kcal)}</small>
                  </button>
                ))}
                {list.length > 0 && (
                  <button className="link" onClick={() => build(list)}>
                    Save as recipe
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
