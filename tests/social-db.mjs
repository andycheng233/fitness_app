import assert from "node:assert/strict";
import { setup, users } from "./club.mjs";
const [a, b, c] = users;
const { db, rpc, save, as } = await setup();
try {
  await db.exec("set role anon");
  await assert.rejects(
    db.query("select public.tempo_friends('view')"),
    /permission denied/,
  );
  await db.exec("reset role");
  await assert.rejects(
    as(a, (tx) => tx.query("select * from tempo_club.people")),
    /permission denied/,
  );
  await assert.rejects(
    as(a, (tx) => tx.query("select tempo_club.dashboard($1)", [b])),
    /permission denied/,
  );
  for (const [i, id] of users.entries())
    await rpc(id, "profile", {
      handle: ["andy", "jamie", "alex"][i],
      avatar: "",
      bio: "private profile",
      requests: true,
      reminders: true,
    });
  const invite = (await rpc(a, "invite")).invite.token;
  assert.equal((await rpc(b, "preview", { id: invite })).handle, "andy");
  await rpc(b, "redeem", { id: invite });
  await assert.rejects(rpc(c, "redeem", { id: invite }), /expired/);
  const link = (await rpc(a)).links[0].id;
  await rpc(a, "nudge", { id: link });
  await assert.rejects(rpc(a, "nudge", { id: link }), /muted/);
  await rpc(b, "mute", { id: link });
  assert.equal((await rpc(b)).links[0].nudge, null);
  let pending = (await rpc(c, "request", { handle: "andy" })).links[0];
  assert.equal(pending.bio, null);
  await assert.rejects(rpc(c, "accept", { id: pending.id }), /unavailable/);
  await rpc(a, "accept", { id: pending.id });
  const post = (
    await rpc(a, "share", {
      kind: "Workout",
      body: "Upper body",
      audience: [link],
    })
  ).posts[0];
  assert.equal((await rpc(c)).posts.length, 0);
  await assert.rejects(
    rpc(c, "reply", { id: post.id, peer: a, body: "no" }),
    /unavailable/,
  );
  await rpc(b, "reply", { id: post.id, peer: a, body: "Nice!" });
  assert.equal((await rpc(a)).posts[0].responses[0].body, "Nice!");
  const team = (await rpc(a, "group", { title: "Team" })).teams[0].id;
  await rpc(a, "add", { id: team, link });
  assert.equal((await rpc(b)).teams[0].joined, false);
  await assert.rejects(rpc(c, "join", { id: team }), /unavailable/);
  await rpc(b, "join", { id: team });
  const event = {
    id: team,
    title: "Morning",
    kind: "session",
    begins: new Date().toISOString(),
    zone: "UTC",
    routine: "push",
  };
  await assert.rejects(rpc(b, "event", event), /host/);
  let ev = (await rpc(a, "event", event)).teams[0].events[0];
  assert(!JSON.stringify(ev).includes("personal cue"));
  assert(!JSON.stringify(ev).includes("185"));
  assert.equal(ev.routine.blocks[0].sets[0].b, "8");
  await assert.rejects(rpc(c, "enter", { id: ev.id }), /unavailable/);
  await rpc(b, "enter", { id: ev.id, going: true });
  for (const kind of ["strength", "consistency"]) {
    let e = (
      await rpc(a, "event", { ...event, kind, lift: "Bench Press" })
    ).teams[0].events.find((x) => x.kind === kind);
    await rpc(b, "enter", { id: e.id, target: 2 });
    await rpc(b, "enter", { id: e.id, target: 1 });
  }
  const workout = {
    eventId: ev.id,
    end: Date.now() - 100,
    unit: "lb",
    blocks: [
      {
        name: "Bench Press",
        mode: "lift",
        sets: [
          { done: true, warm: false, a: "100", b: "3" },
          { done: true, warm: true, a: "300", b: "1" },
        ],
      },
    ],
  };
  await save(b, [workout, workout]);
  const scores = async () =>
    Object.fromEntries(
      (await rpc(a)).teams[0].events.map((e) => [e.kind, e.entries[0]?.result]),
    );
  const total = await scores();
  assert.equal(total.session, true);
  assert.equal(total.strength.kg, 45.3592);
  assert.deepEqual(total.consistency, { pct: 12.5, weeks: [1, 0, 0, 0] });
  // Server freezes results after the host-zone grace period. The unjoined third account cannot submit scores.
  await db.exec(
    "update tempo_club.events set begins=now()-interval '31 days' where kind='strength'",
  );
  await save(b, []);
  assert.equal((await scores()).strength.kg, 45.3592);
  await assert.rejects(
    rpc(a, "enter", {
      id: (await rpc(a)).teams[0].events.find((e) => e.kind === "strength").id,
    }),
    /closes/,
  );
  assert.equal((await scores()).consistency.pct, 0);
  assert.equal((await scores()).session, false);
  await rpc(a, "remove", { id: link });
  assert.equal((await rpc(b)).posts.length, 0);
  assert.equal((await rpc(b)).teams.length, 0);
  assert.equal((await rpc(a)).posts[0].responses.length, 0);
  await rpc(b, "redeem", { id: (await rpc(a, "invite")).invite.token });
  assert.equal((await rpc(b)).posts.length, 0);
  console.log(
    "Passed three-account permissions, requests, one-use links, revocation, sanitized routine, RSVPs, scoring, corrections and frozen targets",
  );
} catch (e) {
  console.error(e.message, e.where, e.internalQuery, e.stack?.slice(0, 460));
  process.exitCode = 1;
} finally {
  await db.close();
}
