import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('staged invitation table is repeatable and closed to clients', async () => {
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create table public.workspaces(id uuid primary key);
      insert into auth.users values ('00000000-0000-0000-0000-000000000001');
      insert into public.workspaces values ('10000000-0000-0000-0000-000000000001');`);
    const sql=await readFile(new URL('./production-draft/live-invitations-table.sql',import.meta.url),'utf8');
    await db.exec(sql); await db.exec(sql);
    await db.exec("insert into public.workspace_invitations(workspace_id,email,role,invited_by) values('10000000-0000-0000-0000-000000000001','guest@example.test','reception','00000000-0000-0000-0000-000000000001')");
    await assert.rejects(db.exec("insert into public.workspace_invitations(workspace_id,email,role,invited_by) values('10000000-0000-0000-0000-000000000001','guest@example.test','member','00000000-0000-0000-0000-000000000001')"),/unique/);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from public.workspace_invitations'),/permission denied/);
  } finally {await db.close();}
});
