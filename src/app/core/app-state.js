
'use strict';
const $=id=>document.getElementById(id), reportTypes={'DAILY-REPORT':'Daily Report','PMS':'PMS','TECHNICAL-REPORT':'Technical Report','WEEKLY-MONITORING':'Weekly Monitoring'};
let root=null, queue=[], library=[], sites=[], busy=false, aiState='unavailable', aiSession=null, pickerSite='', uploadTarget='', categoryFilter='Word', reportFilter='';
var taUploadStep=1,taUploadCurrent=null;
let folderYear='',folderMonth='',folderLocation='',folderEquipment=null;
let taVirtualEquipment=null;

const cloudUi={active:false,rows:[],deletePath:'',message:''};
var taDeleteJob=null;
const taDeleteQueue=[];
function taDeleteActive(){return !!taDeleteJob||taDeleteQueue.length>0;}
function taDeleteJobs(){return taDeleteJob?[taDeleteJob,...taDeleteQueue]:[...taDeleteQueue];}
function taDeletePathPending(path){return taDeleteJobs().some(job=>job.paths.has(path)||!!job.site&&(path===job.site||path.startsWith(job.site+'/')));}
function taDeleteRecoveryPending(id){return taDeleteJobs().some(job=>job.recovery.has(id));}
function taDeleteReportBlocked(){return !!taDeleteJob&&!taDeleteJob.reportQueue;}
function taDeletePaint(){const n=$('taDeleteStatus');if(n){n.hidden=!taDeleteActive();n.textContent=taDeleteJob?(taDeleteQueue.length?taDeleteJob.message+' · '+taDeleteQueue.length+' queued':taDeleteJob.message):'';}const all=$('taTrashDeleteAll');if(all&&taDeleteActive())all.disabled=true;}
function taDeleteBegin(message,paths=[],recovery=[],site=''){if(taDeleteActive()){notice('A deletion is already in progress. You can continue using TechApp.','warning');return null;}const owner=taOwner();if(!owner)return null;const job={owner,root,paths:new Set(paths),recovery:new Set(recovery),site,message};taDeleteJob=job;taDeletePaint();return job;}
function taDeleteEnqueueReport(message,paths){const owner=taOwner();if(!owner||!root)return null;if(taDeleteReportBlocked()){notice('Finish the current folder, site or Recycle Bin deletion first.','warning');return null;}if(paths.some(taDeletePathPending)){notice('A selected report is already queued for deletion.','warning');return null;}if(taDeleteJob&&(taDeleteJob.owner!==owner||taDeleteJob.root!==root)){notice('The previous account deletion must finish first.','warning');return null;}const job={owner,root,paths:new Set(paths),recovery:new Set(),site:'',message,reportQueue:true};if(taDeleteJob){job.ready=new Promise(resolve=>{job.start=resolve;});taDeleteQueue.push(job);}else{job.ready=Promise.resolve();taDeleteJob=job;}taDeletePaint();return job;}
function taDeleteCheck(job){if(taDeleteJob!==job||job.owner!==taOwner()||job.root!==root)throw Error('Account or library changed. Deletion stopped.');}
function taDeleteEnd(job){if(taDeleteJob!==job)return;taDeleteJob=taDeleteQueue.shift()||null;taDeletePaint();taDeleteJob?.start?.();if(job.owner===taOwner()&&job.root===root){try{refreshLibraryRows();}catch(e){console.warn('Deletion library refresh:',e.message);}try{renderSites();renderLibrary();}catch(e){console.warn('Deletion view refresh:',e.message);}if($('taWorkspaceDialog').open&&$('taWorkspaceTitle').textContent==='Recycle Bin')void taRecoveryOpen('trash');}}
window.techappDeleteActive=taDeleteActive;
document.addEventListener('click',e=>{if(taDeleteActive()&&e.target.closest?.('#renderDisconnect')){e.preventDefault();e.stopImmediatePropagation();notice('Deletion in progress. Sign out after it finishes.','warning');}},true);
window.addEventListener('beforeunload',e=>{if(taDeleteActive()){e.preventDefault();e.returnValue='';}});

