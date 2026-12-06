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