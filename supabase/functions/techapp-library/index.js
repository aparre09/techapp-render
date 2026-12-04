// TechApp v2.47 primary library. No external package or browser-side secret.
const CLIENT="147074361811-5i1rqccsalc08pgl1tjiru6km4vjfi89.apps.googleusercontent.com", DRIVE="https://www.googleapis.com/drive/v3";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Cache-Control":"no-store","Content-Type":"application/json"};
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:cors});
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new HttpError(status,message);};
const encoder=new TextEncoder(),decoder=new TextDecoder(),limit=4000000;
const validId=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
const uuid=s=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const validPath=s=>typeof s==="string"&&s.length>0&&s.length<=1200&&s.split("/").every(x=>x&&x!=="."&&x!==".."&&!/[\\\x00-\x1f]/.test(x));
const hex=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
const b64url=b=>{let s="";for(let i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return btoa(s).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");};
const un64=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),x=>x.charCodeAt(0));
async function google(url,access){const r=await fetch(url,{headers:access?{Authorization:"Bearer "+access}:{},signal:AbortSignal.timeout(12000)});if(!r.ok)fail(r.status===401||r.status===403?401:502,"Google verification or Drive read failed.");return r.json();}
async function list(q,fields,access){const out=[];let page="";do{const params=new URLSearchParams({q,fields:"nextPageToken,incompleteSearch,files("+fields+")",spaces:"drive",corpora:"user",pageSize:"1000"});if(page)params.set("pageToken",page);const r=await google(DRIVE+"/files?"+params,access);if(r.incompleteSearch)fail(409,"Drive search incomplete.");out.push(...(r.files||[]));if(out.length>30000)fail(413,"Drive history exceeds migration limit.");page=r.nextPageToken||"";}while(page);return out;}
async function verifiedAccount(access){
 const info=await google("https://oauth2.googleapis.com/tokeninfo?"+new URLSearchParams({access_token:access}));
 const aud=info.aud??info.audience,azp=info.azp??info.issued_to,ttl=Number(info.expires_in);
 if(aud!==CLIENT||(azp!==undefined&&azp!==CLIENT)||!Number.isFinite(ttl)||ttl<=30||!String(info.scope||"").split(/\s+/).includes("https://www.googleapis.com/auth/drive.file"))fail(401,"Google authorization is not valid for TechApp.");
 const data=await google(DRIVE+"/about?fields=user(permissionId)",access);const permission=data.user?.permissionId;
 if(typeof permission!=="string"||!permission)fail(401,"Google account could not be verified.");
 return {owner:await hex(encoder.encode("techapp-drive-v1:"+permission)),expiry:Date.now()+Math.min(300,ttl-10)*1000};
}
async function driveHead(root,access){
 const rows=await list("trashed=false and '"+root+"' in parents and appProperties has { key='techapp' and value='render-primary-manifest-v1' }","id,description",access),ids=new Set(rows.map(r=>r.id)),parents=new Set();
 if(!rows.length||ids.size!==rows.length||rows.some(r=>!validId(r.id)))fail(409,"Original Drive library history not found.");
 for(const r of rows){let parent;try{parent=JSON.parse(r.description).parent;}catch{fail(409,"Invalid Drive revision history.");}if(parent){if(!ids.has(parent)||parent===r.id)fail(409,"Incomplete Drive history.");parents.add(parent);}}
 const heads=rows.filter(r=>!parents.has(r.id));if(heads.length!==1)fail(409,"Drive revisions conflict. No records overwritten.");return heads[0].id;
}
async function importInlineSettings(rows,access){
 return Promise.all(rows.map(async e=>{
  if(e.kind!=="file"||!/^\.fileorg-[^/]+\.json$/i.test(e.name)||e.size>262144)return e;
  const r=await fetch(DRIVE+"/files/"+encodeURIComponent(e.cloudId)+"?alt=media",{headers:{Authorization:"Bearer "+access},signal:AbortSignal.timeout(12000)});
  if(!r.ok)fail(409,"An existing settings file could not be read. Drive remains unchanged.");
  const bytes=new Uint8Array(await r.arrayBuffer());
  if(bytes.length!==e.size||await hex(bytes)!==e.hash)fail(409,"Existing settings integrity failed. Drive remains unchanged.");
  let raw="";for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return {...e,originalDriveId:e.cloudId,cloudId:"db_"+crypto.randomUUID(),inline:btoa(raw)};
 }));
}
async function validateSnapshot(rows,settings){
 if(!Array.isArray(rows)||!settings||typeof settings!=="object"||Array.isArray(settings)||rows.length>30000)fail(400,"Invalid library snapshot.");
 if(encoder.encode(JSON.stringify({rows,settings})).length>limit)fail(413,"Library metadata exceeds current size limit.");
 const seen=new Set();
 for(const e of rows){
  if(!e||!validPath(e.path)||seen.has(e.path)||!["file","directory"].includes(e.kind)||typeof e.id!=="string"||Object.hasOwn(e,"blob"))fail(400,"Invalid library entry.");
  const i=e.path.lastIndexOf("/");if(e.parent!==(i<0?"":e.path.slice(0,i))||e.name!==e.path.slice(i+1))fail(400,"Invalid library path metadata.");
  if(e.kind==="file"){
   if(!validId(e.cloudId)||!/^[a-f0-9]{64}$/.test(e.hash)||!Number.isSafeInteger(e.size)||e.size<0||e.size>18*1024*1024)fail(400,"Invalid file metadata.");
   if(Object.hasOwn(e,"inline")){
    if(typeof e.inline!=="string"||e.inline.length>350000||!/^\.fileorg-[^/]+\.json$/i.test(e.name)||!/^db_[0-9a-f-]+$/i.test(e.cloudId))fail(400,"Invalid inline settings file.");
    let bytes;try{bytes=Uint8Array.from(atob(e.inline),x=>x.charCodeAt(0));}catch{fail(400,"Invalid inline encoding.");}
    if(bytes.length!==e.size||bytes.length>262144||await hex(bytes)!==e.hash)fail(400,"Inline file integrity failed.");
   }
  }
  seen.add(e.path);
 }
 const dirs=new Set(rows.filter(e=>e.kind==="directory").map(e=>e.path));if(rows.some(e=>e.parent&&!dirs.has(e.parent)))fail(400,"Missing parent directory.");
}
function env(){const url=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!secret)fail(503,"Database unavailable.");return{url,secret};}
async function db(method,params,body,prefer){
 const {url,secret}=env(),r=await fetch(url+"/rest/v1/techapp_library?"+new URLSearchParams(params),{method,headers:{apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json",...(prefer?{Prefer:prefer}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)fail(502,"Database operation was not confirmed.");const raw=await r.text();if(!raw.trim())return [];const result=JSON.parse(raw);if(!Array.isArray(result))fail(502,"Unexpected database response.");return result;
}
const columns="owner_key,drive_root,drive_base,revision,entries,settings";
async function current(owner){const rows=await db("GET",{owner_key:"eq."+owner,select:columns});if(rows.length>1)fail(409,"Duplicate library records.");return rows[0]||null;}
async function hmac(){return crypto.subtle.importKey("raw",encoder.encode("techapp-library-v1:"+env().secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);}
async function makeSession(p){const data=b64url(encoder.encode(JSON.stringify(p)));const sig=new Uint8Array(await crypto.subtle.sign("HMAC",await hmac(),encoder.encode(data)));return data+"."+b64url(sig);}
async function parseSession(s){const parts=s.split(".");if(parts.length!==2||parts.some(x=>!/^[A-Za-z0-9_-]+$/.test(x)))fail(401,"Database session expired.");let payload,ok=false;try{ok=await crypto.subtle.verify("HMAC",await hmac(),un64(parts[1]),encoder.encode(parts[0]));payload=JSON.parse(decoder.decode(un64(parts[0])));}catch{}if(!ok||payload?.purpose!=="techapp-v1"||!/^[0-9a-f]{64}$/.test(payload.owner)||!validId(payload.root)||!validId(payload.base)||!Number.isFinite(payload.expiry)||payload.expiry<=Date.now())fail(401,"Database session expired.");return payload;}
const snapshot=r=>({schema:1,id:r.revision,rows:r.entries,settings:r.settings});
function assertBinding(r,s){if(!r||r.drive_root!==s.root||r.drive_base!==s.base)fail(409,"Original Drive library changed after cutover. Close older app versions; writes are paused to protect both libraries.");}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"POST required."});
 try{
  const match=/^Bearer ([^\s]{20,4096})$/.exec(req.headers.get("Authorization")||"");if(!match)fail(401,"Google authorization or database session required.");
  const raw=await req.text();if(encoder.encode(raw).length>limit+50000)fail(413,"Request too large.");
  let body;try{body=JSON.parse(raw);}catch{fail(400,"Invalid request.");}
  if(body?.action==="open"){
   const a=await verifiedAccount(match[1]),roots=await list("trashed=false and 'me' in owners and mimeType='application/vnd.google-apps.folder' and appProperties has { key='techapp' and value='render-root-v1' }","id",match[1]);
   if(roots.length!==1||!validId(roots[0].id)||roots[0].id!==body.root)fail(409,"Original owned Drive folder could not be verified.");
   const root=roots[0].id,base=await driveHead(root,match[1]);let row=await current(a.owner);
   if(!row){
    const m=await google(DRIVE+"/files/"+encodeURIComponent(base)+"?alt=media",match[1]);if(m?.schema!==1)fail(409,"Unsupported Drive library.");
    await validateSnapshot(m.rows,m.settings);const entries=await importInlineSettings(m.rows,match[1]);await validateSnapshot(entries,m.settings);if(await driveHead(root,match[1])!==base)fail(409,"Drive changed during migration. Reopen and retry.");
    await db("POST",{on_conflict:"owner_key"},{owner_key:a.owner,drive_root:root,drive_base:base,revision:crypto.randomUUID(),entries,settings:m.settings},"resolution=ignore-duplicates,return=minimal");
    row=await current(a.owner);
   }
   const binding={purpose:"techapp-v1",owner:a.owner,root,base,expiry:a.expiry};
   assertBinding(row,binding);
   return reply(200,{session:await makeSession(binding),expires:a.expiry,driveBase:base,state:snapshot(row)});
  }
  const s=await parseSession(match[1]);
  if(body?.action==="read"){const row=await current(s.owner);assertBinding(row,s);return reply(200,{state:body.known===row.revision?null:snapshot(row),id:row.revision});}
  if(body?.action==="commit"){
   if(!uuid(body.parent)||!uuid(body.next)||body.parent===body.next)fail(400,"Invalid revision.");
   await validateSnapshot(body.rows,body.settings);
   const rows=await db("PATCH",{owner_key:"eq."+s.owner,drive_root:"eq."+s.root,drive_base:"eq."+s.base,revision:"eq."+body.parent,select:columns},{revision:body.next,entries:body.rows,settings:body.settings,updated_at:new Date().toISOString()},"return=representation");
   if(rows.length===1)return reply(200,{state:snapshot(rows[0])});
   const row=await current(s.owner);assertBinding(row,s);
   if(row.revision===body.next)return reply(200,{state:snapshot(row)});
   fail(409,"Another device saved changes. Refresh and retry; previous records were not overwritten.");
  }
  fail(400,"Unsupported operation.");
 }catch(e){return reply(e instanceof HttpError?e.status:500,{error:e instanceof HttpError?e.message:"Database operation unavailable."});}
});