function countLogicalReports(rows){
 // Pair Word/PDF versions only within the same stored folder and exact report basename (including copy suffix).
 const groups=new Map();let standalone=0;
 for(const r of rows){const format=fileFormat(r.name);if(format!=='Word'&&format!=='PDF'){standalone++;continue;}const parent=r.path?r.path.slice(0,r.path.lastIndexOf('/')):JSON.stringify([r.site,r.year,r.month,r.category]);const key=JSON.stringify([parent,stem(r.name).toLowerCase()]);const counts=groups.get(key)||{Word:0,PDF:0};counts[format]++;groups.set(key,counts);}
 return standalone+[...groups.values()].reduce((n,c)=>n+Math.max(c.Word,c.PDF),0);
}
function visibleLibrary(){const confirmed=library.filter(r=>r.path!==cloudUi.deletePath&&!taDeletePathPending(r.path));const existing=new Set(confirmed.map(r=>r.path));return confirmed.concat(cloudUi.rows.filter(r=>!existing.has(r.path)));}
function cloudBrowseBlocked(){return busy&&!cloudUi.active&&!nrSaveInProgress();}
function paintCloudPending(){for(const id of ['cloudPendingHeader','cloudPendingReport']){const node=$(id);node.textContent=cloudUi.message;node.hidden=!cloudUi.active||!cloudUi.message||(id==='cloudPendingReport'?!$('reportDialog').open:$('reportDialog').open);}}
function redrawPending(){paintCloudPending();renderSites();renderLibrary();}
function setCloudPending({rows=[],deletePath='',message}){Object.assign(cloudUi,{active:true,rows,deletePath,message});}
function finishCloudPending(){Object.assign(cloudUi,{active:false,rows:[],deletePath:'',message:''});paintCloudPending();}
function pendingReportRows(parts,base,outputs,exact=false){
 const parent=parts.join('/'),snapshot=window.techCloudSnapshot(),seen=new Set(snapshot.rows.filter(r=>r.parent===parent).map(r=>stem(r.name).toLowerCase()));
 let name=base,i=2;if(!exact)while(seen.has(name.toLowerCase())||window.techappDeletedNameReserved?.(parent,name))name=base+'_COPY-'+i++;
 return outputs.map(({ext})=>({name:name+ext.toLowerCase(),site:parts[0],year:parts[1],month:parts[2],category:parts[3],path:parent+'/'+name+ext.toLowerCase(),modified:Date.now(),pending:true}));
}
function presentPendingReport(parts,base,outputs,type,focus=true,exact=false){
 const rows=pendingReportRows(parts,base,outputs,exact);
 setCloudPending({rows,message:'Saving '+rows.length+' file'+(rows.length===1?'':'s')+' to Google Drive… You can browse while saving.'});
 if(focus){showPage('saved');selectLibrarySite(parts[0]);reportFilter=type;folderOpenReportName(type,parts[0],rows[0]?.name||base);categoryFilter=type==='WEEKLY-MONITORING'?'Excel':rows.some(r=>fileFormat(r.name)==='Word')?'Word':'PDF';$('search').value='';$('yearFilter').value='';$('monthFilter').value='';}
 redrawPending();
}
async function saveReportWithPending(parts,base,outputs,type,confirmDuplicate=false){window.techCloudPrime?.();
 presentPendingReport(parts,base,outputs,type,false);
 try{const saved=await saveCloudReport(parts,base,outputs,confirmDuplicate);cloudUi.rows=[];cloudUi.message='File saved to Google Drive.';try{refreshLibraryRows();redrawPending();}catch(e){console.warn('Confirmed save; view refresh:',e.message);}return saved;}
 catch(e){cloudUi.rows=[];cloudUi.message='Save could not be confirmed.';redrawPending();throw e;}
}
async function savePdfWithPending(dir,name,blob,type){window.techCloudPrime?.();
 const parts=dir.path.split('/');
 presentPendingReport(parts,stem(name),[{ext:extOf(name)}],type,false,true);
 try{await saveNewCloudFile(dir,name,blob);cloudUi.rows=[];cloudUi.message='PDF saved to Google Drive.';try{refreshLibraryRows();redrawPending();}catch(e){console.warn('Confirmed PDF save; view refresh:',e.message);}}
 catch(e){cloudUi.rows=[];cloudUi.message='PDF save could not be confirmed.';redrawPending();throw e;}
}
window.addEventListener('beforeunload',e=>{if(cloudUi.active){e.preventDefault();e.returnValue='';}});

const element=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x};

