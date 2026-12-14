import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileRole,mobileAllows,mobileName,demoAccounts} from '../web/src/mobile-role.ts';
test('only exact role markers select a mobile workspace',()=>{
  for(const s of ['', '?mobile=admin','?mobile=Customer','?mobile=customer&mobile=provider','?mobile=provider&mobile=provider','?mobile='])assert.equal(mobileRole(s),null);
  assert.equal(mobileRole('?mobile=customer'),'customer');
  assert.equal(mobileRole('?mobile=provider'),'provider');
});
test('mobile role guard rejects every mismatched role',()=>{
  for(const expected of ['customer','provider'])for(const actual of ['customer','provider','admin','unknown'])assert.equal(mobileAllows(expected,actual),expected===actual);
  assert.equal(mobileAllows(null,'admin'),true);
});
test('mobile account selectors exclude other workspaces',()=>{
  assert.deepEqual(demoAccounts('customer').map(x=>x[1]),['customer']);
  assert.deepEqual(demoAccounts('provider').map(x=>x[1]),['provider','provider2']);
  assert.equal(demoAccounts(null).length,4);
  assert.equal(mobileName('provider'),'AutoGo Partner');
});
