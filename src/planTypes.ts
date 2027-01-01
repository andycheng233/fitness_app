import type { Unit } from "./model";
export const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const goals = [
  "Strength",
  "Build muscle",
  "Endurance",
  "Mobility",
  "Athletic performance",
  "Fat loss",
  "General fitness",
  "Custom",
];
export const gear = [
  "Dumbbells",
  "Barbell & rack",
  "Bench",
  "Machines",
  "Cables",
  "Bands",
  "Pull-up bar",
  "Kettlebell",
  "Bike",
  "Pool",
  "Jump rope",
];
export const muscles = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Core",
  "Quads",
  "Glutes",
  "Hamstrings",
  "Calves",
];
export const splits = [
  "Auto",
  "Full body",
  "Upper / lower",
  "Push / pull / legs",
];
export const focuses = [
  "Full body",
  "Upper body",
  "Lower body",
  "Push",
  "Pull",
  "Legs",
  "Core",
  "Cardio",
  "Mobility",
  "Custom",
];
export const intensity = ["Easy", "Moderate", "Challenging"];
export const efforts = ["Easy", "Moderate", "Hard", "Failure"];
export type CheckIn = {
  energy: string;
  sleep: string;
  soreness: string;
  motivation: string;
};
export type Prefs = {
  distanceKm: number;
  request: string;
  goals: string[];
  level: string;
  location: string;
  equipment: string[];
  focus: string[];
  favorites: string[];
  avoid: string[];
  limits: string;
  split: string;
  cardio: string;
  activity: string;
  minutes: number;
  count: number;
  available: string[];
  noLegs: string[];
  lengths: Record<string, number>;
  weeks: number;
  intensity: string;
  step: number;
  unit: Unit;
  events: Record<string, string>;
};
export type Move = {
  name: string;
  n: number;
  low: number;
  high: number;
  seconds: number;
};
export type Slot = {
  id: string;
  day: string;
  focus: string;
  minutes: number;
  seed: number;
  event?: string;
  title?: string;
  skipped?: boolean;
  moves?: Move[];
  equipment?: string[];
  intensity?: string;
  routine?: string;
};
export type Program = {
  recoveryDays?: string[];
  endedOn?: string;
  id: string;
  version: 1;
  start: string;
  p: Prefs;
  slots: Slot[];
};
export function validatePlans(plans: Program[] | undefined) {
  if (plans === undefined) return;
  const day = (v: string) =>
    typeof v === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  const str = (v: unknown) => typeof v === "string";
  const strs = (v: string[]) => Array.isArray(v) && v.every(str);
  const obj = (v: object) => v && typeof v === "object" && !Array.isArray(v);
  const num = (v: number, max = 180, min = 1) =>
    Number.isInteger(v) && v >= min && v <= max;
  const entries = (v: Record<string, unknown>) =>
    obj(v) && Object.keys(v).every((k) => days.includes(k));
  if (
    !Array.isArray(plans) ||
    !plans.every(
      ({ version, id, start, p, slots, endedOn, recoveryDays }) =>
        (recoveryDays === undefined ||
          (Array.isArray(recoveryDays) &&
            recoveryDays.length <= 84 &&
            recoveryDays.every(day))) &&
        (endedOn === undefined || day(endedOn)) &&
        version === 1 &&
        str(id) &&
        day(start) &&
        p &&
        [
          p.request,
          p.level,
          p.location,
          p.limits,
          p.split,
          p.cardio,
          p.activity,
          p.intensity,
        ].every(str) &&
        [
          p.goals,
          p.equipment,
          p.focus,
          p.favorites,
          p.avoid,
          p.available,
          p.noLegs,
        ].every(strs) &&
        p.goals.length &&
        Number.isFinite(p.distanceKm) &&
        p.distanceKm >= 0 &&
        p.distanceKm <= 1000 &&
        num(p.minutes, 180, 10) &&
        num(p.count, 7) &&
        num(p.weeks, 12) &&
        Number.isFinite(p.step) &&
        p.step > 0 &&
        ["lb", "kg"].includes(p.unit) &&
        entries(p.events) &&
        Object.values(p.events).every(str) &&
        entries(p.lengths) &&
        Object.values(p.lengths).every((n) => num(n, 180, 10)) &&
        Array.isArray(slots) &&
        slots.every(
          (s) =>
            day(s.day) &&
            str(s.id) &&
            str(s.focus) &&
            num(s.minutes, 180, 10) &&
            num(s.seed, 1000000, 0) &&
            (s.equipment === undefined || strs(s.equipment)) &&
            [s.title, s.event, s.routine, s.intensity].every(
              (v) => v === undefined || str(v),
            ) &&
            (s.skipped === undefined || typeof s.skipped === "boolean") &&
            (s.moves === undefined ||
              (Array.isArray(s.moves) &&
                s.moves.every(
                  (m) =>
                    str(m.name) &&
                    num(m.n, 10) &&
                    num(m.low, 100) &&
                    num(m.high, 100, m.low) &&
                    num(m.seconds, 10800, 0),
                ))),
        ),
    )
  )
    throw Error("Invalid training plan");
}
