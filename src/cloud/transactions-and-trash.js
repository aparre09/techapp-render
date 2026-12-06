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