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
  type Snapshot,
  type Data,
  type Stored,
} from "./model";
import { merge, Conflict, sameLog } from "./merge";
import App from "./App";

const supabase = createClient(projectURL, publicKey, {
  auth: { storageKey: "tempo-auth-v1", flowType: "pkce" },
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
): Promise<Snapshot> {
  const next = { version: id(), payload };
  const table = supabase.from("tempo_logs");
  const query = version
    ? table.update(next).eq("owner_id", uid).eq("version", version)
    : table.insert({ ...next, owner_id: uid });
  const result = await query.select("version").single();
  if (result.error) throw result.error;
  return next;
}
export function Login() {
  const [signup, create] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [message, note] = useState(""),
    [busy, wait] = useState(false);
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

export function Root() {
  const [account, set] = useState<Account | null | undefined>();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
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
  return <Load key={account?.uid ?? "local"} account={account} />;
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
              {guest.routines.length} routines, weigh-ins, notes, preferences
              and any open session to your private Supabase log? Your original
              device-only log will stay separate and be visible after you sign
              out.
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
  const base = useRef(record.base),
    running = useRef(false),
    alive = useRef(true);
  const [status, set] = useState("Checking sync…"),
    [conflict, flag] = useState<Snapshot | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [confirm, ask] = useState<"device" | "cloud" | null>(null);
  const dirty =
    !!account && !!base.current && !sameLog(data, base.current.payload);
  async function sync(force?: "device" | "cloud") {
    if (
      !account ||
      !base.current ||
      running.current ||
      !alive.current ||
      (!force && conflict)
    )
      return;
    if (!navigator.onLine) {
      set("Offline · saved on device");
      return;
    }
    running.current = true;
    setSyncing(true);
    const local = current.current;
    try {
      await queue.current;
      if (!alive.current || current.current !== local) return;
      // A clean client only needs the version until a peer writes a change.
      if (!force && sameLog(local, base.current.payload)) {
        const probe = await supabase
          .from("tempo_logs")
          .select("version")
          .eq("owner_id", account.uid)
          .single();
        if (probe.error) throw probe.error;
        if (!alive.current || current.current !== local) return;
        if (probe.data.version === base.current.version) {
          set("Synced");
          return;
        }
      }
      const cloud = await remote(account.uid);
      if (!cloud) throw Error();
      if (!alive.current || current.current !== local) return;
      let next: Data;
      try {
        if (force && cloud.version !== conflict?.version) throw new Conflict();
        next =
          force === "cloud"
            ? cloud.payload
            : force === "device"
              ? local
              : merge(base.current.payload, local, cloud.payload);
      } catch (e) {
        if (!(e instanceof Conflict)) throw e;
        flag(cloud);
        ask(null);
        set("Sync paused · conflicting edits");
        return;
      }
      const ack = sameLog(next, cloud.payload)
        ? cloud
        : await write(account.uid, next, cloud.version);
      if (!alive.current) return;
      if (local !== current.current) {
        set("Changes pending");
        return;
      }
      if (base.current.version !== ack.version) {
        apply(next, ack);
        await queue.current;
        base.current = ack;
      }
      flag(null);
      ask(null);
      set("Synced");
    } catch {
      set("Sync pending · retry online");
    } finally {
      running.current = false;
      setSyncing(false);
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
            Both devices edited the same data. Export a backup before choosing
            which entire log to keep. The other version will be replaced.
          </p>
          {confirm ? (
            <>
              <button
                className="danger wide"
                onClick={() => void sync(confirm)}
              >
                Confirm keeping {confirm} log
              </button>
              <button className="secondary wide" onClick={() => ask(null)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button className="secondary wide" onClick={() => ask("cloud")}>
                Keep cloud log
              </button>
              <button className="secondary wide" onClick={() => ask("device")}>
                Keep device log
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
