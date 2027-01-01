import {
  convert,
  seconds,
  type Data,
  type Session,
  type Unit,
  type Mode,
} from "./model";

export type Measurement = { value: number; unit: Unit };
export type Tracking = {
  weights: Record<string, Measurement>;
  rests: Record<string, true>;
  goals: Record<string, number>;
  target?: Measurement;
  name?: string;
};
export const defaults = (): Tracking => ({ weights: {}, rests: {}, goals: {} });
export function dayKey(time: number) {
  const date = new Date(time);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
const epoch = (s: string) => Date.parse(s + "T00:00:00Z");
export const shift = (s: string, n: number) =>
  new Date(epoch(s) + n * 86400000).toISOString().slice(0, 10);
export const monday = (s: string) =>
  shift(s, -((new Date(epoch(s)).getUTCDay() + 6) % 7));
export const shortDate = (s: string) =>
  new Date(epoch(s)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
export const loggedDay = (s: Session) => s.day ?? dayKey(s.end);
export const inUnit = (m: Measurement, u: Unit) =>
  +convert(String(m.value), "lift", m.unit, u);
export const fmt = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 1 });
export function validateTracking(t: Tracking) {
  const date = (k: string) =>
    /^\d{4}-\d\d-\d\d$/.test(k) &&
    Number.isFinite(epoch(k)) &&
    shift(k, 0) === k;
  const ok = (m: Measurement) =>
    m.value > 0 && Number.isFinite(m.value) && ["kg", "lb"].includes(m.unit);
  if (
    ![t.weights, t.rests, t.goals].every(
      (o) => o && typeof o === "object" && !Array.isArray(o),
    ) ||
    !Object.entries(t.weights).every(([k, v]) => date(k) && ok(v)) ||
    !Object.entries(t.rests).every(([k, v]) => date(k) && v === true) ||
    !Object.entries(t.goals).every(
      ([k, v]) =>
        date(k) && monday(k) === k && Number.isInteger(v) && v > 0 && v <= 7,
    ) ||
    (t.target !== undefined && !ok(t.target)) ||
    (t.name !== undefined && typeof t.name !== "string")
  )
    throw Error("Invalid tracking data");
}
// Only recovery dates that have arrived can protect a streak. Respect the
// original window of an archived program and any manual overrides.
export function scheduledRest(d: Data, today: string) {
  const rest = new Set<string>();
  const plans = d.plans ?? [];
  for (const [i, plan] of plans.entries()) {
    const until = shift(plan.start, plan.p.weeks * 7);
    const replacement = plans[i - 1]?.start;
    const occupied = new Set(plan.slots.map((s) => s.day));
    // Pre-0.5.2 programs stored their workout dates only.
    const dates =
      plan.recoveryDays ??
      Array.from({ length: plan.p.weeks * 7 }, (_, n) => shift(plan.start, n));
    for (const day of dates)
      if (
        day <= today &&
        day >= plan.start &&
        day < until &&
        (!replacement || day < replacement) &&
        (!plan.endedOn || day < plan.endedOn) &&
        !occupied.has(day)
      )
        rest.add(day);
  }
  // A skipped entry can share a date with its replacement. Apply the live
  // rest last so a sync that reorders calendar keys cannot change the streak.
  const manual = Object.values(d.calendar ?? {});
  for (const a of manual) rest.delete(a.day);
  for (const a of manual)
    if (a.day <= today && a.workout === null && !a.skipped) rest.add(a.day);
  return rest;
}
export function toggleRest(t: Tracking, day: string): Tracking {
  const rests = { ...t.rests };
  if (rests[day]) delete rests[day];
  else rests[day] = true;
  return { ...t, rests };
}
export function consistency(d: Data, today: string) {
  const t = d.tracking,
    counts: Record<string, number> = {},
    weeks: Record<string, number> = {};
  const days = new Set([...Object.keys(t.weights), ...Object.keys(t.rests)]);
  for (const entry of Object.values(d.nutrition?.entries ?? {}))
    days.add(entry.day);
  for (const h of d.history) {
    const key = loggedDay(h),
      w = monday(key);
    days.add(key);
    counts[key] = (counts[key] ?? 0) + 1;
    weeks[w] = (weeks[w] ?? 0) + 1;
  }
  const week = monday(today),
    goals = Object.keys(t.goals).sort().reverse();
  const goalOn = (key: string) =>
    t.goals[goals.find((g) => g <= key) ?? ""] ?? 3;
  const restDays = scheduledRest(d, today);
  // A planned rest without a check-in bridges a gap but earns no extra day.
  // A meal or explicit check-in on that date counts once, just like training.
  function streakThrough(end: string, limit = Infinity) {
    let n = 0;
    for (let s = end; n < limit; s = shift(s, -1)) {
      if (days.has(s)) n++;
      else if (!restDays.has(s)) break;
    }
    return n;
  }
  const daily = streakThrough(days.has(today) ? today : shift(today, -1));
  const earnedSeven = () =>
    [...days].some((day) => day <= today && streakThrough(day, 7) === 7);
  let weekly = 0;
  const reached = (w: string) => (weeks[w] ?? 0) >= goalOn(w);
  for (
    let s = reached(week) ? week : shift(week, -7);
    reached(s);
    s = shift(s, -7)
  )
    weekly++;
  return {
    daily,
    restDays,
    earnedSeven,
    weekly,
    counts,
    goal: goalOn(week),
    week,
    done: weeks[week] ?? 0,
    days,
  };
}
export function weightPoints(t: Tracking, u: Unit) {
  const list = Object.keys(t.weights)
    .sort()
    .map((day) => ({ day, value: inUnit(t.weights[day], u) }));
  return list.map((p, i) => {
    const begin = shift(p.day, -6);
    let total = 0,
      n = 0;
    for (let j = i; j >= 0 && list[j].day >= begin; j--) {
      total += list[j].value;
      n++;
    }
    return { ...p, average: total / n };
  });
}
export function performances(
  history: Session[],
  name: string,
  mode: Mode,
  unit: Unit,
) {
  const points = [];
  for (const h of history) {
    const rows = h.blocks
      .filter((b) => b.name === name && b.mode === mode)
      .flatMap((b) => b.sets)
      .filter((r) => r.done && !r.warm);
    if (!rows.length) continue;
    const values = rows.map((r) => ({
      a: +convert(r.a, mode, h.unit, unit),
      b: mode === "time" || mode === "distance" ? seconds(r.b) : +r.b,
    }));
    const duration = values.reduce((n, r) => n + r.b, 0),
      distance = values.reduce((n, r) => n + r.a, 0);
    const best = Math.max(...values.map((r) => r.a));
    const estimates = values
      .filter((r) => r.b <= 10 && r.a > 0)
      .map((r) => (r.b === 1 ? r.a : r.a * (1 + r.b / 30)));
    points.push({
      day: loggedDay(h),
      load: best,
      reps: Math.max(...values.map((r) => r.b)),
      atLoad: Math.max(...values.filter((r) => r.a === best).map((r) => r.b)),
      estimate: estimates.length ? Math.max(...estimates) : null,
      assist: Math.min(...values.map((r) => r.a)),
      volume: values.reduce((n, r) => n + r.a * r.b, 0),
      duration,
      distance,
      pace: distance ? duration / distance : 0,
    });
  }
  return points.reverse();
}
export function totals(list: Session[], unit: Unit) {
  const groups: Record<string, number> = {},
    frequency = new Map<string, number>();
  let duration = 0,
    volume = 0,
    sets = 0;
  for (const h of list) {
    duration += Math.max(0, h.end - h.start) / 1000;
    const seen = new Set<string>();
    for (const b of h.blocks) {
      for (const r of b.sets) {
        if (!r.done || r.warm) continue;
        seen.add(b.name);
        sets++;
        groups[b.group] = (groups[b.group] ?? 0) + 1;
        if (b.mode === "lift")
          volume += +convert(r.a, b.mode, h.unit, unit) * +r.b;
      }
    }
    for (const n of seen) frequency.set(n, (frequency.get(n) ?? 0) + 1);
  }
  return {
    duration,
    volume,
    sets,
    groups: Object.entries(groups).sort((a, b) => b[1] - a[1]),
    top: [...frequency].sort((a, b) => b[1] - a[1])[0],
  };
}
