import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('only an authorized manager can enable website chat after saving an HTTPS origin',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated;
      create table public.workspaces(id uuid primary key,active boolean not null);
      create table public.workspace_members(workspace_id uuid,user_id uuid,role text);
      create table public.hotel_agents(id uuid primary key,workspace_id uuid references public.workspaces,website_origin text);
      create function public.live_workspace_access(w uuid) returns boolean language sql stable as $$ select active from public.workspaces where id=w $$;
      create function public.has_workspace_role(w uuid,roles text[]) returns boolean language sql stable security definer as $$ select exists(select 1 from public.workspace_members m join public.workspaces x on x.id=m.workspace_id where m.workspace_id=w and m.user_id=auth.uid() and m.role=any(roles) and x.active) $$;
      insert into public.workspaces values ('10000000-0000-0000-0000-000000000001',true);
      insert into public.workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','owner'),('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','member');
      insert into public.hotel_agents values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',null);`);
    for (const f of ['live-website-chat-limits.sql','live-website-chat-setup.sql']) await db.exec(await readFile(new URL(`./production-draft/${f}`,import.meta.url),'utf8'));
    const agent='20000000-0000-0000-0000-000000000001';
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated");
    await assert.rejects(db.query('select public.set_live_website_chat($1,true)',[agent]),/HTTPS/);
    await db.exec("reset role; update public.hotel_agents set website_origin='https://hotel.example'; set role authenticated");
    const first=(await db.query('select public.set_live_website_chat($1,true) id',[agent])).rows[0].id;
    assert.deepEqual((await db.query('select * from public.live_website_chat_status($1)',[agent])).rows,[{public_id:first,enabled:true}]);
    const second=(await db.query('select public.set_live_website_chat($1,false) id',[agent])).rows[0].id;
    assert.equal(first,second);
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false)");
    await assert.rejects(db.query('select public.set_live_website_chat($1,true)',[agent]),/unavailable/);
    await assert.rejects(db.query('select * from public.live_website_chat_status($1)',[agent]),/unavailable/);
    await db.exec("reset role; update public.workspaces set active=false; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false); set role authenticated");
    await assert.rejects(db.query('select public.set_live_website_chat($1,true)',[agent]),/unavailable/);
  } finally {await db.close();}
});
