async function taPreparePendingResolution(r,onProgress=()=>{}){
 const before=await browserTransaction('readonly',async store=>{const word=await idbResult(store.get(r.path));if(!word||word.kind!=='file'||word.id!==r.handle.id||word.modified!==r.modified||(r.handle.cloudId&&word.cloudId!==r.handle.cloudId))throw Error('Report changed. Reopen Pending Issues.');return {word,pair:editorPairIn(await idbResult(store.index('parent').getAll(word.parent)),r)};});
 const original=new File([before.word.blob],r.name,{type:DOCX_MIME,lastModified:before.word.modified}),zip=await JSZip.loadAsync(await original.arrayBuffer());if(Object.keys(zip.files).some(n=>n.startsWith('_xmlsignatures/')))throw Error('Digitally signed reports cannot be edited.');const settings=zip.file('word/settings.xml');if(settings){const p=xmlDoc(await settings.async('string')).getElementsByTagNameNS(WORD_NS,'documentProtection')[0];if(p&&['1','true','on'].includes(p.getAttributeNS(WORD_NS,'enforcement')))throw Error('This report is protected against editing.');}
 const part=zip.file('word/document.xml');if(!part)throw Error('Document content unavailable.');const raw=await part.async('string');if(raw.length>8000000||/<!DOCTYPE/i.test(raw))throw Error('Unsupported document.');const xml=xmlDoc(raw),groups=fieldGroups(xml).groups.filter(g=>g.field==='Status');if(groups.length!==1)throw Error('A unique editable Status field could not be found.');const g=groups[0];if(String(g.original).slice((g.prefix||'').length).trim().toLowerCase()!=='pending')throw Error('Status has already changed. Reopen Pending Issues.');g.input={value:'Resolved'};patchWordGroup(g);const serialized=new XMLSerializer().serializeToString(xml);assertAnchorsPreserved(xmlDoc(raw),xmlDoc(serialized));zip.file('word/document.xml',serialized);const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:DOCX_MIME}),f=new File([blob],r.name,{type:DOCX_MIME});let pdf=null;if(before.pair){onProgress('Updating original report PDF…');pdf=await convertWord(f);if(!await isPDF(pdf))throw Error('PDF regeneration failed. Original files retained.');}
 return {before,f,pdf};
}
async function taCommitPendingResolution(store,r,prepared){
 const {before,f,pdf}=prepared,current=await idbResult(store.getMeta(r.path));if(!editorSameRecord(current,before.word))throw Error('Original pending report changed on another device. Reopen Pending Issues.');
 const pair=editorPairIn(await idbResult(store.index('parent').getAll(current.parent)),r);if((pair||before.pair)&&!editorSameRecord(pair,before.pair))throw Error('Matching PDF changed. Reopen Pending Issues.');
 const archive=await taArchiveStage(store,[current,...(pair?[pair]:[])],'version');await editorWriteMoved(store,current,current.parent,current.name,f);if(pair)await editorWriteMoved(store,pair,pair.parent,pair.name,pdf);return archive;
}
function taPendingStatusSelect(){const select=ndStatusSelect('Pending');select.replaceChildren(new Option('Pending','Pending'),new Option('Resolved','Resolved'));select.value='Pending';return select;}
function taOpenPendingStatus(r,x,owner,valid){
 if(!valid()||busy||document.getElementById('taPendingStatusDialog'))return;
 const dlg=element('dialog',undefined,'preset-dialog');dlg.id='taPendingStatusDialog';dlg.setAttribute('aria-label','Edit status');
 const head=element('div',undefined,'location-header'),title=element('h2','Edit status'),close=element('button','×','location-close');close.type='button';close.setAttribute('aria-label','Close');head.append(title,close);
 const body=element('div',undefined,'preset-body'),form=element('form',undefined,'site-profile-form'),select=taPendingStatusSelect(),label=element('label','Status'),msg=element('p',undefined,'muted'),actions=element('div',undefined,'row'),cancel=element('button','Cancel'),save=element('button','Save status','primary');
 select.id='taPendingStatusSelect';label.htmlFor=select.id;taStatusColorDropdown(select);select.required=true;select.value='Pending';msg.setAttribute('role','status');cancel.type='button';save.type='submit';save.disabled=true;actions.append(cancel,save);form.append(element('strong',x.issue),label,select,msg,actions);body.append(form);dlg.append(head,body);document.body.append(dlg);
 let working=false;const dismiss=()=>{if(!working)dlg.close();};close.onclick=cancel.onclick=dismiss;dlg.addEventListener('cancel',e=>{e.preventDefault();dismiss();});dlg.addEventListener('close',()=>dlg.remove());dlg.addEventListener('click',e=>{if(e.target!==dlg)return;const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss();});select.onchange=()=>save.disabled=working||select.value!=='Resolved';dlg.showModal();
 form.onsubmit=async e=>{e.preventDefault();const status=select.value;if(working||busy||!valid()||owner!==taOwner()||status!=='Resolved')return;working=true;select.disabled=save.disabled=cancel.disabled=close.disabled=true;setBusy(true);msg.textContent='Saving status…';let committed=false;
 try{
 const prepared=await taPreparePendingResolution(r,text=>msg.textContent=text);
 let archive=[];await browserTransaction('readwrite',async store=>{if(owner!==taOwner()||!valid())throw Error('Account or workspace changed.');archive=await taCommitPendingResolution(store,r,prepared);});committed=true;await taArchiveFinish(archive);await refreshLibrary();working=false;dlg.close();notice('Status updated to '+status+'.','ok');if(valid())void taWorkspaceIncidents('pending');
 }catch(err){if(committed){working=false;dlg.close();notice('Status saved, but refresh failed: '+err.message,'warning');}else msg.textContent='Could not save status: '+err.message;}finally{working=false;setBusy(false);if(dlg.open){select.disabled=cancel.disabled=close.disabled=false;save.disabled=select.value!=='Resolved';}}
 };
}
async function taWorkspaceIncidents(mode){
 const owner=taOwner(),site=$('taWorkspaceSite').value;if(!owner)return;if(!sites.includes(site)){techToast('Select a registered site first.','info');return;}const epoch=++taWorkspaceEpoch,host=taWorkspaceOpen(mode==='analytics'?'Equipment Analytics':'Pending Issues',mode==='analytics'?site+' · Daily and Technical Reports':site);host.append(element('p','Reading reports…'));
 const valid=()=>epoch===taWorkspaceEpoch&&owner===taOwner()&&$('taWorkspaceDialog').open&&$('taWorkspaceSite').value===site;
 try{
  const rows=library.filter(r=>r.site===site&&!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(r))&&fileFormat(r.name)!=='Other'&&!taDeletePathPending(r.path));
  const [items,warranties]=await Promise.all([taAnalyticsCollect(rows,owner,valid,host.firstElementChild),taAnalyticsDeadline(Promise.resolve().then(()=>taEquipmentWarrantyRows(site)),10000,'Warranty coverage').catch(()=>null)]);if(!valid())return;host.taLiveItems=items;host.replaceChildren();
  if(mode==='analytics'){taRenderAnalytics(host,items,site,warranties);return;}
  const unreadable=items.filter(x=>x.reason==='Word details could not be read'||x.reason==='No DOCX copy available'),skipped=unreadable.length;
  const pending=taPendingItems(items);
  if(skipped)host.append(element('p',skipped+' report'+(skipped===1?' could':'s could')+' not be read.','muted'));
  taFolderNoticeReadPending(site,items.filter(x=>!x.reason));taRenderPendingSplit(host,pending,site,unreadable,owner,valid,warranties);void taSmartRefreshBadge(items,site,owner,()=>valid()&&$('taWorkspaceSite').value===site);
 }catch(e){if(valid()){delete $('taWorkspaceDialog').dataset.liveKey;host.replaceChildren(element('p','Could not load reports: '+e.message));if(mode==='analytics'){host.append(taWorkspaceButton('Retry analytics',()=>{if(valid()&&!busy&&!editSession)void taWorkspaceIncidents('analytics');}));console.warn('Equipment Analytics:',e);}}}
}
function taUnreadDisplayName(x,site){
 const full=stem(x.r.name),prefix='TR-'+(x.date||filenameReportDate(x.r.name)||'')+'-'+nameToken(site,60)+'-';
 return (full.toUpperCase().startsWith(prefix.toUpperCase())?full.slice(prefix.length):full).replace(/[-_]+/g,' ').trim()||full;
}
function taOpenUnreadReports(items,site,owner,valid,onRescan=null){
 if(!valid()||owner!==taOwner()||busy||$('taUnreadReportsDialog'))return;
 const dlg=element('dialog',undefined,'preset-dialog');dlg.id='taUnreadReportsDialog';dlg.taLivePaths=items.map(x=>x.r.path);dlg.setAttribute('aria-label','Unreadable reports');
 const head=element('div',undefined,'location-header'),close=element('button','×','location-close');close.type='button';close.setAttribute('aria-label','Close unreadable reports');head.append(element('h2','Unreadable reports'),close);
 const body=element('div',undefined,'preset-body'),summary=element('div',undefined,'ta-unread-summary');summary.append(element('span',site+' · '+items.length+' report'+(items.length===1?'':'s')),element('span',items.length&&items.every(x=>x.type&&x.type===items[0].type)?(reportTypes[items[0].type]||'Reports'):'Reports'));body.append(summary);
 if(!items.length)body.append(element('p','All report files were readable.','muted'));
 let active=null;
 const hideMenu=(focus=false)=>{if(!active)return;const {menu,trigger}=active;menu.hidden=true;trigger.setAttribute('aria-expanded','false');active=null;if(focus)trigger.focus();};
 for(const x of items){
  const row=element('div',undefined,'ta-unread-row'),icon=element('span',undefined,'ta-unread-icon'),copy=element('div',undefined,'ta-unread-copy'),title=element('strong',taUnreadDisplayName(x,site)),format=fileFormat(x.r.name);
  icon.append(actionMenuIcon('Save as PDF'));title.title=x.r.name;copy.append(title);if(x.location)copy.append(element('small',x.location));const meta=element('small',[x.date,format==='PDF'?'PDF':extOf(x.r.name).slice(1).toUpperCase()].filter(Boolean).join(' · '));meta.title=x.r.path||x.r.name;copy.append(meta,element('span',x.reason==='No DOCX copy available'?'No Word copy available':x.reason,'ta-unread-reason'));
  const menu=element('div',undefined,'ta-unread-menu');menu.hidden=true;menu.setAttribute('role','menu');
  const trigger=moreButton('Actions for '+x.r.name,()=>{if(active?.trigger===trigger){hideMenu(true);return;}hideMenu();active={menu,trigger};menu.hidden=false;trigger.setAttribute('aria-expanded','true');menu.querySelector('button:not(:disabled)')?.focus();});trigger.classList.add('ta-unread-more');
  const run=async action=>{if(!valid()||owner!==taOwner()||busy||editSession)return;const current=library.find(r=>r.path===x.r.path&&r.handle?.id===x.r.handle?.id);if(!current){techToast('Report changed. Reopen Pending Issues.','error');return;}if(action==='locate'){
    const type=savedReportType(current),format=fileFormat(current.name);
    if(!sites.includes(current.site)||!Object.hasOwn(reportTypes,type)||!['Word','PDF','Excel'].includes(format)||current.pending||taDeletePathPending(current.path)||cloudBrowseBlocked()){techToast('File location is unavailable. Refresh the library and try again.','error');return;}
    const folder=taReportSearchFileFolder(type,current);hideMenu();dlg.close();$('taWorkspaceDialog').close();showPage('saved');selectLibrarySite(current.site);openReportFolder(type);taDailySearchOpenFolder(folder,format,current);return;
   }
   hideMenu();dlg.close();
   if(action==='view'){if(!$('savedPreview').open)void showSavedPreview(current);return;}
   if(action==='word'){if(format==='PDF'){await savePdfAsWord(current);if(valid()&&owner===taOwner()&&$('taWorkspaceSite').value===site){if(onRescan)await onRescan();else await taWorkspaceIncidents('pending');}}else await downloadLibraryFile(current);return;}
   if(format==='PDF')await downloadLibraryFile(current);else await saveLibraryAsPDF(current);
  };
  for(const [action,label,disabled] of [['view','View report',false],['locate','Locate file',false],['word','Save as Word',format!=='PDF'&&extOf(x.r.name).toLowerCase()!=='.docx'],['pdf','Save as PDF',format!=='PDF'&&extOf(x.r.name).toLowerCase()!=='.docx']]){const b=element('button');b.type='button';b.dataset.action=action;b.setAttribute('role','menuitem');b.disabled=disabled;b.append(actionMenuIcon(action==='locate'?'Open file location':label),element('span',label));b.onclick=()=>void run(action);menu.append(b);}
  row.append(icon,copy,trigger,menu);body.append(row);
 }
 body.append(element('p',items.length+' report'+(items.length===1?' requires':'s require')+' attention','ta-unread-footer'));
 dlg.append(head,body);document.body.append(dlg);close.onclick=()=>dlg.close();dlg.addEventListener('close',()=>dlg.remove());dlg.addEventListener('cancel',e=>{if(active){e.preventDefault();hideMenu(true);}});dlg.addEventListener('keydown',e=>{if(!active||!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();const buttons=[...active.menu.querySelectorAll('button:not(:disabled)')],i=buttons.indexOf(document.activeElement);buttons[(i+(e.key==='ArrowDown'?1:buttons.length-1)+buttons.length)%buttons.length]?.focus();});dlg.addEventListener('click',e=>{if(active&&!active.menu.contains(e.target)&&!active.trigger.contains(e.target))hideMenu();if(e.target!==dlg)return;const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dlg.close();});dlg.showModal();
}
// Independent technical report, using Warranty's visual layout and shared photo controls.
function taPendingTroubleshootData(site,inputs,fixedLocation,fixedEquipment){return {...profileFor(site),site,type:'TECHNICAL-REPORT',mode:'DAMAGED',subjectNaming:true,createdFromTemplate:true,...Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()])),location:String(fixedLocation||'').trim(),equipmentCategory:String(fixedEquipment||'').trim(),status:'Resolved',omitCauses:true,subject:inputs.subject.value.trim().toUpperCase()};}
function taPendingAiChoices(trigger,items,canOpen){
 const panel=element('div',undefined,'ta-pt-ai-providers');panel.id='taPendingAiProviders';panel.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',panel.id);trigger.removeAttribute('aria-haspopup');
 function show(open){panel.hidden=!open;trigger.setAttribute('aria-expanded',String(open));}
 for(const item of items){const b=element('button');b.type='button';b.append(actionMenuIcon(item.label),element('span',item.label));b.onclick=()=>{show(false);trigger.focus({preventScroll:true});void item.run();};panel.append(b);}
 trigger.onclick=()=>{if(!panel.hidden){show(false);return;}if(canOpen()){show(true);panel.querySelector('button')?.focus({preventScroll:true});}};
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();show(false);trigger.focus({preventScroll:true});}});return panel;
}
function taPendingTroubleshoot(site,owner,valid,issue,afterSave=()=>{}){
 const parent=$('taWorkspaceDialog'),storage=root;if(!valid()||owner!==taOwner()||busy||editSession||!storage||$('taPendingTroubleshootDialog'))return;
 const fixedLocation=String(issue?.location||'').trim();if(!fixedLocation||/^(?:—|-|n\/?a|unknown|not recorded)$/i.test(fixedLocation)){techToast('The selected issue has no recorded location. Edit its Word report first.','warning');return;}
 const fixedEquipment=String(issue?.equipmentCategory||'').trim(),source=issue?.r;if(!fixedEquipment||/^(?:—|-|n\/?a|unknown|unclassified|not recorded)$/i.test(fixedEquipment)){techToast('The selected issue has no recorded equipment category. Edit its Word report first.','warning');return;}if(!source?.handle?.id||!source.path||!/\.docx$/i.test(source.name)){techToast('The original Word report is unavailable.','warning');return;}
 const dlg=element('dialog',undefined,'ta-wc-details-popup ta-pending-troubleshoot-popup'),head=element('div',undefined,'ta-wc-popup-head'),close=element('button','×','ta-wc-history-close');dlg.id='taPendingTroubleshootDialog';dlg.setAttribute('aria-label','Create Troubleshoot Report');close.type='button';close.setAttribute('aria-label','Close troubleshoot report');head.append(element('h3','Create Troubleshoot Report'),close);
 const form=element('form',undefined,'ta-warranty-form ta-warranty-troubleshoot'),identity=element('div',undefined,'ta-wt-identity'),msg=element('p','','ta-warranty-error'),inputs={},photoInputs={};msg.setAttribute('role','status');identity.append(element('strong',taSiteDisplayName(site)),element('span','TROUBLESHOOT','ta-wt-mode'));form.append(identity);
 const service=element('section',undefined,'nr-section ta-wt-section'),serviceFields=element('div',undefined,'fields nr-two ta-wt-service'),incident=element('section',undefined,'nr-section nr-incident-details ta-wt-section'),fields=element('div',undefined,'fields nr-two ta-wt-fields');service.append(element('h3','Report Details'),serviceFields);incident.append(element('h3','Incident Details'),fields);
 let working=false,saved=false,categoryReady=false,layout='pair';const active=()=>valid()&&owner===taOwner()&&storage===root&&dlg.open&&sites.includes(site),locked=()=>!active()||busy||working||!navigator.onLine||window.techOfflineReadOnly?.()||taDeletePathPending(site);
 function field(key,label,type,value='',required=false,target=fields,readonly=false){const wrap=element('div',undefined,'ta-wt-field'),caption=element('label',label+(required?' *':'')),input=element(type==='textarea'?'textarea':type==='select'?'select':'input');input.id='ta-pt-'+key;caption.htmlFor=input.id;if(type==='textarea'){input.rows=1;input.maxLength=6000;input.placeholder=key==='action'?'One action per line':'Type '+label.toLowerCase();input.addEventListener('input',()=>taWarrantyGrowText(input));}else if(type!=='select')input.type=type;if(type==='text')input.maxLength=key==='subject'?120:220;if(key==='subject'){input.style.textTransform='uppercase';input.autocapitalize='characters';input.placeholder='Input subject';}input.value=value;input.required=required;if(readonly){input.readOnly=true;input.classList.add('site-locked-field');}else inputs[key]=input;wrap.append(caption,input);target.append(wrap);return input;}
 const date=field('date','Date of service','date',localDate(),true,serviceFields);date.max=localDate();date.min='1000-01-01';
 const location=field('location','Location','text',fixedLocation,true,serviceFields,true);location.setAttribute('aria-readonly','true');location.title='Location from the selected pending issue';
 const profile=profileFor(site);field('company','Company','text',profile.company||'',false,fields,true);field('branch','Branch','text',profile.branch||'',false,fields,true);
 const subject=field('subject','Subject','text','',true);subject.parentElement.classList.add('nr-span');const equipment=field('equipmentCategory','Equipment Issue','text',fixedEquipment,true,fields,true);equipment.setAttribute('aria-readonly','true');equipment.title='Equipment from the selected pending issue';equipment.parentElement.classList.add('nr-span');
 for(const [key,label] of [['action','Action Taken'],['recommendation','Recommendation'],['remarks','Remarks']]){
  if(key==='recommendation'){const status=field('status','Status','text','Resolved',true,fields,true);status.classList.add('nd-fixed-status');status.dataset.status='resolved';status.setAttribute('aria-readonly','true');status.parentElement.classList.add('nr-span');}
  field(key,label,'textarea').parentElement.classList.add('nr-span');
 }
 const photoWrap=element('section',undefined,'nr-section ta-wt-section'),pair=element('div',undefined,'nr-photo-grid ta-wt-photo-grid'),single=element('div',undefined,'nr-photo-grid ta-single-photo ta-wt-photo-grid');photoWrap.append(element('h3','Attached Pictures'));
 const photoCards=nrPhotoCards(mode=>{if(!locked()){layout=mode;paintPhotos();}},'pair');photoWrap.append(photoCards,pair,single);
 const actions=element('div',undefined,'row nr-buttons ta-wt-actions'),cancel=element('button','Cancel'),preview=element('button','View Word'),save=element('button','Create','primary');cancel.type=preview.type='button';save.type='submit';actions.append(cancel,preview,save);
 function sync(){const loading=Object.values(photoInputs).some(p=>p.loading);preview.disabled=save.disabled=working||loading||!categoryReady;close.disabled=cancel.disabled=working||loading;}
 for(const key of ['before','after','single']){const slot=taWarrantyPhotoSlot(key,active,text=>msg.textContent=text,sync);slot.input.id='ta-pt-photo-'+key;photoInputs[key]=slot;(key==='single'?single:pair).append(slot.label);}
 function paintPhotos(){pair.hidden=layout==='single';single.hidden=layout!=='single';photoCards.paint(layout);}paintPhotos();
 const {options,signature,alsoPdf}=taWarrantyReportOptions(),filename=element('div',undefined,'name-preview'),data=()=>taPendingTroubleshootData(site,inputs,fixedLocation,fixedEquipment);
 function updateName(){const q=data();filename.textContent=q.subject&&q.location&&validDate(q.date)?reportBase(q)+'.docx'+(alsoPdf.checked?' · '+reportBase(q)+'.pdf':''):'Filename will appear when report details are complete.';}
 for(const el of [subject,location,date,alsoPdf]){el.addEventListener('input',updateName);el.addEventListener('change',updateName);}
 const ai=element('div',undefined,'ta-wt-ai'),aiTrigger=element('button',undefined,'ta-report-ai-trigger');aiTrigger.type='button';aiTrigger.setAttribute('aria-haspopup','menu');aiTrigger.append(actionMenuIcon('Gemini AI'),element('span','Generate AI'),element('span','⌄'));ai.append(aiTrigger);subject.parentElement.append(ai);
 function controls(v){for(const el of form.querySelectorAll('input,textarea,select,button'))el.disabled=v;sync();}
 const aiChoices=taPendingAiChoices(aiTrigger,[['Gemini AI','gemini'],['Groq AI','groq']].map(([label,provider])=>({label,run:async()=>{if(locked()||!subject.value.trim()||!await techConfirm({title:'Generate with '+label+'?',message:'Send the subject for draft suggestions? Verify all work before saving.',accept:'Generate suggestions'})||locked())return;working=true;controls(true);try{const draft=await window.techGeneratePresetSuggestions(('Troubleshooting '+subject.value.trim()).slice(0,500),provider);if(!active())return;for(const [key,value] of [['action',draft.action],['remarks',draft.remarks],['recommendation',draft.recommendation]])if(inputs[key]&&!inputs[key].value.trim()&&typeof value==='string'){inputs[key].value=value;taWarrantyGrowText(inputs[key]);}msg.textContent='Draft generated. Verify actual work before saving.';}catch(e){msg.textContent=e.message||'AI draft unavailable.';}finally{working=false;controls(false);}}})),()=>{if(locked())return false;if(!subject.value.trim()){msg.textContent='Enter the subject before generating AI suggestions.';subject.focus();return false;}return true;});ai.append(aiChoices);
 function dirty(){return Object.entries(inputs).some(([key,v])=>key!=='date'&&v.value.trim())||date.value!==localDate()||Object.values(photoInputs).some(p=>p.photo)||alsoPdf.checked;}
 async function dismiss(){if(working||Object.values(photoInputs).some(p=>p.loading))return;if(dirty()&&!await techConfirm({title:'Discard report draft?',message:'Unsaved troubleshooting details will be lost.',accept:'Discard draft',tone:'warning'}))return;if(dlg.open&&!working)dlg.close();}
 close.onclick=cancel.onclick=()=>void dismiss();dlg.addEventListener('cancel',e=>{e.preventDefault();void dismiss();});
 dlg.addEventListener('close',()=>{observer?.disconnect();Object.values(photoInputs).forEach(p=>p.dispose());dlg.remove();if(saved&&valid())afterSave();},{once:true});
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(dlg.open)form.querySelectorAll('textarea').forEach(taWarrantyGrowText);}):null;
 const reportId=browserEntryId();
 async function run(commit){
  if(locked()||!categoryReady||Object.values(photoInputs).some(p=>p.loading)||!form.reportValidity())return;
  const q=data();if(!validDate(q.date)||q.date>localDate()||q.location!==fixedLocation||q.equipmentCategory!==fixedEquipment||!nameToken(q.subject,120)||q.status!=='Resolved'||reportBase(q).length>225){msg.textContent='Enter a valid date, location, subject, equipment category and status.';return;}
  working=true;controls(true);msg.textContent=commit?'Preparing report…':'Preparing preview…';
  try{
   if(commit&&!await techConfirm({title:'Resolve this pending issue?',message:'Save the troubleshooting report and update the selected original report to Resolved. Its matching PDF will also be updated when present.',accept:'Create & resolve'}) ){msg.textContent='Creation cancelled. Existing report unchanged.';return;}if(!active())throw Error('Account or workspace changed.');
   const photos={layout};for(const k of layout==='single'?['single']:['before','after'])if(photoInputs[k].photo)photos[k]=photoInputs[k].photo;
   let sig=null;if(signature.checked){try{sig=await sigImage(await (await storage.getFileHandle(SIG_FILE)).getFile());}catch{throw Error('Saved signature unavailable. Uncheck the signature option or save a signature in Create Report.');}}
   const f=await nrBuild(q,photos,q,sig);if(!active())throw Error('Account or site changed.');
   if(!commit){await showSavedPreview({name:reportBase(q)+'.docx',handle:{getFile:async()=>f}},'0.7',true);msg.textContent='';return;}
   let pdf=null;if(alsoPdf.checked){pdf=await convertWord(f);if(!await isPDF(pdf))throw Error('PDF generation failed. Uncheck PDF to save Word only.');}
   if(!active())throw Error('Account or site changed.');
   msg.textContent='Preparing original report resolution…';const prepared=await taPreparePendingResolution(source,text=>msg.textContent=text);let archive=[];
   const name=await browserTransaction('readwrite',async store=>{
    if(!active()||taDeletePathPending(site))throw Error('Account or site changed.');const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory')throw Error('Site no longer exists.');
    const folder=await editorDestination(store,pathFor(q)),existing=await idbResult(store.index('parent').getAll(folder)),prior=existing.find(r=>r.id===reportId);if(prior)return prior.name;
    archive=await taCommitPendingResolution(store,source,prepared);
    const base=editorTargetBase(existing,reportBase(q),new Set(),folder),name=base+'.docx',stamp=Date.now();await idbResult(store.add({path:browserPath(folder,name),parent:folder,name,kind:'file',id:reportId,modified:stamp,blob:f}));if(pdf){const pdfName=base+'.pdf';await idbResult(store.add({path:browserPath(folder,pdfName),parent:folder,name:pdfName,kind:'file',id:browserEntryId(),modified:stamp,blob:pdf}));}return name;
   },'fast-report');
   saved=true;await taArchiveFinish(archive);try{await refreshLibrary();}catch(e){techToast('Report saved. Refresh the library to see it.','warning');}techToast('Saved '+name+' · Original issue resolved.','ok');if(dlg.open)dlg.close();
  }catch(e){if(active())msg.textContent=e.message||'Could not create report.';}finally{working=false;if(dlg.open)controls(false);}
 }
 preview.onclick=()=>void run(false);form.onsubmit=e=>{e.preventDefault();void run(true);};
 form.append(service,incident,photoWrap,filename,options,msg,actions);dlg.append(head,form);parent.append(dlg);dlg.showModal();observer?.observe(form);updateName();sync();
 categoryReady=true;sync();
 return dlg;
}
function taPendingAgeTone(date){const n=taIssueAge(date);return n===null?'unknown':n<=7?'recent':n<=30?'attention':n<=60?'long':'extended';}
function taPendingWarrantyCoverage(issue,warranties,site){if(!Array.isArray(warranties))return 'Coverage unavailable';const link=issue.warrantyLink;if(link?.site===site){const row=warranties.find(w=>w.id===link.id);if(row){const remaining=taWarrantyRemainingLabel(row);return 'Linked warranty · '+(remaining?.textContent||(validDate(row.expiry)&&row.expiry<localDate()?'Expired':'Expiry unavailable'));}return 'Linked warranty not found';}const norm=taDuplicateNormalize,category=norm(issue.equipmentCategory),location=norm(issue.location);if(!category||!location)return 'No verified equipment link';const matches=warranties.filter(w=>norm(w.equipment)===category&&norm(w.location)===location);return matches.length?matches.length+' possible match'+(matches.length===1?'':'es')+' · verify equipment identity':'No matching warranty recorded';}
function taRenderPendingSplit(host,pending,site,unreadable,owner,valid,warranties=null){
 const skipped=unreadable.length;
 const overview=element('section',undefined,'ta-p7-overview');
 const title=$('taWorkspaceTitle'),overviewButton=element('button','Overview','ta-wc-overview-button');
 overviewButton.type='button';overviewButton.setAttribute('aria-label','Pending issues overview');
 title.replaceChildren(overviewButton);$('taWorkspaceSubtitle').textContent='';
 const stats=element('div',undefined,'ta-p7-stats');
 for(const [label,value,kind] of [['Pending issues',pending.length,'pending'],['Affected locations',new Set(pending.map(x=>String(x.location||'').trim()).filter(Boolean)).size,'locations'],['Unreadable reports',skipped,'unread']]){
 const card=element(kind==='unread'?'button':'div',undefined,'ta-p7-stat '+kind);card.append(element('small',label),element('strong',String(value)));if(kind==='unread'){card.type='button';card.setAttribute('aria-label','Trace '+skipped+' unreadable reports');card.onclick=()=>taOpenUnreadReports(unreadable,site,owner,valid);}stats.append(card);}
 overview.append(stats);host.append(overview);
 const filter=element('div',undefined,'ta-pending-filter ta-pending-v504-filter'),search=element('input',undefined,'ta-pending-search');
 search.type='search';search.id='taPendingSearch';search.placeholder='Search issue, equipment or location…';search.setAttribute('aria-label','Search pending issues');search.autocomplete='off';
 const searchBox=element('div',undefined,'ta-pending-searchbox'),searchIcon=element('span',undefined,'ta-pending-search-icon');searchIcon.setAttribute('aria-hidden','true');searchIcon.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>';searchBox.append(searchIcon,search);
 const locationFilter=element('select');locationFilter.setAttribute('aria-label','Filter pending issues by location');locationFilter.append(new Option('All locations',''));for(const loc of [...new Set(pending.map(x=>x.location).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})))locationFilter.append(new Option(loc,loc));
 const sort=element('select');sort.setAttribute('aria-label','Sort pending reports');for(const [value,label] of [['recent','Most recent'],['oldest','Oldest first'],['location','By location']])sort.append(new Option(label,value));filter.append(searchBox,locationFilter,sort);host.append(filter);
 const count=element('div',undefined,'ta-pending-v504-count');count.setAttribute('role','status');host.append(count);
 const currentReport=x=>{if(!valid()||owner!==taOwner()||busy||editSession)return null;const current=library.find(r=>r.path===x.r.path&&r.handle?.id===x.r.handle?.id);if(!current)techToast('Report changed. Reopen Pending Issues and try again.','error');return current||null;};
 const openReport=(x,edit)=>{const current=currentReport(x);if(!current)return;closeActionMenu();if(edit){if(!$('wordEditor').open)void editLibraryWord(current);}else if(!$('savedPreview').open)void showSavedPreview(current);};

 const split=element('div',undefined,'ta-pending-v504 ta-p7-split'),left=element('section',undefined,'ta-p7-left'),listHead=element('div',undefined,'ta-p7-list-head'),list=element('div',undefined,'ta-p7-list'),detail=element('section',undefined,'ta-p7-detail');
 listHead.append(element('strong','Pending reports'));left.append(listHead,list);split.append(left,detail);host.append(split);
 const footer=element('p',undefined,'muted ta-p7-footer');host.append(footer);
 let selected=null,mobileDetail=false;
 split.taCanReturn=()=>!busy;split.taReturn=()=>{mobileDetail=false;render();list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});};
 const button=(label,run,cls)=>{const b=element('button',label,cls);b.type='button';b.onclick=run;return b;};
 const status=()=>{const s=element('span',undefined,'ta-pending-v504-status'),dot=element('span',undefined,'ta-pending-v504-dot');dot.setAttribute('aria-hidden','true');s.append(dot,element('span','Pending'));return s;};
 const editStatus=x=>{const current=currentReport(x);if(current)taOpenPendingStatus(current,x,owner,valid);};
 const render=(focusDetail=false)=>{
  if(actionAnchor?.closest('.ta-pending-v504')||actionAnchor?.id==='taPendingHeaderMenu')closeActionMenu();$('taPendingHeaderMenu')?.remove();
  const visible=pending.filter(x=>(taPendingSearchMatch(x,search.value)||String(x.equipmentCategory||'').toLowerCase().includes(search.value.trim().toLowerCase()))&&(!locationFilter.value||x.location===locationFilter.value)).sort((a,b)=>sort.value==='oldest'?String(a.date||'9999').localeCompare(String(b.date||'9999')):sort.value==='location'?String(a.location||'').localeCompare(String(b.location||'')):String(b.date||'').localeCompare(String(a.date||'')));
  if(!visible.includes(selected)){selected=visible[0]||null;mobileDetail=false;}
  split.classList.toggle('ta-p7-mobile-detail',mobileDetail&&!!selected);
  count.textContent=visible.length+' pending issue'+(visible.length===1?'':'s')+(visible.length!==pending.length?' of '+pending.length:'');
  footer.textContent='Showing '+visible.length+' of '+pending.length+' pending issues'+(skipped?' · '+skipped+' report'+(skipped===1?'':'s')+' could not be read.':'.');
  list.replaceChildren();detail.replaceChildren();
  if(!visible.length)list.append(element('p',search.value.trim()||locationFilter.value?'No issues match your filters.':'No matching issues.','ta-p7-empty'));
  for(const x of visible){
   const item=button('',()=>{selected=x;mobileDetail=true;render(true);},'ta-p7-item');item.setAttribute('aria-pressed',String(x===selected));
   const top=element('div',undefined,'ta-p7-item-top'),copy=element('div');copy.append(element('strong',x.issue||'—','ta-pending-v504-issue'),element('small',x.location||'—','ta-pending-v504-location'));top.append(copy,element('span','›','ta-p7-chevron'));
   const bottom=element('div',undefined,'ta-p7-item-bottom');const age=element('small',(x.date||'—')+' · '+taAgeLabel(x.date),'ta-p7-age');age.dataset.age=taPendingAgeTone(x.date);bottom.append(age,status());if(x.equipmentCategory)copy.append(element('small',x.equipmentCategory,'ta-p7-equipment'));item.append(top,bottom);list.append(item);
  }
  const head=element('div',undefined,'ta-p7-detail-head');const title=element('h3','Issue details');title.tabIndex=-1;head.append(title);detail.append(head);
  if(!selected){detail.append(element('p','Select a pending issue.','ta-p7-empty'));return;}
  const x=selected;
  const hero=element('div',undefined,'ta-p7-hero');const statusRow=element('div',undefined,'ta-p7-status-row');statusRow.append(status());hero.append(element('h3',x.issue||'—'),element('small',x.location||'—'),statusRow);detail.append(hero);
  const meta=element('div',undefined,'ta-p7-meta');for(const [label,value] of [['Equipment issue',x.equipmentCategory||'Not recorded'],['Registered site',site],['Date of service',x.date||'—'],['Age since service',taAgeLabel(x.date)]]){const field=element('div');field.append(element('small',label),element('strong',value));meta.append(field);}detail.append(meta);
  const coverage=element('section',undefined,'ta-p7-coverage');const coverageText=taPendingWarrantyCoverage(x,warranties,site),coverageLine=element('p');const remainingMatch=coverageText.match(/^(Linked warranty · )(\d+ days? left)$/i);if(remainingMatch){const remaining=element('span',remainingMatch[2]);remaining.style.color='#16a34a';remaining.style.fontWeight='600';coverageLine.append(document.createTextNode(remainingMatch[1]),remaining);}else{coverageLine.textContent=coverageText;}coverage.append(element('h4','Warranty coverage'),coverageLine);detail.append(coverage);
  const progress=element('section',undefined,'ta-p7-progress'),steps=element('div',undefined,'ta-p7-steps');progress.append(element('h4','Resolution progress'));steps.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;padding:18px 0 12px;';for(const [label,state] of [['Reported','done'],['Pending','current'],['Resolved','next']]){const step=element('div');step.dataset.step=state;step.style.cssText='position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;min-width:0;text-align:center;';if(state!=='next'){const line=element('div');line.style.cssText='position:absolute;top:17px;left:50%;width:100%;height:0;border-top:4px '+(state==='done'?'solid #16a34a':'dashed #9ca3af')+';z-index:0;';line.setAttribute('aria-hidden','true');step.append(line);}const marker=element('div',state==='done'?'✓':state==='current'?'●':'');marker.style.cssText='position:relative;z-index:1;box-sizing:border-box;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-size:24px;font-weight:700;line-height:1;color:white;background:'+(state==='done'?'#16a34a':state==='current'?'#eab308':'var(--ta-card-bg, #fff)')+';border:3px solid '+(state==='done'?'#16a34a':state==='current'?'#eab308':'#9ca3af')+';';marker.setAttribute('aria-hidden','true');const caption=element('div',label);caption.style.cssText='font-size:clamp(12px,2.5vw,16px);font-weight:500;line-height:1.3;';step.append(marker,caption);if(state==='current')step.setAttribute('aria-current','step');steps.append(step);}progress.append(steps);detail.append(progress);
  const rec=element('section',undefined,'ta-p7-recommendation');rec.append(element('h4','Recommendation'),element('p',x.recommendation||'No recommendation recorded.'));detail.append(rec);
  const original=element('div',undefined,'ta-p7-original'),label=element('span','Original report'),view=button('View',()=>openReport(x,false),'ta-p7-source-action'),locate=button('Locate',()=>{const r=currentReport(x);if(!r)return;const key=savedReportType(r);if(!Object.hasOwn(reportTypes,key))return;const workspace=$('taWorkspaceDialog'),report=$('reportDialog');showPage('saved');selectLibrarySite(site);openReportFolder(key);taDailySearchOpenFolder(taReportSearchFileFolder(key,r),fileFormat(r.name),r);if(workspace.open&&report.open)report.addEventListener('close',()=>{if(workspace.open&&valid())locate.focus({preventScroll:true});},{once:true});},'ta-p7-source-action');original.append(label,view,locate);detail.append(original);
  const commands=element('div',undefined,'ta-p7-commands');commands.append(button('Edit Word',()=>openReport(x,true),'ta-p7-view ta-p7-report-button'),button('Create Troubleshoot',()=>{if(valid()&&owner===taOwner()&&!busy&&!editSession){closeActionMenu();taPendingTroubleshoot(site,owner,valid,x,()=>void taWorkspaceIncidents('pending'));}},'ta-p7-create-troubleshoot'));
  detail.append(commands);
  if(focusDetail&&matchMedia('(max-width:700px)').matches)title.focus();
 };
 overviewButton.onclick=()=>{search.value='';locationFilter.value='';sort.value='recent';selected=null;mobileDetail=false;render();host.scrollTop=0;};
 search.addEventListener('input',()=>{mobileDetail=false;render();});locationFilter.addEventListener('change',()=>{mobileDetail=false;render();});sort.addEventListener('change',()=>{mobileDetail=false;render();});render();
}

