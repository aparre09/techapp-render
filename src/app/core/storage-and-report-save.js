// Store only the user-authorized directory handle and its display label in IndexedDB.

// v1.63: internal browser library. No local directory access or folder permission required.
let browserLibraryPromise=null;
function browserLibraryDB(){
 if(!browserLibraryPromise)browserLibraryPromise=new Promise((resolve,reject)=>{
  const request=indexedDB.open('file-org-lite-browser-library',2);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('entries')){const store=db.createObjectStore('entries',{keyPath:'path'});store.createIndex('parent','parent');}if(!db.objectStoreNames.contains('cloudDeletes'))db.createObjectStore('cloudDeletes',{keyPath:'path'});};
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();browserLibraryPromise=null;};resolve(db);};
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>{const msg='Library upgrade is blocked by another TechApp tab. Close all older TechApp tabs, then reopen this version. Do not clear browser data.';reject(new Error(msg));};
 }).catch(e=>{browserLibraryPromise=null;throw e;});
 return browserLibraryPromise;
}
function idbResult(r){return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
const browserDeletedPaths=new WeakMap();
async function browserDelete(store,path,shared=false){await idbResult(store.delete(path));let paths=browserDeletedPaths.get(store);if(!paths){paths=[];browserDeletedPaths.set(store,paths);}paths.push(path);}
async function browserTransaction(mode,work,source='local'){if(!window.techCloudTransaction)throw Error('Cloud library is not ready. Sign in first.');return window.techCloudTransaction(mode,work,source==='fast-report');}
async function legacyBrowserTransaction(mode,work,source='local'){
 const db=await browserLibraryDB(),tx=db.transaction(mode==='readwrite'?['entries','cloudDeletes']:'entries',mode),store=tx.objectStore('entries');
 const finished=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('Browser database transaction cancelled.'));tx.onerror=()=>reject(tx.error||new Error('Browser database write failed.'));});
 finished.catch(()=>{});
 try{const value=await work(store);await finished;if(mode==='readwrite')window.dispatchEvent(new CustomEvent('techapp-library-write',{detail:{source,deletedPaths:browserDeletedPaths.get(store)||[]}}));return value;}catch(e){try{tx.abort();}catch{}await finished.catch(()=>{});throw e;}
}
function browserError(message,name='NotFoundError'){return new DOMException(message,name);}
/* Utility extracted: browserPath */
function browserEntryId(){return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
class BrowserDirectory{
 constructor(path='',name='FileOrg Library',id='root'){this.path=path;this.name=name;this.id=id;this.kind='directory';}
 async child(name,kind,{create=false}={}){
  const path=browserPath(this.path,name);
  const record=await browserTransaction(create?'readwrite':'readonly',async store=>{
   if(this.path){const parent=await idbResult(store.get(this.path));if(!parent||parent.id!==this.id||parent.kind!=='directory')throw browserError('Site or folder no longer exists.');}
   let r=await idbResult(store.getMeta?store.getMeta(path):store.get(path));
   if(!r){if(!create)throw browserError('Entry not found: '+name);r={path,parent:this.path,name,kind,id:browserEntryId(),modified:Date.now()};if(kind==='file')r.blob=new Blob([]);await idbResult(store.add(r));}
   if(r.kind!==kind)throw browserError('Entry has a different type: '+name,'TypeMismatchError');return r;
  });
  return browserHandle(record);
 }
 getDirectoryHandle(name,opts){return this.child(name,'directory',opts);}
 getFileHandle(name,opts){return this.child(name,'file',opts);}
 async *entries(){const records=await browserTransaction('readonly',async store=>{
  if(this.path){const p=await idbResult(store.get(this.path));if(!p||p.id!==this.id)throw browserError('Folder no longer exists.');}
  return idbResult(store.index('parent').getAll(this.path));
 });for(const r of records)yield [r.name,browserHandle(r)];}
 async *values(){for await(const [,h] of this.entries())yield h;}
 async removeEntry(name,{shared=false}={}){const path=browserPath(this.path,name);await browserTransaction('readwrite',async store=>{
  const r=await idbResult(store.getMeta?store.getMeta(path):store.get(path));if(!r)throw browserError('Entry not found.');
  if(r.kind==='directory'&&r.parent===''&&r.siteLocked===true)throw Error('Unlock this site before deleting.');if(r.kind==='directory'&&await idbResult(store.index('parent').count(path)))throw browserError('Folder is not empty.','InvalidModificationError');
  await browserDelete(store,path,shared);
 });}
 async isSameEntry(other){return other?.path===this.path&&other?.id===this.id&&other?.kind===this.kind;}
}
// Protect metadata-only entries left by the previous cloud-first edition.
function requireLocalBlob(r){if(!(r.blob instanceof Blob))throw Error('No local copy of '+r.name+'. Restore it using v2.19 before using this file.');return r.blob;}
class BrowserFile{
 constructor(r){this.path=r.path;this.name=r.name;this.id=r.id;this.kind='file';this.modified=r.modified;this.cloudId=r.cloudId||'';this.localAvailable=r.blob instanceof Blob||!!r.cloudId;}
 async record(store,metadata=false){const r=await idbResult(metadata&&store.getMeta?store.getMeta(this.path):store.get(this.path));if(!r||r.id!==this.id||r.kind!=='file')throw browserError('File no longer exists.');return r;}
 async getFile(){const r=await browserTransaction('readonly',store=>this.record(store));requireLocalBlob(r);return new File([r.blob],r.name,{type:r.blob.type,lastModified:r.modified});}
 async getSize(){const r=await browserTransaction('readonly',store=>this.record(store,true));if(Number.isSafeInteger(r.size)&&r.size>=0)return r.size;requireLocalBlob(r);return r.blob.size;}
 async isSameEntry(other){return other?.path===this.path&&other?.id===this.id&&other?.kind===this.kind;}
 async createWritable(){const self=this,original=await browserTransaction('readonly',store=>this.record(store,true));let chunks=[],closed=false;
  return {async write(data){if(closed)throw Error('Writer closed');chunks.push(data);},async abort(){closed=true;chunks=[];},async close(){
   if(closed)throw Error('Writer closed');const blob=new Blob(chunks,{type:chunks.find(c=>c instanceof Blob)?.type||''});
   await browserTransaction('readwrite',async store=>{const r=await self.record(store,true);if(r.modified!==original.modified)throw Error('File changed in another window. Refresh and try again.');const next={...r,blob,modified:Math.max(Date.now(),r.modified+1)};delete next.cloudHash;delete next.cloudSize;delete next.cloudType;delete next.cloudId;await idbResult(store.put(next));});closed=true;chunks=[];
  }};
 }
}
function browserHandle(r){return r.kind==='directory'?new BrowserDirectory(r.path,r.name,r.id):new BrowserFile(r);}
let browserInitError='';
async function restoreStorage(){
 if(busy)return;setBusy(true);browserInitError='';
 try{root=new BrowserDirectory();await refreshLibrary();$('siteInitError').hidden=true;}
 catch(e){browserInitError='Could not open or display the shared Drive library: '+e.message+'. Reconnect Google and check your storage permissions. Do not clear existing data.';$('siteInitError').textContent=browserInitError;$('siteInitError').hidden=false;notice(browserInitError,'error');}
 finally{setBusy(false);}
}
async function getDir(parts){let d=root;for(const p of parts)d=await d.getDirectoryHandle(p,{create:true});return d;}
async function uniqueBase(dir,base){const seen=new Set();for await(const [n] of dir.entries())seen.add(stem(n).toLowerCase());let candidate=base,i=2;while(seen.has(candidate.toLowerCase())||window.techappDeletedNameReserved?.(dir.path,candidate))candidate=base+'_COPY-'+i++;return candidate;}
// Create all report folders and completed files in one verified manifest commit.
async function nrConfirmExisting(base,names,weekly=false){return techConfirm({title:weekly?'Weekly report already exists':'Report already exists',name:base+(weekly?'.xlsx':'.docx'),type:weekly?'Excel workbook':'Report file',message:weekly?'A report for this week already exists. Continue updating the existing weekly monitoring report?':'A report with this filename already exists. Create a separate copy instead?',notes:weekly?['The existing weekly workbook will be updated using the normal monitoring workflow.']:['Existing files will not be overwritten. The new report will use a COPY suffix.',...names.slice(0,4)],accept:weekly?'Update report':'Create copy',tone:'warning'});}
function nrDuplicateCancelled(){const e=Error('Report creation cancelled.');e.reportCancelled=true;return e;}
async function saveCloudReport(parts,base,outputs,confirmDuplicate=false){if(taDeleteJob?.site===parts[0]||!sites.includes(parts[0]))throw Error('This site is being deleted or no longer exists. Select another site.');
 return browserTransaction('readwrite',async store=>{
  let parent='',dir;const siteRecord=await idbResult(store.getMeta(parts[0]));if(!siteRecord||siteRecord.kind!=='directory'||siteRecord.parent!=='')throw Error('The selected site no longer exists.');
  for(const name of parts){const path=browserPath(parent,name);let r=await idbResult(store.getMeta(path));if(!r){r={path,parent,name,kind:'directory',id:browserEntryId(),modified:Date.now()};await idbResult(store.add(r));}if(r.kind!=='directory')throw Error('Report folder conflicts with a file: '+path);dir=r;parent=path;}
  const seen=new Set((await idbResult(store.index('parent').getAll(parent))).map(r=>stem(r.name).toLowerCase()));let candidate=base,i=2;
  while(seen.has(candidate.toLowerCase())||window.techappDeletedNameReserved?.(parent,candidate))candidate=base+'_COPY-'+i++;
  if(confirmDuplicate&&candidate!==base){const matches=(await idbResult(store.index('parent').getAll(parent))).filter(r=>stem(r.name).toLowerCase()===base.toLowerCase()).map(r=>r.name);if(!await nrConfirmExisting(base,matches))throw nrDuplicateCancelled();}
  const names=[];
  for(const {ext,blob} of outputs){if(!/^\.(docx?|pdf|xlsx)$/i.test(ext)||!(blob instanceof Blob)||!blob.size)throw Error('Invalid report file');const name=candidate+ext.toLowerCase(),path=browserPath(parent,name);await idbResult(store.add({path,parent,name,kind:'file',id:browserEntryId(),modified:Date.now(),blob}));names.push(name);}
  return {dir:new BrowserDirectory(dir.path,dir.name,dir.id),base:candidate,names};
 },'fast-report');
}
async function saveNewCloudFile(dir,name,blob){if(taDeletePathPending(dir.path+'/'+name))throw Error('This file is being deleted. Try again after deletion finishes.');
 return browserTransaction('readwrite',async store=>{
  const parent=await idbResult(store.getMeta(dir.path));if(!parent||parent.id!==dir.id||parent.kind!=='directory')throw Error('Report folder changed.');
  const rows=await idbResult(store.index('parent').getAll(dir.path));if(rows.some(r=>r.name.toLowerCase()===name.toLowerCase()))throw Error('A file with this name already exists.');
  const path=browserPath(dir.path,name);await idbResult(store.add({path,parent:dir.path,name,kind:'file',id:browserEntryId(),modified:Date.now(),blob}));
 },'fast-report');
}
async function organize(){if(busy||!root||!queue.length)return;for(const q of queue){if(missing(q).length){notice('Review report: '+missing(q).join(', ')+'.','error');return;}}if(queue.some(q=>q.createdFromTemplate&&incompleteTech(q))&&!await techConfirm({"title":"Save draft report?","message":"The Technical Report is incomplete. You can edit the Word file later. Existing filenames will not change automatically.","accept":"Save draft","tone":"warning"}))return;taFileSaveBegin();let done=0,errors=[],lastSaved=null;try{const first=queue[0];reportFilter='';resetReportFilters();showPage('saved');selectLibrarySite(first.site);for(const q of [...queue]){let created=[];try{window.techCloudPrime?.();presentPendingReport(pathFor(q),reportBase(q),outputNames(q).map(n=>({ext:extOf(n)})),q.type,false);cloudUi.message='Preparing files…';paintCloudPending();await new Promise(resolve=>setTimeout(resolve,0));if(q.pdfFile&&!(await isPDF(q.pdfFile)))throw Error('Invalid PDF file');const outputs=[],mode=saveMode(q);if(q.excelFile)outputs.push(q.excelFile);if(q.wordFile&&mode!=='pdf')outputs.push(q.wordFile);if(mode!=='word'){if(q.pdfFile)outputs.push(q.pdfFile);else if(q.wordFile){notice('Converting '+q.wordFile.name+' to PDF…');const pdf=await convertWord(q.wordFile);outputs.push(new File([pdf],reportBase(q)+'.pdf',{type:'application/pdf'}));}}if(!outputs.length)throw Error('Choose at least one output format.');const saved=await saveReportWithPending(pathFor(q),reportBase(q),outputs.map(f=>({ext:extOf(f.name),blob:f})),q.type,!!q.existingTechnical);created=saved.names;queue=queue.filter(x=>x!==q);done+=created.length;if(q.type==='TECHNICAL-REPORT'&&q.wordFile){try{const p=await ntExtract(q.wordFile);p.mode=ntModeValue(q.mode)||p.mode;await ntWrite(q.site,[p]);if(q.site===ntSite)ntRows=await ntRead(q.site);}catch(e){errors.push('Report saved; Premade Subject not imported: '+e.message);}}lastSaved={site:q.site,type:q.type,format:outputs.some(f=>fileFormat(f.name)==='PDF')?'PDF':'Word'};}catch(e){errors.push(reportBase(q)+': '+e.message);}}try{await refreshLibrary();}catch(e){errors.push('Library refresh: '+e.message);}}finally{finishCloudPending();taFileSaveEnd();renderQueue();redrawPending();}if(!lastSaved&&errors.length&&!document.querySelector('[data-page="saved"]').hidden)showPage('import');notice(done+' file(s) saved. Original files are unchanged.'+(errors.length?' Failed reports remain queued. '+errors.join(' / '):''),errors.length?'error':'ok');}
function syncSiteOptions(){const filter=$('filter'),previous=filter.value;const placeholder=new Option('','');placeholder.disabled=true;placeholder.hidden=true;filter.replaceChildren(placeholder);for(const x of sites)filter.append(new Option(taSiteDisplayName(x),x));filter.value=sites.includes(previous)?previous:(sites.find(x=>library.some(r=>r.site===x))||sites[0]||'');if(previous!==filter.value){reportFilter='';resetReportFilters();}taSyncWorkspaceSites();}
function taSyncWorkspaceSites(preferHome=false){const select=$('taWorkspaceSite');if(!select)return;const old=preferHome?$('filter').value:select.value;const placeholder=new Option('','');placeholder.disabled=true;placeholder.hidden=true;select.replaceChildren(placeholder,...sites.map(site=>new Option(taSiteDisplayName(site),site)));select.value=sites.includes(old)?old:sites.includes($('filter').value)?$('filter').value:sites[0]||'';select.disabled=!sites.length;taFolderNoticePaint();window.taAttendanceRefresh?.();}