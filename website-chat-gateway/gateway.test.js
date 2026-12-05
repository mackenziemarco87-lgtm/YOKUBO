import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from './api/website-chat.js';
const response = () => ({ headers:{}, code:200, setHeader(k,v){this.headers[k]=v}, status(n){this.code=n;return this}, end(){return this}, send(v){this.body=v;return this}, json(v){this.body=v;return this} });
const req = (method='GET') => ({ method, query:{id:'279f0c71-1dc9-4420-8d77-a5ddf792107f'}, headers:{origin:'https://test.example'}, body:{message:'hello'} });
test('sandbox service remains unavailable without its own configuration', async () => { const r=response(); await handler(req(),r); assert.equal(r.code,404); });
test('rejects unsupported methods and oversized messages', async () => { const a=response(); await handler(req('DELETE'),a); assert.equal(a.code,405); const large=req('POST'); large.body={message:'a'.repeat(9000)}; const b=response(); await handler(large,b); assert.equal(b.code,413); });

