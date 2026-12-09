/* TechApp v2.82: Supabase primary metadata; Google Drive document storage. */
(() => {
'use strict';
const DRIVE='https://www.googleapis.com/drive/v3', UP='https://www.googleapis.com/upload/drive/v3', SCOPE='https://www.googleapis.com/auth/drive.file', MAIL='https://www.googleapis.com/auth/gmail.send';
const clientId=()=>window.TECHAPP_CONFIG?.googleClientId||'';
const SESSION_KEY='techapp.render.session.v227', REQUIRED=SCOPE+' '+MAIL;
let token='', expires=0, scopes=new Set(), account='', folder='', running=false, pendingAuth=false, enabled=false, redraw=false;
const memo=new Map(), pathMemo=new Map(), encoder=new TextEncoder(), MAX=18*1024*1024;
const el=id=>document.getElementById(id), status=s=>{el('renderCloudStatus').textContent=s;el('renderCloudStatus').dataset.state=/paused:|error|conflict|expired|failed|reconnect|unavailable|skipped|could not/i.test(s)?'error':/^Drive up to date|^Drive checked/.test(s)?'ok':'working';if(document.body.classList.contains('ta-locked'))el('taLoginStatus').textContent=s;};
let signedIn=false, connecting=false, accountEmail='', offlineAccess=false, offlineUntil=0, offlineEpoch='';
const OFFLINE_TTL=7*24*60*60*1000;
function offlineLeaseValid(){return !!account&&offlineEpoch===epoch()&&!!offlineEpoch&&localStorage.getItem('techapp.render.account')===account&&Date.now()<offlineUntil;}
function offlineReadable(){return enabled&&!!state&&offlineLeaseValid()&&(offlineAccess||navigator.onLine===false);}
function assertReadable(){if(!offlineReadable())assertCloud();}
window.techOfflineReadOnly=()=>offlineReadable();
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
async function geminiRequest(body,provider='gemini'){
 assertCloud();if(!signedIn||legacyConflict)throw Error('Reconnect Google before generating suggestions.');
 if(!dbSession||dbExpiry-Date.now()<30000)await openDatabase();
 const owner=account,access=token,rootId=folder;
 const endpoint=DATABASE_ENDPOINT.replace(/techapp-library$/,provider==='groq'?'techapp-groq':'techapp-suggestions');
 const call=async()=>{const r=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+dbSession,apikey:DATABASE_PUBLIC_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(100000)});let data;try{data=await r.json();}catch{data={};}if(!r.ok){const e=Error(data.error||'AI request unavailable.');e.status=r.status;throw e;}return data;};
 let result;try{result=await call();}catch(e){if(e.name==='TimeoutError'||e.name==='AbortError')throw Error((provider==='groq'?'Groq':'Gemini')+' request timed out. Try again or choose the other provider.');if(e.status!==401)throw e;if(owner!==account||access!==token||rootId!==folder)throw Error('Google account changed.');await openDatabase();result=await call();}
 if(owner!==account||access!==token||rootId!==folder)throw Error('Google account changed.');
 return result;
}
window.techMatchUploadLocation=async (location,candidates)=>{
 if(typeof location!=='string'||!location.trim()||location.length>200||!Array.isArray(candidates)||!candidates.length||candidates.length>25||candidates.some(v=>typeof v!=='string'||!v.trim()||v.length>80))throw Error('Invalid location input.');
 const result=await geminiRequest({action:'match-location',issue:location,candidates},'gemini');
 if(result.source!=='Gemini'||typeof result.location!=='string'||(result.location&&!candidates.includes(result.location)))throw Error('Invalid AI location match.');
 return result.location;
};
window.techGeneratePresetSuggestions=async (issue,provider='gemini')=>{const result=await geminiRequest({action:'generate',issue},provider);if(result.source!==(provider==='groq'?'Groq':'Gemini')||!['action','remarks','recommendation'].every(k=>typeof result[k]==='string'&&result[k].trim()))throw Error('Invalid AI response.');return result;};
window.techCorrectGrammar=async (value,provider='groq')=>{
 if(!['gemini','groq'].includes(provider)||typeof value!=='string'||!value.trim()||value.trim().length>1000)throw Error('Enter 1–1,000 characters to check grammar.');
 const result=await geminiRequest({action:'grammar',issue:value.trim()},provider);
 if(result.source!==(provider==='groq'?'Groq':'Gemini')||typeof result.corrected!=='string'||!result.corrected.trim()||result.corrected.length>2000)throw Error('Invalid grammar correction.');
 return result.corrected.trim();
};
window.techGenerateTechnicalSubject=async (context,provider='gemini')=>{
 if(!['gemini','groq'].includes(provider)||typeof context!=='string'||!context.trim()||context.length>1000)throw Error('Enter valid technical report details.');
 const result=await geminiRequest({action:'technical-subject',issue:context},provider);
 if(result.source!==(provider==='groq'?'Groq':'Gemini')||typeof result.subject!=='string'||!result.subject.trim()||result.subject.length>120||/[\r\n]/.test(result.subject))throw Error('Invalid technical subject response.');
 return result.subject.trim();
};
window.techGeminiKey=async(action,apiKey,provider='gemini')=>{if(!['key-status','key-save','key-remove'].includes(action))throw Error('Unsupported key action.');const data=await geminiRequest({action,...(action==='key-save'?{apiKey}:{})},provider);if(typeof data.configured!=='boolean'||typeof data.personal!=='boolean')throw Error('Key setup response could not be verified.');return data;};
window.techAIUsage=async()=>{const d=await geminiRequest({action:'usage'});const keys=['limit','used','remaining','gemini','groq','unclassified'];if(!d||!keys.every(k=>Number.isSafeInteger(d[k])&&d[k]>=0)||d.limit<=0||d.used+d.remaining!==d.limit||d.gemini+d.groq+d.unclassified!==d.used||typeof d.reset_at!=='string'||!Number.isFinite(Date.parse(d.reset_at)))throw Error('AI usage response could not be verified.');return d;};
async function checkLegacyDrive(force=false){
 if(!legacyConflict&&!force&&Date.now()-legacyCheckedAt<45000)return;
 const access=token,owner=account,rootId=folder;
 const sameAccount=()=>access===token&&owner===account&&rootId===folder;
 if(!legacyConflict){
  const id=await head();
  if(!sameAccount())throw Error('Google account changed.');
  if(id===driveBase){legacyCheckedAt=Date.now();return;}
  legacyConflict=true;
 }
 // A client-side mismatch may be transient. Only the server can confirm the original binding.
 // Never adopt a different Drive baseline or overwrite either library.
 try{await openDatabase();if(!sameAccount())throw Error('Google account changed.');legacyConflict=false;legacyCheckedAt=Date.now();}
 catch(e){if(!sameAccount())throw Error('Google account changed.');legacyConflict=true;databaseLabel('Drive verification required · writes paused');if(e.status===409||/older TechApp version/i.test(e.message))throw Error('Google Drive and the database have different verified revisions. Writes remain paused to protect existing reports. Close older TechApp sessions; if this persists, the libraries require safe reconciliation.');throw Error('Could not reverify Drive safely. Your report is not confirmed saved. Retry while connected. '+e.message);}
}
function updateAccount(){const ok=connected()&&!offlineAccess&&navigator.onLine!==false;el('taConnectionDot').classList.toggle('is-connected',ok);el('taConnectionDot').title=ok?'Drive and Gmail connected':'Google connection needs attention';el('taDriveState').textContent=ok?(state?'Connected':'Opening library'):'Reconnect Google';el('taDriveState').title=ok&&state?'Document storage connected':el('taDriveState').textContent;el('taDriveState').dataset.connected=String(ok&&!!state);el('taMailState').textContent=ok?'Connected':'Reconnect Google';el('taMailState').title=ok?'Connected to your account':el('taMailState').textContent;el('taMailState').dataset.connected=String(ok);el('renderConnect').hidden=ok;const offline=offlineReadable();el('taConnectionDot').title=offline?'Offline · cached reports':ok?'Online · cloud connected':'Reconnect Google';if(offline){el('taDriveState').textContent='Offline · cached';el('taDriveState').title='Offline · cached reports and queued new reports';el('taDriveState').dataset.connected='false';}}
function paintGoogleProfile(u){const email=typeof u.emailAddress==='string'?u.emailAddress:'',name=typeof u.displayName==='string'?u.displayName.trim():'';el('taAccountLabel').textContent='Profile';el('taAccountLabel').title=email||'Google account';el('taProfileName').textContent=name||'My profile';el('taProfileEmail').textContent=email||'Email not provided by Google';el('taProfileInitial').textContent=el('taProfileLargeInitial').textContent=((name||email).trim()[0]||'G').toUpperCase();let photo='';try{const url=new URL(u.photoLink);if(url.protocol==='https:'&&(url.hostname==='googleusercontent.com'||url.hostname.endsWith('.googleusercontent.com')))photo=url.href;}catch{}for(const id of ['taProfilePhoto','taProfileLargePhoto']){const img=el(id);img.hidden=true;img.removeAttribute('src');img.onload=()=>{img.hidden=false;};img.onerror=()=>{img.hidden=true;};if(photo)img.src=photo;}}
function unlock(u){signedIn=true;accountEmail=u.emailAddress||'Google account';paintGoogleProfile(u);document.querySelector('.layout').inert=false;document.body.classList.remove('ta-locked');el('techAccountMenu').open=false;updateAccount();}
// Installed Android app: restore only a still-valid Google access token; never store a refresh token.
const MOBILE_DB='techapp.mobile.auth.v1', MOBILE_EPOCH='techapp.mobile.auth.epoch.v1', MOBILE_HINT='techapp.mobile.auth.hint.v1', MOBILE_LAUNCH='techapp.mobile.auth.launch.v1';
const mobileAuth=(()=>{try{if(!/Android/i.test(navigator.userAgent||''))return false;const installed=matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||document.referrer.startsWith('android-app://');if(installed)sessionStorage.setItem(MOBILE_LAUNCH,'1');return installed||sessionStorage.getItem(MOBILE_LAUNCH)==='1';}catch{return false;}})();
// Automatically retain only a still-valid, account-bound Google access token across browser restarts.
// No passwords or refresh tokens are stored.
const vaultSupported=()=>window.isSecureContext&&!!window.indexedDB&&!!window.crypto?.subtle;
const vaultAvailable=()=>vaultSupported();
const vaultKey=()=>mobileAuth?'session':'web-session';
const sessionEpochKey=()=>mobileAuth?MOBILE_EPOCH:'techapp.web.auth.epoch.v1';
function restoreScreen(mode,message){document.body.dataset.taAuthView=mode;el('taRestoreMessage').textContent=message||'Checking your secure Google session…';el('taRestoreRetry').hidden=mode!=='retry';el('taRestoreSignIn').hidden=mode!=='retry';}
function retryableAuthError(e){return !!(e&&(e.network||e.name==='AbortError'||e.name==='TimeoutError'||e.status===408||e.status===429||e.status>=500));}
function clearAuthMemory(){offlineAccess=false;offlineUntil=0;offlineEpoch='';enabled=false;state=null;clearDatabase();token='';expires=0;scopes=new Set();folder='';updateAccount();}
let restoreTimer=0;
function stopRestoreTimer(){clearTimeout(restoreTimer);restoreTimer=0;}
let vaultSerial=Promise.resolve();
function vaultQueue(fn){const p=vaultSerial.catch(()=>{}).then(fn);vaultSerial=p.catch(()=>{});return p;}
function vaultOpen(){return new Promise((resolve,reject)=>{const q=indexedDB.open(MOBILE_DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('auth'))q.result.createObjectStore('auth');};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('Mobile session storage unavailable'));});}
async function vaultAccess(mode,action){const db=await vaultOpen();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('auth',mode);let result;const req=action(tx.objectStore('auth'));req.onsuccess=()=>{result=req.result;};req.onerror=()=>reject(req.error);tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('Mobile session storage interrupted'));tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
const offlineKey=(owner,key)=>'offline:'+owner+':'+key;
async function offlinePut(owner,key,value){if(!vaultSupported()||!owner||owner!==account)return;try{await vaultAccess('readwrite',o=>o.put(value,offlineKey(owner,key)));}catch(e){console.warn('Offline cache unavailable:',e.message);}}
async function offlineGet(owner,key){if(!vaultSupported()||!owner)return null;try{return await vaultAccess('readonly',o=>o.get(offlineKey(owner,key)));}catch{return null;}}
async function cacheSnapshot(){if(!state||!connected()||offlineAccess||!account||navigator.onLine===false)return;const owner=account,at=Date.now(),e=epoch();if(!e)return;await offlinePut(owner,'snapshot',{state,epoch:e,client:clientId(),email:accountEmail,at});if(owner===account&&e===epoch()){offlineEpoch=e;offlineUntil=at+OFFLINE_TTL;}}
async function openOffline(a=null){const owner=localStorage.getItem('techapp.render.account'),e=epoch();if(!owner||!e)return false;const saved=await offlineGet(owner,'snapshot');const live=validSession(a)&&a.account===owner&&a.epoch===e;if(!saved||saved.epoch!==e||(!saved.client&&!live)||(saved.client&&saved.client!==clientId())||!saved.email||!Number.isFinite(saved.at)||saved.at>Date.now()||Date.now()-saved.at>=OFFLINE_TTL||e!==epoch())return false;state=verifiedDbState(saved.state);account=owner;accountEmail=saved.email;token=live?a.token:'';expires=live?a.expires:0;scopes=new Set(live?a.scopes:[]);enabled=true;offlineAccess=true;offlineEpoch=e;offlineUntil=saved.at+OFFLINE_TTL;clearDatabase();await restoreStorage();if(browserInitError||!offlineLeaseValid()){clearAuthMemory();return false;}shownHead=state.id;unlock({emailAddress:saved.email});status('Offline · cached library. New Word reports can be queued. Reconnect Google to upload.');return true;}
function epoch(){return localStorage.getItem(sessionEpochKey())||'';}
function newEpoch(){const e=crypto.randomUUID();localStorage.setItem(sessionEpochKey(),e);return e;}
function validSession(s){return !!(s&&s.client===clientId()&&typeof s.token==='string'&&s.token&&Number.isFinite(s.expires)&&s.expires>Date.now()+60000&&Array.isArray(s.scopes)&&s.scopes.includes(SCOPE)&&s.scopes.includes(MAIL)&&s.account&&localStorage.getItem('techapp.render.account')===s.account);}
function clearSession(){stopRestoreTimer();try{sessionStorage.removeItem(SESSION_KEY);}catch{}try{newEpoch();if(vaultSupported())void vaultQueue(()=>vaultAccess('readwrite',o=>o.delete(vaultKey()))).catch(()=>{});}catch{}}
function loseConnection(){offlineAccess=false;offlineUntil=0;offlineEpoch='';clearDatabase();databaseLabel('Google sign-in required');token='';expires=0;scopes=new Set();enabled=false;clearSession();updateAccount();}
function rememberedEmail(){try{const h=JSON.parse(localStorage.getItem(mobileAuth?MOBILE_HINT:'techapp.web.auth.hint.v1')||'null');return h&&h.client===clientId()&&h.account===localStorage.getItem('techapp.render.account')&&typeof h.email==='string'&&h.email.includes('@')?h.email:'';}catch{return '';}}
async function saveSession(){
 const snapshot={client:clientId(),token,expires,scopes:[...scopes],account};
 try{snapshot.epoch=epoch()||newEpoch();localStorage.setItem(mobileAuth?MOBILE_HINT:'techapp.web.auth.hint.v1',JSON.stringify({client:clientId(),account,email:accountEmail}));}catch{}
 try{sessionStorage.setItem(SESSION_KEY,JSON.stringify(snapshot));}catch{}
 if(!vaultAvailable()||!snapshot.epoch)return;
 try{await vaultQueue(async()=>{if(epoch()!==snapshot.epoch||!validSession(snapshot))return;const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);const iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(snapshot)));if(vaultAvailable()&&epoch()===snapshot.epoch&&validSession(snapshot))await vaultAccess('readwrite',o=>o.put({key,iv,ciphertext,epoch:snapshot.epoch,expires:snapshot.expires},vaultKey()));});}catch{/* session-only fallback if device storage is unavailable */}
}
async function readSession(){
 try{const s=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');if(validSession(s)&&((!s.epoch&&!epoch())||s.epoch===epoch()))return s;}catch{}
 try{sessionStorage.removeItem(SESSION_KEY);}catch{}
 if(vaultAvailable())try{const v=await vaultQueue(()=>vaultAccess('readonly',o=>o.get(vaultKey())));if(v&&v.epoch===epoch()&&v.expires>Date.now()+60000){const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},v.key,v.ciphertext);const s=JSON.parse(new TextDecoder().decode(raw));if(validSession(s)&&s.epoch===epoch())return s;}}catch{}
 return null;
}
function authButtons(disabled){el('taSignIn').disabled=disabled;el('renderConnect').disabled=disabled;}
function profileMessage(message=''){const m=el('taProfileActionMessage');m.textContent=message;m.hidden=!message;}
function configured(){return /\.apps\.googleusercontent\.com$/.test(clientId())&&!clientId().startsWith('YOUR_');}
function connected(){return !!token&&Date.now()<expires-60000&&scopes.has(SCOPE)&&scopes.has(MAIL);}
function auth(scope){return new Promise((resolve,reject)=>{
 if(!configured())return reject(Error('Set your Google OAuth client ID in config.js first.'));
 if(!window.google?.accounts?.oauth2)return reject(Error('Google identity library not loaded. Check your connection.'));
 if(pendingAuth)return reject(Error('Google authorization is already open.'));
 pendingAuth=true;let settled=false;const finish=(err,r)=>{if(settled)return;settled=true;pendingAuth=false;err?reject(err):resolve(r);};
 try{const hint=accountEmail&&accountEmail.includes('@')?accountEmail:rememberedEmail();google.accounts.oauth2.initTokenClient({client_id:clientId(),scope,include_granted_scopes:true,callback:r=>{if(r.error||!r.access_token)return finish(Error(r.error_description||r.error||'No access token'));finish(null,r);},error_callback:e=>finish(Error(e.type||'Google popup closed'))}).requestAccessToken(hint?{prompt:'',hint}:{prompt:'select_account'});}catch(e){finish(e);}
});}
async function api(url,opts={},access=token){
 if(!access)throw Error('Connect Google Drive first.');
 const readOnly=['GET','HEAD'].includes(String(opts.method||'GET').toUpperCase());
 for(let attempt=0;attempt<(readOnly?2:1);attempt++){
  const abort=new AbortController(),t=setTimeout(()=>abort.abort(),45000);
  try{
   const r=await fetch(url,{cache:'no-store',...opts,signal:abort.signal,headers:{Authorization:'Bearer '+access,...opts.headers}});
   if(!r.ok){
    if(r.status===401&&access===token){loseConnection();status('Google authorization expired or was revoked. Reconnect Google.');}
    const msg=await r.text(),err=Error('Google API '+r.status+': '+msg.slice(0,250));err.status=r.status;throw err;
   }
   return r;
  }catch(e){
   if(e instanceof TypeError||e.name==='AbortError'||e.name==='TimeoutError')e.network=true;
   if(!(readOnly&&attempt===0&&(!token||token===access)&&(e.network||e.status===408||e.status>=500)))throw e;
  }finally{clearTimeout(t);}
  await new Promise(resolve=>setTimeout(resolve,800));
  if(token&&token!==access)throw Error('Google account changed. Reopen and retry.');
 }
}
const json=async(...args)=>(await api(...args)).json();
function query(base,params){return base+'?'+new URLSearchParams(params);}
async function list(q,fields,access=token){let out=[],pageToken;do{const r=await json(query(DRIVE+'/files',{q,fields:'nextPageToken,incompleteSearch,files('+fields+')',spaces:'drive',corpora:'user',pageSize:'1000',...(pageToken?{pageToken}:{})}),{},access);if(r.incompleteSearch)throw Error('Google Drive returned an incomplete file list. Retry.');out.push(...(r.files||[]));pageToken=r.nextPageToken;}while(pageToken);return out;}
async function identity(access){const r=await json(query(DRIVE+'/about',{fields:'user(permissionId,emailAddress,displayName,photoLink)'}),{},access);if(!r.user?.permissionId)throw Error('Could not verify Drive account.');return r.user;}
async function acceptSession(a,restoring=false){
 const restoreEpoch=restoring?epoch():null;
 const verifyRestoreEpoch=()=>{if(restoring&&epoch()!==restoreEpoch){const e=Error('Session changed in another tab.');e.superseded=true;throw e;}};
 const granted=new Set(Array.isArray(a.scopes)?a.scopes:String(a.scope||'').split(/\s+/));
 if(!granted.has(SCOPE)||!granted.has(MAIL))throw Error('Allow both Google Drive and Gmail permissions to continue.');
 const end=restoring?a.expires:Date.now()+Number(a.expires_in||3600)*1000;
 const access=restoring?a.token:a.access_token;
 if(!access||!Number.isFinite(end)||end<=Date.now()+60000)throw Error('Google authorization has expired. Continue with Google again.');
 const [u,roots]=await Promise.all([identity(access),discoverRoots(access)]),bound=localStorage.getItem('techapp.render.account');
 verifyRestoreEpoch();
 if((bound&&bound!==u.permissionId)||(restoring&&a.account!==u.permissionId))throw Error('This browser library is bound to another Google account. Use a separate browser profile.');
 if(!bound&&!await window.techConfirm({title:'Connect Google account?',message:'Connect this local library to '+(u.emailAddress||'this Google account')+'? Only app-authorized Drive files are accessible.',accept:'Connect account'}))throw Error('Connection cancelled.');
 if(end<=Date.now()+60000)throw Error('Google authorization has expired. Try again.');
 localStorage.setItem('techapp.render.account',u.permissionId);token=access;expires=end;scopes=granted;account=u.permissionId;accountEmail=u.emailAddress||'Google account';folder='';clearDatabase();enabled=true;offlineAccess=false;
 try{status('Opening your Supabase library and Google Drive…');await openCloud(roots);status('Preparing your workspace…');await restoreStorage();if(browserInitError)throw Error(browserInitError);shownHead=state.id;verifyRestoreEpoch();await saveSession();offlineAccess=false;await cacheSnapshot();if(restoring&&!connected())throw Error('Google authorization expired during restoration.');unlock(u);status('Supabase ready · '+state.rows.length+' entries');}catch(e){clearAuthMemory();if(!e.superseded&&(!restoring||!retryableAuthError(e)))clearSession();throw e;}
 
}
async function connect(){if(running||connecting){if(signedIn)profileMessage('A Google connection or sync is already in progress. Try again when it finishes.');return;}connecting=true;authButtons(true);profileMessage();try{status('Connecting Google Drive and Gmail…');const a=await auth(REQUIRED);await acceptSession(a);}catch(e){status(e.message);if(signedIn)profileMessage(e.message);}finally{connecting=false;authButtons(false);updateAccount();}}
async function restore(attempt=0){if(connecting||signedIn)return;stopRestoreTimer();connecting=true;authButtons(true);restoreScreen('loading');let a=null;try{
 a=await readSession();
 if(navigator.onLine===false){if(await openOffline(a))return;restoreScreen('retry','Offline session or cached library unavailable. Connect to Google to open TechApp.');return;}
 if(!a){if(await openOffline())return;restoreScreen('login');status(rememberedEmail()?'Continue with your last Google account.':'Select your authorized Google account.');return;}
 restoreScreen('loading','Restoring your Google session…');status('Restoring your Google session…');
 await acceptSession(a,true);restoreScreen('login');
 }catch(e){
 if(a&&retryableAuthError(e)&&validSession(a)&&((!a.epoch&&!epoch())||a.epoch===epoch())){
 clearAuthMemory();
 if(attempt<2&&navigator.onLine!==false){restoreScreen('loading','Connection interrupted. Retrying your secure session…');restoreTimer=setTimeout(()=>void restore(attempt+1),attempt===0?1200:3000);}
 else restoreScreen('retry','Could not reach Google or the database. Your valid session is retained. Try again when connected.');
 }else{if(!e.superseded)clearSession();restoreScreen('login');status('Session could not be restored. Continue with Google. '+e.message);}
 }finally{connecting=false;authButtons(false);updateAccount();}}

