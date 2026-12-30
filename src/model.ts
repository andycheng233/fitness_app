import { type Nutrition, validateNutrition } from "./nutrition";
import { validatePlans, type Program, type CheckIn } from "./planTypes";
import { defaults, dayKey, validateTracking, type Tracking } from "./stats";
import Dexie, { type Table } from "dexie";

export const modes = {
  lift: "Weight × reps",
  body: "Bodyweight × reps",
  assist: "Assistance × reps",
  time: "Duration",
  distance: "Distance & duration",
};
export type Mode = keyof typeof modes;
export type Unit = "lb" | "kg";
export type Exercise = { name: string; group: string; mode: Mode };
export type Row = { a: string; b: string; warm: boolean; done: boolean };
export type Block = Exercise & {
  effort?: string;
  target?: string;
  reason?: string;
  expected?: number;
  ceiling?: number;
  sets: Row[];
  note: string;
};
export type Routine = {
  eventId?: string;
  slotId?: string;
  checkIn?: CheckIn;
  id: string;
  name: string;
  blocks: Block[];
  unit: Unit;
};
export type Session = Routine & {
  day?: string;
  zone?: string;
  start: number;
  end: number;
  restEnd: number;
  notes: string;
};
export type Appointment = {
  id: string;
  day: string;
  workout: Routine | null;
  series?: string;
  skipped?: boolean;
};
export type Data = {
  calendar?: Record<string, Appointment>;
  nutrition?: Nutrition;
  plans?: Program[];
  tracking: Tracking;
  revision: number;
  unit: Unit;
  rest: number;
  library: Exercise[];
  routines: Routine[];
  active: Session | null;
  history: Session[];
};
const groups: [string, Mode, string][] = [
  [
    "Chest",
    "lift",
    "Bench Press|Incline Bench Press|Dumbbell Bench Press|Incline Dumbbell Press|Chest Press Machine|Dumbbell Fly|Cable Fly|Pec Deck",
  ],
  [
    "Back",
    "lift",
    "Barbell Row|Seated Cable Row|Dumbbell Row|Lat Pulldown|Chest Supported Row|Deadlift|Straight Arm Pulldown|T-Bar Row|Face Pull",
  ],
  [
    "Legs",
    "lift",
    "Back Squat|Front Squat|Goblet Squat|Leg Press|Leg Extension|Leg Curl|Romanian Deadlift|Bulgarian Split Squat|Walking Lunge|Hip Thrust|Calf Raise|Hack Squat|Kettlebell Swing|Sumo Deadlift",
  ],
  [
    "Shoulders",
    "lift",
    "Overhead Press|Dumbbell Shoulder Press|Lateral Raise|Front Raise|Reverse Fly|Shrug",
  ],
  [
    "Arms",
    "lift",
    "Dumbbell Curl|Barbell Curl|Hammer Curl|Preacher Curl|Triceps Pushdown|Triceps Extension|Skull Crusher",
  ],
  [
    "Bodyweight",
    "body",
    "Push-Up|Pull-Up|Chin-Up|Dip|Air Squat|Burpee|Mountain Climber|Glute Bridge|Inverted Row",
  ],
  ["Assisted", "assist", "Assisted Pull-Up|Assisted Dip"],
  [
    "Core",
    "body",
    "Sit-Up|Crunch|Hanging Leg Raise|Russian Twist|Dead Bug|Bicycle Crunch",
  ],
  ["Core", "time", "Plank|Side Plank|Hollow Hold|Wall Sit"],
  [
    "Cardio",
    "distance",
    "Run|Walk|Cycling|Rowing|Swim|Treadmill|Hike|Elliptical",
  ],
  [
    "Timed",
    "time",
    "Jump Rope|Yoga|Stretching|Mobility|Basketball|Stair Climber|Rest|Interval",
  ],
  [
    "Bodyweight",
    "body",
    "Incline Push-Up|Knee Push-Up|Close-Grip Push-Up|Pike Push-Up|Prone Y Raise|Reverse Snow Angel|Split Squat|Reverse Lunge|Single-Leg Glute Bridge|Standing Calf Raise|Bird Dog|Step Back Squat|Superman|Scapular Push-Up",
  ],
  [
    "Legs",
    "lift",
    "Dumbbell Romanian Deadlift|Dumbbell Split Squat|Dumbbell Calf Raise|Dumbbell Front Squat|Kettlebell Deadlift|Kettlebell Squat",
  ],
  ["Chest", "lift", "Dumbbell Floor Press|Cable Chest Press"],
  ["Back", "lift", "Single Arm Cable Row|Kettlebell Row"],
  [
    "Shoulders",
    "lift",
    "Shoulder Press Machine|Cable Lateral Raise|Kettlebell Press",
  ],
  ["Arms", "lift", "Cable Curl|Dumbbell Triceps Extension"],
  [
    "Bands",
    "body",
    "Band Row|Band Chest Press|Band Curl|Band Squat|Band Pull-Apart|Band Press|Band Glute Bridge",
  ],
  [
    "Mobility",
    "time",
    "Cat-Cow|Hip Circles|Shoulder Circles|Ankle Rocks|Thoracic Rotations|Hip Rotations|Wrist Circles",
  ],
  [
    "Sport",
    "time",
    "Badminton|Tennis|Soccer|Volleyball|Pickleball|Dance|Pilates|Boxing|Climbing|Jog|Brisk Walk|March in Place",
  ],
];
export const catalog = groups.flatMap(([group, mode, names]) =>
  names.split("|").map((name) => ({ name, group, mode })),
);
export const id = () => crypto.randomUUID();
export const blank = (): Row => ({ a: "", b: "", done: false, warm: false });
export const block = (e: Exercise, n = 1): Block => ({
  ...e,
  note: "",
  sets: Array.from({ length: n }, blank),
});
const preset = (name: string, items: string[]): Routine => ({
  name,
  id: id(),
  unit: "lb",
  blocks: items.map((n) =>
    block(
      catalog.find((e) => e.name === n)!,
      3,
    ),
  ),
});
export const initial = (): Data => ({
  tracking: defaults(),
  revision: 0,
  unit: "lb",
  rest: 90,
  library: [],
  history: [],
  active: null,
  routines: [
    preset("Upper body", [
      "Bench Press",
      "Lat Pulldown",
      "Dumbbell Shoulder Press",
      "Seated Cable Row",
      "Dumbbell Curl",
      "Triceps Pushdown",
    ]),
    preset("Lower body", [
      "Back Squat",
      "Romanian Deadlift",
      "Leg Press",
      "Leg Curl",
      "Calf Raise",
    ]),
    preset("Full body", [
      "Goblet Squat",
      "Dumbbell Bench Press",
      "Dumbbell Row",
      "Overhead Press",
      "Plank",
    ]),
  ],
});
export const timed = (m: Mode) => m === "time" || m === "distance";
export function seconds(str: string) {
  if (!/^\d{1,4}(:[0-5]?\d){0,2}$/.test(str)) return 0;
  return str.split(":").reduce((n, x) => n * 60 + Number(x), 0);
}
export function clock(s: number) {
  const n = Math.max(0, Math.floor(s)),
    f = (x: number) => String(x).padStart(2, "0");
  return (
    (n >= 3600 ? Math.floor(n / 3600) + ":" : "") +
    f(Math.floor(n / 60) % 60) +
    ":" +
    f(n % 60)
  );
}
export const valid = (m: Mode, r: Row) =>
  (timed(m) ? seconds(r.b) > 0 : Number(r.b) > 0 && Number.isInteger(+r.b)) &&
  (m === "body" ||
    m === "time" ||
    (r.a.trim() !== "" && +r.a >= 0 && (m !== "distance" || +r.a > 0)));
