import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('live agent limits apply across workspaces and require manager access', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table auth.users(id uuid primary key);
      create table public.workspaces(id uuid primary key, created_by uuid not null);
      create table public.test_plans(owner_id uuid primary key, plan text);
      create function public.live_owner_plan(u uuid) returns text language sql stable as $$ select plan from public.test_plans where owner_id=u $$;
      create function public.has_workspace_role(w uuid, roles text[]) returns boolean language sql stable as $$ select exists(select 1 from public.workspaces where id=w and created_by=auth.uid()) $$;
      insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
      insert into public.test_plans values ('00000000-0000-0000-0000-000000000001','pro'),('00000000-0000-0000-0000-000000000002','premium'),('00000000-0000-0000-0000-000000000003','hotel');
      insert into public.workspaces values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002'),('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000003'),('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001');`);
    const schema=await readFile(new URL('./production-draft/live-agents-table.sql', import.meta.url), 'utf8');
    await db.exec(schema); await db.exec(schema);
    await db.exec(await readFile(new URL('./production-draft/live-agent-access.sql', import.meta.url), 'utf8'));
    for (const [suffix,limit] of [['1',3],['2',5],['3',3]]) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[`00000000-0000-0000-0000-00000000000${suffix}`]);
      const workspace=`10000000-0000-0000-0000-00000000000${suffix}`;
      for (let i=0;i<limit;i++) assert.ok((await db.query("select public.create_hotel_agent($1,'Agent','Support','Help guests') as id",[workspace])).rows[0].id);
      const next = suffix === '1' ? '20000000-0000-0000-0000-000000000001' : workspace;
      await assert.rejects(db.query("select public.create_hotel_agent($1,'Extra','Support','Help guests')",[next]),/agent limit/);
    }
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",['00000000-0000-0000-0000-000000000003']);
    await assert.rejects(db.query("select public.create_hotel_agent($1,'Agent','Support','Help guests')",['10000000-0000-0000-0000-000000000001']),/access denied/);
    await db.exec('set role anon');
    await assert.rejects(db.query("select public.create_hotel_agent($1,'Agent','Support','Help guests')",['10000000-0000-0000-0000-000000000001']),/permission denied/);
  } finally { await db.close(); }
});