// Shared status notifications; inline messages remain available for context and accessibility.
// Shared notification host follows the active modal, so messages survive dialog transitions.
let techToastHost=null;
const techToastDialogs=[];
function techToastTrack(dialog){
 const at=techToastDialogs.indexOf(dialog);if(at>=0)techToastDialogs.splice(at,1);
 if(dialog.open)techToastDialogs.push(dialog);
}
function techToastMount(){
 if(!techToastHost)return;
 const parent=techToastDialogs.filter(d=>d.open&&d.isConnected).at(-1)||document.activeElement?.closest('dialog[open]')||[...document.querySelectorAll('dialog[open]')].at(-1)||document.body;
 if(techToastHost.parentElement!==parent)parent.append(techToastHost);
}
const techToastObserver=new MutationObserver(records=>{
 for(const record of records)if(record.target.tagName==='DIALOG')techToastTrack(record.target);
 techToastMount();paintCloudPending();
});
for(const dialog of document.querySelectorAll('dialog')){
 techToastObserver.observe(dialog,{attributes:true,attributeFilter:['open']});
 if(dialog.open)techToastTrack(dialog);
}
function techToast(message,kind='info'){
 const text=String(message||'').trim();if(!text)return;
 const level=kind==='ok'||kind==='success'?'success':kind==='error'?'error':kind==='warning'?'warning':'info';
 if(!techToastHost){techToastHost=element('div',undefined,'tech-toast-host');techToastHost.setAttribute('aria-label','Notifications');}
 techToastMount();
 const existing=[...techToastHost.children].find(n=>n.dataset.message===text&&n.dataset.kind===level);
 if(existing){existing.techToastRestart?.();return;}
 const card=element('div',undefined,'tech-toast');card.dataset.kind=level;card.dataset.message=text;
 const mark=element('span',undefined,'tech-toast-mark');mark.setAttribute('aria-hidden','true');
 const paths={success:'M5 12l4 4L19 6',error:'M12 7v6m0 4v.1',warning:'M12 7v6m0 4v.1',info:'M12 11v6m0-10v.1'};
 mark.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[level]+'"/></svg>';
 const body=element('div',undefined,'tech-toast-text');body.setAttribute('role',level==='error'?'alert':'status');body.setAttribute('aria-atomic','true');
 body.append(element('strong',level==='success'?'Success':level==='error'?'Action needed':level==='warning'?'Please review':'Notice'),element('span',text));
 const close=element('button','×','tech-toast-close');close.type='button';close.setAttribute('aria-label','Dismiss notification');
 let timer;const duration=level==='error'?12000:level==='warning'?9000:5500;
 const dismiss=()=>{clearTimeout(timer);card.remove();};const restart=()=>{clearTimeout(timer);timer=setTimeout(dismiss,duration);};
 card.techToastDismiss=dismiss;card.techToastRestart=restart;close.onclick=dismiss;
 card.append(mark,body,close);techToastHost.append(card);
 while(techToastHost.children.length>1)techToastHost.firstElementChild.techToastDismiss();
 restart();card.addEventListener('pointerenter',()=>clearTimeout(timer));card.addEventListener('pointerleave',restart);
 card.addEventListener('focusin',()=>clearTimeout(timer));card.addEventListener('focusout',e=>{if(!card.contains(e.relatedTarget))restart();});
}
window.techToast=techToast;

