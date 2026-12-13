const {test}=require('node:test');const assert=require('node:assert/strict');
const {receives,validOrigin}=require('../dist/live-policy.js');
test('local websocket origin must match host and port',()=>{
  assert.equal(validOrigin('http://localhost:8080','localhost:8080'),true);
  assert.equal(validOrigin('http://127.0.0.1:8080','127.0.0.1:8080'),true);
  for(const origin of [undefined,'null','https://localhost:8080','http://localhost:8081','http://localhost.evil:8080','http://localhost:8080/evil'])assert.equal(validOrigin(origin,'localhost:8080'),false);
  assert.equal(validOrigin('http://example.com','example.com'),false);
});
test('private changes only invalidate parties and admins',()=>{
  const a={ids:['customer-a','provider-a']};
  assert.ok(receives({id:'customer-a',role:'customer'},a));
  assert.ok(receives({id:'provider-a',role:'provider'},a));
  assert.ok(receives({id:'admin',role:'admin'},a));
  assert.equal(receives({id:'customer-b',role:'customer'},a),false);
  assert.equal(receives({id:'provider-b',role:'provider'},a),false);
});
test('marketplace availability invalidates providers, not other customers',()=>{
  const a={ids:['customer-a'],available:true};
  assert.ok(receives({id:'provider-b',role:'provider'},a));
  assert.equal(receives({id:'customer-b',role:'customer'},a),false);
});
