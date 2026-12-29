import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export const users = ["1", "2", "3"].map(
  (c) => c.repeat(8) + "-1111-4111-8111-111111111111",
);
export const log = {
  revision: 0,
  unit: "lb",
  tracking: { goals: {}, weights: {}, rests: {} },
  library: [],
  history: [],
  active: null,
  rest: 90,
  routines: [
    {
      name: "Push A",
      id: "push",
      unit: "lb",
      blocks: [
        {
          name: "Bench Press",
          group: "Chest",
          mode: "lift",
          note: "personal cue",
          sets: [{ warm: false, done: false, a: "185", b: "8" }],
        },
      ],
    },
  ],
};
export async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
 grant usage on schema auth to authenticated;`);
  for (const file of ["001_log", "002_friends", "003_event_index"])
    await db.exec(readFileSync("supabase/" + file + ".sql", "utf8"));
  for (const id of users) {
    await db.query("insert into auth.users values($1)", [id]);
    await db.query(
      "insert into public.tempo_logs(owner_id,payload) values ($1,$2)",
      [id, log],
    );
  }
  const as = (who, cb) =>
    db.transaction(async (tx) => {
      await tx.exec("set local role authenticated");
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
        who,
      ]);
      return cb(tx);
    });
  const rpc = (who, action = "view", args = {}) =>
    as(
      who,
      async (tx) =>
        (
          await tx.query("select public.tempo_friends($1,$2) as state", [
            action,
            args,
          ])
        ).rows[0].state,
    );
  const save = (who, history) =>
    as(who, (tx) =>
      tx.query(
        "update public.tempo_logs set payload=$1,version=gen_random_uuid() where owner_id=$2",
        [{ ...log, history }, who],
      ),
    );
  return { db, rpc, save, as };
}
