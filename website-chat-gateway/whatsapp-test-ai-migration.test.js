import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
test('claims only enabled test messages once and caps daily attempts', async () => {
  const db=new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.workspaces(id uuid primary key);
    create table public.whatsapp_test_connections(phone_number_id text primary key,workspace_id uuid,agent_id uuid,enabled boolean);
    create table public.whatsapp_test_messages(meta_message_id text primary key,phone_number_id text,workspace_id uuid,agent_id uuid,direction text);
    insert into public.workspaces values ('11111111-1111-1111-1111-111111111111');
    insert into public.whatsapp_test_connections values ('1506765242519516','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',true),('other','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',true);
    insert into public.whatsapp_test_messages select 'msg-'||n,'1506765242519516','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','incoming' from generate_series(1,11)n;
    insert into public.whatsapp_test_messages values ('other-message','other','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','incoming');`);
  await db.exec(await readFile(new URL('../supabase/migrations/20270113000000_whatsapp_test_ai_jobs.sql',import.meta.url),'utf8'));
  const claim=async id=>(await db.query('select public.claim_whatsapp_test_ai($1) as claimed',[id])).rows[0].claimed;
  assert.equal(await claim('other-message'),false);
  assert.equal(await claim('msg-1'),true); assert.equal(await claim('msg-1'),false);
  for(let n=2;n<=10;n++)assert.equal(await claim(`msg-${n}`),true);
  assert.equal(await claim('msg-11'),false);
  await db.close();
});

