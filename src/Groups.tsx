import { useState, type FormEvent } from "react";
import { CalendarDays, Check, Plus, Medal, Trophy, Users } from "lucide-react";
import { appointments, arrange } from "./calendar";
import { dayKey, consistency, shift, shortDate } from "./stats";
import {
  catalog,
  count,
  initial,
  validateBackup,
  type Data,
  type Routine,
} from "./model";
import type { Club, Run, Team, Event, Entry } from "./social";

type Props = {
  c: Club;
  run: Run;
  d: Data;
  today: string;
  commit: (patch: Partial<Data>) => void;
  train: () => void;
};
type TeamProps = Props & { t: Team };
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const title = {
  session: "Group workout",
  consistency: "Consistency",
  strength: "Strength",
};
function Form({ d, today, t, run, close }: TeamProps & { close: () => void }) {
  const [kind, pick] = useState<Event["kind"]>("session"),
    [name, label] = useState(""),
    [date, day] = useState(today),
    [time, at] = useState("18:00"),
    [routine, choose] = useState(d.routines[0]?.id ?? ""),
    [lift, move] = useState("Bench Press");
  const session = kind === "session";
  const selected = d.routines.find((r) => r.id === routine);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const begins = new Date(
      date + "T" + (session ? time : "00:00"),
    ).toISOString();
    if (
      await run(
        "event",
        { id: t.id, kind, title: name, zone, begins, routine, lift },
        session ? "Workout scheduled" : "Challenge created",
      )
    )
      close();
  }
  return (
    <form className="clubLine" onSubmit={submit}>
      <h3>New event</h3>
      <label>
        Event type
        <select
          value={kind}
          onChange={(e) => pick(e.target.value as Event["kind"])}
        >
          <option value="session">Group workout</option>
          <option value="consistency">4-week consistency challenge</option>
          <option value="strength">4-week strength challenge</option>
        </select>
      </label>
      <label>
        Event name
        <input
          required
          maxLength={72}
          placeholder={session ? "Saturday lift" : "Four weeks together"}
          value={name}
          onChange={(e) => label(e.target.value)}
        />
      </label>
      <div className="eventTime">
        <label>
          Start date
          <input
            type="date"
            required
            min={today}
            value={date}
            onChange={(e) => day(e.target.value)}
          />
        </label>
        {session && (
          <label>
            Start time
            <input
              type="time"
              required
              value={time}
              onChange={(e) => at(e.target.value)}
            />
          </label>
        )}
      </div>
      <small>{zone}</small>
      {session ? (
        <>
          <label>
            Group routine
            <select
              value={routine}
              required
              onChange={(e) => choose(e.target.value)}
            >
              {d.routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          {selected ? (
            <small>
              {selected.blocks.length} exercises · {count(selected)}{" "}
              {count(selected) === 1 ? "set" : "sets"}. The group sees the
              synced routine name, exercises and rep or time targets. Weights,
              distances and notes stay private.
            </small>
          ) : (
            <small>Create and sync a routine in Train first.</small>
          )}
        </>
      ) : kind === "strength" ? (
        <label>
          Exercise
          <select value={lift} onChange={(e) => move(e.target.value)}>
            {[...catalog, ...d.library]
              .filter((x) => x.mode === "lift")
              .map((x) => (
                <option key={x.name}>{x.name}</option>
              ))}
          </select>
        </label>
      ) : (
        <small>
          Members choose a weekly target on entry. Each training day counts
          once, up to the target. A perfect week earns 25 points out of 100.
        </small>
      )}
      <small>
        All group members can see this event. The host also needs to RSVP or
        join.
      </small>
      <button
        className="primary wide"
        disabled={!name.trim() || (session && !selected)}
      >
        {session ? "Schedule group workout" : "Create challenge"}
      </button>
      <button type="button" className="link wide" onClick={close}>
        Cancel
      </button>
    </form>
  );
}
function safeCopy(e: Event, d: Data) {
  try {
    const r: Routine = { ...e.routine!, id: e.id, eventId: e.id, unit: d.unit };
    if (!r.name || !r.blocks.length) return;
    return validateBackup({ ...initial(), routines: [r] }).routines[0];
  } catch {
    return;
  }
}
function Session({
  d,
  today,
  e,
  run,
  commit,
  train,
  t,
  c,
}: TeamProps & { e: Event }) {
  const date = dayKey(Date.parse(e.begins)),
    r = safeCopy(e, d);
  const mine = e.entries.find((x) => x.person === c.me.id);
  const saved = appointments(d).find((a) => a.workout?.eventId === e.id);
  const done = d.history.some((h) => h.eventId === e.id);
  const booked =
    !saved && !done && r
      ? arrange(d, { dates: [date], workout: r, future: false, copy: false })
      : undefined;
  const blocked = booked?.conflicts?.length;
  const yes = e.entries.filter((x) => x.going);
  function add() {
    if (!booked?.patch || blocked) return;
    commit(booked.patch);
  }
  return (
    <>
      <small>
        {new Date(e.begins).toLocaleString([], {
          dateStyle: "medium",
          timeStyle: "short",
        })}{" "}
        · Your time
      </small>
      {r ? (
        <details className="clubRoutine">
          <summary>
            {r.name} · {count(r)} {count(r) === 1 ? "set" : "sets"}
          </summary>
          {r.blocks.map((b, i) => (
            <small key={i}>
              {b.name} · {b.sets.length} {b.sets.length === 1 ? "set" : "sets"}
            </small>
          ))}
        </details>
      ) : (
        <small>Ask the host to re-share this routine.</small>
      )}
      <strong>
        {yes.length} going · {yes.filter((x) => x.result === true).length}{" "}
        completed
      </strong>
      {yes.map((x) => (
        <small key={x.person}>
          @{t.members.find((m) => m.id === x.person)?.handle} ·{" "}
          {x.result ? "Completed" : "Going"}
        </small>
      ))}
      <small>
        Going shares your RSVP and the completion of your calendar copy with
        this group.
      </small>
      <div className="clubRow">
        <button
          className={mine?.going ? "link" : "secondary"}
          disabled={mine?.going}
          onClick={() => run("enter", { id: e.id, going: true }, "RSVP saved")}
        >
          {mine?.going ? (
            <>
              <Check size={16} />
              Going
            </>
          ) : (
            "RSVP going"
          )}
        </button>
        <button
          disabled={mine?.going === false}
          onClick={() =>
            run(
              "enter",
              { id: e.id, going: false },
              "RSVP updated. Calendar copies stay private.",
            )
          }
        >
          {mine?.going === false ? "Declined" : "Can’t go"}
        </button>
      </div>
      {mine?.going && !done && r && (
        <>
          {saved ? (
            <button className="secondary wide" onClick={train}>
              In Train · {shortDate(saved.day)}
            </button>
          ) : date < today ? (
            <small>Session date has passed.</small>
          ) : blocked || booked?.error ? (
            <small role="status">
              Date already booked. Move or remove your existing entry in Train
              to add this workout.
            </small>
          ) : (
            <button className="primary wide" onClick={add}>
              <CalendarDays size={18} />
              Add to my calendar
            </button>
          )}
          <small>
            Edit your copy in Train to change exercises or loads. Declining or
            cancellation leaves that copy on your calendar.
          </small>
        </>
      )}
    </>
  );
}
function Challenge({ t, e, c, run, d, today }: TeamProps & { e: Event }) {
  const [target, set] = useState(
    Math.min(7, Math.max(1, consistency(d, today).goal)),
  );
  const mine = e.entries.find((x) => x.person === c.me.id),
    strength = e.kind === "strength";
  const hostDay = new Intl.DateTimeFormat("sv-SE", { timeZone: e.zone }).format(
    new Date(),
  );
  const closed = hostDay > e.startDay;
  const value = (x: Entry) =>
    typeof x.result === "object" && x.result
      ? ((strength ? x.result.kg : x.result.pct) ?? 0)
      : 0;
  const ranking = e.entries
    .filter((x) => x.going)
    .sort((a, b) => value(b) - value(a));
  return (
    <>
      <small>
        {shortDate(e.startDay)} – {shortDate(shift(e.startDay, 27))} · {e.zone}
      </small>
      <p>
        {strength
          ? "Best working set on " +
            e.lift +
            ". Your highest logged load is shared with the group. Warm-ups are excluded."
          : "Train on distinct days to hit your weekly target. The group sees your goal, weekly counts and total score. Each week earns up to 25 points."}
      </p>
      <small>
        Join by the end of day one. Sync by the end of{" "}
        {shortDate(shift(e.startDay, 29))} to include offline workouts and
        corrections. Scores use completion time in the host’s zone.
      </small>
      <h4>Leaderboard</h4>
      {ranking.length === 0 && <small>No entries yet.</small>}
      {ranking.map((x) => {
        const number = value(x);
        const rank = ranking.findIndex((other) => value(other) === number) + 1;
        const weeks = typeof x.result === "object" && x.result?.weeks;
        return (
          <div className="clubRank" key={x.person}>
            <span>
              {rank === 1 && number > 0 ? <Medal size={19} /> : "#" + rank}
            </span>
            <div>
              @{t.members.find((m) => m.id === x.person)?.handle}
              {weeks && (
                <small>
                  {weeks
                    .map((n) => Math.min(n, x.target) + "/" + x.target)
                    .join(" · ")}
                </small>
              )}
            </div>
            <strong>
              {strength
                ? number
                  ? +(number * (d.unit === "lb" ? 1 / 0.45359237 : 1)).toFixed(
                      2,
                    ) +
                    " " +
                    d.unit
                  : "—"
                : number + "%"}
            </strong>
          </div>
        );
      })}
      {mine?.going ? (
        <button
          className="link"
          onClick={() => {
            if (
              confirm("Stop sharing scores? You cannot rejoin after day one.")
            )
              void run("withdraw", { id: e.id });
          }}
        >
          Leave challenge
        </button>
      ) : closed ? (
        <small>Registration closed</small>
      ) : (
        <>
          {!strength && (
            <label>
              Weekly target (locked on entry)
              <select
                value={mine?.target ?? target}
                disabled={!!mine}
                onChange={(e) => set(+e.target.value)}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "day" : "days"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            className="primary wide"
            onClick={() =>
              run("enter", { id: e.id, target }, "Joined challenge")
            }
          >
            Join challenge
          </button>
        </>
      )}
    </>
  );
}
function TeamCard(props: TeamProps) {
  const { c, t, run } = props;
  const [creating, form] = useState(false),
    [link, choose] = useState("");
  const host = c.me.id === t.host;
  const available = c.links.filter(
    (l) => l.accepted && !t.members.some((m) => m.id === l.peer),
  );
  function leave() {
    if (
      confirm(
        host
          ? "Delete this group, its events and challenge scores for everyone?"
          : "Leave this group and remove your RSVPs and scores?",
      )
    )
      void run(host ? "disband" : "leave", { id: t.id });
  }
  const owner = c.links.find((l) => l.peer === t.host);
  if (!t.joined)
    return (
      <div className="clubCard">
        <small>Invitation from @{owner?.handle}</small>
        <h2>{t.title}</h2>
        <p>
          Members see your username. Only join groups you trust. RSVP and
          challenge sharing are optional.
        </p>
        <div className="clubRow">
          <button
            className="primary"
            onClick={() => run("join", { id: t.id }, "Group joined")}
          >
            Join group
          </button>
          <button onClick={() => run("leave", { id: t.id })}>Decline</button>
        </div>
      </div>
    );
  return (
    <section className="clubCard">
      <div className="clubTitle">
        <Users />
        {t.title}
      </div>
      <details className="clubRoster">
        <summary>
          {t.members.filter((m) => m.joined).length}{" "}
          {t.members.filter((m) => m.joined).length === 1
            ? "member"
            : "members"}{" "}
          · {host ? "Manage group" : "View group"}
        </summary>
        {t.members.map((m) => (
          <div className="clubRow" key={m.id}>
            <span>
              @{m.handle}
              {m.id === t.host ? " · Host" : !m.joined ? " · Invited" : ""}
            </span>
            {host && m.id !== t.host && (
              <button
                className="clubRed"
                onClick={() => {
                  if (
                    confirm("Remove @" + m.handle + " and their event entries?")
                  )
                    void run("leave", { id: t.id, person: m.id });
                }}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        {host &&
          (available.length ? (
            <>
              <label>
                Invite a friend
                <select value={link} onChange={(e) => choose(e.target.value)}>
                  <option value="">Select friend</option>
                  {available.map((l) => (
                    <option key={l.id} value={l.id}>
                      @{l.handle}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={!link}
                className="link"
                onClick={async () => {
                  if (await run("add", { id: t.id, link }, "Invitation sent"))
                    choose("");
                }}
              >
                Invite to group
              </button>
            </>
          ) : (
            <small>Add friends in People to invite more members.</small>
          ))}
        <button className="clubRed wide" onClick={leave}>
          {host ? "Delete group" : "Leave group"}
        </button>
      </details>
      {host &&
        (creating ? (
          <Form {...props} close={() => form(false)} />
        ) : (
          <button className="secondary wide" onClick={() => form(true)}>
            <Plus size={17} />
            Workout or challenge
          </button>
        ))}
      {!t.events.length && <small>No events yet.</small>}
      {t.events.map((e) => (
        <div className="clubLine" key={e.id}>
          <div className="clubTag">
            {e.kind === "session" ? (
              <CalendarDays size={15} />
            ) : (
              <Trophy size={15} />
            )}
            {title[e.kind]}
          </div>
          <h3>{e.title}</h3>
          {e.kind === "session" ? (
            <Session {...props} e={e} />
          ) : (
            <Challenge {...props} e={e} />
          )}
          {host && (
            <button
              className="clubRed cancelEvent"
              onClick={() => {
                if (
                  confirm(
                    "Cancel this event for everyone? Private calendar copies will remain.",
                  )
                )
                  void run("cancel", { id: e.id });
              }}
            >
              Cancel event
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
export function Groups(props: Props) {
  const { c, run } = props;
  const [name, set] = useState(""),
    [creating, show] = useState(!c.teams.length);
  return (
    <>
      {creating ? (
        <form
          className="clubCard"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run("group", { title: name }, "Group created")) {
              set("");
              show(false);
            }
          }}
        >
          <h2>Start a private group</h2>
          <small>
            Plan a session together or start a four-week consistency or strength
            challenge.
          </small>
          <label>
            Group name
            <input
              required
              maxLength={50}
              value={name}
              onChange={(e) => set(e.target.value)}
              placeholder="Weekend crew"
            />
          </label>
          <button className="primary wide" disabled={!name.trim()}>
            Create group
          </button>
          {c.teams.length > 0 && (
            <button
              type="button"
              className="link wide"
              onClick={() => show(false)}
            >
              Cancel
            </button>
          )}
        </form>
      ) : (
        <button className="secondary wide" onClick={() => show(true)}>
          <Plus size={18} />
          New group
        </button>
      )}
      {c.teams.map((t) => (
        <TeamCard {...props} key={t.id} t={t} />
      ))}
    </>
  );
}
