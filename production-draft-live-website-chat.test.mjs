import test from 'node:test';
import assert from 'node:assert/strict';
import {answerWebsiteMessage} from './production-draft/live-website-chat.mjs';

test('website chat requires enabled paid workspace, exact origin, rate and credit',async()=>{
  const calls=[];
  const base={context:{enabled:true,subscriptionActive:true,websiteOrigin:'https://hotel.example',publicId:'public',agentId:'agent',systemPrompt:'Trusted facts'},origin:'https://hotel.example',visitorHash:'a'.repeat(64),body:{message:'Hello',history:[]},requestId:'request',
    rate:async()=>{calls.push('rate');return true;}, reserve:async()=>{calls.push('reserve');return 'reserved';}, complete:async()=>{calls.push('complete');return true;},release:async()=>{calls.push('release');},generate:async messages=>{calls.push('generate');assert.equal(messages[0].content,'Trusted facts');return 'Welcome';}};
  for (const change of [{origin:'https://other.example'},{context:{...base.context,subscriptionActive:false}},{context:{...base.context,enabled:false}},{visitorHash:'bad'}]) {
    assert.deepEqual(await answerWebsiteMessage({...base,...change}),{error:'unavailable'}); assert.deepEqual(calls,[]);
  }
  assert.deepEqual(await answerWebsiteMessage({...base,body:{message:'',history:[]}}),{error:'invalid_message'});
  assert.deepEqual(await answerWebsiteMessage({...base,rate:async()=>false}),{error:'rate_limit'});
  assert.deepEqual(calls,[]);
  assert.deepEqual(await answerWebsiteMessage(base),{reply:'Welcome'});
  assert.deepEqual(calls,['rate','reserve','generate','complete']);
});
