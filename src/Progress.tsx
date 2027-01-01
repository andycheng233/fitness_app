import { ProgressFood } from "./NutritionProgress";
import { Insights } from "./Insights";
import { useState } from "react";
import {
  Flame,
  Scale,
  Target,
  Trophy,
  Moon,
  Check,
  Plus,
  TrendingUp,
} from "lucide-react";
import { clock, records, type Data, type Unit } from "./model";
import {
  consistency,
  toggleRest,
  fmt,
  inUnit,
  loggedDay,
  performances,
  shift,
  shortDate,
  totals,
  weightPoints,
  type Tracking,
} from "./stats";
import "./progress.css";

type Props = {
  d: Data;
  today: string;
  save: (t: Tracking) => void;
  add: () => void;
};
export function WeighIn({
  d,
  today,
  save,
}: {
  d: Data;
  today: string;
  save: (t: Tracking) => void;
}) {
  const [date, choose] = useState(today);
  const t = d.tracking;
  const existing = t.weights[date];
  const [input, enter] = useState(existing ? String(existing.value) : "");
  const [u, unit] = useState<Unit>(existing?.unit ?? d.unit);
  const value = Number(input.replace(",", "."));
  const [confirm, ask] = useState(false);
  function setDate(s: string) {
    choose(s);
    ask(false);
    const m = t.weights[s];
    enter(m ? String(m.value) : "");
    unit(m?.unit ?? d.unit);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value > 0 && date && date <= today)
          save({ ...t, weights: { ...t.weights, [date]: { value, unit: u } } });
      }}
    >
      <label>
        Date
        <input
          type="date"
          required
          min="1900-01-01"
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <div className="weightFields">
        <label>
          Body weight
          <input
            placeholder="0.0"
            inputMode="decimal"
            required
            maxLength={7}
            value={input}
            onChange={(e) => {
              if (/^\d{0,4}([,.]\d{0,2})?$/.test(e.target.value))
                enter(e.target.value);
            }}
          />
        </label>
        <label>
          Unit
          <select value={u} onChange={(e) => unit(e.target.value as Unit)}>
            <option>lb</option>
            <option>kg</option>
          </select>
        </label>
      </div>
      <small>
        {existing
          ? "This updates the reading for this date."
          : "One reading per day. You can edit it by choosing this date again."}
      </small>
      <button
        className="primary wide"
        disabled={!(value > 0) || !date || date > today}
      >
        {existing ? "Update weight" : "Save weight"}
      </button>
      {existing && (
        <button
          type="button"
          className="danger wide"
          onClick={() => {
            if (!confirm) return ask(true);
            const weights = { ...t.weights };
            delete weights[date];
            save({ ...t, weights });
          }}
        >
          {confirm ? "Confirm removal" : "Remove reading"}
        </button>
      )}
    </form>
  );
}
export function Goals({ d, today, save }: Omit<Props, "add">) {
  const t = d.tracking,
    c = consistency(d, today);
  const [name, setName] = useState(t.name ?? "");
  const [goal, pick] = useState(c.goal);
  const [target, change] = useState(
    t.target ? String(inUnit(t.target, d.unit)) : "",
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const updated = {
          ...t,
          name: name.trim(),
          goals: { ...t.goals, [c.week]: goal },
        };
        if (target) updated.target = { value: +target, unit: d.unit };
        else delete updated.target;
        save(updated);
      }}
    >
      <label>
        Display name
        <input
          placeholder="Optional"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Workouts per week
        <select value={goal} onChange={(e) => pick(+e.target.value)}>
          {Array.from({ length: 7 }, (_, i) => (
            <option key={i}>{i + 1}</option>
          ))}
        </select>
      </label>
      <small>
        Applies from Monday, {shortDate(c.week)}. Previous weeks keep their
        targets.
      </small>
      <label>
        Goal weight ({d.unit})
        <input
          type="number"
          inputMode="decimal"
          min="0.01"
          max="9999"
          step="0.01"
          placeholder="Optional"
          value={target}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <button className="primary wide">Save goals</button>
    </form>
  );
}
export function QuickStats({
  d,
  today,
  save,
  add,
  open,
}: { open: () => void } & Props) {
  const c = consistency(d, today),
    rest = d.tracking.rests[today];
  const points = weightPoints(d.tracking, d.unit),
    w = points.at(-1);
  const latest = d.history[0];
  const pr = latest && records(latest, d.history.slice(1));
  return (
    <>
      <div className="quick">
        <button onClick={open}>
          <Flame />
          <span>
            <strong>
              {c.daily} day{c.daily === 1 ? "" : "s"}
            </strong>
            <small>
              {c.daily > 0 && c.restDays.has(today) && !c.days.has(today)
                ? "Streak held"
                : "Daily streak"}
            </small>
          </span>
        </button>
        <button onClick={add}>
          <Scale />
          <span>
            <strong>{w ? fmt(w.value) + " " + d.unit : "Weigh in"}</strong>
            <small>
              {w
                ? points.length > 1
                  ? fmt(w.value - points.at(-2)!.value).replace(
                      /^(?=[1-9]|0\.)/,
                      "+",
                    ) +
                    " " +
                    d.unit +
                    " change"
                  : "Last reading"
                : "Log weight"}
            </small>
          </span>
        </button>
        <button
          disabled={!!c.counts[today]}
          onClick={() => save(toggleRest(d.tracking, today))}
        >
          {rest || c.counts[today] ? <Check /> : <Moon />}
          <span>
            <strong>
              {c.counts[today] ? "Trained" : rest ? "Rest logged" : "Rest day"}
            </strong>
            <small>
              {c.counts[today] ? "Checked in" : rest ? "Undo rest" : "Check in"}
            </small>
          </span>
        </button>
      </div>
      {pr?.length > 0 && (
        <button className="recordLine" onClick={open}>
          <Trophy size={16} />
          Last workout · Best load on {pr.join(", ")}
        </button>
      )}
    </>
  );
}

