import test from 'node:test';
import assert from 'node:assert/strict';
import { getLiveAiConfig } from './production-draft/live-ai-config.mjs';

const valid = {
  VERCEL_ENV: 'production', YOKUBO_PRODUCTION_WEB_ENABLED: 'true', YOKUBO_LIVE_AI_ENABLED: 'true',
  NEXT_PUBLIC_SUPABASE_URL: 'https://pwyvmcjmzfynfcdplmqx.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-secret', YOKUBO_LIVE_OPENROUTER_KEY: 'test-live-secret',
  YOKUBO_LIVE_OPENROUTER_MODEL: 'provider/example:free',
};

test('live AI requires explicit production settings and a named free model', () => {
  assert.deepEqual(getLiveAiConfig(valid), {key: 'test-live-secret', model: 'provider/example:free'});
  for (const change of [
    {VERCEL_ENV:'preview'}, {YOKUBO_PRODUCTION_WEB_ENABLED:'false'}, {YOKUBO_LIVE_AI_ENABLED:'false'},
    {NEXT_PUBLIC_SUPABASE_URL:'https://czviflglxvhbmmjdphbm.supabase.co'}, {SUPABASE_SERVICE_ROLE_KEY:''},
    {YOKUBO_LIVE_OPENROUTER_KEY:'',YOKUBO_TEST_OPENROUTER_KEY:'test-only'},
    {YOKUBO_LIVE_OPENROUTER_KEY:' key '}, {YOKUBO_LIVE_OPENROUTER_MODEL:'openrouter/free'},
    {YOKUBO_LIVE_OPENROUTER_MODEL:'provider/paid-model'}, {YOKUBO_LIVE_OPENROUTER_MODEL:'provider/example:free\n'},
  ]) assert.equal(getLiveAiConfig({...valid,...change}), null);
});
