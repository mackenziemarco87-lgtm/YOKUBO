import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recoverSandboxCheckout,recoverUncertainSandboxCheckout} from './stripe-checkout.mjs';
const userId='65282d66-7b96-49d6-85a0-a0834e77f68d', token='ec90dba1-7026-4da7-a99f-36a00da990aa';
const env={VERCEL_ENV:'preview',YOKUBO_SANDBOX_BILLING_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co',YOKUBO_SANDBOX_ORIGIN:'https://yokubo-git-codex-sandbox-billing-isolated-mackenziemarco87-lgtm.vercel.app',STRIPE_SECRET_KEY:'sk_test_example'};
const reservation={token,session_id:'cs_test_abc'};
const session={id:'cs_test_abc',livemode:false,mode:'subscription',client_reference_id:userId,metadata:{reservation_token:token},status:'complete',payment_status:'paid',subscription:'sub_abc',customer:'cus_abc'};
const records=[{stripe_subscription_id:'sub_abc',status:'canceled'}];
const subscription={id:'sub_abc',livemode:false,metadata:{supabase_user_id:userId},status:'canceled',customer:'cus_abc'};
function fixture(overrides={}) { let released=0; return {input:{env,userId,reservation,session,records,retrieveSubscription:async()=>subscription,release:async()=>{released++;return true},...overrides},count:()=>released}; }
test('completed checkout is released only after the subscription has ended',async()=>{let x=fixture();assert.equal(await recoverSandboxCheckout(x.input),true);assert.equal(x.count(),1)});
test('expired unpaid checkout can be released',async()=>{let x=fixture({session:{...session,status:'expired',payment_status:'unpaid',subscription:null}});assert.equal(await recoverSandboxCheckout(x.input),true)});
test('uncertain, active, mismatched and live cases never release',async()=>{
  for(const override of [
    {session:{...session,status:'open'}},{session:{...session,payment_status:'unpaid'}},
    {session:{...session,livemode:true}},{session:{...session,client_reference_id:token}},
    {session:{...session,metadata:{reservation_token:userId}}},{records:[]},
    {records:[{stripe_subscription_id:'sub_abc',status:'active'}]},
    {retrieveSubscription:async()=>({...subscription,status:'active'})},
    {retrieveSubscription:async()=>({...subscription,customer:'cus_wrong'})},
    {env:{...env,VERCEL_ENV:'production'}},
  ]) {const x=fixture(override);assert.equal(await recoverSandboxCheckout(x.input),false);assert.equal(x.count(),0)}
});
test('concurrent release refusal stays blocked',async()=>{const x=fixture({release:async()=>false});assert.equal(await recoverSandboxCheckout(x.input),false)});


const request={mode:'subscription',client_reference_id:userId,line_items:[{price:'price_test',quantity:1}]};
const uncertain={user_id:userId,token,session_id:null,created_at:'2026-01-01T00:00:00Z',request_payload:request};
const now=Date.parse('2026-01-01T01:00:00Z');
test('uncertain sandbox checkout reuses the original key and attaches the same session',async()=>{
 let calls=[];const result=await recoverUncertainSandboxCheckout({env,reservation:uncertain,now,create:async(params,options)=>{calls.push({params,options});return session},attach:async(user,tok,id)=>{assert.deepEqual([user,tok,id],[userId,token,session.id]);return true}});
 assert.equal(result.state,'recovered');assert.equal(result.session_id,session.id);assert.equal(calls[0].options.idempotencyKey,'sandbox-checkout-'+token);assert.equal(calls[0].params.metadata.reservation_token,token);
});
test('uncertain recovery never replays old, changed, or non-sandbox requests',async()=>{
 for(const overrides of [{now:now+22*60*60*1000},{reservation:{...uncertain,session_id:'cs_test_existing'}},{reservation:{...uncertain,user_id:token}},{env:{...env,VERCEL_ENV:'production'}},{reservation:{...uncertain,request_payload:{...request,metadata:{}}}}]){let called=false;let result=await recoverUncertainSandboxCheckout({env,reservation:uncertain,now,create:async()=>{called=true;return session},attach:async()=>true,...overrides});assert.equal(result.state,'review_required');assert.equal(called,false)}
});
test('uncertain recovery fails closed on mismatch or attach failure',async()=>{
 for(const [sess,attached] of [[{...session,livemode:true},true],[{...session,client_reference_id:token},true],[session,false]]){let result=await recoverUncertainSandboxCheckout({env,reservation:uncertain,now,create:async()=>sess,attach:async()=>attached});assert.equal(result.state,'review_required')}
});
