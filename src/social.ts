import { useEffect, useRef, useState } from "react";
import { supabase } from "./cloud";
import { type Routine } from "./model";
import { dayKey } from "./stats";
export type Profile = {
  id: string;
  handle: string;
  avatar: string;
  bio: string;
  requests: boolean;
  reminders: boolean;
};
export type Link = {
  id: string;
  peer: string;
  handle: string;
  bio: string;
  avatar: string;
  accepted: boolean;
  incoming: boolean;
  muted: boolean;
  canNudge: boolean;
  nudge: string | null;
};
export type Post = {
  id: string;
  author: string;
  kind: string;
  body: string;
  posted: string;
  readers: number;
  responses: { id: string; writer: string; body: string; created: string }[];
};
export type Entry = {
  person: string;
  going: boolean;
  target: number;
  result: null | boolean | { kg?: number; weeks?: number[]; pct?: number };
};
export type Event = {
  id: string;
  title: string;
  begins: string;
  startDay: string;
  zone: string;
  kind: "session" | "strength" | "consistency";
  routine?: Routine;
  lift?: string;
  entries: Entry[];
};
export type Team = {
  id: string;
  title: string;
  joined: boolean;
  host: string;
  members: { id: string; handle: string; joined: boolean }[];
  events: Event[];
};
export type Club = {
  me: Profile;
  links: Link[];
  teams: Team[];
  posts: Post[];
  invite?: { token: string; expires: string };
};
export type Run = (
  action: string,
  args?: Record<string, unknown>,
  notice?: string,
) => Promise<boolean>;
const inviteKey = "tempo-friend-invite";
export function tokenFrom(value: string) {
  const token = value.trim().split("#invite=").at(-1) ?? "";
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    token,
  )
    ? token
    : "";
}
export function captureInvite() {
  const token = tokenFrom(location.hash);
  if (token) {
    sessionStorage.setItem(inviteKey, token);
    history.replaceState(null, "", location.pathname + location.search);
  }
  return sessionStorage.getItem(inviteKey) ?? "";
}
export const clearInvite = () => sessionStorage.removeItem(inviteKey);
export const inviteURL = (token: string) =>
  new URL("./#invite=" + token, location.href).href;
export async function call(action: string, args: Record<string, unknown> = {}) {
  const { data, error } = await supabase.rpc("tempo_friends", { action, args });
  if (error) {
    if (error.code === "P0001") throw Error(error.message);
    if (error.code === "23505")
      throw Error("That username, request or invitation already exists.");
    if (error.code === "23514")
      throw Error("Check the length and format of your entries.");
    throw Error("Could not reach Friends. Check your connection and refresh.");
  }
  return data;
}
export function useClub(
  uid: string | undefined,
  onPage: boolean,
  online: boolean,
  revision: number,
) {
  const [state, set] = useState<Club>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [message, say] = useState("");
  const writing = useRef(false),
    seq = useRef(0);
  const run: Run = async (action, args = {}, note = "") => {
    if (!uid || !online || writing.current) return false;
    const write = action !== "view";
    const i = ++seq.current;
    if (write) {
      writing.current = true;
      wait(true);
      say("");
    }
    try {
      const data = await call(action, args);
      if (i !== seq.current) return false;
      set(data);
      warn("");
      if (note) say(note);
      return true;
    } catch (e) {
      if (i === seq.current) {
        if (!write) set(undefined);
        warn((e as Error).message);
      }
      return false;
    } finally {
      if (write) {
        writing.current = false;
        wait(false);
      }
    }
  };
  useEffect(() => {
    if (!uid || !online) {
      ++seq.current;
      set(undefined);
      return;
    }
    const sync = () => {
      if (!document.hidden) void run("view");
    };
    const timer = setTimeout(sync, onPage ? 0 : 850);
    const poll = setInterval(sync, onPage ? 60000 : 180000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(poll);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [uid, onPage, online, onPage ? revision : 0]);
  useEffect(() => {
    const t = setTimeout(() => say(""), 4000);
    return () => clearTimeout(t);
  }, [message]);
  return { state, busy, error, message, run };
}
export function alerts(c: Club, now: number) {
  const pending = c.links
    .filter((l) => !l.accepted && l.incoming)
    .map((l) => "@" + l.handle + " sent a friend request.");
  const teams = c.teams
    .filter((t) => !t.joined)
    .map((t) => "Invitation to " + t.title);
  const nudges = c.me.reminders
    ? c.links
        .filter((l) => l.nudge && new Date(l.nudge).getTime() > now - 86400000)
        .map((l) => "@" + l.handle + " sent a training nudge.")
    : [];
  const upcoming = c.me.reminders
    ? c.teams.flatMap((t) =>
        t.events
          .filter(
            (e) =>
              e.kind === "session" &&
              dayKey(Date.parse(e.begins)) === dayKey(now) &&
              e.entries.some(
                (x) => x.person === c.me.id && x.going && !x.result,
              ),
          )
          .map(
            (e) =>
              e.title +
              " today at " +
              new Date(e.begins).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              }),
          ),
      )
    : [];
  return [...pending, ...teams, ...nudges, ...upcoming];
}
