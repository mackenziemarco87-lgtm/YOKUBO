import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('legacy members retain access until live conversion, never regain it after cancellation', async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.workspaces(id uuid primary key,created_by uuid,name text,created_at timestamptz default now());
      create table public.workspace_members(workspace_id uuid,user_id uuid,role text,primary key(workspace_id,user_id));
      create table public.workspace_invitations(id uuid default gen_random_uuid() primary key,workspace_id uuid,email text,role text,invited_by uuid,status text default 'pending');
      create table public.billing_subscriptions(user_id uuid,stripe_price_id text,status text,current_period_start timestamptz,current_period_end timestamptz,trial_end timestamptz);
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      insert into public.workspaces(id,created_by,name) values('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Legacy');
      insert into public.workspace_members values('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','owner'),('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','member');`);
    for (const f of ['live-workspace-access.sql','live-legacy-transition.sql']) await db.exec(await readFile(new URL(`./production-draft/${f}`,import.meta.url),'utf8'));
    const workspace='10000000-0000-0000-0000-000000000001';
    const allowed=async()=> (await db.query('select public.is_workspace_member($1) as allowed',[workspace])).rows[0].allowed;
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated");
    assert.equal(await allowed(),true);
    assert.equal((await db.query('select * from public.list_my_live_workspaces()')).rows[0].access_allowed,true);
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false)");
    assert.equal(await allowed(),true);
    await db.exec("reset role; delete from public.workspace_members where user_id='00000000-0000-0000-0000-000000000003'; insert into public.workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','member'); set role authenticated");
    assert.equal(await allowed(),false);
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false)");
    assert.equal(await allowed(),false);
    await db.exec("reset role; insert into public.workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','member'); set role authenticated");
    assert.equal(await allowed(),false);
    await db.exec("reset role; insert into public.billing_subscriptions values('00000000-0000-0000-0000-000000000001','price_1UptMPI663ycMe12miTU3gXa','incomplete',now()-interval '1 day',now()+interval '1 day',null); select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated");
    assert.equal(await allowed(),true);
    await db.exec("reset role; update public.billing_subscriptions set status='active'; set role authenticated");
    assert.equal(await allowed(),true);
    await db.exec("reset role; update public.billing_subscriptions set status='canceled'; set role authenticated");
    assert.equal(await allowed(),false);
    await db.exec("reset role; delete from public.billing_subscriptions; set role authenticated");
    assert.equal(await allowed(),false);
  } finally {await db.close();}
});
