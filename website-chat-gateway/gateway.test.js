import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import handler from './api/website-chat.js';
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; delete process.env.YOKUBO_SANDBOX_GATEWAY_SECRET; });
const response = () => ({ headers:{}, code:200, setHeader(k,v){this.headers[k]=v}, status(n){this.code=n;return this}, end(){return this}, send(v){this.body=v;return this}, json(v){this.body=v;return this} });
const req = (method='GET') => ({ method, query:{id:'279f0c71-1dc9-4420-8d77-a5ddf792107f'}, headers:{origin:'https://test.example'}, body:{message:'hello'} });
test('requires a configured server-side secret', async () => { const r=response(); await handler(req(),r); assert.equal(r.code,404); });
test('relays only to the fixed chat endpoint without exposing credentials', async () => {
  process.env.YOKUBO_SANDBOX_GATEWAY_SECRET='test-secret'; let seen;
  globalThis.fetch=async (url,options)=>{ seen={url:String(url),options}; return new Response('{"name":"Agent"}',{status:200,headers:{'access-control-allow-origin':'https://test.example','content-type':'application/json','set-cookie':'should-not-leak'}}); };
  const r=response(); await handler(req(),r);
  assert.match(seen.url,/^https:\/\/yokubo-git-codex-workspace-plan-test-mackenziemarco87-lgtm\.vercel\.app\/api\/website-chat\?id=/);
  assert.equal(seen.options.headers['x-vercel-protection-bypass'],'test-secret');
  assert.equal(r.headers['access-control-allow-origin'],'https://test.example'); assert.equal(r.headers['set-cookie'],undefined); assert.equal(JSON.stringify(r).includes('test-secret'),false);
});
test('rejects invalid IDs, oversized posts and redirects', async () => {
  process.env.YOKUBO_SANDBOX_GATEWAY_SECRET='test-secret';
  const invalid=req(); invalid.query.id='bad'; const a=response(); await handler(invalid,a); assert.equal(a.code,404);
  const large=req('POST'); large.body={message:'a'.repeat(9000)}; const b=response(); await handler(large,b); assert.equal(b.code,413);
  globalThis.fetch=async()=>new Response(null,{status:302,headers:{location:'https://elsewhere.example'}}); const c=response(); await handler(req(),c); assert.equal(c.code,502); assert.equal(c.headers.location,undefined);
});

