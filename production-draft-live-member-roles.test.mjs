import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('expanded workspace roles preserve old roles and reject invalid roles',async()=>{
  const db=new PGlite();
  try {
    await db.exec("create table public.workspace_members(role text not null constraint workspace_members_role_check check(role in ('owner','admin','member'))); insert into public.workspace_members values ('owner'),('admin'),('member');");
    await db.exec(await readFile(new URL('./production-draft/live-member-roles.sql',import.meta.url),'utf8'));
    await db.exec("insert into public.workspace_members values ('maintenance'),('executive_housekeeper'),('reception')");
    assert.equal((await db.query('select count(*)::int as n from public.workspace_members')).rows[0].n,6);
    await assert.rejects(db.exec("insert into public.workspace_members values ('unknown')"));
  } finally {await db.close();}
});
