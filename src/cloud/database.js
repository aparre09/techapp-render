const DATABASE_ENDPOINT='https://dzvkfsxkaqjmgrvchcub.supabase.co/functions/v1/techapp-library', DATABASE_PUBLIC_KEY="sb_publishable_T8fpeh47qFci1_W4_hmovA_Dokr3dWE";
let dbSession='',dbExpiry=0,driveBase='',legacyCheckedAt=0,legacyConflict=false;
function clearDatabase(){dbSession='';dbExpiry=0;driveBase='';legacyCheckedAt=0;legacyConflict=false;}
function databaseLabel(message){const el=document.getElementById('taDatabaseState');if(el){const connected=message.startsWith('Primary database connected');el.textContent=connected?'Connected':message;el.title=message;el.dataset.connected=String(connected);}}
async function databaseRequest(body,credential){
 let r;try{r=await fetch(DATABASE_ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+credential,apikey:DATABASE_PUBLIC_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});}catch(e){const err=Error('Database network request not confirmed. Reopen TechApp before retrying.');err.network=true;throw err;}
 let data;try{data=await r.json();}catch{data={};}
 if(!r.ok){const err=Error(data.error||'Database request failed ('+r.status+').');err.status=r.status;throw err;}return data;
}
function verifiedDbState(m){if(!m||m.schema!==1||typeof m.id!=='string'||!Array.isArray(m.rows)||!m.settings||typeof m.settings!=='object')throw Error('Database snapshot invalid. No records cleared.');const seen=new Set();for(const e of m.rows){if(!validPath(e.path)||seen.has(e.path)||!['file','directory'].includes(e.kind)||typeof e.id!=='string'||(e.kind==='file'&&(typeof e.cloudId!=='string'||!/^[a-f0-9]{64}$/.test(e.hash)||!Number.isSafeInteger(e.size)||e.size<0||e.size>MAX)))throw Error('Invalid database record.');seen.add(e.path);}return m;}
async function openDatabase(){
 assertCloud();const access=token,owner=account,rootId=folder;
 const data=await databaseRequest({action:'open',root:rootId},access);
 if(access!==token||owner!==account||rootId!==folder)throw Error('Google account changed.');
 if(typeof data.session!=='string'||!Number.isFinite(data.expires)||data.expires<=Date.now()||typeof data.driveBase!=='string')throw Error('Database session could not be verified.');
 if(driveBase&&driveBase!==data.driveBase){legacyConflict=true;throw Error('Older TechApp version modified Drive. Writes paused; existing records preserved.');}
 const snapshot=verifiedDbState(data.state);dbSession=data.session;dbExpiry=data.expires;driveBase=data.driveBase;legacyCheckedAt=Date.now();databaseLabel('Primary database connected · Google account verified');return snapshot;
}
async function databaseCall(body){
 assertCloud();if(legacyConflict)throw Error('Legacy Drive changes detected. Writes paused; no records overwritten.');
 if(!dbSession||dbExpiry-Date.now()<30000)await openDatabase();
 try{return await databaseRequest(body,dbSession);}catch(e){if(e.status!==401)throw e;dbSession='';await openDatabase();return databaseRequest(body,dbSession);}
}
window.techDatabaseOptimize=async()=>{const owner=account;const d=await databaseCall({action:'database-optimize'});if(owner!==account||!Number.isSafeInteger(d.bytes)||d.bytes<0||!Number.isSafeInteger(d.beforeBytes)||d.beforeBytes<0||!Number.isInteger(d.maintained)||d.maintained<0||d.maintained>3||!Number.isFinite(Date.parse(d.checkedAt)))throw Error('Maintenance result could not be verified.');return d;};
window.techDatabaseUsage=async()=>{const owner=account;const d=await databaseCall({action:'database-usage'});if(owner!==account||!Number.isSafeInteger(d.bytes)||d.bytes<0||!Number.isFinite(Date.parse(d.checkedAt)))throw Error('Database usage could not be verified.');return d;};