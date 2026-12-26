import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLiveAnswer } from './production-draft/live-ai-answer.mjs';

test('only returns a generated answer after its reserved credit is recorded', async () => {
  const calls = [];
  const base = {requestId:'request',agentId:'agent',messages:[],
    reserve:async (...args)=>{calls.push(['reserve',...args]); return 'reserved';},
    generate:async ()=>{calls.push(['generate']); return ' hello ';},
    complete:async id=>{calls.push(['complete',id]); return true;},
    release:async id=>{calls.push(['release',id]);}};
  assert.deepEqual(await generateLiveAnswer(base),{reply:'hello'});
  assert.deepEqual(calls.map(x=>x[0]),['reserve','generate','complete']);
  calls.length=0;
  assert.deepEqual(await generateLiveAnswer({...base,reserve:async()=> 'limit'}),{error:'credit_limit'});
  assert.deepEqual(calls,[]);
  assert.deepEqual(await generateLiveAnswer({...base,generate:async()=>{throw new Error('provider');}}),{error:'provider_unavailable'});
  assert.deepEqual(calls.map(x=>x[0]),['reserve','release']);
  calls.length=0;
  assert.deepEqual(await generateLiveAnswer({...base,complete:async()=>{throw new Error('unknown outcome');}}),{error:'credit_settlement_uncertain'});
  assert.deepEqual(calls.map(x=>x[0]),['reserve','generate']);
});
