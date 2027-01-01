import "./friends.css";
import { lazy, Suspense } from "react";
const Friends = lazy(() =>
  import("./Friends").then((m) => ({ default: m.Friends })),
);
import { useClub, alerts, captureInvite } from "./social";
import { Users, Bell } from "lucide-react";
import { emptyNutrition } from "./nutrition";
import { FoodDiary, FoodToday, type FoodPage } from "./Food";
import { Train, TodayPlan, type Entry } from "./Train";
import { efforts, muscles } from "./planTypes";
import { suggestMuscle, muscle } from "./planning";
import { Login, useCloud, type AccountProps } from "./cloud";
import type { Snapshot } from "./model";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Utensils,
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Download,
  Dumbbell,
  Ellipsis,
  History,
  House,
  Library,
  Pencil,
  Play,
  Plus,
  Repeat2,
  Search,
  Settings2,
  Timer,
  Trash2,
  Trophy,
  Upload,
  WifiOff,
  X,
  Layers3,
  Footprints,
  BicepsFlexed,
  ChartNoAxesCombined,
} from "lucide-react";
import {
  blank,
  block,
  catalog,
  clock,
  completed,
  count,
  id,
  modes,
  prepare,
  previous,
  records,
  save,
  seconds,
  summary,
  timed,
  valid,
  validateBackup,
  weight,
  type Block,
  type Data,
  type Exercise,
  type Mode,
  type Routine,
  type Row,
  type Session,
} from "./model";
import { Goals, WeighIn, Progress, QuickStats } from "./Progress";
import { dayKey, loggedDay, consistency } from "./stats";
import Art from "./Art";

type Page =
  | "Friends"
  | "Today"
  | "Routines"
  | "Food"
  | "History"
  | "Workout"
  | "Editor"
  | "Detail"
  | "Progress"
  | "Preview";
type Modal =
  | "Account"
  | "Weigh in"
  | "Profile & goals"
  | "Settings"
  | "Add exercise"
  | "Swap exercise"
  | "Custom exercises"
  | "New exercise"
  | "Exercise options"
  | "Finish workout"
  | "Discard workout"
  | "Delete routine"
  | "Delete workout"
  | "Restore backup"
  | "Rest timer"
  | "Leave editor"
  | "Set options"
  | "Start another?"
  | null;
const tabs = [
  ["Today", House],
  ["Routines", Library],
  ["Food", Utensils],
  ["History", History],
  ["Progress", ChartNoAxesCombined],
  ["Friends", Users],
] as const;
const date = (t: number, full = false) =>
  new Date(t).toLocaleDateString("en-US", {
    weekday: full ? "long" : "short",
    month: full ? "long" : "short",
    day: "numeric",
  });
