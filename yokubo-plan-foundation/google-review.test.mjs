import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import QRCode from 'qrcode';
import { googleReviewUrl } from '../app/workspace/[id]/review-link.ts';

test('review links accept supported HTTPS Google URLs and generate a local QR', async () => {
  const link='https://g.page/r/example/review';
  assert.equal(googleReviewUrl(link),link);
  assert.ok(googleReviewUrl('https://search.google.com/local/writereview?placeid=example'));
  for (const bad of ['javascript:alert(1)','http://g.page/r/test','https://g.page.evil.test/r/x','https://evil.test/g.page','https://user@g.page/r/x','https://www.google.com/url?q=https://evil.test','https://search.google.com/redirect']) assert.equal(googleReviewUrl(bad),null,bad);
  assert.match(await QRCode.toDataURL(link,{margin:4}),/^data:image\/png;base64,/);
});
test('only managers can change review links and hotels stay isolated', async () => {
  const db=new PGlite();
  const owner='11111111-1111-4111-8111-111111111111', staff='22222222-2222-4222-8222-222222222222', tech='33333333-3333-4333-8333-333333333333', other='44444444-4444-4444-8444-444444444444';
  const hotel='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', hotel2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;`);
    const files=['20261123190000_workspace_foundation.sql','20261125230000_hotel_profiles.sql','20261126200000_hotel_requests.sql','20261129000000_sandbox_agents.sql','20261201000000_manual_hotel_figures.sql','20261203000000_housekeeping.sql','20261204000000_front_desk.sql','20261206000000_room_occupancy.sql','20261208000000_maintenance.sql','20261209000000_workspace_invitations.sql','20261210000000_department_roles.sql','20261212000000_google_review_link.sql'];
    for (const file of files) await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
    await db.query("insert into auth.users values ($1,'owner@example.com',now()),($2,'staff@example.com',now()),($3,'tech@example.com',now()),($4,'other@example.com',now())",[owner,staff,tech,other]);
    await db.query("insert into public.workspaces(id,name,created_by) values ($1,'Hotel A',$2),($3,'Hotel B',$4)",[hotel,owner,hotel2,other]);
    await db.query("insert into public.workspace_members(workspace_id,user_id,role) values ($1,$2,'owner'),($1,$3,'member'),($1,$4,'maintenance'),($5,$6,'owner')",[hotel,owner,staff,tech,hotel2,other]);
    await db.exec('grant usage on schema public, auth to authenticated; grant execute on function auth.uid() to authenticated;');
    await db.query("select set_config('test.user_id',$1,false)",[owner]); await db.exec('set role authenticated');
    await db.query("select public.save_google_review_link($1,'https://g.page/r/first/review')",[hotel]);
    await db.query("select public.save_google_review_link($1,'https://g.page/r/second/review')",[hotel]);
    assert.equal((await db.query('select review_url from public.hotel_review_settings')).rows[0].review_url,'https://g.page/r/second/review');
    await db.query("select set_config('test.user_id',$1,false)",[staff]);
    assert.equal((await db.query('select * from public.hotel_review_settings')).rows.length,1);
    await assert.rejects(db.query("select public.save_google_review_link($1,'https://g.page/r/x/review')",[hotel]),/row-level security/);
    assert.equal((await db.query('delete from public.hotel_review_settings where workspace_id=$1 returning workspace_id',[hotel])).rows.length,0);
    for (const user of [tech,other]) {
      await db.query("select set_config('test.user_id',$1,false)",[user]);
      assert.equal((await db.query('select * from public.hotel_review_settings')).rows.length,0);
    }
    await db.query("select set_config('test.user_id',$1,false)",[owner]);
    assert.equal((await db.query('delete from public.hotel_review_settings where workspace_id=$1 returning workspace_id',[hotel])).rows.length,1);
  } finally { await db.close(); }
});
