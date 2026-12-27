import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('maintenance issues are isolated and members can update only their status', async () => {
  const db = new PGlite();
  const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222';
  const hotelA='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', hotelB='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;`);
    for (const file of ['20261123190000_workspace_foundation.sql','20261208000000_maintenance.sql']) await db.exec(await readFile(`supabase/migrations/${file}`, 'utf8'));
    await db.query('insert into auth.users values ($1),($2)',[a,b]);
    await db.query("insert into public.workspaces(id,name,created_by) values ($1,'Hotel A',$2),($3,'Hotel B',$4)",[hotelA,a,hotelB,b]);
    await db.query("insert into public.workspace_members(workspace_id,user_id,role) values ($1,$2,'owner'),($3,$4,'owner')",[hotelA,a,hotelB,b]);
    await db.exec('grant usage on schema public, auth to authenticated; grant execute on function auth.uid() to authenticated;');
    await db.query("select set_config('test.user_id',$1,false)",[a]); await db.exec('set role authenticated');
    const id=(await db.query("insert into public.hotel_maintenance(workspace_id,title,room,created_by) values ($1,'Broken AC','205',$2) returning id",[hotelA,a])).rows[0].id;
    await db.query("update public.hotel_maintenance set status='in_progress' where id=$1",[id]);
    assert.equal((await db.query('select status from public.hotel_maintenance where id=$1',[id])).rows[0].status,'in_progress');
    await assert.rejects(db.query("update public.hotel_maintenance set title='changed' where id=$1",[id]),/permission denied/);
    await db.query("select set_config('test.user_id',$1,false)",[b]);
    assert.equal((await db.query('select * from public.hotel_maintenance')).rows.length,0);
    assert.equal((await db.query("update public.hotel_maintenance set status='resolved' where id=$1 returning id",[id])).rows.length,0);
    await assert.rejects(db.query("insert into public.hotel_maintenance(workspace_id,title,created_by) values ($1,'x',$2)",[hotelA,b]),/row-level security/);
  } finally { await db.close(); }
});
