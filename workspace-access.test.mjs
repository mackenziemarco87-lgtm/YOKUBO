import test from 'node:test';
import assert from 'node:assert/strict';
import {hasAccessibleWorkspace} from './lib/workspace-access.mjs';
test('workspace navigation requires the exact listed workspace and an explicit allow',()=>{
  const rows=[{id:'one',access_allowed:true},{id:'two',access_allowed:false},{id:'three',access_allowed:'true'}];
  assert.equal(hasAccessibleWorkspace(rows,'one'),true);
  for(const id of ['two','three','missing']) assert.equal(hasAccessibleWorkspace(rows,id),false);
  assert.equal(hasAccessibleWorkspace(null,'one'),false);
});
