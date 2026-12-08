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
 const before=await browserTransaction('readonly',async store=>{const word=await idbResult(store.get(r.path));if(!word||word.kind!=='file'||word.id!==r.handle.id||word.modified!==r.modified||(r.handle.cloudId&&word.cloudId!==r.handle.cloudId))throw Error('Report changed. Reopen Pending Issues.');return {word,pair:editorPairIn(await idbResult(store.index('parent').getAll(word.parent)),r)};});
 const original=new File([before.word.blob],r.name,{type:DOCX_MIME,lastModified:before.word.modified}),zip=await JSZip.loadAsync(await original.arrayBuffer());if(Object.keys(zip.files).some(n=>n.startsWith('_xmlsignatures/')))throw Error('Digitally signed reports cannot be edited.');const settings=zip.file('word/settings.xml');if(settings){const p=xmlDoc(await settings.async('string')).getElementsByTagNameNS(WORD_NS,'documentProtection')[0];if(p&&['1','true','on'].includes(p.getAttributeNS(WORD_NS,'enforcement')))throw Error('This report is protected against editing.');}
 const part=zip.file('word/document.xml');if(!part)throw Error('Document content unavailable.');const raw=await part.async('string');if(raw.length>8000000||/<!DOCTYPE/i.test(raw))throw Error('Unsupported document.');const xml=xmlDoc(raw),groups=fieldGroups(xml).groups.filter(g=>g.field==='Status');if(groups.length!==1)throw Error('A unique editable Status field could not be found.');const g=groups[0];if(String(g.original).slice((g.prefix||'').length).trim().toLowerCase()!=='pending')throw Error('Status has already changed. Reopen Pending Issues.');g.input={value:status};patchWordGroup(g);const serialized=new XMLSerializer().serializeToString(xml);assertAnchorsPreserved(xmlDoc(raw),xmlDoc(serialized));zip.file('word/document.xml',serialized);const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:DOCX_MIME}),f=new File([blob],r.name,{type:DOCX_MIME});let pdf=null;if(before.pair){msg.textContent='Updating matching PDF…';pdf=await convertWord(f);if(!await isPDF(pdf))throw Error('PDF regeneration failed. Original files retained.');}
 let archive=[];await browserTransaction('readwrite',async store=>{if(owner!==taOwner()||!valid())throw Error('Account or workspace changed.');const current=await idbResult(store.getMeta(r.path));if(!editorSameRecord(current,before.word))throw Error('Report changed on another device.');const pair=editorPairIn(await idbResult(store.index('parent').getAll(current.parent)),r);if((pair||before.pair)&&!editorSameRecord(pair,before.pair))throw Error('Matching PDF changed. Reopen Pending Issues.');archive=await taArchiveStage(store,[current,...(pair?[pair]:[])],'version');await editorWriteMoved(store,current,current.parent,current.name,f);if(pair)await editorWriteMoved(store,pair,pair.parent,pair.name,pdf);});committed=true;await taArchiveFinish(archive);await refreshLibrary();working=false;dlg.close();notice('Status updated to '+status+'.','ok');if(valid())void taWorkspaceIncidents('pending');
 }catch(err){if(committed){working=false;dlg.close();notice('Status saved, but refresh failed: '+err.message,'warning');}else msg.textContent='Could not save status: '+err.message;}finally{working=false;setBusy(false);if(dlg.open){select.disabled=cancel.disabled=close.disabled=false;save.disabled=select.value!=='Resolved';}}
 };
}
async function taWorkspaceIncidents(mode){
 const owner=taOwner(),site=$('taWorkspaceSite').value;if(!owner)return;if(!sites.includes(site)){techToast('Select a registered site first.','info');return;}const epoch=++taWorkspaceEpoch,host=taWorkspaceOpen(mode==='analytics'?'Equipment Analytics':'Pending Issues',mode==='analytics'?site+' · Daily and Technical Reports':site);host.append(element('p','Reading reports…'));
 const valid=()=>epoch===taWorkspaceEpoch&&owner===taOwner()&&$('taWorkspaceDialog').open&&$('taWorkspaceSite').value===site;
 try{
  if(mode==='analytics'){const migrated=await taMigrateDefectiveReports(site,owner,valid,msg=>{if(valid()&&host.firstElementChild)host.firstElementChild.textContent=msg;});if(!valid())return;if(migrated.converted||migrated.skipped)techToast(migrated.converted+' legacy report(s) converted to Resolved.'+(migrated.skipped?' '+migrated.skipped+' report(s) could not be verified; originals preserved.':''),migrated.skipped?'warning':'ok');}
  const rows=library.filter(r=>r.site===site&&!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(r))&&fileFormat(r.name)!=='Other'&&!taDeletePathPending(r.path));
  const items=await taAnalyticsCollect(rows,owner,valid,host.firstElementChild);if(!valid())return;host.taLiveItems=items;host.replaceChildren();
  if(mode==='analytics'){taRenderAnalytics(host,items,site);return;}
  const unreadable=items.filter(x=>x.reason==='Word details could not be read'||x.reason==='No DOCX copy available'),skipped=unreadable.length;
  const pending=taPendingItems(items);
  if(skipped)host.append(element('p',skipped+' report'+(skipped===1?' could':'s could')+' not be read.','muted'));
  taFolderNoticeReadPending(site,items.filter(x=>!x.reason));taRenderPendingSplit(host,pending,site,unreadable,owner,valid);void taSmartRefreshBadge(items,site,owner,()=>valid()&&$('taWorkspaceSite').value===site);
 }catch(e){if(valid()){delete $('taWorkspaceDialog').dataset.liveKey;host.replaceChildren(element('p','Could not load reports: '+e.message));}}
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
function taRenderPendingSplit(host,pending,site,unreadable,owner,valid){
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
 search.type='search';search.id='taPendingSearch';search.placeholder='Search pending issues…';search.setAttribute('aria-label','Search pending issues');search.autocomplete='off';
 const searchBox=element('div',undefined,'ta-pending-searchbox'),searchIcon=element('span',undefined,'ta-pending-search-icon');searchIcon.setAttribute('aria-hidden','true');searchIcon.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>';searchBox.append(searchIcon,search);
 const locationFilter=element('select');locationFilter.setAttribute('aria-label','Filter pending issues by location');locationFilter.append(new Option('All locations',''));for(const loc of [...new Set(pending.map(x=>x.location).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})))locationFilter.append(new Option(loc,loc));
 filter.append(searchBox,locationFilter);host.append(filter);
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
  const visible=pending.filter(x=>taPendingSearchMatch(x,search.value)&&(!locationFilter.value||x.location===locationFilter.value));
  if(!visible.includes(selected)){selected=visible[0]||null;mobileDetail=false;}
  split.classList.toggle('ta-p7-mobile-detail',mobileDetail&&!!selected);
  count.textContent=visible.length+' pending issue'+(visible.length===1?'':'s')+(visible.length!==pending.length?' of '+pending.length:'');
  footer.textContent='Showing '+visible.length+' of '+pending.length+' pending issues'+(skipped?' · '+skipped+' report'+(skipped===1?'':'s')+' could not be read.':'.');
  list.replaceChildren();detail.replaceChildren();
  if(!visible.length)list.append(element('p',search.value.trim()||locationFilter.value?'No issues match your filters.':'No matching issues.','ta-p7-empty'));
  for(const x of visible){
   const item=button('',()=>{selected=x;mobileDetail=true;render(true);},'ta-p7-item');item.setAttribute('aria-pressed',String(x===selected));
   const top=element('div',undefined,'ta-p7-item-top'),copy=element('div');copy.append(element('strong',x.issue||'—','ta-pending-v504-issue'),element('small',x.location||'—','ta-pending-v504-location'));top.append(copy,element('span','›','ta-p7-chevron'));
   const bottom=element('div',undefined,'ta-p7-item-bottom');bottom.append(element('small',(x.date||'—')+' · '+taAgeLabel(x.date)),status());item.append(top,bottom);list.append(item);
  }
  const head=element('div',undefined,'ta-p7-detail-head');const title=element('h3','Issue details');title.tabIndex=-1;head.append(title);detail.append(head);
  if(!selected){detail.append(element('p','Select a pending issue.','ta-p7-empty'));return;}
  const x=selected,menu=moreButton('Actions for '+x.issue,()=>showActionMenu(menu,[{label:'Edit Status',run:()=>editStatus(x)},{label:'Edit Word',run:()=>openReport(x,true)}]));menu.id='taPendingHeaderMenu';menu.classList.add('ta-pending-v504-more');$('taWorkspaceClose').before(menu);
  const hero=element('div',undefined,'ta-p7-hero');hero.append(element('h3',x.issue||'—'),element('small',x.location||'—'),status());detail.append(hero);
  const meta=element('div',undefined,'ta-p7-meta');for(const [label,value] of [['Date of service',x.date||'—'],['Registered site',site],['Age since service',taAgeLabel(x.date)]]){const field=element('div');field.append(element('small',label),element('strong',value));meta.append(field);}detail.append(meta);
  const rec=element('section',undefined,'ta-p7-recommendation');rec.append(element('h4','Recommendation'),element('p',x.recommendation||'No recommendation recorded.'));detail.append(rec);
  const commands=element('div',undefined,'ta-p7-commands');commands.append(button('View report',()=>openReport(x,false),'ta-p7-view ta-p7-report-button'));
  detail.append(commands);
  if(focusDetail&&matchMedia('(max-width:700px)').matches)title.focus();
 };
 overviewButton.onclick=()=>{search.value='';locationFilter.value='';selected=null;mobileDetail=false;render();host.scrollTop=0;};
 search.addEventListener('input',()=>{mobileDetail=false;render();});locationFilter.addEventListener('change',()=>{mobileDetail=false;render();});render();
}

