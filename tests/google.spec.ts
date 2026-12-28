import { test, expect, type Page } from "@playwright/test";
async function openAccount(p: Page) {
  await p.getByRole("button", { name: "Settings", exact: true }).click();
  await p.getByRole("button", { name: "Sign in or create account" }).click();
}
test("Google callback, automatic session restoration and explicit logout", async ({
  page: p,
  context,
  baseURL,
}) => {
  let starts = 0,
    exchanges = 0,
    stored: any = null;
  const uid = "22222222-2222-4222-8222-222222222222";
  await context.route("https://*.supabase.co/**", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    const ok = (json: any) => r.fulfill({ status: 200, json });
    if (url.pathname.endsWith("/settings"))
      return ok({ external: { google: true } });
    if (url.pathname.endsWith("/authorize")) {
      starts++;
      expect(url.searchParams.get("provider")).toBe("google");
      expect(url.searchParams.get("code_challenge_method")?.toLowerCase()).toBe(
        "s256",
      );
      expect(url.searchParams.get("redirect_to")).toBe(baseURL);
      return r.fulfill({
        status: 302,
        headers: { Location: baseURL + "?code=synthetic-code" },
      });
    }
    if (url.pathname.endsWith("/token")) {
      exchanges++;
      expect(req.postDataJSON().auth_code).toBe("synthetic-code");
      expect(req.postDataJSON().code_verifier).toBeTruthy();
      return ok({
        access_token: "synthetic-session",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "synthetic-only",
        user: { id: uid, email: "tempo@example.invalid" },
      });
    }
    if (url.pathname.endsWith("/logout")) return ok({});
    if (url.pathname.endsWith("/tempo_logs")) {
      if (req.method() === "POST") {
        stored = req.postDataJSON();
        return ok({ version: stored.version });
      }
      return ok(
        url.searchParams.get("select") === "version"
          ? { version: stored.version }
          : stored
            ? [stored]
            : [],
      );
    }
    return r.abort();
  });
  await p.goto("./");
  await p.getByRole("button", { name: /Rest day/ }).click();
  await openAccount(p);
  await p.getByRole("button", { name: "Continue with Google" }).click();
  await p.getByText("Set up your account").waitFor();
  expect(stored).toBeNull();
  await p.getByText("Copy my log and sync").click();
  await expect(p.getByRole("button", { name: "Synced" })).toBeVisible();
  await expect(p).toHaveURL(baseURL!);
  await p.reload();
  await expect(p.getByRole("button", { name: "Synced" })).toBeVisible();
  await expect(p.getByRole("button", { name: /Rest logged/ })).toBeVisible();
  await p.getByRole("button", { name: "Settings" }).click();
  await p.getByRole("button", { name: "Sign out" }).click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await p.reload();
  await openAccount(p);
  expect([starts, exchanges]).toEqual([1, 1]);
});
test("provider disabled and cancelled callback still allow local and email use", async ({
  page: p,
  context,
}) => {
  await context.route("https://*.supabase.co/**", (r) =>
    r.fulfill({ json: { external: { google: false } } }),
  );
  await p.goto("./?error=access_denied");
  await expect(p.getByRole("status")).toContainText("Sign-in didn’t finish");
  await p.getByText("Dismiss").click();
  await openAccount(p);
  await expect(
    p.getByRole("button", { name: "Continue with Google" }),
  ).toHaveCount(0);
  await expect(p.getByLabel("Email")).toBeVisible();
});
