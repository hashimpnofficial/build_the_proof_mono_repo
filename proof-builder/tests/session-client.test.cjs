const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
function client(fetch) {
  const source=fs.readFileSync(path.join(__dirname,'../lib/api/client.ts'),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const context={exports:{},process:{env:{}},fetch,Headers,FormData,Event,setTimeout:fn=>{fn();return 1;},window:{dispatchEvent(){}}};
  vm.runInNewContext(code,context);
  return context.exports;
}
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
test('logout always calls the server even without an access token',async()=>{
  const calls=[];const api=client(async(url,options)=>{calls.push({url,options});return new Response(null,{status:204});});
  await api.logout();assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/auth/logout'));assert.equal(calls[0].options.credentials,'include');
});
test('a failed logout is reported and can be retried',async()=>{
  let calls=0;const api=client(async()=>++calls===1?json(503,{}):new Response(null,{status:204}));
  await assert.rejects(api.logout(),/Sign out failed/);await api.logout();assert.equal(calls,2);
});
test('concurrent refresh conflicts retry and local callers share one operation',async()=>{
  let calls=0;const api=client(async()=>++calls===1?json(409,{error:{code:'REFRESH_IN_PROGRESS'}}):json(200,{data:{accessToken:'new-token'}}));
  const results=await Promise.all([api.refreshAccessToken(),api.refreshAccessToken()]);
  assert.deepEqual(results,['new-token','new-token']);assert.equal(calls,2);
});
test('refresh cannot restore client state after logout begins',async()=>{
  let resolve;const pending=new Promise(r=>{resolve=r;});const calls=[];
  const api=client(async url=>{calls.push(url);return url.endsWith('/refresh')?pending:new Response(null,{status:204});});
  const refresh=api.refreshAccessToken();const logout=api.logout();
  resolve(json(200,{data:{accessToken:'obsolete'}}));await Promise.all([refresh,logout]);
  assert.equal(api.getAccessToken(),null);assert.ok(calls[1].endsWith('/logout'));
});
test('refresh retries are bounded',async()=>{
  let calls=0;const api=client(async()=>{calls++;return json(409,{error:{code:'REFRESH_IN_PROGRESS'}});});
  await assert.rejects(api.refreshAccessToken(),/Could not restore/);assert.equal(calls,4);
});
