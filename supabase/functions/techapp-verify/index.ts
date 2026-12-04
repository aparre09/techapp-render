const CLIENT="147074361811-5i1rqccsalc08pgl1tjiru6km4vjfi89.apps.googleusercontent.com";
const DRIVE="https://www.googleapis.com/drive/v3";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Cache-Control":"no-store","Content-Type":"application/json"};
function response(status:number,data:unknown){return new Response(JSON.stringify(data),{status,headers:cors});}
class HttpError extends Error {status:number;constructor(status:number,msg:string){super(msg);this.status=status;}}
async function get(url:string,access?:string){const r=await fetch(url,{headers:access?{Authorization:"Bearer "+access}:{},signal:AbortSignal.timeout(12000)});if(!r.ok)throw new HttpError(r.status===401||r.status===403?401:502,"Google verification or Drive read failed.");return r.json();}
async function list(q:string,fields:string,access:string){const out:any[]=[];let page="";do{const params=new URLSearchParams({q,fields:"nextPageToken,incompleteSearch,files("+fields+")",spaces:"drive",corpora:"user",pageSize:"1000"});if(page)params.set("pageToken",page);const r=await get(DRIVE+"/files?"+params,access);if(r.incompleteSearch)throw new HttpError(409,"Drive search incomplete.");out.push(...(r.files||[]));if(out.length>30000)throw new HttpError(413,"Drive history is too large for this migration stage.");page=r.nextPageToken||"";}while(page);return out;}
const hex=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("");
function validId(s:unknown):s is string{return typeof s==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(s);}
function validPath(s:unknown):s is string{return typeof s==="string"&&s.length>0&&s.length<=1200&&s.split("/").every(x=>x&&x!=="."&&x!==".."&&!/[\\\x00-\x1f]/.test(x));}
async function verifiedAccount(access:string){
 const info=await get("https://oauth2.googleapis.com/tokeninfo?"+new URLSearchParams({access_token:access}));
 const aud=info.aud??info.audience,azp=info.azp??info.issued_to;
 if(aud!==CLIENT||(azp!==undefined&&azp!==CLIENT)||!Number.isFinite(Number(info.expires_in))||Number(info.expires_in)<=0||!String(info.scope||"").split(/\s+/).includes("https://www.googleapis.com/auth/drive.file"))throw new HttpError(401,"Google authorization is not valid for TechApp.");
 const data=await get(DRIVE+"/about?fields=user(permissionId)",access);
 if(typeof data.user?.permissionId!=="string"||!data.user.permissionId)throw new HttpError(401,"Google account could not be verified.");
 return await hex("techapp-drive-v1:"+data.user.permissionId);
}
async function latestManifest(root:string,access:string){
 const rows=await list("trashed=false and '"+root+"' in parents and appProperties has { key='techapp' and value='render-primary-manifest-v1' }","id,description",access);
 const ids=new Set(rows.map(r=>r.id)),parents=new Set<string>();
 if(!rows.length||ids.size!==rows.length||rows.some(r=>!validId(r.id)))throw new HttpError(409,"No complete Drive history found.");
 for(const r of rows){let parent;try{parent=JSON.parse(r.description).parent;}catch{throw new HttpError(409,"Invalid Drive revision history.");}if(parent!==null&&parent!==undefined&&parent!==""){if(!ids.has(parent)||parent===r.id)throw new HttpError(409,"Drive history is incomplete.");parents.add(parent);}}
 const heads=rows.filter(r=>!parents.has(r.id));if(heads.length!==1)throw new HttpError(409,"Drive revisions conflict; nothing imported.");return heads[0].id;
}
function validateManifest(m:any){if(m?.schema!==1||!Array.isArray(m.rows)||!m.settings||typeof m.settings!=="object"||Array.isArray(m.settings))throw new HttpError(409,"Unsupported Drive manifest.");const seen=new Set();for(const e of m.rows){if(!validPath(e.path)||seen.has(e.path)||!["file","directory"].includes(e.kind)||typeof e.id!=="string"||(e.kind==="file"&&(!validId(e.cloudId)||!/^[a-f0-9]{64}$/.test(e.hash)||!Number.isSafeInteger(e.size)||e.size<0||e.size>18*1024*1024)))throw new HttpError(409,"Invalid Drive record; nothing imported.");seen.add(e.path);}return m;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return response(405,{error:"POST required."});
 try{
  const match=/^Bearer ([^\s]{20,4096})$/.exec(req.headers.get("Authorization")||"");if(!match)throw new HttpError(401,"Google authorization required.");
  const access=match[1];const owner=await verifiedAccount(access);
  const raw=await req.text();if(raw.length>4096)throw new HttpError(413,"Request too large.");let body;try{body=JSON.parse(raw);}catch{throw new HttpError(400,"Invalid request.");}
  if(body?.action==="verify")return response(200,{verified:true});
  if(body?.action!=="stage"||!validId(body.revision))throw new HttpError(400,"Expected verified Drive revision required.");
  const roots=await list("trashed=false and 'me' in owners and mimeType='application/vnd.google-apps.folder' and appProperties has { key='techapp' and value='render-root-v1' }","id",access);
  if(roots.length!==1||!validId(roots[0].id))throw new HttpError(409,"One owned TechApp Drive folder is required.");
  const root=roots[0].id,revision=await latestManifest(root,access);
  if(revision!==body.revision)throw new HttpError(409,"Drive changed; reopen TechApp and retry.");
  const m=validateManifest(await get(DRIVE+"/files/"+encodeURIComponent(revision)+"?alt=media",access));
  const captured_at=new Date().toISOString();
  if(await latestManifest(root,access)!==revision)throw new HttpError(409,"Drive changed during staging; retry.");
  const payload=JSON.stringify({owner_key:owner,drive_root:root,drive_revision:revision,entries:m.rows,settings:m.settings,captured_at});
  if(new TextEncoder().encode(payload).length>4000000)throw new HttpError(413,"Metadata exceeds staging size limit.");
  const url=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!secret)throw new HttpError(503,"Database configuration unavailable.");
  const db=await fetch(url+"/rest/v1/techapp_drive_staging?on_conflict=owner_key",{method:"POST",headers:{apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:payload,signal:AbortSignal.timeout(12000)});
  if(!db.ok)throw new HttpError(502,"Database staging write was not confirmed.");
  return response(200,{verified:true,staged:true,revision,entryCount:m.rows.length});
 }catch(e){return response(e instanceof HttpError?e.status:500,{error:e instanceof HttpError?e.message:"Database verification unavailable."});}
});
