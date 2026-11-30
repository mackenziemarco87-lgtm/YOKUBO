import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
test('department roles enforce maintenance isolation and manager-level executive and reception access', async () => {
  const db=new PGlite();
  const owner='11111111-1111-4111-8111-111111111111', tech='22222222-2222-4222-8222-222222222222', exec='33333333-3333-4333-8333-333333333333', reception='44444444-4444-4444-8444-444444444444';
  const hotel='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;`);
    const files=['20261123190000_workspace_foundation.sql','20261125230000_hotel_profiles.sql','20261126200000_hotel_requests.sql','20261129000000_sandbox_agents.sql','20261201000000_manual_hotel_figures.sql','20261203000000_housekeeping.sql','20261204000000_front_desk.sql','20261206000000_room_occupancy.sql','20261208000000_maintenance.sql','20261209000000_workspace_invitations.sql','20261210000000_department_roles.sql'];
    for (const file of files) await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
    await db.query("insert into auth.users values ($1,'owner@example.com',now()),($2,'tech@example.com',now()),($3,'exec@example.com',now()),($4,'reception@example.com',now())",[owner,tech,exec,reception]);
    await db.query("insert into public.workspaces(id,name,created_by) values ($1,'Hotel A',$2)",[hotel,owner]);
    await db.query("insert into public.workspace_members(workspace_id,user_id,role) values ($1,$2,'owner'),($1,$3,'maintenance'),($1,$4,'executive_housekeeper'),($1,$5,'reception')",[hotel,owner,tech,exec,reception]);
    await db.query("insert into public.hotel_profiles(workspace_id,room_count) values ($1,40)",[hotel]);
    await db.query("insert into public.hotel_requests(workspace_id,title,created_by) values ($1,'Guest request',$2)",[hotel,owner]);
    await db.query("insert into public.housekeeping_rooms(workspace_id,room,status) values ($1,'101','clean')",[hotel]);
    await db.query("insert into public.front_desk_movements(workspace_id,room,movement_date,movement_type,created_by) values ($1,'101','2026-11-29','arrival',$2)",[hotel,owner]);
    await db.query("insert into public.hotel_maintenance(workspace_id,title,created_by) values ($1,'Repair AC',$2)",[hotel,owner]);
    await db.exec('grant usage on schema public, auth to authenticated; grant execute on function auth.uid() to authenticated;');
    await db.query("select set_config('test.user_id',$1,false)",[tech]); await db.exec('set role authenticated');
    for (const table of ['hotel_profiles','hotel_requests','housekeeping_rooms','front_desk_movements','hotel_agents','hotel_daily_figures']) assert.equal((await db.query(`select * from public.${table}`)).rows.length,0,table);
    assert.equal((await db.query('select * from public.hotel_maintenance')).rows.length,1);
    await db.query("insert into public.hotel_maintenance(workspace_id,title,created_by) values ($1,'Repair light',$2)",[hotel,tech]);
    await db.query("update public.hotel_maintenance set status='resolved' where title='Repair light'");
    assert.equal((await db.query("select status from public.hotel_maintenance where title='Repair light'")).rows[0].status,'resolved');
    await assert.rejects(db.query("insert into public.hotel_requests(workspace_id,title,created_by) values ($1,'x',$2)",[hotel,tech]),/row-level security/);
    await assert.rejects(db.query("select public.save_housekeeping_room($1,'999','clean')",[hotel]),/row-level security/);
    await assert.rejects(db.query("select public.invite_workspace_member($1,'bad@example.com','admin')",[hotel]),/Only owners/);
    assert.equal((await db.query('select * from public.workspace_members where workspace_id=$1',[hotel])).rows.length,1);
    for (const user of [exec,reception]) {
      await db.query("select set_config('test.user_id',$1,false)",[user]);
      assert.equal((await db.query("select public.has_workspace_role($1,array['owner','admin']::text[]) as allowed",[hotel])).rows[0].allowed,true);
      assert.equal((await db.query('select * from public.hotel_requests')).rows.length,1);
      await db.query("update public.hotel_profiles set room_count=41 where workspace_id=$1",[hotel]);
      await db.query("select public.invite_workspace_member($1,$2,'member')",[hotel,user+'@example.com']);
    }
  } finally { await db.close(); }
});
