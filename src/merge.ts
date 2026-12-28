import { emptyNutrition } from "./nutrition";
import type { Data } from "./model";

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
  const plans = choose(b.plans, l.plans, r.plans);
  return {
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
}
export const sameLog = (a: Data, b: Data) =>
  equal({ ...a, revision: 0 }, { ...b, revision: 0 });
