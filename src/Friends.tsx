import { useState, useEffect, type ReactNode } from "react";
import {
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  Copy,
  Flame,
  Heart,
  Link2,
  LockKeyhole,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Trophy,
  Users,
  UserPlus,
  X,
} from "lucide-react";
import {
  call,
  clearInvite,
  inviteURL,
  tokenFrom,
  type Club,
  type Post,
  type Profile,
  type Run,
  type useClub,
} from "./social";
import { consistency, loggedDay, shortDate } from "./stats";
import { completed, records, type Data } from "./model";
import { Groups } from "./Groups";

type Props = {
  club: ReturnType<typeof useClub>;
  signed: boolean;
  online: boolean;
  login: () => void;
  d: Data;
  today: string;
  updates: string[];
  invitation: string;
  dismiss: () => void;
  commit: (patch: Partial<Data>) => void;
  train: () => void;
};
type PanelProps = { c: Club; run: Run };
const when = (s: string) =>
  new Date(s).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function Avatar({ p }: { p: { handle: string; avatar?: string } }) {
  return p.avatar ? (
    <img className="face" alt="" src={p.avatar} />
  ) : (
    <span className="face">{p.handle.slice(0, 2).toUpperCase()}</span>
  );
}
function Person({
  p,
  sub,
  children,
}: {
  p: { handle: string; avatar?: string };
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="person">
      <Avatar p={p} />
      <div>
        <strong>@{p.handle}</strong>
        {sub && <small>{sub}</small>}
      </div>
      {children}
    </div>
  );
}
function Intro() {
  return (
    <div className="clubIntro">
      <div className="clubMark">
        <Users size={34} />
      </div>
      <div>
        <h2>Train together</h2>
        <p>Invite friends, plan a lift and cheer each other on.</p>
      </div>
    </div>
  );
}
function ProfileForm({
  me,
  run,
  close,
}: {
  me?: Profile;
  run: Run;
  close: () => void;
}) {
  const [handle, name] = useState(me?.handle ?? ""),
    [bio, describe] = useState(me?.bio ?? ""),
    [avatar, photo] = useState(me?.avatar ?? ""),
    [requests, allow] = useState(me?.requests ?? false),
    [reminders, remind] = useState(me?.reminders ?? false),
    [err, warn] = useState(""),
    [processing, process] = useState(false);
  async function crop(file: File) {
    warn("");
    process(true);
    try {
      if (
        file.size > 12000000 ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type)
      )
        throw Error();
      const img = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 112;
      const side = Math.min(img.width, img.height);
      canvas
        .getContext("2d")!
        .drawImage(
          img,
          (img.width - side) / 2,
          (img.height - side) / 2,
          side,
          side,
          0,
          0,
          112,
          112,
        );
      img.close();
      photo(canvas.toDataURL("image/jpeg", 0.78));
    } catch {
      warn("Choose a JPEG, PNG or WebP under 12 MB.");
    } finally {
      process(false);
    }
  }
  return (
    <form
      className="clubCard"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await run(
            "profile",
            { handle, bio, avatar, requests, reminders },
            "Profile saved",
          )
        )
          close();
      }}
    >
      <h2>{me ? "Edit profile" : "Create your profile"}</h2>
      <div className="clubRow">
        <Avatar p={{ handle: handle || "?", avatar }} />
        <label className="photoPick">
          Choose photo
          <input
            type="file"
            aria-label="Profile photo"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              if (e.target.files?.[0]) void crop(e.target.files[0]);
            }}
          />
        </label>
        {avatar && (
          <button type="button" className="link" onClick={() => photo("")}>
            Remove
          </button>
        )}
      </div>
      {err && <small role="alert">{err}</small>}
      <label>
        Username
        <input
          required
          minLength={3}
          maxLength={24}
          pattern="[a-z0-9_]{3,24}"
          autoCapitalize="none"
          value={handle}
          onChange={(e) => name(e.target.value.toLowerCase())}
          placeholder="your_name"
        />
      </label>
      <small>
        3–24 letters, digits or underscores. Friends see your photo and bio.
        Groups see your username.
      </small>
      <label>
        Bio (optional)
        <textarea
          rows={2}
          maxLength={140}
          value={bio}
          onChange={(e) => describe(e.target.value)}
        />
      </label>
      <label className="clubCheck">
        <input
          type="checkbox"
          checked={requests}
          onChange={(e) => allow(e.target.checked)}
        />
        Allow requests by exact username
      </label>
      <label className="clubCheck">
        <input
          type="checkbox"
          checked={reminders}
          onChange={(e) => remind(e.target.checked)}
        />
        Show nudges and session reminders in Tempo
      </label>
      <div className="privateLine">
        <LockKeyhole size={17} />
        Your logs stay private. Choose what to post and who can see it.
      </div>
      <button className="primary wide" disabled={processing}>
        {me ? "Save profile" : "Create profile"}
      </button>
      {me && (
        <button type="button" className="link wide" onClick={close}>
          Cancel
        </button>
      )}
    </form>
  );
}
function Redeem({
  token,
  run,
  close,
}: {
  token: string;
  run: Run;
  close: () => void;
}) {
  const [handle, set] = useState(""),
    [err, warn] = useState("");
  useEffect(() => {
    let live = true;
    call("preview", { id: token })
      .then((v) => {
        if (live) set(v.handle);
      })
      .catch((e) => {
        if (live) warn(e.message);
      });
    return () => {
      live = false;
    };
  }, [token]);
  return (
    <div className="clubCard">
      <h3>
        {handle
          ? "Connect with @" + handle + "?"
          : err || "Checking invitation…"}
      </h3>
      {handle && (
        <>
          <small>Only your profile is shared when you accept.</small>
          <button
            className="primary wide"
            onClick={async () => {
              if (await run("redeem", { id: token }, "Friend added")) close();
            }}
          >
            Accept invitation
          </button>
        </>
      )}
      <button className="link wide" onClick={close}>
        Dismiss
      </button>
    </div>
  );
}
function People({ c, run }: PanelProps) {
  const [value, input] = useState(""),
    [token, set] = useState(""),
    [copied, copy] = useState(false);
  const url = c.invite ? inviteURL(c.invite.token) : "";
  const pending = c.links.filter((l) => !l.accepted),
    friends = c.links.filter((l) => l.accepted);
  return (
    <>
      <div className="clubCard">
        <div className="clubTitle">
          <UserPlus />
          Add a friend
        </div>
        <small>
          Create a single-use link for someone you trust. It expires in 7 days.
        </small>
        {c.invite ? (
          <>
            <input
              readOnly
              aria-label="Your invite link"
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <div className="clubRow">
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    copy(true);
                  } catch {
                    window.prompt("Copy this invite link", url);
                  }
                }}
              >
                <Copy size={16} />
                {copied ? "Copied" : "Copy link"}
              </button>
              <button className="link" onClick={() => run("revoke")}>
                Revoke link
              </button>
            </div>
            <small>Expires {when(c.invite.expires)}</small>
          </>
        ) : (
          <button
            className="primary wide"
            onClick={() => {
              copy(false);
              void run("invite");
            }}
          >
            <Link2 size={18} />
            Create invite link
          </button>
        )}
        <form
          className="clubLine"
          onSubmit={async (e) => {
            e.preventDefault();
            const key = tokenFrom(value);
            if (key) set(key);
            else if (
              await run(
                "request",
                { handle: value.trim().replace(/^@/, "") },
                "Request sent",
              )
            )
              input("");
          }}
        >
          <label>
            Username or invite link
            <input
              autoCapitalize="none"
              required
              placeholder="@username or paste a link"
              value={value}
              onChange={(e) => input(e.target.value)}
            />
          </label>
          <button className="secondary" disabled={!value.trim()}>
            {tokenFrom(value) ? "Review invite" : "Send request"}
          </button>
        </form>
      </div>
      {token && (
        <Redeem
          key={token}
          token={token}
          run={run}
          close={() => {
            set("");
            input("");
          }}
        />
      )}
      {pending.length > 0 && (
        <div className="clubCard">
          <h3>Requests</h3>
          {pending.map((l) => (
            <div className="clubLine" key={l.id}>
              <Person p={l} sub={l.incoming ? "Wants to connect" : "Pending"} />
              <div className="clubRow">
                {l.incoming && (
                  <button
                    className="link"
                    onClick={() => run("accept", { id: l.id }, "Friend added")}
                  >
                    Accept
                  </button>
                )}
                <button onClick={() => run("remove", { id: l.id })}>
                  {l.incoming ? "Decline" : "Cancel request"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <section className="clubCard">
        <h3>Friends · {friends.length}</h3>
        {!friends.length && <small>Accepted friends appear here.</small>}
        {friends.map((l) => (
          <div className="clubLine" key={l.id}>
            <Person p={l} sub={l.bio} />
            <div className="clubRow">
              {l.canNudge && (
                <button
                  className="link"
                  onClick={() =>
                    run("nudge", { id: l.id }, "Training nudge sent")
                  }
                >
                  <Bell size={15} />
                  Nudge
                </button>
              )}
              <button onClick={() => run("mute", { id: l.id })}>
                {l.muted ? "Unmute" : "Mute"} nudges
              </button>
              <button
                className="clubRed"
                onClick={() => {
                  if (
                    confirm(
                      "Remove @" +
                        l.handle +
                        "? This revokes shared posts, removes the guest from groups either of you hosts and leaves other groups you share.",
                    )
                  )
                    void run("remove", { id: l.id });
                }}
              >
                Remove friend
              </button>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
function Share({
  c,
  run,
  d,
  today,
  close,
}: PanelProps & { d: Data; today: string; close: () => void }) {
  const stats = consistency(d, today);
  const recent = d.history.filter(
    (h) => loggedDay(h) >= stats.week && loggedDay(h) <= today,
  );
  const choices = [
    ...d.history.slice(0, 15).flatMap((h, i) => {
      const label = h.name + " · " + shortDate(loggedDay(h));
      return [
        {
          kind: "Workout",
          body:
            label +
            " · " +
            completed(h) +
            " sets · " +
            Math.round((h.end - h.start) / 60000) +
            " min",
        },
        ...records(h, d.history.slice(i + 1)).map((ex) => ({
          kind: "Record",
          body:
            "Personal record · " +
            ex +
            " · " +
            Math.max(
              ...h.blocks
                .filter((b) => b.name === ex)
                .flatMap((b) =>
                  b.sets.filter((s) => s.done && !s.warm).map((s) => +s.a),
                ),
            ) +
            " " +
            h.unit +
            " · " +
            shortDate(loggedDay(h)),
        })),
      ];
    }),
    {
      kind: "Week",
      body:
        "Week of " +
        shortDate(stats.week) +
        " · " +
        recent.length +
        " of " +
        stats.goal +
        " workouts · " +
        recent.reduce((s, h) => s + completed(h), 0) +
        " completed sets",
    },
    {
      kind: "Streak",
      body:
        stats.daily +
        "-day check-in streak · " +
        stats.weekly +
        " weeks on goal",
    },
  ];
  const [index, pick] = useState(0),
    [audience, select] = useState<string[]>([]);
  const item = choices[index] ?? choices[0];
  return (
    <div className="clubCard">
      <div className="clubRow">
        <h3>Share a summary</h3>
        <button aria-label="Cancel post" onClick={close}>
          <X />
        </button>
      </div>
      <label>
        Choose a highlight
        <select value={index} onChange={(e) => pick(+e.target.value)}>
          {choices.map((x, i) => (
            <option key={i} value={i}>
              {x.kind} · {x.body}
            </option>
          ))}
        </select>
      </label>
      <div className="clubPreview">{item.body}</div>
      <small>
        Only this text and your profile will be shared. Replies are private
        between you and each friend.
      </small>
      {c.links
        .filter((l) => l.accepted)
        .map((l) => (
          <label key={l.id} className="clubCheck">
            <input
              type="checkbox"
              checked={audience.includes(l.id)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...audience, l.id]
                    : audience.filter((id) => id !== l.id),
                )
              }
            />
            @{l.handle}
          </label>
        ))}
      <button
        className="primary wide"
        disabled={!audience.length}
        onClick={async () => {
          if (await run("share", { ...item, audience }, "Shared")) close();
        }}
      >
        <Send size={17} />
        Share with {audience.length}
      </button>
    </div>
  );
}
function Story({ c, run, p }: PanelProps & { p: Post }) {
  const mine = p.author === c.me.id;
  const friend = (id: string) => c.links.find((l) => l.peer === id);
  const [peer, reply] = useState(""),
    [body, edit] = useState("");
  const author = mine ? c.me : friend(p.author);
  if (!author) return null;
  const send = (body: string, peer: string) =>
    run("reply", { id: p.id, peer, body }, "Sent");
  return (
    <article className="clubCard">
      <Person p={author} sub={when(p.posted)}>
        <span className="clubTag">{p.kind}</span>
      </Person>
      <p className="storyBody">{p.body}</p>
      {mine ? (
        <div className="clubRow">
          <small>
            {p.readers} {p.readers === 1 ? "friend" : "friends"} can see this
          </small>
          <button
            className="clubRed"
            onClick={() => {
              if (confirm("Remove this post and its replies?"))
                void run("unshare", { id: p.id });
            }}
          >
            Unshare
          </button>
        </div>
      ) : (
        <div className="clubRow">
          <button className="link" onClick={() => send("🔥", p.author)}>
            <Flame size={17} />
            Cheer
          </button>
          <button onClick={() => reply(p.author)}>
            <MessageCircle size={16} />
            Reply
          </button>
        </div>
      )}
      {p.responses.map((r) => (
        <div className="response" key={r.id}>
          <span>
            <strong>
              {r.writer === c.me.id ? "You" : "@" + friend(r.writer)?.handle}
            </strong>{" "}
            {r.body}
          </span>
          {r.writer === c.me.id ? (
            <button
              aria-label="Delete reply"
              onClick={() => run("erase", { id: r.id })}
            >
              <X size={15} />
            </button>
          ) : (
            mine && (
              <button className="link" onClick={() => reply(r.writer)}>
                Reply
              </button>
            )
          )}
        </div>
      ))}
      {peer && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send(body, peer)) {
              edit("");
              reply("");
            }
          }}
        >
          <label>
            Private reply to @{friend(peer)?.handle}
            <input
              required
              maxLength={200}
              value={body}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button className="link" disabled={!body.trim()}>
            Send reply
          </button>
        </form>
      )}
    </article>
  );
}
export function Friends({
  club,
  signed,
  online,
  login,
  d,
  today,
  updates,
  invitation,
  dismiss,
  commit,
  train,
}: Props) {
  const { state: c, run, busy, message, error } = club;
  const [tab, open] = useState("Feed"),
    [sharing, share] = useState(false);
  function change(t: string) {
    open(t);
    share(false);
    window.scrollTo(0, 0);
  }
  const title = (
    <div className="clubHead">
      <h1>Friends</h1>
      {signed && online && (
        <div className="clubRow">
          <button
            aria-label="Refresh friends"
            className="icon"
            disabled={busy}
            onClick={() => run("view")}
          >
            <RefreshCw size={18} />
          </button>
          {c?.me && (
            <button
              aria-label="Edit friends profile"
              onClick={() => change("Profile")}
            >
              <Avatar p={c.me} />
            </button>
          )}
        </div>
      )}
    </div>
  );
  const friends = c?.links.filter((l) => l.accepted) ?? [];
  const week = consistency(d, today);
  return (
    <div className="club">
      {title}
      {!online ? (
        <div className="clubCard">
          <h3>Friends is offline</h3>
          <p>
            Reconnect to see shared activity. You can keep logging your own
            workouts.
          </p>
        </div>
      ) : !signed ? (
        <>
          <Intro />
          <div className="clubCard">
            <h3>
              {invitation
                ? "You have a friend invitation"
                : "Connect your account"}
            </h3>
            <p>
              Sign in to{" "}
              {invitation ? "review the invitation" : "create a profile"}. Your
              workouts stay private until you choose to share.
            </p>
            <button className="primary wide" onClick={login}>
              Sign in or create account <ArrowRight size={18} />
            </button>
          </div>
        </>
      ) : (
        <>
          {error && (
            <div className="clubAlert" role="alert">
              {error}
              <button
                aria-label="Refresh after error"
                onClick={() => run("view")}
              >
                <RefreshCw size={16} />
              </button>
            </div>
          )}
          {message && (
            <div className="clubToast" role="status">
              <Check size={16} />
              {message}
            </div>
          )}
          <fieldset disabled={busy}>
            {!c ? (
              !error && <small>Loading friends…</small>
            ) : !c.me ? (
              <>
                <Intro />
                <ProfileForm run={run} close={() => change("People")} />
              </>
            ) : (
              <>
                {invitation && (
                  <Redeem
                    key={invitation}
                    token={invitation}
                    run={run}
                    close={() => {
                      clearInvite();
                      dismiss();
                      change("People");
                    }}
                  />
                )}
                <div className="clubTabs">
                  {["Feed", "People", "Groups", "Alerts"].map((label) => (
                    <button
                      key={label}
                      aria-pressed={tab === label}
                      onClick={() => change(label)}
                    >
                      {label}
                      {label === "Alerts" && updates.length > 0
                        ? " · " + updates.length
                        : ""}
                    </button>
                  ))}
                </div>
                {tab === "Profile" && (
                  <ProfileForm
                    me={c.me}
                    run={run}
                    close={() => change("Feed")}
                  />
                )}
                {tab === "Feed" && (
                  <>
                    <div className="clubWeek">
                      <div>
                        <span>This week</span>
                        <h2>
                          {week.done} / {week.goal} workouts
                        </h2>
                        <small>{week.daily}-day streak · Private</small>
                      </div>
                      <button
                        className="black"
                        onClick={() =>
                          friends.length ? share(true) : change("People")
                        }
                      >
                        {friends.length ? "Share" : "Add friends"}
                        <ArrowRight size={16} />
                      </button>
                    </div>
                    {sharing && (
                      <Share
                        c={c}
                        run={run}
                        d={d}
                        today={today}
                        close={() => share(false)}
                      />
                    )}
                    {c.posts.length === 0 && !sharing && (
                      <div className="clubCard clubEmpty">
                        <Heart />
                        <h2>Activity feed</h2>
                        <p>
                          {friends.length
                            ? "Share a workout, a record or your weekly progress."
                            : "Add a friend to share your first workout."}
                        </p>
                        <button
                          className="link"
                          onClick={() => change("Groups")}
                        >
                          <Trophy size={18} />
                          Explore group challenges <ChevronRight size={16} />
                        </button>
                      </div>
                    )}
                    {c.posts.map((p) => (
                      <Story p={p} c={c} run={run} key={p.id} />
                    ))}
                    {c.posts.length >= 80 && (
                      <button
                        className="clubRed wide"
                        onClick={() => {
                          if (
                            confirm(
                              "Delete all your shared posts and replies on them, including older posts?",
                            )
                          )
                            void run("clear");
                        }}
                      >
                        Remove all my posts
                      </button>
                    )}
                  </>
                )}
                {tab === "People" && <People c={c} run={run} />}
                {tab === "Groups" && (
                  <Groups {...{ c, run, d, today, commit, train }} />
                )}
                {tab === "Alerts" && (
                  <>
                    <div className="clubCard">
                      <div className="clubTitle">
                        <Bell />
                        Notifications
                      </div>
                      {!updates.length && <small>You’re all caught up.</small>}
                      {updates.map((text, i) => (
                        <button
                          className="clubLine alertItem"
                          key={i}
                          onClick={() =>
                            change(text.startsWith("@") ? "People" : "Groups")
                          }
                        >
                          {text}
                          <ChevronRight size={16} />
                        </button>
                      ))}
                      <button
                        className="link"
                        onClick={() => change("Profile")}
                      >
                        Manage in-app reminders
                      </button>
                    </div>
                    <div className="clubCard">
                      <h3>Your training week</h3>
                      <p>
                        {week.done} workouts logged since {shortDate(week.week)}
                        . {Math.max(0, week.goal - week.done)} left to reach
                        your goal.
                      </p>
                      <small>
                        Reminders appear in Tempo on the day of a group workout.
                        Nudges last 24 hours. Mute individual friends in People.
                      </small>
                    </div>
                  </>
                )}
                <small className="clubFoot">
                  <ShieldCheck size={15} />
                  Private by default · @{c.me.handle}
                </small>
              </>
            )}
          </fieldset>
        </>
      )}
    </div>
  );
}
