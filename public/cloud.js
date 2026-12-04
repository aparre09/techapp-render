/* TechApp v2.34 Shared Deletion and Faster Sync: shared Drive library, immediate sync triggers, non-destructive revisions. */
(() => {
'use strict';
const DRIVE='https://www.googleapis.com/drive/v3', UP='https://www.googleapis.com/upload/drive/v3', SCOPE='https://www.googleapis.com/auth/drive.file', MAIL='https://www.googleapis.com/auth/gmail.send';
const clientId=()=>window.TECHAPP_CONFIG?.googleClientId||'';
const SESSION_KEY='techapp.render.session.v227', REQUIRED=SCOPE+' '+MAIL;
let token='', expires=0, scopes=new Set(), account='', folder='', running=false, pendingAuth=false, enabled=false, redraw=false;
const memo=new Map(), pathMemo=new Map(), encoder=new TextEncoder(), MAX=18*1024*1024;
const el=id=>document.getElementById(id), status=s=>{el('renderCloudStatus').textContent=s;el('renderCloudStatus').dataset.state=/paused:|error|conflict|expired|failed|reconnect|unavailable|skipped|could not/i.test(s)?'error':/^Drive up to date|^Drive checked/.test(s)?'ok':'working';if(document.body.classList.contains('ta-locked'))el('taLoginStatus').textContent=s;};
let signedIn=false, connecting=false, accountEmail='';
function updateAccount(){const ok=connected();el('taConnectionDot').classList.toggle('is-connected',ok);el('taConnectionDot').title=ok?'Drive and Gmail connected':'Google connection needs attention';for(const id of ['taDriveState','taMailState']){const e=el(id);e.textContent=ok?'Connected to your account':'Reconnect Google';e.dataset.connected=String(ok);}el('taRestoreMissing').disabled=!ok;el('renderConnect').hidden=ok;el('renderSync').disabled=!ok;}
function paintGoogleProfile(u){const email=typeof u.emailAddress==='string'?u.emailAddress:'',name=typeof u.displayName==='string'?u.displayName.trim():'';el('taAccountLabel').textContent='Profile';el('taAccountLabel').title=email||'Google account';el('taProfileName').textContent=name||'My profile';el('taProfileEmail').textContent=email||'Email not provided by Google';el('taProfileInitial').textContent=el('taProfileLargeInitial').textContent=((name||email).trim()[0]||'G').toUpperCase();let photo='';try{const url=new URL(u.photoLink);if(url.protocol==='https:'&&(url.hostname==='googleusercontent.com'||url.hostname.endsWith('.googleusercontent.com')))photo=url.href;}catch{}for(const id of ['taProfilePhoto','taProfileLargePhoto']){const img=el(id);img.hidden=true;img.removeAttribute('src');img.onload=()=>{img.hidden=false;};img.onerror=()=>{img.hidden=true;};if(photo)img.src=photo;}}
function unlock(u){signedIn=true;accountEmail=u.emailAddress||'Google account';paintGoogleProfile(u);document.querySelector('.layout').inert=false;document.body.classList.remove('ta-locked');el('techAccountMenu').open=false;updateAccount();}
function clearSession(){try{sessionStorage.removeItem(SESSION_KEY);}catch{}}
function loseConnection(){token='';expires=0;scopes=new Set();enabled=false;clearSession();updateAccount();}
function saveSession(){try{sessionStorage.setItem(SESSION_KEY,JSON.stringify({client:clientId(),token,expires,scopes:[...scopes],account}));return true;}catch{return false;}}
function readSession(){try{const s=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');if(s&&s.client===clientId()&&typeof s.token==='string'&&s.token&&Number.isFinite(s.expires)&&s.expires>Date.now()+60000&&Array.isArray(s.scopes)&&s.scopes.includes(SCOPE)&&s.scopes.includes(MAIL)&&s.account&&localStorage.getItem('techapp.render.account')===s.account)return s;}catch{}clearSession();return null;}
function authButtons(disabled){el('taSignIn').disabled=disabled;el('renderConnect').disabled=disabled;}
function profileMessage(message=''){const m=el('taProfileActionMessage');m.textContent=message;m.hidden=!message;}
function configured(){return /\.apps\.googleusercontent\.com$/.test(clientId())&&!clientId().startsWith('YOUR_');}
function connected(){return !!token&&Date.now()<expires-60000&&scopes.has(SCOPE)&&scopes.has(MAIL);}
function auth(scope){return new Promise((resolve,reject)=>{
 if(!configured())return reject(Error('Set your Google OAuth client ID in config.js first.'));
 if(!window.google?.accounts?.oauth2)return reject(Error('Google identity library not loaded. Check your connection.'));
 if(pendingAuth)return reject(Error('Google authorization is already open.'));
 pendingAuth=true;let settled=false;const finish=(err,r)=>{if(settled)return;settled=true;pendingAuth=false;err?reject(err):resolve(r);};
 try{google.accounts.oauth2.initTokenClient({client_id:clientId(),scope,include_granted_scopes:true,callback:r=>{if(r.error||!r.access_token)return finish(Error(r.error_description||r.error||'No access token'));finish(null,r);},error_callback:e=>finish(Error(e.type||'Google popup closed'))}).requestAccessToken(accountEmail&&accountEmail.includes('@')?{prompt:'',hint:accountEmail}:{prompt:'select_account'});}catch(e){finish(e);}
});}
async function api(url,opts={},access=token){if(!access)throw Error('Connect Google Drive first.');const abort=new AbortController(),t=setTimeout(()=>abort.abort(),45000);try{const r=await fetch(url,{...opts,signal:abort.signal,headers:{Authorization:'Bearer '+access,...opts.headers}});if(!r.ok){if(r.status===401&&access===token){loseConnection();status('Google authorization expired or was revoked. Reconnect Google.');}const msg=await r.text();throw Error('Google API '+r.status+': '+msg.slice(0,250));}return r;}finally{clearTimeout(t);}}
const json=async(...args)=>(await api(...args)).json();
function query(base,params){return base+'?'+new URLSearchParams(params);}
async function list(q,fields){let out=[],pageToken;do{const r=await json(query(DRIVE+'/files',{q,fields:'nextPageToken,incompleteSearch,files('+fields+')',spaces:'drive',corpora:'user',pageSize:'1000',...(pageToken?{pageToken}:{})}));if(r.incompleteSearch)throw Error('Google Drive returned an incomplete file list. Retry.');out.push(...(r.files||[]));pageToken=r.nextPageToken;}while(pageToken);return out;}
async function identity(access){const r=await json(query(DRIVE+'/about',{fields:'user(permissionId,emailAddress,displayName,photoLink)'}),{},access);if(!r.user?.permissionId)throw Error('Could not verify Drive account.');return r.user;}
async function acceptSession(a,restoring=false){
 const granted=new Set(Array.isArray(a.scopes)?a.scopes:String(a.scope||'').split(/\s+/));
 if(!granted.has(SCOPE)||!granted.has(MAIL))throw Error('Allow both Google Drive and Gmail permissions to continue.');
 const end=restoring?a.expires:Date.now()+Number(a.expires_in||3600)*1000;
 const access=restoring?a.token:a.access_token;
 if(!access||!Number.isFinite(end)||end<=Date.now()+60000)throw Error('Google authorization has expired. Continue with Google again.');
 const u=await identity(access),bound=localStorage.getItem('techapp.render.account');
 if((bound&&bound!==u.permissionId)||(restoring&&a.account!==u.permissionId))throw Error('This browser library is bound to another Google account. Use a separate browser profile.');
 if(!bound&&!confirm('Connect this local library to '+(u.emailAddress||'this Google account')+'? Only app-authorized Drive files are accessible.'))throw Error('Connection cancelled.');
 if(end<=Date.now()+60000)throw Error('Google authorization has expired. Try again.');
 localStorage.setItem('techapp.render.account',u.permissionId);token=access;expires=end;scopes=granted;account=u.permissionId;folder='';enabled=true;
 const saved=saveSession();unlock(u);status('Drive and Gmail connected'+(saved?'':' · session storage unavailable; refresh may require login'));
 if(!sites.length){el('taEmptyLibraryHint').textContent='Looking for your saved reports in Google Drive…';el('taEmptySync').hidden=false;}requestSync(0);
}
async function connect(){if(running||connecting){if(signedIn)profileMessage('A Google connection or sync is already in progress. Try again when it finishes.');return;}connecting=true;authButtons(true);profileMessage();try{status('Connecting Google Drive and Gmail…');const a=await auth(REQUIRED);await acceptSession(a);}catch(e){status(e.message);if(signedIn)profileMessage(e.message);}finally{connecting=false;authButtons(false);updateAccount();}}
async function restore(){const a=readSession();if(!a){updateAccount();return;}connecting=true;authButtons(true);status('Restoring your Google session…');try{await acceptSession(a,true);}catch(e){clearSession();status('Session could not be restored. Continue with Google. '+e.message);}finally{connecting=false;authButtons(false);updateAccount();}}
async function sha(blob){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');}
async function pathHash(path){if(!pathMemo.has(path))pathMemo.set(path,await sha(new Blob([path])));return pathMemo.get(path);}
function validPath(path){return typeof path==='string'&&path.length>0&&path.length<=1200&&path.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\\x00-\x1f]/.test(x));}
function stamp(r){return r?JSON.stringify([r.id,r.modified,r.kind,r.blob?.size,r.blob?.type]):'';}
async function fingerprint(r){if(!r)return null;if(r.kind==='directory')return 'directory';if(!(r.blob instanceof Blob))throw Error('Missing local contents: '+r.path);const k=stamp(r),m=memo.get(r.path);if(m?.k===k)return m.hash;const hash=await sha(r.blob);memo.set(r.path,{k,hash});return hash;}
const readAll=()=>browserTransaction('readonly',s=>idbResult(s.getAll()));
const baseKey=()=> 'techapp.render.base.'+account;
// Non-report cleanup and site removal remain local-only. Explicit markers distinguish
// a deliberate local removal from an incomplete or cleared local cache.
function deletionKey(path){return 'techapp.render.deleted.'+account+'.'+encodeURIComponent(path);}
function markLocalDeletion(path){if(account)localStorage.setItem(deletionKey(path),'1');}
function clearLocalDeletion(path){if(account)localStorage.removeItem(deletionKey(path));}
function suppressedByLocalDeletion(path,local){
 let prefix='';for(const part of path.split('/')){prefix=prefix?prefix+'/'+part:part;if(!local.has(prefix)&&localStorage.getItem(deletionKey(prefix))==='1')return true;}return false;
}
function clearRestoredDeletion(path){let prefix='';for(const part of path.split('/')){prefix=prefix?prefix+'/'+part:part;clearLocalDeletion(prefix);}}
function loadBase(){try{return Object.assign(Object.create(null),JSON.parse(localStorage.getItem(baseKey())||'{}'));}catch{throw Error('Cloud revision state is invalid.');}}
function saveBase(b){localStorage.setItem(baseKey(),JSON.stringify(b));}
const ROOT_MARK='render-root-v1', RECORD_MARK='render-record-v1', SETTING_MARK='render-setting-v1', DELETE_MARK='render-delete-v1';
const SETTING_KEYS=['techapp.defaultEmailMessage.v1','techapp.email.signature.v1','techapp.email.recipients.v2'];
const settingBaseKey=()=> 'techapp.render.settings.base.'+account;
function readSettingBase(){return Object.assign(Object.create(null),JSON.parse(localStorage.getItem(settingBaseKey())||'{}'));}
function saveSettingBase(b){localStorage.setItem(settingBaseKey(),JSON.stringify(b));}
async function roots(){
 const rows=await list("trashed=false and mimeType='application/vnd.google-apps.folder' and appProperties has { key='techapp' and value='"+ROOT_MARK+"' }",'id');
 if(!rows.length){const r=await json(DRIVE+'/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'TechApp Render Library',mimeType:'application/vnd.google-apps.folder',appProperties:{techapp:ROOT_MARK}})});if(!r.id)throw Error('Drive did not return a folder ID.');rows.push(r);}
 const ids=[...new Set(rows.map(r=>r.id))].sort();folder=ids[0];const link=el('taDriveFolderLink');link.href='https://drive.google.com/drive/folders/'+encodeURIComponent(folder);link.hidden=false;return ids;
}
async function ensureFolder(){if(folder)return folder;await roots();return folder;}
async function inventory(){
 const parents=await roots(),groups=new Map(),settings=new Map(),deletions=new Map(),issues=[];
 const rows=await list("trashed=false and 'me' in owners and (appProperties has { key='techapp' and value='"+RECORD_MARK+"' } or appProperties has { key='techapp' and value='"+SETTING_MARK+"' } or appProperties has { key='techapp' and value='"+DELETE_MARK+"' })",'id,name,description,appProperties,size');
 for(const f of rows){try{
 let d=JSON.parse(f.description);const setting=f.appProperties?.techapp===SETTING_MARK;if(f.appProperties?.techapp===DELETE_MARK){if(!validPath(d.path)||!validDigest(d.hash)||typeof d.requestId!=='string'||!Array.isArray(d.targets)||d.targets.some(t=>typeof t.id!=='string'||!validDigest(t.hash))||f.appProperties?.path!==await pathHash(d.path))throw Error('Invalid deletion marker');const marker={...d,id:f.id};if(!deletions.has(d.path))deletions.set(d.path,[]);deletions.get(d.path).push(marker);continue;}
 if(!validPath(d.path)||!['file','directory'].includes(d.kind)||typeof d.hash!=='string'||(d.kind==='directory'?d.hash!=='directory':!/^[a-f0-9]{64}$/.test(d.hash))||!Array.isArray(d.prev)||d.prev.some(x=>typeof x!=='string')||!Number.isSafeInteger(d.size)||d.size<0||d.size>MAX||typeof d.type!=='string'||(d.kind==='directory'&&d.size!==0))throw Error('Invalid cloud record');
 if(setting&&(!SETTING_KEYS.includes(d.path)||d.kind!=='file'||d.size>1000000))throw Error('Invalid cloud setting');
 if(f.appProperties?.path!==await pathHash(d.path))throw Error('Cloud path integrity check failed');
 const map=setting?settings:groups,e={...d,id:f.id};if(!map.has(e.path))map.set(e.path,[]);if(!map.get(e.path).some(x=>x.id===e.id))map.get(e.path).push(e);
 }catch(e){issues.push(f.name||f.id);}}
 return {groups,settings,deletions,issues,rootCount:parents.length};
}
function leaf(rows){const ids=new Set(rows.map(e=>e.id));for(const e of rows)if(e.prev.some(p=>!ids.has(p)))throw Error('Cloud revision history incomplete: '+e.path);const superseded=new Set(rows.flatMap(e=>e.prev));const leaves=rows.filter(e=>!superseded.has(e.id));if(!leaves.length)throw Error('Invalid revision history');if(new Set(leaves.map(e=>e.hash)).size!==1)return null;return {...leaves.sort((a,b)=>a.id.localeCompare(b.id))[0],parents:leaves.map(e=>e.id)};}
async function upload(r,hash,prev,marker=RECORD_MARK){const b=r.kind==='file'?r.blob:new Blob([]);if(b.size>MAX)throw Error('File exceeds this trial’s 18 MB per-file limit: '+r.path);const meta={name:r.name||r.path.split('/').at(-1),parents:[await ensureFolder()],mimeType:'application/octet-stream',description:JSON.stringify({path:r.path,kind:r.kind,hash,prev:prev||[],size:b.size,type:b.type||''}),appProperties:{techapp:marker,path:await pathHash(r.path)}};const boundary='techapp_'+crypto.randomUUID();const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n',b,'\r\n--'+boundary+'--\r\n']);const res=await json(UP+'/files?uploadType=multipart&fields=id',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});return {id:res.id,hash};}

const validDigest=h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h);
let reservedDeletedNames=new Set();
window.techappDeletedNameReserved=(dir,base)=>['.doc','.docx','.pdf'].some(ext=>reservedDeletedNames.has(((dir?dir+'/':'')+base+ext).toLowerCase()));
async function deletionJournal(mode,work){
 const db=await browserLibraryDB(),tx=db.transaction('cloudDeletes',mode),s=tx.objectStore('cloudDeletes');
 const finished=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Deletion journal cancelled'));tx.onerror=()=>reject(tx.error||Error('Deletion journal error'));});finished.catch(()=>{});
 try{const v=await work(s);await finished;return v;}catch(e){try{tx.abort();}catch{}await finished.catch(()=>{});throw e;}
}
const queuedDeletes=()=>deletionJournal('readonly',s=>idbResult(s.getAll()));
async function finishDelete(q){await deletionJournal('readwrite',async s=>{const current=await idbResult(s.get(q.path));if(current?.requestId===q.requestId)await idbResult(s.delete(q.path));});}
function coveredBy(markers,record){return markers.some(m=>m.targets.some(t=>t.id===record.id&&t.hash===record.hash));}
function deletionHashes(markers){return new Set(markers.flatMap(m=>[m.hash,...m.targets.map(t=>t.hash)]));}
function deletionPlan(q,records,hash){
 if(!validDigest(hash))throw Error('Cannot verify the selected file for deletion.');
 const remote=records.length?leaf(records):null;
 if(records.length&&(!remote||remote.kind!=='file'||(remote.hash!==hash&&remote.hash!==q.baseHash)))throw Error('A different cloud version exists; no cloud copies were deleted.');
 if(records.some(r=>r.kind!=='file'||!validDigest(r.hash)))throw Error('Unexpected non-file revision; not deleted.');
 return {path:q.path,hash,requestId:q.requestId,targets:records.map(r=>({id:r.id,hash:r.hash}))};
}
async function publishDeletion(plan){
 const res=await json(DRIVE+'/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'TechApp deletion '+plan.requestId,parents:[await ensureFolder()],mimeType:'application/octet-stream',description:JSON.stringify(plan),appProperties:{techapp:DELETE_MARK,path:await pathHash(plan.path)}})});
 if(!res.id)throw Error('Drive did not confirm deletion marker');return {...plan,id:res.id};
}
async function trashVerified(record,path,markers){
 if(record.kind!=='file'||!coveredBy(markers,record))throw Error('Deletion does not cover this revision');
 const info=await json(DRIVE+'/files/'+encodeURIComponent(record.id)+'?fields=id,trashed,description,appProperties');
 if(info.trashed)return;
 let metadata;try{metadata=JSON.parse(info.description);}catch{throw Error('Invalid revision metadata');}
 if(info.appProperties?.techapp!==RECORD_MARK||metadata.path!==path||metadata.kind!=='file'||metadata.hash!==record.hash||info.appProperties?.path!==await pathHash(path))throw Error('Drive revision changed; not trashed');
 const result=await json(DRIVE+'/files/'+encodeURIComponent(record.id)+'?fields=id,trashed',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({trashed:true})});
 if(result.trashed!==true)throw Error('Drive has not confirmed Trash');
}
async function restoreRejectedDelete(q){
 await browserTransaction('readwrite',async s=>{const current=await idbResult(s.get(q.path));if(current)throw Error('A new local file uses the same name; original is retained in deletion queue.');
 await idbResult(s.put(q.record));const journal=s.transaction.objectStore('cloudDeletes');const pending=await idbResult(journal.get(q.path));if(pending?.requestId===q.requestId)await idbResult(journal.delete(q.path));},'cloud');clearLocalDeletion(q.path);redraw=true;
}
async function applyCloudRemoval(path,r,markers,records){
 if(!r)return false;
 if(records.some(x=>!coveredBy(markers,x)))throw Error('Different cloud revision preserved: '+path);
 if(r.kind!=='file')throw Error('Local folder conflicts with deleted report: '+path);
 const hash=r.blob instanceof Blob?await fingerprint(r):r.cloudHash;
 if(!deletionHashes(markers).has(hash))throw Error('Different local revision preserved: '+path);
 if(!idle())throw Error('Workspace in use; deletion will retry.');
 await browserTransaction('readwrite',async s=>{const current=await idbResult(s.get(path));if(stamp(current)!==stamp(r))throw Error('Local file changed; deletion will retry.');await idbResult(s.delete(path));},'cloud');
 redraw=true;return true;
}
async function processDeletes(groups,deletions,errors){
 const journal=(await queuedDeletes()).filter(q=>q.owner===account),pending=new Set(journal.map(q=>q.path));
 let removed=0,trashed=0;
 for(const q of journal){
 if(!idle())break;
 try{
 const current=await browserTransaction('readonly',s=>idbResult(s.get(q.path)));
 if(current)throw Error('A new local copy uses this name. Original deletion is paused.');
 let markers=deletions.get(q.path)||[];
 if(!markers.some(m=>m.requestId===q.requestId)){
 const hash=q.record.blob instanceof Blob?await fingerprint(q.record):q.record.cloudHash||q.baseHash;
 let plan;try{plan=deletionPlan(q,groups.get(q.path)||[],hash);}catch(e){await restoreRejectedDelete(q);pending.delete(q.path);errors.push(q.path+': '+e.message+' Local copy restored.');continue;}
 const marker=await publishDeletion(plan);markers=[...markers,marker];deletions.set(q.path,markers);
 }
 }catch(e){if(fatal(e))throw e;errors.push(q.path+': '+e.message);}
 }
 reservedDeletedNames=new Set([...deletions.keys(),...pending].map(p=>p.toLowerCase()));
 for(const [path,markers] of deletions){
 if(!idle())break;
 const records=groups.get(path)||[],remaining=[];
 for(const r of records){if(!coveredBy(markers,r)){remaining.push(r);continue;}try{await trashVerified(r,path,markers);trashed++;}catch(e){remaining.push(r);if(fatal(e))throw e;errors.push(path+': '+e.message);}}
 if(remaining.length)groups.set(path,remaining);else groups.delete(path);
 try{
 const current=await browserTransaction('readonly',s=>idbResult(s.get(path)));
 if(await applyCloudRemoval(path,current,markers,remaining))removed++;
 const q=journal.find(q=>q.path===path);
 if(q&&markers.some(m=>m.requestId===q.requestId)&&!remaining.some(r=>coveredBy(markers,r))&&!current){await finishDelete(q);pending.delete(path);}
 }catch(e){if(fatal(e))throw e;errors.push(e.message);}
 }
 el('taDeletionStatus').textContent=pending.size?pending.size+' file deletion(s) pending or paused.':'No pending deletions.';
 return {pending,removed,trashed};
}
async function pull(e,old,allowMissingParents=false){let blob;if(e.kind==='file'){blob=await (await api(DRIVE+'/files/'+encodeURIComponent(e.id)+'?alt=media')).blob();if(blob.size!==e.size||await sha(blob)!==e.hash)throw Error('Cloud file failed integrity verification: '+e.path);blob=new Blob([blob],{type:e.type});}if(!idle())throw Error('Workspace in use; retry when idle.');const i=e.path.lastIndexOf('/'),parent=i<0?'':e.path.slice(0,i),name=e.path.slice(i+1);await browserTransaction('readwrite',async s=>{const current=await idbResult(s.get(e.path));if(stamp(current)!==stamp(old))throw Error('Local file changed during transfer: '+e.path);if(parent){let path='';for(const part of parent.split('/')){const prev=path;path=prev?prev+'/'+part:part;const p=await idbResult(s.get(path));if(!p&&allowMissingParents){await idbResult(s.put({path,parent:prev,name:part,kind:'directory',id:browserEntryId(),modified:Date.now()}));}else if(p?.kind!=='directory')throw Error('Missing parent folder: '+path+' (use Restore missing cloud files)');}}if(current&&current.kind!==e.kind)throw Error('File/folder conflict: '+e.path);const r={path:e.path,parent,name,kind:e.kind,id:current?.id||browserEntryId(),modified:Math.max(Date.now(),(current?.modified||0)+1),...(e.kind==='file'?{blob}:{})};await idbResult(s.put(r));},'cloud');redraw=true;}
function idle(){return signedIn&&!!root&&!busy&&!queue.length&&!nrWorking&&!document.querySelector('dialog[open]:not(#reportDialog)');}
let syncTimer=null, syncDue=0, cloudWrite=false, rerun=false, recoverRequested=false, pendingLocalChanges=false, localChangeEpoch=0, retryAfter=0;
function requestSync(delay=300){
 if(!enabled||!connected())return;
 if(running){rerun=true;return;}
 delay=Math.max(delay,retryAfter-Date.now(),0);const due=Date.now()+delay;if(syncTimer!==null&&syncDue<=due)return;clearTimeout(syncTimer);syncDue=due;syncTimer=setTimeout(()=>{syncTimer=null;syncDue=0;void sync();},delay);
}
function noteLocalChange(){pendingLocalChanges=true;localChangeEpoch++;requestSync(150);}
function fatal(e){return !connected()||/Google API (401|429|5\d\d)|aborted|network|Failed to fetch|Load failed/i.test(e.message||'');}
async function settingSync(groups,issues){
 const base=readSettingBase();let changed=0;
 for(const key of SETTING_KEYS){if(!idle())break;
 try{
 const old=localStorage.getItem(key),records=groups.get(key)||[],remote=records.length?leaf(records):null,prior=Object.hasOwn(base,key)?base[key]:null;
 if(records.length&&!remote){issues.push(key+' (different cloud versions)');continue;}
 const blob=old===null?null:new Blob([old],{type:'text/plain'});if(blob&&blob.size>1000000){issues.push(key+' (setting too large)');continue;}
 const h=blob?await sha(blob):null;
 if(h&&remote?.hash===h){base[key]={hash:h,id:remote.id};continue;}
 if(!remote&&prior){issues.push(key+' (missing cloud setting)');continue;}
 if(!remote&&!blob)continue;
 if(blob&&(!remote||(prior&&remote.hash===prior.hash&&h!==prior.hash))){
 const r={path:key,name:key,kind:'file',blob};base[key]=await upload(r,h,remote?.parents||[],SETTING_MARK);saveSettingBase(base);changed++;continue;
 }
 if(remote&&((!blob&&!prior)||(prior&&h===prior.hash&&remote.hash!==prior.hash))){
 const data=await (await api(DRIVE+'/files/'+encodeURIComponent(remote.id)+'?alt=media')).blob();
 if(data.size!==remote.size||await sha(data)!==remote.hash)throw Error('Setting failed integrity check');
 const value=await data.text();if(!idle()||localStorage.getItem(key)!==old)continue;
 localStorage.setItem(key,value);base[key]={hash:remote.hash,id:remote.id};saveSettingBase(base);changed++;continue;
 }
 // A deliberate local clear is not automatically undone; conflicting edits are never overwritten.
 if(blob||remote?.hash!==prior?.hash)issues.push(key+' (setting conflict)');
 }catch(e){if(fatal(e))throw e;issues.push(key+': '+e.message);}
 }
 saveSettingBase(base);return changed;
}
async function sync(manual=false){
 if(running){if(manual)status('Drive check already in progress…');return;}
 if(!enabled||!connected()){if(manual)status('Reconnect Google to synchronize.');return;}
 if(!root&&!busy){status('Opening browser library…');await restoreStorage();if(!root){status(browserInitError||'Browser storage unavailable. Open TechApp in normal Chrome.');return;}}
 if(!idle()){
 if(manual)status(!root?'Opening local library · sync queued':queue.length?'Finish or clear the unsaved upload queue · sync queued':'Finish editing · sync queued');
 requestSync(2000);return;
 }
 running=true;clearTimeout(syncTimer);syncTimer=null;syncDue=0;
 const run=async()=>{
 const startEpoch=localChangeEpoch;
 let pushed=0,pulled=0,conflicts=[],skipped=0,errors=[],settingChanges=0,finished=true,lastRefresh=Date.now();const recovery=recoverRequested;recoverRequested=false;
 try{
 status(recovery?'Finding missing cloud files…':'Automatically checking Google Drive…');const {groups,settings,deletions,issues,rootCount}=await inventory();errors.push(...issues.map(x=>'Invalid cloud record: '+x));
 const deletionResult=await processDeletes(groups,deletions,errors);const base=loadBase(),local=new Map((await readAll()).map(r=>[r.path,r]));
 const priority=p=>groups.has(p)&&!local.has(p)?0:1;
 const paths=[...new Set([...local.keys(),...groups.keys()])].sort((a,b)=>priority(a)-priority(b)||a.split('/').length-b.split('/').length||a.localeCompare(b));
 const cloudFiles=[...groups.keys()].filter(p=>/\.(docx?|pdf)$/i.test(p)).length;
 const localFiles=[...local.keys()].filter(p=>/\.(docx?|pdf)$/i.test(p)).length;
 el('taLibraryStats').textContent=cloudFiles+' cloud report(s) · '+localFiles+' on this device';
 let done=0;
 for(const p of paths){
 if(!enabled||!connected())throw Error('Reconnect Google Drive to continue.');if(!idle()){rerun=true;finished=false;break;}done++;
 try{
 if(deletions.has(p)||deletionResult.pending.has(p)||await deletionJournal('readonly',s=>idbResult(s.get(p))))continue;const r=local.get(p),records=groups.get(p)||[],remote=records.length?leaf(records):null,b=Object.hasOwn(base,p)?base[p]:null;
 if(records.length&&!remote){conflicts.push(p);continue;}
 if(r?.kind==='file'&&!(r.blob instanceof Blob)){
 if(remote?.kind==='file'){status('Restoring missing contents '+done+'/'+paths.length+': '+p);cloudWrite=true;try{await pull(remote,r,true);}finally{cloudWrite=false;}clearRestoredDeletion(p);base[p]={hash:remote.hash,id:remote.id};saveBase(base);pulled++;}else skipped++;continue;
 }
 const h=await fingerprint(r);
 if(h&&remote?.hash===h){clearLocalDeletion(p);base[p]={hash:h,id:remote.id};continue;}
 if(!r){if(!recovery&&suppressedByLocalDeletion(p,local))continue;if(remote){status('Downloading '+done+'/'+paths.length+': '+p);cloudWrite=true;try{await pull(remote,null,true);}finally{cloudWrite=false;}clearRestoredDeletion(p);base[p]={hash:remote.hash,id:remote.id};saveBase(base);pulled++;if(Date.now()-lastRefresh>1000&&redraw&&idle()){await refreshHydratedLibrary();lastRefresh=Date.now();}}continue;}
 if(!remote){if(b){conflicts.push(p);continue;}if(stamp(await browserTransaction('readonly',s=>idbResult(s.get(p))))!==stamp(r)){rerun=true;continue;}status('Uploading '+done+'/'+paths.length+': '+p);base[p]=await upload(r,h,[]);clearLocalDeletion(p);saveBase(base);pushed++;continue;}
 if(!b){conflicts.push(p);continue;}
 if(remote.hash===b.hash&&h!==b.hash){if(stamp(await browserTransaction('readonly',s=>idbResult(s.get(p))))!==stamp(r)){rerun=true;continue;}status('Uploading '+done+'/'+paths.length+': '+p);base[p]=await upload(r,h,remote.parents);clearLocalDeletion(p);saveBase(base);pushed++;}
 else if(h===b.hash&&remote.hash!==b.hash){status('Downloading '+done+'/'+paths.length+': '+p);cloudWrite=true;try{await pull(remote,r,true);}finally{cloudWrite=false;}clearLocalDeletion(p);base[p]={hash:remote.hash,id:remote.id};saveBase(base);pulled++;}
 else conflicts.push(p);
 }catch(e){if(fatal(e))throw e;if(!idle()){rerun=true;finished=false;break;}errors.push(p+': '+e.message);}
 }
 saveBase(base);
 if(idle())settingChanges=await settingSync(settings,conflicts);else{rerun=true;finished=false;}
 const summary='Drive checked · '+pushed+' uploaded · '+pulled+' downloaded'+(deletionResult.trashed?' · '+deletionResult.trashed+' Drive revisions moved to Trash':'')+(deletionResult.removed?' · '+deletionResult.removed+' deleted copies removed':'')+(settingChanges?' · '+settingChanges+' settings updated':'')+(skipped?' · '+skipped+' missing local copies':'')+(conflicts.length?' · '+conflicts.length+' conflicts (no overwrite)':'')+(errors.length?' · '+errors.length+' skipped/errors':'')+(rootCount>1?' · '+rootCount+' Drive folders checked':'')+(!idle()?' · paused while editing':'');
 status(summary);const detail=[...conflicts.map(p=>'Conflict: '+p),...errors].join('\n');el('renderCloudStatus').title=detail;el('taSyncErrors').textContent=detail;el('taSyncErrors').hidden=!detail;const latestLocal=(await readAll()).filter(r=>r.kind==='file'&&/\.(docx?|pdf)$/i.test(r.path)&&r.blob instanceof Blob).length;el('taLibraryStats').textContent=cloudFiles+' cloud report(s) found · '+latestLocal+' on this device\nLast check: '+new Date().toLocaleString();if(finished&&!errors.length&&!conflicts.length&&!skipped&&!deletionResult.pending.size&&localChangeEpoch===startEpoch)pendingLocalChanges=false;if(recovery&&!finished)recoverRequested=true;if(!latestLocal&&cloudFiles&&errors.length)el('taEmptyLibraryHint').textContent='Cloud reports were found, but some could not be downloaded. Open Profile → Sync details.';else if(!latestLocal&&cloudFiles)el('taEmptyLibraryHint').textContent='Cloud reports were found. They will appear automatically as downloads complete.';else if(!latestLocal&&!cloudFiles)el('taEmptyLibraryHint').textContent='No reports found in this Google account’s TechApp library yet. Open TechApp on your other device with the same account; saved reports will upload automatically while connected.';else el('taEmptyLibraryHint').textContent='Select a site above, or register your first site.';el('taEmptySync').hidden=!!latestLocal||(!errors.length&&!conflicts.length);
 }catch(e){if(fatal(e)&&connected())retryAfter=Date.now()+30000;status('Drive paused: '+e.message);el('taSyncErrors').textContent=e.message;el('taSyncErrors').hidden=false;if(!sites.length){el('taEmptyLibraryHint').textContent='Could not check your Google Drive. Open Profile → Sync details for the reason.';el('taEmptySync').hidden=false;}if(!connected())enabled=false;}
 };
 try{
 // Web Locks prevent parallel checks in multiple tabs when available. On older mobile
 // browsers, the in-tab guard, immutable cloud versions and checked local writes still apply.
 if(navigator.locks?.request){await navigator.locks.request('techapp-render-sync',{ifAvailable:true},async lock=>{if(lock)await run();else{status('Another tab is syncing · will retry');rerun=true;}});}
 else await run();
 }catch(e){status('Drive paused: '+e.message);}
 finally{running=false;await refreshIfIdle();if(rerun){rerun=false;requestSync(500);}}
}
async function refreshHydratedLibrary(){if(!redraw||!idle())return;setBusy(true);try{await refreshLibrary();redraw=false;}catch(e){status('Local refresh: '+e.message);}finally{setBusy(false);}}
async function refreshIfIdle(){if(!running)await refreshHydratedLibrary();}
// Gmail and Drive share the same short-lived, account-verified access token.
function b64(s){const a=encoder.encode(s);let raw='';for(let i=0;i<a.length;i+=16384)raw+=String.fromCharCode(...a.subarray(i,i+16384));return btoa(raw);}
const wrap=s=>s.match(/.{1,76}/g)?.join('\r\n')||'';
const header=s=>'=?UTF-8?B?'+b64(s)+'?=';
function mime(p){const recipient=v=>{const a=v.split(',').map(x=>x.trim()).filter(Boolean);if(a.some(x=>!/^[^\s@,<>\r\n]+@[^\s@,<>\r\n]+\.[^\s@,<>\r\n]+$/.test(x)))throw Error('Invalid recipient');return a.join(', ');};const to=recipient(p.to),cc=recipient(p.cc);if(!to||/[\r\n]/.test(p.subject))throw Error('Invalid email headers.');const mixed='mix_'+crypto.randomUUID(),related='rel_'+crypto.randomUUID(),part=(b,t)=>'--'+b+'\r\n'+t+'\r\n';let result='To: '+to+'\r\n'+(cc?'Cc: '+cc+'\r\n':'')+'Subject: '+header(p.subject)+'\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="'+mixed+'"\r\n\r\n';const text=(type,s)=>'Content-Type: '+type+'; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n'+wrap(b64(s));if(p.includeSignature){const sig=p.signature;result+=part(mixed,'Content-Type: multipart/related; boundary="'+related+'"\r\n\r\n'+part(related,text('text/html','<html><body><div>'+esEscape(p.body).replace(/\r\n|\r|\n/g,'<br>')+'</div><br>'+esRender(sig,sig.photo?'cid:techapp_photo':'',sig.logo?'cid:techapp_logo':'')+'</body></html>')));for(const k of ['photo','logo'])if(sig[k]){const m=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(sig[k]);if(!m)throw Error('Invalid signature image');result+=part(related,'Content-Type: image/'+m[1]+'\r\nContent-ID: <techapp_'+k+'>\r\nContent-Disposition: inline\r\nContent-Transfer-Encoding: base64\r\n\r\n'+wrap(m[2]));}result+='--'+related+'--\r\n';}else result+=part(mixed,text('text/plain',p.body));for(const f of p.attachments){if(!/\.(docx?|pdf)$/i.test(f.name)||/[\x00-\x1f/\\]/.test(f.name)||! /^[A-Za-z0-9+/]+=*$/.test(f.data))throw Error('Invalid attachment');const type=/\.pdf$/i.test(f.name)?'application/pdf':/\.docx$/i.test(f.name)?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/msword';result+=part(mixed,'Content-Type: '+type+'\r\nContent-Disposition: attachment; filename*=UTF-8\'\''+encodeURIComponent(f.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))+'\r\nContent-Transfer-Encoding: base64\r\n\r\n'+wrap(f.data));}return b64(result+'--'+mixed+'--\r\n').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
window.renderMailAvailable=()=>signedIn&&connected();
window.renderSendMail=async p=>{if(!window.renderMailAvailable())throw Error('Reconnect Google using your account menu.');const r=await json('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raw:mime(p)})});if(!r.id)throw Error('Gmail did not return a message ID');return {ok:true,version:'2.13',signatureIncluded:p.includeSignature,attachmentCount:p.attachments.length};};
el('taSignIn').onclick=connect;el('renderConnect').onclick=connect;
document.addEventListener('pointerdown',e=>{const menu=el('techAccountMenu');if(menu.open&&!menu.contains(e.target))menu.open=false;});document.addEventListener('keydown',e=>{const menu=el('techAccountMenu');if(e.key==='Escape'&&menu.open&&!document.querySelector('dialog[open]')){menu.open=false;menu.querySelector('summary').focus();}});
el('renderSync').onclick=()=>void sync(true);
function recoverMissing(){if(!connected()){profileMessage('Reconnect Google to restore your cloud files.');return;}if(!confirm('Restore missing reports and folders from this Google account? Existing files will not be overwritten. Cloud-deleted files will not be restored. Older local-only removals may reappear.'))return;recoverRequested=true;profileMessage();el('taSyncDetails').open=true;status('Cloud recovery requested…');if(running){rerun=true;}else void sync(true);}
el('taRestoreMissing').onclick=recoverMissing;el('taEmptySync').onclick=()=>{el('techAccountMenu').open=true;el('taSyncDetails').open=true;if(connected())recoverMissing();else void connect();};
el('renderDisconnect').onclick=()=>{if(running||connecting||pendingAuth||busy||queue.length||document.querySelector('dialog[open]')){status('Finish the current transfer or report before signing out.');profileMessage('Finish the current transfer or report before signing out.');return;}if(!confirm('Sign out of TechApp? Locally saved reports are kept on this device.'))return;enabled=false;signedIn=false;loseConnection();folder='';document.querySelector('.layout').inert=true;document.body.classList.add('ta-locked');location.reload();};
function tick(){if(enabled&&!connected()){loseConnection();status('Google authorization expired · reconnect. Local reports remain available.');}if(enabled&&!document.hidden)requestSync(0);void refreshIfIdle();}
setInterval(tick,5000);
window.addEventListener('techapp-library-write',e=>{if(e.detail?.source==='cloud')return;try{for(const path of e.detail?.deletedPaths||[])markLocalDeletion(path);}catch(err){status('Could not record local removal: '+err.message);}noteLocalChange();});
window.addEventListener('techapp-settings-write',noteLocalChange);
window.addEventListener('techapp-workspace-ready',()=>{if(pendingLocalChanges)requestSync(0);});
document.addEventListener('close',()=>{requestSync(200);void refreshIfIdle();},true);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();else if(pendingLocalChanges&&idle()&&connected())requestSync(0);});
window.addEventListener('online',tick);window.addEventListener('pageshow',tick);window.addEventListener('focus',tick);
if(!configured())status('Configure Google OAuth in config.js before signing in.');else void restore();
})();
