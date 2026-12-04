import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
import * as crypto from 'node:crypto';
import * as net from 'node:net';

const source = ts.transpileModule(await readFile('app/api/website-chat/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const id = '11111111-1111-4111-8111-111111111111';
const agentId = '22222222-2222-4222-8222-222222222222';
const env = { VERCEL_ENV: 'preview', YOKUBO_WEBSITE_CHAT_ENABLED: 'true', YOKUBO_TEST_OPENROUTER_KEY: 'test-key', YOKUBO_WEBSITE_RATE_SALT: 'x'.repeat(32), NEXT_PUBLIC_SUPABASE_URL: 'https://example.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test-key' };

function fixture({ enabled = true, credit = 'reserved', providerOk = true, websiteOrigin = 'https://example.com', envOverride = {} } = {}) {
  const calls = [];
  const db = { from(table) { return { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: table === 'website_chat_sandbox' ? { enabled, agent_id: agentId } : { id: agentId, name: 'Test', job: 'Help', instructions: 'Be helpful', knowledge: 'Hours: 9 to 5', website_origin: websiteOrigin, website_greeting: 'Hello', website_color: '#087e83' }, error: null }; } }; }, async rpc(name, args) { calls.push({ name, args }); return { data: name === 'reserve_ai_answer_credit' ? credit : true, error: null }; } };
  const exports = {};
  const fetch = async () => ({ ok: providerOk, json: async () => ({ choices: [{ message: { content: 'Hello!' } }] }) });
  vm.runInNewContext(source, { exports, process: { env: { ...env, ...envOverride } }, URL, Response, Request, Buffer, AbortSignal, fetch, require(name) { if (name === '@supabase/supabase-js') return { createClient: () => db }; if (name === 'node:crypto') return crypto; if (name === 'node:net') return net; throw Error(name); } });
  const request = (origin = 'https://example.com') => new Request(`https://preview.example/api/website-chat?id=${id}`, { method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-vercel-forwarded-for': '203.0.113.1' }, body: JSON.stringify({ message: 'Hello', history: [] }) });
  return { POST: exports.POST, calls, request };
}

test('one successful answer consumes one reserved credit', async () => {
  const f = fixture(); const response = await f.POST(f.request());
  assert.equal(response.status, 200); assert.equal((await response.json()).reply, 'Hello!');
  const finish = f.calls.find(call => call.name === 'finish_ai_answer_credit'); assert.equal(finish.args.answered, true);
  assert.equal(f.calls.filter(call => call.name === 'finish_ai_answer_credit').length, 1);
});

test('provider failure releases the reserved credit', async () => {
  const f = fixture({ providerOk: false }); const response = await f.POST(f.request());
  assert.equal(response.status, 502); assert.equal(f.calls.find(call => call.name === 'finish_ai_answer_credit').args.answered, false);
});

test('exhausted credits and mismatched website are denied', async () => {
  const exhausted = fixture({ credit: 'limit' }); assert.equal((await exhausted.POST(exhausted.request())).status, 429);
  assert.equal(exhausted.calls.some(call => call.name === 'finish_ai_answer_credit'), false);
  const wrongOrigin = fixture(); assert.equal((await wrongOrigin.POST(wrongOrigin.request('https://other.example'))).status, 404);
  assert.equal(wrongOrigin.calls.length, 0);
});

test('public endpoint stays off in production and when the switch or salt is absent', async () => {
  for (const envOverride of [{ VERCEL_ENV: 'production' }, { YOKUBO_WEBSITE_CHAT_ENABLED: '' }, { YOKUBO_WEBSITE_RATE_SALT: '' }]) {
    const f = fixture({ envOverride }); assert.equal((await f.POST(f.request())).status, 404); assert.equal(f.calls.length, 0);
  }
});

