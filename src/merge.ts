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
  // IndexedDB keeps optional undefined fields. JSON drops them in transit.
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length)
    return false;
  const keys = (v: Record<string, unknown>) =>
    Object.keys(v).filter((k) => v[k] !== undefined);
  const fields = keys(x);
  return (
    fields.length === keys(y).length &&
    fields.every((k) => Object.hasOwn(y, k) && equal(x[k], y[k]))
  );
}
export class Conflict extends Error {
  constructor(
    message?: string,
    readonly entryOnly = false,
  ) {
    super(message);
  }
}
function dated(d: Data) {
  const plan = d.plans?.[0];
  return [
    ...Object.values(d.calendar ?? {}),
    ...(plan && !plan.endedOn ? plan.slots : []),
  ];
}
export function merge(
  b: Data,
  l: Data,
  r: Data,
  prefer?: "device" | "cloud",
): Data {
  const section = "the training plan";
  function choose<T>(base: T, local: T, remote: T, area = section) {
    if (equal(base, local)) return remote;
    if (equal(base, remote) || equal(local, remote)) return local;
    if (prefer) return prefer === "device" ? local : remote;
    throw new Conflict("Both copies changed " + area + ".", true);
  }
  function byKey<T>(
    base: Record<string, T>,
    local: Record<string, T>,
    remote: Record<string, T>,
    area = section,
  ) {
    const result: Record<string, T> = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const value = choose(base[k], local[k], remote[k], area);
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
  function list<T>(
    key: (item: T) => string,
    base: T[],
    local: T[],
    remote: T[],
    area = section,
  ) {
    const index = (items: T[]): Record<string, T> =>
      Object.fromEntries(items.map((v) => [key(v), v]));
    return Object.values(byKey(index(base), index(local), index(remote), area));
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

  // Same-device operations (e.g. rescheduling then logging offline) are
  // already valid. Only independent changes need conflict detection.
  if (sameLog(b, r) || sameLog(l, r)) return l;
  if (sameLog(b, l)) return { ...r, revision: l.revision };
  const x = b.tracking,
    y = l.tracking,
    z = r.tracking;
  const tracking = {
    weights: byKey(x.weights, y.weights, z.weights, "the same weigh-in"),
    rests: byKey(x.rests, y.rests, z.rests, "a rest check-in"),
    goals: byKey(x.goals, y.goals, z.goals, "the same weekly goal"),
    name: choose(x.name, y.name, z.name, "your profile name"),
    target: choose(x.target, y.target, z.target, "your weight goal"),
  };
  const base = b.nutrition ?? emptyNutrition(),
    local = l.nutrition ?? emptyNutrition(),
    remote = r.nutrition ?? emptyNutrition();
  const nutrition =
    l.nutrition || r.nutrition
      ? {
          entries: byKey(
            base.entries,
            local.entries,
            remote.entries,
            "the same food entry",
          ),
          drinks: byKey(
            base.drinks,
            local.drinks,
            remote.drinks,
            "the same water entry",
          ),
          saved: byKey(
            base.saved,
            local.saved,
            remote.saved,
            "the same saved food or recipe",
          ),
          profiles: byKey(
            base.profiles,
            local.profiles,
            remote.profiles,
            "the same nutrition targets",
          ),
        }
      : undefined;
  const plans = mergePlans(b.plans, l.plans, r.plans);
  const calendar =
    l.calendar || r.calendar
      ? byKey(
          b.calendar ?? {},
          l.calendar ?? {},
          r.calendar ?? {},
          "the same calendar entry",
        )
      : undefined;
  const result: Data = {
    ...(calendar ? { calendar } : {}),
    ...(nutrition ? { nutrition } : {}),
    ...(plans ? { plans } : {}),
    revision: l.revision,
    unit: choose(b.unit, l.unit, r.unit, "the preferred units"),
    rest: choose(b.rest, l.rest, r.rest, "the rest timer"),
    active: choose(b.active, l.active, r.active, "the in-progress workout"),
    tracking: JSON.parse(JSON.stringify(tracking)),
    library: list(
      (e) => e.name,
      b.library,
      l.library,
      r.library,
      "the same custom exercise",
    ),
    routines: list(
      (e) => e.id,
      b.routines,
      l.routines,
      r.routines,
      "the same routine",
    ),
    history: list(
      (e) => e.id,
      b.history,
      l.history,
      r.history,
      "the same completed workout",
    ).sort((a, b) => b.end - a.end),
  };
  // A completed workout can arrive before an old draft's acknowledgement.
  // Do not resurrect a session already present in History.
  if (result.active && result.history.some((h) => h.id === result.active?.id))
    result.active = null;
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
  const localEvents = dated(l),
    remoteEvents = dated(r);
  const logged = (d: Data, key: string) =>
    d.active?.slotId === key || d.history.some((h) => h.slotId === key);
  for (const key of new Set(linked)) {
    const before = old.find((s) => s.id === key);
    if (!before || b.history.some((s) => s.slotId === key)) continue;
    const final = current.find((s) => s.id === key);
    if (
      (logged(l, key) &&
        !equal(
          localEvents.find((s) => s.id === key),
          final,
        )) ||
      (logged(r, key) &&
        !equal(
          remoteEvents.find((s) => s.id === key),
          final,
        ))
    )
      throw new Conflict("A scheduled session changed during logging.");
    if (linked.filter((id) => id === key).length > 1)
      throw new Conflict("The same scheduled session was logged twice.");
  }
  return result;
}
export const sameLog = (a: Data, b: Data) =>
  equal({ ...a, revision: 0 }, { ...b, revision: 0 });
