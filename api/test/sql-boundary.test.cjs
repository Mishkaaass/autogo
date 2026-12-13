// Regression tripwire, not a taint analyzer: review any new query construction.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const reviewed=new Set(["db.ts:4ec7c53222c8a758c722e2111541035ce700d5ae7bd0898c5f1b1a743e6450fd", "orders.ts:b5ae04ae91f37b9291849a281a8a95e2bed44825a1a06c67e839fa436d73db19", "orders.ts:f976bfa7c85333736ec6d5828a0a424c342c9c5a27e994b0b5fef5cac3d82343"]);
// Orders templates use fixed projection fragments, fixed column names and a role-selected predicate. Inputs are bound parameters.
const fragments={
  "exact": "30d79c7dd47c81f6901f809031b2cefadd949878cb8d517921c49fc1cc20d073",
  "coarse": "07f829fcdb51f5956c1dcebcb73c6c265ef73798f842dc0ed2b59c25cd89ff50",
  "itemName": "862fb6d6fb5b4a7b02e4bc43e59b7ec66d70eea64c74afb779d34b5915bb85ba",
  "cartFields": "7b1b178cf46878d925791bda31f1273de1f252ea77d3a215ec432be594f44895",
  "sharedAssigned": "5ff1f8e27728f178d67101155a4df1f636ea951abc1f116ee504739c8e591975",
  "pinExact": "167fadb80fb203350bd3fb0c041409180de48b744f6d04c467cf3799e06aa498",
  "fields": "36f2df2db92479f087b8b70a322ff3643a4b64e969abf73e3c7c233e664abba9",
  "joined": "7618e81fff827bc5d69b8f22adc5a19616167f1028b493894e0beaa8a5c852fd",
  "filter": "8f2267475b9c5dd6e0262643d3fe69b9259e95f4d2d007ad51117e27e5bb6fff"
};
function staticSql(x){return !!x&&(ts.isStringLiteral(x)||ts.isNoSubstitutionTemplateLiteral(x)||(ts.isConditionalExpression(x)&&staticSql(x.whenTrue)&&staticSql(x.whenFalse)));}
test('application SQL construction stays literal or explicitly reviewed',()=>{
  const found=new Set(),seen=new Set();let calls=0;
  const dir=path.join(__dirname,'../src');
  for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.ts'))){
    const src=ts.createSourceFile(file,fs.readFileSync(path.join(dir,file),'utf8'),ts.ScriptTarget.Latest,true);
    function visit(n){
      if(file==='orders.ts'&&ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&Object.hasOwn(fragments,n.name.text)){
        assert.ok(!seen.has(n.name.text),'Duplicate reviewed fragment');seen.add(n.name.text);assert.equal(hash(n.initializer.getText(src)),fragments[n.name.text],`Review SQL fragment ${n.name.text}`);
      }
      if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==='query'){
        calls++;const a=n.arguments[0];assert.ok(a,'Missing SQL');
        if(!staticSql(a)){const key=file+':'+hash(a.getText(src));assert.ok(reviewed.has(key),`Review SQL construction in ${file}:${src.getLineAndCharacterOfPosition(n.getStart()).line+1}`);found.add(key);}
      }
      ts.forEachChild(n,visit);
    }visit(src);
  }
  assert.deepEqual([...found].sort(),[...reviewed].sort());assert.deepEqual([...seen].sort(),Object.keys(fragments).sort());assert.ok(calls>=100);
  console.log(`Reviewed ${calls} query call sites; new dynamic SQL requires review.`);
});