const title = () => {
  const hour = new Date().getHours();
  return (
    (hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening") + " workout"
  );
};
const top = () => window.scrollTo(0, 0);
const plural = (n: number, label: string) =>
  n + " " + label + (n === 1 ? "" : "s");
function Sheet({
  name,
  close,
  children,
}: {
  name: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="sheet">
        <header>
          <h2>{name}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
function TimerInput({
  value,
  change,
}: {
  value: string;
  change: (text: string) => void;
}) {
  const t = seconds(value);
  return (
    <input
      aria-label="Duration"
      placeholder="mm:ss"
      inputMode="numeric"
      onFocus={(e) => e.target.select()}
      value={value}
      onChange={(e) => {
        const v = e.target.value;
        if (/^\d{0,4}(:\d{0,2}){0,2}$/.test(v)) change(v);
      }}
      onBlur={() => {
        if (t) change(clock(t));
      }}
    />
  );
}
function ExercisePicker({
  library,
  select,
  create,
}: {
  library: Exercise[];
  select: (e: Exercise) => void;
  create: (name: string) => void;
}) {
  const [q, set] = useState("");
  const [filter, pick] = useState("All");
  const all = [...library, ...catalog];
  return (
    <>
      <label className="search">
        <Search size={19} />
        <input
          aria-label="Search exercises"
          placeholder="Search exercises"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="chips">
        {[
          "All",
          ...new Set([
            ...catalog.map((e) => e.group),
            ...(library.length ? ["Custom"] : []),
            ...library.map((e) => muscle(e) || "Custom"),
          ]),
        ].map((g) => (
          <button aria-pressed={filter === g} key={g} onClick={() => pick(g)}>
            {g}
          </button>
        ))}
      </div>
      <button className="link add" onClick={() => create(q.trim())}>
        <Plus /> Create custom exercise
      </button>
      <div className="list">
        {all
          .filter(
            (e) =>
              (filter === "All" ||
                (library.includes(e)
                  ? filter === "Custom" || filter === muscle(e)
                  : filter === e.group)) &&
              e.name.toLowerCase().includes(q.trim().toLowerCase()),
          )
          .map((e) => (
            <button key={e.name} className="item" onClick={() => select(e)}>
              <span>
                {e.name}
                <small>
                  {library.includes(e) ? muscle(e) || "Custom" : e.group} ·{" "}
                  {modes[e.mode]}
                </small>
              </span>
              <Plus />
            </button>
          ))}
      </div>
    </>
  );
}
function MuscleSelect({
  group,
  onChange,
  label = "Primary muscle",
}: {
  group: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={group || "Other"}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="Other">No muscle group</option>
        {muscles.map((m) => (
          <option value={m} key={m}>
            {m}
          </option>
        ))}
      </select>
    </label>
  );
}
function CustomExercises({
  library,
  save,
}: {
  library: Exercise[];
  save: (library: Exercise[]) => void;
}) {
  const [changes, set] = useState<Record<string, string>>({});
  return (
    <>
      <p>
        Choose one primary muscle per exercise. Changes apply to past and future
        working sets. Warm-ups are excluded.
      </p>
      {library.map((e) => (
        <MuscleSelect
          key={e.name}
          label={e.name}
          group={Object.hasOwn(changes, e.name) ? changes[e.name] : muscle(e)}
          onChange={(value) => set({ ...changes, [e.name]: value })}
        />
      ))}
      <button
        className="primary wide"
        onClick={() =>
          save(
            library.map((e) =>
              Object.hasOwn(changes, e.name)
                ? { ...e, group: changes[e.name] }
                : e,
            ),
          )
        }
      >
        Save muscle groups
      </button>
    </>
  );
}
function NewExercise({
  name,
  add,
  library,
}: {
  name: string;
  add: (e: Exercise) => void;
  library: Exercise[];
}) {
  const [n, set] = useState(name),
    [mode, pick] = useState<Mode>("lift");
  const [choice, assign] = useState<string>();
  const group = choice ?? suggestMuscle(n);
  const dup = [...catalog, ...library].some(
    (e) => e.name.toLowerCase() === n.trim().toLowerCase(),
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!dup && n.trim())
          add({ name: n.trim(), mode, group: group || "Other" });
      }}
    >
      <label>
        Exercise name
        <input
          required
          maxLength={60}
          value={n}
          onChange={(e) => set(e.target.value)}
          placeholder="e.g. Badminton"
        />
      </label>
      {dup && <p>Already in your exercise library.</p>}
      <label>
        Track
        <select value={mode} onChange={(e) => pick(e.target.value as Mode)}>
          {Object.entries(modes).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      </label>
      <MuscleSelect group={group} onChange={assign} />
      <small>
        {choice === undefined && group
          ? "Suggested from the exercise name. "
          : ""}
        {group && group !== "Other"
          ? "Completed working sets count toward this muscle."
          : "Choose a muscle to include this exercise on the muscle map."}
      </small>
      <button className="primary wide" disabled={dup || !n.trim()}>
        Create and add
      </button>
    </form>
  );
}

export default function App({
  initial,
  record,
  account,
}: { initial: Data } & AccountProps) {
  const [d, setData] = useState(initial),
    current = useRef(initial),
    queue = useRef(Promise.resolve());
  const [status, setStatus] = useState("Saved on device"),
    [error, fail] = useState("");
  const [entry, train] = useState<Entry>("plan");
  const [foodPage, setFoodPage] = useState<FoodPage>("diary");
  const [foodKey, resetFood] = useState(0);
  const [trainKey, restart] = useState(0);
  const [invitation, invite] = useState(captureInvite);
  const [page, setPage] = useState<Page>(
    initial.active ? "Workout" : invitation ? "Friends" : "Today",
  );
  const [modal, show] = useState<Modal>(null);
  const [calendarEditor, returnToSchedule] = useState<{
    accept: (r: Routine) => void;
  }>();
  const [editor, edit] = useState<Routine | null>(null),
    [selected, pick] = useState<Routine | null>(null);
  const [detail, view] = useState<Session | null>(null),
    [backup, restore] = useState<Data | null>(null);
  const [ix, focus] = useState(0),
    [ri, setRow] = useState(0),
    [swap, setSwap] = useState(false);
  const [custom, setCustom] = useState(""),
    [notice, toast] = useState(""),
    [now, tick] = useState(Date.now);
  const [ready, offline] = useState(false);
  const [online, network] = useState(navigator.onLine);
  const club = useClub(account?.uid, page === "Friends", online, d.revision);
  const updates = club.state?.me ? alerts(club.state, now) : [];
  useEffect(() => {
    const receive = () => {
      const token = captureInvite();
      if (token) {
        invite(token);
        if (page !== "Workout" && page !== "Editor") go("Friends");
      }
    };
    window.addEventListener("hashchange", receive);
    return () => window.removeEventListener("hashchange", receive);
  }, [page]);
  const active = d.active,
    editing = page === "Editor",
    draft = editing ? editor : active;
  const rest = active?.restEnd ? Math.ceil((active.restEnd - now) / 1000) : 0;
  const close = () => show(null);
  const go = (p: Page, target: Entry = "plan", first: FoodPage = "diary") => {
    if (p === "Food") {
      setFoodPage(first);
      resetFood((x) => x + 1);
    }
    if (p === "Routines") {
      train(target);
      restart((x) => x + 1);
    }
    close();
    setPage(p);
    top();
  };
  useEffect(() => {
    const update = () => {
      tick(Date.now());
      network(navigator.onLine);
    };
    const timer = setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    navigator.serviceWorker?.ready.then(() => {
      const sw = navigator.serviceWorker;
      const check = () => offline(!!sw.controller);
      check();
      sw.addEventListener("controllerchange", check);
    });
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => toast(""), 2800);
      return () => clearTimeout(t);
    }
  }, [notice]);
  function commit(patch: Partial<Data>, base?: Snapshot) {
    const next = {
      ...(base ? (patch as Data) : { ...current.current, ...patch }),
      revision: current.current.revision + 1,
    };
    setData(next);
    current.current = next;
    setStatus("Saving…");
    queue.current = queue.current.then(() => save(next, record.key, base));
    queue.current.then(
      () => {
        if (current.current === next) setStatus("Saved on device");
      },
      (err) => {
        setStatus("Unsaved");
        fail(
          err.message?.startsWith("Another")
            ? err.message
            : "Storage failed. Export your log before closing Tempo.",
        );
      },
    );
  }
  const cloud = useCloud({
    account,
    record,
    current,
    queue,
    data: d,
    apply: (next, base) => {
      const acknowledgement = next === current.current;
      commit(next, base);
      if (acknowledgement) return;
      if (page === "Workout" && !next.active) go("Today");
      if (
        page === "Detail" &&
        detail &&
        !next.history.some((h) => h.id === detail.id)
      )
        go("History");
    },
  });
  function change(r: Routine, patch: Partial<Data> = {}) {
    if (editing) {
      edit(r);
      if (Object.keys(patch).length) commit(patch);
    } else commit({ ...patch, active: r as Session });
  }
  function updateBlock(i: number, b: Block, restEnd?: number) {
    if (!draft) return;
    change({
      ...draft,
      ...(restEnd !== undefined ? { restEnd } : {}),
      blocks: draft.blocks.map((old, k) => (k === i ? b : old)),
    });
  }
  function updateRow(i: number, j: number, patch: Partial<Row>, end?: number) {
    const b = draft!.blocks[i];
    updateBlock(
      i,
      { ...b, sets: b.sets.map((r, k) => (k === j ? { ...r, ...patch } : r)) },
      end,
    );
  }
  function addExercise(e: Exercise, newEx = false) {
    if (!draft) return;
    const blocks = [...draft.blocks];
    const b = block(e, swap ? blocks[ix].sets.length : 1);
    const item = editing ? b : prepare(d, b, draft.unit, draft.unit);
    if (swap) blocks[ix] = item;
    else blocks.push(item);
    change({ ...draft, blocks }, newEx ? { library: [e, ...d.library] } : {});
    close();
    if (!swap)
      setTimeout(
        () =>
          document
            .getElementById("block-" + (blocks.length - 1))
            ?.scrollIntoView({ block: "center" }),
        50,
      );
  }
  function start(r?: Routine) {
    if (active) {
      show("Start another?");
      return;
    }
    const s: Session = {
      id: id(),
      unit: r?.slotId && !("end" in r) ? r.unit : d.unit,
      start: Date.now(),
      end: 0,
      restEnd: 0,
      name: r?.name || title(),
      notes: "",
      ...(r?.slotId && !("end" in r)
        ? {
            slotId: r.slotId,
            ...(r.eventId ? { eventId: r.eventId } : {}),
            ...(r.checkIn ? { checkIn: r.checkIn } : {}),
          }
        : {}),
      blocks: r
        ? r.blocks.map((b) => {
            if (r.slotId && !("end" in r)) return b;
            const { effort, target, reason, expected, ceiling, ...base } = b;
            return prepare(d, base, r.unit, d.unit);
          })
        : [],
    };
    tick(Date.now());
    commit({ active: s });
    go("Workout");
    navigator.storage?.persist?.().catch(() => {});
    if (!r) {
      setSwap(false);
      show("Add exercise");
    }
  }
  function finish() {
    if (!active || !completed(active)) return;
    const end = Date.now();
    const h = {
      ...active,
      name: active.name.trim() || title(),
      end,
      day: dayKey(end),
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      restEnd: 0,
      blocks: active.blocks
        .map((b) => ({ ...b, sets: b.sets.filter((r) => r.done) }))
        .filter((b) => b.sets.length),
    };
    commit({ active: null, history: [h, ...d.history] });
    view(h);
    go("Detail");
    toast("Workout saved");
  }
  function openEditor(r?: Routine, copy = false) {
    const { name, blocks, unit } = r ?? { name: "", blocks: [], unit: d.unit };
    edit({
      id: r && !copy ? r.id : id(),
      name,
      unit,
      ...(r?.eventId && !("end" in r) ? { eventId: r.eventId } : {}),
      blocks: blocks.map((b) => ({
        ...b,
        sets: b.sets.map((s) => ({ ...s, done: false })),
      })),
    });
    go("Editor");
  }
  function closeScheduleEditor(r?: Routine) {
    if (r) calendarEditor?.accept(r);
    returnToSchedule(undefined);
    edit(null);
    close();
    setPage("Routines");
    top();
  }
  function saveRoutine() {
    if (!editor?.name.trim() || !editor.blocks.length) return;
    const r = { ...editor, name: editor.name.trim() };
    if (calendarEditor) return closeScheduleEditor(r);
    commit({ routines: [r, ...d.routines.filter((x) => x.id !== r.id)] });
    edit(null);
    go("Routines");
    toast("Routine saved");
  }
  function exportData() {
    const file = new Blob(
      [JSON.stringify({ format: "tempo-1", data: current.current })],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "tempo-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function importData(file: File) {
    try {
      const raw = JSON.parse(await file.text());
      if (raw.format !== "tempo-1") throw Error();
      restore(validateBackup(raw.data));
      show("Restore backup");
    } catch {
      close();
      toast("Invalid Tempo backup. No changes made.");
    }
  }
  function setTimer(n: number) {
    if (active) {
      tick(Date.now());
      commit({
        active: { ...active, restEnd: n > 0 ? Date.now() + n * 1000 : 0 },
      });
    }
  }
  const mainTab =
    page === "Preview" || editing
      ? "Routines"
      : page === "Detail"
        ? "History"
        : page;
  const nav = (
    <nav>
      {tabs.map(([name, Icon]) => (
        <button
          key={name}
          aria-current={mainTab === name ? "page" : undefined}
          onClick={() => go(name)}
        >
          <Icon size={20} />
          {name === "Friends" && (updates.length > 0 || invitation) && (
            <i className="socialDot" />
          )}
          {name === "Routines" ? "Train" : name}
        </button>
      ))}
    </nav>
  );
  const brand = (
    <div className="brand">
      <svg viewBox="0 0 74 54" width="39" aria-hidden="true">
        <path
          fill="currentColor"
          d="M8 1H73L66 18H43L30 53H10L24 18H1ZM47 25H64L57 42H40Z"
        />
      </svg>
      TEMPO
    </div>
  );
  const today = dayKey(now),
    stats = consistency(d, today);
  const week = new Date(now);
  week.setHours(0, 0, 0, 0);
  week.setDate(week.getDate() - ((week.getDay() + 6) % 7));
  const recent = d.history.filter((h) => loggedDay(h) >= stats.week);
  function routines(home = false) {
    return (
      <>
        <div className="heading">
          <h2>{home ? "My routines" : "Routines"}</h2>
          <button className="link" onClick={() => openEditor()}>
            <Plus size={18} />
            New routine
          </button>
        </div>
        <div className="grid">
          {d.routines.slice(0, home ? 3 : undefined).map((r, i) => {
            const Icon = [BicepsFlexed, Footprints, Layers3, Dumbbell][i % 4];
            return (
              <button
                key={r.id}
                className={"routine tone" + (i % 4)}
                onClick={() => {
                  pick(r);
                  go("Preview");
                }}
              >
                <span className="tile">
                  <Icon />
                </span>
                <span className="rt">
                  {r.name}
                  <small>
                    {plural(r.blocks.length, "exercise")} <b>·</b>{" "}
                    {plural(count(r), "set")}
                  </small>
                </span>
                <ChevronRight size={20} />
              </button>
            );
          })}
        </div>
        {!d.routines.length && (
          <p>
            Save your favorite exercises together to start faster next time.
          </p>
        )}
        {home && d.routines.length > 3 && (
          <button className="link" onClick={() => go("Routines")}>
            View all routines <ArrowRight size={17} />
          </button>
        )}
      </>
    );
  }
  function history(home = false) {
    return (
      <>
        <div className="heading">
          <h2>{home ? "Recent workouts" : "History"}</h2>
          {home && d.history.length > 0 && (
            <button className="link" onClick={() => go("History")}>
              View all <ArrowRight size={17} />
            </button>
          )}
        </div>
        {d.history.length ? (
          <div className="panel">
            {d.history.slice(0, home ? 3 : undefined).map((h) => (
              <button
                key={h.id}
                className="item"
                onClick={() => {
                  view(h);
                  go("Detail");
                }}
              >
                <span className="tile">
                  <Dumbbell />
                </span>
                <span className="rt">
                  {h.name}
                  <small>
                    {date(h.end)} · {clock((h.end - h.start) / 1000)} ·{" "}
                    {plural(count(h), "set")}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
        ) : (
          <div className="empty">
            <History />
            <span>
              No workouts yet
              <small>Your completed sessions will appear here.</small>
            </span>
          </div>
        )}
      </>
    );
  }
  function home() {
    return (
      <>
        <div className="heading first">
          <h1>Today</h1>
          <span className="muted">{date(now, true)}</span>
        </div>
        <div className="dashboard">
          <section className="hero">
            <Art />
            <div className="heroCopy">
              <h2>{active ? "KEEP GOING" : "READY TO TRAIN?"}</h2>
              <div>
                {active
                  ? active.name + " · " + clock((now - active.start) / 1000)
                  : "Start fresh or pick a routine below."}
              </div>
              <button
                className="black"
                onClick={() => (active ? go("Workout") : start())}
              >
                {active ? (
                  <Play size={19} fill="currentColor" />
                ) : (
                  <Plus size={21} strokeWidth={2.7} />
                )}
                {active ? "Resume workout" : "Start workout"}
              </button>
            </div>
          </section>
          <section className="week">
            <div className="weekhead">
              <strong>This week</strong>
              <Activity size={21} />
            </div>
            <div className="days">
              {Array.from({ length: 7 }, (_, i) => {
                const day = new Date(week);
                day.setDate(week.getDate() + i);
                const done = recent.some((h) => loggedDay(h) === dayKey(+day));
                return (
                  <div
                    key={i}
                    className={
                      day.toDateString() === new Date(now).toDateString()
                        ? "today"
                        : ""
                    }
                  >
                    {"MTWTFSS"[i]}
                    <span className={done ? "done" : ""}>
                      {done ? <Check size={16} /> : day.getDate()}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="stats">
              <span>
                <Dumbbell /> {recent.length} / {stats.goal} workouts
              </span>
              <span>
                <Clock3 />{" "}
                {Math.round(
                  recent.reduce((n, h) => n + (h.end - h.start), 0) / 60000,
                )}{" "}
                min
              </span>
            </div>
          </section>
        </div>
        {updates.length > 0 && (
          <button className="clubBanner" onClick={() => go("Friends")}>
            <Bell size={17} />
            {updates[0]}
            {updates.length > 1 ? " +" + (updates.length - 1) : ""}
            <ChevronRight size={16} />
          </button>
        )}
        <TodayPlan d={d} today={today} open={(v) => go("Routines", v)} />
        <QuickStats
          d={d}
          today={today}
          open={() => go("Progress")}
          save={(tracking) => commit({ tracking })}
          add={() => show("Weigh in")}
        />
        <FoodToday
          d={d}
          today={today}
          open={(target) => go("Food", "plan", target)}
        />
        {routines(true)}
        {history(true)}
      </>
    );
  }
  function renderBlock(b: Block, i: number) {
    const prev = previous(d, b, draft!.unit);
    const two = b.mode !== "body" && b.mode !== "time";
    const unit = weight(b.mode, draft!.unit);
    return (
      <section className="panel block" id={"block-" + i} key={i}>
        <header>
          <div>
            <h3>{b.name}</h3>
            <small>{modes[b.mode]}</small>
          </div>
          <button
            className="icon"
            aria-label={b.name + " options"}
            onClick={() => {
              focus(i);
              show("Exercise options");
            }}
          >
            <Ellipsis />
          </button>
        </header>
        {!editing && b.target && (
          <small className="accent">
            {b.target} · {b.reason}
          </small>
        )}
        {b.note && <p>{b.note}</p>}
        <div
          className={
            "rows " + (two ? "" : "single") + (editing ? " editor" : "")
          }
        >
          <div className="row labels">
            <span>Set</span>
            <span>Previous</span>
            {two && (
              <span>
                {b.mode === "assist" ? "Assist " : ""}
                {unit}
              </span>
            )}
            <span>{timed(b.mode) ? "Time" : "Reps"}</span>
            <span>{editing ? "" : <Check size={16} />}</span>
          </div>
          {b.sets.map((r, j) => {
            const done = r.done && !editing;
            const toggle = () => {
              if (!done && !valid(b.mode, r))
                return toast(
                  timed(b.mode)
                    ? "Enter " +
                        (two ? "distance and " : "") +
                        "time in seconds or mm:ss."
                    : two
                      ? "Enter weight and reps. Use 0 for no load."
                      : "Enter your reps.",
                );
              tick(Date.now());
              updateRow(
                i,
                j,
                { done: !done },
                !done && d.rest ? Date.now() + d.rest * 1000 : 0,
              );
            };
            const field = (key: "a" | "b", label: string) => (
              <input
                aria-label={label}
                inputMode={key === "a" ? "decimal" : "numeric"}
                placeholder="–"
                value={r[key]}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const v = e.target.value.replace(",", ".");
                  if (
                    (key === "a" ? /^\d{0,6}(\.\d{0,3})?$/ : /^\d{0,6}$/).test(
                      v,
                    )
                  )
                    updateRow(i, j, { [key]: v, done: false });
                }}
              />
            );
            return (
              <div key={j} className={"row " + (done ? "checked" : "")}>
                <button
                  className={r.warm ? "warm" : ""}
                  aria-label={"Set " + (j + 1) + " options"}
                  onClick={() => {
                    focus(i);
                    setRow(j);
                    show("Set options");
                  }}
                >
                  {r.warm ? "W" : j + 1}
                </button>
                <span className="prev">
                  {prev[j] ? summary(prev[j], b.mode, draft!.unit) : "—"}
                </span>
                {two && field("a", unit)}
                {timed(b.mode) ? (
                  <TimerInput
                    value={r.b}
                    change={(v) =>
                      updateRow(i, j, { b: v, done: r.done && !!seconds(v) })
                    }
                  />
                ) : (
                  field("b", "Reps")
                )}
                {editing ? (
                  <button
                    aria-label="Remove set"
                    disabled={b.sets.length === 1}
                    onClick={() =>
                      updateBlock(i, {
                        ...b,
                        sets: b.sets.filter((_, k) => j !== k),
                      })
                    }
                  >
                    <X size={18} />
                  </button>
                ) : (
                  <button
                    aria-label={
                      (done ? "Undo" : "Complete") + " set " + (j + 1)
                    }
                    className="check"
                    onClick={toggle}
                  >
                    <Check size={20} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {timed(b.mode) && (
          <small>Enter seconds or mm:ss. For example, 90 becomes 01:30.</small>
        )}
        <button
          className="addSet"
          onClick={() => {
            const last = b.sets.at(-1) ?? blank();
            updateBlock(i, {
              ...b,
              sets: [...b.sets, { ...last, done: false, warm: false }],
            });
          }}
        >
          <Plus size={17} /> Add set
        </button>
        {!editing && (
          <div className="effort">
            <small>Effort · optional</small>
            <div className="choices">
              {efforts.map((v) => (
                <button
                  key={v}
                  aria-pressed={b.effort === v}
                  onClick={() =>
                    updateBlock(i, { ...b, effort: b.effort === v ? "" : v })
                  }
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }
  function logger() {
    if (!draft) return null;
    return (
      <div className="narrow">
        <div className="workbar">
          <button
            className="icon"
            aria-label={editing ? "Cancel" : "Minimize workout"}
            onClick={() => (editing ? show("Leave editor") : go("Today"))}
          >
            <ArrowLeft />
          </button>
          {editing ? (
            <strong>Routine editor</strong>
          ) : (
            <div>
              <strong>{clock((now - active!.start) / 1000)}</strong>
              <small>
                {completed(active!)} / {count(active!)} sets
              </small>
            </div>
          )}
          {!editing && (
            <button className="link" onClick={() => show("Rest timer")}>
              <Timer size={18} />
              {d.rest ? clock(d.rest) : "Off"}
            </button>
          )}
          <button
            className="primary"
            disabled={
              editing
                ? !draft.name.trim() || !draft.blocks.length
                : !completed(active!)
            }
            onClick={() => (editing ? saveRoutine() : show("Finish workout"))}
          >
            {editing ? (calendarEditor ? "Continue" : "Save") : "Finish"}
          </button>
        </div>
        <input
          className="titleInput"
          aria-label={editing ? "Routine name" : "Workout name"}
          placeholder={editing ? "Name your routine" : "Workout name"}
          value={draft.name}
          onFocus={(e) => e.target.select()}
          onChange={(e) => change({ ...draft, name: e.target.value })}
          maxLength={60}
        />
        {editing ? (
          <small>
            Set targets are optional. Tap a set number to mark a warm-up.
          </small>
        ) : (
          <small>{status} · Tap a set number for warm-up or removal.</small>
        )}
        {draft.blocks.map(renderBlock)}
        <button
          className="primary wide"
          onClick={() => {
            setSwap(false);
            show("Add exercise");
          }}
        >
          <Plus />
          Add exercise
        </button>
        {!editing && active && (
          <>
            <textarea
              aria-label="Workout notes"
              rows={2}
              value={active.notes}
              placeholder="Workout notes"
              onChange={(e) =>
                commit({ active: { ...active, notes: e.target.value } })
              }
            />
            <button
              className="danger wide"
              onClick={() => show("Discard workout")}
            >
              Discard workout
            </button>
          </>
        )}
      </div>
    );
  }
  function overview(r: Routine, h?: Session) {
    const personal = h
      ? records(
          h,
          d.history.slice(d.history.findIndex((x) => x.id === h.id) + 1),
        )
      : [];
    return (
      <div className="narrow">
        <button className="link" onClick={() => go(h ? "History" : "Routines")}>
          <ArrowLeft size={18} />
          {h ? "History" : "Routines"}
        </button>
        <h1>{r.name}</h1>
        <p>
          {h
            ? date(h.end, true) +
              " · " +
              clock((h.end - h.start) / 1000) +
              " · "
            : ""}
          {plural(r.blocks.length, "exercise")} · {plural(count(r), "set")}
        </p>
        {personal.length > 0 && (
          <p className="pr">
            <Trophy size={19} />
            Best load · {personal.join(", ")}
          </p>
        )}
        {h?.checkIn && (
          <p>
            Energy · {h.checkIn.energy} / Sleep · {h.checkIn.sleep} / Soreness ·{" "}
            {h.checkIn.soreness} / Motivation · {h.checkIn.motivation}
          </p>
        )}
        {h?.notes && <p>{h.notes}</p>}
        <div className="actions">
          <button className="primary" onClick={() => start(r)}>
            {h ? <Repeat2 /> : <Play fill="currentColor" />}
            {h ? "Repeat workout" : "Start routine"}
          </button>
          <button className="secondary" onClick={() => openEditor(r, !!h)}>
            {h ? <BookOpen /> : <Pencil />}
            {h ? "Save as routine" : "Edit"}
          </button>
        </div>
        {!h && (
          <button
            className="secondary wide"
            onClick={() => go("Routines", { routine: r })}
          >
            Schedule
          </button>
        )}
        {r.blocks.map((b, i) => (
          <section className="panel recap" key={i}>
            <h3>{b.name}</h3>
            <small>{modes[b.mode]}</small>
            {b.note && <p>{b.note}</p>}
            {h && b.effort && <small>Effort · {b.effort}</small>}
            {b.sets.map((s, j) => (
              <div className="spread" key={j}>
                <span>{s.warm ? "Warm-up" : "Set " + (j + 1)}</span>
                {summary(s, b.mode, r.unit) || "Open target"}
              </div>
            ))}
          </section>
        ))}
        <button
          className="danger wide"
          onClick={() => show(h ? "Delete workout" : "Delete routine")}
        >
          <Trash2 size={17} />
          Delete {h ? "workout" : "routine"}
        </button>
      </div>
    );
  }
  function contents() {
    const b = draft?.blocks[ix];
    const button = (label: string, fn: () => void, danger = false) => (
      <button
        className={(danger ? "danger" : "primary") + " wide"}
        onClick={fn}
      >
        {label}
      </button>
    );
    switch (modal) {
      case "Add exercise":
      case "Swap exercise":
        return (
          <ExercisePicker
            library={d.library}
            select={addExercise}
            create={(n) => {
              setCustom(n);
              show("New exercise");
            }}
          />
        );
      case "Custom exercises":
        return (
          <CustomExercises
            library={d.library}
            save={(library) => {
              commit({ library });
              close();
              toast("Muscle groups saved");
            }}
          />
        );
      case "New exercise":
        return (
          <NewExercise
            library={d.library}
            name={custom}
            add={(e) => addExercise(e, true)}
          />
        );
      case "Exercise options": {
        if (!b || !draft) return null;
        const move = (by: number) => {
          const blocks = [...draft.blocks];
          blocks.splice(ix, 1);
          blocks.splice(ix + by, 0, b);
          change({ ...draft, blocks });
          close();
        };
        const hasLog = b.sets.some((s) => s.done);
        return (
          <>
            <h3>{b.name}</h3>
            <label>
              Exercise notes
              <textarea
                value={b.note}
                onChange={(e) =>
                  updateBlock(ix, { ...b, note: e.target.value })
                }
              />
            </label>
            <div className="actions">
              <button
                className="secondary"
                disabled={!ix}
                onClick={() => move(-1)}
              >
                <ArrowUp />
                Move up
              </button>
              <button
                className="secondary"
                disabled={ix === draft.blocks.length - 1}
                onClick={() => move(1)}
              >
                <ArrowDown />
                Move down
              </button>
            </div>
            {hasLog && (
              <p>Undo logged sets before swapping or removing this exercise.</p>
            )}
            <button
              className="secondary wide"
              disabled={hasLog}
              onClick={() => {
                setSwap(true);
                show("Swap exercise");
              }}
            >
              <Repeat2 />
              Swap exercise
            </button>
            <button
              className="danger wide"
              disabled={hasLog}
              onClick={() => {
                change({
                  ...draft,
                  blocks: draft.blocks.filter((_, i) => ix !== i),
                });
                close();
              }}
            >
              Remove exercise
            </button>
            {button("Done", close)}
          </>
        );
      }
      case "Set options":
        return (
          b && (
            <>
              {button(
                b.sets[ri].warm ? "Make working set" : "Mark as warm-up",
                () => {
                  updateRow(ix, ri, { warm: !b.sets[ri].warm });
                  close();
                },
              )}
              {b.sets.length > 1 ? (
                button(
                  "Remove set",
                  () => {
                    updateBlock(ix, {
                      ...b,
                      sets: b.sets.filter((_, j) => j !== ri),
                    });
                    close();
                  },
                  true,
                )
              ) : (
                <p>Use exercise options to remove the entire exercise.</p>
              )}
            </>
          )
        );
      case "Start another?":
        return (
          <>
            <p>
              You already have a workout in progress. Finish or discard it
              before starting another.
            </p>
            {button("Resume workout", () => go("Workout"))}
          </>
        );
      case "Finish workout":
        return (
          active && (
            <>
              <p>
                {plural(completed(active), "completed set")} ·{" "}
                {clock((now - active.start) / 1000)}
              </p>
              {completed(active) < count(active) && (
                <p>Unchecked sets will be left out of your history.</p>
              )}
              {button("Save workout", finish)}
              <button className="secondary wide" onClick={close}>
                Keep training
              </button>
            </>
          )
        );
      case "Leave editor":
        return (
          <>
            <p>Your unsaved routine changes will be lost.</p>
            {button(
              "Discard changes",
              () => {
                if (calendarEditor) return closeScheduleEditor();
                edit(null);
                go("Routines");
              },
              true,
            )}
          </>
        );
      case "Discard workout":
        return (
          <>
            <p>This will erase the current session and all its sets.</p>
            {button(
              "Discard session",
              () => {
                commit({ active: null });
                go("Today");
              },
              true,
            )}
          </>
        );
      case "Delete workout":
        return (
          <>
            <p>Remove {detail?.name} from your workout history?</p>
            {button(
              "Delete permanently",
              () => {
                commit({
                  history: d.history.filter((h) => h.id !== detail?.id),
                });
                go("History");
              },
              true,
            )}
          </>
        );
      case "Delete routine":
        return (
          <>
            <p>Remove {selected?.name}? Completed workouts will be kept.</p>
            {button(
              "Delete routine",
              () => {
                commit({
                  routines: d.routines.filter((r) => r.id !== selected?.id),
                });
                go("Routines");
              },
              true,
            )}
          </>
        );
      case "Restore backup":
        return (
          backup && (
            <>
              <p>
                Replace {account ? "your synced account log" : "all local data"}
                , including any open workout, with{" "}
                {plural(backup.history.length, "workout")} and{" "}
                {plural(backup.routines.length, "routine")}, including the
                backup’s calendar, training plans, nutrition and water logs?
              </p>
              {button(
                "Replace local data",
                () => {
                  commit({
                    ...backup,
                    plans: backup.plans ?? [],
                    calendar: backup.calendar ?? {},
                    nutrition: backup.nutrition ?? emptyNutrition(),
                  });
                  go(backup.active ? "Workout" : "Today");
                  restore(null);
                  toast("Backup restored");
                },
                true,
              )}
            </>
          )
        );
      case "Account":
        return <Login />;
      case "Weigh in":
        return (
          <WeighIn
            d={d}
            today={today}
            save={(tracking) => {
              commit({ tracking });
              close();
              toast("Weight log updated");
            }}
          />
        );
      case "Profile & goals":
        return (
          <Goals
            d={d}
            today={today}
            save={(tracking) => {
              commit({ tracking });
              close();
              toast("Goals saved");
            }}
          />
        );
      case "Rest timer":
      case "Settings":
        return (
          <>
            {modal === "Settings" && (
              <>
                <label>
                  Units for new workouts
                  <select
                    value={d.unit}
                    onChange={(e) =>
                      commit({ unit: e.target.value === "lb" ? "lb" : "kg" })
                    }
                  >
                    <option value="lb">Pounds & miles</option>
                    <option value="kg">Kilograms & kilometers</option>
                  </select>
                </label>
              </>
            )}
            <label>
              Automatic rest after each set
              <select
                value={d.rest}
                onChange={(e) => commit({ rest: +e.target.value })}
              >
                {[0, 15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map(
                  (t) => (
                    <option value={t} key={t}>
                      {t ? clock(t) : "Off"}
                    </option>
                  ),
                )}
              </select>
            </label>
            {modal === "Rest timer" ? (
              <>
                <p>
                  Timers use elapsed time. Reopen Tempo to check after locking
                  your phone.
                </p>
                {d.rest > 0 &&
                  button("Start " + clock(d.rest), () => {
                    setTimer(d.rest);
                    close();
                  })}
                {button("Done", close)}
              </>
            ) : (
              <>
                <button
                  className="secondary wide"
                  onClick={() => show("Profile & goals")}
                >
                  {d.tracking.name ? d.tracking.name + " · " : ""}Profile &amp;
                  goals
                </button>
                {d.library.length > 0 && (
                  <button
                    className="secondary wide"
                    onClick={() => show("Custom exercises")}
                  >
                    Custom exercises
                  </button>
                )}
                {account ? (
                  cloud.controls
                ) : (
                  <button
                    className="secondary wide"
                    disabled={status !== "Saved on device"}
                    onClick={() => show("Account")}
                  >
                    Sign in or create account
                  </button>
                )}
                <h3>On this device</h3>
                <p>
                  {ready ? "Ready offline." : "Waiting for offline setup."}{" "}
                  {account
                    ? "Sync is enabled."
                    : "Your workouts stay in this installation."}{" "}
                  Export a backup before clearing browser data or switching
                  devices.
                </p>
                <div className="actions">
                  <button className="secondary" onClick={exportData}>
                    <Download />
                    Export
                  </button>
                  <label className="secondary">
                    <Upload />
                    Restore
                    <input
                      aria-label="Restore file"
                      type="file"
                      accept=".json,application/json"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) importData(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <h3>Install Tempo</h3>
                <p>
                  On iPhone, open in Safari and choose Share → Add to Home
                  Screen → Open as Web App. On Android, use Chrome’s menu → Add
                  to Home screen → Install.
                </p>
                <p>
                  Launch from the icon while online before your first workout.
                  Check here for “Ready offline.”
                </p>
                {button("Done", close)}
              </>
            )}
          </>
        );
    }
  }
  const logging = page === "Workout" || editing;
  return (
    <>
      {!logging && (
        <div className="head">
          <header>
            {brand}
            {nav}
            <button
              className="icon"
              aria-label="Settings"
              onClick={() => show("Settings")}
            >
              <Settings2 size={21} />
            </button>
          </header>
        </div>
      )}
      <main className={logging ? "logging" : ""}>
        {error && (
          <div className="error">
            {error}
            <button className="secondary" onClick={exportData}>
              Export backup
            </button>
          </div>
        )}
        {account && !logging && (
          <button className="link" onClick={() => show("Settings")}>
            {status === "Unsaved" ? status : cloud.label}
          </button>
        )}
        {!online && (
          <small className="offline">
            <WifiOff size={14} />
            Offline · {status}
          </small>
        )}
        {active && !logging && page !== "Today" && (
          <button className="resume" onClick={() => go("Workout")}>
            <Play size={16} />
            Resume {active.name} · {clock((now - active.start) / 1000)}
          </button>
        )}
        {page === "Today" && home()}
        {(page === "Routines" || (editing && calendarEditor)) && (
          <div hidden={editing}>
            <Train
              editWorkout={(r, accept) => {
                returnToSchedule({ accept });
                openEditor(r, true);
              }}
              key={trainKey}
              entry={entry}
              d={d}
              today={today}
              start={start}
              commit={commit}
            >
              {routines()}
            </Train>
          </div>
        )}
        {page === "Friends" && (
          <Suspense fallback={<p>Loading Friends…</p>}>
            <Friends
              club={club}
              signed={!!account}
              online={online}
              login={() => show("Account")}
              d={d}
              today={today}
              updates={updates}
              invitation={invitation}
              dismiss={() => invite("")}
              commit={commit}
              train={() => go("Routines")}
            />
          </Suspense>
        )}
        {page === "History" && history()}
        {page === "Food" && (
          <FoodDiary
            key={foodKey}
            d={d}
            toast={toast}
            commit={commit}
            today={today}
            first={foodPage}
          />
        )}
        {page === "Progress" && (
          <Progress
            save={(tracking) => commit({ tracking })}
            train={() => go("Routines")}
            d={d}
            today={today}
            goals={() => show("Profile & goals")}
            add={() => show("Weigh in")}
          />
        )}
        {page === "Preview" && selected && overview(selected)}
        {page === "Detail" && detail && overview(detail, detail)}
        {logging && logger()}
      </main>
      {page === "Workout" && !!active?.restEnd && (
        <div className="timer">
          <Timer size={20} />
          <strong>{rest > 0 ? "Rest " + clock(rest) : "Rest complete"}</strong>
          {rest > 0 && (
            <button onClick={() => setTimer(rest - 15)}>−15s</button>
          )}
          <button onClick={() => setTimer(Math.max(0, rest) + 15)}>+15s</button>
          <button aria-label="Skip rest" onClick={() => setTimer(0)}>
            <X size={21} />
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {modal && (
        <Sheet key={modal} name={modal} close={close}>
          {contents()}
        </Sheet>
      )}
    </>
  );
}
