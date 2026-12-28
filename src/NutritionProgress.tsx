import { useState } from "react";
import { ChevronLeft, ChevronRight, ChartNoAxesColumn } from "lucide-react";
import { type Data } from "./model";
import {
  activities,
  aims,
  daily,
  emptyNutrition,
  estimateMaintenance,
  nutrients,
  profile,
  asML,
  waterAmount,
  type Nutrition,
  type Profile,
} from "./nutrition";
import { fmt, inUnit, loggedDay, monday, shift, shortDate } from "./stats";
import { macroLabels, NumberField } from "./FoodSearch";

const asText = (number: number | null) =>
  number === null ? "" : String(+number.toFixed(4));
const numeric = (s: string) => (s ? Number(s) : null);
export function NutritionProfile({
  d,
  n,
  today,
  save,
}: {
  d: Data;
  n: Nutrition;
  today: string;
  save: (patch: Partial<Data>) => void;
}) {
  const base = profile(n, today);
  const [p, update] = useState(base);
  const latest = Object.keys(d.tracking.weights)
    .filter((day) => day <= today)
    .sort()
    .at(-1);
  const initialWeight = latest
    ? inUnit(d.tracking.weights[latest], d.unit)
    : base.kg
      ? inUnit({ value: base.kg, unit: "kg" }, d.unit)
      : null;
  const [fields, set] = useState({
    age: asText(base.age),
    height: asText(base.cm),
    weight: asText(initialWeight),
    target: d.tracking.target ? String(inUnit(d.tracking.target, d.unit)) : "",
    kcal: asText(p.kcal),
    protein: asText(p.protein),
    fat: asText(p.fat),
    carbs: asText(p.carbs),
    water: p.water ? asText(waterAmount(p.water, p.fluid)) : "",
  });
  const [eligible, agree] = useState(false);
  const field = (k: keyof typeof fields, label: string, max = 100000) => (
    <NumberField
      label={label}
      v={fields[k]}
      max={max}
      min={k === "age" ? 1 : 0.01}
      step={k === "age" ? "1" : "any"}
      placeholder="Optional"
      set={(v) => set({ ...fields, [k]: v })}
    />
  );
  const kg = fields.weight
    ? inUnit({ unit: d.unit, value: +fields.weight }, "kg")
    : null;
  const data: Profile = {
    ...p,
    kg,
    age: numeric(fields.age),
    cm: numeric(fields.height),
    water: fields.water ? asML(+fields.water, p.fluid) : null,
    kcal: numeric(fields.kcal),
    protein: numeric(fields.protein),
    carbs: numeric(fields.carbs),
    fat: numeric(fields.fat),
  };
  const estimate = estimateMaintenance(data);
  function submit() {
    const tracking = { ...d.tracking };
    if (
      fields.target !==
      (d.tracking.target ? String(inUnit(d.tracking.target, d.unit)) : "")
    ) {
      if (fields.target)
        tracking.target = { value: +fields.target, unit: d.unit };
      else delete tracking.target;
    }
    if (fields.weight && +fields.weight !== initialWeight)
      tracking.weights = {
        ...tracking.weights,
        [today]: { value: +fields.weight, unit: d.unit },
      };
    save({
      tracking,
      nutrition: { ...n, profiles: { ...n.profiles, [today]: data } },
    });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <section className="panel foodCard">
        <h2>Daily targets</h2>
        <small>
          Optional · Applies from {shortDate(today)} onward. Leave any field
          blank for tracking only.
        </small>
        <div className="foodFields">
          {field("kcal", "Calories (kcal)")}
          {nutrients.map((k) => (
            <div key={k}>{field(k, macroLabels[k] + " (g)")}</div>
          ))}
        </div>
        <div className="foodFields">
          {field("water", "Water target")}
          <label>
            Water unit
            <select
              aria-label="Water unit"
              value={p.fluid}
              onChange={(e) => {
                const fluid = e.target.value as Profile["fluid"];
                update({ ...p, fluid });
                set({
                  ...fields,
                  water: data.water
                    ? asText(waterAmount(data.water, fluid))
                    : "",
                });
              }}
            >
              <option>ml</option>
              <option>fl oz</option>
            </select>
          </label>
        </div>
      </section>
      <section className="panel foodCard">
        <h2>Body goals</h2>
        <label>
          Goal
          <select
            aria-label="Nutrition goal"
            value={p.aim}
            onChange={(e) => update({ ...p, aim: e.target.value })}
          >
            {aims.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <div className="foodFields">
          {field("weight", "Current weight (" + d.unit + ")", 9999)}
          {field("target", "Target weight (" + d.unit + ")", 9999)}
        </div>
        <small>
          Changing your current weight saves a weigh-in for today. Target weight
          is shared with Progress.
        </small>
        <label>
          Preferred pace (optional)
          <input
            value={p.rate}
            maxLength={60}
            onChange={(e) => update({ ...p, rate: e.target.value })}
            placeholder="Your own weekly goal"
          />
        </label>
        <small>
          Your goal and pace are for reference. They never automatically change
          your calories.
        </small>
      </section>
      <section className="panel foodCard">
        <h2>Maintenance estimate</h2>
        <p>
          Optional starting point for weight maintenance. For adults 19 and
          older who are not pregnant or breastfeeding.
        </p>
        <div className="foodFields">
          {field("age", "Age (years)", 120)}
          {field("height", "Height (cm)", 300)}
        </div>
        <label>
          Equation
          <select
            aria-label="Equation"
            value={p.equation}
            onChange={(e) =>
              update({ ...p, equation: e.target.value as Profile["equation"] })
            }
          >
            <option value="">Select equation</option>
            <option>Female</option>
            <option>Male</option>
          </select>
        </label>
        <label>
          Activity level
          <select
            aria-label="Activity level"
            value={p.activity}
            onChange={(e) => update({ ...p, activity: +e.target.value })}
          >
            {activities.map((v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="foodCheck">
          <input
            type="checkbox"
            checked={eligible}
            onChange={(e) => agree(e.target.checked)}
          />
          The adult estimate applies to me
        </label>
        {eligible && estimate ? (
          <>
            <h3>{fmt(estimate.kcal)} kcal / day</h3>
            <small>
              Example split · 25% protein, 45% carbs, 30% fat. Adjust any target
              above.
            </small>
            <button
              type="button"
              className="secondary wide"
              onClick={() => {
                set({
                  ...fields,
                  kcal: String(estimate.kcal),
                  protein: String(estimate.protein),
                  carbs: String(estimate.carbs),
                  fat: String(estimate.fat),
                });
                window.scrollTo(0, 0);
              }}
            >
              Use estimate
            </button>
          </>
        ) : (
          <small>
            Enter age, height, current weight and equation to preview a
            supported estimate.
          </small>
        )}
        <small>
          Based on the{" "}
          <a
            href="https://www.ncbi.nlm.nih.gov/books/NBK591021/"
            target="_blank"
            rel="noreferrer"
          >
            2023 Dietary Reference Intakes for Energy
          </a>
          . Individual needs vary.
        </small>
      </section>
      <button className="primary wide">Save nutrition goals</button>
    </form>
  );
}

export function NutritionReview({ d, today }: { d: Data; today: string }) {
  const [week, move] = useState(monday(today)),
    [selected, pick] = useState(today);
  const n = d.nutrition ?? emptyNutrition(),
    unit = profile(n, today).fluid;
  const days = Array.from({ length: 7 }, (_, i) => daily(n, shift(week, i)));
  const logged = days.filter((x) => x.entries.length);
  const protein = logged.filter((x) => x.protein !== null);
  const trained = new Set(d.history.map(loggedDay));
  const lift = logged.filter((x) => trained.has(x.day)),
    off = logged.filter((x) => !trained.has(x.day));
  const average = (list: number[]) =>
    list.length ? fmt(list.reduce((a, b) => a + b, 0) / list.length) : "—";
  const countDays = (count: number) => count + (count === 1 ? " day" : " days");
  const calories = (list: typeof days) => average(list.map((x) => x.kcal));
  const high = Math.max(
    1,
    ...days.map((x) => Math.max(x.kcal, x.goal.kcal ?? 0)),
  );
  const picked = days.find((x) => x.day === selected) ?? days[0];
  const complete = logged.filter((x) => nutrients.every((k) => x[k] !== null));
  const macros = nutrients.map(
    (k) => complete.reduce((a, b) => a + b[k]!, 0) * (k === "fat" ? 9 : 4),
  );
  const total = macros.reduce((a, b) => a + b, 0);
  const targets = logged.filter((x) => x.goal.kcal);
  const consistent = targets.filter(
    (x) => Math.abs(x.kcal - x.goal.kcal!) <= x.goal.kcal! * 0.1,
  );
  const water = days.filter((x) => x.drinks.length);
  const weight = (day: string) =>
    d.tracking.weights[day]
      ? fmt(inUnit(d.tracking.weights[day], d.unit))
      : "—";
  function go(n: number) {
    const next = shift(week, n);
    move(next);
    pick(next > today ? today : next);
  }
  return (
    <section className="panel foodCard">
      <div className="foodRow">
        <button
          className="icon"
          aria-label="Earlier nutrition week"
          onClick={() => go(-7)}
        >
          <ChevronLeft />
        </button>
        <div className="foodCenter">
          <h3>Weekly nutrition</h3>
          <small>
            {shortDate(week)} – {shortDate(shift(week, 6))}
          </small>
        </div>
        <button
          className="icon"
          aria-label="Later nutrition week"
          disabled={week >= monday(today)}
          onClick={() => go(7)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="foodFigures">
        {[
          [calories(logged), "Avg kcal"],
          [average(protein.map((x) => x.protein!)), "Avg protein · g"],
          [fmt(logged.reduce((a, x) => a + x.kcal, 0)), "Total kcal"],
          [
            average(water.map((x) => waterAmount(x.ml, unit))),
            "Avg water · " + unit,
          ],
        ].map(([v, label]) => (
          <div key={label}>
            <b>{v}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <small>
        {countDays(logged.length)} with food · {protein.length} with known
        protein · {water.length} with water
      </small>
      <div className="foodChart">
        {days.map((x, i) => (
          <button
            key={x.day}
            aria-label={"Nutrition " + x.day}
            aria-pressed={x.day === picked.day}
            onClick={() => pick(x.day)}
            disabled={x.day > today}
          >
            <div>
              <span style={{ height: (100 * x.kcal) / high + "%" }} />
              {x.goal.kcal && (
                <i style={{ bottom: (100 * x.goal.kcal) / high + "%" }} />
              )}
            </div>
            {"MTWTFSS"[i]}
            <small>{weight(x.day)}</small>
          </button>
        ))}
      </div>
      <small>
        Bars · kcal &nbsp; Line · target &nbsp; Below · weight ({d.unit})
      </small>
      <p>
        {shortDate(picked.day)} ·{" "}
        {picked.entries.length ? fmt(picked.kcal) + " kcal" : "No meal logged"}{" "}
        ·{" "}
        {d.tracking.weights[picked.day]
          ? weight(picked.day) + " " + d.unit
          : "No weigh-in"}
      </p>
      <h3>Macro split</h3>
      {total > 0 ? (
        <>
          <div className="macroSplit">
            {macros.map((x, i) => (
              <span key={i} style={{ width: (100 * x) / total + "%" }} />
            ))}
          </div>
          <div className="foodRow">
            {nutrients.map((k, i) => (
              <small key={k}>
                {macroLabels[k]} {Math.round((100 * macros[i]) / total)}%
              </small>
            ))}
          </div>
          <small>
            Estimated share of energy across {countDays(complete.length)} with
            all macros known.
          </small>
        </>
      ) : (
        <small>Log a day with complete macros to see the split.</small>
      )}
      <h3 className="foodGap">Consistency</h3>
      <p>
        {targets.length
          ? consistent.length +
            " of " +
            targets.length +
            " logged days within 10% of your calorie target."
          : "Set a calorie target to track consistency."}
      </p>
      <div className="foodFigures">
        {[lift, off].map((list, i) => (
          <div key={i}>
            <small>
              {i ? "No workout" : "Training"} · {countDays(list.length)}
            </small>
            <strong>{calories(list)} kcal</strong>
            <small>
              {average(
                list.flatMap((x) => (x.protein === null ? [] : [x.protein])),
              )}{" "}
              g protein
            </small>
          </div>
        ))}
      </div>
      <small>
        Averages use logged days only. Missing values are excluded. Partial days
        can lower averages.
      </small>
    </section>
  );
}
export function ProgressFood(props: { d: Data; today: string }) {
  const [open, set] = useState(false);
  return (
    <div className="food">
      <button
        className="secondary wide"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        <ChartNoAxesColumn />
        Nutrition trends
      </button>
      {open && <NutritionReview {...props} />}
    </div>
  );
}
