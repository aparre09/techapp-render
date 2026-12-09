

const TA_RECOVERY_LIMIT=100*1024*1024,TA_TRASH_TTL=30*24*60*60*1000,TA_UPLOAD_MAX=18*1024*1024;
let taRecoveryDbPromise=null,taRecoveryPumpBusy=false,taRecoveryView=0;
function taRecoveryDB(){if(!taRecoveryDbPromise)taRecoveryDbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('techapp-local-recovery-v1',1);r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore('records',{keyPath:'id'}).createIndex('owner','owner');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error('Local recovery storage unavailable.'));r.onblocked=()=>reject(Error('Close other TechApp tabs and retry.'));});return taRecoveryDbPromise;}
async function taRecoveryTx(mode,work){const db=await taRecoveryDB(),tx=db.transaction('records',mode),store=tx.objectStore('records');const finished=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||Error('Local storage failed.'));tx.onabort=()=>reject(tx.error||Error('Local storage operation cancelled.'));});try{const result=await work(store);await finished;return result;}catch(e){try{tx.abort();}catch{}try{await finished;}catch{}throw e;}}
function taRecoveryExpired(r,now=Date.now()){return r.kind==='trash'&&r.created+TA_TRASH_TTL<=now;}
async function taRecoveryList(owner=taOwner()){if(!owner||owner!==taOwner())return [];return taRecoveryTx('readonly',async store=>(await idbResult(store.index('owner').getAll(owner))).filter(r=>!taRecoveryExpired(r)).sort((a,b)=>b.created-a.created));}
async function taRecoveryPrune(owner){if(!owner||owner!==taOwner())return;await taRecoveryTx('readwrite',async store=>{const rows=await idbResult(store.index('owner').getAll(owner));for(const r of rows)if(taRecoveryExpired(r))await idbResult(store.delete(r.id));});}
async function taRecoveryAdd(owner,records){if(!owner||owner!==taOwner())throw Error('Sign in to save recovery copies.');return taRecoveryTx('readwrite',async store=>{const rows=await idbResult(store.getAll());let total=0;for(const r of rows){if(r.owner===owner&&taRecoveryExpired(r)){await idbResult(store.delete(r.id));continue;}total+=Number(r.blob?.size)||0;}const extra=records.reduce((n,r)=>n+r.blob.size,0);if(total+extra>TA_RECOVERY_LIMIT)throw Error('Local recovery storage limit (100 MB) reached. Download and remove old recovery copies before continuing. No cloud file was changed.');for(const r of records)await idbResult(store.add(r));});}
function taRecoveryRecord(owner,kind,r,blob,state='staged'){if(!(blob instanceof Blob)||!blob.size||blob.size>TA_UPLOAD_MAX)throw Error('Unable to store a safe copy of '+r.name+'. No report was changed.');return {id:browserEntryId(),owner,kind,state,created:Date.now(),site:r.path.split('/')[0],path:r.path,name:r.name,refId:r.id||r.handle?.id||'',driveId:r.cloudId||'',driveHash:r.hash||'',blob};}
// Warranty changes share the same cloud transaction as report deletion/restoration.
function taRecoveryWarrantyTechnical(r){return ['TECHNICALREPORT','TECHNICALREPORTS','TR'].includes(String(r.path.split('/')[3]||'').toUpperCase().replace(/[^A-Z0-9]/g,''))&&/\.(docx?|pdf)$/i.test(r.name);}
function taRecoveryWarrantyPair(a,b){return a.path.slice(0,a.path.lastIndexOf('/'))===b.path.slice(0,b.path.lastIndexOf('/'))&&stem(a.name).toLowerCase()===stem(b.name).toLowerCase();}
function taRecoveryWarrantySource(source,entry){return !!source&&(source.fileId?source.fileId===(entry.id||entry.refId):source.path===entry.path);}
function taRecoveryWarrantyRebind(row,entry){return {...row,source:{...row.source,fileId:entry.id,path:entry.path,name:entry.name}};}
async function taRecoveryWarrantySave(store,site,meta,data){
 const blob=new Blob([JSON.stringify({schema:1,rows:data.rows,rejected:data.rejected})],{type:'application/json'});
 if(data.rows.length>500||data.rejected.length>2000||blob.size>262144)throw Error('Warranty storage limit reached. No report was changed.');
 const name=TA_WARRANTY_FILE,path=browserPath(site,name);
 await idbResult(store.put({path,parent:site,name,kind:'file',id:meta?.id||browserEntryId(),modified:Math.max(Date.now(),(meta?.modified||0)+1),blob}));
}
async function taRecoveryWarrantyStage(store,records){
 const technical=records.filter(taRecoveryWarrantyTechnical);
 if(!technical.length)return;
 for(const site of new Set(technical.map(r=>r.site))){
  const path=browserPath(site,TA_WARRANTY_FILE),meta=await idbResult(store.getMeta(path));
  if(!meta)continue;
  const data=await taWarrantyReadRecord(await idbResult(store.get(path))),targets=technical.filter(r=>r.site===site),siteDir=await idbResult(store.getMeta(site)),deleted=new Set(targets.map(r=>r.path));
  const remaining=(await idbResult(store.getAll())).filter(r=>r.kind==='file'&&r.path.startsWith(site+'/')&&taRecoveryWarrantyTechnical(r)&&!deleted.has(r.path));
  let changed=false;
  for(const key of ['rows','rejected']){
   const next=[];
   for(const row of data[key]){
    const target=targets.find(r=>taRecoveryWarrantySource(row.source,{...r,id:r.refId}));
    if(!target){next.push(row);continue;}
    const siblings=remaining.filter(r=>taRecoveryWarrantyPair(r,target));
    if(siblings.length>1)throw Error('Ambiguous warranty report copies. No report was changed.');
    changed=true;
    if(siblings.length){next.push(taRecoveryWarrantyRebind(row,siblings[0]));continue;}
    if(!siteDir?.id)throw Error('Warranty site changed. No report was changed.');
    for(const rec of targets.filter(r=>taRecoveryWarrantyPair(r,target))){
     if(!rec.warrantyRecovery)rec.warrantyRecovery={siteId:siteDir.id,rows:[],rejected:[]};
     rec.warrantyRecovery[key].push(row);
    }
   }
   data[key]=next;
  }
  if(changed)await taRecoveryWarrantySave(store,site,meta,data);
 }
}
async function taRecoveryWarrantyRestore(store,record,entry){
 const saved=record.warrantyRecovery;
 if(!saved||record.kind!=='trash'||!taRecoveryWarrantyTechnical(entry))return;
 const site=record.site,dir=await idbResult(store.getMeta(site));
 if(!dir||dir.id!==saved.siteId)throw Error('Original warranty site is unavailable. Recovery copy retained.');
 const path=browserPath(site,TA_WARRANTY_FILE),meta=await idbResult(store.getMeta(path)),data=await taWarrantyReadRecord(meta?await idbResult(store.get(path)):null);
 let changed=false;
 for(const key of ['rows','rejected']){
  for(const row of saved[key]||[]){
   const existing=data[key].find(x=>key==='rows'?x.id===row.id:taWarrantySourceMatches(x.source,row.source));
   if(existing){
    // If the PDF was restored first, prefer the restored Word source without overwriting edited warranty dates.
    const prior=existing.source?.path?await idbResult(store.getMeta(existing.source.path)):null;
    if(/\.docx?$/i.test(entry.name)&&prior&&/\.pdf$/i.test(prior.name)&&taRecoveryWarrantySource(existing.source,prior)&&taRecoveryWarrantyPair(prior,entry)){
     data[key][data[key].indexOf(existing)]=taRecoveryWarrantyRebind(existing,entry);changed=true;
    }
    continue;
   }
   const other=data[key==='rows'?'rejected':'rows'];
   if(other.some(x=>taRecoveryWarrantySource(x.source,entry)||taWarrantySourceMatches(x.source,row.source)))continue;
   data[key].push(taRecoveryWarrantyRebind(row,entry));changed=true;
  }
 }
 if(changed)await taRecoveryWarrantySave(store,site,meta,data);
}
async function taArchiveStage(store,targets,kind,pairReports=false){
 const owner=taOwner();if(!owner)throw Error('Sign in to protect your report before continuing.');const records=[];let size=0;
 for(const target of targets){const full=await idbResult(store.get(target.path));if(!full||full.kind!=='file'||!(full.blob instanceof Blob))throw Error('Could not retrieve a recovery copy of '+target.name);const rec=taRecoveryRecord(owner,kind,full,full.blob);size+=rec.blob.size;if(size>TA_RECOVERY_LIMIT)throw Error('Selected files exceed the local 100 MB recovery limit. Select fewer files.');records.push(rec);}
 if(kind==='trash'&&pairReports){const groups=new Map();for(const rec of records){const key=JSON.stringify([taDeleteParent(rec),stem(rec.name).toLowerCase()]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(rec);}for(const group of groups.values()){if(group.length===2&&group.some(r=>fileFormat(r.name)==='Word')&&group.some(r=>fileFormat(r.name)==='PDF')){const pairId=browserEntryId();for(const rec of group)rec.pairId=pairId;}}}
 if(kind==='trash')await taRecoveryWarrantyStage(store,records);
 await taRecoveryAdd(owner,records);return records;
}
async function taArchiveFinish(records,moves=[]){
 if(!records?.length)return;
 try{const owner=records[0].owner;if(owner!==taOwner())return;await taRecoveryTx('readwrite',async store=>{const all=await idbResult(store.index('owner').getAll(owner));for(const m of moves){for(const prev of all.filter(r=>r.kind==='version'&&r.refId===m.oldId)){prev.refId=m.newId;prev.refPath=m.path;await idbResult(store.put(prev));}}
 for(const rec of records){const move=moves.find(m=>m.oldId===rec.refId);if(move){rec.refId=move.newId;rec.refPath=move.path;}rec.state='ready';await idbResult(store.put(rec));}});}
 catch(e){console.warn('Recovery record status could not be updated:',e.message);techToast('Recovery copy retained; check its status in Workspace.','info');}
}
async function taRecoveryDelete(record){const owner=taOwner();if(!owner||owner!==record.owner)throw Error('Account changed.');await taRecoveryTx('readwrite',async store=>{const current=await idbResult(store.get(record.id));if(!current||current.owner!==owner||current.state==='sending')throw Error('Recovery copy is not available to remove.');await idbResult(store.delete(record.id));});}
async function taRecoveryRestore(record){
 const owner=taOwner();if(!owner||owner!==record.owner||busy||taDeleteRecoveryPending(record.id)||!navigator.onLine||!sites.includes(record.site))return techToast('Connect to the original account and site before restoring.','error');
 const revision=record.kind==='version';const message=revision?'Restore this previous revision as a separate report copy? The current report remains unchanged. A Daily Report copy may also appear in Weekly Monitoring.':'Restore this file to its original report folder? If the filename is occupied, a new copy will be created.';
 if(!await techConfirm({title:revision?'Restore revision as copy?':'Restore report?',message,accept:revision?'Restore copy':'Restore report',tone:'info'})||owner!==taOwner()||busy||taDeleteRecoveryPending(record.id))return;
 setBusy(true);
 try{const current=(await taRecoveryList(owner)).find(r=>r.id===record.id);if(!current||current.kind==='upload')throw Error('Recovery copy unavailable.');const parts=current.path.split('/').slice(0,-1);if(parts.length!==4||!sites.includes(parts[0]))throw Error('Original report folder is unavailable.');
 const name=await browserTransaction('readwrite',async store=>{const parent=await editorDestination(store,parts),rows=await idbResult(store.index('parent').getAll(parent)),used=new Set(rows.map(r=>r.name.toLowerCase())),ext=extOf(current.name),base=stem(current.name);let candidate=current.name,i=2;if(revision||used.has(candidate.toLowerCase())){do{candidate=base+'_COPY-'+i+++ext;}while(used.has(candidate.toLowerCase()));}const entry={path:browserPath(parent,candidate),parent,name:candidate,kind:'file',id:browserEntryId(),modified:Date.now(),blob:current.blob};await idbResult(store.add(entry));if(!revision)await taRecoveryWarrantyRestore(store,current,entry);return candidate;},'fast-report');
 if(!revision){try{await taRecoveryDelete(current);}catch(e){console.warn('Restored report; local cleanup pending:',e.message);}}
 try{await refreshLibrary();}catch(e){console.warn('Restored report; refresh failed:',e.message);}
 techToast('Restored '+name+'.','ok');if($('taWorkspaceDialog').open){if(revision)$('taWorkspaceDialog').close();else void taRecoveryOpen('trash');}
 }catch(e){techToast('Restore not confirmed. Recovery copy retained. '+e.message,'error');}finally{setBusy(false);}
}
function taTrashIconButton(button,label,icon){
 button.classList.add('ta-trash-icon-button');button.title=label;button.setAttribute('aria-label',label);
 const shapes={download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',restore:'<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7m2-4v5l4 2"/>',delete:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'};
 button.replaceChildren();const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);svg.innerHTML=shapes[icon];button.append(svg);button.dataset.trashAction=icon;return button;
}
function taTrashIncludesDrive(record){return record.kind==='trash'&&/\.(docx?|pdf)$/i.test(record.name);}
async function taTrashRemove(record){
 if(record.owner!==taOwner()||busy)throw Error('Account changed or another operation is running.');
 const job=taDeleteBegin('Removing report from Recycle Bin…',[],[record.id]);if(!job)throw Error('Another deletion is already running.');
 try{
  const current=(await taRecoveryList(record.owner)).find(r=>r.id===record.id&&r.kind==='trash');
  taDeleteCheck(job);if(!current)throw Error('Recovery copy is no longer available.');
  if(taTrashIncludesDrive(current)){if(typeof window.techTrashArchivedDriveReport!=='function')throw Error('Refresh TechApp to enable Drive deletion.');await window.techTrashArchivedDriveReport(current);}
  taDeleteCheck(job);await taRecoveryDelete(current);
 }finally{taDeleteEnd(job);}
}
async function taTrashRemoveLocalOnly(record,reason){
 const owner=taOwner();if(!owner||owner!==record.owner||busy||taDeleteActive())return;
 const accepted=await techConfirm({title:'Remove local recovery copy only?',name:record.name,type:'Recycle Bin',message:'Google Drive deletion could not be confirmed. You can remove this copy from TechApp on this device only. This will NOT delete any Google Drive file or active report, and the recovery copy cannot be restored afterward.',notes:[String(reason||'Drive file identity could not be verified.'),'Download the recovery copy first if you need to keep it.'],accept:'Remove local copy',tone:'danger'});
 if(!accepted||owner!==taOwner()||busy||taDeleteActive())return;
 const job=taDeleteBegin('Removing local recovery copy…',[],[record.id]);if(!job)return;
 try{const current=(await taRecoveryList(owner)).find(r=>r.id===record.id&&r.kind==='trash');taDeleteCheck(job);if(!current)throw Error('Recovery copy is no longer available.');await taRecoveryDelete(current);techToast('Local recovery copy removed. Google Drive files were not changed.','ok');}
 catch(e){techToast(e.message,'error');}finally{taDeleteEnd(job);}
}
function taRecoveryCard(record,mode,rerender){
 const card=element('div',undefined,'ta-w-card'),row=element('div',undefined,'row');const isUpload=record.kind==='upload';
 let label=new Date(record.created).toLocaleString()+' · '+(record.blob.size/1048576).toFixed(2)+' MB';if(record.kind==='trash')label+=' · '+Math.max(0,Math.ceil((record.created+TA_TRASH_TTL-Date.now())/86400000))+' days remaining';
 if(record.state==='staged')label+=' · Original operation unconfirmed';if(isUpload)label+=' · '+(record.state==='pending'?'Queued for upload':record.state==='sending'?'Sending / outcome not yet verified':'Upload not confirmed — inspect library before retrying');
 card.append(element('strong',record.name),element('small',record.site+' · '+label));
 const downloadButton=taWorkspaceButton('Download copy',()=>{if(record.owner===taOwner())download(record.blob,record.name);});row.append(record.kind==='trash'?taTrashIconButton(downloadButton,'Download copy','download'):downloadButton);
 if(!isUpload){const restoreButton=taWorkspaceButton(record.kind==='version'?'Restore as copy':'Restore',()=>void taRecoveryRestore(record));row.append(record.kind==='trash'?taTrashIconButton(restoreButton,'Restore','restore'):restoreButton);}
 if(isUpload&&record.state==='pending')row.append(taWorkspaceButton('Upload now',()=>{$('taWorkspaceDialog').close();void taOfflinePump();}));
 const drive=taTrashIncludesDrive(record),remove=taWorkspaceButton(isUpload?'Remove queue copy':drive?'Delete from Recycle Bin and Drive':'Delete local copy',async()=>{if(busy||taDeleteRecoveryPending(record.id)||record.owner!==taOwner()||!await techConfirm({title:drive?'Delete report from Recycle Bin and Drive?':'Remove local recovery copy?',message:drive?'Remove this recovery copy from TechApp and move its matching Google Drive document to Drive Trash. Other reports are unaffected. If Drive deletion cannot be verified, you can separately choose to remove only the local recovery copy.':'This removes the saved copy from this browser only. It does not delete cloud files.',accept:drive?'Delete report':'Remove copy',tone:'danger'}))return;try{if(record.kind==='trash')await taTrashRemove(record);else await taRecoveryDelete(record);techToast(drive?'Report removed from TechApp and moved to Google Drive Trash.':'Recovery copy removed.','ok');if($('taWorkspaceDialog').open&&$('taWorkspaceTitle').textContent===(mode==='trash'?'Recycle Bin':mode==='uploads'?'Offline Uploads':'Version History'))rerender();}catch(e){if(drive&&record.owner===taOwner()&&$('taWorkspaceDialog').open&&$('taWorkspaceTitle').textContent==='Recycle Bin'){await taTrashRemoveLocalOnly(record,e.message);}else techToast(e.message,'error');}},true);if(isUpload&&record.state==='sending')remove.disabled=true;row.append(record.kind==='trash'?taTrashIconButton(remove,drive?'Delete from Recycle Bin and Drive':'Delete local copy','delete'):remove);if(taDeleteRecoveryPending(record.id)){card.append(element('small','Deleting…','muted'));for(const b of row.querySelectorAll('[data-trash-action=restore],[data-trash-action=delete]'))b.disabled=true;}card.append(row);return card;
}

function taTrashSnapshotMatches(current,expected,owner){
 const ids=current.filter(r=>r.owner===owner&&r.kind==='trash'&&!taRecoveryExpired(r)).map(r=>r.id);
 return ids.length===expected.length&&ids.every(id=>expected.includes(id));
}
async function taTrashDeleteAll(owner,view,rows){
 if(!rows.length||busy||taDeleteActive()||owner!==taOwner()||view!==taRecoveryView||!$('taWorkspaceDialog').open)return;
 $('taTrashMenu').open=false;
 const count=rows.length,ids=rows.map(r=>r.id);
 if(!await techConfirm({title:'Empty Recycle Bin?',message:'Remove all '+count+' Recycle Bin recovery '+(count===1?'copy':'copies')+' on this device? Matching Word and PDF files will move to Google Drive Trash. Failed or unverified copies will remain. Active reports, version history and offline uploads are not deleted.',accept:'Delete All',tone:'danger'}))return;
 if(busy||owner!==taOwner()||view!==taRecoveryView||!$('taWorkspaceDialog').open)return;
 const job=taDeleteBegin('Emptying Recycle Bin…',[],ids);if(!job)return;$('taTrashDeleteAll').disabled=true;for(const b of $('taWorkspaceBody').querySelectorAll('[data-trash-action=restore],[data-trash-action=delete]'))b.disabled=true;
 try{
  const current=await taRecoveryList(owner);
  if(owner!==taOwner()||!taTrashSnapshotMatches(current,ids,owner))throw Error('Recycle Bin contents changed. Review the updated list and try again.');
  const targets=current.filter(r=>r.owner===owner&&r.kind==='trash'&&ids.includes(r.id));
  let deleted=0,failed=0,reason='';
  for(const r of targets){
   try{taDeleteCheck(job);if(taTrashIncludesDrive(r)){if(typeof window.techTrashArchivedDriveReport!=='function')throw Error('Refresh TechApp to enable Drive deletion.');await window.techTrashArchivedDriveReport(r);}taDeleteCheck(job);await taRecoveryDelete(r);deleted++;}
   catch(e){failed++;reason=e.message;}
  }
  techToast('Removed '+deleted+' Recycle Bin '+(deleted===1?'copy':'copies')+'.'+(failed?' '+failed+' retained: '+reason:''),failed?'error':'ok');
 }catch(e){techToast('Could not empty Recycle Bin: '+e.message,'error');}
 finally{taDeleteEnd(job);}
}

function taVersionHistoryList(host,report,rows,owner,view){
 const valid=()=>owner===taOwner()&&view===taRecoveryView&&$('taWorkspaceDialog').open;
 const summary=element('div',undefined,'ta-version-summary'),copy=element('div',undefined,'ta-version-copy');
 copy.append(element('strong',report?.name||'Report'),element('small',rows.length+' saved revision'+(rows.length===1?'':'s')+' · '+(report?.site||'')));
 summary.append(fileBadge(report?.name||'report.docx'),copy);host.append(summary);
 const list=element('div',undefined,'ta-version-list');host.append(list);
 if(!rows.length){const empty=element('div',undefined,'ta-version-empty');empty.append(actionMenuIcon('Version History'),element('strong','No saved revisions'),element('small','Previous Word versions appear here after saving edits on this device.'));list.append(empty);}
 rows.forEach((record,index)=>{
  const row=element('div',undefined,'ta-version-row'),details=element('div',undefined,'ta-version-copy');
  details.append(element('strong','Revision '+(rows.length-index)),element('small',new Date(record.created).toLocaleString(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' · '+formatSize(record.blob.size)));
  if(record.state==='staged')details.append(element('small','Original save not confirmed','ta-version-warning'));
  const menu=moreButton('Options for revision '+(rows.length-index),()=>{if(!valid())return;showActionMenu(menu,[
   {label:'Download copy',run:()=>{if(valid())download(record.blob,record.name);}},
   {label:'Restore as copy',run:()=>{if(valid())void taRecoveryRestore(record);}},
   {label:'Delete local copy',danger:true,run:async()=>{if(!valid()||busy||!await techConfirm({title:'Delete saved revision?',message:'Remove this previous revision from this device only? The current report and cloud files will remain unchanged.',accept:'Delete revision',tone:'danger'})||!valid()||busy)return;try{await taRecoveryDelete(record);techToast('Revision removed.','ok');if(valid())void taRecoveryOpen('version',report);}catch(e){techToast(e.message,'error');}}}
  ]);});
  row.append(fileBadge(record.name),details,menu);list.append(row);
 });
 host.append(element('p','Revisions are stored on this device. Restoring creates a separate report copy.','ta-version-note'));
}
// A single Word display row represents two recovery records from the same confirmed deletion.
function taTrashDisplayRows(rows){
 const pairs=new Map(),result=[];
 for(const r of rows){if(!r.pairId||r.kind!=='trash'){result.push(r);continue;}const key=JSON.stringify([r.owner,r.pairId,taDeleteParent(r),stem(r.name).toLowerCase()]);if(!pairs.has(key))pairs.set(key,[]);pairs.get(key).push(r);}
 for(const group of pairs.values()){
  const word=group.find(r=>fileFormat(r.name)==='Word'),pdf=group.find(r=>fileFormat(r.name)==='PDF');
  if(group.length===2&&word&&pdf)result.push({...word,pairedRecords:[word,pdf]});else result.push(...group);
 }
 return result.sort((a,b)=>b.created-a.created);
}
async function taTrashCurrentPair(record){
 const owner=taOwner();if(!owner||owner!==record.owner||!record.pairedRecords?.length)throw Error('Account or recovery pair changed.');
 const rows=await taRecoveryList(owner),group=taTrashDisplayRows(rows.filter(r=>r.kind==='trash')).find(r=>r.id===record.id);
 if(!group?.pairedRecords||group.pairedRecords.length!==record.pairedRecords.length||group.pairedRecords.some(r=>!record.pairedRecords.some(x=>x.id===r.id)))throw Error('Recovery pair changed. Refresh the Recycle Bin.');
 return group.pairedRecords;
}
async function taTrashRestorePair(record){
 const owner=taOwner();if(!owner||owner!==record.owner||busy||taDeleteActive()||!navigator.onLine||!sites.includes(record.site))return;
 if(!await techConfirm({title:'Restore Word and PDF?',name:record.name,message:'Restore both files to their original report folder? If either filename is occupied, both will receive the same new copy suffix.',accept:'Restore both files',tone:'info'})||owner!==taOwner()||busy||taDeleteActive())return;
 setBusy(true);
 try{
  const pair=await taTrashCurrentPair(record);if(pair.some(r=>r.state!=='ready'))throw Error('Original deletion is not confirmed. Verify the library before restoring.');
  const parts=record.path.split('/').slice(0,-1);if(parts.length!==4||!sites.includes(parts[0]))throw Error('Original report folder is unavailable.');
  const names=await browserTransaction('readwrite',async store=>{
   if(owner!==taOwner())throw Error('Account changed.');
   const parent=await editorDestination(store,parts),existing=await idbResult(store.index('parent').getAll(parent)),used=new Set(existing.map(r=>r.name.toLowerCase())),base=stem(record.name);
   let candidate=base,i=2;while(pair.some(r=>used.has((candidate+extOf(r.name)).toLowerCase())))candidate=base+'_COPY-'+i++;
   const output=[];for(const r of pair){const name=candidate+extOf(r.name);await idbResult(store.add({path:browserPath(parent,name),parent,name,kind:'file',id:browserEntryId(),modified:Date.now(),blob:r.blob}));output.push(name);}return output;
  },'fast-report');
  try{await taRecoveryTx('readwrite',async store=>{for(const r of pair){const current=await idbResult(store.get(r.id));if(current?.owner===owner)await idbResult(store.delete(r.id));}});}catch(e){console.warn('Pair restored; local cleanup pending:',e.message);}
  try{await refreshLibrary();}catch(e){console.warn('Pair restored; library refresh failed:',e.message);}
  techToast('Restored '+names.length+' report files.','ok');if($('taWorkspaceDialog').open)void taRecoveryOpen('trash');
 }catch(e){techToast('Restore not confirmed. Recovery copies retained. '+e.message,'error');}finally{setBusy(false);}
}
async function taTrashRemovePair(record){
 const owner=taOwner();if(!owner||owner!==record.owner||busy||taDeleteActive())return;
 if(!await techConfirm({title:'Delete Word and PDF from Recycle Bin?',name:record.name,message:'Remove both recovery copies and move their matching original Google Drive documents to Drive Trash. If a file cannot be verified, its recovery copy remains available.',accept:'Delete both files',tone:'danger'})||owner!==taOwner()||busy||taDeleteActive())return;
 const job=taDeleteBegin('Removing Word and PDF…',[],record.pairedRecords.map(r=>r.id));if(!job)return;
 let removed=0;const errors=[];
 try{const pair=await taTrashCurrentPair(record);for(const r of pair){
  try{taDeleteCheck(job);if(typeof window.techTrashArchivedDriveReport!=='function')throw Error('Refresh TechApp to enable Drive deletion.');await window.techTrashArchivedDriveReport(r);taDeleteCheck(job);await taRecoveryDelete(r);removed++;}catch(e){errors.push(r.name+': '+e.message);}
 }
 techToast('Removed '+removed+' of '+pair.length+' files.'+(errors.length?' Remaining copies retained. '+errors.join(' '):''),errors.length?'error':'ok');
 }catch(e){techToast(e.message,'error');}finally{taDeleteEnd(job);}
}
function taTrashReportType(record){const parts=String(record.path||'').split('/');return savedReportType({category:parts.length>=5?parts[parts.length-2]:'',name:record.name})||'OTHER';}
function taTrashExplorer(host,rows,total,owner,view,initial={}){
 rows=taTrashDisplayRows(rows);
 const valid=()=>owner===taOwner()&&view===taRecoveryView&&$('taWorkspaceDialog').open;
 const shell=element('div',undefined,'ta-trash-explorer'),sidebar=element('nav',undefined,'ta-trash-explorer-nav'),content=element('section',undefined,'ta-trash-explorer-content');
 sidebar.setAttribute('aria-label','Deleted report types');sidebar.append(element('div','DELETED REPORTS','ta-trash-explorer-label'));
 const nav=element('div',undefined,'ta-trash-explorer-links'),toolbar=element('div',undefined,'ta-trash-explorer-toolbar'),searchBox=element('div',undefined,'ta-trash-explorer-search'),search=element('input'),icon=element('span',undefined,'ta-trash-search-icon');
 icon.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>';
 search.type='search';search.id='taTrashSearch';search.placeholder='Search deleted files…';search.setAttribute('aria-label','Search deleted files');search.autocomplete='off';search.value=initial.query||'';searchBox.append(icon,search);toolbar.append(searchBox);
 const heading=element('div',undefined,'ta-trash-explorer-heading'),title=element('strong'),count=element('span',undefined,'ta-trash-explorer-count');count.setAttribute('role','status');heading.append(title,count);
 const list=element('div',undefined,'ta-trash-explorer-list'),foot=element('div',undefined,'ta-trash-explorer-foot');
 const types=[['ALL','All files'],...Object.entries(reportTypes)];const groups=new Map();for(const record of rows){const key=taTrashReportType(record);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(record);}if(groups.has('OTHER'))types.push(['OTHER','Other files']);
 let selected=types.some(([k])=>k===initial.category)?initial.category:'ALL';
 const controls=new Map();
 for(const [key,label] of types){const b=element('button',undefined,'ta-trash-explorer-link');b.type='button';b.dataset.category=key;b.append(key==='ALL'?actionMenuIcon('Delete'):taDailySearchFolderIcon(),element('span',label),element('small',String(key==='ALL'?rows.length:(groups.get(key)||[]).length)));b.onclick=()=>{if(!valid())return;selected=key;render();};controls.set(key,b);nav.append(b);}
 const storage=element('div',undefined,'ta-trash-explorer-storage'),meter=element('progress');meter.max=TA_RECOVERY_LIMIT;meter.value=Math.min(total,TA_RECOVERY_LIMIT);meter.setAttribute('aria-label','Local recovery storage used');storage.append(element('span','Recovery storage'),element('small',formatSize(total)+' / 100 MB'),meter);sidebar.append(nav,storage);
 foot.append(element('span','Recovery copies are local to this device. Retained for up to 30 days.'),element('span',rows.length+' deleted '+(rows.length===1?'file':'files')));
 content.append(toolbar,heading,list,foot);shell.append(sidebar,content);host.append(shell);
 function render(){
  if(actionAnchor?.closest('.ta-trash-explorer'))closeActionMenu();
  for(const [key,b] of controls){b.setAttribute('aria-pressed',String(key===selected));b.classList.toggle('selected',key===selected);}
  shell.dataset.category=selected;title.textContent=types.find(([k])=>k===selected)?.[1]||'All files';
  const pool=selected==='ALL'?rows:groups.get(selected)||[],query=taDailySearchNormalize(search.value),visible=pool.filter(r=>taReportSearchFields(query,r.name,r.site,reportTypes[taTrashReportType(r)]||'',new Date(r.created).toLocaleDateString()));
  count.textContent=visible.length+' '+(visible.length===1?'file':'files');list.replaceChildren();
  if(!visible.length){const empty=element('div',undefined,'ta-trash-explorer-empty');empty.append(actionMenuIcon('Delete'),element('strong',rows.length?'No matching deleted files':'Recycle Bin is empty'),element('small',rows.length?'Choose another report type or clear your search.':'Deleted reports will appear here.'));list.append(empty);return;}
  for(const record of visible){
   const row=element('article',undefined,'ta-trash-explorer-row'),copy=element('div',undefined,'ta-trash-explorer-copy'),name=element('strong',record.name),meta=element('small',record.site+' · '+formatSize(record.pairedRecords?record.pairedRecords.reduce((n,r)=>n+r.blob.size,0):record.blob.size)+' · Deleted '+new Date(record.created).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})),expiry=element('small',Math.max(0,Math.ceil((record.created+TA_TRASH_TTL-Date.now())/86400000))+' days remaining','ta-trash-explorer-expiry');
   name.title=record.name;copy.append(name,meta,expiry);if((record.pairedRecords||[record]).some(r=>r.state==='staged'))copy.append(element('small','Original operation unconfirmed','ta-trash-explorer-warning'));
   // Reuse the existing recovery handlers, including all confirmations and Drive safety checks.
   const original=taRecoveryCard(record,'trash',()=>void taRecoveryOpen('trash')),downloadButton=original.querySelector('[data-trash-action="download"]'),restoreButton=original.querySelector('[data-trash-action="restore"]'),deleteButton=original.querySelector('[data-trash-action="delete"]');
   const pending=(record.pairedRecords||[record]).some(r=>taDeleteRecoveryPending(r.id)),menu=moreButton('Actions for '+record.name,()=>{if(!valid()||taDeleteActive())return;showActionMenu(menu,[{label:'Download copy',run:()=>{if(valid())downloadButton.click();}},{label:'Restore',disabled:restoreButton.disabled||busy,run:()=>{if(valid()){if(record.pairedRecords)void taTrashRestorePair(record);else restoreButton.click();}}},{label:taTrashIncludesDrive(record)?'Delete from Recycle Bin and Drive':'Delete local copy',danger:true,disabled:deleteButton.disabled||busy,run:()=>{if(valid()){if(record.pairedRecords)void taTrashRemovePair(record);else deleteButton.click();}}}]);});
   menu.dataset.trashAction='delete';menu.disabled=busy||pending||taDeleteActive();menu.classList.add('ta-trash-explorer-more');row.append(fileBadge(record.name),copy,menu);if(pending)copy.append(element('small','Deleting…','muted'));list.append(row);
  }
 }
 search.addEventListener('input',render);render();
}
async function taRecoveryOpen(mode,report=null){
 const owner=taOwner();if(!owner)return;const oldExplorer=$('taWorkspaceDialog').open&&$('taWorkspaceTitle').textContent==='Recycle Bin'&&mode==='trash'?$('taWorkspaceBody').querySelector('.ta-trash-explorer'):null,initial=oldExplorer?{category:oldExplorer.dataset.category,query:$('taTrashSearch')?.value||''}:{};const view=++taRecoveryView,title=mode==='trash'?'Recycle Bin':mode==='uploads'?'Offline Uploads':'Version History',subtitle=mode==='trash'?'Local copies on this device · Retained for up to 30 days':mode==='uploads'?'Offline Word reports · Uploads resume while signed in and online':'Saved revisions';const host=taWorkspaceOpen(title,subtitle);host.append(element('p','Loading local recovery copies…'));
 try{await taRecoveryPrune(owner);const records=await taRecoveryList(owner);if(view!==taRecoveryView||owner!==taOwner()||!$('taWorkspaceDialog').open)return;host.replaceChildren();const kind=mode==='trash'?'trash':mode==='uploads'?'upload':'version',rows=records.filter(r=>r.kind===kind&&(kind!=='version'||r.refId===report?.handle?.id));
 if(mode==='version'){ $('taWorkspaceDialog').dataset.view='version';taVersionHistoryList(host,report,rows,owner,view);return;}
 const total=records.reduce((n,r)=>n+r.blob.size,0);if(mode==='trash'){$('taWorkspaceDialog').dataset.view='trash';$('taTrashMenu').hidden=false;const all=$('taTrashDeleteAll');all.disabled=!rows.length||taDeleteActive();all.onclick=()=>void taTrashDeleteAll(owner,view,rows);taTrashExplorer(host,rows,total,owner,view,initial);return;}host.append(element('p','Local recovery storage: '+(total/1048576).toFixed(2)+' MB of 100 MB. Copies are not synchronized between devices.','muted'));if(mode==='uploads')host.append(element('p','If an upload outcome is uncertain, it is not retried automatically. Download the copy and check the cloud library before submitting again.','muted'));if(!rows.length)host.append(element('p','No '+(kind==='trash'?'deleted reports':kind==='upload'?'offline uploads':'saved prior revisions')+' on this device.'));
 for(const record of rows)host.append(taRecoveryCard(record,mode,()=>void taRecoveryOpen(mode,report)));
 }catch(e){if(view===taRecoveryView&&$('taWorkspaceDialog').open){host.replaceChildren();host.append(element('p','Local recovery unavailable: '+e.message));}}
}
async function taQueueOfflineReport(data,alsoPdf){
 const owner=taOwner();if(!owner||!sites.includes(data.site)||!validDate(data.date)){nrMessage('Sign in and select a registered site and date before queuing a report.',true);return;}
 if(!['DAILY-REPORT','TECHNICAL-REPORT'].includes(data.type)){nrMessage('Reconnect to create this report type. Keep the current form open to retain unsaved text.',true);return;}
 if(alsoPdf&&!await techConfirm({title:'Queue Word report only?',message:'PDF conversion requires a connection. Queue the Word report now, then use Save as PDF after it uploads?',accept:'Queue Word',tone:'info'}))return;
 if(owner!==taOwner()||busy||nrWorking)return;
 nrWorking=true;setBusy(true);const controls=[...document.querySelectorAll('[data-page="new-report"] input,[data-page="new-report"] select,[data-page="new-report"] button,[data-page="new-report"] textarea')],disabled=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
 try{const q={...data,createdFromTemplate:true},base=reportBase(q);if(base.length>225)throw Error('Shorten filename details.');const parent=pathFor(q).join('/'),queued=await taRecoveryList(owner),existing=window.techCloudSnapshot().rows.filter(r=>r.parent===parent&&stem(r.name).toLowerCase()===base.toLowerCase()).map(r=>r.name).concat(queued.filter(r=>r.kind==='upload'&&r.path.slice(0,r.path.lastIndexOf('/'))===parent&&stem(r.name).toLowerCase()===base.toLowerCase()).map(r=>r.name));if((existing.length||window.techappDeletedNameReserved?.(parent,base))&&!await nrConfirmExisting(base,existing))return;const f=await nrBuild(data,nrPhotos,data.type==='TECHNICAL-REPORT'?q:null);if(owner!==taOwner())throw Error('Account changed.');const parts=pathFor(q),record=taRecoveryRecord(owner,'upload',{path:parts.join('/')+'/'+base+'.docx',name:base+'.docx'},f,'pending');await taRecoveryAdd(owner,[record]);taDraftClear();taCommandBaseline();showPage('saved');techToast('Word report queued on this device. It will upload when connected and signed in.','ok');}
 catch(e){nrMessage('Could not queue offline report: '+e.message,true);}finally{controls.forEach((x,i)=>x.disabled=disabled[i]);nrWorking=false;setBusy(false);if(navigator.onLine)void taOfflinePump();}
}
async function taOfflineClaim(owner,id){return taRecoveryTx('readwrite',async store=>{const r=await idbResult(store.get(id));if(!r||r.owner!==owner||r.state!=='pending')return null;r.state='sending';await idbResult(store.put(r));return r;});}
async function taOfflineMark(record,state){await taRecoveryTx('readwrite',async store=>{const r=await idbResult(store.get(record.id));if(!r||r.owner!==record.owner)return;r.state=state;await idbResult(store.put(r));});}
async function taOfflinePump(){
 if(taRecoveryPumpBusy||busy||nrWorking||editorWorking||window.techOfflineReadOnly?.()||!navigator.onLine||document.hidden||document.querySelector('dialog[open]'))return;
 const owner=taOwner();if(!owner)return;try{window.techCloudSnapshot();}catch{return;}
 taRecoveryPumpBusy=true;let claimed=null,locked=false;try{const rows=await taRecoveryList(owner),next=rows.filter(r=>r.kind==='upload'&&r.state==='pending'&&sites.includes(r.site)).sort((a,b)=>a.created-b.created)[0];if(!next||owner!==taOwner()||busy||nrWorking||editorWorking||document.querySelector('dialog[open]'))return;
 claimed=await taOfflineClaim(owner,next.id);if(!claimed)return;if(owner!==taOwner()||busy||nrWorking||!navigator.onLine){await taOfflineMark(claimed,'pending');return;}taFileSaveBegin();locked=true;
 const parts=claimed.path.split('/').slice(0,-1);if(parts.length!==4||!sites.includes(parts[0]))throw Error('Original site is unavailable.');
 // Claim is durable before the write. An uncertain network result is never retried automatically.
 const saved=await saveCloudReport(parts,stem(claimed.name),[{ext:'.docx',blob:claimed.blob}]);
 await taOfflineMark(claimed,'confirmed');await taRecoveryDelete({...claimed,state:'confirmed'});try{await refreshLibrary();}catch(e){console.warn('Offline upload confirmed; library refresh failed:',e.message);}techToast('Offline report uploaded: '+saved.names[0],'ok');
 }catch(e){if(claimed){try{await taOfflineMark(claimed,'uncertain');}catch{}techToast('Offline upload not confirmed. Copy retained; check Offline Uploads.','error');}console.warn('Offline queue:',e.message);}finally{if(locked)taFileSaveEnd();taRecoveryPumpBusy=false;}
}
window.addEventListener('online',()=>void taOfflinePump());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void taOfflinePump();});setInterval(()=>void taOfflinePump(),20000);
$('taWorkspaceDialog').addEventListener('close',()=>{taRecoveryView++;});