async function sha(blob){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');}
async function pathHash(path){if(!pathMemo.has(path))pathMemo.set(path,await sha(new Blob([path])));return pathMemo.get(path);}
function validPath(path){return typeof path==='string'&&path.length>0&&path.length<=1200&&path.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\\x00-\x1f]/.test(x));}
function stamp(r){return r?JSON.stringify([r.id,r.modified,r.kind,r.blob?.size,r.blob?.type]):'';}
async function fingerprint(r){if(!r)return null;if(r.kind==='directory')return 'directory';if(!(r.blob instanceof Blob))throw Error('Missing local contents: '+r.path);const k=stamp(r),m=memo.get(r.path);if(m?.k===k)return m.hash;const hash=await sha(r.blob);memo.set(r.path,{k,hash});return hash;}

const manifestTag='render-primary-manifest-v1',blobTag='render-primary-blob-v1',settingKeys=['techapp.defaultEmailMessage.v1','techapp.email.signature.v1','techapp.email.recipients.v2'];
let state=null, serial=Promise.resolve(), lastRead=0, cache=new Map(), shownHead='', reading=false;
let cacheBytes=0, readStore=null, readRevision=null, folderCheckedAt=0;
let primedHead=null,headGeneration=0;
const FRESH_HEAD_MS=750;
function invalidatePrime(){headGeneration++;primedHead=null;}
function unusedLegacyPrimeHead(){assertCloud();const now=Date.now();if(primedHead&&primedHead.generation===headGeneration&&(!primedHead.at||now-primedHead.at<FRESH_HEAD_MS))return primedHead.promise;const probe={generation:headGeneration,at:0,promise:null};probe.promise=head().then(id=>{probe.at=Date.now();return {id,at:probe.at,generation:probe.generation};},e=>{if(primedHead===probe)primedHead=null;throw e;});primedHead=probe;return probe.promise;}
let reportPrime=null;window.techCloudPrime=()=>{if(!enabled||!connected()||!state||running||reportPrime)return;const job=enqueue(async()=>{await Promise.all([refreshHead(false,true),Date.now()-folderCheckedAt>60000?ensureFolder():Promise.resolve()]);});reportPrime=job;void job.catch(()=>{}).finally(()=>{if(reportPrime===job)reportPrime=null;});};const inflight=new Map(), CACHE_LIMIT=32*1024*1024;
function resetCache(){invalidatePrime();cache.clear();cacheBytes=0;inflight.clear();readStore=null;readRevision=null;}
function assertCloud(){if(!enabled||offlineAccess||navigator.onLine===false||!connected())throw Error('Reconnect Google before accessing shared storage. No local data was removed.');}
function discoverRoots(access=token){return list("trashed=false and 'me' in owners and mimeType='application/vnd.google-apps.folder' and appProperties has { key='techapp' and value='render-root-v1' }",'id',access);}
async function ensureFolder(prefetched){
 const rows=prefetched??await discoverRoots();
 const key='techapp.verifiedRoot.v231.'+account, prior=localStorage.getItem(key);
 if(rows.length>1)throw Error('Multiple TechApp Drive folders exist: '+rows.map(r=>r.id).join(', ')+'. No data changed; resolve duplicate folders before opening.');
 if(!rows.length){if(prior||folder)throw Error('Original Drive folder is not visible. Check the Google account and OAuth client.');if(!await window.techConfirm({title:'Create shared workspace?',message:'No TechApp Drive folder was found for '+accountEmail+'. Cancel if you expect existing cloud data.',accept:'Create workspace',tone:'warning'}))throw Error('Workspace creation cancelled.');const r=await json(DRIVE+'/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'TechApp Render Library',mimeType:'application/vnd.google-apps.folder',appProperties:{techapp:'render-root-v1'}})});if(!r.id)throw Error('Drive did not confirm folder creation');folder=r.id;const verified=await list("trashed=false and 'me' in owners and mimeType='application/vnd.google-apps.folder' and appProperties has { key='techapp' and value='render-root-v1' }",'id');if(verified.length!==1||verified[0].id!==folder)throw Error('New Drive folder could not be uniquely verified. Reopen before continuing.');}
 else {if((prior&&prior!==rows[0].id)||(folder&&folder!==rows[0].id))throw Error('Verified folder changed. No data was modified.');folder=rows[0].id;}
 localStorage.setItem(key,folder);folderCheckedAt=Date.now();return folder;
}
async function tagged(tag){return list("trashed=false and '"+folder+"' in parents and appProperties has { key='techapp' and value='"+tag+"' }",'id,name,description,appProperties');}
async function createObject(tag,name,blob,description){
 const boundary='techapp_'+crypto.randomUUID(),meta={name,description,parents:[folder],mimeType:'application/octet-stream',appProperties:{techapp:tag}};
 const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n',blob,'\r\n--'+boundary+'--\r\n']);
 const r=await json(UP+'/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});if(!r.id)throw Error('Drive did not confirm creation');return r.id;
}
async function head(){const rows=await list("trashed=false and '"+folder+"' in parents and appProperties has { key='techapp' and value='"+manifestTag+"' }",'id,description');if(!rows.length)return null;const ids=new Set(rows.map(x=>x.id)),parents=new Set();for(const row of rows){const d=JSON.parse(row.description);if(d.parent){if(!ids.has(d.parent))throw Error('Cloud manifest history incomplete.');parents.add(d.parent);}}const h=rows.filter(x=>!parents.has(x.id));if(h.length!==1)throw Error('Concurrent cloud revisions found. No data overwritten.');return h[0].id;}
async function loadManifest(id){const m=await json(DRIVE+'/files/'+encodeURIComponent(id)+'?alt=media');if(m.schema!==1||!Array.isArray(m.rows)||!m.settings||typeof m.settings!=='object')throw Error('Invalid cloud manifest');const seen=new Set();for(const e of m.rows){if(!validPath(e.path)||seen.has(e.path)||!['file','directory'].includes(e.kind)||typeof e.id!=='string'||(e.kind==='file'&&(typeof e.cloudId!=='string'||!/^[a-f0-9]{64}$/.test(e.hash)||!Number.isSafeInteger(e.size)||e.size<0||e.size>MAX)))throw Error('Invalid cloud entry');seen.add(e.path);}return {...m,id};}
function rememberBlob(key,v){if(v.size>CACHE_LIMIT)return;if(cache.has(key)){cacheBytes-=cache.get(key).size;cache.delete(key);}while(cache.size&&(cacheBytes+v.size>CACHE_LIMIT||cache.size>=48)){const first=cache.keys().next().value;cacheBytes-=cache.get(first).size;cache.delete(first);}cache.set(key,v);cacheBytes+=v.size;}
async function fetchBlob(e){
 const key=e.cloudId+'|'+e.hash+'|'+e.size+'|'+(e.type||'');
 if(cache.has(key)){const b=cache.get(key);cache.delete(key);cache.set(key,b);return b;}
 if(!Object.hasOwn(e,'inline')){const saved=await offlineGet(account,'blob:'+key);if(saved instanceof Blob&&saved.size===e.size&&await sha(saved)===e.hash){rememberBlob(key,saved);return saved;}if(offlineReadable())throw Error('This report has not been cached on this device. Open it online first.');}
 if(inflight.has(key))return inflight.get(key);
 const access=token,owner=account;
 const job=(async()=>{const b=Object.hasOwn(e,'inline')?new Blob([Uint8Array.from(atob(e.inline),x=>x.charCodeAt(0))],{type:e.type||''}):await (await api(DRIVE+'/files/'+encodeURIComponent(e.cloudId)+'?alt=media',{},access)).blob();
 if(b.size!==e.size||await sha(b)!==e.hash)throw Error('Cloud file integrity failed: '+e.path);
 const v=new Blob([b],{type:e.type||''});
 if(owner===account&&access===token){rememberBlob(key,v);if(!offlineReadable())await offlinePut(owner,'blob:'+key,v);}
 return v;})();
 inflight.set(key,job);try{return await job;}finally{if(inflight.get(key)===job)inflight.delete(key);}
}
async function commitInitialDrive(parent,rows,settings,verifiedAt=0){assertCloud();const recheckFolder=!folder||Date.now()-folderCheckedAt>60000;const fresh=verifiedAt>0&&Date.now()-verifiedAt<FRESH_HEAD_MS&&!recheckFolder;const [,currentHead]=await Promise.all([recheckFolder?ensureFolder():Promise.resolve(folder),fresh?Promise.resolve(parent):head()]);if(currentHead!==parent)throw Error('Another device saved changes. Reopen and retry.');invalidatePrime();const id=await createObject(manifestTag,'TechApp library commit.json',new Blob([JSON.stringify({schema:1,rows,settings})],{type:'application/json'}),JSON.stringify({parent}));for(let i=0;i<5;i++){const current=await head();if(current===id){state={schema:1,id,rows,settings};lastRead=Date.now();return;}if(current!==parent)break;await new Promise(r=>setTimeout(r,300*(i+1)));}throw Error('New revision could not be verified. Reopen before retrying; originals retained.');}
async function commit(parent,rows,settings){
 assertCloud();await checkLegacyDrive();
 const next=crypto.randomUUID(),request={action:'commit',parent,next,rows,settings};let data;
 try{data=await databaseCall(request);}catch(e){if(!e.network)throw e;data=await databaseCall(request);}
 const confirmed=verifiedDbState(data.state);if(confirmed.id!==next)throw Error('Database commit not confirmed. Reopen before retrying.');
 state=confirmed;lastRead=Date.now();await cacheSnapshot();databaseLabel('Primary database connected · '+state.rows.length+' records');
}
async function uploadPrimary(r){const {blob,inline:oldInline,...meta}=r;if(r.kind==='directory')return meta;if(!(blob instanceof Blob)||blob.size>MAX)throw Error('Missing or oversized file: '+r.path);const hash=await sha(blob);let cloudId,inline;
 if(/^\.fileorg-[^/]+\.json$/i.test(r.name)&&blob.size<=262144&&dbSession){const bytes=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));inline=btoa(raw);cloudId='db_'+crypto.randomUUID();}
 else cloudId=await createObject(blobTag,r.name,blob,JSON.stringify({path:r.path,hash}));
 rememberBlob(cloudId+'|'+hash+'|'+blob.size+'|'+(blob.type||''),blob);await offlinePut(account,'blob:'+cloudId+'|'+hash+'|'+blob.size+'|'+(blob.type||''),blob);return {...meta,cloudId,hash,size:blob.size,type:blob.type,...(inline!==undefined?{inline}:{})};
}
function enqueue(fn){const job=serial.then(fn);serial=job.catch(()=>{});return job;}
async function refreshHead(force=false,allowCache=false){
 assertCloud();await checkLegacyDrive();
 if((allowCache&&Date.now()-lastRead<10000)||(!force&&Date.now()-lastRead<2500))return;
 const data=await databaseCall({action:'read',known:state?.id||''});
 if(data.state)state=verifiedDbState(data.state);
 else if(data.id!==state?.id)throw Error('Database revision not confirmed.');
 lastRead=Date.now();await cacheSnapshot();
}
function request(fn){const r={};queueMicrotask(async()=>{try{r.result=await fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();}});return r;}
function makeStore(map,write){
 const all=()=>[...map.values()],check=()=>{if(!write)throw Error('Read-only cloud transaction');};
 const index=new Map();if(!write)for(const r of map.values()){if(!index.has(r.parent))index.set(r.parent,[]);index.get(r.parent).push(r);}
 const children=p=>write?all().filter(r=>r.parent===p):(index.get(p)||[]);
 return {get:k=>request(async()=>{const r=map.get(k);return r?.kind==='file'&&!(r.blob instanceof Blob)?{...r,blob:await fetchBlob(r)}:r;}),
 getMeta:k=>request(()=>map.get(k)),getAll:()=>request(()=>all()),getAllKeys:range=>request(()=>[...map.keys()].filter(k=>!range||range.includes(k)).sort()),
 put:r=>request(()=>{check();map.set(r.path,r);return r.path;}),add:r=>request(()=>{check();if(map.has(r.path))throw Error('Entry already exists');map.set(r.path,r);return r.path;}),delete:k=>request(()=>{check();map.delete(k);}),
 index:n=>{if(n!=='parent')throw Error('Unknown index');return {getAll:p=>request(()=>children(p)),count:p=>request(()=>children(p).length)};}};
}
// Trash only the exact archived report object, never a manifest or an active library object.
window.techTrashArchivedDriveReport=record=>enqueue(async()=>{
 assertCloud();if(offlineReadable()||!navigator.onLine||record.owner!==account||record.kind!=='trash'||!['ready','staged'].includes(record.state)||!/\.(docx?|pdf)$/i.test(record.name))throw Error('Connect to the original account before removing this report.');
 const access=token,owner=account;await ensureFolder();await refreshHead(true,false);
 if(owner!==account||token!==access||record.owner!==account)throw Error('Google account changed.');
 // Reconcile interrupted archive operations against a fresh cloud manifest, not the local status alone.
 if(record.state==='staged'&&(!record.refId||!record.driveId||!record.driveHash))throw Error('Original deletion was not confirmed and this older copy lacks verified Drive identity.');
 if(state.rows.some(r=>r.kind==='file'&&((record.driveId&&r.cloudId===record.driveId)||(record.refId&&r.id===record.refId))))throw Error('This document is still referenced by an active report. Drive file retained.');
 const hash=await sha(record.blob),rootId=folder;
 if(record.driveHash&&record.driveHash!==hash)throw Error('Recovery copy does not match the original Drive file.');
 const matchesMeta=f=>{let d;try{d=JSON.parse(f.description);}catch{return false;}return f.ownedByMe===true&&f.parents?.includes(rootId)&&f.appProperties?.techapp===blobTag&&f.name===record.name&&d.path===record.path&&d.hash===hash;};
 const fields='id,name,description,appProperties,parents,ownedByMe,trashed';
 let file;
 if(record.driveId){file=await json(query(DRIVE+'/files/'+encodeURIComponent(record.driveId),{fields}),{},access);if(!matchesMeta(file))throw Error('Original Drive file identity could not be verified.');}
 else {
  const candidates=await list("'"+rootId+"' in parents and 'me' in owners and appProperties has { key='techapp' and value='"+blobTag+"' }",fields,access);
  const matches=candidates.filter(matchesMeta);if(matches.length!==1)throw Error('Older recovery copy has no unique verified Drive match. Keep it or manage the original in Google Drive manually.');file=matches[0];
 }
 if(owner!==account||token!==access||record.owner!==account)throw Error('Google account changed.');
 await refreshHead(true,false);
 if(state.rows.some(r=>r.kind==='file'&&(r.cloudId===file.id||r.id===record.refId)))throw Error('This document is still referenced by an active report. Drive file retained.');
 if(owner!==account||token!==access)throw Error('Google account changed.');
 if(!file.trashed){const result=await json(query(DRIVE+'/files/'+encodeURIComponent(file.id),{fields:'id,trashed'}),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({trashed:true})},access);if(result.id!==file.id||result.trashed!==true)throw Error('Drive trash operation was not confirmed. Retry to verify.');}
 return true;
});

