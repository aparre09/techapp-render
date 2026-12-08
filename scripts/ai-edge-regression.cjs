'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto,createHmac}=require('node:crypto');
const secret='synthetic-service-role-test-only',owner='a'.repeat(64),key='synthetic-provider-key-test-only',url='https://fixture.supabase.invalid',origin='https://techapp-render.onrender.com';
const enc=new TextEncoder();
const payload=Buffer.from(JSON.stringify({purpose:'techapp-v1',owner,root:'fixture-root',base:'fixture-base',expiry:Date.now()+120000})).toString('base64url');
const token=payload+'.'+createHmac('sha256','techapp-library-v1:'+secret).update(payload).digest('base64url');
async function run(slug,label){
 const logs=[];let handler,behavior='success',quota=0,upstream=0;
 const sandbox=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,URLSearchParams,Request,Response,atob,btoa,AbortSignal:{timeout:ms=>({ms})},console:{warn:(...a)=>logs.push(a.join(' '))},Deno:{env:{get:k=>({SUPABASE_SERVICE_ROLE_KEY:secret,SUPABASE_URL:url})[k]},serve:fn=>handler=fn},fetch:async(input,options)=>{
  const target=String(input);
  if(target.includes('/techapp_library?'))return Response.json([{owner_key:owner}]);
  if(target.includes('_keys?'))return Response.json([encrypted]);
  if(target.endsWith('/techapp_ai_reserve')){quota++;return Response.json(behavior!=='quota');}
  upstream++;assert.equal(options.signal.ms,60000);
  if(behavior==='timeout')throw new DOMException('test timeout','TimeoutError');
  if(behavior==='network')throw new TypeError('network fixture');
  if(typeof behavior==='number')return Response.json({error:'synthetic upstream message'},{status:behavior});
  const draft=JSON.stringify({actions:['Inspect scanner connection'],remarks:'Verification required.',recommendation:'Monitor scanner functionality.'});
  return Response.json(label==='Gemini'?{candidates:[{content:{parts:[{text:draft}]}}]}:{choices:[{finish_reason:'stop',message:{content:draft}}]});
 }});
 vm.runInContext(fs.readFileSync('supabase/functions/'+slug+'/index.js','utf8'),sandbox);
 const encrypted=await sandbox.protectKey(key,secret,owner);
 const invoke=async(auth=token)=>{const r=await handler(new Request(url+'/functions/v1/'+slug,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify({action:'generate',issue:'Scanner not responding'})}));return {status:r.status,data:await r.json()};};
 const invalid=await invoke('invalid-token');assert.equal(invalid.status,401);assert.equal(upstream,0);
 for(const [test,status,code] of [['success',200],['timeout',504,'PROVIDER_TIMEOUT'],['network',503,'PROVIDER_CONNECTION'],[401,502,'PROVIDER_AUTH'],[404,502,'PROVIDER_MODEL'],[429,429,'PROVIDER_QUOTA'],[503,503,'PROVIDER_UNAVAILABLE'],['quota',429]]){
  behavior=test;const r=await invoke();assert.equal(r.status,status,label+' '+test);if(code)assert.equal(r.data.code,code);if(test==='success')assert.equal(r.data.source,label);
  assert.ok(!JSON.stringify(r).includes(key));assert.ok(!JSON.stringify(r).includes(secret));
 }
 assert.equal(quota,8);assert.equal(upstream,7);
 assert.ok(logs.some(l=>l.includes('provider timeout')));assert.ok(logs.every(l=>!l.includes(key)&&!l.includes(secret)&&!l.includes('Scanner not responding')));
 console.log('PASS: '+label+' auth, encrypted key retrieval, 60-second timeout, successful output, quota and sanitized provider errors; no automatic duplicate requests.');
}
(async()=>{await run('techapp-suggestions','Gemini');await run('techapp-groq','Groq');})().catch(e=>{console.error(e);process.exitCode=1;});
