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
  let daily = 0,
    weekly = 0;
  for (
    let s = days.has(today) ? today : shift(today, -1);
    days.has(s);
    s = shift(s, -1)
  )
    daily++;
  const reached = (w: string) => (weeks[w] ?? 0) >= goalOn(w);
  for (
    let s = reached(week) ? week : shift(week, -7);
    reached(s);
    s = shift(s, -7)
  )
    weekly++;
  return {
    daily,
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
