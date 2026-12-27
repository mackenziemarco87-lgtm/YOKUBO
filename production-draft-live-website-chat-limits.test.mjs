import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('website rate limiter fails closed and limits each visitor', async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table public.workspaces(id uuid primary key,active boolean not null);
      create table public.hotel_agents(id uuid primary key,workspace_id uuid references public.workspaces);
      create function public.live_workspace_access(w uuid) returns boolean language sql stable as $$ select active from public.workspaces where id=w $$;
      insert into public.workspaces values ('10000000-0000-0000-0000-000000000001',true);
      insert into public.hotel_agents values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');`);
    await db.exec(await readFile(new URL('./production-draft/live-website-chat-limits.sql',import.meta.url),'utf8'));
    await db.exec("insert into public.live_website_chat(public_id,agent_id,enabled) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',true); set role service_role");
    const id='30000000-0000-0000-0000-000000000001';
    const reserve=async hash=>(await db.query('select public.reserve_live_website_rate($1,$2) ok',[id,hash])).rows[0].ok;
    assert.equal(await reserve('bad'),false);
    for(let i=0;i<10;i++) assert.equal(await reserve('a'.repeat(64)),true);
    assert.equal(await reserve('a'.repeat(64)),false);
    assert.equal(await reserve('b'.repeat(64)),true);
    for(let i=0;i<108;i++) assert.equal(await reserve(i.toString(16).padStart(64,'0')),true);
    assert.equal(await reserve('f'.repeat(64)),false);
    await db.exec('reset role');
    assert.equal((await db.query("select count(*)::int as n from public.live_website_chat_rate where visitor_hash=repeat('f',64)")).rows[0].n,0);
    await db.exec('set role service_role');
    await db.exec("reset role; insert into public.live_website_chat_rate(public_id,visitor_hash,window_start,attempts) values ('30000000-0000-0000-0000-000000000001',repeat('d',64),now()-interval '2 days',1); set role service_role");
    assert.equal((await db.query('select public.prune_live_website_rate() as removed')).rows[0].removed,1);
    await db.exec("reset role; update public.workspaces set active=false; set role service_role");
    assert.equal(await reserve('c'.repeat(64)),false);
    await db.exec('reset role; set role anon');
    await assert.rejects(db.query('select * from public.live_website_chat'),/permission denied/);
    await assert.rejects(db.query('select public.reserve_live_website_rate($1,$2)',[id,'c'.repeat(64)]),/permission denied/);
    await assert.rejects(db.query('select public.prune_live_website_rate()'),/permission denied/);
  } finally {await db.close();}
});
