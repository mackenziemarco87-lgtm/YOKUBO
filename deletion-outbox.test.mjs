import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('request and notification are saved together and duplicate requests fail', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table public.platform_admins(user_id uuid primary key);`);
    await db.exec(await readFile(new URL('./supabase/migrations/20270113000000_deletion_requests.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('./supabase/migrations/20270114000000_deletion_notification_outbox.sql', import.meta.url), 'utf8'));
    await db.exec(`insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000001','sample@example.test');
      select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
      select public.submit_deletion_queued_test_request();`);
    const result = await db.query('select state, attempts from public.deletion_test_notification_outbox');
    assert.deepEqual(result.rows, [{ state: 'pending', attempts: 0 }]);
    await assert.rejects(db.exec('select public.submit_deletion_queued_test_request()'));
    const count = await db.query('select count(*)::int as count from public.deletion_test_notification_outbox');
    assert.equal(count.rows[0].count, 1);
    const access = await db.query("select has_table_privilege('authenticated','public.deletion_test_notification_outbox','select') as allowed");
    assert.equal(access.rows[0].allowed, false);
    const workerAccess = await db.query("select has_function_privilege('authenticated','public.claim_deletion_test_notification()','execute') as allowed");
    assert.equal(workerAccess.rows[0].allowed, false);
    const webhookAccess = await db.query("select has_function_privilege('anon','public.record_deletion_test_delivery_event(text,text,text,timestamp with time zone)','execute') as allowed");
    assert.equal(webhookAccess.rows[0].allowed, false);
    const claimed = await db.query('select * from public.claim_deletion_test_notification()');
    assert.equal(claimed.rows.length, 1);
    assert.equal((await db.query('select * from public.claim_deletion_test_notification()')).rows.length, 0);
    const item = claimed.rows[0];
    const stale = await db.query("select public.finish_deletion_test_notification($1,$2,'accepted','message',null) as ok", [item.id, '00000000-0000-0000-0000-000000000002']);
    assert.equal(stale.rows[0].ok, false);
    await db.query("select public.record_deletion_test_delivery_event('event1','message','email.delivered','2026-01-02T00:00:00Z')");
    const saved = await db.query("select public.finish_deletion_test_notification($1,$2,'accepted','message',null) as ok", [item.id, item.lease_token]);
    assert.equal(saved.rows[0].ok, true);
    assert.equal((await db.query('select state from public.deletion_test_notification_outbox')).rows[0].state, 'delivered');
    await db.query("select public.record_deletion_test_delivery_event('event2','message','email.delivery_delayed','2026-01-01T00:00:00Z')");
    assert.equal((await db.query('select state from public.deletion_test_notification_outbox')).rows[0].state, 'delivered');
  } finally { await db.close(); }
});
