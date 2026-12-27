import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedDeploymentDatabase } from './lib/deployment-database.mjs';

const testUrl = 'https://czviflglxvhbmmjdphbm.supabase.co';
const productionUrl = 'https://pwyvmcjmzfynfcdplmqx.supabase.co';
test('preview and development accept only the test database', () => {
  for (const VERCEL_ENV of ['preview', 'development', undefined]) {
    assert.equal(isAllowedDeploymentDatabase({ VERCEL_ENV, NEXT_PUBLIC_SUPABASE_URL: testUrl }), true);
    assert.equal(isAllowedDeploymentDatabase({ VERCEL_ENV, NEXT_PUBLIC_SUPABASE_URL: productionUrl, YOKUBO_PRODUCTION_WEB_ENABLED: 'true' }), false);
  }
});
test('production is disabled by default and requires the exact production database', () => {
  assert.equal(isAllowedDeploymentDatabase({ VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: productionUrl }), false);
  assert.equal(isAllowedDeploymentDatabase({ VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: testUrl, YOKUBO_PRODUCTION_WEB_ENABLED: 'true' }), false);
  assert.equal(isAllowedDeploymentDatabase({ VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: productionUrl, YOKUBO_PRODUCTION_WEB_ENABLED: 'true' }), true);
  assert.equal(isAllowedDeploymentDatabase({ VERCEL_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: `${productionUrl}.example.com`, YOKUBO_PRODUCTION_WEB_ENABLED: 'true' }), false);
});
