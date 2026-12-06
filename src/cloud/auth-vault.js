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