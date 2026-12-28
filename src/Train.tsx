import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  RefreshCw,
  SlidersHorizontal,
  Check,
  Plus,
} from "lucide-react";
import {
  catalog,
  id,
  modes,
  timed,
  type Routine,
  type Data,
  type Exercise,
} from "./model";
import { consistency, monday, shift, shortDate } from "./stats";
import {
  days,
  goals,
  gear,
  intensity,
  muscles,
  splits,
  focuses,
  type CheckIn,
  type Move,
  type Prefs,
  type Program,
  type Slot,
} from "./planTypes";
import {
  allowed,
  asRoutine,
  chooseLocation,
  defaultPrefs,
  done,
  estimate,
  find,
  fixed,
  goalMove,
  issue,
  movesFor,
  muscle,
  needsEase,
  nextOpen,
  parseRequest,
  reducedGoal,
  requires,
  schedule,
  splitFor,
  warmup,
  weekday,
} from "./planning";
import "./training.css";
export type Entry = "plan" | "generate" | "session" | "setup";
type Props = {
  d: Data;
  today: string;
  commit: (patch: Partial<Data>) => void;
  start: (r: Routine) => void;
  entry: Entry;
  children: ReactNode;
};
const toggle = (a: string[], v: string) =>
  a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
const scroll = () => window.scrollTo(0, 0);
const sequence = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
function Chips({
  values,
  active,
  on,
  compact = false,
}: {
  values: string[];
  active: string[];
  on: (v: string) => void;
  compact?: boolean;
}) {
  return (
    <div className={"choices" + (compact ? " compact" : "")}>
      {values.map((v) => (
        <button key={v} aria-pressed={active.includes(v)} onClick={() => on(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
function Select({
  label,
  values,
  value,
  on,
}: {
  label: string;
  values: (number | string)[];
  value: number | string;
  on: (s: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => on(e.target.value)}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
const durations = [
  10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 150, 180,
];
function Minutes({
  value,
  on,
  label = "Minutes",
}: {
  value: number;
  on: (n: number) => void;
  label?: string;
}) {
  return (
    <Select
      label={label}
      values={[...new Set([...durations, value])].sort((a, b) => a - b)}
      value={value}
      on={(v) => on(+v)}
    />
  );
}
function Equipment({
  value,
  on,
}: {
  value: string[];
  on: (a: string[]) => void;
}) {
  return (
    <>
      <div className="trainRow">
        <h3>Equipment</h3>
        <button className="link" onClick={() => on([])}>
          Bodyweight only
        </button>
      </div>
      <small>Bodyweight moves are always available.</small>
      <Chips values={gear} active={value} on={(k) => on(toggle(value, k))} />
    </>
  );
}
function Library({
  d,
  p,
  set,
}: {
  d: Data;
  p: Prefs;
  set: (patch: Partial<Prefs>) => void;
}) {
  const [q, search] = useState(""),
    [filter, change] = useState("All");
  const list = [...d.library, ...catalog];
  return (
    <>
      <input
        aria-label="Find a movement"
        placeholder="Find a movement"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <Select
        label="Filter library"
        values={[
          "All",
          "Available",
          "Favorites",
          "Excluded",
          ...new Set(list.map((e) => e.group)),
        ]}
        value={filter}
        on={change}
      />
      <div className="movementList">
        {list
          .filter(
            (e) =>
              e.name.toLowerCase().includes(q.trim().toLowerCase()) &&
              (filter === "All" ||
                filter === e.group ||
                (filter === "Available" && allowed(e, p)) ||
                (filter === "Favorites" && p.favorites.includes(e.name)) ||
                (filter === "Excluded" && p.avoid.includes(e.name))),
          )
          .map((e) => (
            <div key={e.name}>
              <strong>{e.name}</strong>
              <small>
                {muscle(e) || e.group} ·{" "}
                {requires(e).join(" + ") || modes[e.mode]}
              </small>
              <div className="choices compact">
                {["Favorite", "Exclude"].map((v, i) => (
                  <button
                    key={v}
                    aria-label={v + " " + e.name}
                    aria-pressed={(i ? p.avoid : p.favorites).includes(e.name)}
                    onClick={() =>
                      set(
                        i
                          ? {
                              avoid: toggle(p.avoid, e.name),
                              favorites: p.favorites.filter(
                                (n) => n !== e.name,
                              ),
                            }
                          : {
                              favorites: toggle(p.favorites, e.name),
                              avoid: p.avoid.filter((n) => n !== e.name),
                            },
                      )
                    }
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          ))}
      </div>
    </>
  );
}
function Preferences({
  d,
  p,
  set,
  step,
  go,
  preview,
}: {
  d: Data;
  p: Prefs;
  set: (patch: Partial<Prefs>) => void;
  step: number;
  go: (n: number) => void;
  preview: () => void;
}) {
  const [parsed, show] = useState(false);
  const err = issue(p);
  return (
    <div className="panel trainCard">
      <div className="kicker">Training profile · {step} / 3</div>
      <h2>
        {
          [
            "What are you training for?",
            "When can you train?",
            "How do you train?",
          ][step - 1]
        }
      </h2>
      {step === 1 && (
        <>
          <label>
            Describe your goal (optional)
            <textarea
              rows={3}
              value={p.request}
              onChange={(e) => {
                show(false);
                set({ request: e.target.value });
              }}
              placeholder="Get stronger twice a week, dumbbells only"
            />
          </label>
          <button
            className="secondary wide"
            disabled={!p.request.trim()}
            onClick={() => {
              set(parseRequest(p));
              show(true);
            }}
          >
            Fill from description
          </button>
          <small>
            {parsed ? "Review all three steps. " : ""}Recognizes common goals,
            days, minutes, gear and sports. Only the fields below and on the
            next steps guide your plan.
          </small>
          <h3>Goals</h3>
          <small>First choice gets priority. Tap again to remove.</small>
          <Chips
            values={goals}
            active={p.goals}
            on={(v) =>
              set({
                goals:
                  p.goals.length === 1 &&
                  p.goals[0] === "General fitness" &&
                  v !== "General fitness"
                    ? [v]
                    : toggle(p.goals, v),
              })
            }
          />
          {p.goals.length > 0 && (
            <Select
              label="Top priority"
              values={p.goals}
              value={p.goals[0]}
              on={(v) => set({ goals: [v, ...p.goals.filter((g) => g !== v)] })}
            />
          )}
          {p.goals.includes("Custom") && (
            <label>
              Custom activity
              <input
                maxLength={60}
                placeholder="Fencing"
                value={p.activity}
                onChange={(e) => set({ activity: e.target.value })}
              />
              <small>
                Unrecognized activities get a timed block. You can also link a
                saved routine later.
              </small>
            </label>
          )}
          {p.goals.includes("Endurance") && (
            <Select
              label="Cardio activity"
              values={[
                "Run",
                "Walk",
                "Cycling",
                "Swim",
                "Rowing",
                "Elliptical",
                "Treadmill",
                "Hike",
                "Jump Rope",
                "March in Place",
              ]}
              value={p.cardio}
              on={(cardio) => set({ cardio })}
            />
          )}
          {p.goals.includes("Endurance") &&
            find(p.cardio, []).mode === "distance" && (
              <label>
                Distance goal in km (optional)
                <input
                  type="number"
                  min="0"
                  max="1000"
                  step="0.1"
                  placeholder="5"
                  value={p.distanceKm || ""}
                  onChange={(e) =>
                    set({
                      distanceKm: Math.min(1000, Math.max(0, +e.target.value)),
                    })
                  }
                />
              </label>
            )}
          <h3>Priority muscles</h3>
          <Chips
            values={muscles}
            active={p.focus}
            on={(v) => set({ focus: toggle(p.focus, v) })}
          />
          <Select
            label="Experience"
            values={["Beginner", "Intermediate", "Advanced"]}
            value={p.level}
            on={(level) => set({ level })}
          />
        </>
      )}
      {step === 2 && (
        <>
          <div className="trainFields">
            <Select
              label="Days per week"
              value={p.count}
              values={sequence(7)}
              on={(v) => set({ count: +v })}
            />
            <Minutes value={p.minutes} on={(minutes) => set({ minutes })} />
          </div>
          <h3>Available days</h3>
          <Chips
            values={days}
            active={p.available}
            on={(v) => set({ available: toggle(p.available, v) })}
          />
          <h3>Fixed activities</h3>
          <small>
            These count toward your weekly goal, even on unavailable days. Enter
            an activity to reserve a day.
          </small>
          {days.map((day) => (
            <div className="dayFields" key={day}>
              <strong>{day}</strong>
              <input
                aria-label={day + " activity"}
                placeholder="Optional"
                value={p.events[day] || ""}
                maxLength={60}
                onChange={(e) =>
                  set({ events: { ...p.events, [day]: e.target.value } })
                }
              />
              <select
                aria-label={day + " minutes"}
                value={p.lengths[day] || ""}
                onChange={(e) => {
                  const lengths = { ...p.lengths };
                  if (e.target.value) lengths[day] = +e.target.value;
                  else delete lengths[day];
                  set({ lengths });
                }}
              >
                <option value="">Default</option>
                {durations.map((n) => (
                  <option key={n} value={n}>
                    {n} min
                  </option>
                ))}
              </select>
            </div>
          ))}
          <h3>Avoid leg training</h3>
          <Chips
            values={days}
            active={p.noLegs}
            on={(v) => set({ noLegs: toggle(p.noLegs, v) })}
          />
          <Select
            label="Plan length in weeks"
            values={[4, 6, 8, 12]}
            value={p.weeks}
            on={(v) => set({ weeks: +v })}
          />
        </>
      )}
      {step === 3 && (
        <>
          <Chips
            values={["Gym", "Home", "Travel"]}
            active={[p.location]}
            on={(v) => set(chooseLocation(v))}
          />
          <Equipment
            value={p.equipment}
            on={(equipment) => set({ equipment })}
          />
          <Select
            label="Training split"
            values={splits}
            value={p.split}
            on={(split) => set({ split })}
          />
          <div className="trainFields">
            <Select
              label="Effort"
              values={intensity}
              value={p.intensity}
              on={(intensity) => set({ intensity })}
            />
            <Select
              label={"Load step (" + p.unit + ")"}
              values={[0.5, 1, 1.25, 2, 2.5, 5, 10]}
              value={p.step}
              on={(v) => set({ step: +v })}
            />
          </div>
          <label>
            Limitations or reminders
            <textarea
              rows={2}
              value={p.limits}
              onChange={(e) => set({ limits: e.target.value })}
            />
            <small>
              Shown before training. Exclude individual movements below to keep
              them out of the plan.
            </small>
          </label>
          <details>
            <summary>
              Exercise library · {p.favorites.length} favorites ·{" "}
              {p.avoid.length} excluded
            </summary>
            <Library d={d} p={p} set={set} />
          </details>
        </>
      )}
      {err && <p className="warning">{err}</p>}
      <div className="trainRow">
        {step > 1 && (
          <button className="secondary" onClick={() => go(step - 1)}>
            Back
          </button>
        )}
        <button
          className="primary"
          disabled={(step === 1 && !p.goals.length) || (step === 3 && !!err)}
          onClick={() => (step === 3 ? preview() : go(step + 1))}
        >
          {step === 3 ? "Preview plan" : "Continue"}
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
const label = (s: Slot, p: Prefs) =>
  s.event ||
  s.title ||
  (s.focus === "Custom"
    ? p.activity
    : s.focus === "Cardio"
      ? p.cardio
      : s.focus);
export function TodayPlan({
  d,
  today,
  open,
}: {
  d: Data;
  today: string;
  open: (v: Entry) => void;
}) {
  const plan = d.plans?.[0],
    slot = plan?.slots.find((s) => s.day === today && !s.skipped);
  const next = plan?.slots.find(
    (s) => s.day > today && !s.skipped && !done(d, s),
  );
  const missed = plan?.slots.some(
    (s) => s.day < today && !s.skipped && !done(d, s),
  );
  return (
    <section className="training">
      <div className="panel trainCard launch">
        <div>
          <div className="kicker">
            <CalendarDays size={15} />{" "}
            {plan ? "Your plan" : "Personal training"}
          </div>
          <h2>
            {slot && plan
              ? (done(d, slot) ? "Completed · " : "Today · ") +
                label(slot, plan.p)
              : plan
                ? next
                  ? "Rest day"
                  : "Review your plan"
                : "Plan your week"}
          </h2>
          <small>
            {slot && plan
              ? slot.minutes + " min · " + (slot.intensity ?? plan.p.intensity)
              : next && plan
                ? "Next · " + shortDate(next.day) + " · " + label(next, plan.p)
                : "Choose your goals, time and equipment."}
          </small>
          {missed && <small>Missed a session? Move or skip it in Train.</small>}
        </div>
        <div className="launchActions">
          <button
            className="primary"
            onClick={() =>
              open(
                !plan ? "setup" : slot && !done(d, slot) ? "session" : "plan",
              )
            }
          >
            {!plan
              ? "Build my plan"
              : slot && !done(d, slot)
                ? "Review workout"
                : "View plan"}
          </button>
          <button className="secondary" onClick={() => open("generate")}>
            Generate workout
          </button>
        </div>
      </div>
    </section>
  );
}
function Calendar({
  d,
  today,
  plan,
  open,
  change,
  preview,
  anchor,
}: {
  anchor: string;
  d: Data;
  today: string;
  plan: Program;
  open: (s: Slot) => void;
  change: (plan: Program) => void;
  preview: boolean;
}) {
  const { p, slots } = plan;
  const [index, set] = useState(
    Math.max(
      0,
      Math.min(
        p.weeks - 1,
        Math.floor((Date.parse(anchor) - Date.parse(plan.start)) / 604800000),
      ),
    ),
  );
  const date = shift(plan.start, index * 7);
  const missed = slots.filter(
    (s) => s.day < today && !s.skipped && !done(d, s),
  );
  const shiftTo = nextOpen(plan, today);
  const adjust = (s: Slot, patch: Partial<Slot>) =>
    change({
      ...plan,
      slots: slots
        .map((a) => (a.id === s.id ? { ...a, ...patch } : a))
        .sort((a, b) => a.day.localeCompare(b.day)),
    });
  return (
    <>
      {missed.length > 0 && (
        <section className="panel trainCard">
          <div className="kicker">{missed.length} missed</div>
          <h3>
            {label(missed[0], p)} · {shortDate(missed[0].day)}
          </h3>
          <div className="trainRow">
            {shiftTo && (
              <button
                className="link"
                onClick={() => adjust(missed[0], { day: shiftTo })}
              >
                Move to {shortDate(shiftTo)}
              </button>
            )}
            <button
              className="secondary"
              onClick={() => adjust(missed[0], { skipped: true })}
            >
              Skip session
            </button>
          </div>
        </section>
      )}
      <section className="panel trainCard">
        <div className="kicker">
          {p.goals[0]} · {p.count} days / week
        </div>
        <div className="trainRow">
          <button
            aria-label="Previous week"
            className="icon"
            disabled={!index}
            onClick={() => set(index - 1)}
          >
            <ChevronLeft />
          </button>
          <div className="weekTitle">
            <h2>
              Week {index + 1} of {p.weeks}
            </h2>
            <small>
              {shortDate(date)} – {shortDate(shift(date, 6))}
            </small>
          </div>
          <button
            className="icon"
            aria-label="Next week"
            disabled={index + 1 >= p.weeks}
            onClick={() => set(index + 1)}
          >
            <ChevronRight />
          </button>
        </div>
        {sequence(7).map((i) => {
          const day = shift(date, i - 1),
            s =
              slots.find((s) => s.day === day && !s.skipped) ??
              slots.find((s) => s.day === day);
          const complete = s && done(d, s);
          const listed = s ? movesFor(d, p, s) : [];
          const warning =
            s && (!listed.length || estimate(s, listed, d) > s.minutes);
          const inner = (
            <>
              <div className="dayBadge">
                {weekday(day)}
                <b>{+day.slice(-2)}</b>
              </div>
              <div>
                {s ? label(s, p) : "Rest day"}
                {s && (
                  <small>
                    {s.skipped
                      ? "Skipped"
                      : complete
                        ? "Completed"
                        : warning
                          ? "Review available exercises and time"
                          : s.day < today
                            ? "Missed"
                            : s.minutes +
                              " min · " +
                              (s.event
                                ? "Fixed activity"
                                : listed.length + " exercises")}
                  </small>
                )}
              </div>
              {complete ? (
                <Check className="accent" />
              ) : s ? (
                <ChevronRight size={18} />
              ) : null}
            </>
          );
          return s ? (
            <button
              key={day}
              className={"scheduleDay" + (today === day ? " currentDay" : "")}
              disabled={!!complete || d.active?.slotId === s.id}
              onClick={() => open(s)}
            >
              {inner}
            </button>
          ) : (
            <div key={day} className="scheduleDay muted">
              {inner}
            </div>
          );
        })}
        <small>
          {splitFor(p)} strength split · {p.level} · {p.intensity}
        </small>
        {preview && (
          <p>
            Review or customize any workout before saving. A new plan starts
            today and sets this week’s goal to {p.count}. Previous workouts stay
            in History.
          </p>
        )}
      </section>
    </>
  );
}
const initialCheck: CheckIn = {
  energy: "Normal",
  sleep: "Fair",
  soreness: "Low",
  motivation: "Normal",
};
function SessionBuilder({
  d,
  today,
  plan,
  original,
  preview,
  save,
  start,
  back,
}: {
  d: Data;
  today: string;
  plan?: Program;
  original: Slot;
  preview: boolean;
  save: (s: Slot, p: Prefs, future: boolean) => void;
  start: (r: Routine) => void;
  back: () => void;
}) {
  const [s, update] = useState(original);
  const source = plan?.p ?? d.plans?.[0]?.p ?? defaultPrefs(d.unit, 3);
  const [p, set] = useState({
    ...source,
    ...(original.title && original.focus === "Cardio"
      ? { cardio: original.title }
      : {}),
    ...(original.title && original.focus === "Custom"
      ? { activity: original.title }
      : {}),
  });
  const [check, rate] = useState(initialCheck),
    [checked, mark] = useState(false),
    [dismiss, reset] = useState<string[]>([]);
  const [editing, edit] = useState(-1);
  const fatigue =
    d.history.slice(0, 2).length === 2 &&
    d.history
      .slice(0, 2)
      .every((h) =>
        h.blocks.some((b) => b.effort === "Failure" || b.effort === "Hard"),
      );
  const moves = movesFor(d, p, s);
  const routine = asRoutine(d, p, s, moves);
  const time = estimate(s, moves, d);
  const all = [...d.library, ...catalog].filter((e) => allowed(e, p, s));
  const change = (patch: Partial<Slot>) => {
    edit(-1);
    update({ ...s, moves: undefined, ...patch });
  };
  const modify = (i: number, m: Move) =>
    update({ ...s, moves: moves.map((a, j) => (i === j ? m : a)) });
  const unavailable =
    !!plan &&
    plan.slots.some(
      (x) => x.id !== original.id && x.day === s.day && !x.skipped,
    );
  const within =
    !plan ||
    (s.day >= plan.start && s.day < shift(plan.start, plan.p.weeks * 7));
  const invalid =
    unavailable ||
    !within ||
    !moves.length ||
    time > s.minutes ||
    moves.some((m) => !allowed(find(m.name, d.library), p, s));
  const custom = s.focus === "Custom" && !s.event && !s.routine;
  const easy = (s.intensity ?? p.intensity) === "Easy";
  const options = (e: Exercise) =>
    all
      .filter((a) => a.name === e.name || !moves.some((m) => m.name === a.name))
      .sort(
        (a, b) =>
          Number(muscle(b) === muscle(e)) - Number(muscle(a) === muscle(e)),
      );
  const startWorkout = () =>
    start({
      ...routine,
      ...(checked ? { checkIn: check } : {}),
      blocks: routine.blocks.map((b) =>
        dismiss.includes(b.name)
          ? {
              ...b,
              reason: "Enter your own target.",
              sets: b.sets.map((r) => ({ ...r, a: "", b: "" })),
            }
          : b,
      ),
    });
  return (
    <div className="training narrow">
      <button className="link" onClick={back}>
        <ArrowLeft size={17} />
        {preview ? "Preview" : "Train"}
      </button>
      <section className="panel trainCard">
        <div className="kicker">
          {plan ? shortDate(s.day) : "Generate workout"} · {s.minutes} min
        </div>
        <h2>{routine.name || "Custom session"}</h2>
        {p.limits && <p>{p.limits}</p>}
        {plan && (
          <details>
            <summary>Reschedule or skip</summary>
            <label>
              Workout date
              <input
                type="date"
                value={s.day}
                min={today}
                max={shift(plan.start, plan.p.weeks * 7 - 1)}
                onChange={(e) => {
                  if (e.target.value) update({ ...s, day: e.target.value });
                }}
              />
            </label>
            {unavailable && (
              <small>
                Another workout already uses this date. Choose a rest day.
              </small>
            )}
            {!within && <small>Choose a date inside this plan.</small>}
            <button
              className="link"
              disabled={!!s.skipped && unavailable}
              onClick={() =>
                save({ ...original, skipped: !original.skipped }, plan.p, false)
              }
            >
              {original.skipped ? "Restore session" : "Skip session"}
            </button>
          </details>
        )}
        <div className="trainFields">
          <Select
            label="Workout type"
            value={
              s.event ? "Fixed activity" : s.routine ? "Saved routine" : s.focus
            }
            values={[
              ...(s.event ? ["Fixed activity"] : []),
              ...focuses,
              ...(d.routines.length ? ["Saved routine"] : []),
            ]}
            on={(v) =>
              change({
                title: undefined,
                event: undefined,
                routine: v === "Saved routine" ? d.routines[0].id : undefined,
                focus: v,
              })
            }
          />
          <Minutes value={s.minutes} on={(minutes) => change({ minutes })} />
        </div>
        {s.routine && (
          <label>
            Routine
            <select
              value={s.routine}
              onChange={(e) =>
                change({ routine: e.target.value, title: undefined })
              }
            >
              {d.routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <small>
              Uses compatible working sets, with loads based on history.
            </small>
          </label>
        )}
        {(custom || s.event) && (
          <label>
            Activity
            <input
              value={s.event || p.activity}
              maxLength={60}
              onChange={(e) => {
                set({ ...p, activity: e.target.value });
                change({ title: undefined, event: undefined, focus: "Custom" });
              }}
            />
          </label>
        )}
        {s.focus === "Cardio" && (
          <Select
            label="Cardio activity"
            values={all
              .filter(
                (e) =>
                  e.mode === "distance" ||
                  ["March in Place", "Jump Rope", "Jog"].includes(e.name),
              )
              .map((e) => e.name)}
            value={p.cardio}
            on={(v) => {
              set({ ...p, cardio: v });
              change({ title: undefined });
            }}
          />
        )}
        <Chips
          values={intensity}
          active={[s.intensity ?? p.intensity]}
          on={(intensity) => change({ intensity })}
        />
        <details>
          <summary>
            <SlidersHorizontal size={17} /> Change equipment
          </summary>
          <Chips
            values={["Gym", "Home", "Travel"]}
            active={[]}
            on={(v) => change({ equipment: chooseLocation(v).equipment })}
          />
          <Equipment
            value={s.equipment ?? p.equipment}
            on={(equipment) => change({ equipment })}
          />
        </details>
        {!preview && fatigue && !easy && (
          <small className="warning">
            Both recent workouts included a hard or failed exercise. Use the
            readiness check to preview an easier session.
          </small>
        )}
        {!preview && (
          <details>
            <summary>Readiness check</summary>
            {(["energy", "sleep", "soreness", "motivation"] as const).map(
              (k) => (
                <div key={k}>
                  <small className="capitalize">{k}</small>
                  <Chips
                    values={
                      k === "sleep"
                        ? ["Poor", "Fair", "Good"]
                        : ["Low", "Normal", "High"]
                    }
                    active={[check[k]]}
                    on={(v) => {
                      rate({ ...check, [k]: v });
                      mark(true);
                    }}
                  />
                </div>
              ),
            )}
            {(needsEase(check) || fatigue) && !easy ? (
              <button
                className="secondary wide"
                onClick={() =>
                  change({
                    intensity: "Easy",
                    minutes: Math.max(10, Math.floor(s.minutes * 0.75)),
                  })
                }
              >
                Try a shorter, easier session
              </button>
            ) : (
              <small>
                {easy
                  ? "Easy session selected."
                  : "Keep the current session if it feels right."}
              </small>
            )}
          </details>
        )}
        {p.avoid.length > 0 && <small>Excluded · {p.avoid.join(", ")}</small>}
        <small>
          Changing the workout type, time, effort or equipment rebuilds the list
          below.
        </small>
      </section>
      <div className="trainRow">
        <h2>Workout preview</h2>
        {!s.event &&
          !s.routine &&
          !["Cardio", "Custom", "Mobility"].includes(s.focus) && (
            <button
              className="link"
              onClick={() => change({ seed: s.seed + 2 })}
            >
              <RefreshCw size={15} />
              Shuffle
            </button>
          )}
      </div>
      <small>
        About {time} min including {warmup(s)} min to warm up, transitions and
        rests. Times are estimates.
      </small>
      {routine.blocks.map((b, i) => {
        const m = moves[i],
          r = b.sets[0];
        return (
          <section className="panel trainCard" key={i}>
            <div className="trainRow">
              <div>
                <h3>{b.name}</h3>
                <small className="accent">
                  {m.n} × {b.target}
                  {r.a && !dismiss.includes(b.name)
                    ? " · " + r.a + " " + d.unit
                    : ""}
                </small>
              </div>
              <button
                className="link"
                onClick={() => edit(i === editing ? -1 : i)}
              >
                {editing === i ? "Done" : "Edit"}
              </button>
            </div>
            {editing === i ? (
              <>
                <Select
                  label="Swap exercise"
                  value={m.name}
                  values={options(b).map((e) => e.name)}
                  on={(n) => modify(i, goalMove(find(n, d.library), p, s))}
                />
                <Select
                  label="Sets"
                  values={sequence(10)}
                  value={m.n}
                  on={(n) => modify(i, { ...m, n: +n })}
                />
                {timed(b.mode) ? (
                  <Select
                    label="Seconds per set"
                    values={[
                      ...new Set([
                        15,
                        30,
                        45,
                        60,
                        90,
                        120,
                        180,
                        300,
                        600,
                        900,
                        1200,
                        1800,
                        2700,
                        3600,
                        m.seconds,
                      ]),
                    ].sort((a, b) => a - b)}
                    value={m.seconds}
                    on={(n) => modify(i, { ...m, seconds: +n })}
                  />
                ) : (
                  <div className="trainFields">
                    <Select
                      label="Min reps"
                      values={sequence(100)}
                      value={m.low}
                      on={(n) =>
                        modify(i, { ...m, low: +n, high: Math.max(+n, m.high) })
                      }
                    />
                    <Select
                      label="Max reps"
                      values={sequence(100).slice(m.low - 1)}
                      value={m.high}
                      on={(n) => modify(i, { ...m, high: +n })}
                    />
                  </div>
                )}
                <div className="trainRow">
                  {i > 0 && (
                    <button
                      className="link"
                      onClick={() => {
                        const list = moves.slice();
                        list.splice(i, 1);
                        list.splice(i - 1, 0, m);
                        update({ ...s, moves: list });
                        edit(i - 1);
                      }}
                    >
                      Move up
                    </button>
                  )}
                  <button
                    className="danger"
                    onClick={() =>
                      change({ moves: moves.filter((_, j) => i !== j) })
                    }
                  >
                    Remove
                  </button>
                  {plan && (
                    <button
                      className="danger"
                      onClick={() => {
                        set({
                          ...p,
                          avoid: [...p.avoid, b.name],
                          favorites: p.favorites.filter((n) => n !== b.name),
                        });
                        change({});
                      }}
                    >
                      Exclude from plan
                    </button>
                  )}
                </div>
              </>
            ) : (
              <small>{b.reason}</small>
            )}
            {!preview && (
              <button
                className="link subtle"
                onClick={() => reset(toggle(dismiss, b.name))}
              >
                {dismiss.includes(b.name)
                  ? "Restore targets"
                  : "Enter my own numbers"}
              </button>
            )}
          </section>
        );
      })}
      {!moves.length && (
        <p className="warning">
          No matching exercises. Check your equipment, activity and exclusions
          or add one below.
        </p>
      )}
      <label>
        Add a movement
        <select
          value=""
          onChange={(e) => {
            if (e.target.value)
              change({
                moves: [
                  ...moves,
                  goalMove(find(e.target.value, d.library), p, s),
                ],
              });
          }}
        >
          <option value="">Choose exercise</option>
          {all
            .filter((a) => !moves.some((m) => m.name === a.name))
            .map((e) => (
              <option key={e.name}>{e.name}</option>
            ))}
        </select>
      </label>
      {time > s.minutes && (
        <p className="warning">
          Over budget by {time - s.minutes} min. Remove a set or increase the
          session time.
        </p>
      )}
      {!preview && (
        <button
          className="primary wide"
          disabled={invalid || s.skipped}
          onClick={startWorkout}
        >
          Start workout
        </button>
      )}
      {plan && (
        <>
          <button
            className="secondary wide"
            disabled={invalid}
            onClick={() => save({ ...s, moves, skipped: false }, p, false)}
          >
            Save this session
          </button>
          {!s.event && (
            <button
              className="secondary wide"
              disabled={invalid}
              onClick={() => save({ ...s, moves, skipped: false }, p, true)}
            >
              Apply to future {original.focus} sessions
            </button>
          )}
          <small>
            {!preview && "Starting keeps changes local to this workout. "}Saving
            applies exclusions across the plan. Future edits affect matching
            sessions from this date onward.
          </small>
        </>
      )}
    </div>
  );
}
export function Train({ d, today, entry, commit, start, children }: Props) {
  const current = d.plans?.[0];
  const base = current?.p ?? defaultPrefs(d.unit, consistency(d, today).goal);
  const [p, update] = useState(base);
  const [draft, preview] = useState<Program>();
  const [step, setStep] = useState(entry === "setup" ? 1 : 0);
  const [anchor, focusDate] = useState(today);
  const [seed, shuffle] = useState(0);
  const [session, open] = useState<Slot | undefined>(() =>
    entry === "generate"
      ? {
          day: today,
          id: id(),
          focus: "Full body",
          minutes: base.minutes,
          seed: 0,
        }
      : entry === "session"
        ? current?.slots.find((s) => s.day === today && !s.skipped)
        : undefined,
  );
  const [quick, instant] = useState(entry === "generate");
  const plan = draft ?? current;
  const smaller = reducedGoal(d, today);
  function go(n: number) {
    setStep(n);
    scroll();
  }
  function save(program: Program, activate = false) {
    const goals = { ...d.tracking.goals, [monday(today)]: program.p.count };
    commit({
      plans: JSON.parse(
        JSON.stringify([
          program,
          ...(d.plans ?? []).filter((old) => old.id !== program.id),
        ]),
      ),
      ...(activate ? { tracking: { ...d.tracking, goals } } : {}),
    });
  }
  function change(program: Program) {
    if (draft) preview(program);
    else save(program);
  }
  function generate(n: number) {
    const generated = schedule(p, today, n);
    const logged = current?.slots.find((s) => s.day === today && done(d, s));
    if (logged)
      generated.slots = generated.slots.map((s) =>
        s.day === today ? logged : s,
      );
    focusDate(today);
    shuffle(n);
    preview(generated);
    go(0);
  }
  function back() {
    open(undefined);
    instant(false);
    scroll();
  }
  function select(s: Slot) {
    focusDate(s.day);
    open(s);
    scroll();
  }
  if (session)
    return (
      <SessionBuilder
        d={d}
        today={today}
        original={session}
        plan={quick ? undefined : plan}
        preview={!!draft}
        start={start}
        back={back}
        save={(s, settings, future) => {
          if (!plan) return;
          const prefs = {
            ...plan.p,
            avoid: settings.avoid,
            favorites: settings.favorites,
          };
          const saved = {
            ...s,
            ...(!s.event && ["Cardio", "Custom"].includes(s.focus)
              ? { title: label(s, settings) }
              : s.routine
                ? { title: d.routines.find((r) => r.id === s.routine)?.name }
                : {}),
          };
          const slots = plan.slots
            .map((a) => {
              if (a.id === s.id) return saved;
              if (done(d, a) || a.day < today || a.id === d.active?.slotId)
                return a;
              if (
                future &&
                a.day >= s.day &&
                a.focus === session.focus &&
                !a.event
              ) {
                const updated = {
                  ...saved,
                  id: a.id,
                  day: a.day,
                  skipped: a.skipped,
                };
                if (
                  updated.moves?.some(
                    (m) => !allowed(find(m.name, d.library), prefs, updated),
                  )
                )
                  updated.moves = undefined;
                return updated;
              }
              return a.moves?.some((m) => prefs.avoid.includes(m.name))
                ? { ...a, moves: undefined }
                : a;
            })
            .sort((a, b) => a.day.localeCompare(b.day));
          change({ ...plan, p: prefs, slots });
          focusDate(s.day);
          update(prefs);
          back();
        }}
      />
    );
  if (step)
    return (
      <div className="training narrow">
        <button
          className="link"
          onClick={() => {
            update(base);
            preview(undefined);
            go(0);
          }}
        >
          <ArrowLeft size={17} /> Cancel setup
        </button>
        <Preferences
          d={d}
          p={p}
          set={(patch) => update({ ...p, ...patch })}
          step={step}
          go={go}
          preview={() => generate(seed)}
        />
      </div>
    );
  const blocked = draft?.slots.some(
    (s) =>
      !s.skipped &&
      !done(d, s) &&
      (!movesFor(d, draft.p, s).length ||
        estimate(s, movesFor(d, draft.p, s), d) > s.minutes),
  );
  if (draft)
    return (
      <div className="training narrow">
        <div className="trainRow">
          <h1>Preview plan</h1>
          <button className="link" onClick={() => go(1)}>
            Edit profile
          </button>
        </div>
        <Calendar
          anchor={anchor}
          d={d}
          today={today}
          plan={draft}
          preview
          open={select}
          change={change}
        />
        {d.active?.slotId && (
          <p className="warning">
            Finish or discard your active planned workout before replacing the
            schedule.
          </p>
        )}
        {blocked && (
          <p className="warning">
            A session is empty or too long. Open it to adjust the exercises or
            edit your profile.
          </p>
        )}
        <button
          className="primary wide"
          disabled={blocked || !!d.active?.slotId}
          onClick={() => {
            save(draft, true);
            preview(undefined);
            scroll();
          }}
        >
          Use this plan
        </button>
        <button className="secondary wide" onClick={() => generate(seed + 2)}>
          <RefreshCw />
          Regenerate
        </button>
      </div>
    );
  return (
    <>
      <div className="training">
        <div className="trainRow">
          <h1>Train</h1>
          <button
            className="link"
            onClick={() => {
              instant(true);
              select({
                day: today,
                id: id(),
                focus: "Full body",
                minutes: base.minutes,
                seed: 0,
              });
            }}
          >
            <Plus size={18} />
            Generate workout
          </button>
        </div>
        <div className={plan ? "planGrid" : ""}>
          {plan && (
            <div>
              <Calendar
                anchor={anchor}
                key={plan.id}
                d={d}
                today={today}
                plan={plan}
                preview={false}
                open={select}
                change={change}
              />
            </div>
          )}
          <div>
            <section className="panel trainCard">
              <div className="kicker">
                <Dumbbell size={17} />
                Training profile
              </div>
              <h2>{plan ? base.goals.join(" + ") : "Make a plan that fits"}</h2>
              <p>
                {plan
                  ? base.count +
                    " days a week · " +
                    base.minutes +
                    " min · " +
                    base.location
                  : "Pick your goals, protect time for sports and get workouts built from the equipment you have."}
              </p>
              {plan && (
                <small>
                  {base.focus.join(" · ")}
                  {base.focus.length ? " · " : ""}
                  {base.favorites.length} favorites · {base.avoid.length}{" "}
                  excluded
                </small>
              )}
              <button className="primary wide" onClick={() => go(1)}>
                {plan ? "Edit training plan" : "Build my plan"}
                <ArrowRight />
              </button>
              {smaller > 0 && smaller >= fixed(base).length && (
                <button
                  className="link wide"
                  onClick={() => {
                    update({ ...base, count: smaller });
                    go(2);
                  }}
                >
                  Review a {smaller}-day week
                </button>
              )}
              {d.plans && d.plans.length > 1 && (
                <details>
                  <summary>Previous plans</summary>
                  {d.plans.slice(1).map((old) => (
                    <button
                      key={old.id}
                      className="link wide"
                      onClick={() => {
                        update(old.p);
                        go(1);
                      }}
                    >
                      Reuse {shortDate(old.start)} · {old.p.goals[0]} ·{" "}
                      {old.p.count} days
                    </button>
                  ))}
                </details>
              )}
            </section>
            <section className="panel trainCard">
              <details>
                <summary>Browse exercise library</summary>
                <Library
                  d={d}
                  p={p}
                  set={(patch) => update({ ...p, ...patch })}
                />
                <button className="secondary wide" onClick={() => go(3)}>
                  Review preferences
                </button>
              </details>
            </section>
          </div>
        </div>
      </div>
      {children}
    </>
  );
}
