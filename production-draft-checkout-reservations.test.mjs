import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('one unresolved checkout blocks further attempts and existing subscriptions block claims',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key); create table public.billing_subscriptions(user_id uuid,status text,stripe_price_id text);
      insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
      insert into public.billing_subscriptions values ('00000000-0000-0000-0000-000000000002','past_due',null),('00000000-0000-0000-0000-000000000003','trialing','price_1UgAJMBuFp984TxnNQJI9Jn7');`);
    await db.exec(await readFile(new URL('./production-draft/stripe-checkout-reservations.sql',import.meta.url),'utf8'));
    const claim=async id=>(await db.query("select public.claim_live_checkout($1,'{}'::jsonb) as token",[id])).rows[0].token;
    const first='00000000-0000-0000-0000-000000000001';
    const token=await claim(first); assert.ok(token); assert.equal(await claim(first),null);
    const stored=(await db.query('select * from public.read_live_checkout_reservation($1)',[first])).rows[0];
    assert.equal(stored.token,token); assert.deepEqual(stored.request_payload,{}); assert.equal(stored.session_id,null);
    assert.equal((await db.query("select public.attach_live_checkout_session($1,$2,'cs_live_sample') as ok",[first,token])).rows[0].ok,true);
    assert.equal((await db.query("select public.release_expired_live_checkout($1,$2,'cs_live_other') as ok",[first,token])).rows[0].ok,false);
    assert.equal((await db.query("select public.release_expired_live_checkout($1,$2,'cs_live_sample') as ok",[first,token])).rows[0].ok,true);
    assert.ok(await claim(first));
    assert.equal(await claim('00000000-0000-0000-0000-000000000002'),null);
    const legacy='00000000-0000-0000-0000-000000000003';
    const legacyToken=await claim(legacy); assert.ok(legacyToken);
    assert.equal((await db.query("select public.attach_live_checkout_session($1,$2,'cs_live_legacy') as ok",[legacy,legacyToken])).rows[0].ok,true);
    assert.equal((await db.query("select public.release_expired_live_checkout($1,$2,'cs_live_legacy') as ok",[legacy,legacyToken])).rows[0].ok,true);
    await db.exec("insert into public.billing_subscriptions values ('00000000-0000-0000-0000-000000000003','active','price_unknown')");
    assert.equal(await claim(legacy),null);
    await db.exec('set role authenticated');
    await assert.rejects(claim(first),/permission denied/);
    await assert.rejects(db.query('select * from public.read_live_checkout_reservation($1)',[first]),/permission denied/);
  } finally { await db.close(); }
});
