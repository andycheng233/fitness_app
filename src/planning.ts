import {
  blank,
  catalog,
  clock,
  convert,
  id,
  seconds,
  timed,
  weight,
  type Block,
  type Data,
  type Exercise,
  type Routine,
  type Unit,
} from "./model";
import { consistency, loggedDay, monday, shift } from "./stats";
import {
  days,
  gear,
  goals,
  muscles,
  type CheckIn,
  type Move,
  type Prefs,
  type Program,
  type Slot,
} from "./planTypes";
export const weekday = (s: string) =>
  days[(new Date(s + "T00:00Z").getUTCDay() + 6) % 7];
export const defaultPrefs = (unit: Unit, count: number): Prefs => ({
  distanceKm: 0,
  request: "",
  goals: ["General fitness"],
  level: "Beginner",
  location: "Gym",
  equipment: gear.slice(0, 8),
  focus: [],
  favorites: [],
  avoid: [],
  limits: "",
  split: "Auto",
  cardio: "Run",
  activity: "",
  minutes: 45,
  count,
  available: [...days],
  noLegs: [],
  lengths: {},
  weeks: 4,
  intensity: "Moderate",
  step: unit === "lb" ? 5 : 2.5,
  unit,
  events: {},
});
export const chooseLocation = (location: string) => ({
  location,
  equipment:
    location === "Gym"
      ? gear.slice(0, 8)
      : location === "Home"
        ? [gear[0], gear[5]]
        : [],
});
export function parseRequest(p: Prefs) {
  // Match only a small vocabulary. Profile fields remain editable before scheduling.
  const q = p.request.toLowerCase().replaceAll("’", "'");
  const next = { ...p, events: { ...p.events } };
  const found = [
    /strength|strong|lift|bench/,
    /muscle|hypertrophy|bulk/,
    /endurance|run|5k|10k|cardio|cycl|swim/,
    /mobility|flexib/,
    /athletic|performance/,
    /fat loss|lose weight/,
    /fitness/,
  ]
    .map((re, i) => ({ index: q.search(re), name: goals[i] }))
    .filter((g) => g.index >= 0)
    .sort((a, b) => a.index - b.index);
  if (found.length) next.goals = found.map((g) => g.name);
  const km = q.match(/\b(\d+(?:\.\d+)?)\s*k(?:m)?\b/);
  if (km) next.distanceKm = Math.min(1000, +km[1]);
  if (/weekdays/.test(q)) {
    next.available = days.slice(0, 5);
    next.count = 5;
  }
  const times = q.match(
    /\b(once|twice|one|two|three|four|five|six|seven|[1-7])\s*(days?|times?|x|a week|per week)/,
  );
  if (times)
    next.count =
      Number(times[1]) ||
      (
        {
          once: 1,
          twice: 2,
          one: 1,
          two: 2,
          three: 3,
          four: 4,
          five: 5,
          six: 6,
          seven: 7,
        } as Record<string, number>
      )[times[1]];
  const minutes = q.match(/\b(\d+)\s*[- ]?min/);
  if (minutes) next.minutes = Math.min(180, Math.max(10, +minutes[1]));
  if (/dumbbells? only|only dumbbells?/.test(q))
    Object.assign(next, { location: "Home", equipment: [gear[0]] });
  if (/no equipment|bodyweight only/.test(q))
    Object.assign(next, chooseLocation("Travel"));
  if (/push.*pull.*legs/.test(q)) next.split = "Push / pull / legs";
  else if (/upper.*lower/.test(q)) next.split = "Upper / lower";
  else if (/full body/.test(q)) next.split = "Full body";
  if (/beginner/.test(q)) next.level = "Beginner";
  const targets = muscles.filter((m) =>
    new RegExp("\\b" + m.toLowerCase() + "s?\\b").test(q),
  );
  if (targets.length) next.focus = targets;
  if (/no bench|avoid bench/.test(q))
    next.avoid = [...new Set([...p.avoid, "Bench Press"])];
  else if (/bench/.test(q))
    next.favorites = [...new Set([...p.favorites, "Bench Press"])];
  if (/cycl/.test(q)) {
    next.cardio = "Cycling";
    next.equipment = [...new Set([...next.equipment, "Bike"])];
  }
  if (/swim/.test(q)) {
    next.cardio = "Swim";
    next.equipment = [...new Set([...next.equipment, "Pool"])];
  }
  for (const day of days) {
    const part = q
      .split(/,|\band\b|\.|;/)
      .find((t) => new RegExp("\\b" + day.toLowerCase()).test(t));
    if (!part) continue;
    if (/(don't|avoid|no |skip).*legs?/.test(part))
      next.noLegs = [...new Set([...next.noLegs, day])];
    const sport = catalog.find(
      (e) =>
        (e.group === "Sport" || ["Basketball", "Yoga"].includes(e.name)) &&
        part.includes(e.name.toLowerCase()),
    );
    if (sport && !/(don't|avoid|no |skip)/.test(part))
      next.events[day] = sport.name;
  }
  return { ...next, count: Math.max(next.count, fixed(next).length) };
}
export const fixed = (p: Prefs) => days.filter((day) => p.events[day]?.trim());
export function issue(p: Prefs) {
  const busy = fixed(p);
  if (busy.length > p.count)
    return "Increase your weekly sessions or remove a fixed activity.";
  if (new Set([...busy, ...p.available]).size < p.count)
    return "Choose more available days or fewer sessions.";
  if (!p.goals.length) return "Choose at least one goal.";
  if (p.goals.includes("Custom") && !p.activity.trim())
    return "Name your custom activity.";
  if (
    p.goals.includes("Endurance") &&
    (!allowed(find(p.cardio, []), p) || !p.cardio)
  )
    return "Choose a cardio activity that fits your equipment and exclusions.";
  if (p.goals.includes("Custom") && p.avoid.includes(p.activity.trim()))
    return "Your custom activity is excluded.";
  return "";
}
export const splitFor = (p: Prefs) =>
  p.split === "Auto"
    ? p.count - fixed(p).length >= 4 && p.goals.length === 1
      ? "Upper / lower"
      : "Full body"
    : p.split;
export type Reserved = Record<string, "workout" | "rest">;
export function schedule(
  p: Prefs,
  start: string,
  seed = 0,
  reserved: Reserved = {},
): Program {
  const busy = fixed(p);
  const indices = days.map((_, i) => weekday(shift(start, i)));
  const split = splitFor(p),
    cycle =
      split === "Upper / lower"
        ? ["Upper body", "Lower body"]
        : split === "Push / pull / legs"
          ? ["Push", "Pull", "Legs"]
          : ["Full body"];
  const slots: Slot[] = [];
  const recoveryDays: string[] = [];
  let lift = 0;

  const order =
    p.goals.length === 1
      ? p.goals
      : [p.goals[0], ...p.goals.slice(1), p.goals[0]];
  let n = 0;
  for (let week = 0; week < p.weeks; week++) {
    // Reserve manual dates first. Count workouts toward the weekly commitment,
    // but never generate over a manual rest day or an existing appointment.
    const booked = indices.map((_, i) => reserved[shift(start, i + week * 7)]);
    const chosen = indices.flatMap((key, i) =>
      booked[i] === "workout" || (!booked[i] && busy.includes(key)) ? [i] : [],
    );
    while (chosen.length < p.count) {
      const space = (i: number) =>
        Math.min(
          ...chosen.map((j) => Math.min(Math.abs(i - j), 7 - Math.abs(i - j))),
        );
      const next = indices
        .map((_, i) => i)
        .filter(
          (i) =>
            !booked[i] &&
            !chosen.includes(i) &&
            p.available.includes(indices[i]),
        )
        .sort((a, b) => space(b) - space(a))[0];
      if (next === undefined) break;
      chosen.push(next);
    }
    // Remember the original recovery dates. Removing a workout later should
    // leave an open date rather than silently converting it to planned rest.
    for (let i = 0; i < 7; i++)
      if (!booked[i] && !chosen.includes(i))
        recoveryDays.push(shift(start, i + week * 7));
    const free = chosen.filter(
      (i) => !booked[i] && !busy.includes(indices[i]),
    ).length;
    let idx = 0;
    for (const i of chosen.sort((a, b) => a - b)) {
      if (booked[i]) continue;
      const day = shift(start, i + week * 7),
        key = indices[i],
        event = p.events[key]?.trim();
      const goal =
        free < p.goals.length
          ? p.goals[n % p.goals.length]
          : order[idx % order.length];
      let focus = event || "";
      if (!event) {
        if (goal === "Mobility" || goal === "Custom") focus = goal;
        else if (
          goal === "Endurance" ||
          (["Fat loss", "Athletic performance"].includes(goal) &&
            idx % 2 === 1) ||
          (goal === "General fitness" && idx % 3 === 2)
        )
          focus = "Cardio";
        else {
          focus = cycle[lift % cycle.length];
          if (
            p.noLegs.includes(key) &&
            ["Legs", "Lower body", "Full body"].includes(focus)
          )
            focus = "Upper body";
          else lift++;
        }
        n++;
        idx++;
      }
      slots.push({
        day,
        id: id(),
        minutes: p.lengths[key] || p.minutes,
        focus,
        seed: seed + (idx % 2),
        ...(event ? { event } : {}),
      });
    }
  }
  return { id: id(), start, version: 1, p, slots, recoveryDays };
}
export function find(name: string, library: Exercise[]): Exercise {
  return (
    [...library, ...catalog].find(
      (e) => e.name.toLowerCase() === name.toLowerCase(),
    ) ?? { name, group: "Custom", mode: "time" }
  );
}
const primary: Record<string, string> = {};
for (const [muscle, list] of Object.entries({
  Chest:
    "Push-Up|Incline Push-Up|Knee Push-Up|Band Chest Press|Assisted Dip|Dip",
  Back: "Pull-Up|Chin-Up|Inverted Row|Band Row|Assisted Pull-Up|Reverse Snow Angel|Superman|Prone Y Raise",
  Shoulders:
    "Band Press|Band Pull-Apart|Pike Push-Up|Scapular Push-Up|Face Pull",
  Biceps:
    "Band Curl|Barbell Curl|Hammer Curl|Preacher Curl|Dumbbell Curl|Cable Curl",
  Triceps:
    "Close-Grip Push-Up|Skull Crusher|Triceps Pushdown|Triceps Extension|Dumbbell Triceps Extension",
  Quads:
    "Air Squat|Split Squat|Reverse Lunge|Wall Sit|Band Squat|Step Back Squat",
  Glutes:
    "Glute Bridge|Single-Leg Glute Bridge|Band Glute Bridge|Hip Thrust|Kettlebell Swing|Sumo Deadlift",
  Hamstrings:
    "Deadlift|Romanian Deadlift|Dumbbell Romanian Deadlift|Leg Curl|Kettlebell Deadlift",
  Calves: "Calf Raise|Standing Calf Raise|Dumbbell Calf Raise",
  Core: "Bird Dog|Mountain Climber",
}))
  for (const name of list.split("|")) primary[name] = muscle;
// Only suggest a group when the name describes a recognizable movement.
// A saved assignment (including an explicit opt-out) takes precedence.
const muscleNames: [RegExp, string][] = [
  [/\b(hamstrings?|leg curls?|romanian deadlifts?|rdls?)\b/, "Hamstrings"],
  [/\b(calf|calves)\b/, "Calves"],
  [/\b(glutes?|hip thrusts?|kickbacks? for glutes)\b/, "Glutes"],
  [/\b(quads?|squats?|lunges?|leg press|leg extensions?)\b/, "Quads"],
  [
    /\b(crunch(es)?|abs?|abdominal|planks?|sit ups?|leg raises?|pallof|core)\b/,
    "Core",
  ],
  [
    /\b(delts?|deltoids?|shoulders?|lateral raises?|front raises?|overhead press|reverse pec deck|reverse fl(y|ies)|face pulls?)\b/,
    "Shoulders",
  ],
  [/\b(triceps?|push ?downs?|skull ?crushers?)\b/, "Triceps"],
  [/\b(chest|pecs?|bench press|push ?ups?)\b/, "Chest"],
  [/\b(back|lats?|pulldowns?|pull ups?|chin ups?|rows?|shrugs?)\b/, "Back"],
  [
    /\b(biceps?|hammer curls?|preacher curls?|cable curls?|dumbbell curls?|barbell curls?)\b/,
    "Biceps",
  ],
];
export function suggestMuscle(name: string) {
  const normal = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return muscleNames.find(([match]) => match.test(normal))?.[1] ?? "";
}
export function loggedMuscle(e: Exercise, library: Exercise[]) {
  const entry = library.find((x) => x.name === e.name && x.mode === e.mode);
  return muscle(entry ?? e);
}
export const muscle = (e: Exercise) =>
  Object.hasOwn(primary, e.name)
    ? primary[e.name]
    : e.group === "Legs"
      ? "Quads"
      : muscles.includes(e.group)
        ? e.group
        : e.group === "Custom"
          ? suggestMuscle(e.name)
          : "";
export function requires(e: Exercise) {
  const n = e.name;
  const requirements: string[] = [];
  if (
    /Dumbbell|Lateral Raise|Front Raise|Reverse Fly|Hammer Curl|^Triceps Extension|Shrug|Walking Lunge|Chest Supported/.test(
      n,
    ) &&
    !n.includes("Cable")
  )
    requirements.push(gear[0]);
  if (
    /Barbell|^Bench Press|^Incline Bench Press|^Back Squat|^Front Squat|^Overhead Press|^Hip Thrust|^Skull Crusher|^Deadlift|^Romanian Deadlift|Sumo Deadlift/.test(
      n,
    )
  )
    requirements.push(gear[1]);
  if (
    /Bench|Incline Dumbbell|Dumbbell Fly|Bulgarian|Chest Supported|Hip Thrust|Skull Crusher/.test(
      n,
    )
  )
    requirements.push(gear[2]);
  if (
    /Machine|Pec Deck|T-Bar|Leg Press|Leg Extension|Leg Curl|Hack Squat|^Calf Raise|Preacher|Assisted|Treadmill|Elliptical|Rowing|Stair Climber|^Dip$/.test(
      n,
    )
  )
    requirements.push(gear[3]);
  if (/Cable|Pulldown|Pushdown|Face Pull/.test(n)) requirements.push(gear[4]);
  if (n.startsWith("Band ")) requirements.push(gear[5]);
  if (/^(Pull-Up|Chin-Up|Hanging Leg Raise|Inverted Row)$/.test(n))
    requirements.push(gear[6]);
  if (n === "Bulgarian Split Squat") requirements.push(gear[0]);
  if (n.includes("Kettlebell")) requirements.push(gear[7]);
  if (n === "Cycling") requirements.push(gear[8]);
  if (n === "Swim") requirements.push(gear[9]);
  if (n === "Jump Rope") requirements.push(gear[10]);
  return requirements;
}
const lower = muscles.slice(6);
export function allowed(e: Exercise, p: Prefs, s?: Slot) {
  return (
    !p.avoid.some((n) => n.toLowerCase() === e.name.toLowerCase()) &&
    requires(e).every((k) => (s?.equipment ?? p.equipment).includes(k)) &&
    !(s && p.noLegs.includes(weekday(s.day)) && lower.includes(muscle(e)))
  );
}
export function fits(e: Exercise, focus: string) {
  const target = muscle(e);
  if (!target) return false;
  if (focus === "Upper body") return !lower.includes(target);
  if (focus === "Legs" || focus === "Lower body") return lower.includes(target);
  if (focus === "Push")
    return ["Chest", "Shoulders", "Triceps"].includes(target);
  if (focus === "Pull") return ["Back", "Biceps"].includes(target);
  if (focus === "Core") return target === "Core";
  return true;
}
export const warmup = (s: Slot) => Math.min(5, Math.floor(s.minutes / 5));
const rest = (d: Data) => Math.max(30, d.rest);
export const cost = (m: Move, d: Data) =>
  m.n * (m.seconds || 40) + (m.n - 1) * rest(d) + 30;
export const estimate = (s: Slot, moves: Move[], d: Data) =>
  warmup(s) + Math.ceil(moves.reduce((a, m) => a + cost(m, d), 0) / 60);
export function goalMove(e: Exercise, p: Prefs, s: Slot): Move {
  const strength =
    ["Strength", "Athletic performance"].includes(p.goals[0]) &&
    e.mode === "lift" &&
    /Press|Squat|Deadlift|Row/.test(e.name);
  const light = (s.intensity ?? p.intensity) === "Easy";
  const sets = light
    ? 1
    : (p.level === "Beginner" ? 2 : 3) +
      ((s.intensity ?? p.intensity) === "Challenging" ? 1 : 0);
  return {
    name: e.name,
    n: timed(e.mode) ? 1 : sets,
    low: strength ? 5 : p.goals[0] === "Build muscle" ? 10 : 8,
    high: strength ? 8 : p.goals[0] === "Build muscle" ? 15 : 12,
    seconds: timed(e.mode)
      ? muscle(e)
        ? 30
        : Math.max(60, (s.minutes - warmup(s)) * 60 - 30)
      : 0,
  };
}
export function movesFor(d: Data, p: Prefs, s: Slot): Move[] {
  if (s.moves)
    return s.moves.filter((m) => allowed(find(m.name, d.library), p, s));
  const custom =
    s.event || (s.focus === "Custom" ? s.title || p.activity.trim() : "");
  const valid = (e: Exercise) => allowed(e, p, s);
  if (s.routine) {
    const r = d.routines.find((r) => r.id === s.routine);
    return (
      r?.blocks.filter(valid).map((b) => {
        const row = b.sets.find((r) => !r.warm);
        const n = Math.min(10, b.sets.filter((r) => !r.warm).length);
        const m = goalMove(b, p, s);
        const reps = Number(row?.b);
        return {
          ...m,
          n: n || 1,
          ...(timed(b.mode)
            ? { seconds: Math.min(10800, seconds(row?.b || "") || m.seconds) }
            : Number.isInteger(reps) && reps >= 1 && reps <= 100
              ? { low: reps, high: reps }
              : {}),
        };
      }) ?? []
    );
  }
  if (!custom && s.focus === "Custom") return [];
  if (custom || s.focus === "Cardio") {
    const e = find(custom || s.title || p.cardio, d.library);
    return e.name && valid(e) ? [goalMove(e, p, s)] : [];
  }
  const all = [...d.library, ...catalog].filter(valid);
  const favorites = (e: Exercise) => p.favorites.includes(e.name);
  if (s.focus === "Mobility") {
    const choices = all
      .filter((e) => e.group === "Mobility")
      .sort((a, b) => Number(favorites(b)) - Number(favorites(a)));
    const count = Math.min(choices.length, Math.ceil(s.minutes / 3));
    return choices.slice(0, count).map((e) => ({
      ...goalMove(e, p, s),
      seconds: Math.floor(((s.minutes - warmup(s)) * 60) / count) - 30,
    }));
  }
  const candidates = all.filter(
    (e) => fits(e, s.focus) && !["Burpee", "Wall Sit"].includes(e.name),
  );
  const priority = (m: string) =>
    p.focus.includes(m) ||
    candidates.some((e) => muscle(e) === m && favorites(e));
  const order = [
    "Quads",
    "Chest",
    "Back",
    "Hamstrings",
    "Shoulders",
    "Core",
    "Glutes",
    "Biceps",
    "Triceps",
    "Calves",
  ];
  if (s.seed % 2)
    order.splice(
      0,
      7,
      "Back",
      "Glutes",
      "Chest",
      "Quads",
      "Shoulders",
      "Core",
      "Hamstrings",
    );
  order.sort((a, b) => Number(priority(b)) - Number(priority(a)));
  const pool: Exercise[] = [];
  for (const key of order) {
    const preference = (e: Exercise) =>
      (favorites(e) ? 4 : 0) + (e.mode === "lift" ? 1 : 0);
    const options = candidates
      .filter((e) => muscle(e) === key)
      .sort((a, b) => preference(b) - preference(a));
    if (!options.length) continue;
    const offset = favorites(options[0])
      ? 0
      : Math.floor(s.seed / 2) % options.length;
    pool.push(...options.slice(offset), ...options.slice(0, offset));
  }
  const moves: Move[] = [];
  let budget = (s.minutes - warmup(s)) * 60;
  for (let i = 0; i < 4; i++)
    for (const key of order) {
      const e = pool.filter((o) => muscle(o) === key)[i];
      if (
        !e ||
        moves.some((m) => m.name === e.name) ||
        moves.length >= ((s.intensity ?? p.intensity) === "Easy" ? 5 : 8)
      )
        continue;
      const m = goalMove(e, p, s);
      while (m.n > 1 && cost(m, d) > budget) m.n--;
      if (cost(m, d) > budget) continue;
      moves.push(m);
      budget -= cost(m, d);
    }
  return moves;
}
export function suggestion(d: Data, p: Prefs, s: Slot, m: Move): Block {
  const e = find(m.name, d.library);
  const prior = d.history
    .flatMap((h) =>
      h.blocks
        .filter((b) => b.name === e.name && b.mode === e.mode)
        .map((b) => ({
          b,
          unit: h.unit,
          sets: b.sets.filter((r) => r.done && !r.warm),
        })),
    )
    .filter((h) => h.sets.length);
  const last = prior[0];
  const easy = (s.intensity ?? p.intensity) === "Easy";
  let a = "",
    b = String(m.low),
    reason =
      e.mode === "body"
        ? "Start at the low end and log actual reps."
        : "Choose your starting load. No previous working sets.";
  const target = timed(e.mode)
    ? clock(m.seconds)
    : m.low + (m.low === m.high ? "" : "–" + m.high) + " reps";
  if (timed(e.mode)) {
    b = clock(m.seconds);
    reason =
      "Time budget after warm-up and transitions. Log actual time" +
      (e.mode === "distance" ? " and distance." : ".");
    if (e.mode === "distance" && p.distanceKm && e.name === p.cardio)
      reason = "Goal · " + p.distanceKm + " km. " + reason;
    if (last) {
      const duration = last.sets.reduce((n, r) => n + seconds(r.b), 0);
      const distance = last.sets.reduce(
        (n, r) => n + Number(convert(r.a, e.mode, last.unit, d.unit)),
        0,
      );
      if (
        e.mode === "distance" &&
        distance > 0 &&
        p.distanceKm &&
        e.name === p.cardio
      ) {
        const km = Number(convert(String(distance), e.mode, d.unit, "kg"));
        reason =
          (km >= p.distanceKm
            ? "Distance goal reached. "
            : Math.round((km / p.distanceKm) * 100) +
              "% of distance goal last time. ") + reason;
      }
      reason =
        "Last time · " +
        clock(duration) +
        (distance > 0
          ? " · " + clock(duration / distance) + "/" + weight(e.mode, d.unit)
          : "") +
        ". " +
        reason;
    }
  } else if (last) {
    const load = last.sets.at(-1)!.a;
    a = convert(load, e.mode, last.unit, d.unit);
    const minimum = Math.min(...last.sets.map((r) => +r.b));
    const full = last.sets.length >= Math.max(last.b.expected ?? 0, m.n);
    const hit =
      full &&
      minimum >= Math.max(m.high, last.b.ceiling ?? 0) &&
      last.sets.every((r) => r.a === load);
    const effort = last.b.effort;
    const struggled = (x: typeof last) =>
      x.b.effort === "Failure" || x.sets.some((r) => +r.b < m.low);
    // Apply the available increment only after conversion, reversing direction for assistance.
    const increment = +convert(String(p.step), "lift", p.unit, d.unit);
    const sign = e.mode === "assist" ? -1 : 1;
    b = String(Math.max(m.low, Math.min(m.high, minimum)));
    reason = "Repeat your last working load and build consistent reps.";
    if (e.mode === "body") reason = "Repeat your last reps within this range.";
    if (easy || effort === "Failure" || struggled(last)) {
      b = String(m.low);
      reason = easy
        ? "Lighter session selected."
        : "Last session fell short or reached failure. Repeat the low end.";
      if (
        e.mode !== "body" &&
        (easy || effort === "Failure" || (prior[1] && struggled(prior[1]))) &&
        +a > 0 &&
        increment <= +a * 0.1
      ) {
        a = String(Math.round((+a - sign * increment) * 100) / 100);
        reason += " Try one easier increment.";
      }
    } else if (
      hit &&
      (effort === "Easy" || effort === "Moderate") &&
      e.mode !== "body"
    ) {
      if (+a > 0 && increment <= +a * 0.1) {
        a = String(Math.round((+a + sign * increment) * 100) / 100);
        b = String(m.low);
        reason =
          "All sets reached the top at " +
          effort.toLowerCase() +
          " effort. Try " +
          (sign > 0 ? "adding " : "reducing assistance by ") +
          increment +
          " " +
          d.unit +
          ".";
      } else
        reason =
          "You reached the top. The selected increment is large for this load. Hold or edit it.";
    } else if (full && minimum < m.high && effort && effort !== "Hard") {
      b = String(Math.max(m.low, minimum + 1));
      reason = "All sets completed. Try one more rep within the range.";
    } else if (!full)
      reason = "Fewer working sets last time. Repeat before progressing.";
  }
  return {
    ...e,
    note: "",
    target,
    reason,
    expected: m.n,
    ceiling: m.high,
    sets: Array.from({ length: m.n }, () => ({ ...blank(), a, b })),
  };
}
export function asRoutine(d: Data, p: Prefs, s: Slot, moves: Move[]): Routine {
  return {
    id: s.id,
    slotId: s.id,
    unit: d.unit,
    name:
      s.event ||
      s.title ||
      d.routines.find((r) => r.id === s.routine)?.name ||
      (s.focus === "Custom"
        ? p.activity
        : s.focus === "Cardio"
          ? p.cardio
          : s.focus),
    blocks: moves.map((m) => suggestion(d, p, s, m)),
  };
}
export const done = (d: Data, s: { id: string }) =>
  d.history.some((h) => h.slotId === s.id);
export function nextOpen(
  program: Program,
  today: string,
  reserved: Reserved = {},
) {
  const end = shift(program.start, program.p.weeks * 7);
  for (let date = today; date < end; date = shift(date, 1)) {
    const day = weekday(date);
    if (
      !reserved[date] &&
      program.p.available.includes(day) &&
      !program.slots.some((s) => s.day === date)
    )
      return date;
  }
  return "";
}
export const needsEase = (c: CheckIn) =>
  c.energy === "Low" ||
  c.sleep === "Poor" ||
  c.soreness === "High" ||
  c.motivation === "Low";
export function reducedGoal(d: Data, today: string) {
  const week = monday(today);
  const prev = [-7, -14].map((i) => consistency(d, shift(week, i)));
  const target = Math.max(...prev.map((w) => w.done));
  return prev.every((w) => w.done < w.goal) &&
    d.history.some((h) => loggedDay(h) < shift(week, -7)) &&
    target < consistency(d, today).goal
    ? Math.max(1, target)
    : 0;
}