export const weight = (m: Mode, u: Unit) =>
  m === "distance" ? (u === "lb" ? "mi" : "km") : u;
export function convert(value: string, m: Mode, from: Unit, to: Unit) {
  if (!value || from === to) return value;
  const scale = m === "distance" ? 1.609344 : 0.45359237;
  return String(
    Math.round(+value * (from === "lb" ? scale : 1 / scale) * 100) / 100,
  );
}
export function summary(r: Row, m: Mode, u: Unit) {
  const a = r.a !== "" ? r.a + " " + weight(m, u) : "";
  if (timed(m))
    return [a, r.b ? clock(seconds(r.b)) : ""].filter(Boolean).join(" · ");
  return [a, r.b ? r.b + (m === "body" ? " reps" : "") : ""]
    .filter(Boolean)
    .join(" × ");
}
export function previous(d: Pick<Data, "history">, e: Exercise, unit: Unit) {
  for (const h of d.history) {
    const found = h.blocks.find((b) => b.name === e.name && b.mode === e.mode);
    if (found)
      return found.sets.map((r) => ({
        ...r,
        a: convert(r.a, e.mode, h.unit, unit),
        done: false,
      }));
  }
  return [];
}
export function prepare(d: Data, b: Block, from: Unit, unit: Unit): Block {
  const past = previous(d, b, unit);
  return {
    ...b,
    sets: b.sets.map((s, i) => {
      const prev = past[i]?.warm === s.warm ? past[i] : undefined;
      return {
        ...s,
        done: false,
        a: convert(s.a, b.mode, from, unit) || prev?.a || "",
        b: s.b || prev?.b || "",
      };
    }),
  };
}
export const count = (s: Routine) =>
  s.blocks.reduce((n, b) => n + b.sets.length, 0);
