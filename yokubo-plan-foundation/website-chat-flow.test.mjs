import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
import * as crypto from 'node:crypto';
import * as net from 'node:net';

const widget = await readFile('public/website-chat.js', 'utf8');
const route = ts.transpileModule(await readFile('app/api/website-chat/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.events = {}; this.style = { setProperty() {} }; this.value = ''; this.disabled = false; }
  append(...nodes) { this.children.push(...nodes); }
  appendChild(node) { this.children.push(node); return node; }
  setAttribute(name, value) { (this.attributes ??= {})[name] = value; }
  addEventListener(name, fn) { this.events[name] = fn; }
  attachShadow() { return this.shadow = new Element('shadow'); }
  focus() {}
}
const flatten = node => [node, ...node.children.flatMap(flatten)];
const tick = () => new Promise(resolve => setImmediate(resolve));

test('sandbox widget talks to the guarded API and records one successful answer', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const agentId = '22222222-2222-4222-8222-222222222222';
  const rpcCalls = [];
  const saved = [];
  const db = { from(table) { return { select() { return this; }, eq() { return this; }, async insert(rows) { saved.push(...rows); return { error: null }; }, async maybeSingle() { return { data: table === 'website_chat_sandbox' ? { enabled: true, agent_id: agentId } : { id: agentId, workspace_id: id, name: 'Safari helper', job: 'Help guests', instructions: 'Be helpful', knowledge: 'Safaris are available', website_origin: 'https://client.example', website_greeting: 'Welcome', website_color: '#087e83' }, error: null }; } }; }, async rpc(name, args) { rpcCalls.push({ name, args }); return { data: name === 'reserve_ai_answer_credit' ? 'reserved' : true, error: null }; } };
  const env = { VERCEL_ENV: 'preview', YOKUBO_WEBSITE_CHAT_ENABLED: 'true', YOKUBO_TEST_OPENROUTER_KEY: 'test-key', YOKUBO_WEBSITE_RATE_SALT: 'x'.repeat(32), NEXT_PUBLIC_SUPABASE_URL: 'https://czviflglxvhbmmjdphbm.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'test-key' };
  const exports = {};
  const fakeProvider = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'Let’s plan your safari!' } }] }) });
  vm.runInNewContext(route, { exports, process: { env }, URL, Response, Request, Buffer, AbortSignal, fetch: fakeProvider, require(name) { if (name === '@supabase/supabase-js') return { createClient: () => db }; if (name === 'node:crypto') return crypto; if (name === 'node:net') return net; throw Error(name); } });
  const body = new Element('body');
  const document = { body, currentScript: { src: 'https://preview.example/website-chat.js', getAttribute: () => id }, createElement: tag => new Element(tag) };
  const browserFetch = async (url, options = {}) => {
    const headers = { origin: 'https://client.example', 'x-vercel-forwarded-for': '203.0.113.1', ...(options.headers || {}) };
    if (options.method === 'POST') {
      const preflight = await exports.OPTIONS(new Request(url, { method: 'OPTIONS', headers }));
      assert.equal(preflight.status, 204);
      return exports.POST(new Request(url, { method: 'POST', headers, body: options.body }));
    }
    return exports.GET(new Request(url, { headers }));
  };
  vm.runInNewContext(widget, { document, URL, crypto, fetch: browserFetch });
  await tick(); await tick();
  assert.equal(body.children.length, 1);
  const nodes = flatten(body.children[0].shadow);
  const input = nodes.find(node => node.tag === 'input');
  input.value = 'Can you help me plan a safari?';
  await nodes.find(node => node.tag === 'form').events.submit({ preventDefault() {} });
  assert.ok(flatten(body.children[0].shadow).some(node => node.textContent === 'Let’s plan your safari!'));
  assert.equal(rpcCalls.filter(call => call.name === 'finish_ai_answer_credit' && call.args.answered).length, 1);
  assert.equal(saved.length, 2);
  assert.equal(saved[0].role, 'visitor'); assert.equal(saved[1].role, 'assistant');
  assert.equal(saved[0].conversation_id, saved[1].conversation_id);
});