let noticeTimer;
function dismissNotice(){clearTimeout(noticeTimer);for(const id of ['status','reportNotice'])$(id).hidden=true;}
function notice(text,kind=''){dismissNotice();if(!text)return;if(['ok','error','warning','success'].includes(kind)){techToast(text,kind);return;}if(cloudUi.active)return;const n=$($('reportDialog').open?'reportNotice':'status');n.textContent=text;n.className='status';n.hidden=false;noticeTimer=setTimeout(dismissNotice,6000);}
$('status').addEventListener('click',dismissNotice);$('reportNotice').addEventListener('click',dismissNotice);
async function taUploadOutputFile(q,name){
 const ext=extOf(name).toLowerCase(),word=q.wordFile,pdf=q.pdfFile,excel=q.excelFile;
 let blob;
 if(ext==='.pdf')blob=pdf||(word?await convertWord(word):null);
 else if(ext==='.xlsx')blob=excel;
 else if(word&&ext===extOf(word.name).toLowerCase())blob=word;
 if(!(blob instanceof Blob)||!blob.size)throw Error('The selected output is unavailable or empty.');
 return new File([blob],name,{type:blob.type});
}
async function taUploadOutputPreview(q,name){
 if(busy||!queue.includes(q)||$('savedPreview').open)return;
 await showSavedPreview({name,handle:{getFile:()=>taUploadOutputFile(q,name)}});
}
async function taUploadOutputDownload(q,name){
 if(busy||taUploadStep!==3||!queue.includes(q)||!outputNames(q).includes(name))return;
 setBusy(true);
 try{
  const file=await taUploadOutputFile(q,name);
  if(!queue.includes(q)||taUploadStep!==3)throw Error('The upload changed. Review the report again.');
  download(file,name);
  notice('Download requested: '+name+'.','ok');
 }catch(e){notice('Download failed: '+e.message,'error');}
 finally{setBusy(false);}
}
function taUploadFilename(q,step){
 const file=q.wordFile||q.pdfFile||q.excelFile||q.file,original=file?.name||'Report';
 const names=step===3?outputNames(q):[],host=$('taUploadName');
 host.replaceChildren();
 if(step===3&&names.length){
  const head=element('div',undefined,'up-combined-head'),icon=element('span',undefined,'ta-upload-file-icon'),copy=element('div',undefined,'up-combined-copy'),check=element('span',undefined,'up-combined-check');
  icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8l5 5v13H8zM16 3v5h5M4 7H3v13a1 1 0 0 0 1 1M11 12h7M11 16h7"/></svg>';
  check.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>';
  const title=q.type==='TECHNICAL-REPORT'?(String(q.subject||'').trim()||reportTypes[q.type]||'Technical Report'):(reportTypes[q.type]||'Report');
  const date=validDate(q.date)?new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(q.date+'T00:00:00Z')):q.date||'';
  copy.append(element('strong',title,'up-combined-title'),element('div',[q.site,q.location,date].filter(Boolean).join(' · '),'up-combined-details'));
  head.append(icon,copy,check);
  const files=element('div',undefined,'up-combined-files');
  for(const name of names){
   const kind=fileFormat(name),row=element('div',undefined,'up-combined-option'),glyph=element('span',undefined,'up-combined-glyph'),label=element('div',undefined,'up-combined-label'),view=actionIcon('preview','Preview '+kind+' — '+name,'up-output-view'),dl=actionIcon('download','Download '+kind+' — '+name,'up-output-view up-output-download');
   glyph.append(documentGlyph(kind));label.append(element('strong',kind),element('small',name,'up-output-name'));
   row.title=name;view.disabled=dl.disabled=busy;view.onclick=()=>taUploadOutputPreview(q,name);dl.onclick=()=>taUploadOutputDownload(q,name);row.append(glyph,label,view,dl);files.append(row);
  }
  host.append(head,files);
 }else host.textContent=step===3?reportBase(q):original;
 $('taUploadResumeName').textContent=original;
 $('taUploadMeta').textContent=step===3?(names.length?names.length+' '+(names.length===1?'file':'files')+' ready to save':'Ready to save'):(file?formatSize(file.size)+' · ':'')+'Ready for review';
}
function taUploadSync(){
 const panel=$('importPanel');if(!panel)return;const q=queue[0]||null;
 if(q!==taUploadCurrent){taUploadCurrent=q;taUploadStep=q?2:1;}
 if(!q)taUploadStep=1;const step=taUploadStep;panel.dataset.uploadStep=String(step);
 for(const item of panel.querySelectorAll('.ta-upload-steps li')){const n=Number(item.dataset.step);item.classList.toggle('is-done',n<step);item.classList.toggle('is-current',n===step);item.querySelector('.ta-step-number').textContent=n<step?'✓':String(n);if(n===step)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');}
 $('taUploadPick').hidden=step!==1;$('taUploadReview').hidden=step===1;$('taUploadResume').hidden=!q;$('taUploadResumeButton').disabled=busy;$('taUploadCreateSite').hidden=!!sites.length;
 $('taUploadHeading').textContent=step===3?'Save your report':'Review report information';$('taUploadBack').hidden=step===1;$('taUploadBack').disabled=busy;$('taUploadAIReview').hidden=step!==2||!q||!upSupported(q);$('taUploadAIReview').disabled=busy||!q||!upSupported(q);$('taUploadContinue').hidden=step!==2;$('taUploadContinue').disabled=busy||!q;$('save').hidden=step!==3;$('clear').hidden=step!==1||!q;$('taUploadSummary').hidden=step!==3;
 $('clear').disabled=busy||!q;$('save').disabled=busy||!q||!root;
 if(q){upFileActions(q);taUploadFilename(q,step);if(step===3){const host=$('taUploadSummary');host.replaceChildren();for(const [label,value] of [['Report type',reportTypes[q.type]||q.type],['Site',q.site],['Date of service',q.date],['Location',q.type==='TECHNICAL-REPORT'?q.location:''],['Subject',q.type==='TECHNICAL-REPORT'?q.subject:'']]){if(!value)continue;const row=element('div',undefined,'ta-upload-summary-row');row.append(element('span',label),element('strong',value));host.append(row);}}}
}
async function taUploadGo(step){if(busy||!queue.length)return;if(step===3){const m=queue.flatMap(q=>missing(q));if(m.length){notice('Review report: '+[...new Set(m)].join(', ')+'.','error');return;}const q=queue[0];setBusy(true);let ok=false;try{ok=await upPrepare(q);}catch(e){notice(e.message,'error');}finally{setBusy(false);}if(!ok||queue[0]!==q)return;renderQueue();}taUploadStep=step;taUploadSync();if(!document.querySelector('[data-page="import"]').hidden)window.scrollTo({top:0,behavior:'instant'});}
var taCommandFormOwner='',taCommandFormBaseline='';
function taCommandSite(){const page=document.querySelector('[data-page="new-report"]');return page&&!page.hidden?$('nrSite').value:$('filter').value;}
function taCommandFormSnapshot(){const p=document.querySelector('[data-page="new-report"]');return JSON.stringify({fields:[...p.querySelectorAll('input,select,textarea')].filter(x=>!x.readOnly&&x.type!=='hidden').map(x=>[x.id,x.type==='checkbox'||x.type==='radio'?x.checked:x.type==='file'?[...x.files].map(f=>[f.name,f.size,f.lastModified]):x.value]),location:ndLocation,technicalLocation:nrState.location,photoLayout:nrPhotoMode(),photos:Object.values(nrPhotos).map(v=>v?.url||'')});}
function taCommandBaseline(){taCommandFormOwner=taOwner();taCommandFormBaseline=taCommandFormSnapshot();}
function taCommandResume(){return !!taCommandFormOwner&&taCommandFormOwner===taOwner()&&taCommandFormBaseline!==taCommandFormSnapshot()&&sites.includes($('nrSite').value);}
function taWorkspaceBrowseBlocked(){return busy&&!nrSaveInProgress();}
function taHomeCommandControls(){
 const panel=document.getElementById('taHomeCommand');if(!panel)return;
 const hasSite=!!root&&sites.includes(taCommandSite());
 const create=document.getElementById('taHomeCreate'),active=!document.querySelector('[data-page="new-report"]').hidden;create.disabled=nrFormBlocked()||!root||!sites.length; if(active)create.setAttribute('aria-current','page');else create.removeAttribute('aria-current');
 document.getElementById('taHomeUpload').disabled=busy||!root;
 for(const b of panel.querySelectorAll('[data-home-workspace]'))b.disabled=taWorkspaceBrowseBlocked()||!root||(!hasSite&&!['trash','uploads'].includes(b.dataset.homeWorkspace));
}

function buttons(){$('createSite').disabled=busy; $('newSite').disabled=busy; $('filter').disabled=cloudBrowseBlocked()||!root||!sites.length; const replaceTechnical=queue.length===1&&!!queue[0].existingTechnical; $('browse').disabled=busy||(queue.length>0&&!replaceTechnical); $('browse').textContent=replaceTechnical?'Upload another file':'Browse file'; $('files').disabled=busy||queue.length>0; $('singleReviewHint').hidden=!queue.length; $('singleReviewHint').textContent=replaceTechnical?'Choose another Word or PDF file to restart this upload.':'Finish saving or remove the current report to upload another.'; $('drop').classList.toggle('review-locked',queue.length>0); $('clear').disabled=busy||!queue.length; $('save').disabled=busy||!queue.length||!root; $('newReport').disabled=nrFormBlocked()||!root||!sites.length;taHomeCommandControls(); document.querySelectorAll('.delete-file,.more-action').forEach(b=>b.disabled=busy);document.querySelectorAll('.mobile-site-open').forEach(b=>b.disabled=cloudBrowseBlocked());for(const id of ['reportBack','reportCloseBottom'])$(id).disabled=cloudBrowseBlocked(); taUploadSync(); }
function setBusy(v){const wasBusy=busy;busy=v;buttons();document.querySelectorAll('#queue input,#queue select,#queue button').forEach(x=>x.disabled=v||(x.dataset.ai==='1'&&aiState==='unavailable'));if(wasBusy&&!v)window.dispatchEvent(new Event('techapp-workspace-ready'));}
/* Utility extracted: clean */
/* Utility extracted: extOf */
/* Utility extracted: stem */
/* Utility extracted: localDate */
/* Utility extracted: validDate */
/* Utility extracted: detectFields */