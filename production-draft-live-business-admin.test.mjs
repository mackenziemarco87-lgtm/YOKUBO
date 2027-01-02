import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const pro = "00000000-0000-0000-0000-000000000001";
const hotel = "00000000-0000-0000-0000-000000000002";
const member = "00000000-0000-0000-0000-000000000003";
const admin = "00000000-0000-0000-0000-000000000004";
const proWorkspace = "10000000-0000-0000-0000-000000000001";
const hotelWorkspace = "10000000-0000-0000-0000-000000000002";

test("live workspace experiences and admin data enforce membership and plans", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      grant usage on schema auth, public to authenticated, anon;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant execute on function auth.uid() to authenticated, anon;
      create table auth.users(id uuid primary key, email text);
      create table public.platform_admins(user_id uuid primary key);
      create table public.workspaces(id uuid primary key, created_by uuid not null);
      create table public.workspace_members(workspace_id uuid, user_id uuid, role text);
      create table public.test_plans(owner_id uuid primary key, plan text);
      create function public.live_owner_plan(u uuid) returns text language sql stable security definer as $$ select plan from public.test_plans where owner_id=u $$;
      create function public.has_workspace_role(w uuid, roles text[]) returns boolean language sql stable security definer as $$ select exists(select 1 from public.workspace_members where workspace_id=w and user_id=auth.uid() and role=any(roles)) $$;
      create table public.billing_subscriptions(user_id uuid, stripe_price_id text, status text, current_period_end timestamptz, trial_end timestamptz, updated_at timestamptz);
      create table public.hotel_profiles(workspace_id uuid primary key, room_count integer);
      create table public.hotel_daily_figures(workspace_id uuid, figure_date date, occupied_rooms integer, total_rooms integer, arrivals integer, departures integer, updated_at timestamptz, primary key(workspace_id,figure_date));
      create table public.hotel_requests(workspace_id uuid);
      create table public.housekeeping_rooms(workspace_id uuid);
      create table public.front_desk_movements(workspace_id uuid);
      create table public.hotel_maintenance(workspace_id uuid);
      create table public.guest_feedback(workspace_id uuid);
      create table public.hotel_review_settings(workspace_id uuid);
      create function public.create_hotel_agent(uuid,text,text,text) returns uuid language sql as $$ select null::uuid $$;
      grant execute on function public.create_hotel_agent(uuid,text,text,text) to authenticated;
      insert into auth.users values ('${pro}','pro@example.invalid'),('${hotel}','hotel@example.invalid'),('${member}','member@example.invalid'),('${admin}','admin@example.invalid');
      insert into public.platform_admins values ('${admin}');
      insert into public.test_plans values ('${pro}','pro'),('${hotel}','hotel');
      insert into public.workspaces values ('${proWorkspace}','${pro}'),('${hotelWorkspace}','${hotel}');
      insert into public.workspace_members values ('${proWorkspace}','${pro}','owner'),('${hotelWorkspace}','${hotel}','owner'),('${hotelWorkspace}','${member}','member');
      insert into public.billing_subscriptions values ('${pro}','price_test_pro','active',now()+interval '1 month',null,now());
      insert into public.hotel_profiles values ('${proWorkspace}',10),('${hotelWorkspace}',10);
    `);
    for (const table of ["hotel_profiles","hotel_requests","hotel_daily_figures","housekeeping_rooms","front_desk_movements","hotel_maintenance","guest_feedback","hotel_review_settings"]) {
      await db.exec(`alter table public.${table} enable row level security; grant select,insert,update,delete on public.${table} to authenticated; create policy fixture_access on public.${table} for all to authenticated using (true) with check (true);`);
    }
    const prerequisites = await readFile(new URL("./production-draft/live-business-prerequisites.sql", import.meta.url), "utf8");
    const enforcement = await readFile(new URL("./production-draft/live-hotel-plan-enforcement.sql", import.meta.url), "utf8");
    const migration = prerequisites + "\n" + enforcement;
    assert.doesNotMatch(migration, /\b(?:insert\s+into|update|delete\s+from)\s+public\.billing_subscriptions\b/i);
    await db.exec(prerequisites); await db.exec(enforcement);
    await db.exec(prerequisites); await db.exec(enforcement); // Safe to apply again.
    await db.exec("set role authenticated");
    async function signIn(id) { await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]); }
    await signIn(pro);
    assert.equal((await db.query("select public.live_workspace_experience($1) as value",[proWorkspace])).rows[0].value, "business");
    assert.equal((await db.query("select public.live_workspace_experience($1) as value",[hotelWorkspace])).rows[0].value, null);
    assert.equal((await db.query("select * from public.list_my_live_workspace_experiences()")).rows.length, 1);
    assert.equal((await db.query("select count(*)::int as n from public.hotel_profiles")).rows[0].n, 0);
    await assert.rejects(db.query("insert into public.hotel_requests values ($1)",[proWorkspace]), /row-level security/);
    await assert.rejects(db.query("select public.save_hotel_daily_figures($1,current_date,1,1,0)",[proWorkspace]), /access denied/i);
    assert.equal((await db.query("select public.is_platform_admin() as value")).rows[0].value, false);
    await assert.rejects(db.query("select * from public.admin_live_subscriptions()"), /access denied/i);
    // Switching plans hides and restores hotel data without deleting it.
    await db.exec("reset role");
    await db.query("update public.test_plans set plan='hotel' where owner_id=$1", [pro]);
    await db.exec("set role authenticated");
    await signIn(pro);
    assert.equal((await db.query("select public.live_workspace_experience($1) as value",[proWorkspace])).rows[0].value, "hotel");
    assert.equal((await db.query("select count(*)::int as n from public.hotel_profiles")).rows[0].n, 1);
    await db.exec("reset role");
    await db.query("update public.test_plans set plan='pro' where owner_id=$1", [pro]);
    assert.equal((await db.query("select count(*)::int as n from public.hotel_profiles")).rows[0].n, 2);
    await db.exec("set role authenticated");
    await signIn(pro);
    assert.equal((await db.query("select count(*)::int as n from public.hotel_profiles")).rows[0].n, 0);
    await signIn(member);
    assert.equal((await db.query("select public.live_workspace_experience($1) as value",[hotelWorkspace])).rows[0].value, "hotel");
    assert.equal((await db.query("select public.is_live_hotel_workspace($1) as value",[hotelWorkspace])).rows[0].value, true);
    await signIn(hotel);
    assert.equal((await db.query("select count(*)::int as n from public.hotel_profiles")).rows[0].n, 1);
    await db.query("select public.save_hotel_daily_figures($1,current_date,1,1,0)",[hotelWorkspace]);
    assert.equal((await db.query("select count(*)::int as n from public.hotel_daily_figures")).rows[0].n, 1);
    await signIn(admin);
    assert.equal((await db.query("select public.is_platform_admin() as value")).rows[0].value, true);
    assert.equal((await db.query("select * from public.admin_live_subscriptions()")).rows.length, 1);
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select public.is_platform_admin()"), /permission denied/i);
  } finally { await db.close(); }
});


