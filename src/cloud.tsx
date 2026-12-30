import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { createClient } from "@supabase/supabase-js";
import { projectURL, publicKey } from "./config";
import {
  read,
  save,
  validateBackup,
  id,
  initial,
  clearSignedInCache,
  rememberUpload,
  type Snapshot,
  type Data,
  type Stored,
} from "./model";
import { merge, Conflict, sameLog } from "./merge";
import App from "./App";

export const supabase = createClient(projectURL, publicKey, {
  auth: {
    storageKey: "tempo-auth-v1",
    flowType: "pkce",
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});
type Account = { uid: string; email: string };
async function remote(uid: string): Promise<Snapshot | null> {
  const { data, error } = await supabase
    .from("tempo_logs")
    .select("version,payload")
    .eq("owner_id", uid)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { version: data.version, payload: validateBackup(data.payload) }
    : null;
}
async function write(
  uid: string,
  payload: Data,
  version?: string,
  outgoing = id(),
): Promise<Snapshot> {
  const next = { version: outgoing, payload };
  const table = supabase.from("tempo_logs");
  const query = version
    ? table.update(next).eq("owner_id", uid).eq("version", version)
    : table.insert({ ...next, owner_id: uid });
  const result = await query.select("version").single();
  if (result.error) throw result.error;
  return next;
}
// The public Auth settings endpoint lets an installed copy detect provider
// activation without a new build. No client secret belongs in Tempo.
function useGoogleProvider() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      if (!navigator.onLine) return;
      try {
        const r = await fetch(projectURL + "/auth/v1/settings", {
          headers: { apikey: publicKey },
          signal: controller.signal,
          cache: "no-store",
        });
        if (r.ok) setEnabled((await r.json()).external?.google === true);
      } catch {
        /* Email and local logging are still available. */
      }
    }
    void check();
    window.addEventListener("online", check);
    return () => {
      controller.abort();
      window.removeEventListener("online", check);
    };
  }, []);
  return enabled;
}

export function Login() {
  const google = useGoogleProvider();
  const [signup, create] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [message, note] = useState(""),
    [busy, wait] = useState(false);
  async function signInWithGoogle() {
    if (busy) return;
    if (!navigator.onLine) {
      note("Connect to the internet before signing in.");
      return;
    }
    wait(true);
    note("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: new URL("./", window.location.href).href },
      });
      if (error) throw error;
    } catch {
      note("Could not start Google sign-in. Try again or use email.");
      wait(false);
    }
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        wait(true);
        note("");
        try {
          const credentials = { email: email.trim(), password };
          const { data, error } = signup
            ? await supabase.auth.signUp(credentials)
            : await supabase.auth.signInWithPassword(credentials);
          if (error) note(error.message);
          else if (!data.session) {
            note("Check your inbox to confirm your email, then sign in here.");
            create(false);
            setPassword("");
          }
        } catch {
          note("Connect to the internet and try again.");
        } finally {
          wait(false);
        }
      }}
    >
      <p>
        Sync your log across devices. Signing in keeps your device-only log
        separate until you choose to copy it.
      </p>
      {google && (
        <>
          <button
            type="button"
            className="googleLogin wide"
            disabled={busy}
            onClick={signInWithGoogle}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09Z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.29-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.72 1.05-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84A11 11 0 0 0 12 23Z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.16a11 11 0 0 0 0 9.88l3.68-2.84Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.37c1.62 0 3.07.56 4.21 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.84 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"
              />
            </svg>
            Continue with Google
          </button>
          <small className="loginHelp">
            Stay signed in on this device until you sign out or your session
            expires.
          </small>
          <div className="loginDivider">or use email</div>
        </>
      )}
      <label>
        Email
        <input
          autoComplete="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label>
        Password
        <input
          autoComplete={signup ? "new-password" : "current-password"}
          type="password"
          required
          minLength={signup ? 10 : 1}
          placeholder={signup ? "At least 10 characters" : ""}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {message && <p role="status">{message}</p>}
      <button className="primary wide" disabled={busy}>
        {busy ? "Connecting…" : signup ? "Create account" : "Sign in"}
      </button>
      <button
        type="button"
        className="link wide"
        onClick={() => {
          create(!signup);
          note("");
        }}
      >
        {signup ? "Back to sign in" : "Create a new account"}
      </button>
      {signup && (
        <small>
          During private testing, confirmation emails can only reach members of
          the project's Supabase organization. Use the email on your Supabase
          account.
        </small>
      )}
    </form>
  );
}

// Show a local recovery message for a cancelled or failed return. Never render
// callback parameters, which can include provider details or one-time codes.
const callback = new URL(location.href);
const returning =
  callback.searchParams.has("code") ||
  callback.searchParams.has("error") ||
  new URLSearchParams(callback.hash.slice(1)).has("error");
