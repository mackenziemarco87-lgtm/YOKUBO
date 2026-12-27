import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(await readFile('app/api/agent-test/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const agentId = '11111111-1111-4111-8111-111111111111';
function fixture({ credit = 'reserved', providerOk = true } = {}) {
  const calls = [];
  const table = { select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: this.roleQuery ? { role: 'owner' } : { workspace_id: agentId, name: 'Test', job: 'Help', instructions: '', knowledge: '' } }; } };
  const userClient = { auth: { getUser: async () => ({ data: { user: { id: agentId } } }) }, from(name) { return { ...table, roleQuery: name === 'workspace_members' }; }, rpc: async () => ({ data: true }) };
  const admin = { rpc: async (name, args) => { calls.push({ name, args }); return { data: name === 'reserve_ai_answer_credit' ? credit : true, error: null }; } };
  const exports = {};
  const env = { VERCEL_ENV: 'preview', YOKUBO_TEST_AI_ENABLED: 'true', YOKUBO_TEST_OPENROUTER_KEY: 'test', NEXT_PUBLIC_SUPABASE_URL: 'https://czviflglxvhbmmjdphbm.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test' };
  vm.runInNewContext(code, { exports, process: { env }, URL, AbortSignal, Response, Request, Buffer, fetch: async () => ({ ok: providerOk, json: async () => ({ choices: [{ message: { content: 'Hello' } }] }) }), require(name) {
    if (name === 'next/server') return { NextResponse: { json: (body, options = {}) => Response.json(body, options) } };
    if (name === '@/lib/supabase/server') return { createClient: async () => userClient };
    if (name === '@supabase/supabase-js') return { createClient: () => admin };
    if (name === 'node:crypto') return { randomUUID: () => agentId };
    throw Error(name);
  } });
  return { calls, post: (body = JSON.stringify({ agentId, message: 'Hi' })) => exports.POST(new Request('https://example.test/api/agent-test', { method: 'POST', headers: { origin: 'https://example.test', host: 'example.test', 'content-type': 'application/json' }, body })) };
}
test('a successful agent test reserves and consumes one AI credit', async () => {
  const f = fixture(); assert.equal((await f.post()).status, 200);
  assert.deepEqual(f.calls.map(x => x.name), ['reserve_ai_answer_credit', 'finish_ai_answer_credit']); assert.equal(f.calls[1].args.answered, true);
});
test('an exhausted allowance stops the AI request', async () => {
  const f = fixture({ credit: 'limit' }); assert.equal((await f.post()).status, 429); assert.equal(f.calls.length, 1);
});
test('an unsuccessful answer releases its reservation', async () => {
  const f = fixture({ providerOk: false }); assert.equal((await f.post()).status, 502); assert.equal(f.calls[1].args.answered, false);
});
test('an oversized request without a Content-Length is rejected before reserving credits', async () => {
  const f = fixture(); assert.equal((await f.post('x'.repeat(8193))).status, 413); assert.equal(f.calls.length, 0);
});