type Point = { day: string; value: number };
function Graph({
  points,
  format,
  label,
}: {
  points: Point[];
  format: (n: number) => string;
  label: string;
}) {
  const [index, select] = useState<number | null>(null);
  if (!points.length)
    return <div className="noPoints">No readings in this period.</div>;
  const i = Math.min(index ?? points.length - 1, points.length - 1);
  const vals = points.map((p) => p.value),
    lo = Math.min(...vals),
    hi = Math.max(...vals);
  const start = Date.parse(points[0].day),
    span = Date.parse(points.at(-1)!.day) - start;
  const x = (n: number) =>
    span
      ? 8 + (284 * (Date.parse(points[n].day) - start)) / span
      : points.length > 1
        ? 8 + (284 * n) / (points.length - 1)
        : 150;
  const y = (n: number) =>
    hi === lo ? 49 : 87 - (76 * (points[n].value - lo)) / (hi - lo);
  const path = points
    .map((_, n) => (n ? "L" : "M") + x(n) + " " + y(n))
    .join(" ");
  return (
    <div className="graph">
      <div>
        <strong>{format(vals[i])}</strong>
        <small>
          {shortDate(points[i].day)}, {points[i].day.slice(0, 4)}
        </small>
      </div>
      <svg
        viewBox="0 0 300 100"
        role="img"
        aria-label={label + " trend"}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect(),
            pos = ((e.clientX - rect.left) * 300) / rect.width;
          select(
            points.reduce(
              (k, _, j) =>
                Math.abs(x(j) - pos) < Math.abs(x(k) - pos) ? j : k,
              0,
            ),
          );
        }}
      >
        {[12, 50, 88].map((a) => (
          <path
            key={a}
            d={"M0 " + a + "H300"}
            stroke="#363b3e"
            strokeDasharray="3 4"
          />
        ))}
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="2.5"
        />
        {points.length <= 40 &&
          points.map((_, i) => (
            <circle key={i} cx={x(i)} cy={y(i)} fill="currentColor" r="2.8" />
          ))}
        <circle
          cx={x(i)}
          cy={y(i)}
          r="5"
          fill="#191c1c"
          stroke="currentColor"
          strokeWidth="2.5"
        />
      </svg>
      {points.length > 1 ? (
        <div>
          <small>{shortDate(points[0].day)}</small>
          <input
            aria-label={"Explore " + label}
            aria-valuetext={shortDate(points[i].day) + " " + format(vals[i])}
            type="range"
            min={0}
            max={points.length - 1}
            value={i}
            onChange={(e) => select(+e.target.value)}
          />
          <small>{shortDate(points.at(-1)!.day)}</small>
        </div>
      ) : (
        <small>One entry so far. A trend appears after the next.</small>
      )}
    </div>
  );
}
const metrics = {
  load: "Best load",
  estimate: "Estimated 1RM",
  reps: "Most reps",
  volume: "Volume",
  assist: "Least assistance",
  distance: "Distance",
  duration: "Duration",
  pace: "Pace",
};
type Metric = keyof typeof metrics;
const choices: Record<string, Metric[]> = {
  lift: ["load", "estimate", "volume", "reps"],
  body: ["reps"],
  assist: ["assist", "reps"],
  time: ["duration"],
  distance: ["distance", "pace", "duration"],
};
const spans = [
  ["7D", 7],
  ["1M", 30],
  ["3M", 90],
  ["1Y", 365],
  ["All", 0],
] as const;
export function Progress({
  save,
  train,
  d,
  today,
  add,
  goals,
}: {
  d: Data;
  today: string;
  add: () => void;
  goals: () => void;
  train: () => void;
  save: (t: Tracking) => void;
}) {
  const [range, setRange] = useState<number>(30),
    [selected, pick] = useState(""),
    [metric, show] = useState<Metric>("load");
  const [day, highlight] = useState(today);
  const [avg, smooth] = useState(false);
  const from = range ? shift(today, 1 - range) : "0000-01-01";
  const c = consistency(d, today),
    t = d.tracking,
    u = d.unit;
  const weights = weightPoints(t, u),
    current = weights.at(-1),
    first = weights[0];
  const history = d.history.filter((h) => loggedDay(h) >= from),
    stats = totals(history, u);
  const exercises = [
    ...new Map(
      d.history.flatMap((h) => h.blocks).map((b) => [b.name, b]),
    ).values(),
  ];
  const ex = exercises.find((x) => x.name === selected) ?? exercises[0];
  const available = ex ? choices[ex.mode] : [];
  const key = available.includes(metric) ? metric : available[0];
  const perf = ex ? performances(history, ex.name, ex.mode, u) : [];
  const points = perf.flatMap((p) =>
    p[key] === null ? [] : [{ day: p.day, value: p[key] }],
  );
  const dist = u === "lb" ? "mi" : "km";
  const format = (v: number) =>
    key === "duration"
      ? clock(v)
      : key === "pace"
        ? clock(Math.round(v)) + " /" + dist
        : fmt(v) +
          " " +
          (key === "reps" ? "reps" : key === "distance" ? dist : u);
  const best = points.length
    ? (key === "assist" || key === "pace" ? Math.min : Math.max)(
        ...points.map((p) => p.value),
      )
    : null;
  const levels = [1, 10, 50, 100],
    next = levels.find((n) => n > d.history.length);
  const last7 = shift(today, -6);
  const training = totals(
    d.history.filter((h) => loggedDay(h) >= c.week),
    u,
  );
  return (
    <div className="progress">
      <div className="heading">
        <h1>Progress</h1>
        <button className="link" onClick={goals}>
          <Target size={18} />
          Edit goals
        </button>
      </div>
      <div className="score">
        <div>
          <Flame />
          <strong>{c.daily}</strong>
          <small>Day streak</small>
        </div>
        <div>
          <TrendingUp />
          <strong>{c.weekly}</strong>
          <small>Week streak</small>
        </div>
        <div>
          <Target />
          <strong>
            {c.done} / {c.goal}
          </strong>
          <small>This week</small>
        </div>
      </div>
      <Insights d={d} today={today} train={train} />
      <ProgressFood d={d} today={today} />
      <div className="ranges">
        {spans.map(([label, n]) => (
          <button
            key={n}
            aria-pressed={range === n}
            onClick={() => setRange(n)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="cards">
        <section>
          <header>
            <h3>Body weight</h3>
            <button className="link" onClick={add}>
              <Plus size={16} />
              Weigh in
            </button>
          </header>
          {current ? (
            <>
              <div className="segments">
                {["Readings", "7-day average"].map((l, i) => (
                  <button
                    key={l}
                    aria-pressed={avg === !!i}
                    onClick={() => smooth(!!i)}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <Graph
                key={"w" + range + avg}
                points={weights
                  .filter((x) => x.day >= from)
                  .map((x) => ({ ...x, value: avg ? x.average : x.value }))}
                format={(v) => fmt(v) + " " + u}
                label="body weight"
              />
              <div className="figures">
                <span>
                  Start
                  <b>
                    {fmt(first.value)} {u}
                  </b>
                </span>
                <span>
                  Last 7 days
                  <b>
                    {current.day >= last7
                      ? fmt(current.average) + " " + u
                      : "—"}
                  </b>
                </span>
                <span>
                  Goal
                  <b>{t.target ? fmt(inUnit(t.target, u)) + " " + u : "—"}</b>
                </span>
              </div>
              <details>
                <summary>Reading history</summary>
                {weights
                  .slice()
                  .reverse()
                  .map((p) => (
                    <div className="spread" key={p.day}>
                      <span>{p.day}</span>
                      {fmt(p.value)} {u}
                    </div>
                  ))}
                <small>
                  Choose the date in Weigh in to edit or remove a reading.
                </small>
              </details>
            </>
          ) : (
            <div className="prompt">
              <Scale />
              <h3>Track your first reading</h3>
              <small>See your trend and seven-day average as you log.</small>
              <button className="secondary" onClick={add}>
                Log weight
              </button>
            </div>
          )}
        </section>
        <section>
          <header>
            <h3>Exercise trends</h3>
            <TrendingUp size={19} />
          </header>
          {ex ? (
            <>
              <div className="pickers">
                <select
                  aria-label="Exercise"
                  value={ex.name}
                  onChange={(e) => {
                    pick(e.target.value);
                    show("load");
                  }}
                >
                  {exercises.map((x) => (
                    <option key={x.name}>{x.name}</option>
                  ))}
                </select>
                <select
                  aria-label="Metric"
                  value={key}
                  onChange={(e) => show(e.target.value as Metric)}
                >
                  {available.map((m) => (
                    <option key={m} value={m}>
                      {metrics[m]}
                    </option>
                  ))}
                </select>
              </div>
              <Graph
                key={ex.name + key + range}
                points={points}
                format={format}
                label={metrics[key]}
              />
              {best !== null && (
                <div className="figures">
                  <span>
                    Period best<b>{format(best)}</b>
                  </span>
                  <span>
                    Sessions<b>{perf.length}</b>
                  </span>
                  {key === "load" && (
                    <span>
                      Reps at best
                      <b>
                        {Math.max(
                          ...perf
                            .filter((p) => p.load === best)
                            .map((p) => p.atLoad),
                        )}
                      </b>
                    </span>
                  )}
                </div>
              )}
              <small>
                {key === "estimate"
                  ? "Epley estimate from sets of 2–10 reps. Singles use actual load. "
                  : ""}
                Warm-ups excluded.
              </small>
            </>
          ) : (
            <div className="prompt">
              <TrendingUp />
              <h3>Build a training history</h3>
              <small>
                Finish a workout to compare sets, pace or duration here.
              </small>
            </div>
          )}
        </section>
        <section>
          <header>
            <h3>Training summary</h3>
            <small>{range ? range + " days" : "All time"}</small>
          </header>
          <div className="figures">
            <span>
              Workouts<b>{history.length}</b>
            </span>
            <span>
              Total time<b>{clock(stats.duration)}</b>
            </span>
            <span>
              Average
              <b>
                {history.length ? clock(stats.duration / history.length) : "—"}
              </b>
            </span>
          </div>
          <div className="spread">
            <span>Volume</span>
            {fmt(stats.volume)} {u}
          </div>
          <div className="spread">
            <span>Volume this week</span>
            {fmt(training.volume)} {u}
          </div>
          {stats.top && (
            <div className="spread">
              <span>Most frequent</span>
              {stats.top[0]} · {stats.top[1]}
            </div>
          )}
          <small>Volume uses load × reps for weighted working sets.</small>
          {stats.sets > 0 && (
            <>
              <h4>Working sets by group</h4>
              {stats.groups.map(([group, n]) => (
                <div className="bar" key={group}>
                  {group}
                  <i>
                    <b style={{ width: (100 * n) / stats.sets + "%" }} />
                  </i>
                  {n}
                </div>
              ))}
            </>
          )}
        </section>
        <section>
          <header>
            <h3>Consistency</h3>
            <small>Last 12 weeks</small>
          </header>
          <div className="heat">
            {Array.from({ length: 84 }, (_, i) => {
              const k = shift(c.week, i - 77),
                n = c.counts[k] ?? 0;
              return (
                <button
                  key={k}
                  aria-label={
                    k +
                    " · " +
                    n +
                    " workouts" +
                    (t.rests[k]
                      ? " · Rest logged"
                      : c.restDays.has(k)
                        ? " · Planned rest"
                        : "")
                  }
                  title={k}
                  disabled={k > today}
                  aria-pressed={k === day}
                  data-status={
                    n > 1
                      ? "multi"
                      : n
                        ? "trained"
                        : c.days.has(k)
                          ? "logged"
                          : c.restDays.has(k)
                            ? "rest"
                            : "empty"
                  }
                  onClick={() => highlight(k)}
                />
              );
            })}
          </div>
          <small>
            {shortDate(day)} · {c.counts[day] ?? 0} workout
            {c.counts[day] === 1 ? "" : "s"}
            {t.rests[day]
              ? " · Rest logged"
              : c.restDays.has(day)
                ? " · Planned rest"
                : ""}
            {t.weights[day] ? " · Weigh-in" : ""}
            {Object.values(d.nutrition?.entries ?? {}).some(
              (e) => e.day === day,
            )
              ? " · Food"
              : ""}
          </small>
          {day <= today && !c.counts[day] && (
            <button className="link" onClick={() => save(toggleRest(t, day))}>
              <Moon size={16} />
              {t.rests[day] ? "Undo rest" : "Log rest"} · {shortDate(day)}
            </button>
          )}
          <div className="legend">
            <span>Check-in</span>
            <span>Workout</span>
            <span>Planned rest</span>
            <span>2+ workouts</span>
          </div>
          <small>
            Planned rest holds your streak automatically. A workout, meal,
            weigh-in or rest check-in adds one day, at most once per date. Only
            completed workouts count toward weekly goals.
          </small>
          <h4>Milestones · all time</h4>
          <div className="badges">
            {levels.map((n) => (
              <span key={n} className={d.history.length >= n ? "earned" : ""}>
                <Trophy size={16} />
                {n}
              </span>
            ))}
          </div>
          <small>
            {next
              ? next -
                d.history.length +
                " more to reach " +
                next +
                " workout" +
                (next === 1 ? "" : "s")
              : "100 workouts completed!"}
          </small>
          <div className="spread">
            <span>Seven-day streak</span>
            {c.earnedSeven() ? "Earned" : "In progress"}
          </div>
          <div className="spread">
            <span>First lifting record</span>
            {d.history.some((h) =>
              h.blocks.some(
                (b) =>
                  b.mode === "lift" &&
                  b.sets.some((r) => r.done && !r.warm && +r.a > 0),
              ),
            )
              ? "Earned"
              : "In progress"}
          </div>
        </section>
      </div>
    </div>
  );
}
