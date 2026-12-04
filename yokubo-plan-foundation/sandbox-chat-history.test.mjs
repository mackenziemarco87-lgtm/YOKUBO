import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('sandbox conversations are private to the workspace managers and can be deleted', async () => {
  const db = new PGlite();
  const owner='11111111-1111-4111-8111-111111111111', outsider='22222222-2222-4222-8222-222222222222', workspace='33333333-3333-4333-8333-333333333333', agent='44444444-4444-4444-8444-444444444444', conversation='55555555-5555-4555-8555-555555555555';
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id', true),'')::uuid $$;
      create table public.workspaces(id uuid primary key); create table public.hotel_agents(id uuid primary key);
      create function public.has_workspace_role(target uuid, roles text[]) returns boolean language sql stable as $$ select target='${workspace}'::uuid and auth.uid()='${owner}'::uuid $$;
      grant usage on schema public,auth to authenticated,service_role; grant execute on function auth.uid() to authenticated;`);
    await db.exec(await readFile('supabase/migrations/20261229000000_sandbox_chat_history.sql','utf8'));
    await db.query('insert into public.workspaces values($1)',[workspace]); await db.query('insert into public.hotel_agents values($1)',[agent]);
    await db.exec('set role service_role');
    await db.query("insert into public.sandbox_chat_messages(workspace_id,agent_id,conversation_id,role,content) values($1,$2,$3,'visitor','Sample question'),($1,$2,$3,'assistant','Sample reply')",[workspace,agent,conversation]);
    await db.exec('reset role'); await db.query("select set_config('test.user_id',$1,false)",[outsider]); await db.exec('set role authenticated');
    assert.equal((await db.query('select count(*)::int as n from public.sandbox_chat_messages')).rows[0].n,0);
    await assert.rejects(db.query("insert into public.sandbox_chat_messages(workspace_id,agent_id,conversation_id,role,content) values($1,$2,$3,'visitor','Forged')",[workspace,agent,conversation]),/permission denied/);
    await assert.rejects(db.query('select public.clear_sandbox_chat_conversation($1,$2)',[workspace,conversation]),/Workspace access denied/);
    await db.query("select set_config('test.user_id',$1,false)",[owner]);
    assert.equal((await db.query('select count(*)::int as n from public.sandbox_chat_messages')).rows[0].n,2);
    await db.query('select public.clear_sandbox_chat_conversation($1,$2)',[workspace,conversation]);
    assert.equal((await db.query('select count(*)::int as n from public.sandbox_chat_messages')).rows[0].n,0);
  } finally { await db.close(); }
});