export const completed = (s: Session) =>
  s.blocks.flatMap((b) => b.sets).filter((r) => r.done).length;
export function records(s: Session, history: Session[]) {
  const best = new Map<string, number>();
  for (const h of history)
    for (const b of h.blocks)
      if (b.mode === "lift") {
        for (const r of b.sets)
          if (r.done && !r.warm)
            best.set(
              b.name,
              Math.max(
                best.get(b.name) ?? 0,
                +convert(r.a, "lift", h.unit, s.unit),
              ),
            );
      }
  return [
    ...new Set(
      s.blocks
        .filter(
          (b) =>
            b.mode === "lift" &&
            b.sets.some(
              (r) => r.done && !r.warm && +r.a > (best.get(b.name) ?? 0),
            ),
        )
        .map((b) => b.name),
    ),
  ];
}
export function upgrade(d: Data): Data {
  return {
    ...d,
    tracking: d.tracking ?? defaults(),
    history: d.history.map((h) => (h.day ? h : { ...h, day: dayKey(h.end) })),
  };
}
// One atomic snapshot keeps a finished workout and removal of the live draft together.
const db = new Dexie("tempo-workout-v1");
db.version(1).stores({ state: "key" });
export type Snapshot = { version: string; payload: Data };
export type Stored = {
  key: string;
  data: Data;
  base?: Snapshot;
  pending?: Snapshot;
};
const state: Table<Stored, string> = db.table("state");
export async function read(key = "local"): Promise<Stored> {
  const record = await state.get(key);
  return { ...record, key, data: upgrade(record?.data ?? initial()) };
}
export async function save(data: Data, key = "local", base?: Snapshot) {
  await db.transaction("rw", state, async () => {
    const stored = await state.get(key);
    if ((stored?.data.revision ?? 0) !== data.revision - 1)
      throw Error(
        "Another window edited this log. Reopen the app to see the latest save.",
      );
    await state.put({
      key,
      data,
      base: base ?? stored?.base,
      ...(!base && stored?.pending ? { pending: stored.pending } : {}),
    });
  });
}
// Record the exact outgoing version before sending it. On a lost response or
// a reload, a matching server version proves this was our own write.
export async function rememberUpload(key: string, pending: Snapshot) {
  await db.transaction("rw", state, async () => {
    const row = await state.get(key);
    if (!row || row.data.revision !== pending.payload.revision)
      throw Error("Another window edited this log.");
    await state.put({ ...row, pending });
  });
}
export async function clearSignedInCache(key: string) {
  if (key.startsWith("account:")) await state.delete(key);
}
export function validateBackup(raw: unknown): Data {
  const d = raw as Data;
  const str = (v: unknown) => typeof v === "string";
  const unit = (v: string) => v === "kg" || v === "lb";
  const ex = (e: Exercise) =>
    str(e.name) &&
    !!e.name.trim() &&
    str(e.group) &&
    Object.hasOwn(modes, e.mode);
  const routine = (r: Routine, finished = false) =>
    str(r.id) &&
    str(r.name) &&
    (r.eventId === undefined || str(r.eventId)) &&
    (r.slotId === undefined || str(r.slotId)) &&
    (r.checkIn === undefined ||
      [
        r.checkIn.energy,
        r.checkIn.soreness,
        r.checkIn.sleep,
        r.checkIn.motivation,
      ].every(str)) &&
    unit(r.unit) &&
    Array.isArray(r.blocks) &&
    r.blocks.every(
      (b: Block) =>
        ex(b) &&
        str(b.note) &&
        [b.effort, b.target, b.reason].every(
          (v) => v === undefined || str(v),
        ) &&
        [b.expected, b.ceiling].every(
          (v) => v === undefined || Number.isFinite(v),
        ) &&
        Array.isArray(b.sets) &&
        b.sets.length &&
        b.sets.every(
          (s: Row) =>
            str(s.a) &&
            str(s.b) &&
            typeof s.done === "boolean" &&
            typeof s.warm === "boolean" &&
            (!finished || s.done) &&
            (!s.done || valid(b.mode, s)),
        ),
    );
  const session = (s: Session, finished = false) =>
    routine(s, finished) &&
    str(s.notes) &&
    [s.start, s.end, s.restEnd].every(Number.isFinite);
  if (
    !unit(d.unit) ||
    !Number.isInteger(d.rest) ||
    d.rest < 0 ||
    !d.library.every(ex) ||
    !d.routines.every((r) => routine(r)) ||
    !d.history.every((h) => session(h, true)) ||
    !(d.active === null || session(d.active))
  )
    throw Error("Invalid backup");
  const next = upgrade(d);
  validateTracking(next.tracking);
  validatePlans(next.plans);
  if (next.calendar !== undefined) {
    const c = next.calendar;
    const occupied = new Set<string>();
    const plan = next.plans?.[0];
    if (plan && !plan.endedOn)
      for (const s of plan.slots) if (!s.skipped) occupied.add(s.day);
    if (!c || typeof c !== "object" || Array.isArray(c))
      throw Error("Invalid calendar");
    for (const [key, a] of Object.entries(c)) {
      if (
        !key ||
        key !== a.id ||
        !/^\d{4}-\d\d-\d\d$/.test(a.day) ||
        !Number.isFinite(Date.parse(a.day)) ||
        new Date(a.day).toISOString().slice(0, 10) !== a.day ||
        (a.series !== undefined && !str(a.series)) ||
        (a.skipped !== undefined && typeof a.skipped !== "boolean") ||
        (a.workout !== null &&
          (!routine(a.workout) ||
            !a.workout.name.trim() ||
            !a.workout.blocks.length ||
            a.workout.blocks.some((b) => b.sets.some((s) => s.done)))) ||
        (!a.skipped && occupied.has(a.day))
      )
        throw Error("Invalid calendar entry");
      if (!a.skipped) occupied.add(a.day);
    }
  }
  validateNutrition(next.nutrition);
  for (const h of next.history)
    if (
      !h.day ||
      !/^\d{4}-\d\d-\d\d$/.test(h.day) ||
      !Number.isFinite(Date.parse(h.day))
    )
      throw Error("Invalid workout date");
  return next;
}
