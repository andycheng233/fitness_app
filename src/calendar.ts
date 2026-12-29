import { id, type Appointment, type Data, type Routine } from "./model";
import { type Program, type Slot } from "./planTypes";
import { done, weekday, type Reserved } from "./planning";
import { shift, monday } from "./stats";

export type Event = Appointment | Slot;
export type Change = {
  calendar?: Data["calendar"];
  plans?: Program[];
  routines?: Routine[];
};
export const activePlan = (d: Data) =>
  d.plans?.[0]?.endedOn ? undefined : d.plans?.[0];
export const appointments = (d: Data) => Object.values(d.calendar ?? {});
export const isRest = (s: Event) => "workout" in s && !s.workout;
export const locked = (d: Data, s: Event) =>
  done(d, s) || d.active?.slotId === s.id;
export const ordered = (a: Event, b: Event) =>
  a.day.localeCompare(b.day) || Number(!!a.skipped) - Number(!!b.skipped);
export function events(d: Data, plan = activePlan(d)): Event[] {
  return [...appointments(d), ...(plan?.slots ?? [])].sort(ordered);
}
export function reserved(d: Data): Reserved {
  return Object.fromEntries(
    appointments(d).map((a) => [
      a.day,
      a.workout && !a.skipped ? "workout" : "rest",
    ]),
  );
}
export function weekEvents(d: Data, week: string) {
  // A superseded program only covers the dates before its successor began.
  const dates = new Map<string, Event>();
  const plans = d.plans ?? [];
  for (const [i, plan] of plans.entries()) {
    const end = plans[i - 1]?.start;
    for (const slot of plan.slots) {
      if (monday(slot.day) !== week || slot.skipped) continue;
      if (
        done(d, slot) ||
        (!dates.has(slot.day) &&
          (!end || slot.day < end) &&
          (!plan.endedOn || slot.day < plan.endedOn))
      )
        dates.set(slot.day, slot);
    }
  }
  for (const a of appointments(d))
    if (monday(a.day) === week && !a.skipped && a.workout) dates.set(a.day, a);
  return [...dates.values()];
}
export function planPatch(d: Data, plan: Program) {
  return { plans: [plan, ...(d.plans ?? []).filter((p) => p.id !== plan.id)] };
}
export function endPlan(d: Data, today: string) {
  const plan = activePlan(d);
  if (!plan || plan.slots.some((s) => s.id === d.active?.slotId)) return;
  return planPatch(d, {
    ...plan,
    endedOn: today,
    slots: plan.slots.filter((s) => s.day < today || done(d, s)),
  });
}
export function targets(d: Data, s: Event, all: boolean) {
  if (!all || !("workout" in s) || !s.series) return [s];
  return appointments(d)
    .filter((a) => a.series === s.series && a.day >= s.day && !locked(d, a))
    .sort(ordered);
}
export function removeEvents(d: Data, items: Event[]): Change {
  const ids = new Set(items.filter((s) => !locked(d, s)).map((s) => s.id));
  const patch: Change = {};
  const plan = activePlan(d);
  if (plan?.slots.some((s) => ids.has(s.id)))
    Object.assign(
      patch,
      planPatch(d, {
        ...plan,
        slots: plan.slots.filter((s) => !ids.has(s.id)),
      }),
    );
  if (appointments(d).some((a) => ids.has(a.id))) {
    const calendar = { ...d.calendar };
    for (const key of ids) delete calendar[key];
    patch.calendar = calendar;
  }
  return patch;
}
export function repeatDates(start: string, until: string, weekdays: string[]) {
  if (!start || !until || until < start || until > shift(start, 365)) return [];
  const result: string[] = [];
  for (let date = start; date <= until; date = shift(date, 1))
    if (weekdays.includes(weekday(date))) result.push(date);
  return result;
}
export function snapshot(r: Routine): Routine {
  return {
    id: r.id,
    ...(r.eventId ? { eventId: r.eventId } : {}),
    name: r.name,
    unit: r.unit,
    blocks: r.blocks.map(({ name, group, mode, note, sets }) => ({
      name,
      group,
      mode,
      note,
      sets: sets.map((row) => ({ ...row, done: false })),
    })),
  };
}
export type Request = {
  day: string;
  routine?: Routine;
  original?: Event;
  edit?: boolean;
  repeat?: boolean;
  weekdays?: string[];
  until?: string;
  future?: boolean;
};
export type Booking = {
  dates: string[];
  workout: Routine | null;
  original?: Event;
  future: boolean;
  copy: boolean;
};
export function arrange(d: Data, request: Booking) {
  const { dates, workout, original, future, copy } = request;
  if (!dates.length) return { error: "Choose a date or repeat day." } as const;
  const live = events(d);
  if (
    original &&
    (!live.some((s) => s.id === original.id && s.day === original.day) ||
      locked(d, original))
  )
    return { error: "This session has changed. Reopen the calendar." } as const;
  const originalItems = original ? targets(d, original, future) : [];
  const replacing = new Set(originalItems.map((s) => s.id));
  const moveSeries =
    future && original && "workout" in original && original.series;
  const offset = original
    ? (Date.parse(dates[0]) - Date.parse(original.day)) / 86400000
    : 0;
  const slots = moveSeries
    ? originalItems.map((a) => shift(a.day, offset))
    : dates;
  const conflicts = live.filter(
    (s) => slots.includes(s.day) && !replacing.has(s.id),
  );
  if (conflicts.some((s) => locked(d, s)))
    return {
      error:
        "An active or completed workout is on this date. Choose another date.",
    } as const;
  const updates = removeEvents(d, [...originalItems, ...conflicts]);
  const calendar = { ...d.calendar };
  const series = slots.length > 1 && !moveSeries ? id() : undefined;
  for (const a of [...originalItems, ...conflicts]) delete calendar[a.id];
  slots.forEach((day, i) => {
    const prior = moveSeries ? originalItems[i] : originalItems[0];
    const key =
      prior && "workout" in prior && i < originalItems.length ? prior.id : id();
    const group =
      series ??
      (moveSeries && prior && "workout" in prior ? prior.series : undefined);
    calendar[key] = {
      id: key,
      day,
      workout: workout ? snapshot(workout) : null,
      ...(group ? { series: group } : {}),
      ...(moveSeries && prior?.skipped ? { skipped: true } : {}),
    };
  });
  const patch: Change = { ...updates, calendar };
  if (workout && copy) {
    const { eventId, ...template } = snapshot(workout);
    patch.routines = [{ ...template, id: id() }, ...d.routines];
  }
  return { patch, conflicts, slots };
}
