for(const b of $('taWorkspace').querySelectorAll('[data-workspace]'))b.onclick=()=>{if(busy||!taOwner())return;if(b.dataset.workspace==='parking'){taWorkspaceParking();if($('taWorkspaceDialog').open)taFolderNoticeClear($('taWorkspaceSite').value,'parking');}else if(b.dataset.workspace==='warranty'){taWorkspaceWarranty();}else if(b.dataset.workspace==='equipment')void taWorkspaceEquipment(b.dataset.workspace);else if(b.dataset.workspace==='trash'||b.dataset.workspace==='uploads'){void Promise.resolve(taRecoveryOpen(b.dataset.workspace)).then(()=>{if(b.dataset.workspace==='trash'&&$('taWorkspaceDialog').open){const s=taFolderNoticeLoad(taFolderNoticeAccount());if(s)for(const site of sites)taFolderNoticeClear(site,'trash');}});}else void taWorkspaceIncidents(b.dataset.workspace);};
$('taSmartBell').onclick=()=>{if(busy||!taOwner())return;const site=$('filter').value;if(!sites.includes(site)){techToast('Select a registered site first.','info');return;}$('techAccountMenu').open=false;taSyncWorkspaceSites(true);$('taWorkspaceSite').value=site;void taWorkspaceEquipment('notifications');};
$('taReviewOpen').onclick=taReviewOpen;$('editorReview').onclick=taEditorReviewOpen;$('taReviewClose').onclick=$('taReviewCancel').onclick=()=>$('taReviewDialog').close();$('taReviewDialog').addEventListener('close',()=>{taReviewRun=null;$('taReviewGemini').disabled=$('taReviewGroq').disabled=false;});$('taReviewGemini').onclick=()=>void taReviewGenerate('gemini');$('taReviewGroq').onclick=()=>void taReviewGenerate('groq');$('taReviewApply').onclick=taReviewApply;
window.taDraftFlush=taDraftFlush;window.taDraftBaseline=taDraftBaseline;window.taDraftClear=taDraftClear;
$('taWorkspaceSite').addEventListener('change',taFolderNoticePaint);
new MutationObserver(()=>{if(taFolderNoticeAccount())taFolderNoticeObserve();else taFolderNoticePaint();}).observe(document.body,{attributes:true,attributeFilter:['class']});
window.addEventListener('online',()=>{void taFolderNoticeCheckPending();});



