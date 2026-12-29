import { test, expect, type Page } from "@playwright/test";
import { setup, users, log } from "./club.mjs";

const tap = (p: Page, name: string | RegExp) =>
  p
    .getByRole("button", { name, exact: typeof name === "string" })
    .first()
    .click();
const field = (p: Page, label: string) => p.getByLabel(label, { exact: true });
async function sizes(p: Page, tag: string) {
  for (const width of [320, 390, 651, 768, 1024, 1340]) {
    await p.setViewportSize({ width, height: 860 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
      tag + " at " + width,
    ).toBe(width);
    if (width === 390 && process.env.SCREENSHOTS)
      await p.screenshot({
        path: "test-results/" + tag + ".png",
        fullPage: true,
      });
  }
  await p.setViewportSize({ width: 390, height: 844 });
}
test("Friends guest, offline fallback, navigation and invitation sign-in", async ({
  page: p,
  context,
}) => {
  await p.goto("./#invite=12345678-aaaa-4ccc-8ccc-111111111111");
  await expect(p.getByText("You have a friend invitation")).toBeVisible();
  await expect(p.locator("nav [aria-current=page]")).toHaveText("Friends");
  await sizes(p, "guest");
  await context.setOffline(true);
  await expect(p.getByText("Friends is offline")).toBeVisible();
  await tap(p, "Train");
  await expect(p.locator(".calendarPanel")).toBeVisible();
});
test("group invite, private feed, challenge, calendar, completed workout and removal through local Postgres", async ({
  page: p,
  context,
}) => {
  test.setTimeout(95000);
  const { db, rpc, save } = await setup();
  const [a, b, c] = users;
  const email = "private@example.invalid";
  let row: any = { version: "start", payload: log };
  const profile = {
    avatar: "",
    requests: true,
    reminders: true,
    bio: "Morning sessions",
  };
  await rpc(b, "profile", { ...profile, handle: "jamie" });
  await rpc(c, "profile", { ...profile, handle: "avery" });
  const token = (await rpc(b, "invite")).invite.token;
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  try {
    await context.route("https://*.supabase.co/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const ok = (json: any) => route.fulfill({ status: 200, json });
      if (url.pathname.endsWith("/settings"))
        return ok({ external: { google: false } });
      if (url.pathname.endsWith("/token"))
        return ok({
          access_token: "synthetic",
          refresh_token: "synthetic",
          token_type: "bearer",
          expires_in: 3600,
          user: { id: a, email },
        });
      if (url.pathname.endsWith("/user")) return ok({ id: a, email });
      if (url.pathname.endsWith("/tempo_friends")) {
        const { action, args } = req.postDataJSON();
        try {
          return await ok(await rpc(a, action, args));
        } catch (e: any) {
          console.error(action, e.message);
          return route.fulfill({
            status: 400,
            json: { message: e.message, code: e.code },
          });
        }
      }
      if (url.pathname.endsWith("/tempo_logs")) {
        if (req.method() === "GET")
          return ok(
            url.searchParams.get("select") === "version"
              ? { version: row.version }
              : [row],
          );
        row = req.postDataJSON();
        await save(a, row.payload.history);
        return ok({ version: row.version });
      }
      return route.abort();
    });
    await p.goto("./#invite=" + token);
    await tap(p, "Sign in or create account");
    await field(p, "Email").fill(email);
    await field(p, "Password").fill("synthetic-only");
    await tap(p, "Sign in");
    await field(p, "Username").fill("andy");
    await p.getByLabel(/Allow requests/).check();
    await p.getByLabel(/Show nudges/).check();
    await sizes(p, "socialProfile");
    await tap(p, "Create profile");
    await tap(p, "Accept invitation");
    await expect(p.getByText("Friends · 1")).toBeVisible();
    await tap(p, "Create invite link");
    await expect(field(p, "Your invite link")).toHaveValue(/#invite=/);
    await tap(p, "Revoke link");
    await sizes(p, "socialPeople");
    await tap(p, "Feed");
    await tap(p, "Share");
    await p.getByLabel("@jamie").check();
    await tap(p, "Share with 1");
    await expect(p.locator("article")).toHaveCount(1);
    const post = (await rpc(b)).posts[0];
    expect((await rpc(c)).posts).toHaveLength(0);
    await rpc(b, "reply", { id: post.id, peer: a, body: "Great work!" });
    await tap(p, "Refresh friends");
    await expect(p.getByText(/Great work!/)).toBeVisible();
    await sizes(p, "socialFeed");
    await tap(p, "Groups");
    await field(p, "Group name").fill("Training partners");
    await tap(p, "Create group");
    await p.getByText(/Manage group/).click();
    await p
      .getByRole("combobox", { name: "Invite a friend" })
      .selectOption({ label: "@jamie" });
    await tap(p, "Invite to group");
    await expect(p.getByText(/@jamie · Invited/)).toBeVisible();
    const team = (await rpc(b)).teams[0];
    await rpc(b, "join", { id: team.id });
    await tap(p, "Workout or challenge");
    await field(p, "Event name").fill("Push together");
    await tap(p, "Schedule group workout");
    await tap(p, "RSVP going");
    await tap(p, "Add to my calendar");
    await expect(p.getByRole("button", { name: /In Train/ })).toBeVisible();
    await tap(p, "Workout or challenge");
    await p
      .getByRole("combobox", { name: "Event type" })
      .selectOption("consistency");
    await field(p, "Event name").fill("Show up");
    await tap(p, "Create challenge");
    await tap(p, "Join challenge");
    await expect(p.getByText("0%")).toBeVisible();
    await sizes(p, "socialGroup");
    await tap(p, "Today");
    await tap(p, "Review workout");
    await tap(p, "Start workout");
    await expect(field(p, "lb")).toHaveValue("");
    await field(p, "lb").fill("100");
    await tap(p, "Complete set 1");
    await tap(p, "Finish");
    await tap(p, "Save workout");
    await expect
      .poll(
        async () =>
          (await rpc(b)).teams[0].events.find((e: any) => e.kind === "session")
            .entries[0]?.result,
        { timeout: 12000 },
      )
      .toBe(true);
    await tap(p, "Friends");
    await tap(p, "Groups");
    await expect(p.getByText("8.33%")).toBeVisible();
    await tap(p, "People");
    p.once("dialog", (x) => x.accept());
    await tap(p, "Remove friend");
    await expect(p.getByText("Friends · 0")).toBeVisible();
    expect((await rpc(b)).teams).toHaveLength(0);
    expect((await rpc(b)).posts).toHaveLength(0);
    expect(errors).toEqual([]);
  } finally {
    await context.unrouteAll({ behavior: "wait" });
    await db.close();
  }
});
