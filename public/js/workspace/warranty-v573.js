const TA_WARRANTY_CATEGORY_FILE='.fileorg-warranty-categories.json';
function taWarrantyDisplayModes(triggers){return [...new Set((Array.isArray(triggers)?triggers:[]).map(value=>/^(replacement|installation)$/i.test(String(value).trim())?'INSTALLATION':value))];}
function taWarrantyDefaults(){return ['UPS','IR SENSOR','GP60'].map(name=>({name,keywords:[],installation:true,replacement:false}));}
function taWarrantyValidateCategories(rows){
 const clean=taCategoryValidate(rows);
 return clean.map((row,i)=>({...row,installation:rows[i].installation!==false,replacement:rows[i].replacement===true}));
}
async function taWarrantyReadCategories(record){if(!record)return taWarrantyDefaults();if(record.kind!=='file'||!(record.blob instanceof Blob)||record.blob.size>262144)throw Error('Warranty category settings unavailable.');return taWarrantyValidateCategories(JSON.parse(await record.blob.text()));}
function taWarrantyMergeMasterCategories(master,configured){const enabled=new Set(configured.filter(x=>x.installation!==false).map(x=>taCategoryKey(x.name)));return master.map(x=>({name:x.name,keywords:[],installation:enabled.has(taCategoryKey(x.name)),replacement:false}));}
async function taWarrantyRulesFromStore(store,site){const [record,masterRecord]=await Promise.all([taSharedRecord(store,TA_WARRANTY_CATEGORY_FILE),taSharedRecord(store,TA_CATEGORY_FILE)]);let master=taCategoryDefaults();if(masterRecord){if(masterRecord.kind!=='file'||!(masterRecord.blob instanceof Blob))throw Error('Equipment category settings unavailable.');master=taCategoryValidate(JSON.parse(await masterRecord.blob.text()));}const configured=await taWarrantyReadCategories(record);return {rows:taWarrantyMergeMasterCategories(master,configured),record:record||null,masterRecord:masterRecord||null};}
/* Utility extracted: taWarrantyMatch */
/* Utility extracted: taWarrantyLegacyInstallation */
/* Utility extracted: taWarrantyLegacyReplacement */
function taWarrantyCategoryTriggers(report,cat){
 if(report.mode!=='INSTALLATION'||cat.installation!==true||!report.equipmentCategory||taCategoryKey(report.equipmentCategory)===taCategoryKey('OTHER / NON-WARRANTY EQUIPMENT')||taCategoryKey(report.equipmentCategory)!==taCategoryKey(cat.name))return null;
 return {triggers:['Installation'],evidence:{label:'Equipment Category',value:report.equipmentCategory}};
}
function taWarrantyEvidence(fields,rawFields,naming,equipmentCategory,filename){
 const mode=upMode(naming?.mode)||upMode(rawFields?.Mode)||upMode(fields.Mode);
 return {mode,installation:mode==='INSTALLATION',equipmentCategory:String(equipmentCategory||'').trim(),replacementEvidence:[]};
}
function taWarrantySourceMatches(a,b){if(!a||!b)return false;if(a.fileId&&b.fileId)return a.fileId===b.fileId;if(a.path&&b.path)return a.path===b.path;return !!(a.category===b.category&&a.fingerprint&&a.fingerprint===b.fingerprint);}
// Recovery is always based on the current eligible scan, not historical rejected entries.
function taWarrantyRecoveryEntries(candidates,rows,rejected){
 return candidates.filter(c=>!rows.some(x=>taWarrantySourceMatches(x.source,c.source))).map(c=>({...c,recoveryRejected:rejected.some(x=>taWarrantySourceMatches(x.source,c.source))})).sort((a,b)=>String(a.location||'').localeCompare(String(b.location||''))||String(b.start||'').localeCompare(String(a.start||''))||a.subject.localeCompare(b.subject)||a.equipment.localeCompare(b.equipment));
}
function taWarrantyRecoveryGroups(entries){
 const groups=new Map();
 for(const entry of entries){
  const location=entry.location||'Location review',year=validDate(entry.start)?entry.start.slice(0,4):'Date review';
  if(!groups.has(location))groups.set(location,new Map());
  const years=groups.get(location);if(!years.has(year))years.set(year,[]);years.get(year).push(entry);
 }
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([location,years])=>({location,years:[...years].sort(([a],[b])=>a==='Date review'?1:b==='Date review'?-1:b.localeCompare(a)).map(([year,entries])=>({year,entries}))}));
}
function taWarrantyExpiry(start,months){if(!validDate(start))return '';const d=new Date(start+'T00:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.toISOString().slice(0,10);}
function taWarrantyConditionHistory(warranties,incidents,today=localDate()){
 const result=new Map(warranties.map(w=>[w.id,[]])),norm=v=>String(v||'').trim().replace(/\s+/g,' ').toUpperCase();
 for(const x of incidents){
  if(!x.verified||x.noIssue||x.type!=='TECHNICAL-REPORT'||upMode(x.mode)!=='DAMAGED'||!validDate(x.date)||x.date>today||!norm(x.location)||!['pending','defective','resolved'].includes(String(x.status||'').trim().toLowerCase()))continue;
  if(x.warrantyLink){const linked=warranties.find(w=>w.id===x.warrantyLink.id);if(linked&&x.warrantyLink.site===x.r?.site&&(!validDate(linked.start)||linked.start<=x.date))result.get(linked.id).push(x);continue;}
  const matches=warranties.filter(w=>{
   if(!validDate(w.start)||w.start>x.date||norm(w.location)!==norm(x.location)||!norm(w.equipment))return false;
   if((w.source?.fileId&&w.source.fileId===x.r?.handle?.id)||(w.source?.path&&w.source.path===x.r?.path))return false;
   const category=norm(x.equipmentCategory);
   if(category&&category!=='UNCLASSIFIED')return category===norm(w.equipment)||taWarrantyMatch(category,w.equipment);
   return taWarrantyMatch(x.issue,w.equipment);
  });
  if(matches.length!==1)continue;
  result.get(matches[0].id).push(x);
 }
 for(const items of result.values())items.sort((a,b)=>b.date.localeCompare(a.date)||(b.r?.modified||0)-(a.r?.modified||0));
 return result;
}
function taWarrantyCondition(items){
 const latest=items?.[0],status=String(latest?.status||'').trim().toLowerCase(),historic=taLegacyDefective(status)||String(latest?.remarks||'').includes(TA_DEFECTIVE_REMARK);
 return {latest,condition:status==='pending'?'Under troubleshooting':historic?'Defective':status==='resolved'?'Operational':'No linked incident'};
}
function taWarrantyActiveTroubleshoot(history){const latest=history?.[0];return String(latest?.status||'').trim().toLowerCase()==='pending'?latest:null;}
function taWarrantyVerifyFixedDates(expected,actual){if(!actual||actual.id!==expected.id||actual.start!==expected.start||actual.expiry!==expected.expiry)throw Error('Warranty dates changed. Reopen Warranty before saving.');return actual;}
function taWarrantyIncidentSource(incident){return incident?.r?{fileId:incident.r.handle?.id,path:incident.r.path,name:incident.r.name}:null;}
function taWarrantyCreateBlock(history,checking=false,incomplete=false){return taWarrantyActiveTroubleshoot(history)?'This unit is under troubleshooting. Resolve the active report before creating another.':checking?'Checking troubleshooting reports…':incomplete?'Troubleshooting history could not be fully verified. Rescan before creating a report.':'';}
function taWarrantyHistoryPanel(history,scanning,formatDate,view,locate){
 const section=element('section',undefined,'ta-wc-history'),heading=element('div',undefined,'ta-wc-history-head'),active=taWarrantyActiveTroubleshoot(history);
 heading.append(element('h4','Troubleshooting history','ta-wc-popup-label'),element('span',history.length+' report'+(history.length===1?'':'s'),'ta-wc-history-count'));section.append(heading);
 if(scanning||!history.length){section.append(element('p',scanning?'Checking reports…':'No troubleshooting reports yet.','ta-warranty-muted'));return section;}
 const list=element('ol',undefined,'ta-wc-history-list');
 for(const incident of history){
  const item=element('li',undefined,'ta-wc-history-item'),card=element('article',undefined,'ta-wc-history-card'),top=element('div',undefined,'ta-wc-history-meta'),status=String(incident.status||'').trim(),key=status.toLowerCase();
  item.dataset.status=key;item.dataset.active=String(incident===active);
  top.append(element('time',formatDate(incident.date)),element('span',incident===active?'Active · Pending':status||'Unknown','ta-wc-history-status'));
  card.append(top,element('strong',incident.issue||'Troubleshooting report','ta-wc-history-subject'));
  const actions=element('div',undefined,'ta-wc-history-actions'),open=element('button',undefined,'ta-wc-history-view'),find=element('button',undefined,'ta-wc-history-locate');for(const [b,label,svg,run] of [[open,'View report','<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',view],[find,'Locate file','<path d="M3 19V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v3M3 19h9"/><circle cx="16" cy="16" r="4"/><path d="m19 19 3 3"/>',locate]]){b.type='button';b.title=label;b.setAttribute('aria-label',label+': '+incident.issue);b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+svg+'</svg>';b.disabled=typeof run!=='function';b.onclick=()=>run?.(incident);actions.append(b);}card.append(actions);item.append(card);list.append(item);
 }section.append(list);return section;
}
async function taWarrantyScan(site,owner,categories,valid,progress,sourceRows=visibleLibrary(),readReport=taReadAnalyticsReport){
 const rows=sourceRows.filter(r=>r.site===site&&!r.pending&&savedReportType(r)==='TECHNICAL-REPORT'&&/\.docx$/i.test(r.name)),candidates=[],incidents=[];let cursor=0,done=0,unread=0,unclassified=0,notResolved=0,notEnabled=0;

 async function worker(){while(valid()&&cursor<rows.length){const r=rows[cursor++];try{
  const {fields,rawFields,naming,equipmentCategory,warrantyLink}=await readReport(r,owner,true),report=taWarrantyEvidence(fields,rawFields,naming,equipmentCategory,stem(r.name));
  const subject=String(fields.Subject||naming?.subject||'').trim(),location=String(fields.Location||naming?.location||'').trim(),date=serviceDateISO(String(fields['Date of Service']||''))||filenameReportDate(r.name)||'',status=String(fields.Status||'').trim();
  if(subject&&report.mode==='DAMAGED')incidents.push({r,type:'TECHNICAL-REPORT',verified:true,noIssue:false,date,location,issue:subject,status:taNormalizeReportStatus(status),remarks:taDefectiveRemarks(status,fields.Remarks),mode:report.mode,equipmentCategory,warrantyLink});
  if(warrantyLink)continue; // linked troubleshooting is not a new warranty candidate
  if(!report.installation||!report.equipmentCategory){if(!report.mode||(report.installation&&!report.equipmentCategory))unclassified++;continue;}
  if(!/^resolved$/i.test(status)){notResolved++;continue;}
  if(!categories.some(cat=>taWarrantyCategoryTriggers(report,cat))){notEnabled++;continue;}
  const action=String(fields['Action Taken']||'');
  for(const cat of categories){const matched=taWarrantyCategoryTriggers(report,cat);if(!matched)continue;const {triggers,evidence}=matched;
   const category=taDailySearchNormalize(cat.name),fileId=String(r.handle?.id||''),fingerprint=JSON.stringify([date,taDailySearchNormalize(location),taDailySearchNormalize(subject),taDailySearchNormalize(action)].map(x=>String(x)));
   const source={category,fileId,fingerprint,path:r.path,name:r.name};
   candidates.push({source,equipment:cat.name,location:location.slice(0,120),start:date,subject:subject.slice(0,220)||stem(r.name),triggers,evidence:(evidence.label+': '+evidence.value).slice(0,250)});
  }
 }catch{unread++;}finally{done++;if(valid())progress(done,rows.length);}}}
 await Promise.all(Array.from({length:Math.min(3,rows.length)},worker));
 const unique=[];for(const c of candidates.sort((a,b)=>b.start.localeCompare(a.start)||a.subject.localeCompare(b.subject)))if(!unique.some(x=>taWarrantySourceMatches(x.source,c.source)))unique.push(c);
 return {candidates:unique,incidents,unread,unclassified,notResolved,notEnabled,total:rows.length,noCategories:!categories.length,noTriggers:!!categories.length&&!categories.some(cat=>cat.installation===true)};
}
function taWarrantyReferenceRow(site,source,wordOnly=false){if(!source)return null;const rows=visibleLibrary().filter(x=>x.site===site&&!x.pending&&savedReportType(x)==='TECHNICAL-REPORT'&&(!wordOnly||fileFormat(x.name)==='Word'));return (source.fileId&&rows.find(x=>x.handle?.id===source.fileId))||rows.find(x=>x.path===source.path)||null;}
// Review notices are per account, site and installation record on this device.
const taWarrantySeenInstallations=new Set();
function taWarrantyInstallationNotice(owner,site,row,expired=false){
 if(expired||row?.newInstallation!==true||!row.source||!row.id||!taWarrantyDisplayModes(row.triggers).includes('INSTALLATION'))return null;
 const key='techapp:warranty-installation-seen:'+JSON.stringify([owner,site,row.id]);
 let seen=taWarrantySeenInstallations.has(key);try{seen=seen||localStorage.getItem(key)==='1';}catch{}
 if(seen)return null;
 return ()=>{taWarrantySeenInstallations.add(key);try{localStorage.setItem(key,'1');}catch{}};
}
function taWarrantyCompactFilterGap(tabs,toolbar,review){
 if(!document.documentElement.classList.contains('ta-mobile-installed')||!tabs?.isConnected||!toolbar?.isConnected)return;
 // The review shortcut remains available, but must not sit between the two filter rows.
 const initial=Math.max(0,toolbar.getBoundingClientRect().top-tabs.getBoundingClientRect().bottom-(review?.getBoundingClientRect().height||0));
 if(review)toolbar.after(review);
 const current=toolbar.getBoundingClientRect().top-tabs.getBoundingClientRect().bottom;
 toolbar.style.marginTop=(initial*.2-current)+'px';
}
function taWarrantyActionButton(equipment,disabled,edit,remove,canView=()=>false,locate,acknowledge=null){
 const menu=moreButton('Warranty actions for '+equipment,()=>{if(acknowledge&&!menu.disabled){acknowledge();acknowledge=null;delete menu.dataset.newInstallation;menu.setAttribute('aria-label','Warranty actions for '+equipment);menu.title='Warranty actions for '+equipment;}showActionMenu(menu,[{label:'Locate file',disabled:disabled()||!canView()||!locate,run:locate},{label:'Edit Warranty',disabled:disabled(),run:edit},{label:'Delete',danger:true,disabled:disabled(),run:remove}]);});
 menu.classList.add('ta-warranty-standard-menu');menu.disabled=disabled();if(acknowledge){menu.dataset.newInstallation='true';menu.setAttribute('aria-label','Warranty actions for '+equipment+' — new installation');menu.title='New installation';}return menu;
}
function taWarrantyReportInfo(row){return [['Subject',row?.subject||'—'],['Type of Report',row?.source?'Technical Report':'—']];}
function taWarrantyViewReport(site,source,wordOnly=false){if(busy||cloudBrowseBlocked()||$('savedPreview').open)return false;const r=taWarrantyReferenceRow(site,source,wordOnly);if(!r){techToast('Reference report is no longer available.','info');return false;}void showSavedPreview(r);return true;}
function taWarrantyLocate(site,source,wordOnly=false,historyPopup=null){
 if(cloudBrowseBlocked())return;const r=taWarrantyReferenceRow(site,source,wordOnly);if(!r){techToast('Reference report is no longer available at its saved location.','info');return;}
 const workspace=$('taWorkspaceDialog'),report=$('reportDialog'),historyAlive=()=>!!(historyPopup?.isConnected&&workspace.contains(historyPopup)&&(historyPopup.tagName==='DIALOG'?historyPopup.open:!historyPopup.inert)),keepHistory=!!(historyAlive()&&workspace.open),origin=document.querySelector('.page:not([hidden])')?.dataset.page||'saved',owner=taOwner();
 if(!keepHistory)workspace.close();
 showPage('saved');selectLibrarySite(site);openReportFolder('TECHNICAL-REPORT');taDailySearchOpenFolder(taReportSearchFileFolder('TECHNICAL-REPORT',r),fileFormat(r.name),r);
 if(keepHistory&&report.open)report.addEventListener('close',()=>{if(owner!==taOwner()||!workspace.open||!historyAlive()||report.open)return;if(origin!=='saved'&&document.querySelector('.page:not([hidden])')?.dataset.page==='saved')showPage(origin);historyPopup.querySelector('.ta-wc-history-locate')?.focus({preventScroll:true});},{once:true});
}
function taWarrantyCategoryListPanel(host,site,siteId,valid){
 const panel=element('section',undefined,'ta-category-list ta-warranty-category-table'),head=element('div',undefined,'ta-category-list-head'),body=element('div',undefined,'ta-category-list-body'),list=element('div',undefined,'ta-category-list-rows'),message=element('p',undefined,'muted');
 head.append(element('h3','Warranty Category List'));message.setAttribute('role','status');body.append(element('p','Select registered equipment categories eligible for warranty. Only Resolved Installation reports qualify. Changes apply to all sites and are saved automatically.','ta-warranty-muted'),list,message);panel.append(head,body);host.append(panel);
 let config=null,working=false;panel.taCanReturn=()=>!working;
 const writable=()=>valid()&&!busy&&!working&&!taDeletePathPending(site)&&navigator.onLine&&!window.techOfflineReadOnly?.();
 const path=TA_WARRANTY_CATEGORY_FILE,masterPath=TA_CATEGORY_FILE;
 function render(){
  list.replaceChildren();if(!config)return;
  if(!config.rows.length){list.append(element('p','No equipment categories registered. Add categories in Equipment Analytics first.','muted'));return;}
  const grid=element('table',undefined,'ta-warranty-category-grid ta-warranty-eligibility-grid'),thead=element('thead'),header=element('tr'),tbody=element('tbody');
  for(const label of ['Equipment Category','Warranty eligible']){const th=element('th',label);th.scope='col';header.append(th);}thead.append(header);grid.append(thead,tbody);list.append(grid);
  for(const [i,row] of config.rows.entries()){
   const item=element('tr'),info=element('th',row.name),cell=element('td'),wrap=element('label',undefined,'ta-warranty-check-target'),check=element('input');info.scope='row';check.type='checkbox';check.checked=row.installation===true;check.disabled=!writable();check.setAttribute('aria-label',row.name+' warranty eligible');check.onchange=()=>{if(writable())void save(config.rows.map((r,j)=>i===j?{...r,installation:check.checked}:r));};wrap.append(check,element('span',undefined,'ta-warranty-check-face'));cell.append(wrap);item.append(info,cell);tbody.append(item);
  }
  list.append(element('p',config.rows.filter(r=>r.installation).length+' of '+config.rows.length+' categories enabled.','ta-warranty-muted'));
 }
 async function load(){return browserTransaction('readonly',async store=>{const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory'||dir.id!==siteId)throw Error('Site changed. Reopen Warranty.');return taWarrantyRulesFromStore(store,site);});}
 async function save(next){
  if(!config||!writable())return;let clean;try{clean=taWarrantyValidateCategories(next);}catch(e){message.textContent=e.message;return;}working=true;message.textContent='Saving…';render();
  try{await browserTransaction('readwrite',async store=>{
   if(!valid()||taDeletePathPending(site))throw Error('Account or site changed.');const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory'||dir.id!==siteId)throw Error('Site changed.');
   const old=await taSharedRecord(store,path),master=await taSharedRecord(store,masterPath);if(!!old!==!!config.record||(old&&!editorSameRecord(old,config.record))||!!master!==!!config.masterRecord||(master&&!editorSameRecord(master,config.masterRecord)))throw Error('Categories changed on another device. Reopen the list.');
   await taSharedPut(store,TA_WARRANTY_CATEGORY_FILE,clean);
  });if(valid()){config=await load();message.textContent='Warranty eligibility saved.';}}
  catch(e){if(valid()){message.textContent='Could not confirm update: '+e.message;config=null;}}finally{working=false;if(valid())render();}
 }
 working=true;message.textContent='Loading categories…';render();void load().then(data=>{if(valid()){config=data;message.textContent='';}}).catch(e=>{if(valid())message.textContent=e.message;}).finally(()=>{working=false;if(valid())render();});return panel;
}
const TA_WARRANTY_FILE='.fileorg-warranty.json';
async function taWarrantyReadRecord(record){
 if(!record)return {rows:[],rejected:[]};
 if(record.kind!=='file'||!(record.blob instanceof Blob)||record.blob.size>262144)throw Error('Invalid warranty records file.');
 const data=JSON.parse(await record.blob.text());
 if(data.schema!==1||!Array.isArray(data.rows)||data.rows.length>500)throw Error('Invalid warranty records.');
 const ids=new Set();
 for(const row of data.rows){
  if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id)||typeof row.equipment!=='string'||!row.equipment.trim()||!validDate(row.expiry)||!['location','serial','start','supplier','remarks'].every(k=>typeof row[k]==='string')||(row.start&&(!validDate(row.start)||row.start>row.expiry)))throw Error('Invalid warranty entry.');
  ids.add(row.id);
 }
 const rejected=data.rejected??[];if(!Array.isArray(rejected)||rejected.length>2000||rejected.some(x=>!x||!x.source||typeof x.source.category!=='string'||typeof x.source.fingerprint!=='string'||typeof x.equipment!=='string'))throw Error('Invalid warranty review history.');
 return {rows:data.rows,rejected};
}
/* Utility extracted: taWarrantyDays */
/* Utility extracted: taWarrantyHealth */
function taWarrantyReportOptions(){
 const options=element('div',undefined,'nr-pdf-option ta-wt-options');
 function check(label,checked){const wrap=element('label'),input=element('input');input.type='checkbox';input.defaultChecked=checked;input.checked=checked;wrap.append(input,element('span',label));options.append(wrap);return input;}
 return {options,signature:check('Include saved signature',true),alsoPdf:check('Save as PDF',false)};
}
// Use the same validated image pipeline as Create Report, with a direct user-gesture picker.
function taWarrantyPhotoSlot(key,valid,onMessage,onBusy=()=>{}){
 const label=element('div',undefined,'nr-photo'),input=element('input'),img=element('img'),add=element('button',undefined,'ta-wt-photo-add'),remove=element('button','Remove picture','small');
 input.type='file';input.id='ta-wt-photo-'+key;input.accept='image/jpeg,image/png,image/webp';input.setAttribute('aria-label','Choose '+key+' picture');
 img.alt=key+' evidence';img.hidden=true;remove.hidden=true;remove.type=add.type='button';
 add.setAttribute('aria-label','Add '+key+' picture');const icon=taAnalyticsSvg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.6','aria-hidden':'true'});icon.append(taAnalyticsSvg('rect',{x:3,y:3,width:18,height:18,rx:3}),taAnalyticsSvg('path',{d:'m3 16 5-5 4 4 3-3 6 6M15 7h5m-2.5-2.5v5'}));add.append(icon,element('span','Add picture'));
 let photo=null,epoch=0,loading=false,disposed=false;
 const active=()=>!disposed&&valid()&&label.isConnected;
 const clear=()=>{if(photo?.url)URL.revokeObjectURL(photo.url);photo=null;img.hidden=true;img.removeAttribute('src');remove.hidden=true;};
 add.onclick=()=>{if(active()&&!loading&&!input.disabled){input.value='';input.click();}};
 input.onchange=async()=>{const f=input.files[0];if(!f||!active())return;const token=++epoch;loading=true;add.disabled=true;onBusy();try{
  const next=await nrImage(f);if(token!==epoch||!active()){URL.revokeObjectURL(next.url);return;}clear();photo=next;img.src=next.url;img.hidden=false;remove.hidden=false;onMessage('');
 }catch(e){if(token===epoch&&active())onMessage(e.message||'Could not read picture.');}
 finally{if(token===epoch){loading=false;add.disabled=false;input.value='';onBusy();}}};
 remove.onclick=()=>{if(!active()||loading)return;epoch++;input.value='';clear();onMessage('');onBusy();};
 label.append(element('strong',key==='single'?'ATTACHED PHOTO':key.toUpperCase()),img,input,add,remove);
 return {label,input,add,remove,img,get photo(){return photo;},get loading(){return loading;},dispose(){disposed=true;epoch++;loading=false;clear();}};
}
function taWarrantyGrowText(input){
 if(!input||input.tagName!=='TEXTAREA')return;
 input.style.height='auto';
 if(!input.value.trim())return;
 const css=getComputedStyle(input),border=(parseFloat(css.borderTopWidth)||0)+(parseFloat(css.borderBottomWidth)||0);
 input.style.height=Math.max(44,Math.ceil(input.scrollHeight+border))+'px';
}
function taWarrantyTabRows(rows,tab,today=localDate(),filter='all'){
 return rows.filter(row=>{const state=taWarrantyHealth(row,today).state;return tab==='expired'?state==='expired':tab==='accepted'&&state!=='expired'&&(filter==='all'||state===filter);});
}
function taWarrantyOverviewToggle(dashboard,expanded,onChange){
 const wrapper=element('dialog',undefined,'ta-wc-details-popup ta-p7-overview-popup'),overview=element('button','Overview','ta-wc-overview-button'),head=element('div',undefined,'ta-wc-popup-head'),close=element('button','×','ta-wc-history-close');
 wrapper.id='taWarrantyOverview';wrapper.setAttribute('aria-label','Warranty overview');close.type='button';close.setAttribute('aria-label','Close overview');close.onclick=()=>wrapper.close();head.append(element('h3','Overview'),close);wrapper.append(head,dashboard);overview.type='button';overview.setAttribute('aria-controls',wrapper.id);overview.setAttribute('aria-haspopup','dialog');overview.setAttribute('aria-expanded','false');wrapper.addEventListener('close',()=>{overview.setAttribute('aria-expanded','false');onChange(false);});overview.onclick=()=>{if(!wrapper.open){wrapper.showModal();overview.setAttribute('aria-expanded','true');onChange(true);}};if(expanded)queueMicrotask(()=>{if(wrapper.isConnected&&!wrapper.open){wrapper.showModal();overview.setAttribute('aria-expanded','true');}});
 return {wrapper,overview};
}
function taWarrantyEquipmentIcon(equipment){
 const label=String(equipment||'').toUpperCase(),kind=/\b(?:UPS|BATTERY|POWER SUPPLY)\b/.test(label)?'power':/\b(?:MINI PC|COMPUTER|MONITOR|PC)\b/.test(label)?'computer':/PRINT|THERMAL/.test(label)?'printer':/\bGP\d+\b|READER|SCANNER/.test(label)?'reader':/BARRIER|GATE/.test(label)?'barrier':/SENSOR|DETECTOR/.test(label)?'sensor':'equipment';
 const paths={power:['M3 7h16v10H3zM19 10h2v4h-2M11 8l-3 5h4l-1 3'],computer:['M3 4h18v12H3zM12 16v4M8 20h8'],printer:['M7 8V3h10v5M7 16H4V8h16v8h-3M7 13h10v8H7zM17 11h.01'],reader:['M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M7 12h10M10 8v8M14 8v8'],barrier:['M4 21V9h3v12M7 11l13-5v3L7 14M2 21h7'],sensor:['M12 11h.01M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14'],equipment:['M12 3l8 4v5c0 4-3 7-8 9-5-2-8-5-8-9V7zM8 12l3 3 5-6']};
 const icon=element('span',undefined,'ta-wc-equipment-icon');icon.dataset.kind=kind;const svg=taAnalyticsSvg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});for(const d of paths[kind])svg.append(taAnalyticsSvg('path',{d}));icon.append(svg);return icon;
}
function taWarrantyRemainingLabel(row,today=localDate()){
 if(!validDate(row?.expiry))return null;
 const {days,state}=taWarrantyHealth(row,today);if(!Number.isFinite(days)||days<0||state==='expired')return null;
 const badge=element('span',days===0?'Expires today':days+' '+(days===1?'day':'days')+' left','ta-wc-remaining-label');
 badge.title='Warranty expires '+row.expiry;badge.setAttribute('aria-label',days===0?'Warranty expires today':days+' '+(days===1?'day':'days')+' of warranty remaining');return badge;
}
function taWarrantyCompactCard(card,row,mark,menu,conditionLine,more,expanded,onToggle){
 card.classList.add('ta-wc-compact-v759');
 const compact=element('div',undefined,'ta-wc-card-compact'),identity=element('div',undefined,'ta-wc-card-identity'),toggle=element('button',undefined,'ta-wc-card-toggle'),wrapper=element('div',undefined,'ta-wc-card-reveal'),inner=element('div',undefined,'ta-wc-card-reveal-inner'),details=element('div',undefined,'ta-wc-card-secondary');
 const equipmentLine=element('div',undefined,'ta-wc-equipment-line');equipmentLine.append(element('strong',row.equipment));const remaining=taWarrantyRemainingLabel(row);if(remaining)equipmentLine.append(remaining);identity.append(equipmentLine);if(String(row.location||'').trim())identity.append(element('span',row.location,'ta-wc-card-location'));
 toggle.type='button';toggle.setAttribute('aria-label','Toggle details for '+row.equipment);wrapper.id='taWarrantyCardDetails-'+row.id;toggle.setAttribute('aria-controls',wrapper.id);
 const arrow=taAnalyticsSvg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});arrow.append(taAnalyticsSvg('path',{d:'m6 9 6 6 6-6'}));toggle.append(arrow);
 const condition=element('div',undefined,'ta-wc-card-condition');if(conditionLine.textContent.trim()&&!['under troubleshooting','no linked incident'].includes(conditionLine.textContent.trim().toLowerCase())){condition.append(conditionLine);details.append(condition);}details.append(more);inner.append(details);wrapper.append(inner);
 function setOpen(open){wrapper.dataset.expanded=String(open);wrapper.inert=!open;wrapper.setAttribute('aria-hidden',String(!open));toggle.setAttribute('aria-expanded',String(open));}
 setOpen(expanded);toggle.onclick=()=>{const open=toggle.getAttribute('aria-expanded')!=='true';setOpen(open);onToggle(open);};
 compact.append(taWarrantyEquipmentIcon(row.equipment),identity,mark,toggle,menu);card.append(compact,wrapper);return {toggle,wrapper};
}
const TA_WARRANTY_PREVIEW_LIMIT=8;
function taWarrantyListWindow(entries,showAll){return {visible:showAll?entries:entries.slice(0,TA_WARRANTY_PREVIEW_LIMIT),canExpand:entries.length>TA_WARRANTY_PREVIEW_LIMIT};}
function taWarrantyCardHistory(card,row,history,scanning,formatDate,view,locate){
 const toggle=element('button',undefined,'ta-wc-card-history-toggle');toggle.type='button';toggle.setAttribute('aria-haspopup','dialog');
 const icon=taAnalyticsSvg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});icon.append(taAnalyticsSvg('path',{d:'M3 12a9 9 0 1 0 3-7M3 4v8h8M12 7v5l3 2'}));toggle.append(icon,element('span','Troubleshoot History'));
 toggle.onclick=()=>{
  const parent=$('taWorkspaceDialog');if(!parent.open||!card.isConnected)return;
  const popup=element('dialog',undefined,'ta-wc-details-popup ta-wc-history-popup'),head=element('div',undefined,'ta-wc-popup-head'),title=element('div'),close=element('button','×','ta-wc-history-close');
  popup.setAttribute('aria-label','Troubleshoot History for '+row.equipment);title.append(element('h3','Troubleshoot History'),element('p',[row.equipment,row.location].filter(Boolean).join(' · '),'ta-warranty-muted'));close.type='button';close.setAttribute('aria-label','Close troubleshoot history');close.onclick=()=>popup.close();head.append(title,close);
  const panel=taWarrantyHistoryPanel(history,scanning,formatDate,incident=>{if(popup.open)view?.(incident);},incident=>{if(popup.open)locate?.(incident,popup);});panel.querySelector('.ta-wc-history-head h4').textContent='Linked reports';
  popup.append(head,panel);parent.append(popup);popup.addEventListener('close',()=>{popup.remove();if(toggle.isConnected)toggle.focus({preventScroll:true});},{once:true});popup.addEventListener('click',e=>{if(e.target===popup){const r=popup.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)popup.close();}});popup.showModal();
 };
 const details=card.querySelector('.ta-wc-card-secondary'),more=details.querySelector('.ta-wc-card-more'),actions=element('div',undefined,'ta-wc-card-shortcuts');actions.append(more,toggle);details.append(actions);return {toggle};
}
async function taWorkspaceWarranty(initialHealth='all'){
 const owner=taOwner(),site=$('taWorkspaceSite').value,libraryRoot=root;if(!owner)return;if(!sites.includes(site)){techToast('Select a registered site first.','info');return;}
 const epoch=++taWorkspaceEpoch,host=taWorkspaceOpen('Warranty',taSiteDisplayName(site)),$dialog=$('taWorkspaceDialog');$dialog.dataset.view='warranty';taFolderNoticeClear(site,'warranty');
 const valid=()=>owner===taOwner()&&root===libraryRoot&&epoch===taWorkspaceEpoch&&$dialog.open&&sites.includes(site)&&$dialog.dataset.view==='warranty';
 const name=TA_WARRANTY_FILE,path=browserPath(site,name);
 let rows=[],rejected=[],candidates=[],incidents=[],scanInfo=null,scanError='',scanning=false,scanGeneration=0,tab=initialHealth==='expired'?'expired':'accepted',healthFilter=['active','soon'].includes(initialHealth)?initialHealth:'all',searchQuery='',showAll=false,working=false,siteId=null,revision=null,recoveryOpen=false,recoverySearch='',overviewOpen=false;
 const expandedCards=new Set();
 const locked=()=>busy||working||taDeletePathPending(site)||window.techOfflineReadOnly?.()||!navigator.onLine;
 const showError=e=>{if(valid())techToast(e.message||String(e),'error');};
 function formatDate(v){return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z'));}
 function button(label,fn,cls=''){const b=element('button',label,cls);b.type='button';b.onclick=fn;return b;}
 async function persist(change,checkedHead=null){
  if(!valid()||locked())throw Error('Reconnect or finish the current operation before editing warranties.');
  working=true;
  try{
   const result=await browserTransaction('readwrite',async store=>{
    if(checkedHead!==null&&window.techCloudSnapshot().id!==checkedHead)throw Error('Reports or category rules changed. Rescan Warranty.');
    if(!valid()||taDeletePathPending(site))throw Error('Site or account changed.');
    const dir=await idbResult(store.getMeta(site));
    if(!dir||dir.kind!=='directory'||dir.id!==siteId)throw Error('Site changed. Reopen Warranty.');
    const meta=await idbResult(store.getMeta(path));
    const currentKey=meta?[meta.id,meta.modified,meta.hash||meta.cloudHash||''].join('|'):null;
    if(currentKey!==revision)throw Error('Warranty records changed on another device. Reopen Warranty before retrying.');
    const old=meta?await idbResult(store.get(path)):null;
    const current=await taWarrantyReadRecord(old),next=change(current);
    if(next.rows.length>500||next.rejected.length>2000)throw Error('Warranty review storage limit reached.');
    const blob=new Blob([JSON.stringify({schema:1,rows:next.rows,rejected:next.rejected})],{type:'application/json'});
    if(blob.size>262144)throw Error('Warranty storage limit reached.');
    await idbResult(store.put({path,parent:site,name,kind:'file',id:meta?.id||browserEntryId(),modified:Math.max(Date.now(),(meta?.modified||0)+1),blob}));
    return next;
   });
   ({rows,rejected}=result);
   window.dispatchEvent(new Event('ta-warranty-updated'));
   if(valid()){const meta=await browserTransaction('readonly',store=>idbResult(store.getMeta(path)));revision=meta?[meta.id,meta.modified,meta.hash||meta.cloudHash||''].join('|'):null;}
  }finally{working=false;}
 }
 function renderRecovery(){
  const menu=$('taAnalyticsMenu'),back=$('taAnalyticsBack');menu.hidden=true;menu.open=false;back.hidden=true;
  $('taWorkspaceTitle').querySelector('.ta-wc-overview-button')?.remove();menu.parentElement.querySelector('.ta-wc-header-tabs')?.remove();
  const returnToWarranty=()=>{if(valid()&&!working&&!busy){recoveryOpen=false;render();}};back.onclick=null;
  const section=element('section',undefined,'ta-wc-panel ta-warranty-recovery'),title=element('h3','Add warranty file'),description=element('p','Only Resolved Installation reports with an enabled Equipment Category appear. Rejected files can return to Pending for approval.','ta-warranty-muted');
  section.taCanReturn=()=>!working&&!busy;section.taReturn=returnToWarranty;const intro=element('div',undefined,'ta-warranty-recovery-intro'),help=element('details',undefined,'ta-warranty-recovery-help'),helpLabel=element('summary','ⓘ');helpLabel.setAttribute('aria-label','Warranty eligibility information');help.append(helpLabel,description);const headerActions=element('div',undefined,'ta-warranty-recovery-head-actions'),close=button('×',returnToWarranty,'ta-warranty-recovery-close');close.setAttribute('aria-label','Close Add Warranty File');close.disabled=working||busy;headerActions.append(help,close);intro.append(title,headerActions);section.append(intro);
  const toolbar=element('div',undefined,'ta-wc-toolbar'),search=element('input'),list=element('div',undefined,'ta-warranty-list');
  search.type='search';search.placeholder='Search report, equipment or location';search.setAttribute('aria-label','Search eligible warranty files');search.value=recoverySearch;
  const searchWrap=element('div',undefined,'ta-warranty-recovery-search');const searchIcon=element('span',undefined,'ta-warranty-search-icon');searchIcon.setAttribute('aria-hidden','true');searchIcon.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>';searchWrap.append(searchIcon,search);toolbar.append(searchWrap);section.append(toolbar,list);host.append(section);
  function draw(){
   list.replaceChildren();
   if(scanning){const status=element('p','Scanning eligible Technical Reports…','ta-warranty-muted');status.id='taWarrantyScanStatus';status.setAttribute('role','status');list.append(status);return;}
   if(scanError||!scanInfo){list.append(element('p',scanError||'Run a scan first.','ta-warranty-muted'));return;}
   const q=recoverySearch.trim().toLowerCase(),entries=taWarrantyRecoveryEntries(candidates,rows,rejected).filter(c=>c.recoveryRejected&&[c.subject,c.source.name,c.location,c.equipment,c.start,...taWarrantyDisplayModes(c.triggers)].join(' ').toLowerCase().includes(q));
   if(scanInfo.unread)list.append(element('p',scanInfo.unread+' unreadable report(s) were excluded.','ta-warranty-muted'));
   if(!entries.length){list.append(element('p','No previously rejected files match the current warranty categories.','ta-warranty-muted'));return;}
   const groups=taWarrantyRecoveryGroups(entries);list.append(element('p','SITE LOCATIONS','ta-warranty-recovery-location-label'));for(const group of groups){
    const folder=element('details',undefined,'ta-warranty-card ta-warranty-recovery-folder'),summary=element('summary'),label=element('strong',group.location),count=group.years.reduce((n,y)=>n+y.entries.length,0),copy=element('span',undefined,'ta-warranty-recovery-copy');copy.append(label,element('small',count+(count===1?' report':' reports')));summary.append(taDailySearchFolderIcon(),copy);folder.append(summary);folder.open=groups.length===1;summary.addEventListener('click',()=>{if(!folder.open)for(const other of list.querySelectorAll('.ta-warranty-recovery-folder[open]'))if(other!==folder)other.open=false;});
    for(const year of group.years){
     const yearFolder=element('details',undefined,'ta-warranty-recovery-year'),yearHead=element('summary',year.year+' ('+year.entries.length+')');yearFolder.open=!!q||group.years.length===1;yearFolder.append(yearHead);
     for(const c of year.entries){
      const card=element('article',undefined,'ta-warranty-card'),left=element('div',undefined,'ta-warranty-info'),actions=element('div',undefined,'ta-warranty-actions');
      card.title=c.source.name;card.classList.add('ta-warranty-recovery-report');left.append(element('strong',c.subject),element('span',[c.equipment,c.start&&formatDate(c.start),taWarrantyDisplayModes(c.triggers).join(' / ')].filter(Boolean).join(' · '),'ta-warranty-trigger-label'),element('span',c.recoveryRejected?'Previously rejected':'Already pending',c.recoveryRejected?'ta-warranty-recovery-rejected':'ta-warranty-muted'));
      const view=button('View Report',()=>{if(valid()&&recoveryOpen)taWarrantyViewReport(site,c.source);},'ta-warranty-recovery-view');
      const add=button(c.recoveryRejected?'Add to Pending':'Pending',async()=>{
       if(!valid()||locked()||scanning||!c.recoveryRejected)return;
       if(!await techConfirm({title:'Return file to warranty?',message:'Return '+c.subject+' · '+c.equipment+' to Pending warranty review? The original report remains unchanged.',accept:'Add to Pending'})||!valid()||locked()||scanning)return;
       try{
        // Re-read category rules and source content immediately before removing the rejection.
        const cats=await browserTransaction('readonly',async store=>{const dir=await idbResult(store.getMeta(site));if(dir?.id!==siteId)throw Error('Site changed.');return (await taWarrantyRulesFromStore(store,site)).rows;});
        const source=visibleLibrary().find(r=>r.site===site&&!r.pending&&savedReportType(r)==='TECHNICAL-REPORT'&&/\.docx$/i.test(r.name)&&((c.source.fileId&&r.handle?.id===c.source.fileId)||r.path===c.source.path));
        if(!source||!valid())throw Error('Source report is unavailable. Rescan warranty files.');
        const fresh=await taReadAnalyticsReport(source,owner,true),evidence=taWarrantyEvidence(fresh.fields,fresh.rawFields,fresh.naming,fresh.equipmentCategory,stem(source.name));
        if(!/^resolved$/i.test(String(fresh.fields.Status||'').trim())||!cats.some(cat=>taDailySearchNormalize(cat.name)===c.source.category&&taWarrantyCategoryTriggers(evidence,cat)))throw Error('Report no longer matches the enabled warranty categories. Rescan before adding it.');
        await persist(old=>{if(old.rows.some(x=>taWarrantySourceMatches(x.source,c.source)))throw Error('Warranty is already accepted.');if(!old.rejected.some(x=>taWarrantySourceMatches(x.source,c.source)))throw Error('File already returned to Pending. Reopen Warranty.');return {rows:old.rows,rejected:old.rejected.filter(x=>!taWarrantySourceMatches(x.source,c.source))};});
        if(valid()){recoveryOpen=false;tab='pending';searchQuery='';showAll=false;render();techToast('File returned to Pending warranty review.','ok');void scan();}
       }catch(e){showError(e);}
      },'primary');
      add.disabled=locked()||!c.recoveryRejected;actions.append(view,add);card.append(left,actions);yearFolder.append(card);
     }folder.append(yearFolder);
    }list.append(folder);
   }
  }
  search.oninput=()=>{recoverySearch=search.value;draw();};draw();
 }
 function render(){
  if(!valid())return;if(actionAnchor?.classList.contains('ta-warranty-standard-menu'))closeActionMenu();host.replaceChildren();
  if(recoveryOpen){renderRecovery();return;}
  const menu=$('taAnalyticsMenu'),action=$('taAnalyticsCategoryList'),back=$('taAnalyticsBack');menu.hidden=false;menu.open=false;back.hidden=true;back.onclick=null;menu.querySelector('summary').setAttribute('aria-label','Warranty actions');menu.querySelector('summary').title='Warranty actions';action.textContent='Warranty Category List';
  action.onclick=()=>{menu.open=false;if(!valid()||working||busy)return;scanGeneration++;scanning=false;$('taWorkspaceTitle').querySelector('.ta-wc-overview-button')?.remove();$('taAnalyticsMenu').parentElement.querySelector('.ta-wc-header-tabs')?.remove();host.replaceChildren();menu.hidden=true;back.hidden=true;back.onclick=null;const panel=taWarrantyCategoryListPanel(host,site,siteId,valid);panel.taReturn=()=>{if(valid()&&!busy&&panel.taCanReturn()){render();void scan();}};};
  if(window.techOfflineReadOnly?.()||!navigator.onLine)host.append(element('p','Offline · Warranty records are read-only.','ta-warranty-muted'));
  const pending=candidates.filter(c=>!rows.some(x=>taWarrantySourceMatches(x.source,c.source))&&!rejected.some(x=>taWarrantySourceMatches(x.source,c.source)));
  const today=localDate(),conditionHistory=taWarrantyConditionHistory(rows,incidents,today),healthCounts={active:0,soon:0,expired:0};for(const row of rows)healthCounts[taWarrantyHealth(row,today).state]++;const acceptedCount=healthCounts.active+healthCounts.soon;
  const dashboard=element('section',undefined,'ta-warranty-dashboard'),dashHead=element('div',undefined,'ta-warranty-dashboard-head'),dashTitle=element('div'),shield=taAnalyticsSvg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});shield.append(taAnalyticsSvg('path',{d:'M12 3 4 6v6c0 4.5 3.3 7.5 8 9 4.7-1.5 8-4.5 8-9V6l-8-3Z'}),taAnalyticsSvg('path',{d:'m8.5 12 2.5 2.5 4.5-5'}));const symbol=element('span',undefined,'ta-warranty-dashboard-icon');symbol.append(shield);dashTitle.append(element('h3','Warranty Center'),element('span',taSiteDisplayName(site)+' · Equipment protection','ta-warranty-muted'));dashHead.append(symbol,dashTitle);dashboard.append(dashHead);
  const metrics=element('div',undefined,'ta-warranty-metrics');
  for(const [key,label] of [['active','Active'],['soon','Expiring soon'],['expired','Expired']]){const metric=button('',()=>{const wasSelected=tab==='accepted'&&healthFilter===key;tab=key==='expired'?'expired':'accepted';healthFilter=key==='expired'||wasSelected?'all':key;searchQuery='';showAll=false;render();},'ta-warranty-metric');metric.dataset.state=key;metric.setAttribute('aria-pressed',String(key==='expired'?tab==='expired':tab==='accepted'&&healthFilter===key));metric.append(element('span',label),element('strong',String(healthCounts[key])));metrics.append(metric);}dashboard.append(metrics);const totals=element('div',undefined,'ta-wc-totals');for(const [label,n] of [['Accepted',acceptedCount],['Awaiting approval',pending.length]]){const item=element('div');item.append(element('strong',String(n)),element('span',label));totals.append(item);}dashboard.append(totals);const title=$('taWorkspaceTitle');title.querySelector('.ta-wc-overview-button')?.remove();const {wrapper,overview}=taWarrantyOverviewToggle(dashboard,overviewOpen,open=>{overviewOpen=open;});title.replaceChildren(overview);$('taWorkspaceSubtitle').textContent='';host.append(wrapper);
  const tools=element('div',undefined,'ta-warranty-scan-tools'),status=element('span',scanning?'Reading warranty reports…':scanError||(!scanInfo?'Preparing scan…':(scanInfo.noCategories?'No warranty categories configured · '+scanInfo.total+' Word reports available. Open Warranty Category List.':scanInfo.noTriggers?'No equipment categories are enabled for warranty. Open Warranty Category List.':scanInfo.total+' Word reports checked'+(scanInfo.unread?' · '+scanInfo.unread+' unreadable':'')+(scanInfo.unclassified?' · '+scanInfo.unclassified+' missing saved mode or installation category':'')+(scanInfo.total===0?' · No saved Word reports for this site':''))),'ta-warranty-muted');status.id='taWarrantyScanStatus';status.setAttribute('role','status');const refresh=button('Rescan',()=>void scan());refresh.disabled=scanning||working;menu.querySelector('.ta-wc-rescan')?.remove();refresh.classList.add('ta-wc-rescan');refresh.onclick=()=>{menu.open=false;void scan();};let dropdown=menu.querySelector('.ta-wc-dropdown');if(!dropdown){dropdown=element('div',undefined,'ta-wc-dropdown');menu.append(dropdown);}dropdown.querySelector('.ta-wc-add-file')?.remove();const addFile=button('Add warranty file',()=>{menu.open=false;if(!valid()||working||busy)return;recoveryOpen=true;recoverySearch='';void scan();},'ta-wc-add-file');dropdown.append(action,addFile,refresh);if(scanning||scanError||scanInfo?.noCategories||scanInfo?.noTriggers){tools.append(status);host.append(tools);}
  const list=element('div',undefined,'ta-warranty-list');
  const reference=(source,label)=>{const b=button(label||source.name||'Locate report',()=>taWarrantyLocate(site,source),'ta-warranty-reference');b.title=source.name||'Locate report';return b;};
  const grid=element('div',undefined,'ta-wc-overview ta-wc-unified'),management=element('section',undefined,'ta-wc-panel ta-wc-management');grid.style.gridTemplateColumns='minmax(0,1fr)';management.style.gridColumn='1 / -1';const managementHead=element('div');managementHead.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap';const managementTitle=element('h3',tab==='expired'?'Expired warranties':'Warranty management');managementTitle.style.margin='0';managementHead.append(managementTitle);management.append(managementHead);menu.parentElement.querySelector('.ta-wc-header-tabs')?.remove();const summary=element('div',undefined,'ta-wc-header-tabs');for(const [key,label,count] of [['pending','Pending',pending.length],['accepted','Accepted',acceptedCount]]){const b=button(label+' ('+count+')',()=>{tab=key;healthFilter='all';searchQuery='';showAll=false;render();});b.setAttribute('aria-pressed',String(tab===key));b.dataset.warrantyTab=key;summary.append(b);}summary.style.cssText='display:flex;align-items:center;gap:6px;margin-left:auto;flex-wrap:wrap';managementHead.append(summary);let pendingReview=null;if(tab==='accepted'&&!scanning&&pending.length){const review=button('Review '+pending.length+' pending warranty report'+(pending.length===1?'':'s'),()=>{tab='pending';showAll=false;render();},'ta-warranty-reference');management.append(review);pendingReview=review;}management.append(list);grid.append(management);host.append(grid);
  if(tab==='pending'){
   const entries=tab==='pending'?pending:rejected;
   if(!entries.length){const empty=element('div',undefined,'ta-parking-empty');empty.append(element('strong',scanning?'Scanning reports…':tab==='pending'?'No pending warranty candidates':'No rejected warranty candidates'));if(!scanning&&scanInfo){empty.append(element('p','Warranty requires Installation mode, an enabled Equipment Warranty category and Resolved status.','ta-warranty-muted'));const reasons=[scanInfo.notResolved?scanInfo.notResolved+' installation report(s) not Resolved':'',scanInfo.notEnabled?scanInfo.notEnabled+' installation report(s) with non-warranty or disabled categories':'',scanInfo.unclassified?scanInfo.unclassified+' report(s) missing saved mode or category':'',scanInfo.unread?scanInfo.unread+' unreadable Word report(s)':'',candidates.length?candidates.length+' eligible report(s), including accepted or previously rejected records':''].filter(Boolean);if(reasons.length)empty.append(element('p',reasons.join(' · '),'ta-warranty-muted'));}list.append(empty);}
   for(const c of taWarrantyListWindow(entries,showAll).visible){const card=element('article',undefined,'ta-warranty-card'),left=element('div',undefined,'ta-warranty-info'),actions=element('div',undefined,'ta-warranty-actions');card.dataset.state=tab==='pending'?'soon':'expired';left.append(element('strong',c.equipment),element('span',[c.location,c.start&&formatDate(c.start)].filter(Boolean).join(' · '),'ta-warranty-muted'),reference(c.source,c.subject));if(c.triggers?.length)left.append(element('span','Trigger: '+taWarrantyDisplayModes(c.triggers).join(' / '),'ta-warranty-trigger-label'));if(c.evidence)left.append(element('span','Detected: '+c.evidence,'ta-warranty-muted'));card.append(left);
    if(tab==='pending'){const reject=button('Reject',async()=>{if(locked()||!valid()||!await techConfirm({title:'Reject warranty candidate?',message:'Exclude '+c.equipment+' from warranty tracking? The report is not modified.',accept:'Reject',tone:'warning'}))return;try{await persist(old=>({rows:old.rows,rejected:old.rejected.some(x=>taWarrantySourceMatches(x.source,c.source))?old.rejected:[...old.rejected,c]}));render();techToast('Warranty candidate rejected.','ok');}catch(e){showError(e);}},'ta-warranty-delete'),accept=button('Accept',()=>edit(null,c),'primary');reject.disabled=accept.disabled=locked()||scanning;actions.append(reject,accept);}
    else{const restore=button('Return to review',async()=>{try{await persist(old=>({rows:old.rows,rejected:old.rejected.filter(x=>!taWarrantySourceMatches(x.source,c.source))}));tab='pending';render();}catch(e){showError(e);}});restore.disabled=locked()||scanning;actions.append(restore);}
    card.append(actions);list.append(card);
   }if(taWarrantyListWindow(entries,showAll).canExpand)list.append(button(showAll?'Show less':'See all ('+entries.length+')',()=>{showAll=!showAll;render();},'ta-wc-see-all'));return;
  }
  if(!rows.length){const empty=element('div',undefined,'ta-parking-empty');empty.append(element('strong',tab==='expired'?'No expired warranties':'No accepted warranties'),element('p',tab==='expired'?'Expired warranty records will appear here.':'Active and expiring-soon warranties will appear here.'));list.append(empty);return;}
  const toolbar=element('div',undefined,'ta-wc-toolbar'),search=element('input'),select=element('select');search.type='search';search.placeholder='Search equipment or location';search.value=searchQuery;search.setAttribute('aria-label','Search warranties');for(const [value,label] of [['all','All statuses'],['active','Active'],['troubleshooting','Pending'],['expired','Expired']])select.append(new Option(label,value));select.value=tab==='expired'?'expired':healthFilter==='soon'?'active':healthFilter;select.setAttribute('aria-label','Warranty status');select.onchange=()=>{healthFilter=select.value;tab='accepted';showAll=false;render();};toolbar.append(search);toolbar.append(select);list.append(toolbar);taWarrantyCompactFilterGap(summary,toolbar,pendingReview);const filteredRows=rows.filter(row=>{const state=taWarrantyHealth(row,today).state;return healthFilter==='troubleshooting'?state!=='expired'&&!!taWarrantyActiveTroubleshoot(conditionHistory.get(row.id)):tab==='expired'?state==='expired':healthFilter==='all'||(healthFilter==='active'?state==='active'||state==='soon':state===healthFilter);});const updateVisible=()=>{if(actionAnchor?.classList.contains('ta-warranty-standard-menu'))closeActionMenu();const cards=[...list.querySelectorAll('[data-wc-search]')],matching=cards.filter(c=>c.dataset.wcSearch.includes(searchQuery.trim().toLowerCase()));const {visible,canExpand}=taWarrantyListWindow(matching,showAll),visibleSet=new Set(visible);for(const card of cards)card.hidden=!visibleSet.has(card);seeAll.hidden=!canExpand;seeAll.textContent=showAll?'Show less':'See all ('+matching.length+')';count.textContent='Showing '+visible.length+' of '+matching.length+' records';};const seeAll=button('',()=>{showAll=!showAll;updateVisible();},'ta-wc-see-all'),count=element('p','','ta-warranty-muted ta-wc-visible-count');search.oninput=()=>{searchQuery=search.value;showAll=false;updateVisible();};
  if(tab==='accepted'&&healthFilter!=='all'){const filterBar=element('div',undefined,'ta-warranty-filter-bar');filterBar.append(element('span',filteredRows.length+' '+({active:'active',soon:'expiring soon',expired:'expired',troubleshooting:'pending'}[healthFilter])+' warranties'),button('Show all',()=>{healthFilter='all';render();}));list.append(filterBar);}
  if(!filteredRows.length){list.append(element('p','No warranties match this status.','ta-warranty-muted'));return;}
  for(const row of [...filteredRows].sort((a,b)=>Number(taWarrantyHealth(b,today).state==='active')-Number(taWarrantyHealth(a,today).state==='active')||a.expiry.localeCompare(b.expiry)||a.equipment.localeCompare(b.equipment))){
   const {days,state,progress}=taWarrantyHealth(row,today),expired=state==='expired',soon=state==='soon',history=conditionHistory.get(row.id)||[],{condition,latest}=taWarrantyCondition(history),underTroubleshooting=!expired&&!!taWarrantyActiveTroubleshoot(history),status=expired?'Expired':underTroubleshooting?'Pending':soon?'Expiring Soon':'Active';
   const card=element('article',undefined,'ta-warranty-card');
   card.dataset.state=expired?'expired':soon?'soon':'active';card.dataset.wcSearch=[row.equipment,row.location,row.serial,row.supplier,row.subject].filter(Boolean).join(' ').toLowerCase();card.hidden=!card.dataset.wcSearch.includes(searchQuery.trim().toLowerCase());
   const mark=element('span',undefined,'ta-warranty-status');mark.append(element('i'),element('span',status));if(underTroubleshooting){mark.dataset.status='troubleshooting';mark.style.color='#b45309';mark.firstElementChild.style.backgroundColor='#d97706';}
   const menu=taWarrantyActionButton(row.equipment,()=>locked()||scanning,()=>edit(row),async()=>{if(locked()||!valid())return;if(!await techConfirm({title:'Delete warranty?',message:'Remove the warranty record for '+row.equipment+'? Reports and equipment are not deleted.',accept:'Delete',tone:'danger'}))return;try{await persist(old=>({rows:old.rows.filter(x=>x.id!==row.id),rejected:old.rejected}));render();techToast('Warranty deleted.','success');}catch(e){showError(e);}},()=>!!taWarrantyReferenceRow(site,row.source,true),()=>{if(valid())taWarrantyLocate(site,row.source);},taWarrantyInstallationNotice(owner,site,row,expired));
   const conditionLine=element('span',scanning?'Checking equipment condition…':condition,'ta-warranty-muted');conditionLine.style.cssText='font-size:11px;font-weight:600;color:'+(condition==='Defective'?'#b91c1c':condition==='Under troubleshooting'?'#a16207':condition==='Operational'?'#15803d':'#52657d');
   const more=button('Equipment details',()=>{if(!valid())return;
    const popup=element('dialog',undefined,'ta-wc-details-popup');popup.setAttribute('aria-label','Equipment details');
    const head=element('div',undefined,'ta-wc-popup-head'),title=element('div');title.append(element('h3',row.equipment),element('p','Equipment details','ta-warranty-muted'));const close=button('×',()=>popup.close());close.setAttribute('aria-label','Close equipment details');head.append(title,close);
    const expanded=element('div',undefined,'ta-wc-card-expanded'),summary=element('section',undefined,'ta-wc-popup-summary');summary.dataset.state=state;
    const health=element('div',undefined,'ta-wc-popup-health');health.append(element('span','● '+(expired?'Expired warranty':soon?'Expiring soon':'Active warranty')));
    const remaining=element('div',undefined,'ta-wc-popup-remaining');remaining.append(element('strong',String(Math.abs(days))),element('span',expired?'days overdue':days===0?'expires today':'days remaining'));summary.append(health,remaining);
    if(progress!==null){const bar=element('div',undefined,'ta-wc-popup-track'),fill=element('div');bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Warranty period remaining');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-valuenow',String(Math.round(progress)));fill.style.width=Math.max(0,Math.min(100,progress))+'%';bar.append(fill);summary.append(bar);}
    const dates=element('div',undefined,'ta-wc-popup-dates');for(const [label,value] of [['Warranty start',row.start?formatDate(row.start):'—'],['Warranty expiry',formatDate(row.expiry)]]){const item=element('div');item.append(element('small',label),element('strong',value));dates.append(item);}summary.append(dates);expanded.append(summary);
    expanded.append(element('h4','Equipment information','ta-wc-popup-label'));for(const [label,value] of [['Location',row.location],['Mode',taWarrantyDisplayModes(row.triggers).join(' / ')],...taWarrantyReportInfo(row),...(condition==='No linked incident'?[]:[['Equipment condition',condition]])]){const line=element('div',undefined,'ta-wc-line');line.append(element('span',label),element('strong',value||'—'));expanded.append(line);}
    const activeTroubleshoot=taWarrantyActiveTroubleshoot(history),creationBlock=taWarrantyCreateBlock(history,scanning,!scanInfo||!!scanError||!!scanInfo?.unread);
    expanded.append(taWarrantyHistoryPanel(history,scanning,formatDate,incident=>{if(valid()&&popup.open)taWarrantyViewReport(site,taWarrantyIncidentSource(incident),true);},incident=>{if(valid()&&popup.open&&!busy)taWarrantyLocate(site,taWarrantyIncidentSource(incident),true,popup);}));
    
    const footer=element('div',undefined,'ta-wc-popup-footer ta-wc-troubleshoot-footer');const create=button('Create Troubleshoot Report',()=>{if(!valid()||locked())return;if(creationBlock){const warning=element('dialog',undefined,'ta-wc-details-popup');warning.style.cssText='width:min(400px,calc(100vw - 32px));padding:24px;text-align:center;border-radius:16px;';const symbol=element('div','⚠');symbol.style.cssText='font-size:36px;color:#d97706';const heading=element('h3',activeTroubleshoot?'Troubleshooting in progress':'Unable to create report');const message=element('p',creationBlock);message.setAttribute('role','alert');const ok=button('OK, understood',()=>warning.close(),'primary');ok.style.cssText='width:100%;background:#b45309;color:white';warning.append(symbol,heading,message,ok);warning.setAttribute('aria-label',heading.textContent);popup.append(warning);warning.addEventListener('close',()=>{warning.remove();if(create.isConnected)create.focus();},{once:true});warning.showModal();return;}popup.close();createTroubleshoot(row);},'primary');create.disabled=locked();footer.append(create);const source=activeTroubleshoot?taWarrantyIncidentSource(activeTroubleshoot):row.source;if(source){const view=button('View Report',()=>{if(valid()&&popup.open)taWarrantyViewReport(site,source,!!activeTroubleshoot);},'ta-wc-view-report');view.title=activeTroubleshoot?'View active troubleshooting report':'View original warranty report';view.disabled=!taWarrantyReferenceRow(site,source,!!activeTroubleshoot);footer.append(view);}footer.append(button('Close',()=>popup.close()));popup.append(head,expanded,footer);$dialog.append(popup);popup.addEventListener('close',()=>{popup.remove();if(more.isConnected)more.focus();},{once:true});popup.addEventListener('click',e=>{if(e.target===popup){const r=popup.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)popup.close();}});popup.showModal();},'ta-wc-card-more');taWarrantyCompactCard(card,row,mark,menu,conditionLine,more,expandedCards.has(row.id),open=>{if(open)expandedCards.add(row.id);else expandedCards.delete(row.id);});taWarrantyCardHistory(card,row,history,scanning,formatDate,incident=>{if(valid())taWarrantyViewReport(site,taWarrantyIncidentSource(incident),true);},(incident,context)=>{if(valid()&&!busy)taWarrantyLocate(site,taWarrantyIncidentSource(incident),true,context);});list.append(card);
  }list.append(seeAll,count);updateVisible();
 }
 function createTroubleshoot(row){
  if(!valid()||locked()||scanning)return;
  const block=taWarrantyCreateBlock(taWarrantyConditionHistory(rows,incidents).get(row.id),false,!scanInfo||!!scanError||!!scanInfo.unread);if(block){techToast(block,'warning');return;}
  if(!row.location.trim()){techToast('Set the warranty location using Edit Warranty before creating a report.','warning');return;}
  $('taAnalyticsMenu').open=false;$('taAnalyticsMenu').hidden=true;$('taWorkspaceTitle').querySelector('.ta-wc-overview-button')?.remove();$('taAnalyticsMenu').parentElement.querySelector('.ta-wc-header-tabs')?.remove();host.replaceChildren();
  const form=element('form',undefined,'ta-warranty-form ta-warranty-troubleshoot'),fields=element('div',undefined,'fields nr-two ta-wt-fields'),inputs={},reportId=browserEntryId();
  const title=element('h3','Create Troubleshoot Report'),identity=element('div',undefined,'ta-wt-identity'),msg=element('p','','ta-warranty-error');msg.setAttribute('role','status');identity.append(element('strong',row.equipment),element('span',taSiteDisplayName(site)+' · '+row.location),element('span','TROUBLESHOOT','ta-wt-mode'));form.append(title,identity);
  const service=element('section',undefined,'nr-section ta-wt-section'),serviceFields=element('div',undefined,'fields nr-two ta-wt-service');service.append(element('h3','Report Details'),serviceFields);const warrantyDates=element('div',undefined,'ta-wt-warranty-dates');for(const [label,value] of [['Warranty start',row.start?formatDate(row.start):'Not recorded'],['Warranty expiry',formatDate(row.expiry)]]){const item=element('div');item.append(element('small',label),element('strong',value));warrantyDates.append(item);}service.append(warrantyDates,element('p','Date of service applies to this report only. Warranty dates remain unchanged.','ta-warranty-muted'));
  const incident=element('section',undefined,'nr-section nr-incident-details ta-wt-section');incident.append(element('h3','Incident Details'),fields);
  function field(key,label,type,value='',required=false,target=fields,lockedField=false){const wrap=element('div',undefined,'ta-wt-field'),caption=element('label',label+(required?' *':'')),input=element(type==='textarea'?'textarea':type==='select'?'select':'input');input.id='ta-wt-'+key;caption.htmlFor=input.id;if(type==='textarea'){input.rows=1;input.addEventListener('input',()=>taWarrantyGrowText(input));input.maxLength=6000;input.placeholder=key==='causes'?'One cause per line':key==='action'?'One action per line':'Type '+label.toLowerCase();}else if(type!=='select')input.type=type;if(type==='select'){for(const v of ['','Pending','Resolved'])input.append(new Option(v||'Select status',v));input.classList.add('nd-fixed-status');const paint=()=>input.dataset.status=input.value.toLowerCase();input.addEventListener('change',paint);paint();}if(type==='text')input.maxLength=key==='subject'?120:220;if(key==='subject'){input.placeholder='Input subject';input.style.textTransform='uppercase';input.autocapitalize='characters';}input.value=value;input.required=required;if(lockedField){input.readOnly=true;input.classList.add('site-locked-field');}wrap.append(caption,input);target.append(wrap);if(!lockedField)inputs[key]=input;return input;}
  const date=field('date','Date of service','date',localDate(),true,serviceFields);date.max=localDate();if(validDate(row.start))date.min=row.start;
  field('location','Location','text',row.location,false,serviceFields,true);
  const profile=profileFor(site);field('company','Company','text',profile.company||'',false,fields,true);field('branch','Branch','text',profile.branch||'',false,fields,true);
  const subject=field('subject','Subject','text','',true);subject.parentElement.classList.add('nr-span');field('equipmentCategory','Equipment Category','text',row.equipment,false,fields,true).parentElement.classList.add('nr-span');
  for(const [key,label,type] of [['causes','Causes','textarea'],['action','Action Taken','textarea'],['status','Status','select'],['recommendation','Recommendation','textarea'],['remarks','Remarks','textarea']])field(key,label,type,'',key==='status').parentElement.classList.add('nr-span');
  const photoWrap=element('section',undefined,'nr-section ta-wt-section'),layout=element('input');layout.type='hidden';layout.value='pair';photoWrap.append(element('h3','Attached Pictures'),layout);
  const photoInputs={},pair=element('div',undefined,'nr-photo-grid ta-wt-photo-grid'),single=element('div',undefined,'nr-photo-grid ta-single-photo ta-wt-photo-grid');
  const cards=nrPhotoCards(mode=>{if(!working&&!busy){layout.value=mode;paintPhotos();}},'pair');photoWrap.append(cards,pair,single);
  for(const key of ['before','after','single']){const slot=taWarrantyPhotoSlot(key,()=>valid()&&form.isConnected,message=>{msg.textContent=message;},()=>{if(form.isConnected){const loading=Object.values(photoInputs).some(p=>p.loading);preview.disabled=save.disabled=loading||working;}});(key==='single'?single:pair).append(slot.label);photoInputs[key]=slot;}
  function paintPhotos(){pair.hidden=layout.value==='single';single.hidden=layout.value!=='single';cards.paint(layout.value);}paintPhotos();
  const {options,signature,alsoPdf}=taWarrantyReportOptions();
  const filenamePreview=element('div',undefined,'name-preview');const updateName=()=>{filenamePreview.textContent=inputs.subject.value.trim()&&validDate(date.value)?reportBase(data())+'.docx'+(alsoPdf.checked?' · '+reportBase(data())+'.pdf':''):'Filename will appear when report details are complete.';};subject.addEventListener('input',updateName);date.addEventListener('change',updateName);alsoPdf.addEventListener('change',updateName);
  const data=()=>({...profileFor(site),site,type:'TECHNICAL-REPORT',mode:'DAMAGED',location:row.location,equipmentCategory:row.equipment,subjectNaming:true,createdFromTemplate:true,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()])),subject:inputs.subject.value.trim().toUpperCase()});
  const validate=()=>{const q=data();if(!validDate(q.date)||q.date>localDate()||(validDate(row.start)&&q.date<row.start)||!nameToken(q.subject,120)||!['Pending','Resolved'].includes(q.status))throw Error('Enter a valid service date, subject and status.');if(reportBase(q).length>225)throw Error('Shorten the report subject.');return q;};
  async function build(q){const photos={layout:layout.value};for(const key of layout.value==='single'?['single']:['before','after']){if(photoInputs[key].loading)throw Error('Wait until the picture finishes loading.');if(photoInputs[key].photo)photos[key]=photoInputs[key].photo;}let sig=null;if(signature.checked){try{sig=await sigImage(await (await root.getFileHandle(SIG_FILE)).getFile());}catch{throw Error('Saved signature unavailable. Uncheck the signature option or save a signature in Create Report.');}}const f=await nrBuild(q,photos,q,sig),zip=await JSZip.loadAsync(await f.arrayBuffer());await applyReportNamingToZip(zip,{id:row.id,site},TA_WARRANTY_LINK_PROP);return new File([await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3},mimeType:DOCX_MIME})],reportBase(q)+'.docx',{type:DOCX_MIME});}
  const actions=element('div',undefined,'row nr-buttons ta-wt-actions'),cancel=button('Cancel',()=>form.taReturn()),preview=button('View Word',()=>void run(false)),save=element('button','Create','primary');save.type='submit';actions.append(cancel,preview,save);
  const ai=element('div',undefined,'ta-wt-ai'),providers=[];
  for(const [label,provider] of [['Gemini AI','gemini'],['Groq AI','groq']])providers.push({label,run:async()=>{if(!valid()||locked()||Object.values(photoInputs).some(p=>p.loading)||!inputs.subject.value.trim())return;const subject=inputs.subject.value.trim();if(!await techConfirm({title:'Generate with '+label+'?',message:'Send the subject to '+label+' for draft suggestions? Review all suggested work before saving.',accept:'Generate suggestions'})||!valid()||locked())return;working=true;const controls=[...form.querySelectorAll('input,textarea,select,button')];controls.forEach(c=>c.disabled=true);try{const draft=await window.techGeneratePresetSuggestions(('Troubleshooting '+row.equipment+': '+subject).slice(0,500),provider);if(!valid())return;for(const [key,value] of [['action',draft.action],['causes',draft.remarks],['recommendation',draft.recommendation]])if(!inputs[key].value.trim()&&typeof value==='string'){inputs[key].value=value;taWarrantyGrowText(inputs[key]);}msg.textContent='Draft generated. Verify actual work before saving.';}catch(e){msg.textContent=e.message||'AI draft unavailable.';}finally{working=false;controls.forEach(c=>c.disabled=false);}}});
  const aiTrigger=button('',()=>{if(!working&&!busy)showActionMenu(aiTrigger,providers);},'ta-report-ai-trigger');aiTrigger.setAttribute('aria-haspopup','menu');aiTrigger.append(actionMenuIcon('Gemini AI'),element('span','Generate AI'),element('span','⌄'));ai.append(aiTrigger);subject.parentElement.append(ai);
  form.taCanReturn=()=>!working&&!busy&&!Object.values(photoInputs).some(p=>p.loading);form.taReturn=async()=>{if(!valid()||!form.taCanReturn())return;const dirty=Object.entries(inputs).some(([k,v])=>k!=='date'&&v.value.trim())||Object.values(photoInputs).some(p=>p.photo||p.loading);if(dirty&&!await techConfirm({title:'Discard report draft?',message:'Unsaved troubleshooting details will be lost.',accept:'Discard draft',tone:'warning'}))return;if(valid()&&form.taCanReturn())render();};
  form.append(service,incident,photoWrap,filenamePreview,options,msg,actions);host.append(form);updateName();
  const photoCleanup=new MutationObserver(()=>{if(!form.isConnected){Object.values(photoInputs).forEach(p=>p.dispose());photoCleanup.disconnect();}});photoCleanup.observe(host,{childList:true});
  const growFields=()=>form.querySelectorAll('textarea').forEach(taWarrantyGrowText);growFields();if(typeof ResizeObserver==='function'){let width=-1;const observer=new ResizeObserver(entries=>{if(!form.isConnected){observer.disconnect();return;}const next=entries[0]?.contentRect.width;if(next!==width){width=next;growFields();}});observer.observe(form);const cleanup=new MutationObserver(()=>{if(!form.isConnected){observer.disconnect();cleanup.disconnect();}});cleanup.observe(host,{childList:true});}
  async function run(commit){
   if(!valid()||locked()||Object.values(photoInputs).some(p=>p.loading)||!form.reportValidity())return;let q;try{q=validate();}catch(e){msg.textContent=e.message;return;}
   working=true;const controls=[...form.querySelectorAll('input,textarea,select,button')];controls.forEach(c=>c.disabled=true);msg.textContent=commit?'Preparing report…':'Preparing preview…';let saved=false;
   try{
    if(commit&&!await taConfirmPendingTechnicalDuplicate(q,{id:row.id,site},valid)){msg.textContent='Creation cancelled. Existing report unchanged.';return;}
    const f=await build(q);if(!valid())throw Error('Account or site changed.');
    if(!commit){await showSavedPreview({name:f.name,handle:{getFile:async()=>f}},'0.7',true);msg.textContent='';return;}
    let pdf=null;if(alsoPdf.checked){pdf=await convertWord(f);if(!await isPDF(pdf))throw Error('PDF generation failed. Uncheck PDF to save Word only.');}
    if(!valid())throw Error('Account or site changed.');
    // Re-evaluate the current cloud revision immediately before saving. The write refreshes head and uses compare-and-swap.
     refreshLibraryRows();const checkedHead=window.techCloudSnapshot().id;
     const fresh=await taWarrantyScan(site,owner,[],valid,()=>{});if(!valid()||window.techCloudSnapshot().id!==checkedHead)throw Error('Reports changed during verification. Reopen Warranty and try again.');
     const freshHistory=taWarrantyConditionHistory(rows,fresh.incidents).get(row.id),freshBlock=taWarrantyCreateBlock(freshHistory,false,!!fresh.unread);if(freshBlock){incidents=fresh.incidents;scanInfo={...scanInfo,unread:fresh.unread};msg.textContent=freshBlock;techToast(freshBlock,'warning');return;}
     const filename=await browserTransaction('readwrite',async store=>{
      if(window.techCloudSnapshot().id!==checkedHead)throw Error('Reports changed on another device. Reopen Warranty and try again.');
     if(!valid()||taDeletePathPending(site))throw Error('Account or site changed.');
     const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory'||dir.id!==siteId)throw Error('Site changed.');
     const current=(await taWarrantyReadRecord(await idbResult(store.get(path)))).rows.find(x=>x.id===row.id);
     taWarrantyVerifyFixedDates(row,current);if(current.equipment!==row.equipment||current.location!==row.location)throw Error('Warranty record changed. Reopen Warranty before saving.');
     const parent=await editorDestination(store,pathFor(q)),existing=await idbResult(store.index('parent').getAll(parent)),prior=existing.find(r=>r.id===reportId);
     if(prior)return prior.name;
     const base=editorTargetBase(existing,reportBase(q),new Set(),parent),name=base+'.docx',stamp=Date.now();
     await idbResult(store.add({path:browserPath(parent,name),parent,name,kind:'file',id:reportId,modified:stamp,blob:f}));
     if(pdf){const name=base+'.pdf';await idbResult(store.add({path:browserPath(parent,name),parent,name,kind:'file',id:browserEntryId(),modified:stamp,blob:pdf}));}const after=(await taWarrantyReadRecord(await idbResult(store.get(path)))).rows.find(x=>x.id===row.id);taWarrantyVerifyFixedDates(current,after);return name;
    },'fast-report');
    saved=true;await refreshLibrary();if(valid()){const refreshed=await browserTransaction('readonly',async store=>{const meta=await idbResult(store.getMeta(path)),record=await idbResult(store.get(path));return {...await taWarrantyReadRecord(record),revision:meta?[meta.id,meta.modified,meta.hash||meta.cloudHash||''].join('|'):null};});if(valid()){({rows,rejected,revision}=refreshed);working=false;render();techToast('Saved '+filename+' · linked to '+row.equipment+'.','ok');void scan();}}
   }catch(e){if(valid()){msg.textContent=saved?'Report saved. Refresh Warranty to see the new report.':e.message; if(saved){working=false;render();}}}
   finally{working=false;controls.forEach(c=>c.disabled=false);}
  }
  form.onsubmit=e=>{e.preventDefault();void run(true);};
 }
 function edit(row,candidate=null){
  if(!valid()||locked())return;
  $('taAnalyticsMenu').open=false;$('taAnalyticsMenu').hidden=true;$('taWorkspaceTitle').querySelector('.ta-wc-overview-button')?.remove();$('taAnalyticsMenu').parentElement.querySelector('.ta-wc-header-tabs')?.remove();host.replaceChildren();
  const form=element('form',undefined,'ta-warranty-form'),fields=element('div',undefined,'ta-warranty-fields'),inputs={};
  form.taCanReturn=()=>!working&&!busy;form.taReturn=()=>{if(valid()&&form.taCanReturn())render();};
  form.append(element('h3',candidate?'Confirm warranty':row?'Edit warranty':'Add warranty'));if(candidate)form.append(element('p',candidate.subject+' · '+candidate.location,'ta-warranty-muted'));
  for(const [key,label,type,max,required] of [['equipment','Equipment','text',120,true],['location','Location','text',120,false],['start','Warranty start','date',0,false],['expiry','Warranty expiry','date',0,true],['remarks','Remarks','textarea',500,false]]){
   const wrap=element('label',undefined,'ta-warranty-field'),input=element(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;else input.rows=3;if(max)input.maxLength=max;if(type==='date'){input.min='1000-01-01';input.max='9999-12-31';}input.required=required;input.value=row?.[key]||candidate?.[key]||'';if(candidate&&['equipment','location'].includes(key))input.readOnly=true;wrap.append(element('span',label+(required?' *':'')),input);fields.append(wrap);inputs[key]=input;
  }
  if(candidate){const wrap=element('label',undefined,'ta-warranty-field'),period=element('select');period.append(new Option('Enter actual expiry date',''),...([3,6,12,24,36].map(m=>new Option(m+' months',String(m)))));wrap.append(element('span','Warranty period (optional)'),period);fields.append(wrap);const update=()=>{if(period.value)inputs.expiry.value=taWarrantyExpiry(inputs.start.value,Number(period.value));};period.onchange=update;inputs.start.onchange=update;}
  const msg=element('p',undefined,'ta-warranty-error');msg.setAttribute('role','status');
  const actions=element('div',undefined,'ta-warranty-form-actions'),cancel=button('Cancel',()=>form.taReturn()),save=element('button',candidate?'Confirm Warranty':'Save warranty','primary');save.type='submit';actions.append(cancel,save);form.append(fields,msg,actions);host.append(form);
  form.onsubmit=async e=>{
   e.preventDefault();if(locked()||!valid())return;
   const data={serial:row?.serial||'',supplier:row?.supplier||'',...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]))};
   if(!data.equipment||!validDate(data.expiry)||(data.start&&(!validDate(data.start)||data.start>data.expiry))){msg.textContent='Enter equipment and a valid expiry date. Start must not be later than expiry.';return;}
   save.disabled=cancel.disabled=true;msg.textContent='Saving…';
   try{let checkedHead=null;if(candidate){refreshLibraryRows();checkedHead=window.techCloudSnapshot().id;const source=taWarrantyReferenceRow(site,candidate.source,true);if(!source)throw Error('Source Word report is unavailable. Rescan warranty files.');const [fresh,rules]=await Promise.all([taReadAnalyticsReport(source,owner,true),browserTransaction('readonly',store=>taWarrantyRulesFromStore(store,site))]);const evidence=taWarrantyEvidence(fresh.fields,fresh.rawFields,fresh.naming,fresh.equipmentCategory,stem(source.name));if(fresh.warrantyLink||!/^resolved$/i.test(String(fresh.fields.Status||'').trim())||!rules.rows.some(cat=>taCategoryKey(cat.name)===taCategoryKey(candidate.equipment)&&taWarrantyCategoryTriggers(evidence,cat)))throw Error('Only Resolved Installation reports with an enabled Equipment Category can be accepted. Rescan Warranty.');}const id=row?.id||browserEntryId();await persist(old=>{if(candidate&&(old.rows.some(x=>taWarrantySourceMatches(x.source,candidate.source))||old.rejected.some(x=>taWarrantySourceMatches(x.source,candidate.source))))throw Error('Candidate already reviewed. Reopen Warranty.');return {rows:row?old.rows.map(x=>x.id===id?{...x,...data}:x):[...old.rows,{id,...data,...(candidate?{source:candidate.source,subject:candidate.subject,triggers:candidate.triggers||[],newInstallation:true}:{})}],rejected:old.rejected};},checkedHead);if(valid()){tab=taWarrantyHealth(data,localDate()).state==='expired'?'expired':'accepted';healthFilter='all';searchQuery='';render();techToast('Warranty saved.','ok');}}
   catch(err){if(valid()){msg.textContent=err.message;save.disabled=cancel.disabled=false;}}
  };
 }
 async function scan(){
  if(!valid()||working)return;const generation=++scanGeneration;scanning=true;scanError='';render();const current=()=>valid()&&generation===scanGeneration;
  try{refreshLibraryRows();const cats=await browserTransaction('readonly',async store=>{const dir=await idbResult(store.getMeta(site));if(dir?.id!==siteId)throw Error('Site changed. Reopen Warranty.');return (await taWarrantyRulesFromStore(store,site)).rows;});if(!current())return;
   const result=await taWarrantyScan(site,owner,cats,current,(done,total)=>{const label=$('taWarrantyScanStatus');if(current()&&label)label.textContent='Reading warranty reports… '+done+' / '+total;});
   if(current()){scanInfo=result;candidates=result.candidates;incidents=result.incidents||[];}
  }catch(e){if(current())scanError='Scan incomplete: '+e.message;}
  finally{if(current()){scanning=false;render();}}
 }
 host.append(element('p','Loading warranty records…'));
 try{
  const result=await browserTransaction('readonly',async store=>{
   const dir=await idbResult(store.getMeta(site));if(!dir||dir.kind!=='directory')throw Error('Site no longer exists.');
   const meta=await idbResult(store.getMeta(path)),record=meta?await idbResult(store.get(path)):null;
   return {siteId:dir.id,revision:meta?[meta.id,meta.modified,meta.hash||meta.cloudHash||''].join('|'):null,...await taWarrantyReadRecord(record)};
  });
  if(valid()){({siteId,revision,rows,rejected}=result);render();void scan();}
 }catch(e){if(valid())host.replaceChildren(element('p','Could not load warranty records: '+e.message));}
}