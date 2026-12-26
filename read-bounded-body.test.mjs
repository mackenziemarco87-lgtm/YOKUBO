import test from 'node:test';
import assert from 'node:assert/strict';
import {readBoundedBody} from './lib/read-bounded-body.mjs';
test('webhook body reader preserves payload and rejects oversized and malformed input',async()=>{
  assert.equal(await readBoundedBody(new Request('https://example.test',{method:'POST',body:'{"test":"é"}'}),32),'{"test":"é"}');
  await assert.rejects(readBoundedBody(new Request('https://example.test',{method:'POST',body:'12345'}),4),/large/);
  await assert.rejects(readBoundedBody(new Request('https://example.test',{method:'POST',body:new Uint8Array([0xff])}),4));
  await assert.rejects(readBoundedBody(new Request('https://example.test',{method:'POST',headers:{'content-length':'100'},body:'x'}),4),/large/);
});
