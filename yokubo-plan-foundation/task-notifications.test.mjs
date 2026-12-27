import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { dueTimeFromLocal, localMinute } from '../app/workspace/[id]/task-time.ts';

test('deadline conversion respects local time and rejects nonexistent daylight-saving times', () => {
  const previous=process.env.TZ;
  try {
    process.env.TZ='Europe/Madrid';
    assert.deepEqual(dueTimeFromLocal('2026-01-15T10:30'),{valid:true,utc:'2026-01-15T09:30:00.000Z'});
    assert.deepEqual(dueTimeFromLocal('2026-07-15T10:30'),{valid:true,utc:'2026-07-15T08:30:00.000Z'});
    assert.equal(dueTimeFromLocal('2026-03-29T02:30').valid,false);
    assert.equal(localMinute(new Date('2026-07-15T08:30:00Z')),'2026-07-15T10:30');
    assert.deepEqual(dueTimeFromLocal(''),{valid:true,utc:''});
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ=previous; }
});

test('task notifications and deadlines are private, deduplicated and role-scoped', async () => {
  const db=new PGlite();
  const owner='11111111-1111-4111-8111-111111111111', staff='22222222-2222-4222-8222-222222222222', tech='33333333-3333-4333-8333-333333333333', other='44444444-4444-4444-8444-444444444444', exec='55555555-5555-4555-8555-555555555555';
  const hotel='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', hotel2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;`);
    const files=['20261123190000_workspace_foundation.sql','20261125230000_hotel_profiles.sql','20261126200000_hotel_requests.sql','20261129000000_sandbox_agents.sql','20261201000000_manual_hotel_figures.sql','20261202000000_request_tracking.sql','20261203000000_housekeeping.sql','20261204000000_front_desk.sql','20261206000000_room_occupancy.sql','20261208000000_maintenance.sql','20261209000000_workspace_invitations.sql','20261210000000_department_roles.sql','20261214000000_task_assignments.sql','20261215000000_task_due_notifications.sql'];
    for (const file of files) await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
    await db.query("insert into auth.users values ($1,'owner@example.com',now()),($2,'staff@example.com',now()),($3,'tech@example.com',now()),($4,'other@example.com',now()),($5,'exec@example.com',now())",[owner,staff,tech,other,exec]);
    await db.query("insert into public.workspaces(id,name,created_by) values ($1,'Hotel A',$2),($3,'Hotel B',$4)",[hotel,owner,hotel2,other]);
    await db.query("insert into public.workspace_members(workspace_id,user_id,role) values ($1,$2,'owner'),($1,$3,'member'),($1,$4,'maintenance'),($1,$5,'executive_housekeeper'),($6,$7,'owner')",[hotel,owner,staff,tech,exec,hotel2,other]);
    const req=(await db.query("insert into public.hotel_requests(workspace_id,title,created_by) values ($1,'Towels',$2) returning id",[hotel,owner])).rows[0].id;
    const issue=(await db.query("insert into public.hotel_maintenance(workspace_id,title,created_by) values ($1,'AC repair',$2) returning id",[hotel,owner])).rows[0].id;
    await db.exec('grant usage on schema public, auth to authenticated; grant execute on function auth.uid() to authenticated;');
    await db.query("select set_config('test.user_id',$1,false)",[owner]); await db.exec('set role authenticated');
    await db.query("select public.set_task_assignment_with_due($1,'request',$2,$3,'2026-12-01T10:00:00Z')",[hotel,req,staff]);
    assert.equal((await db.query('select * from public.task_notifications')).rows.length,0);
    await db.query("select public.set_task_assignment_with_due($1,'request',$2,$3,'2026-12-01T10:00:00Z')",[hotel,req,staff]);
    await db.query("select set_config('test.user_id',$1,false)",[staff]);
    let rows=(await db.query('select * from public.task_notifications')).rows;
    assert.equal(rows.length,1);
    const notice=rows[0].id;
    assert.equal(new Date((await db.query('select due_at from public.task_assignments')).rows[0].due_at).toISOString(),'2026-12-01T10:00:00.000Z');
    await assert.rejects(db.query("insert into public.task_notifications(workspace_id,recipient_id,task_type,task_key) values ($1,$2,'request',$3)",[hotel,staff,req]),/permission denied/);
    await assert.rejects(db.query("select public.set_task_assignment_with_due($1,'request',$2,$3,null)",[hotel,req,staff]),/Only managers/);
    await db.query("update public.task_notifications set read_at=now() where id=$1",[notice]);
    assert.ok((await db.query('select read_at from public.task_notifications where id=$1',[notice])).rows[0].read_at);
    await db.query("select set_config('test.user_id',$1,false)",[owner]);
    assert.equal((await db.query('update public.task_notifications set read_at=now() where id=$1 returning id',[notice])).rows.length,0);
    await db.query("select public.set_task_assignment_with_due($1,'request',$2,$3,'2026-12-01T11:00:00Z')",[hotel,req,staff]);
    await assert.rejects(db.query("select public.set_task_assignment_with_due($1,'request',$2,$3,'2200-01-01T00:00:00Z')",[hotel,req,staff]),/Invalid task or due time/);
    await db.query("select public.set_task_assignment_with_due($1,'request',$2,$3,null)",[hotel,req,exec]);
    await db.query("select public.set_task_assignment($1,'maintenance',$2,$3)",[hotel,issue,tech]);
    await db.query("select set_config('test.user_id',$1,false)",[staff]);
    assert.equal((await db.query('select * from public.task_notifications')).rows.length,2);
    assert.equal((await db.query('select * from public.task_assignments')).rows.length,0);
    await db.query("select set_config('test.user_id',$1,false)",[tech]);
    assert.equal((await db.query('select * from public.task_notifications')).rows.length,1);
    await db.query("select set_config('test.user_id',$1,false)",[other]);
    assert.equal((await db.query('select * from public.task_notifications')).rows.length,0);
    await db.query("select set_config('test.user_id',$1,false)",[owner]);
    await db.query("select public.remove_workspace_member($1,$2)",[hotel,staff]);
    await db.query("select set_config('test.user_id',$1,false)",[staff]);
    assert.equal((await db.query('select * from public.task_notifications')).rows.length,0);
  } finally { await db.close(); }
});
