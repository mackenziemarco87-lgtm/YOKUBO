import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('completed departures mark only the correct hotel room for cleaning', async () => {
  const db = new PGlite();
  const owner='11111111-1111-4111-8111-111111111111', outsider='22222222-2222-4222-8222-222222222222';
  const hotel='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;`);
    for (const file of ['20261123190000_workspace_foundation.sql','20261203000000_housekeeping.sql','20261204000000_front_desk.sql','20261205000000_departure_housekeeping.sql','20261206000000_room_occupancy.sql','20261207000000_front_desk_occupancy.sql']) {
      await db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'));
    }
    await db.query('insert into auth.users values ($1),($2)', [owner, outsider]);
    await db.query("insert into public.workspaces(id,name,created_by) values ($1,'Hotel A',$2),($3,'Hotel B',$4)", [hotel,owner,other,outsider]);
    await db.query("insert into public.workspace_members(workspace_id,user_id,role) values ($1,$2,'owner'),($3,$4,'owner')", [hotel,owner,other,outsider]);
    await db.exec('grant usage on schema public, auth to authenticated; grant execute on function auth.uid() to authenticated;');
    await db.query("select set_config('test.user_id',$1,false)",[owner]);
    await db.exec('set role authenticated');
    const dep = (await db.query("insert into public.front_desk_movements(workspace_id,room,movement_date,movement_type,created_by) values ($1,'205','2026-11-29','departure',$2) returning id",[hotel,owner])).rows[0].id;
    const arr = (await db.query("insert into public.front_desk_movements(workspace_id,room,movement_date,movement_type,created_by) values ($1,'206','2026-11-29','arrival',$2) returning id",[hotel,owner])).rows[0].id;
    await assert.rejects(db.query("select public.update_front_desk_status($1,$2,'completed')",[hotel,arr]),/Add this room/);
    assert.equal((await db.query('select status from public.front_desk_movements where id=$1',[arr])).rows[0].status,'expected');
    await db.query("select public.save_housekeeping_room($1,'206','clean')",[hotel]);
    await db.query("select public.update_front_desk_status($1,$2,'completed')",[hotel,arr]);
    assert.equal((await db.query("select occupancy_status from public.housekeeping_rooms where room='206'")).rows[0].occupancy_status,'occupied');
    await db.query("select public.update_front_desk_status($1,$2,'completed')",[hotel,dep]);
    assert.equal((await db.query('select status from public.housekeeping_rooms where room=$1',['205'])).rows[0].status,'needs_cleaning');
    assert.equal((await db.query('select occupancy_status from public.housekeeping_rooms where room=$1',['205'])).rows[0].occupancy_status,'vacant');
    await db.query("select public.save_housekeeping_room($1,'205','clean')",[hotel]);
    await db.query("select public.update_front_desk_status($1,$2,'completed')",[hotel,dep]);
    assert.equal((await db.query('select status from public.housekeeping_rooms where room=$1',['205'])).rows[0].status,'clean');
    await db.query("select set_config('test.user_id',$1,false)",[outsider]);
    await assert.rejects(db.query("select public.update_front_desk_status($1,$2,'completed')",[hotel,dep]),/not found/);
    assert.equal((await db.query('select * from public.housekeeping_rooms')).rows.length,0);
  } finally { await db.close(); }
});
