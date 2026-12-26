import test from 'node:test';
import assert from 'node:assert/strict';
import { replyToWhatsAppTest } from './whatsapp-test-ai.js';

const env = { YOKUBO_WHATSAPP_AI_TEST_ENABLED:'true', YOKUBO_TEST_OPENROUTER_KEY:'test-key', META_WHATSAPP_ACCESS_TOKEN:'test-token', META_GRAPH_API_VERSION:'v25.0' };
const message = { id:'wamid.test', from:'15550000000', type:'text', text:{body:'When is breakfast?'} };
function fixture() {
  const statuses=[]; const calls=[]; let claim=true;
  const db = { rpc: async (name) => { if(name==='claim_whatsapp_test_ai'){const result=claim;claim=false;return {data:result};} if(name==='reserve_ai_answer_credit')return {data:'reserved'}; return {data:true}; }, from(name){ return { select(){return this},eq(){return this},async maybeSingle(){return {data:name==='hotel_agents'?{id:'agent',workspace_id:'workspace',name:'Demo',job:'Help',instructions:'Be helpful',knowledge:'Breakfast at 8'}:{agent_id:'agent',workspace_id:'workspace'}}},update(value){statuses.push(value.status);return this},then(resolve){resolve({error:null})},async insert(value){calls.push(value);return {error:null}} }; } };
  const fetchImpl = async (url) => url.includes('openrouter') ? {ok:true,json:async()=>({choices:[{message:{content:'Breakfast is at 8.'}}]})} : {ok:true,json:async()=>({messages:[{id:'wamid.sent'}]})};
  return {db,fetchImpl,statuses,calls};
}
test('test reply sends once and saves its result',async()=>{const f=fixture();assert.equal(await replyToWhatsAppTest({...f,message,phoneId:'1506765242519516',env}),'sent');assert.equal(await replyToWhatsAppTest({...f,message,phoneId:'1506765242519516',env}),'skipped');assert.deepEqual(f.statuses,['sending','sent']);assert.equal(f.calls[0].direction,'outgoing');});
test('other numbers never call providers',async()=>{const f=fixture();assert.equal(await replyToWhatsAppTest({...f,message,phoneId:'other',env}),'disabled');assert.equal(f.calls.length,0);});
test('ambiguous send failure is not sent again',async()=>{const f=fixture();let sendCount=0;f.fetchImpl=async url=>url.includes('openrouter')?{ok:true,json:async()=>({choices:[{message:{content:'Hello'}}]})}:(sendCount++,Promise.reject(new Error('timeout')));assert.equal(await replyToWhatsAppTest({...f,message,phoneId:'1506765242519516',env}),'failed');assert.equal(await replyToWhatsAppTest({...f,message,phoneId:'1506765242519516',env}),'skipped');assert.equal(sendCount,1);assert.deepEqual(f.statuses,['sending','failed']);});

