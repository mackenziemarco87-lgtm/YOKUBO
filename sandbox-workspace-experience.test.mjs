import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { workspaceExperienceMode } from "./lib/workspace-experience.mjs";

test("preview routing only activates in the designated sandbox", () => {
  const url = "https://czviflglxvhbmmjdphbm.supabase.co";
  assert.equal(workspaceExperienceMode({ VERCEL_ENV: "production" }), "live");
  assert.equal(workspaceExperienceMode({ VERCEL_ENV: "preview", YOKUBO_BUSINESS_EXPERIENCE_PREVIEW: "true", NEXT_PUBLIC_SUPABASE_URL: url }), "sandbox");
  assert.equal(workspaceExperienceMode({ VERCEL_ENV: "preview", YOKUBO_BUSINESS_EXPERIENCE_PREVIEW: "true", NEXT_PUBLIC_SUPABASE_URL: "https://pwyvmcjmzfynfcdplmqx.supabase.co" }), null);
  assert.equal(workspaceExperienceMode({ VERCEL_ENV: "preview", NEXT_PUBLIC_SUPABASE_URL: url }), null);
  assert.equal(workspaceExperienceMode({ VERCEL_ENV: "development", YOKUBO_BUSINESS_EXPERIENCE_PREVIEW: "true", NEXT_PUBLIC_SUPABASE_URL: url }), null);
});

test("sandbox experiences use the owner's current Hotel plan and protect other workspaces", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      grant usage on schema public, auth to authenticated;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table public.workspaces(id uuid primary key, created_by uuid);
      create table public.workspace_members(workspace_id uuid, user_id uuid);
      create table public.billing_subscriptions(user_id uuid, stripe_price_id text, status text, current_period_end timestamptz, trial_end timestamptz);
      insert into public.workspaces values
        ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
        ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002');
      insert into public.workspace_members values
        ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
        ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002'),
        ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003');
      insert into public.billing_subscriptions values
        ('00000000-0000-0000-0000-000000000001','price_1UgAJMBuFp984TxnNQJI9Jn7','active',now()+interval '1 month',null),
        ('00000000-0000-0000-0000-000000000002','price_1UjOQXBuFp984Txnyd7RKGKZ','active',now()+interval '1 month',null);
    `);
    const sql = await readFile(new URL("./production-draft/sandbox-workspace-experience.sql",import.meta.url),"utf8");
    await db.exec(sql); await db.exec(sql);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",["00000000-0000-0000-0000-000000000001"]);
    assert.equal((await db.query("select public.sandbox_workspace_experience($1) as value",["10000000-0000-0000-0000-000000000001"])).rows[0].value,"business");
    assert.equal((await db.query("select public.sandbox_workspace_experience($1) as value",["10000000-0000-0000-0000-000000000002"])).rows[0].value,null);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",["00000000-0000-0000-0000-000000000003"]);
    assert.equal((await db.query("select public.sandbox_workspace_experience($1) as value",["10000000-0000-0000-0000-000000000002"])).rows[0].value,"hotel");
    assert.equal((await db.query("select * from public.list_my_sandbox_workspace_experiences()")).rows.length,1);
    await db.exec("set role anon");
    await assert.rejects(db.query("select public.sandbox_workspace_experience($1)",["10000000-0000-0000-0000-000000000002"]),/permission denied/i);
  } finally { await db.close(); }
});
