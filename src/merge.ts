import { emptyNutrition } from "./nutrition";
import type { Data } from "./model";
import type { Program } from "./planTypes";

// PostgreSQL jsonb does not preserve object key order.
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const x = a as Record<string, unknown>,
    y = b as Record<string, unknown>;
  return (
    Object.keys(x).length === Object.keys(y).length &&
    Object.keys(x).every((k) => Object.hasOwn(y, k) && equal(x[k], y[k]))
  );
}
export class Conflict extends Error {}
function choose<T>(base: T, local: T, remote: T) {
  if (equal(base, local)) return remote;
  if (equal(base, remote) || equal(local, remote)) return local;
  throw new Conflict("Both devices changed the same entry.");
}
function byKey<T>(
  base: Record<string, T>,
  local: Record<string, T>,
  remote: Record<string, T>,
) {
  const result: Record<string, T> = {};
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const value = choose(base[k], local[k], remote[k]);
    if (value !== undefined)
      Object.defineProperty(result, k, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
  }
  return result;
}
function list<T>(key: (item: T) => string, base: T[], local: T[], remote: T[]) {
  const index = (items: T[]): Record<string, T> =>
    Object.fromEntries(items.map((v) => [key(v), v]));
  return Object.values(byKey(index(base), index(local), index(remote)));
}
function mergePlans(
  b: Program[] | undefined,
  l: Program[] | undefined,
  r: Program[] | undefined,
) {
  if (
    !b?.length ||
    !l?.length ||
    !r?.length ||
    b[0].id !== l[0].id ||
    b[0].id !== r[0].id ||
    b[0].endedOn ||
    l[0].endedOn ||
    r[0].endedOn
  )
    return choose(b, l, r);
  const without = (list: Program[]) => ({
    ...list[0],
    slots: [],
    older: list.slice(1),
  });
  const { older, ...plan } = choose(without(b), without(l), without(r));
  const slots = list((s) => s.id, b[0].slots, l[0].slots, r[0].slots).sort(
    (a, b) => a.day.localeCompare(b.day),
  );
  return [{ ...plan, slots }, ...older];
}
function dated(d: Data) {
  const plan = d.plans?.[0];
  return [
    ...Object.values(d.calendar ?? {}),
    ...(plan && !plan.endedOn ? plan.slots : []),
  ];
}
export function merge(b: Data, l: Data, r: Data): Data {
  const x = b.tracking,
    y = l.tracking,
    z = r.tracking;
  const tracking = {
    weights: byKey(x.weights, y.weights, z.weights),
    rests: byKey(x.rests, y.rests, z.rests),
    goals: byKey(x.goals, y.goals, z.goals),
    name: choose(x.name, y.name, z.name),
    target: choose(x.target, y.target, z.target),
  };
  const base = b.nutrition ?? emptyNutrition(),
    local = l.nutrition ?? emptyNutrition(),
    remote = r.nutrition ?? emptyNutrition();
  const nutrition =
    l.nutrition || r.nutrition
      ? {
          entries: byKey(base.entries, local.entries, remote.entries),
          drinks: byKey(base.drinks, local.drinks, remote.drinks),
          saved: byKey(base.saved, local.saved, remote.saved),
          profiles: byKey(base.profiles, local.profiles, remote.profiles),
        }
      : undefined;
  const plans = mergePlans(b.plans, l.plans, r.plans);
  const calendar =
    l.calendar || r.calendar
      ? byKey(b.calendar ?? {}, l.calendar ?? {}, r.calendar ?? {})
      : undefined;
  const result: Data = {
    ...(calendar ? { calendar } : {}),
    ...(nutrition ? { nutrition } : {}),
    ...(plans ? { plans } : {}),
    revision: l.revision,
    unit: choose(b.unit, l.unit, r.unit),
    rest: choose(b.rest, l.rest, r.rest),
    active: choose(b.active, l.active, r.active),
    tracking: JSON.parse(JSON.stringify(tracking)),
    library: list((e) => e.name, b.library, l.library, r.library),
    routines: list((e) => e.id, b.routines, l.routines, r.routines),
    history: list((e) => e.id, b.history, l.history, r.history).sort(
      (a, b) => b.end - a.end,
    ),
  };
  const occupied = new Set<string>();
  const current = dated(result);
  for (const item of current) {
    if (item.skipped) continue;
    if (occupied.has(item.day))
      throw new Conflict("Both devices scheduled the same date.");
    occupied.add(item.day);
  }
  // An offline edit must never remove a workout started or finished on another device.
  const linked = [result.active, ...result.history].flatMap((s) =>
    s?.slotId ? [s.slotId] : [],
  );
  const old = dated(b);
  for (const key of new Set(linked)) {
    const before = old.find((s) => s.id === key);
    if (!before || b.history.some((s) => s.slotId === key)) continue;
    if (
      !equal(
        before,
        current.find((s) => s.id === key),
      )
    )
      throw new Conflict("A scheduled session changed during logging.");
    if (linked.filter((id) => id === key).length > 1)
      throw new Conflict("The same scheduled session was logged twice.");
  }
  return result;
}
export const sameLog = (a: Data, b: Data) =>
  equal({ ...a, revision: 0 }, { ...b, revision: 0 });