function taReturnFromCategoryList(){const host=$('taWorkspaceBody'),pending=host.querySelector('.ta-p7-split.ta-p7-mobile-detail');if(pending&&matchMedia('(max-width:700px)').matches&&typeof pending.taReturn==='function'){if(!busy&&pending.taCanReturn?.()!==false)pending.taReturn();return true;}const panel=host.querySelector('.ta-category-list,.ta-warranty-recovery,.ta-warranty-form'),back=$('taAnalyticsBack');if(!panel)return false;if(typeof panel.taReturn==='function'){if(!busy&&panel.taCanReturn?.()!==false)panel.taReturn();return true;}if(back.hidden||typeof back.onclick!=='function')return false;if(!busy&&panel.taCanReturn?.()!==false)back.click();return true;}
$('taWorkspaceClose').onclick=()=>{if(!taReturnFromCategoryList())$('taWorkspaceDialog').close();};$('taWorkspaceDialog').addEventListener('close',()=>{if(actionAnchor?.closest('#taWorkspaceDialog'))closeActionMenu();taWorkspaceEpoch++;$('taPendingHeaderMenu')?.remove();$('taAnalyticsMenu').open=false;$('taAnalyticsMenu').hidden=true;$('taAnalyticsBack').hidden=true;$('taAnalyticsBack').onclick=null;$('taAnalyticsCategoryList').onclick=null;});
$('taWorkspaceDialog').addEventListener('cancel',e=>{if(actionAnchor?.closest('#taWorkspaceDialog')){e.preventDefault();closeActionMenu(true);return;}if(taReturnFromCategoryList()||busy)e.preventDefault();});
