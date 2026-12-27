import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('real live subscription rules enforce workspace and message privacy', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      create table public.workspaces(id uuid primary key default gen_random_uuid(),created_by uuid,name text,created_at timestamptz default now());
      create table public.hotel_profiles(workspace_id uuid primary key,room_count integer);
      create table public.workspace_members(workspace_id uuid,user_id uuid,role text,primary key(workspace_id,user_id));
      create table public.workspace_invitations(id uuid default gen_random_uuid() primary key,workspace_id uuid,email text,role text,invited_by uuid,status text default 'pending');
      create table public.billing_subscriptions(stripe_subscription_id text primary key,user_id uuid,stripe_price_id text,status text,current_period_start timestamptz,current_period_end timestamptz,trial_end timestamptz);
      insert into auth.users values ('00000000-0000-0000-0000-000000000001','owner@example.test',now()),('00000000-0000-0000-0000-000000000002','team@example.test',now()),('00000000-0000-0000-0000-000000000003','outside@example.test',now()),('00000000-0000-0000-0000-000000000004','legacy@example.test',now());
      insert into public.workspaces(id,created_by,name) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Hotel'),('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','Legacy');
      insert into public.hotel_profiles values ('10000000-0000-0000-0000-000000000001',20);
      insert into public.workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','owner'),('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','member'),('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','owner');
      insert into public.billing_subscriptions values ('sub_fixture','00000000-0000-0000-0000-000000000001','price_1UptMPI663ycMe12miTU3gXa','active',now()-interval '1 day',now()+interval '1 day',null);`);
    for (const file of ['live-workspace-tables.sql','live-agents-table.sql','live-ai-credit-tables.sql','live-workspace-access.sql','live-legacy-transition.sql','live-workspace-policies.sql','live-agent-edit-functions.sql','live-hotel-core-functions.sql'])
      await db.exec(await readFile(new URL(`./production-draft/${file}`, import.meta.url), 'utf8'));
    await db.exec(`insert into public.hotel_agents(id,workspace_id,name,job,instructions,created_by) values('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Assistant','Support','Help','00000000-0000-0000-0000-000000000001'),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Legacy assistant','Support','Help','00000000-0000-0000-0000-000000000004');
      insert into public.workspace_messages(workspace_id,sender_id,recipient_id,body) values('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','Private'); set role authenticated;`);
    const as = n => db.query("select set_config('request.jwt.claim.sub',$1,false)", [`00000000-0000-0000-0000-00000000000${n}`]);
    const count = async table => (await db.query(`select count(*)::int as n from public.${table}`)).rows[0].n;
    await as(1); assert.equal(await count('hotel_agents'), 1); assert.equal(await count('workspace_messages'), 1);
    await db.query("select public.update_agent_website_origin($1,$2,'https://hotel.example')",['10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001']);
    await db.query("select public.save_hotel_daily_figures($1,current_date,10,2,1)",['10000000-0000-0000-0000-000000000001']);
    await assert.rejects(db.query("select public.save_hotel_daily_figures($1,current_date,21,2,1)",['10000000-0000-0000-0000-000000000001']),/exceed/);
    await db.query("select public.save_housekeeping_room($1,'101','clean')",['10000000-0000-0000-0000-000000000001']);
    await db.exec("insert into public.front_desk_movements(id,workspace_id,room,movement_date,movement_type,created_by) values('50000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','101',current_date,'departure','00000000-0000-0000-0000-000000000001')");
    await db.query("select public.update_front_desk_status($1,$2,'completed')",['10000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001']);
    assert.deepEqual((await db.query("select status,occupancy_status from public.housekeeping_rooms where room='101'")).rows,[{status:'needs_cleaning',occupancy_status:'vacant'}]);
    await as(2); assert.equal(await count('hotel_agents'), 1); assert.equal(await count('workspace_messages'), 1);
    await as(3); assert.equal(await count('hotel_agents'), 0); assert.equal(await count('workspace_messages'), 0);
    await as(4); assert.equal(await count('hotel_agents'), 1);
    assert.equal((await db.query('select * from public.list_my_live_workspaces()')).rows[0].access_allowed,true);
    await db.exec("reset role; insert into public.billing_subscriptions values ('sub_legacy','00000000-0000-0000-0000-000000000004','price_1UptMPI663ycMe12miTU3gXa','active',now()-interval '1 day',now()+interval '1 day',null); set role authenticated");
    assert.equal(await count('hotel_agents'),1);
    await db.exec("reset role; update public.billing_subscriptions set status='canceled' where stripe_subscription_id='sub_legacy'; set role authenticated");
    assert.equal(await count('hotel_agents'),0);
    assert.equal((await db.query('select * from public.list_my_live_workspaces()')).rows[0].access_allowed,false);
    await as(3);
    await assert.rejects(db.query("select public.update_agent_website_origin($1,$2,'https://attacker.example')",['10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001']),/access denied/);
    await assert.rejects(db.query("select public.save_hotel_daily_figures($1,current_date,1,1,1)",['10000000-0000-0000-0000-000000000001']),/access denied/);
    await db.exec("reset role; update public.billing_subscriptions set current_period_end=now()-interval '1 second'; set role authenticated");
    await as(1); assert.equal(await count('hotel_agents'), 0); assert.equal(await count('workspace_messages'), 0);
    await db.exec("reset role; update public.billing_subscriptions set current_period_end=now()+interval '1 day',stripe_price_id='price_1UgAJMBuFp984TxnNQJI9Jn7',status='trialing',trial_end=now()+interval '1 day'; set role authenticated");
    await as(1); assert.equal(await count('hotel_agents'), 0); assert.equal(await count('workspace_messages'), 0);
    await db.exec("reset role; update public.billing_subscriptions set stripe_price_id='price_1UptQ3I663ycMe12FqRYCt1v',status='active'; set role authenticated");
    await as(1); assert.equal(await count('hotel_agents'), 1); assert.equal(await count('workspace_messages'), 1);
    await db.exec("reset role; update public.billing_subscriptions set status='canceled'; set role authenticated");
    await as(1); assert.equal(await count('hotel_agents'), 0); assert.equal(await count('workspace_messages'), 0);
    await as(2); assert.equal(await count('hotel_agents'), 0); assert.equal(await count('workspace_messages'), 0);
  } finally { await db.close(); }
});
