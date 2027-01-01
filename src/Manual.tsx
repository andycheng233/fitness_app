import { useState, useMemo } from "react";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Dumbbell,
  Moon,
  PenLine,
  Play,
  RefreshCw,
} from "lucide-react";
import {
  type Appointment,
  type Data,
  type Routine,
  summary,
  count,
} from "./model";
import { days, type Slot } from "./planTypes";
import { defaultPrefs, goalMove, suggestion, weekday } from "./planning";
import { shift, shortDate } from "./stats";
import {
  activePlan,
  arrange,
  events,
  isRest,
  locked,
  repeatDates,
  snapshot,
  targets,
  type Event,
  type Change,
  type Request,
} from "./calendar";
import { equal } from "./merge";
import "./manual.css";

export type EditWorkout = (
  r: Routine | undefined,
  accept: (r: Routine) => void,
) => void;
export type Apply = (
  patch: Change,
  day: string,
  message: string,
  undo?: boolean,
) => void;
export const display = (s: Event) =>
  "workout" in s
    ? (s.workout?.name ?? "Rest day")
    : s.event || s.title || s.focus;
const dayTitle = (day: string) => weekday(day) + ", " + shortDate(day);
function Back({ on }: { on: () => void }) {
  return (
    <button className="link" onClick={on}>
      <ArrowLeft size={17} />
      Train
    </button>
  );
}
function Scope({ all, set }: { all: boolean; set: (all: boolean) => void }) {
  return (
    <label>
      Apply changes to
      <select
        aria-label="Apply changes to"
        value={all ? "future" : "single"}
        onChange={(e) => set(e.target.value === "future")}
      >
        <option value="single">This occurrence only</option>
        <option value="future">This and future occurrences</option>
      </select>
    </label>
  );
}
export function Removal({
  d,
  item,
  remove,
}: {
  d: Data;
  item: Event;
  remove: (items: Event[]) => void;
}) {
  const [confirm, ask] = useState(false),
    [all, batch] = useState(false);
  const items = targets(d, item, all);
  if (locked(d, item)) return null;
  if (!confirm)
    return (
      <button className="danger wide" onClick={() => ask(true)}>
        Remove from calendar
      </button>
    );
  return (
    <section className="panel trainCard confirmRemoval">
      <h3>Remove {display(item)}?</h3>
      <small>
        {dayTitle(item.day)} · Your routines and workout history stay saved.
      </small>
      {"series" in item && item.series && <Scope all={all} set={batch} />}
      <button className="danger wide" onClick={() => remove(items)}>
        Confirm removal{items.length > 1 ? " · " + items.length + " dates" : ""}
      </button>
      <button className="secondary wide" onClick={() => ask(false)}>
        Cancel
      </button>
    </section>
  );
}
function Contents({ r }: { r: Routine }) {
  return (
    <section className="panel trainCard manualContents">
      <div className="kicker">
        {r.blocks.length} {r.blocks.length === 1 ? "exercise" : "exercises"} ·{" "}
        {count(r)} {count(r) === 1 ? "set" : "sets"} · {r.unit}
      </div>
      {r.blocks.map((b, i) => (
        <div key={i} className="manualBlock">
          <h3>{b.name}</h3>
          {b.note && <small>{b.note}</small>}
          <div className="setTargets">
            {b.sets.map((s, j) => (
              <span key={j}>
                {s.warm ? "Warm-up · " : ""}
                {summary(s, b.mode, r.unit) || "Open set"}
              </span>
            ))}
          </div>
          {b.reason && <small>{b.reason}</small>}
        </div>
      ))}
    </section>
  );
}