function taReturnFromCategoryList(){const host=$('taWorkspaceBody'),pending=host.querySelector('.ta-p7-split.ta-p7-mobile-detail');if(pending&&matchMedia('(max-width:700px)').matches&&typeof pending.taReturn==='function'){if(!busy&&pending.taCanReturn?.()!==false)pending.taReturn();return true;}const panel=host.querySelector('.ta-category-list,.ta-warranty-recovery,.ta-warranty-form'),back=$('taAnalyticsBack');if(!panel)return false;if(typeof panel.taReturn==='function'){if(!busy&&panel.taCanReturn?.()!==false)panel.taReturn();return true;}if(back.hidden||typeof back.onclick!=='function')return false;if(!busy&&panel.taCanReturn?.()!==false)back.click();return true;}
$('taWorkspaceClose').onclick=()=>{if(!taReturnFromCategoryList())$('taWorkspaceDialog').close();};$('taWorkspaceDialog').addEventListener('close',()=>{if($('taWorkspaceDialog').open)return;if(actionAnchor?.closest('#taWorkspaceDialog'))closeActionMenu();taWorkspaceEpoch++;$('taPendingHeaderMenu')?.remove();$('taAnalyticsMenu').open=false;$('taAnalyticsMenu').hidden=true;$('taAnalyticsBack').hidden=true;$('taAnalyticsBack').onclick=null;$('taAnalyticsCategoryList').onclick=null;});
$('taWorkspaceDialog').addEventListener('cancel',e=>{if(actionAnchor?.closest('#taWorkspaceDialog')){e.preventDefault();closeActionMenu(true);return;}if(taReturnFromCategoryList()||busy)e.preventDefault();});