// Conservative Drive cleanup: never remove historical baseline objects, active IDs, or different report contents.
function techCleanupCandidate(file,rows,protectedIds,rootId,cutoff,now=Date.now()){
 if(!file||file.trashed!==false||file.ownedByMe!==true||!file.parents?.includes(rootId)||file.appProperties?.techapp!==blobTag||!/[.](docx?|xlsx|pdf)$/i.test(file.name||'')||protectedIds.has(file.id)||rows.some(r=>r.cloudId===file.id))return null;
 const created=Date.parse(file.createdTime),modified=Date.parse(file.modifiedTime);
 if(!Number.isFinite(created)||!Number.isFinite(modified)||created<=cutoff||modified>now-86400000||created>now-86400000)return null;
 let meta;try{meta=JSON.parse(file.description);}catch{return null;}
 if(!validPath(meta?.path)||meta.path.split('/').length!==5||meta.path.split('/').at(-1)!==file.name||!/^([a-f0-9]{64})$/.test(meta.hash||''))return null;
 if(typeof file.size!=='string'||!/^\d+$/.test(file.size))return null;
 const size=Number(file.size);if(!Number.isSafeInteger(size)||size<0)return null;
 if(size===0)return {id:file.id,name:file.name,size,createdTime:file.createdTime,reason:'Empty upload',path:meta.path};
 if(file.sha256Checksum!==meta.hash)return null;
 const active=rows.find(r=>r.kind==='file'&&r.path===meta.path&&r.name===file.name&&r.hash===meta.hash&&r.size===size&&r.cloudId&&!r.cloudId.startsWith('db_'));
 if(!active)return null;
 return {id:file.id,name:file.name,size,createdTime:file.createdTime,reason:'Identical unused copy',path:meta.path,keepId:active.cloudId,hash:meta.hash};
}
const techCleanupFields='id,name,size,sha256Checksum,createdTime,modifiedTime,description,parents,ownedByMe,trashed,appProperties';
async function techCleanupContext(){
 assertCloud();const owner=account,access=token;await ensureFolder();const rootId=folder;
 const check=()=>{if(owner!==account||access!==token||rootId!==folder||!connected())throw Error('Google account changed.');};
 check();await checkLegacyDrive(true);await refreshHead(true,false);check();
 if(!driveBase||!state)throw Error('Verified legacy baseline unavailable; cleanup paused.');
 const manifests=await list("trashed=false and '"+rootId+"' in parents and appProperties has { key='techapp' and value='"+manifestTag+"' }",'id,createdTime,modifiedTime',access);
 check();if(!manifests.some(f=>f.id===driveBase))throw Error('Original Drive history is not verified.');
 const times=manifests.flatMap(f=>[Date.parse(f.createdTime),Date.parse(f.modifiedTime)]);if(!times.length||times.some(t=>!Number.isFinite(t)))throw Error('Legacy history dates unavailable.');
 return {owner,access,rootId,check,cutoff:Math.max(...times)};
}
window.techScanDriveCleanup=protectedList=>enqueue(async()=>{
 const ctx=await techCleanupContext(),protectedIds=new Set(Array.isArray(protectedList)?protectedList:[]);
 const files=await list("trashed=false and 'me' in owners and '"+ctx.rootId+"' in parents and appProperties has { key='techapp' and value='"+blobTag+"' }",techCleanupFields,ctx.access);
 ctx.check();await refreshHead(true,false);ctx.check();
 const candidates=files.map(f=>techCleanupCandidate(f,state.rows,protectedIds,ctx.rootId,ctx.cutoff)).filter(Boolean);
 return {candidates,scanned:files.length,protected:files.length-candidates.length};
});
window.techTrashDriveCleanup=(selected,protectedList)=>enqueue(async()=>{
 if(!Array.isArray(selected)||!selected.length||selected.length>25)throw Error('Select 1 to 25 files per batch.');
 const ctx=await techCleanupContext(),protectedIds=new Set(Array.isArray(protectedList)?protectedList:[]),results=[];
 for(const item of selected){
  ctx.check();try{
   await refreshHead(true,false);ctx.check();
   const f=await json(query(DRIVE+'/files/'+encodeURIComponent(item.id),{fields:techCleanupFields}),{},ctx.access);
   const fresh=techCleanupCandidate(f,state.rows,protectedIds,ctx.rootId,ctx.cutoff);
   if(!fresh||fresh.reason!==item.reason||fresh.path!==item.path||fresh.keepId!==item.keepId||fresh.hash!==item.hash||fresh.size!==item.size)throw Error('File no longer qualifies; retained.');
   if(fresh.keepId){
    const keep=await json(query(DRIVE+'/files/'+encodeURIComponent(fresh.keepId),{fields:techCleanupFields}),{},ctx.access);
    if(keep.trashed!==false||keep.ownedByMe!==true||!keep.parents?.includes(ctx.rootId)||keep.sha256Checksum!==fresh.hash||Number(keep.size)!==fresh.size)throw Error('Active identical copy could not be verified; retained.');
   }
   await refreshHead(true,false);ctx.check();
   const again=techCleanupCandidate(f,state.rows,protectedIds,ctx.rootId,ctx.cutoff);
   if(!again||again.keepId!==fresh.keepId||again.hash!==fresh.hash)throw Error('Library changed; retained.');
   const done=await json(query(DRIVE+'/files/'+encodeURIComponent(f.id),{fields:'id,trashed'}),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({trashed:true})},ctx.access);
   if(done.id!==f.id||done.trashed!==true)throw Error('Drive Trash operation not confirmed.');
   results.push({id:f.id,ok:true});
  }catch(e){results.push({id:item.id,ok:false,error:e.message});}
 }
 return results;
});
window.techCloudSnapshot=()=>{assertReadable();if(!state)throw Error('Cloud library not loaded');return {id:state.id,rows:state.rows};};
window.techCloudMarkRendered=id=>{if(state?.id===id)shownHead=id;};
// Supabase compare-and-swap protects every write; only new document contents go to Drive.
window.techCloudTransaction=(mode,work,fast=false)=>{
 if(mode!=='readwrite')return Promise.resolve().then(()=>{assertReadable();if(!state)throw Error('Cloud library not loaded');if(readRevision!==state.id){readStore=makeStore(new Map(state.rows.map(e=>[e.path,{...e}])),false);readRevision=state.id;}return work(readStore);});
 return enqueue(async()=>{if(offlineReadable())throw Error('Reconnect to edit or delete reports. Existing files are unchanged.');assertCloud();if(!state)throw Error('Cloud library not loaded');
 await Promise.all([refreshHead(true,fast),fast&&Date.now()-folderCheckedAt>60000?ensureFolder():Promise.resolve()]);const old=state,map=new Map(old.rows.map(e=>[e.path,{...e}])),before=new Map(map);
 const store=makeStore(map,true),result=await work(store);if(typeof window.techWeeklyOnWrite==='function')await window.techWeeklyOnWrite(store,[...map.values()].filter(r=>r!==before.get(r.path)),[...before.values()].filter(r=>!map.has(r.path)));const changes=[...map.values()].filter(r=>r!==before.get(r.path)),deleted=[...before.keys()].filter(k=>!map.has(k));
 if(!changes.length&&!deleted.length)return result;
 running=true;try{
 const updated=new Map(old.rows.map(e=>[e.path,e]));for(const k of deleted)updated.delete(k);
 const files=changes.filter(r=>r.kind==='file');for(const r of changes)if(r.kind==='directory')updated.set(r.path,await uploadPrimary(r));
 if(files.some(r=>!/^\.fileorg-[^/]+\.json$/i.test(r.name)||r.blob?.size>262144)&&Date.now()-folderCheckedAt>60000)await ensureFolder();
 for(let i=0;i<files.length;i+=2){const records=await Promise.allSettled(files.slice(i,i+2).map(uploadPrimary));if(records.some(r=>r.status==='rejected'))throw records.find(r=>r.status==='rejected').reason;for(const r of records)updated.set(r.value.path,r.value);}
 await commit(old.id,[...updated.values()],old.settings);status('Supabase save verified · '+state.rows.length+' entries');return result;
 }finally{running=false;}
 });
};
window.techCloudSetting=k=>state?.settings?.[k]??null;
window.techCloudSaveSetting=(k,v)=>enqueue(async()=>{if(!settingKeys.includes(k))throw Error('Unknown cloud setting');await refreshHead(true);const old=state,next={...old.settings};if((old.settings[k]??null)===v)return;if(v===null)delete next[k];else next[k]=v;await commit(old.id,old.rows,next,lastRead);});
async function legacyRows(){const groups=new Map(),deleted=new Set();const rows=await list("trashed=false and '"+folder+"' in parents and (appProperties has { key='techapp' and value='render-record-v1' } or appProperties has { key='techapp' and value='render-setting-v1' } or appProperties has { key='techapp' and value='render-delete-v1' })",'id,description,appProperties');
 for(const f of rows){const d=JSON.parse(f.description);if(!validPath(d.path))throw Error('Invalid legacy path');if(f.appProperties.techapp==='render-delete-v1'){deleted.add(d.path);continue;}if(f.appProperties.path!==await pathHash(d.path))throw Error('Legacy metadata integrity failed');const key=f.appProperties.techapp+'|'+d.path;if(!groups.has(key))groups.set(key,[]);groups.get(key).push({...d,id:f.id});}
 const out=[],settings={};for(const [key,versions] of groups){const path=versions[0].path;if(deleted.has(path))continue;const ids=new Set(versions.map(v=>v.id));if(versions.some(v=>!Array.isArray(v.prev)||v.prev.some(p=>!ids.has(p))))throw Error('Incomplete older revision history: '+path);const parents=new Set(versions.flatMap(v=>v.prev)),leaves=versions.filter(v=>!parents.has(v.id));if(!leaves.length||new Set(leaves.map(v=>v.hash)).size!==1)throw Error('Different older Drive versions: '+path);const e=leaves[0];if(key.startsWith('render-setting-v1|')){if(settingKeys.includes(path)){const b=await fetchBlob({...e,cloudId:e.id});settings[path]=await b.text();}continue;}const i=path.lastIndexOf('/');out.push({path,parent:i<0?'':path.slice(0,i),name:path.slice(i+1),kind:e.kind,id:browserEntryId(),modified:Date.now(),...(e.kind==='file'?{cloudId:e.id,hash:e.hash,size:e.size,type:e.type}:{})});}return {out,settings};
}
async function openCloud(roots){assertCloud();await ensureFolder(roots);resetCache();state=null;const id=await head();if(!id){const {out,settings}=await legacyRows();if(roots?.length&&!out.length&&!Object.keys(settings).length)throw Error('Existing Drive root has no verified history. No empty library created; contact support.');await commitInitialDrive(null,out,settings);}state=await openDatabase();lastRead=Date.now();}
async function importLocal(){if(busy||queue.length||document.querySelector('dialog[open]')){profileMessage('Finish editing before importing existing records.');return;}if(!await window.techConfirm({title:'Import browser records?',message:'Import missing reports and folders from this browser. Existing Drive entries will not be overwritten. Old premade issues will be skipped.',notes:['Previously deleted reports may reappear if they still exist in this browser.'],accept:'Import records',tone:'warning'}))return;setBusy(true);try{await enqueue(async()=>{await refreshHead(true);const old=state,rows=new Map(old.rows.map(r=>[r.path,r]));let added=0,skipped=0;const local=await legacyBrowserTransaction('readonly',s=>idbResult(s.getAll()));for(const r of local.sort((a,b)=>a.path.split('/').length-b.path.split('/').length)){if(rows.has(r.path)||r.path.endsWith('/.fileorg-daily-issues.json')||!validPath(r.path)||(r.parent&&rows.get(r.parent)?.kind!=='directory')||(r.kind==='file'&&!(r.blob instanceof Blob))){skipped++;continue;}rows.set(r.path,await uploadPrimary(r));added++;}const settings={...old.settings};for(const k of settingKeys){const v=localStorage.getItem(k);if(v!==null&&!Object.hasOwn(settings,k))settings[k]=v;}if(added||JSON.stringify(settings)!==JSON.stringify(old.settings))await commit(old.id,[...rows.values()],settings);profileMessage('Imported '+added+' missing entries; '+skipped+' existing or unavailable entries skipped. Local originals retained.');});await refreshLibrary();}catch(e){profileMessage(e.message);}finally{setBusy(false);}}
async function checkCloud(){try{await enqueue(async()=>{await ensureFolder();await refreshHead(true);});profileMessage('v2.82 · '+accountEmail+' · Drive folder '+folder+' · revision '+state.id+' · '+state.rows.length+' entries');}catch(e){profileMessage(e.message);}}
async function refreshView(){if(offlineAccess||navigator.onLine===false||reading||!signedIn||!connected()||busy||running||document.hidden||(window.taLiveWorkspaceCanRefresh?!window.taLiveWorkspaceCanRefresh():document.querySelector('dialog[open]:not(#reportDialog)')))return;reading=true;try{await enqueue(()=>refreshHead());if(state.id!==shownHead&&!busy&&!(window.taLiveWorkspaceCanRefresh?!window.taLiveWorkspaceCanRefresh():document.querySelector('dialog[open]:not(#reportDialog)'))){const id=state.id;setBusy(true);try{await refreshLibrary();shownHead=id;}finally{setBusy(false);}}}catch(e){status('Database check failed: '+e.message);}finally{reading=false;}}
// Installed Android app only: refresh the library without reloading or losing draft forms.
function pullRefreshPageAllowed(allowProfile=false){
 return !!document.querySelector('.page[data-page="saved"]:not([hidden]),.page[data-page="sites"]:not([hidden]),.page[data-page="workspace"]:not([hidden]),.page[data-page="new-report"]:not([hidden])')&&!document.querySelector('dialog[open]')&&(allowProfile||!el('techAccountMenu').open)&&!document.body.classList.contains('ta-locked');
}
function pullRefreshReady(allowProfile=false){return signedIn&&connected()&&!connecting&&!pendingAuth&&!reading&&!busy&&!running&&!nrWorking&&!editorWorking&&!ndPresetWorking&&!wordConfirmPending&&!document.hidden&&pullRefreshPageAllowed(allowProfile);}
function techReleaseVersion(markup){return /<span class="techapp-version">v(\d+(?:\.\d+)+)<\/span>/.exec(markup)?.[1]||'';}
function techReleaseNewer(remote,current){
 if(!/^\d+(?:\.\d+)+$/.test(remote)||!/^\d+(?:\.\d+)+$/.test(current))return false;
 const a=remote.split('.').map(Number),b=current.split('.').map(Number);
 for(let i=0;i<Math.max(a.length,b.length);i++){const delta=(a[i]||0)-(b[i]||0);if(delta)return delta>0;}
 return false;
}
async function checkMobileRelease(){
 const current=(document.querySelector('.techapp-version')?.textContent||'').trim().replace(/^v/,'');
 const url=new URL('/index.html',location.origin);url.searchParams.set('_ta_check',String(Date.now()));
 const response=await fetch(url.href,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Release check failed ('+response.status+').');
 const latest=techReleaseVersion(await response.text());
 if(!latest||!/^\d+(?:\.\d+)+$/.test(current))throw Error('Could not verify the current release.');
 if(techReleaseNewer(current,latest))throw Error('Server is currently serving v'+latest+'; keeping v'+current+'.');return techReleaseNewer(latest,current)?latest:'';
}
// Carry the active page in both the fragment and query, so a shell redirect cannot silently select Home.
function techReleaseNavigation(href,latest,page){
 const next=new URL(href);next.searchParams.delete('_ta_check');next.searchParams.set('_ta_release',latest+'-'+Date.now());
 next.searchParams.set('_ta_page',page);next.hash=page;return next;
}
async function pullRefreshLibrary(progress=()=>{},verifiedRelease,allowProfile=false){
 if(!pullRefreshReady(allowProfile))throw Error('Refresh is unavailable while editing or saving.');
 reading=true;setBusy(true);
 try{
  progress('Checking for updates…');
  let latest='',checkFailed=false;
  try{latest=verifiedRelease===undefined?await checkMobileRelease():verifiedRelease;}catch(e){checkFailed=true;versionState(e.message);}
  if(!signedIn||!connected())throw Error('Reconnect Google to refresh.');
  // Draft persistence is disabled; never reload or refresh form data while Create Report is open.
  if(document.querySelector('.page[data-page="new-report"]:not([hidden])')){
   const message=latest?'Update v'+latest+' available. Finish your report, then pull from another page.':checkFailed?'Update check unavailable. Report preserved.':'Up to date · Report preserved';
   versionState(message);return {updating:false,checkFailed,message};
  }
  if(latest){
   if((!pullRefreshPageAllowed(allowProfile)||!!document.querySelector('.page[data-page="new-report"]:not([hidden])'))||document.hidden||connecting||pendingAuth||running||nrWorking||editorWorking||ndPresetWorking||wordConfirmPending||queue.length)throw Error('Update v'+latest+' available. Finish current work, then pull again.');
   progress('Updating to v'+latest+'…');
   // Persist the still-valid session before navigating; no sign-out or storage reset.
   await saveSession();
   if(!signedIn||!connected()||(!pullRefreshPageAllowed(allowProfile)||!!document.querySelector('.page[data-page="new-report"]:not([hidden])'))||document.hidden||running||nrWorking||editorWorking||ndPresetWorking||wordConfirmPending||queue.length)throw Error('Update paused. Finish current work and pull again.');
   try{const registration=await navigator.serviceWorker?.getRegistration();if(registration)await registration.update();}catch(e){console.warn('Worker update check:',e.message);}
   if(!signedIn||!connected()||(!pullRefreshPageAllowed(allowProfile)||!!document.querySelector('.page[data-page="new-report"]:not([hidden])'))||document.hidden||running||nrWorking||editorWorking||ndPresetWorking||wordConfirmPending||queue.length)throw Error('Update paused. Finish current work and try again.');
   const page=document.querySelector('.page[data-page]:not([hidden])')?.dataset.page;
   if(!['saved','sites','workspace'].includes(page))throw Error('Update paused. Finish your current work and try again.');
   const next=techReleaseNavigation(location.href,latest,page);
   try{sessionStorage.setItem('techapp.expected.release',latest);sessionStorage.setItem('techapp.release.return-page',JSON.stringify({page,release:latest,at:Date.now()}));}catch{}
   location.replace(next.href);
   return {updating:true};
  }
  progress('Refreshing reports…');
  await enqueue(async()=>{assertCloud();await refreshHead(true,false);});
  if(!signedIn||!connected())throw Error('Reconnect Google to refresh.');
  await refreshLibrary();status('Supabase refresh verified · '+state.rows.length+' entries');
  return {updating:false,checkFailed};
 }finally{reading=false;setBusy(false);}
}
function versionState(message){const node=el('taVersionState');if(node)node.textContent=message;}
function pullRefreshDistance(dx,dy){return dy>0&&dy>Math.abs(dx)*1.25?Math.min(140,dy):0;}
function installMobilePullRefresh(){
 if(!mobileAuth)return;
 document.documentElement.classList.add('ta-installed-pull-refresh');
 const indicator=el('taPullRefresh'),label=el('taPullRefreshLabel');
 let gesture=null,refreshing=false,hideTimer=0;
 const reset=()=>{gesture=null;if(!refreshing){indicator.hidden=true;indicator.removeAttribute('data-phase');}};
 const show=(phase,message,amount=0)=>{clearTimeout(hideTimer);indicator.hidden=false;indicator.dataset.phase=phase;indicator.style.setProperty('--ta-pull-offset',Math.min(28,amount/5)+'px');label.textContent=message;};
 const eligibleTarget=target=>{
  if(!(target instanceof Element)||target.closest('input,textarea,select,[contenteditable],#taMobileNav,#techAccountMenu,dialog'))return false;
  for(let node=target;node&&node!==document.body;node=node.parentElement){
   const css=getComputedStyle(node);
   if((/(auto|scroll)/.test(css.overflowY)&&node.scrollHeight>node.clientHeight+2&&node.scrollTop>2)||(/(auto|scroll)/.test(css.overflowX)&&node.scrollWidth>node.clientWidth+2&&Math.abs(node.scrollLeft)>2))return false;
  }
  return (document.scrollingElement?.scrollTop||window.scrollY||0)<=2;
 };
 document.addEventListener('touchstart',e=>{
  if(refreshing||e.touches.length!==1||!pullRefreshReady()||!eligibleTarget(e.target)){reset();return;}
  clearTimeout(hideTimer);indicator.hidden=true;
  const t=e.touches[0];gesture={id:t.identifier,x:t.clientX,y:t.clientY,distance:0,active:false};
 },{passive:true});
 document.addEventListener('touchmove',e=>{
  if(!gesture)return;
  if(e.touches.length!==1||!pullRefreshReady()||(document.scrollingElement?.scrollTop||window.scrollY||0)>2||!eligibleTarget(e.target)){reset();return;}
  const t=e.touches[0];if(t.identifier!==gesture.id){reset();return;}
  const dx=t.clientX-gesture.x,dy=t.clientY-gesture.y;
  if(!gesture.active&&(dy< -8||Math.abs(dx)>15&&Math.abs(dx)>dy)){reset();return;}
  const distance=pullRefreshDistance(dx,dy);
  gesture.distance=distance;
  if(distance<12&&!gesture.active)return;
  gesture.active=true;
  if(e.cancelable)e.preventDefault();
  show(distance>=85?'ready':'pull',distance>=85?'Release to refresh':'Pull down to refresh',distance);
 },{passive:false});
 document.addEventListener('touchend',e=>{
  if(!gesture)return;
  const g=gesture;gesture=null;
  if(g.active&&e.cancelable)e.preventDefault();
  if(!g.active||g.distance<85||!pullRefreshReady()){reset();return;}
  refreshing=true;show('refreshing','Refreshing…',85);
  void pullRefreshLibrary(message=>show('refreshing',message,85)).then(result=>{if(!result.updating)show('done',result.message||(result.checkFailed?'Reports refreshed · Update check unavailable':'Up to date'),60);}).catch(err=>show('error',err.message||'Refresh failed. Try again.',60)).finally(()=>{
   refreshing=false;hideTimer=setTimeout(reset,indicator.dataset.phase==='error'?4000:1000);
  });
 },{passive:false});
 document.addEventListener('touchcancel',reset,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
}
installMobilePullRefresh();

// Release checks are separate from cloud data refresh, and never reload an active form.
let versionChecking=false,lastVersionCheck=0;
const versionButton=el('taVersionRefresh');
async function checkVersionAndOffer(force=false){
 if(versionChecking||!navigator.onLine||document.hidden||(!force&&Date.now()-lastVersionCheck<180000))return;
 if(!force&&!pullRefreshReady())return;
 versionChecking=true;lastVersionCheck=Date.now();if(versionButton)versionButton.disabled=true;versionState('Checking deployed version…');
 try{const latest=await checkMobileRelease();if(!latest){versionState('Up to date · '+(document.querySelector('.techapp-version')?.textContent||'').trim());if(versionButton)versionButton.textContent='Refresh / Check updates';return;}
 versionState('Update v'+latest+' is available.');if(versionButton)versionButton.textContent='Update to v'+latest;
 }catch(e){versionState(e.message||'Update check unavailable.');}finally{versionChecking=false;if(versionButton)versionButton.disabled=false;}
}
if(versionButton)versionButton.onclick=async()=>{
 if(versionChecking)return;
 if(!navigator.onLine){versionState('Offline. Connect to refresh TechApp.');return;}
 versionChecking=true;versionButton.disabled=true;lastVersionCheck=Date.now();
 versionState('Checking deployed version…');
 let navigating=false,latest='';
 try{
  latest=await checkMobileRelease();
  if(!pullRefreshReady(true)||queue.length){
   versionButton.textContent=latest?'Update to v'+latest:'Refresh / Check updates';
   versionState(latest?'Update v'+latest+' available. Finish editing or saving and retry.':'App is up to date. Finish current activity before refreshing reports.');
   return;
  }
  const result=await pullRefreshLibrary(versionState,latest,true);
  navigating=result.updating;
  if(!navigating){
   versionButton.textContent=latest?'Update to v'+latest:'Refresh / Check updates';
   versionState(result.message||'Reports refreshed · latest version verified.');
  }
 }catch(e){versionState(e.message||'Refresh failed. Please retry.');}
 finally{versionChecking=false;versionButton.disabled=false;}
};
try{const expected=sessionStorage.getItem('techapp.expected.release'),current=(document.querySelector('.techapp-version')?.textContent||'').trim().replace(/^v/,'');if(expected){sessionStorage.removeItem('techapp.expected.release');versionState(techReleaseNewer(expected,current)?'Update not loaded yet. Check for updates again.':'App updated to v'+current+'.');}}catch{}
window.addEventListener('focus',()=>void checkVersionAndOffer());
window.addEventListener('online',()=>void checkVersionAndOffer());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkVersionAndOffer();});
setInterval(()=>void checkVersionAndOffer(),180000);

