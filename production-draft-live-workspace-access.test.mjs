import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('live workspace access and invitations enforce ownership, status and Pro team limit', async () => {
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      create table public.workspaces(id uuid primary key default gen_random_uuid(),created_by uuid,name text,created_at timestamptz default now());
      create table public.workspace_members(workspace_id uuid,user_id uuid,role text,primary key(workspace_id,user_id));
      create table public.workspace_invitations(id uuid default gen_random_uuid() primary key,workspace_id uuid,email text,role text,invited_by uuid,status text default 'pending');
      create table public.billing_subscriptions(user_id uuid,stripe_price_id text,status text,current_period_start timestamptz,current_period_end timestamptz,trial_end timestamptz);
      insert into auth.users values ('00000000-0000-0000-0000-000000000001','owner@example.test',now()),('00000000-0000-0000-0000-000000000002','guest@example.test',now()),('00000000-0000-0000-0000-000000000003','outsider@example.test',now());
      insert into public.workspaces(id,created_by) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001');
      insert into public.workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','owner');
      insert into public.billing_subscriptions values ('00000000-0000-0000-0000-000000000001','price_1UptMPI663ycMe12miTU3gXa','active',now()-interval '1 day',now()+interval '1 day',null);`);
    await db.exec(await readFile(new URL('./production-draft/live-workspace-access.sql',import.meta.url),'utf8'));
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated");
    const workspace='10000000-0000-0000-0000-000000000001';
    assert.equal((await db.query('select public.is_workspace_member($1) as allowed',[workspace])).rows[0].allowed,true);
    assert.equal((await db.query('select * from public.list_my_live_workspaces()')).rows[0].access_allowed,true);
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false)");
    assert.equal((await db.query('select * from public.list_my_live_workspaces()')).rows.length,0);
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false)");
    await db.query("select public.invite_workspace_member($1,'guest@example.test','member')",[workspace]);
    await assert.rejects(db.query("select public.invite_workspace_member($1,'extra@example.test','member')",[workspace]),/team limit/);
    await db.exec('reset role');
    const id=(await db.query('select id from public.workspace_invitations')).rows[0].id;
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false); set role authenticated");
    assert.equal((await db.query('select public.accept_workspace_invitation($1) as id',[id])).rows[0].id,workspace);
    assert.equal((await db.query('select public.is_workspace_member($1) as allowed',[workspace])).rows[0].allowed,true);
    await db.exec("reset role; update public.billing_subscriptions set status='canceled'; set role authenticated");
    assert.equal((await db.query('select public.is_workspace_member($1) as allowed',[workspace])).rows[0].allowed,false);
    assert.equal((await db.query('select * from public.list_my_live_workspaces()')).rows[0].access_allowed,false);
    await db.exec("reset role; update public.billing_subscriptions set status='active',stripe_price_id='price_1UptQnI663ycMe12fNaD3MtS'; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated");
    await db.query("select public.create_workspace('Hotel two')");
    await db.query("select public.create_workspace('Hotel three')");
    await assert.rejects(db.query("select public.create_workspace('Hotel four')"),/workspace limit/);
    await db.exec("reset role; update public.billing_subscriptions set stripe_price_id='price_1UptQ3I663ycMe12FqRYCt1v'; set role authenticated");
    await db.query("select public.invite_workspace_member($1,'premium1@example.test','member')",[workspace]);
    await db.query("select public.invite_workspace_member($1,'premium2@example.test','member')",[workspace]);
    await assert.rejects(db.query("select public.invite_workspace_member($1,'premium3@example.test','member')",[workspace]),/team limit/);
    await db.exec("reset role; update public.billing_subscriptions set stripe_price_id='price_1UptQnI663ycMe12fNaD3MtS'; set role authenticated");
    for (let i=0;i<28;i++) await db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,`hotel${i}@example.test`,'member']);
    await assert.rejects(db.query("select public.invite_workspace_member($1,'hotel-extra@example.test','member')",[workspace]),/team limit/);
  } finally { await db.close(); }
});

