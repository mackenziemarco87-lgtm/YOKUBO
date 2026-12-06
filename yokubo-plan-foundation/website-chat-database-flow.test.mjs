import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
import * as crypto from 'node:crypto';
import * as net from 'node:net';
import { PGlite } from '@electric-sql/pglite';

const source = ts.transpileModule(await readFile('app/api/website-chat/route.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const owner='11111111-1111-4111-8111-111111111111', outsider='22222222-2222-4222-8222-222222222222', conversation='33333333-3333-4333-8333-333333333333';

test('sandbox API, real database credits and private history work together', async () => {
  const db=new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user_id',true),'')::uuid $$;`);
    for (const file of ['20261123190000_workspace_foundation.sql','20261126230000_billing_subscriptions.sql','20261128000000_sandbox_workspace_plan_limits.sql','20261129000000_sandbox_agents.sql','20261130000000_sandbox_agent_test_usage.sql','20261216000000_edit_agent.sql','20261217000000_agent_knowledge.sql','20261218000000_agent_website_settings.sql','20261219000000_agent_website_origin.sql','20261209000000_workspace_invitations.sql']) await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
    await db.exec(await readFile('supabase/setup/website_chat_sandbox.sql','utf8'));
    for (const file of ['20261226000000_idempotent_credit_settlement.sql','20261227000000_separate_free_trial.sql','20261228000000_trial_workspace_access.sql','20261229000000_sandbox_chat_history.sql']) await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
    await db.exec(await readFile('supabase/migrations/20261231000000_sandbox_hotel_plan.sql','utf8'));
    await db.exec(await readFile('supabase/migrations/20270101000000_sandbox_creator_team_limits.sql','utf8'));
    await db.exec(await readFile('supabase/migrations/20270102000000_sandbox_conversation_followup.sql','utf8'));
    await db.exec(await readFile('supabase/migrations/20270103000000_sandbox_conversation_notes.sql','utf8'));
    await db.exec('grant usage on schema public,auth to authenticated; grant execute on function auth.uid() to authenticated');
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'owner@example.test',now()),($2,'other@example.test',now())",[owner,outsider]);
    await db.query("select set_config('test.user_id',$1,false)",[owner]);
    await db.query("select public.start_sandbox_free_trial($1,'cus_abc123','cs_test_abc123',now())",[owner]);
    const workspace=(await db.query("select public.create_workspace('Safari') as id")).rows[0].id;
    const agent=(await db.query("select public.create_hotel_agent($1,'Guide','Answer safari questions','Be helpful') as id",[workspace])).rows[0].id;
    await db.query("update public.hotel_agents set knowledge='Safaris are available.' where id=$1",[agent]);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from public.manage_website_chat_sandbox($1,$2,true)',[workspace,agent]), /Add a website address first/);
    await db.query("select public.update_agent_website_origin($1,$2,'https://client.example')",[workspace,agent]);
    const publicId=(await db.query('select * from public.manage_website_chat_sandbox($1,$2,true)',[workspace,agent])).rows[0].public_id;
    await db.exec('reset role');

    let providerOk=true, providerCalls=0;
    const client={
      from(table) { let filter; return { select() { return this; }, eq(column,value) { filter={column,value}; return this; }, async maybeSingle() {
        const allowed = table==='website_chat_sandbox' && filter.column==='public_id' || table==='hotel_agents' && filter.column==='id';
        if (!allowed) throw Error('Unexpected query');
        const result=await db.query(`select * from public.${table} where ${filter.column}=$1`,[filter.value]); return { data:result.rows[0] || null,error:null };
      }, async insert(rows) { try { for(const row of rows) await db.query('insert into public.sandbox_chat_messages(workspace_id,agent_id,conversation_id,role,content) values($1,$2,$3,$4,$5)',[row.workspace_id,row.agent_id,row.conversation_id,row.role,row.content]); return {error:null}; } catch(error) { return {error}; } } }; },
      async rpc(name,args) { const specs={reserve_website_chat_rate:['visitor_hash_value'],reserve_website_chat_sandbox:['target_public_id','request_origin'],reserve_ai_answer_credit:['target_agent','request_uuid'],finish_ai_answer_credit:['request_uuid','answered']}; const fields=specs[name]; if(!fields)throw Error('Unexpected RPC'); try { const result=await db.query(`select public.${name}(${fields.map((_,i)=>'$'+(i+1)).join(',')}) as value`,fields.map(field=>args[field]));return {data:result.rows[0].value,error:null}; } catch(error) { return {data:null,error}; } }
    };
    const exports={}; const env={VERCEL_ENV:'preview',YOKUBO_WEBSITE_CHAT_ENABLED:'true',YOKUBO_TEST_OPENROUTER_KEY:'test',YOKUBO_WEBSITE_RATE_SALT:'x'.repeat(32),NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'test'};
    vm.runInNewContext(source,{exports,process:{env},URL,Response,Request,Buffer,AbortSignal,console,fetch:async()=>{providerCalls++;return {ok:providerOk,json:async()=>({choices:[{message:{content:'We offer safaris.'}}]})};},require(name){if(name==='@supabase/supabase-js')return {createClient:()=>client};if(name==='node:crypto')return crypto;if(name==='node:net')return net;throw Error(name);}});
    const request=(origin='https://client.example')=>new Request(`https://preview.example/api/website-chat?id=${publicId}`,{method:'POST',headers:{origin,'x-vercel-forwarded-for':'203.0.113.1'},body:JSON.stringify({message:'Tell me about safaris',conversationId:conversation})});
    const widgetUrl=`https://preview.example/api/website-chat?id=${publicId}`;
    const allowedGet=await exports.GET(new Request(widgetUrl,{headers:{origin:'https://client.example'}}));
    assert.equal(allowedGet.status,200); assert.equal(allowedGet.headers.get('access-control-allow-origin'),'https://client.example');
    const allowedPreflight=await exports.OPTIONS(new Request(widgetUrl,{method:'OPTIONS',headers:{origin:'https://client.example'}}));
    assert.equal(allowedPreflight.status,204); assert.equal(allowedPreflight.headers.get('access-control-allow-origin'),'https://client.example');
    assert.equal((await exports.GET(new Request(widgetUrl,{headers:{origin:'https://unapproved.example'}}))).status,404);
    assert.equal((await exports.OPTIONS(new Request(widgetUrl,{method:'OPTIONS',headers:{origin:'https://unapproved.example'}}))).status,404);
    const success=await exports.POST(request()); assert.equal(success.status,200); assert.equal((await success.json()).historySaved,true);
    assert.equal((await db.query('select units_used from public.ai_usage_periods where owner_id=$1',[owner])).rows[0].units_used,1);
    assert.equal((await db.query('select count(*)::int as n from public.sandbox_chat_messages where workspace_id=$1',[workspace])).rows[0].n,2);
    await db.exec('set role authenticated');
    await db.query('select public.set_sandbox_conversation_followup($1,$2,true)',[workspace,conversation]);
    assert.equal((await db.query('select needs_followup from public.sandbox_conversation_flags where conversation_id=$1',[conversation])).rows[0].needs_followup,true);
    await db.query('select public.set_sandbox_conversation_note($1,$2,$3)',[workspace,conversation,'Check the policy']);
    assert.equal((await db.query('select internal_note from public.sandbox_conversation_flags where conversation_id=$1',[conversation])).rows[0].internal_note,'Check the policy');
    assert.equal((await db.query('select needs_followup from public.sandbox_conversation_flags where conversation_id=$1',[conversation])).rows[0].needs_followup,true);
    await assert.rejects(db.query('select public.set_sandbox_conversation_note($1,$2,$3)',[workspace,conversation,'a'.repeat(1001)]), /Invalid note/);
    await db.exec('reset role');
    providerOk=false; assert.equal((await exports.POST(request())).status,502);
    assert.equal((await db.query('select units_used from public.ai_usage_periods where owner_id=$1',[owner])).rows[0].units_used,1);
    assert.equal((await db.query("select count(*)::int as n from public.ai_credit_reservations where status='pending'")).rows[0].n,0);
    assert.equal((await exports.POST(request('https://other.example'))).status,404); assert.equal(providerCalls,2);
    await db.query('update public.ai_usage_periods set units_used=200 where owner_id=$1',[owner]);
    assert.equal((await exports.POST(request())).status,429); assert.equal(providerCalls,2);
    await db.query("update public.billing_subscriptions set trial_end=now()-interval '1 second' where user_id=$1",[owner]);
    assert.equal((await exports.POST(request())).status,429); assert.equal(providerCalls,2);
    await db.query("update public.billing_subscriptions set stripe_price_id='price_1UjOQXBuFp984Txnyd7RKGKZ',status='active',current_period_end=now()+interval '29 days' where user_id=$1",[owner]);
    await db.query("select set_config('test.user_id',$1,false)",[owner]);
    const second=(await db.query("select public.create_workspace('Second') as id")).rows[0].id;
    await db.query("select public.create_workspace('Third')");
    await assert.rejects(db.query("select public.create_workspace('Fourth')"), /workspace limit/);
    await db.query("select public.create_hotel_agent($1,'A','Role','Instructions')",[workspace]);
    await db.query("select public.create_hotel_agent($1,'B','Role','Instructions')",[second]);
    await assert.rejects(db.query("select public.create_hotel_agent($1,'C','Role','Instructions')",[workspace]), /agent limit/);
    for (let i=0;i<31;i++) await db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,`person${i}@example.test`,'member']);
    await assert.rejects(db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,'over-limit@example.test','member']), /team limit/);
    assert.equal((await db.query('select public.sandbox_trial_team_count($1) as n',[owner])).rows[0].n,32);
    await db.query('delete from public.workspace_invitations where workspace_id=$1',[workspace]);
    await db.query("update public.billing_subscriptions set stripe_price_id='price_1UgAJMBuFp984TxnNQJI9Jn7' where user_id=$1",[owner]);
    await db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,'one@example.test','member']);
    await assert.rejects(db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,'two@example.test','member']), /team limit/);
    await db.query("update public.billing_subscriptions set stripe_price_id='price_1UgAMGBuFp984TxniKRD3wxh' where user_id=$1",[owner]);
    await db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,'two@example.test','member']);
    await db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,'three@example.test','member']);
    await assert.rejects(db.query('select public.invite_workspace_member($1,$2,$3)',[workspace,'four@example.test','member']), /team limit/);
    await db.query("update public.billing_subscriptions set stripe_price_id='price_1UjOQXBuFp984Txnyd7RKGKZ' where user_id=$1",[owner]);
    await db.query('update public.ai_usage_periods set units_used=999 where owner_id=$1',[owner]);
    const creditId=crypto.randomUUID();
    assert.equal((await db.query('select public.reserve_ai_answer_credit($1,$2) as result',[agent,creditId])).rows[0].result,'reserved');
    await db.query('select public.finish_ai_answer_credit($1,true)',[creditId]);
    assert.equal((await db.query('select public.reserve_ai_answer_credit($1,$2) as result',[agent,crypto.randomUUID()])).rows[0].result,'limit');
    assert.equal((await db.query("select count(*)::int as n from public.ai_credit_reservations where status='pending'")).rows[0].n,0);
    await db.query("select set_config('test.user_id',$1,false)",[outsider]); await db.exec('set role authenticated');
    assert.equal((await db.query('select count(*)::int as n from public.sandbox_chat_messages')).rows[0].n,0);
    assert.equal((await db.query('select count(*)::int as n from public.sandbox_conversation_flags')).rows[0].n,0);
    await assert.rejects(db.query('select public.set_sandbox_conversation_note($1,$2,$3)',[workspace,conversation,'unauthorized']), /access denied/);
    await assert.rejects(db.query('select public.set_sandbox_conversation_followup($1,$2,false)',[workspace,conversation]), /access denied/); await db.exec('reset role');
    await db.query("select set_config('test.user_id',$1,false)",[owner]); await db.exec('set role authenticated');
    await db.query('select public.clear_sandbox_chat_conversation($1,$2)',[workspace,conversation]); await db.exec('reset role');
    assert.equal((await db.query('select count(*)::int as n from public.sandbox_conversation_flags where conversation_id=$1',[conversation])).rows[0].n,0);
  } finally { await db.close(); }
});

