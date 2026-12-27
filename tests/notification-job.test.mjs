import test from 'node:test';
import assert from 'node:assert/strict';
import { runNotificationJob } from '../lib/notification-job.mjs';

const env = { VERCEL_ENV:'production', YOKUBO_PRODUCTION_NOTIFICATIONS_ENABLED:'verify', NEXT_PUBLIC_SUPABASE_URL:'https://pwyvmcjmzfynfcdplmqx.supabase.co', YOKUBO_PRODUCTION_EMAIL_PROVIDER:'gmail', YOKUBO_GMAIL_SENDER:'digitalsolutions.ai01@gmail.com', YOKUBO_NOTIFICATION_TO:'digitalsolutions.ai01@gmail.com', SUPABASE_SERVICE_ROLE_KEY:'service', YOKUBO_GMAIL_CLIENT_ID:'id', YOKUBO_GMAIL_CLIENT_SECRET:'secret', YOKUBO_GMAIL_REFRESH_TOKEN:'refresh' };
const db = { rpc: async () => ({ data: false, error: null }) };
const send = async url => ({ ok: true, json: async () => url.includes('userinfo') ? { email:'digitalsolutions.ai01@gmail.com', email_verified:true } : { access_token:'access' } });

test('verification checks the database and owner identity without claiming or sending', async () => {
  let claims = 0, calls = [];
  const client = { ...db, rpc: async (name, args) => { if (name !== 'finish_deletion_prod_notification') { claims++; throw new Error('must not claim'); } assert.equal(args.token, null); return { data:false, error:null }; } };
  const result = await runNotificationJob({ env, createClient: () => client, send: async (...args) => { calls.push(args[0]); return send(...args); } });
  assert.equal(result.state, 'verified'); assert.equal(claims, 0); assert.equal(calls.length, 2); assert.ok(calls.every(url => !url.includes('/messages/send')));
});
test('fails closed outside production, with wrong database, or wrong Google account', async () => {
  assert.equal((await runNotificationJob({ env: {...env, VERCEL_ENV:'preview'}, createClient: () => { throw new Error('must not connect'); } })).state, 'disabled');
  assert.equal((await runNotificationJob({ env: {...env, NEXT_PUBLIC_SUPABASE_URL:'https://example.com'}, createClient: () => { throw new Error('must not connect'); } })).state, 'not_configured');
  assert.equal((await runNotificationJob({ env, createClient: () => db, send: async url => ({ ok:true, json:async () => url.includes('userinfo') ? { email:'wrong@example.com', email_verified:true } : { access_token:'access' } }) })).state, 'authorization_unavailable');
});
test('an active worker records one accepted email and then stops on an empty queue', async () => {
  let claimed = 0, finished = 0, sent = 0;
  const client = { ...db, rpc: async name => name === 'claim_deletion_prod_gmail_notification' ? { data: claimed++ ? [] : [{ id:1, lease_token:'lease' }], error:null } : (finished++, { data:true, error:null }) };
  const result = await runNotificationJob({ env:{...env,YOKUBO_PRODUCTION_NOTIFICATIONS_ENABLED:'true'}, createClient: () => client, send: async url => { if (url.includes('/messages/send')) { sent++; return { ok:true, json:async () => ({ id:'message' }) }; } return { ok:true, json:async () => ({ access_token:'access' }) }; } });
  assert.equal(result.state, 'idle'); assert.equal(claimed, 2); assert.equal(finished, 1); assert.equal(sent, 1);
});