export function Root() {
  const [dismissed, dismiss] = useState(false);
  const [account, set] = useState<Account | null | undefined>();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      if (returning && _event === "INITIAL_SESSION")
        history.replaceState(null, "", location.pathname);
      set((prev) =>
        prev && prev.uid === user?.id
          ? prev
          : user
            ? { uid: user.id, email: user.email ?? "" }
            : null,
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (account === undefined) return <main>Opening Tempo…</main>;
  return (
    <>
      {returning && !dismissed && !account && (
        <aside className="loginWarning" role="status">
          <span>
            Sign-in didn’t finish. Try again from Settings in the same browser
            or installed app.
          </span>
          <button type="button" className="link" onClick={() => dismiss(true)}>
            Dismiss
          </button>
        </aside>
      )}
      <Load key={account?.uid ?? "local"} account={account} />
    </>
  );
}
const logout = async () => {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw error;
};
function Load({ account }: { account: Account | null }) {
  const key = account ? "account:" + account.uid : "local";
  const [record, ready] = useState<Stored>();
  const [guest, setGuest] = useState<Data>();
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function start() {
    fail("");
    wait(true);
    try {
      const stored = await read(key);
      if (!account || stored.base) {
        ready(stored);
        return;
      }
      const cloud = await remote(account.uid);
      if (cloud) {
        const data = { ...cloud.payload, revision: stored.data.revision + 1 };
        await save(data, key, cloud);
        ready({ data, key, base: cloud });
        return;
      }
      setGuest((await read()).data);
    } catch {
      fail(
        "Unable to open the log. Check the network and device storage, then retry.",
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void start();
  }, []);
  async function first(data: Data) {
    if (!account) return;
    wait(true);
    try {
      const copy = { ...data, revision: 1 };
      const base = await write(account.uid, copy);
      await save(copy, key, base);
      ready({ data: copy, key, base });
    } catch {
      fail(
        "Unable to initialize sync. Your original log is still on this device. Retry to check the server.",
      );
    } finally {
      wait(false);
    }
  }
  if (record)
    return <App initial={record.data} record={record} account={account} />;
  return (
    <main>
      <div className="narrow">
        <h1>Tempo</h1>
        {error ? (
          <>
            <p>{error}</p>
            <button className="primary wide" onClick={start}>
              Retry
            </button>
          </>
        ) : guest ? (
          <>
            <h3>Set up your account</h3>
            <p>
              Set this up on the phone where you log workouts first. Signed in
              as {account?.email}. Copy {guest.history.length} workouts,{" "}
              {guest.routines.length} routines, calendar, training plans, food,
              water, weigh-ins, notes, preferences and any open session to your
              private Supabase log? Your original device-only log will stay
              separate and be visible after you sign out.
            </p>
            <button
              className="primary wide"
              disabled={busy}
              onClick={() => first(guest)}
            >
              Copy my log and sync
            </button>
            <button
              className="secondary wide"
              disabled={busy}
              onClick={() => first(initial())}
            >
              Start a fresh cloud log
            </button>
          </>
        ) : (
          <p>Opening log…</p>
        )}
        {account && (
          <button
            className="link wide"
            disabled={busy}
            onClick={() =>
              logout().catch(() =>
                fail("Unable to sign out. Try again online."),
              )
            }
          >
            Sign out
          </button>
        )}
      </div>
    </main>
  );
}
export type AccountProps = { account: Account | null; record: Stored };
type SyncArgs = AccountProps & {
  current: MutableRefObject<Data>;
  queue: MutableRefObject<Promise<void>>;
  data: Data;
  apply: (d: Data, s: Snapshot) => void;
};
export function useCloud({
  account,
  record,
  current,
  queue,
  data,
  apply,
}: SyncArgs) {
  const pending = useRef(record.pending),
    base = useRef(record.base),
    running = useRef(false),
    alive = useRef(true);
  const [status, set] = useState("Checking sync…"),
    [conflict, flag] = useState<Snapshot | null>(null);
  const [reason, explain] = useState("");
  const [entryOnly, narrow] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [confirm, ask] = useState<"device" | "cloud" | null>(null);
  const dirty =
    !!account && !!base.current && !sameLog(data, base.current.payload);
  async function sync(force?: "device" | "cloud", review = false) {
    if (
      !account ||
      !base.current ||
      running.current ||
      !alive.current ||
      (!force && conflict && !review)
    )
      return;
    if (!navigator.onLine) {
      set("Offline · saved on device");
      return;
    }
    running.current = true;
    setSyncing(true);
    let local = current.current;
    let retry = false;
    try {
      await queue.current;
      if (!alive.current) return;
      if (current.current !== local) {
        retry = true;
        return;
      }
      // A clean client only needs the version until a peer writes a change.
      if (
        !force &&
        !review &&
        !pending.current &&
        sameLog(local, base.current.payload)
      ) {
        const probe = await supabase
          .from("tempo_logs")
          .select("version")
          .eq("owner_id", account.uid)
          .single();
        if (probe.error) throw probe.error;
        if (!alive.current) return;
        if (current.current !== local) {
          retry = true;
          return;
        }
        if (probe.data.version === base.current.version) {
          set("Synced");
          return;
        }
      }
      const cloud = await remote(account.uid);
      if (!cloud) throw Error();
      if (!alive.current) return;
      if (current.current !== local) {
        retry = true;
        return;
      }
      let next: Data;
      try {
        if (force && cloud.version !== conflict?.version) throw new Conflict();
        const ancestor =
          pending.current?.version === cloud.version
            ? pending.current
            : base.current;
        next =
          force && entryOnly
            ? merge(ancestor.payload, local, cloud.payload, force)
            : force === "cloud"
              ? cloud.payload
              : force === "device" || ancestor.version === cloud.version
                ? local
                : merge(ancestor.payload, local, cloud.payload);
      } catch (e) {
        if (!(e instanceof Conflict)) throw e;
        narrow(e.entryOnly || (!e.message && entryOnly));
        explain(
          e.message ||
            "The cloud copy changed again. Review the latest version.",
        );
        flag(cloud);
        ask(null);
        set("Sync paused · conflicting edits");
        return;
      }
      // Incorporate peer edits BEFORE sending. Later keystrokes now build on
      // the merged data and cannot undo changes from another device.
      flag(null);
      ask(null);
      if (
        cloud.version !== base.current.version ||
        pending.current ||
        !sameLog(next, local)
      ) {
        apply(next, cloud);
        local = current.current;
        await queue.current;
        base.current = cloud;
        pending.current = undefined;
        if (!alive.current) return;
        if (local !== current.current) {
          retry = true;
          return;
        }
      }
      if (!sameLog(local, cloud.payload)) {
        const sent = { version: id(), payload: local };
        await rememberUpload(record.key, sent);
        pending.current = sent;
        if (!alive.current) return;
        const ack = await write(
          account.uid,
          sent.payload,
          cloud.version,
          sent.version,
        );
        if (!alive.current) return;
        // The server accepted 'sent', even if another set was edited during
        // the request. Save that acknowledgement with the newest local data.
        apply(current.current, ack);
        await queue.current;
        base.current = ack;
        pending.current = undefined;
      }
      retry = !sameLog(current.current, base.current.payload);
      set(retry ? "Changes pending" : "Synced");
    } catch {
      set("Sync pending · retry online");
    } finally {
      running.current = false;
      setSyncing(false);
      if (retry && alive.current) void latest.current();
    }
  }
  const latest = useRef(sync);
  latest.current = sync;
  useEffect(() => {
    if (!account) return;
    alive.current = true;
    const run = () => {
      if (document.visibilityState !== "hidden") void latest.current();
    };
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    const t = setInterval(run, 60000);
    return () => {
      alive.current = false;
      clearInterval(t);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, [account]);
  useEffect(() => {
    if (!account) return;
    const t = setTimeout(() => void latest.current(), dirty ? 1500 : 250);
    return () => clearTimeout(t);
  }, [account, data, dirty]);
  const label = conflict
    ? status
    : dirty
      ? "Saved locally · sync pending"
      : status;
  async function signOut() {
    if (!account || dirty || running.current || conflict) return;
    try {
      setSyncing(true);
      await queue.current;
      alive.current = false;
      await logout();
      await clearSignedInCache(record.key);
    } catch {
      alive.current = true;
      setSyncing(false);
      set("Could not sign out. Retry online.");
    }
  }
  const controls = account && (
    <>
      <h3>Cloud log</h3>
      <p>
        {account.email} · {label}
      </p>
      {conflict ? (
        <>
          <p>
            {reason}{" "}
            {entryOnly
              ? "Your choice only affects conflicting entries. Other changes from both copies will be kept."
              : "The schedules cannot be combined safely. Retry first or export a backup before replacing an entire log."}
          </p>
          {confirm ? (
            <>
              <button
                className="danger wide"
                onClick={() => void sync(confirm)}
              >
                Confirm keeping {confirm} {entryOnly ? "changes" : "log"}
              </button>
              <button className="secondary wide" onClick={() => ask(null)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                className="primary wide"
                disabled={syncing}
                onClick={() => void sync(undefined, true)}
              >
                Retry sync
              </button>
              <button
                className="secondary wide"
                disabled={syncing}
                onClick={() => ask("cloud")}
              >
                Keep cloud {entryOnly ? "changes" : "log"}
              </button>
              <button
                className="secondary wide"
                disabled={syncing}
                onClick={() => ask("device")}
              >
                Keep device {entryOnly ? "changes" : "log"}
              </button>
            </>
          )}
        </>
      ) : (
        <button
          className="secondary wide"
          disabled={syncing}
          onClick={() => void sync()}
        >
          {syncing ? "Syncing…" : "Sync now"}
        </button>
      )}
      <button
        className="link wide"
        disabled={syncing || dirty || !!conflict}
        onClick={signOut}
      >
        Sign out
      </button>
      {dirty && <small>Finish syncing before signing out.</small>}
    </>
  );
  return { label, controls, conflict };
}
