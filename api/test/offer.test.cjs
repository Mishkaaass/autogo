const {test}=require('node:test');const assert=require('node:assert/strict');const {offerDetails}=require('../dist/offer-policy');
test('optional preview fields keep old booking semantics',()=>assert.deepEqual(offerDetails(undefined,undefined),{publicStreet:null,vehicleType:null}));
test('public street and structured vehicle type',()=>assert.deepEqual(offerDetails(' Dizengoff Street ','suv'),{publicStreet:'Dizengoff Street',vehicleType:'suv'}));
test('Hebrew street supported',()=>assert.equal(offerDetails('רחוב דיזנגוף',null).publicStreet,'רחוב דיזנגוף'));
test('reject numeric address or contact and arbitrary vehicle text',()=>{for(const value of ['12 Example Street','name@example.com','050-1234567','Street\nAccess','A'.repeat(81)])assert.throws(()=>offerDetails(value,'sedan'));assert.throws(()=>offerDetails('Public Park','private registration'));});