export function Composer({
  d,
  today,
  request,
  edit,
  generate,
  apply,
  back,
}: {
  d: Data;
  today: string;
  request: Request;
  edit: EditWorkout;
  generate: (req: Request) => void;
  apply: Apply;
  back: () => void;
}) {
  const { original } = request;
  const [day, date] = useState(request.day),
    [workout, choose] = useState<Routine | null | undefined>(
      request.edit && original && isRest(original) ? null : request.routine,
    );
  const [repeat, weekly] = useState(request.repeat ?? false),
    [weekdays, select] = useState(request.weekdays ?? [weekday(request.day)]);
  const [until, end] = useState(request.until ?? shift(request.day, 55));
  const [copy, saveRoutine] = useState(false),
    [future, batch] = useState(request.future ?? false);
  const [fromScratch, custom] = useState(false);
  const [confirmation, confirm] = useState("");
  const [library, browse] = useState(false);
  const editableSeries = original && "workout" in original && !!original.series;
  const dates = useMemo(
    () =>
      day && day >= today
        ? repeat
          ? repeatDates(day, until, weekdays)
          : [day]
        : [],
    [day, today, repeat, until, weekdays],
  );
  const booking = useMemo(
    () =>
      arrange(d, { dates, original, future, workout: workout ?? null, copy }),
    [d, dates, original, future, workout, copy],
  );
  const stale =
    original &&
    !equal(
      original,
      events(d).find((a) => a.id === original.id),
    );
  const error = stale
    ? "The original session changed. Reopen the calendar."
    : !day || day < today
      ? "Choose today or a future date."
      : repeat && (!until || until < day || until > shift(day, 365))
        ? "Choose an end date within a year of the start."
        : booking.error;
  const conflicts = booking.conflicts ?? [];
  const token = JSON.stringify([conflicts, dates, future]);
  function editor(r?: Routine) {
    edit(r, (edited) => {
      choose(snapshot(edited));
      custom(true);
      browse(false);
      confirm("");
    });
  }
  const selectable = workout === undefined || library;
  function accept() {
    if (!booking.patch || error) return;
    if (conflicts.length && confirmation !== token) {
      confirm(token);
      return;
    }
    apply(
      booking.patch,
      booking.slots[0],
      booking.slots.length > 1
        ? booking.slots.length + " dates scheduled"
        : workout
          ? "Workout scheduled"
          : "Rest day scheduled",
    );
  }
  return (
    <div className="training narrow manual">
      <Back on={back} />
      <h1>
        {request.edit
          ? "Edit schedule"
          : original
            ? "Replace workout"
            : "Schedule workout"}
      </h1>
      <section className="panel trainCard">
        <div className="kicker">
          <CalendarDays size={16} />
          Calendar
        </div>
        <label>
          {repeat ? "Start date" : "Workout date"}
          <input
            aria-label="Workout date"
            type="date"
            value={day}
            min={today}
            onChange={(e) => {
              const v = e.target.value;
              date(v);
              confirm("");
              if (v) {
                if (
                  !repeat ||
                  (weekdays.length === 1 && weekdays[0] === weekday(day))
                )
                  select([weekday(v)]);
                end(shift(v, 55));
              }
            }}
          />
        </label>
        {editableSeries ? (
          <Scope all={future} set={batch} />
        ) : (
          <>
            <button
              className="manualRepeat"
              aria-pressed={repeat}
              onClick={() => weekly(!repeat)}
            >
              <RefreshCw size={16} />
              Repeat weekly<span>{repeat ? "On" : "Off"}</span>
            </button>
            {repeat && (
              <>
                <div className="choices compact">
                  {days.map((v) => (
                    <button
                      key={v}
                      aria-pressed={weekdays.includes(v)}
                      onClick={() =>
                        select(
                          weekdays.includes(v)
                            ? weekdays.filter((x) => x !== v)
                            : [...weekdays, v],
                        )
                      }
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <label>
                  Repeat until
                  <input
                    aria-label="Repeat until"
                    type="date"
                    min={day}
                    max={day ? shift(day, 365) : undefined}
                    value={until}
                    onChange={(e) => end(e.target.value)}
                  />
                </label>
                <small>
                  {dates.length} dates
                  {dates.length
                    ? " · " +
                      shortDate(dates[0]) +
                      " to " +
                      shortDate(dates.at(-1)!)
                    : ""}
                </small>
              </>
            )}
          </>
        )}
        {future && booking.slots && (
          <small>
            {booking.slots.length} dates · Each date moves by the same number of
            days. Completed and active workouts stay put.
          </small>
        )}
        {error ? (
          <p className="warning">{error}</p>
        ) : (
          conflicts.length > 0 && (
            <div className="dateConflicts">
              <strong>
                {conflicts.length === 1
                  ? "Date already booked"
                  : conflicts.length + " dates already booked"}
              </strong>
              {conflicts.slice(0, 3).map((s) => (
                <small key={s.id}>
                  {dayTitle(s.day)} · {display(s)}
                </small>
              ))}
              {conflicts.length > 3 && (
                <details>
                  <summary>See all conflicts</summary>
                  {conflicts.slice(3).map((s) => (
                    <small key={s.id}>
                      {dayTitle(s.day)} · {display(s)}
                    </small>
                  ))}
                </details>
              )}
              <small>Change the date or confirm replacement below.</small>
            </div>
          )
        )}
      </section>
      {selectable ? (
        <section className="panel trainCard chooseSource">
          <h3>What’s on the calendar?</h3>
          <button
            onClick={() => browse(!library)}
            disabled={!d.routines.length}
          >
            <BookOpen size={19} />
            Saved routine
            <ChevronRight size={17} />
          </button>
          {library && (
            <div className="savedChoices">
              {d.routines.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    choose(snapshot(r));
                    browse(false);
                    custom(false);
                    saveRoutine(false);
                    confirm("");
                  }}
                >
                  <span>
                    {r.name}
                    <small>
                      {r.blocks.length}{" "}
                      {r.blocks.length === 1 ? "exercise" : "exercises"} ·{" "}
                      {count(r)} {count(r) === 1 ? "set" : "sets"}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          )}
          <button onClick={() => editor()}>
            <PenLine size={19} />
            Build from scratch
            <ChevronRight size={17} />
          </button>
          <button
            disabled={!day || day < today}
            onClick={() =>
              generate({ ...request, day, repeat, weekdays, until, future })
            }
          >
            <Dumbbell size={19} />
            Generate workout
            <ChevronRight size={17} />
          </button>
          <button
            onClick={() => {
              choose(null);
              browse(false);
              saveRoutine(false);
              confirm("");
            }}
          >
            <Moon size={19} />
            Mark as rest day
            <ChevronRight size={17} />
          </button>
        </section>
      ) : (
        <>
          <div className="trainRow">
            <h2>{workout?.name ?? "Rest day"}</h2>
            <button
              className="link"
              onClick={() => {
                choose(undefined);
                saveRoutine(false);
                confirm("");
              }}
            >
              Change
            </button>
          </div>
          {workout ? (
            <>
              <Contents r={workout} />
              <button
                className="secondary wide"
                onClick={() => editor(workout)}
              >
                <PenLine />
                Edit workout
              </button>
              {fromScratch && (
                <label className="checkLine">
                  <input
                    type="checkbox"
                    checked={copy}
                    onChange={(e) => saveRoutine(e.target.checked)}
                  />
                  Also save as a routine
                </label>
              )}
              <small>
                Saved as a separate copy. Changes to the original routine won’t
                affect it.
              </small>
            </>
          ) : (
            <small>
              Your streak stays intact on a planned rest day. Check in to add a
              day to the streak. Rest does not count as a workout.
            </small>
          )}
          {conflicts.length > 0 && confirmation === token ? (
            <>
              <p className="warning">
                Replace {conflicts.length} scheduled{" "}
                {conflicts.length === 1 ? "entry" : "entries"}? Your saved
                routines and completed workouts stay intact.
              </p>
              <button
                className="primary wide"
                onClick={accept}
                disabled={!!error}
              >
                Confirm replacement
              </button>
              <button className="secondary wide" onClick={() => confirm("")}>
                Cancel
              </button>
            </>
          ) : (
            <button
              className="primary wide"
              disabled={!!error}
              onClick={accept}
            >
              <Check />
              {conflicts.length
                ? "Review replacement"
                : request.edit
                  ? "Save changes"
                  : workout
                    ? "Save to calendar"
                    : "Schedule rest day"}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function suggested(d: Data, r: Routine, day: string) {
  const p = activePlan(d)?.p ?? defaultPrefs(r.unit, 3);
  const slot: Slot = {
    day,
    minutes: p.minutes,
    id: r.id,
    focus: "Custom",
    seed: 0,
  };
  return {
    ...r,
    blocks: r.blocks.map((b) => {
      if (
        !["lift", "assist"].includes(b.mode) ||
        !d.history.some((h) =>
          h.blocks.some(
            (x) =>
              x.name === b.name &&
              x.mode === b.mode &&
              x.sets.some((s) => s.done && !s.warm),
          ),
        )
      )
        return b;
      const working = b.sets.filter((s) => !s.warm);
      if (!working.length) return b;
      const move = goalMove(b, p, slot);
      const reps = working.map((s) => +s.b).filter((x) => x > 0);
      const hint = suggestion({ ...d, unit: r.unit }, p, slot, {
        ...move,
        n: working.length,
        ...(reps.length
          ? { low: Math.min(...reps), high: Math.max(...reps) }
          : {}),
      });
      return {
        ...b,
        reason: hint.reason,
        sets: b.sets.map((s) =>
          s.warm ? s : { ...s, a: hint.sets[0]?.a || s.a },
        ),
      };
    }),
  };
}
export function ManualDetail({
  d,
  item,
  back,
  start,
  apply,
  compose,
  remove,
}: {
  d: Data;
  item: Appointment;
  back: () => void;
  start: (r: Routine) => void;
  apply: Apply;
  compose: (r: Request) => void;
  remove: (a: Event[]) => void;
}) {
  const [adapt, toggle] = useState(false);
  const current = d.calendar?.[item.id];
  if (!current || !equal(current, item) || locked(d, item))
    return (
      <div className="training narrow">
        <Back on={back} />
        <p>
          This session changed. Return to the calendar to see the latest
          version.
        </p>
      </div>
    );
  const r =
    item.workout && adapt ? suggested(d, item.workout, item.day) : item.workout;
  const conflict = activePlan(d)?.slots.some(
    (s) => !s.skipped && s.day === item.day,
  );
  return (
    <div className="training narrow manual">
      <Back on={back} />
      <div className="kicker">
        {dayTitle(item.day)} · {item.series ? "Weekly" : "Manual"}
      </div>
      <h1>{display(item)}</h1>
      {!r && (
        <p>
          Planned rest protects your daily streak automatically. A rest check-in
          adds one day.
        </p>
      )}
      {r && !item.skipped && (
        <>
          <button
            className="primary wide"
            onClick={() => start({ ...snapshot(r), slotId: item.id })}
          >
            <Play size={17} />
            Start workout
          </button>
          {r.blocks.some((b) => b.mode === "lift" || b.mode === "assist") && (
            <>
              <label className="checkLine">
                <input
                  type="checkbox"
                  checked={adapt}
                  onChange={(e) => toggle(e.target.checked)}
                />
                Suggest weights from history
              </label>
              {adapt && (
                <small>
                  Suggestions apply to this start only. Untick to keep your
                  original loads. Warm-ups are unchanged.
                </small>
              )}
            </>
          )}
          <Contents r={r} />
        </>
      )}
      <button
        className="secondary wide"
        onClick={() =>
          compose({
            day: item.day,
            original: item,
            edit: true,
            routine: item.workout ?? undefined,
          })
        }
      >
        {r ? "Edit or reschedule" : "Reschedule rest day"}
      </button>
      <button
        className="secondary wide"
        onClick={() => compose({ day: item.day, original: item })}
      >
        {r ? "Replace workout" : "Schedule workout"}
      </button>
      {r && (
        <button
          disabled={!!conflict && item.skipped}
          className="link wide"
          onClick={() =>
            apply(
              {
                calendar: {
                  ...d.calendar,
                  [item.id]: { ...item, skipped: !item.skipped },
                },
              },
              item.day,
              item.skipped ? "Workout restored" : "Workout skipped",
            )
          }
        >
          {item.skipped ? "Restore session" : "Skip session"}
        </button>
      )}
      <Removal d={d} item={item} remove={remove} />
    </div>
  );
}
