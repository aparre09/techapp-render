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