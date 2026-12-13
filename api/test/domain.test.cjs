const {test} = require('node:test');
const assert = require('node:assert/strict');
const {canTransition,canTrack,validCoordinates,canReview} = require('../dist/domain.js');
const customer = {id:'c1',role:'customer'}, provider = {id:'p1',role:'provider'}, stranger = {id:'p2',role:'provider'}, admin={id:'a1',role:'admin'};
const order = (status='requested',provider_id=null) => ({customer_id:'c1',provider_id,status});
test('happy path has only explicit legal transitions',()=>{
  assert.equal(canTransition(order(),provider,'accepted'),'ok');
  for (const [from,to] of [['accepted','en_route'],['en_route','in_service'],['in_service','completed']]) assert.equal(canTransition(order(from,'p1'),provider,to),'ok');
});
test('provider cannot skip, repeat or steal a job',()=>{
  assert.equal(canTransition(order('accepted','p1'),provider,'completed'),'conflict');
  assert.equal(canTransition(order('accepted','p1'),stranger,'accepted'),'conflict');
  assert.equal(canTransition(order('accepted','p1'),stranger,'en_route'),'forbidden');
  assert.equal(canTransition(order('completed','p1'),provider,'completed'),'conflict');
});
test('customer can cancel only own unassigned request',()=>{
  assert.equal(canTransition(order(),customer,'cancelled'),'ok');
  assert.equal(canTransition(order(),{id:'c2',role:'customer'},'cancelled'),'forbidden');
  assert.equal(canTransition(order('accepted','p1'),customer,'cancelled'),'conflict');
  assert.equal(canTransition(order(),admin,'accepted'),'forbidden');
  assert.equal(canTransition(order(),customer,'accepted'),'forbidden');
});
test('location only for assigned active provider',()=>{
  assert.equal(canTrack(order('en_route','p1'),provider),'ok');
  assert.equal(canTrack(order('in_service','p1'),provider),'ok');
  assert.equal(canTrack(order('en_route','p1'),stranger),'forbidden');
  assert.equal(canTrack(order('completed','p1'),provider),'conflict');
});
test('coordinates reject invalid types and bounds',()=>{
  assert.equal(validCoordinates(32.08,34.78),true);
  for(const [a,b] of [[91,0],[0,181],[NaN,0],[0,Infinity],['32',34],[null,34]]) assert.equal(validCoordinates(a,b),false);
});
test('only owner can rate a completed order',()=>{
  assert.equal(canReview(order('completed','p1'),customer),'ok');
  assert.equal(canReview(order('completed','p1'),{id:'c2',role:'customer'}),'forbidden');
  assert.equal(canReview(order('in_service','p1'),customer),'conflict');
});
