// LCX Helm: account management for admins.
// Deploy: supabase functions deploy admin-users
// Needs these secrets (Supabase sets the first two for you):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_URL (e.g. https://helm.lcx.com)
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = Deno.env.get("SITE_URL") ?? "";
const ROLES = ["admin", "member", "viewer"];

const cors = {
  "Access-Control-Allow-Origin": SITE || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST" }, 405);

  // who is asking: must be an active admin who has passed two-factor
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  if (!jwt) return reply({ error: "Sign in first" }, 401);
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const { data: who, error: whoErr } = await admin.auth.getUser(jwt);
  if (whoErr || !who?.user) return reply({ error: "Session expired, sign in again" }, 401);
  let aal = "aal1";
  try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal ?? "aal1"; } catch { /* keep aal1 */ }
  if (aal !== "aal2") return reply({ error: "Finish the two-factor step first" }, 403);

  const { data: me } = await admin.from("members").select("role,active").eq("user_id", who.user.id).maybeSingle();
  if (!me || !me.active || me.role !== "admin") return reply({ error: "Only admins can manage accounts" }, 403);

  let body: Record<string, string>;
  try { body = await req.json(); } catch { return reply({ error: "Bad request" }, 400); }
  const action = body.action;

  try {
    if (action === "invite") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const name = String(body.name ?? "").trim();
      const role = ROLES.includes(body.role) ? body.role : "member";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) return reply({ error: "Enter a name and a valid email" }, 400);
      const { data: exists } = await admin.from("members").select("user_id").eq("email", email).maybeSingle();
      if (exists) return reply({ error: "That person already has an account" }, 409);
      // with a temporary password the account works straight away and no email is sent;
      // without one, Supabase emails an invite link
      const temp = String(body.password ?? "");
      if (temp && temp.length < 10) return reply({ error: "The temporary password needs at least 10 characters" }, 400);
      const { data, error } = temp
        ? await admin.auth.admin.createUser({ email, password: temp, email_confirm: true, user_metadata: { name, must_change_password: true } })
        : await admin.auth.admin.inviteUserByEmail(email, { redirectTo: SITE ? `${SITE}/?flow=invite` : undefined, data: { name } });
      if (error) return reply({ error: error.message }, 400);
      const { error: insErr } = await admin.from("members").insert({
        user_id: data.user.id, email, name, role, active: true, invited_by: who.user.id,
      });
      if (insErr) {
        await admin.auth.admin.deleteUser(data.user.id);
        return reply({ error: insErr.message }, 400);
      }
      await admin.from("audit_log").insert({ by_user: who.user.id, action: "invite", coll: "members", id: email });
      return reply({ ok: true, user_id: data.user.id });
    }

    const target = String(body.user_id ?? "");
    if (!target) return reply({ error: "Missing user" }, 400);
    const { data: t } = await admin.from("members").select("*").eq("user_id", target).maybeSingle();
    if (!t) return reply({ error: "No such account" }, 404);

    if (action === "resend") {
      const { error } = await admin.auth.admin.inviteUserByEmail(t.email, { redirectTo: SITE ? `${SITE}/?flow=invite` : undefined, data: { name: t.name } });
      if (error) return reply({ error: error.message }, 400);
      return reply({ ok: true });
    }

    if (action === "reset_mfa") {
      const { data: f, error } = await admin.auth.admin.mfa.listFactors({ userId: target });
      if (error) return reply({ error: error.message }, 400);
      for (const factor of f?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ userId: target, id: factor.id });
      await admin.auth.admin.signOut(target).catch(() => {});
      await admin.from("audit_log").insert({ by_user: who.user.id, action: "reset_mfa", coll: "members", id: t.email });
      return reply({ ok: true });
    }

    if (action === "set_active") {
      const active = String(body.active) === "true";
      const { error } = await admin.from("members").update({ active }).eq("user_id", target);
      if (error) return reply({ error: error.message }, 400);
      // a disabled account is also signed out everywhere and blocked from signing in
      await admin.auth.admin.updateUserById(target, { ban_duration: active ? "none" : "876000h" });
      await admin.from("audit_log").insert({ by_user: who.user.id, action: active ? "enable" : "disable", coll: "members", id: t.email });
      return reply({ ok: true });
    }

    if (action === "remove") {
      if (target === who.user.id) return reply({ error: "You can't remove your own account" }, 400);
      if (t.role === "admin") {
        const { count } = await admin.from("members").select("*", { count: "exact", head: true }).eq("role", "admin").eq("active", true);
        if ((count ?? 0) <= 1) return reply({ error: "There must be at least one active admin" }, 400);
      }
      const { error } = await admin.auth.admin.deleteUser(target);
      if (error) return reply({ error: error.message }, 400);
      await admin.from("audit_log").insert({ by_user: who.user.id, action: "remove", coll: "members", id: t.email });
      return reply({ ok: true });
    }

    return reply({ error: "Unknown action" }, 400);
  } catch (e) {
    return reply({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