// Refresh derived report views after confirmed library changes.
function taLiveWorkspaceKey(site){
 const owner=taOwner();if(!owner||!sites.includes(site))return '';
 const reports=library.filter(r=>r.site===site&&!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(r))&&fileFormat(r.name)!=='Other'&&!taDeletePathPending(r.path)).map(r=>[r.path,taReportIndexRevision(r)]).sort();
 let warranty=null;try{const r=window.techCloudSnapshot().rows.find(r=>r.path===browserPath(site,TA_WARRANTY_FILE));if(r)warranty=[r.id,r.modified,r.cloudId];}catch{}
 return JSON.stringify([owner,site,localDate(),reports,warranty]);
}
function taLiveWorkspaceCanRefresh(){
 const d=$('taWorkspaceDialog'),supported=['pending','analytics','notifications','equipment'];
 if(d.open&&(!supported.includes(d.dataset.view)||$('taWorkspaceBody').querySelector('.ta-category-list')))return false;
 return ![...document.querySelectorAll('dialog[open]')].some(x=>x.id!=='reportDialog'&&!(d.open&&([d.id,'taUnreadReportsDialog'].includes(x.id)||(x.id==='taUnclassifiedTraceDialog'&&x.taLiveReview?.owner===taOwner()&&x.taLiveReview?.site===$('taWorkspaceSite').value))));
}
window.taLiveWorkspaceCanRefresh=taLiveWorkspaceCanRefresh;
let taLiveTimer=0,taLiveRunning=false,taLiveAgain=false,taLiveForced=false;
function taLiveSchedule(){clearTimeout(taLiveTimer);taLiveTimer=setTimeout(()=>void taLiveRefresh(),120);}
async function taLiveRefresh(force=false){
 if(force)taLiveForced=true;
 if(taLiveRunning){taLiveAgain=true;return;}
 const d=$('taWorkspaceDialog'),host=$('taWorkspaceBody'),view=d.dataset.view,site=$('taWorkspaceSite').value,owner=taOwner();
 if(!d.open||!['pending','analytics','notifications','equipment'].includes(view)||!owner||busy||editSession||!taLiveWorkspaceCanRefresh())return;
 const key=taLiveWorkspaceKey(site);if(!key||(!taLiveForced&&key===d.dataset.liveKey))return;taLiveForced=false;
 const nextEpoch=taWorkspaceEpoch+1;
 const inputs=[...host.querySelectorAll('input[type="search"],select')].map(el=>({id:el.id,label:el.getAttribute('aria-label'),value:el.value})).filter(x=>x.id||x.label);
 const filter=host.querySelector('.ta-notify-filters')?.value||'all',scroll=host.scrollTop,unread=$('taUnreadReportsDialog'),paths=unread?.taLivePaths||[],review=$('taUnclassifiedTraceDialog'),reviewContext=review?.taLiveReview,reviewSearch=reviewContext?review.querySelector('input[type="search"]')?.value||'':'';
 taLiveRunning=true;
 try{
  if(unread?.open){unread.close();unread.remove();}
  if(reviewContext&&review.open){review.close();review.remove();}
  if(view==='pending'||view==='analytics')await taWorkspaceIncidents(view);
  else await taWorkspaceEquipment(view,filter);
  if(!d.open||d.dataset.view!==view||owner!==taOwner()||site!==$('taWorkspaceSite').value||taWorkspaceEpoch!==nextEpoch)return;
  for(const x of inputs){const el=[...host.querySelectorAll('input[type="search"],select')].find(e=>x.id?e.id===x.id:e.getAttribute('aria-label')===x.label);if(!el)continue;if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===x.value))continue;el.value=x.value;el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));}
  host.scrollTop=scroll;
  if(reviewContext&&Array.isArray(host.taLiveItems)&&!busy&&!$('taUnclassifiedTraceDialog')){
   const remaining=taLiveReviewItems(host.taLiveItems,reviewContext);
   if(remaining.length){taOpenUnclassifiedTrace(remaining,site,reviewContext.year,reviewContext.month,true);const input=$('taUnclassifiedTraceDialog')?.querySelector('input[type="search"]');if(input){input.value=reviewSearch;input.dispatchEvent(new Event('input',{bubbles:true}));}}
  }
  if(unread&&Array.isArray(host.taLiveItems)&&!busy&&!$('taUnreadReportsDialog')){
   const items=host.taLiveItems.filter(x=>(x.reason==='Word details could not be read'||x.reason==='No DOCX copy available')&&(view==='pending'||paths.includes(x.r.path)));
   const epoch=taWorkspaceEpoch,valid=()=>d.open&&epoch===taWorkspaceEpoch&&owner===taOwner()&&site===$('taWorkspaceSite').value;
   taOpenUnreadReports(items,site,owner,valid,view==='notifications'?()=>taWorkspaceEquipment(view,filter):null);
  }
 }catch(e){console.warn('Live workspace refresh:',e.message);}
 finally{taLiveRunning=false;if(taLiveAgain){taLiveAgain=false;taLiveSchedule();}}
}
window.taVerifyReviewAfterSave=async(site,path,id,owner)=>{
 if(!owner||owner!==taOwner()||!sites.includes(site))return null;
 try{
  const row=library.find(r=>r.site===site&&r.path===path&&(!id||r.handle?.id===id));
  if(!row)return {reason:'Saved report could not yet be located for verification'};
  const revision=taReportIndexRevision(row),valid=()=>owner===taOwner()&&library.some(r=>r.path===path&&r.site===site&&taReportIndexRevision(r)===revision);
  const result=await taVerifyReviewRecord(row,owner,valid);if(!result||!valid())return null;
  const workspace=$('taWorkspaceDialog'),active=workspace.open&&$('taWorkspaceSite').value===site&&['pending','analytics','notifications','equipment'].includes(workspace.dataset.view);
  if(active)await taLiveRefresh(true);
  // The bell is independent of the workspace: update it even when the user edits from Home.
  if(valid()&&$('filter').value===site){
   const rows=library.filter(r=>r.site===site&&!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(r))&&fileFormat(r.name)!=='Other'&&!taDeletePathPending(r.path));
   const snapshot=taAnalyticsSnapshotKey(rows,owner),stillCurrent=()=>valid()&&$('filter').value===site&&taAnalyticsSnapshotKey(library.filter(r=>r.site===site&&!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(r))&&fileFormat(r.name)!=='Other'&&!taDeletePathPending(r.path)),owner)===snapshot;
   const items=await taAnalyticsCollect(rows,owner,stillCurrent);if(stillCurrent())await taSmartRefreshBadge(items,site,owner,stillCurrent);
  }
  return result;
 }catch(e){console.warn('Saved report review verification:',e.message);return {reason:'Could not verify the saved report; existing alerts retained'};}
};
window.addEventListener('ta-library-rows-updated',taLiveSchedule);
window.addEventListener('techapp-workspace-ready',taLiveSchedule);
window.addEventListener('ta-warranty-updated',taLiveSchedule);
window.addEventListener('online',taLiveSchedule);
document.addEventListener('close',taLiveSchedule,true);
$('taWorkspaceSite').addEventListener('change',taLiveSchedule);

// A downward swipe on the notification header closes only the notification sheet.
(()=>{const d=$('taWorkspaceDialog'),h=d.querySelector('.ta-w-head');let start=null;const mobile=()=>matchMedia('(max-width:760px)').matches||document.documentElement.classList.contains('ta-mobile-installed');h.addEventListener('touchstart',e=>{start=d.open&&d.dataset.view==='notifications'&&mobile()&&e.touches.length===1&&!e.target.closest('button')?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;},{passive:true});h.addEventListener('touchend',e=>{const p=e.changedTouches[0],s=start;start=null;if(s&&p&&d.open&&d.dataset.view==='notifications'&&p.clientY-s.y>65&&Math.abs(p.clientX-s.x)<45)$('taWorkspaceClose').click();},{passive:true});h.addEventListener('touchcancel',()=>{start=null;});})();
