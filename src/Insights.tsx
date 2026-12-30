import { activePlan, weekEvents } from "./calendar";
import { useState } from "react";
import { ChartColumn, ChevronLeft, ChevronRight, Scan } from "lucide-react";
import { type Data, records } from "./model";
import { muscles } from "./planTypes";
import { loggedMuscle, reducedGoal } from "./planning";
import {
  consistency,
  fmt,
  loggedDay,
  monday,
  shift,
  shortDate,
  totals,
} from "./stats";

const front: Record<string, string> = {
  Chest: "M61 50 Q77 44 86 53 L82 68 Q73 73 61 68Z",
  Shoulders: "M75 45 Q98 40 98 64 L88 61 85 51Z",
  Biceps: "M88 63 L98 66 Q102 76 99 89 L92 94 88 83Z",
  Core: "M61 72 Q70 75 81 71 L77 92 80 110 64 119 61 116Z",
  Quads: "M65 121 L81 111 Q92 137 83 166 L76 180 69 176 Q68 156 62 140Z",
  Calves: "M79 190 L84 181 Q93 196 84 225 L80 234Z",
};
const back: Record<string, string> = {
  Back: "M61 37 L78 45 86 61 80 82 75 94 78 106 61 112Z",
  Shoulders: "M77 46 Q98 39 99 64 L87 61Z",
  Triceps: "M88 64 L99 66 101 83 96 94 90 87Z",
  Glutes: "M61 114 Q75 106 81 110 Q88 118 85 137 Q72 143 61 134Z",
  Hamstrings: "M63 138 Q74 145 86 140 Q86 161 80 179 L71 175Z",
  Calves: "M71 185 L81 181 Q94 197 82 220 L76 213 72 218 Q65 202 71 185Z",
};
const outline =
  "M60 35 L66 31 68 40 78 44 Q98 40 100 61 L102 86 Q111 103 113 123 L118 134 115 149 111 151 107 142 105 135 105 125 93 108 87 88 84 74 78 93 84 115 Q92 140 84 168 L84 181 Q91 201 84 226 L82 240 90 251 89 256 74 256 72 248 72 232 67 207 68 184 65 168 60 140Z";
