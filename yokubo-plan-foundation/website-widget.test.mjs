import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const code = await readFile('public/website-chat.js', 'utf8');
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
const crypto = { randomUUID: () => '22222222-2222-4222-8222-222222222222' };

test('widget only mounts after approved configuration and sends bounded conversation', async () => {
  const calls = [];
  const body = new Element('body');
  const document = { body, currentScript: { src: 'https://preview.example/website-chat.js', getAttribute: () => '11111111-1111-4111-8111-111111111111' }, createElement: tag => new Element(tag) };
  const fetch = async (url, options) => { calls.push({ url: String(url), options }); return { ok: true, json: async () => calls.length === 1 ? { name: 'Safari assistant', greeting: 'Hello!', color: '#087e83' } : { reply: 'Welcome!' } }; };
  vm.runInNewContext(code, { document, fetch, URL, crypto });
  await tick();
  assert.equal(body.children.length, 1);
  const nodes = flatten(body.children[0].shadow);
  const input = nodes.find(node => node.tag === 'input');
  const form = nodes.find(node => node.tag === 'form');
  input.value = 'Hello';
  await form.events.submit({ preventDefault() {} });
  assert.equal(calls[1].options.credentials, 'same-origin');
  assert.deepEqual(JSON.parse(calls[1].options.body), { message: 'Hello', history: [], conversationId: '22222222-2222-4222-8222-222222222222' });
  input.value = 'And then?';
  await form.events.submit({ preventDefault() {} });
  assert.deepEqual(JSON.parse(calls[2].options.body).history, [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Welcome!' }]);
});

test('widget does not mount if website configuration is unavailable', async () => {
  const body = new Element('body');
  const document = { body, currentScript: { src: 'https://preview.example/website-chat.js', getAttribute: () => '11111111-1111-4111-8111-111111111111' }, createElement: tag => new Element(tag) };
  vm.runInNewContext(code, { document, URL, crypto, fetch: async () => ({ ok: false }) });
  await tick();
  assert.equal(body.children.length, 0);
});

