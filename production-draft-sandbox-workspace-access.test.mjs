import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('sandbox workspace access pauses and resumes with the subscription',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.workspaces(id uuid primary key, created_by uuid not null);
    create table public.billing_subscriptions(user_id uuid not null,stripe_price_id text not null,status text not null,trial_end timestamptz,current_period_end timestamptz);
    insert into public.workspaces values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');`);
  await db.exec(await readFile(new URL('./production-draft/sandbox-workspace-access.sql',import.meta.url),'utf8'));
  const access=async()=>(await db.query("select public.sandbox_workspace_access('00000000-0000-0000-0000-000000000001') as allowed")).rows[0].allowed;
  const replace=async(price,status,trial,end)=>{await db.exec('delete from public.billing_subscriptions');await db.query('insert into public.billing_subscriptions values ($1,$2,$3,$4,$5)',['00000000-0000-0000-0000-000000000002',price,status,trial,end])};
  const pro='price_1UqARdBuFp984Txnise3AvdP',hotel='price_1UqARrBuFp984TxngLWVBMMl',future='2099-01-01T00:00:00Z',past='2000-01-01T00:00:00Z';
  assert.equal(await access(),true,'legacy workspace stays available');
  await replace('sandbox_free_trial','trialing',past,null);assert.equal(await access(),false,'expired trial pauses access');
  await replace(pro,'active',null,past);assert.equal(await access(),false,'expired paid period pauses access');
  await replace(pro,'canceled',null,future);assert.equal(await access(),false,'canceled subscription pauses access');
  await replace(pro,'active',null,future);assert.equal(await access(),true,'new Pro restores access');
  await replace(hotel,'active',null,future);assert.equal(await access(),true,'new Hotel restores access');
  await db.query('insert into public.billing_subscriptions values ($1,$2,$3,$4,$5)',['00000000-0000-0000-0000-000000000002',pro,'canceled',null,past]);assert.equal(await access(),true,'an old canceled plan does not block a new active plan');
  const privileges=(await db.query("select has_function_privilege('authenticated','public.sandbox_workspace_access(uuid)','execute') as allowed")).rows[0];
  assert.equal(privileges.allowed,false,'users cannot call the privileged helper directly');
 } finally {await db.close()}
});