function Figure({
  rear,
  counts,
  pick,
  active,
}: {
  rear: boolean;
  counts: Record<string, number>;
  pick: (m: string) => void;
  active: string;
}) {
  const max = Math.max(1, ...Object.values(counts));
  return (
    <svg viewBox="0 0 120 264" aria-label={rear ? "Back view" : "Front view"}>
      <ellipse cx="60" cy="20" rx="12" ry="16" fill="#495055" />
      {[false, true].map((side) => (
        <g
          key={String(side)}
          transform={side ? "translate(120,0) scale(-1,1)" : undefined}
          stroke="#1b1d1f"
          strokeWidth="1.3"
          strokeLinejoin="round"
        >
          <path d={outline} fill="#393f44" />
          {Object.entries(rear ? back : front).map(([name, path]) => (
            <path
              key={name}
              d={path}
              stroke={active === name ? "white" : undefined}
              style={{ cursor: "pointer" }}
              fill={
                counts[name]
                  ? "hsl(79 83% " + (24 + (counts[name] / max) * 41) + "%)"
                  : "#555e64"
              }
              onClick={() => pick(name)}
            >
              <title>
                {name} · {counts[name]} sets
              </title>
            </path>
          ))}
        </g>
      ))}
    </svg>
  );
}
function MuscleMap({ d, today }: { d: Data; today: string }) {
  const [range, select] = useState("This week"),
    [active, pick] = useState("Chest");
  const from =
    range === "Today"
      ? today
      : range === "This week"
        ? monday(today)
        : shift(today, -27);
  const counts: Record<string, number> = Object.fromEntries(
    muscles.map((m) => [m, 0]),
  );
  const volume = { ...counts },
    last: Record<string, string> = {},
    names = new Set<string>();
  for (const h of d.history) {
    const day = loggedDay(h);
    if (day > today) continue;
    for (const b of h.blocks) {
      const m = loggedMuscle(b, d.library);
      const sets = b.sets.filter((r) => r.done && !r.warm);
      if (!m || !sets.length) continue;
      if (!last[m] || day > last[m]) last[m] = day;
      if (day < from) continue;
      counts[m] += sets.length;
      if (m === active) names.add(b.name);
      if (b.mode === "lift")
        volume[m] += totals([{ ...h, blocks: [b] }], d.unit).volume;
    }
  }
  const elapsed = last[active]
    ? (Date.parse(today) - Date.parse(last[active])) / 86400000
    : null;
  const priority = activePlan(d)?.p.focus ?? [];
  return (
    <div className="panel trainCard">
      <div className="trainRow">
        <h2>Muscle map</h2>
        <div className="choices compact">
          {["Today", "This week", "4 weeks"].map((v) => (
            <button
              key={v}
              aria-pressed={range === v}
              onClick={() => select(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="mapGrid">
        <div className="anatomy">
          {[false, true].map((rear) => (
            <Figure
              key={String(rear)}
              rear={rear}
              counts={counts}
              active={active}
              pick={pick}
            />
          ))}
        </div>
        <div>
          <div className="kicker">Working sets</div>
          <div className="muscleCounts">
            {muscles.map((m) => (
              <button
                key={m}
                aria-pressed={m === active}
                onClick={() => pick(m)}
              >
                <span>
                  {m}
                  {priority.includes(m) ? " ★" : ""}
                </span>
                {counts[m]}
              </button>
            ))}
          </div>
          <div className="trainRow">
            <h3>{active}</h3>
            <strong>
              {fmt(volume[active])} {d.unit} lifted
            </strong>
          </div>
          <small>
            {elapsed === null
              ? "No logged sets"
              : elapsed === 0
                ? "Last trained today"
                : "Last trained " + elapsed + " days ago"}
            {names.size > 0 ? " · " + [...names].join(", ") : ""}
          </small>
        </div>
      </div>
      <small>
        Brighter green means more sets in this period. Counts use one primary
        muscle per mapped exercise. Warm-ups and unmapped activities are
        omitted. Edit custom groups in Settings → Custom exercises. Stars mark
        your priorities. Use this to compare activity. Recovery varies.
      </small>
    </div>
  );
}
function Review({
  d,
  today,
  train,
}: {
  d: Data;
  today: string;
  train: () => void;
}) {
  const [offset, set] = useState(0);
  const week = shift(monday(today), offset * 7);
  const inWeek = (day: string) =>
    d.history.filter((h) => monday(loggedDay(h)) === day);
  const list = inWeek(week),
    now = totals(list, d.unit),
    prev = totals(inWeek(shift(week, -7)), d.unit);
  const goal = consistency(d, week).goal;
  const best = [
    ...new Set(
      list.flatMap((h) =>
        records(
          h,
          d.history.filter((other) => other.end < h.end),
        ),
      ),
    ),
  ];
  const plan = d.plans?.find(
    (p) =>
      (!p.endedOn || p.endedOn > week) &&
      p.start <= shift(week, 6) &&
      shift(p.start, p.p.weeks * 7) > week,
  );
  const scheduled = weekEvents(d, week);
  const completed = scheduled.filter((s) =>
    d.history.some((h) => h.slotId === s.id),
  ).length;
  const smaller = reducedGoal(d, today);
  const missed =
    plan?.p.focus.filter(
      (m) =>
        !list.some((h) =>
          h.blocks.some(
            (b) =>
              loggedMuscle(b, d.library) === m &&
              b.sets.some((r) => !r.warm && r.done),
          ),
        ),
    ) ?? [];
  return (
    <section className="panel trainCard">
      <div className="trainRow">
        <button
          className="icon"
          aria-label="Earlier review"
          onClick={() => set(offset - 1)}
        >
          <ChevronLeft />
        </button>
        <div className="weekTitle">
          <h2>Weekly review</h2>
          <small>
            {shortDate(week)} – {shortDate(shift(week, 6))}
          </small>
        </div>
        <button
          className="icon"
          aria-label="Later review"
          disabled={!offset}
          onClick={() => set(offset + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="reviewStats">
        {[
          [list.length + " / " + goal, "Weekly goal"],
          [Math.round(now.duration / 60), "Minutes"],
          [now.sets, "Working sets"],
          [fmt(now.volume), "Volume · " + d.unit],
        ].map(([value, key]) => (
          <div key={key}>
            <strong>{value}</strong>
            <small>{key}</small>
          </div>
        ))}
      </div>
      {scheduled.length > 0 && (
        <small>
          {completed} of {scheduled.length} scheduled sessions completed
        </small>
      )}
      <p>
        {prev.volume
          ? Math.round((now.volume / prev.volume - 1) * 100) +
            "% change in lifting volume from the prior week."
          : "No prior week of lifting volume to compare."}
      </p>
      {best.length > 0 && (
        <p className="accent">Best loads · {best.join(", ")}</p>
      )}
      {missed.length > 0 && (
        <small>Priorities with no sets · {missed.join(", ")}</small>
      )}
      {!offset && (
        <>
          <h3>Next week</h3>
          <small>
            {smaller
              ? "You finished below your goal two weeks in a row. Review a " +
                smaller +
                "-day schedule."
              : list.length >= goal
                ? "You reached your goal. Keep the schedule if it still fits."
                : "Check your available days and move missed workouts to open dates."}
          </small>
          <button className="link" onClick={train}>
            Review training plan →
          </button>
        </>
      )}
    </section>
  );
}
export function Insights(props: { d: Data; today: string; train: () => void }) {
  const [view, open] = useState("");
  return (
    <div className="training">
      <div className="insightTabs">
        {(
          [
            ["Muscle map", Scan],
            ["Weekly review", ChartColumn],
          ] as const
        ).map(([name, Icon]) => (
          <button
            key={name}
            className="secondary"
            aria-pressed={view === name}
            onClick={() => open(view === name ? "" : name)}
          >
            <Icon size={17} />
            {name}
          </button>
        ))}
      </div>
      {view === "Muscle map" && <MuscleMap {...props} />}
      {view === "Weekly review" && <Review {...props} />}
    </div>
  );
}
