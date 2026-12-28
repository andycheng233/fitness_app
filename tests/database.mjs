import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const one = "11111111-1111-4111-8111-111111111111";
const two = "22222222-2222-4222-8222-222222222222";
const payload = JSON.stringify({
  history: [],
  routines: [],
  library: [],
  unit: "kg",
  tracking: {},
});
await db.exec(`
 create role anon; create role authenticated;
 create schema auth; create table auth.users(id uuid primary key);
 insert into auth.users values ('${one}'), ('${two}');
 create function auth.uid() returns uuid language sql stable as $$
 select current_setting('request.jwt.claim.sub',true)::uuid $$;
 grant usage on schema auth to authenticated;
`);
await db.exec(readFileSync("supabase/001_log.sql", "utf8"));
await db.exec("set role anon");
await assert.rejects(
  db.query("select * from public.tempo_logs"),
  /permission denied/,
);
await db.exec(`set role authenticated; set request.jwt.claim.sub='${one}'`);
const row = (
  await db.query(
    "insert into public.tempo_logs(payload) values ($1) returning *",
    [payload],
  )
).rows[0];
assert.equal(row.owner_id, one);
await assert.rejects(
  db.query("insert into public.tempo_logs(owner_id,payload) values ($1,$2)", [
    two,
    payload,
  ]),
  /row-level security/,
);
const update = () =>
  db.query(
    "update public.tempo_logs set payload=$1,version=gen_random_uuid() where version=$2 returning version",
    [payload, row.version],
  );
await db.exec(`set request.jwt.claim.sub='${two}'`);
assert.equal(
  (await db.query("select * from public.tempo_logs")).rows.length,
  0,
);
assert.equal((await update()).rows.length, 0);
await db.exec(`set request.jwt.claim.sub='${one}'`);
assert.equal((await update()).rows.length, 1);
assert.equal((await update()).rows.length, 0);
await db.close();
console.log(
  "Passed anonymous denial, ownership, isolation and stale-write checks",
);