el('taImportLocal').onclick=()=>void importLocal();el('taCheckCloud').onclick=()=>void checkCloud();
setInterval(()=>void refreshView(),10000);window.addEventListener('focus',()=>void refreshView());document.addEventListener('visibilitychange',()=>void refreshView());

// Gmail and Drive share the same short-lived, account-verified access token.
function b64(s){const a=encoder.encode(s);let raw='';for(let i=0;i<a.length;i+=16384)raw+=String.fromCharCode(...a.subarray(i,i+16384));return btoa(raw);}
const wrap=s=>s.match(/.{1,76}/g)?.join('\r\n')||'';
const header=s=>'=?UTF-8?B?'+b64(s)+'?=';
function mime(p){const recipient=v=>{const a=v.split(',').map(x=>x.trim()).filter(Boolean);if(a.some(x=>!/^[^\s@,<>\r\n]+@[^\s@,<>\r\n]+\.[^\s@,<>\r\n]+$/.test(x)))throw Error('Invalid recipient');return a.join(', ');};const to=recipient(p.to),cc=recipient(p.cc);if(!to||/[\r\n]/.test(p.subject))throw Error('Invalid email headers.');const mixed='mix_'+crypto.randomUUID(),related='rel_'+crypto.randomUUID(),part=(b,t)=>'--'+b+'\r\n'+t+'\r\n';let result='To: '+to+'\r\n'+(cc?'Cc: '+cc+'\r\n':'')+'Subject: '+header(p.subject)+'\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="'+mixed+'"\r\n\r\n';const text=(type,s)=>'Content-Type: '+type+'; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n'+wrap(b64(s));if(p.includeSignature){const sig=p.signature;result+=part(mixed,'Content-Type: multipart/related; boundary="'+related+'"\r\n\r\n'+part(related,text('text/html','<html><body><div>'+esEscape(p.body).replace(/\r\n|\r|\n/g,'<br>')+'</div><br>'+esRender(sig,sig.photo?'cid:techapp_photo':'',sig.logo?'cid:techapp_logo':'')+'</body></html>')));for(const k of ['photo','logo'])if(sig[k]){const m=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(sig[k]);if(!m)throw Error('Invalid signature image');result+=part(related,'Content-Type: image/'+m[1]+'\r\nContent-ID: <techapp_'+k+'>\r\nContent-Disposition: inline\r\nContent-Transfer-Encoding: base64\r\n\r\n'+wrap(m[2]));}result+='--'+related+'--\r\n';}else result+=part(mixed,text('text/plain',p.body));for(const f of p.attachments){if(!/\.(docx?|pdf|xlsx)$/i.test(f.name)||/[\x00-\x1f/\\]/.test(f.name)||! /^[A-Za-z0-9+/]+=*$/.test(f.data))throw Error('Invalid attachment');const type=/\.xlsx$/i.test(f.name)?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':/\.pdf$/i.test(f.name)?'application/pdf':/\.docx$/i.test(f.name)?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/msword';result+=part(mixed,'Content-Type: '+type+'\r\nContent-Disposition: attachment; filename*=UTF-8\'\''+encodeURIComponent(f.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))+'\r\nContent-Transfer-Encoding: base64\r\n\r\n'+wrap(f.data));}return b64(result+'--'+mixed+'--\r\n').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
window.renderMailAvailable=()=>signedIn&&connected()&&!offlineAccess&&navigator.onLine!==false;
window.renderSendMail=async p=>{if(!window.renderMailAvailable())throw Error('Reconnect Google using your account menu.');const r=await json('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raw:mime(p)})});if(!r.id)throw Error('Gmail did not return a message ID');return {ok:true,version:'2.13',signatureIncluded:p.includeSignature,attachmentCount:p.attachments.length};};
el('taSignIn').onclick=connect;el('renderConnect').onclick=connect;
document.addEventListener('pointerdown',e=>{const menu=el('techAccountMenu');if(menu.open&&!menu.contains(e.target))menu.open=false;});document.addEventListener('keydown',e=>{const menu=el('techAccountMenu');if(e.key==='Escape'&&menu.open&&!document.querySelector('dialog[open]')){menu.open=false;menu.querySelector('summary').focus();}});
el('renderDisconnect').onclick=async()=>{if(running||connecting||pendingAuth||busy||queue.length||document.querySelector('dialog[open]')){status('Finish the current transfer or report before signing out.');profileMessage('Finish the current transfer or report before signing out.');return;}if(!await window.techConfirm({title:'Sign out of TechApp?',message:'Your Supabase records, Drive documents and existing browser originals will be retained.',accept:'Sign out'}))return;enabled=false;signedIn=false;try{localStorage.removeItem(mobileAuth?MOBILE_HINT:'techapp.web.auth.hint.v1');}catch{}loseConnection();resetCache();state=null;folder='';document.querySelector('.layout').inert=true;document.body.classList.add('ta-locked');location.reload();};
function checkAuthorization(){if(offlineAccess&&!offlineLeaseValid()){clearAuthMemory();signedIn=false;document.querySelector('.layout').inert=true;document.body.classList.add('ta-locked');restoreScreen('retry','Your seven-day offline session expired. Reconnect Google to continue.');return;}if(enabled&&!connected()&&!offlineAccess){if(offlineLeaseValid()&&state&&signedIn){offlineAccess=true;token='';expires=0;scopes=new Set();clearDatabase();updateAccount();status('Offline session active. Reconnect Google to resume cloud access.');}else{loseConnection();status('Google authorization expired. Reconnect to access the shared library and send email.');}}}
setInterval(checkAuthorization,30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkAuthorization();});
window.addEventListener('offline',()=>{checkAuthorization();updateAccount();});window.addEventListener('online',()=>{updateAccount();if(offlineAccess){void resumeOffline();}else if(!signedIn&&!connecting&&document.body.dataset.taAuthView==='retry')void restore();});
async function resumeOffline(){if(!offlineAccess||connecting||busy||document.querySelector('dialog[open]')||!navigator.onLine)return;if(!offlineLeaseValid()){checkAuthorization();return;}connecting=true;try{const a=await readSession();if(!a){updateAccount();status('Reconnect Google to upload pending reports. Offline access remains available.');return;}await acceptSession(a,true);offlineAccess=false;updateAccount();}catch(e){if(retryableAuthError(e)&&await openOffline())return;clearAuthMemory();signedIn=false;document.querySelector('.layout').inert=true;document.body.classList.add('ta-locked');restoreScreen('retry','Reconnect Google to resume synchronization.');status(e.message);}finally{connecting=false;}}
setInterval(()=>{if(offlineAccess&&navigator.onLine&&connected())void resumeOffline();},10000);
// Retain local deletion markers for compatibility with earlier libraries. Never process them in Drive.
window.addEventListener('techapp-library-write',e=>{if(e.detail?.source==='cloud')return;try{const owner=localStorage.getItem('techapp.render.account');if(owner)for(const path of e.detail?.deletedPaths||[])localStorage.setItem('techapp.render.deleted.'+owner+'.'+encodeURIComponent(path),'1');}catch{}});
try{localStorage.removeItem('techapp.web.remember.v1');}catch{}
el('taRestoreRetry').onclick=()=>void restore();
el('taRestoreSignIn').onclick=()=>{clearSession();restoreScreen('login');status('Continue with your Google account.');};
window.addEventListener('storage',e=>{if(e.key===sessionEpochKey()&&e.oldValue&&e.newValue!==e.oldValue){stopRestoreTimer();clearAuthMemory();signedIn=false;try{sessionStorage.removeItem(SESSION_KEY);}catch{}document.querySelector('.layout').inert=true;document.body.classList.add('ta-locked');restoreScreen('login');status('Your session changed in another tab. Continue with Google.');}});
if(!configured()){restoreScreen('login');status('Configure Google OAuth in config.js before signing in.');}else void restore();
})();
