// Match complete consecutive words in every multiword phrase and exact numeric/alphanumeric tokens. Preserve partial single-word text searches.
/* Utility extracted: taReportSearchMatches */
function taReportSearchFields(query,...fields){return !query||fields.some(text=>taReportSearchMatches(query,taDailySearchNormalize(text)));}
function taDailySearchScope(){
 return Object.hasOwn(reportTypes,reportFilter)&&sites.includes($('filter').value)&&!$('reportDialog').closest('.page').hidden&&!reportSelection;
}
function taDailySearchReset(){taClearLocatedFile();const q=$('dailyGlobalQuery');if(q){q.value='';q.dataset.limit='80';q.dataset.searchMode='suggest';q.dataset.dismissed='false';}const d=$('reportDialog');if(d)d.classList.remove('ta-daily-search-active');}
function taDailySearchOpenFolder(f,format='',target=null){
 if(cloudBrowseBlocked()||target?.pending)return;
 const query=$('dailyGlobalQuery').value;
 if(reportFilter==='TECHNICAL-REPORT'){folderSet(f.year||'',f.month||'',f.location||'',false,f.status||'');folderEquipment=f.equipment||null;}
 else if(reportFilter==='WEEKLY-MONITORING'){if(!sites.includes(f.site)||f.site!==$('filter').value||(target&&target.site!==f.site))return;if(!target){openWeeklySiteFolder(f.site);return;}$('filter').value=f.site;folderSet('','',f.site,false);}
 else folderSet(f.year||'',f.month||'',f.location||'',false,f.status||'');
 if(['Word','PDF','Excel'].includes(format))categoryFilter=format;
 if(target){taLocatedFile={path:target.path,site:target.site,type:reportFilter,id:target.handle?.id,owner:taOwner()};const q=$('dailyGlobalQuery');q.value=query;q.dataset.dismissed='true';q.dataset.searchMode='suggest';}
 if(reportFilter&&folderLeaf())taFolderNoticeClearScope($('filter').value,reportFilter,folderScope());renderLibrary();
 if(target)taScrollLocatedFile(taLocatedFile);else $('reportFileTitle').focus({preventScroll:true});
}
function taReportFolderFiles(key,rows){const formats=key==='WEEKLY-MONITORING'?['Excel','PDF']:['Word','PDF'];return rows.filter(r=>!r.pending&&formats.includes(fileFormat(r.name)));}
function taReportSearchFolders(key,site,rows,currentYear){
 rows=taReportFolderFiles(key,rows);
 const folders=[],add=(name,scope,match=name,detail='')=>{const count=countLogicalReports(rows.filter(r=>folderMatches(r,{key,...scope})));if(count)folders.push({name,...scope,count,match,detail});};
 if(calendarFolderType(key)){
  for(const status of (key==='DAILY-REPORT'?taDailyStatusKeys():[''])){const scope=status?{status}:{},label=status?taVirtualStatusLabel(status):'',scoped=status?rows.filter(r=>taVirtualRowStatus(r)===status):rows;if(status)add(label,scope,label);
   for(const year of folderYears(scoped,currentYear)){add(year,{...scope,year,month:''},[label,year].filter(Boolean).join(' '),label);for(let i=1;i<=12;i++){const month=String(i).padStart(2,'0'),name=reportMonthName(month)+' '+year;add(name,{...scope,year,month},[label,name,year+'-'+month].filter(Boolean).join(' '),[label,year].filter(Boolean).join(' / '));}}
   if(scoped.some(r=>!filenameReportDate(r.name)))add('Date review',{...scope,year:'review'},[label,'Date review'].filter(Boolean).join(' '),label);
  }
 }else if(key==='TECHNICAL-REPORT'){
  const locations=siteLocationFolders(site);
  const push=(name,scope,matching,match=name,detail='')=>{if(matching.length)folders.push({name,...scope,count:countLogicalReports(matching),match,detail});};
  for(const status of ['pending','resolved','status-review']){
   const scoped=rows.filter(r=>taVirtualRowStatus(r)===status),statusLabel=taVirtualStatusLabel(status);
   push(statusLabel,{status},scoped,statusLabel);const groups=new Map();
   for(const r of scoped){const loc=technicalLocationKey(r,locations),date=filenameReportDate(r.name),year=date?date.slice(0,4):'review',month=date?date.slice(5,7):'';let g=groups.get(loc);if(!g){g={all:[],years:new Map(),months:new Map()};groups.set(loc,g);}g.all.push(r);if(!g.years.has(year))g.years.set(year,[]);g.years.get(year).push(r);if(date){const k=year+'-'+month;if(!g.months.has(k))g.months.set(k,[]);g.months.get(k).push(r);}}
   const locs=[...locations];if(groups.has('review')||!locs.length)locs.push({key:'review',label:'Location review'});
   for(const loc of locs){const g=groups.get(loc.key);if(!g)continue;const scope={status,location:loc.key},prefix=statusLabel+' / '+loc.label;
    push(loc.label,scope,g.all,statusLabel+' '+loc.label+' '+loc.key,statusLabel);
    for(const year of [...g.years.keys()].filter(y=>y!=='review').sort().reverse()){
     push(year,{...scope,year},g.years.get(year)||[],statusLabel+' '+loc.label+' '+year,prefix);
     for(let i=1;i<=12;i++){const month=String(i).padStart(2,'0'),name=reportMonthName(month)+' '+year,matching=g.months.get(year+'-'+month)||[];push(name,{...scope,year,month},matching,statusLabel+' '+loc.label+' '+name+' '+year+'-'+month,prefix+' / '+year);for(const [equipment,files] of taVirtualGroups(matching)){const label=taVirtualLabel(equipment);push(label,{...scope,year,month,equipment},files,statusLabel+' '+loc.label+' '+name+' '+label,prefix+' / '+name);}}
    }
    if(g.years.has('review')){const matching=g.years.get('review');push('Date review',{...scope,year:'review'},matching,statusLabel+' '+loc.label+' Date review',prefix);for(const [equipment,files] of taVirtualGroups(matching)){const label=taVirtualLabel(equipment);push(label,{...scope,year:'review',month:'',equipment},files,statusLabel+' '+loc.label+' Date review '+label,prefix+' / Date review');}}
   }
  }
 }else if(key==='WEEKLY-MONITORING'){
  if(sites.includes(site))add(site,{site},site);
 }
 return folders;
}
function taReportSearchFileFolder(key,r,registeredLocations=null){
 const date=filenameReportDate(r.name),year=date?date.slice(0,4):'review';
 if(key==='WEEKLY-MONITORING')return {site:r.site,detail:r.site};
 if(key==='TECHNICAL-REPORT'){
  const locations=registeredLocations||siteLocationFolders(r.site),location=technicalLocationKey(r,locations),label=location==='review'?'Location review':locations.find(x=>x.key===location)?.label||location;
  const month=date?date.slice(5,7):'',equipment=taVirtualRowCategory(r),status=taVirtualRowStatus(r),detail=label+' / '+(date?year+' / '+reportMonthName(month)+' '+year:'Date review');return {location,year,month,...(status?{status}:{}),...(equipment?{equipment}:{}),detail:detail+(equipment?' / '+taVirtualLabel(equipment):'')+(status?' / '+taVirtualStatusLabel(status):'')};
 }
 const month=date?date.slice(5,7):'';
 const status=key==='DAILY-REPORT'?taVirtualRowStatus(r):null,detail=date?year+' / '+reportMonthName(month)+' '+year:'Date review';return {year,month,...(status?{status}:{}),detail:(status?taVirtualStatusLabel(status)+' / ':'')+detail};
}
function taDailySearchFolderIcon(){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','folder-nav-glyph');svg.setAttribute('aria-hidden','true');svg.innerHTML='<path d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v11H2z" fill="#f4d382" stroke="#bd8d30" stroke-width="1.2" stroke-linejoin="round"/><path d="M2 10h20" stroke="#bd8d30" stroke-width="1.2"/>';return svg;
}
// Compact, presentation-only report title; retain the actual filename for matching and actions.
function taSearchDisplayTitle(r,folder,key,date){
 const original=stem(r.name),normalized=original.toUpperCase().replace(/_/g,'-');
 if(key!=='TECHNICAL-REPORT'||!date||!folder.location||folder.location==='review')return original;
 const prefix='TR-'+date+'-'+nameToken(r.site,60)+'-'+folder.location;
 if(normalized.startsWith(prefix+'-'))return original.slice(prefix.length+1).replace(/[_-]+/g,' ').trim()||original;
 return original;
}
function taSearchDisplayDetail(r,folder,key,date){
 const location=key==='TECHNICAL-REPORT'?folder.detail.split(' / ')[0]:r.site;
 const label=date?new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):folder.detail;
 return [location,label,fileFormat(r.name),r.pending?'Saving…':''].filter(Boolean).join(' · ');
}
function taDailySearchResult(name,detail,icon,activate){
 const b=element('button',undefined,'ta-daily-result');b.type='button';
 const copy=element('span',undefined,'ta-daily-result-copy');copy.append(element('strong',name),element('small',detail));const arrow=element('span','↖','ta-daily-result-arrow');arrow.setAttribute('aria-hidden','true');b.append(icon,copy,arrow);b.onclick=()=>{if(!cloudBrowseBlocked())activate();};return b;
}
function taBuildExplorerIndex(key,site){
 if(taExplorerIndex?.key===key&&taExplorerIndex.site===site)return taExplorerIndex;
 const rows=visibleLibrary().filter(r=>r.site===site&&savedReportType(r)===key&&(key==='WEEKLY-MONITORING'?['Excel','PDF'].includes(fileFormat(r.name)):['Word','PDF'].includes(fileFormat(r.name))));
 const locations=key==='TECHNICAL-REPORT'?siteLocationFolders(site):null;
 // Search suggestions and full search show source documents only; folder counts and normal file listings still include PDFs.
 const searchFormat=key==='WEEKLY-MONITORING'?'Excel':'Word';
 const files=rows.filter(r=>fileFormat(r.name)===searchFormat).map(r=>{const folder=taReportSearchFileFolder(key,r,locations);return {r,folder,search:taDailySearchNormalize(r.name),folderSearch:taDailySearchNormalize(folder.detail),date:filenameReportDate(r.name)};}).sort((a,b)=>b.date.localeCompare(a.date)||a.r.name.localeCompare(b.r.name));
 const folders=taReportSearchFolders(key,site,rows,localDate().slice(0,4)).map(f=>({...f,search:taDailySearchNormalize(f.match)}));
 return taExplorerIndex={key,site,files,folders};
}
function renderDailyGlobalSearch(){
 const box=$('dailyGlobalSearch'),panel=$('dailyGlobalResults'),q=$('dailyGlobalQuery'),dialog=$('reportDialog');if(!box||!q||!panel)return;
 const available=taDailySearchScope();box.hidden=!available;if(available){q.setAttribute('aria-label','Search '+reportTypes[reportFilter]+' files and folders');q.placeholder=reportFilter==='WEEKLY-MONITORING'?'Search Excel files or folders…':'Search Word files or folders…';}
 const query=available?taDailySearchNormalize(q.value):'',active=!!query&&q.dataset.dismissed!=='true',full=q.dataset.searchMode==='full';taRefreshSearchDots(query);
 $('dailyGlobalClear').hidden=!q.value;dialog.classList.toggle('ta-daily-search-active',active&&full);panel.hidden=!active;q.setAttribute('aria-expanded',String(active));
 const target=active&&!full?box:$('taExplorerContent');if(panel.parentElement!==target){if(target===box)target.append(panel);else target.prepend(panel);}
 panel.classList.toggle('ta-smart-suggestions',!full);
 if(!active){$('dailyGlobalList').replaceChildren();return;}
 if(!full){const field=box.querySelector('.ta-daily-search-field').getBoundingClientRect(),bounds=dialog.getBoundingClientRect(),viewport=window.visualViewport;const bottom=Math.min(bounds.bottom,viewport?viewport.offsetTop+viewport.height:innerHeight);panel.style.setProperty('--ta-suggestion-height',Math.max(80,Math.min(420,bottom-field.bottom-14))+'px');}
 const key=reportFilter,site=$('filter').value;if(['TECHNICAL-REPORT','DAILY-REPORT'].includes(key))taVirtualEnsure(site,taReportFolderFiles(key,selectedRows().filter(r=>savedReportType(r)===key)));const index=taBuildExplorerIndex(key,site),matches=x=>taReportSearchMatches(query,x.search)||taReportSearchMatches(query,x.folderSearch||'');
 const foundFolders=index.folders.filter(matches),foundFiles=index.files.filter(matches),count=foundFolders.length+foundFiles.length,limit=full?Math.max(80,Number(q.dataset.limit)||80):6,list=$('dailyGlobalList');
 list.replaceChildren();panel.classList.toggle('ta-smart-suggestions',!full);
 $('dailyGlobalCount').textContent=full?foundFiles.length+' matching report'+(foundFiles.length===1?'':'s')+(foundFolders.length?' · '+foundFolders.length+' folder'+(foundFolders.length===1?'':'s'):''):'Search suggestions · '+count+' match'+(count===1?'':'es');
 if(!count){list.append(element('div','No matching files or folders. Try a different filename or folder name.','ta-daily-empty'));return;}
 const fileLimit=full?Math.max(0,limit-Math.min(foundFolders.length,limit)):Math.min(limit,foundFiles.length),shownFiles=foundFiles.slice(0,fileLimit),shownFolders=foundFolders.slice(0,Math.max(0,limit-shownFiles.length));
 const appendFolders=()=>{if(shownFolders.length){if(full)list.append(element('h4','Folders'));for(const f of shownFolders)list.append(taDailySearchResult(f.name,(f.detail?f.detail+' · ':'')+f.count+' report'+(f.count===1?'':'s'),taDailySearchFolderIcon(),()=>taDailySearchOpenFolder(f)));}};if(full)appendFolders();
 if(shownFiles.length){if(full)list.append(element('h4','Matching reports'));for(const {r,folder,date} of shownFiles){
  const row=element('div',undefined,'ta-daily-result-wrap'),b=taDailySearchResult(full?r.name:taSearchDisplayTitle(r,folder,key,date),full?folder.detail+(r.pending?' · Saving…':''):taSearchDisplayDetail(r,folder,key,date),fileBadge(r.name),()=>taDailySearchOpenFolder(folder,fileFormat(r.name),r));b.disabled=!!r.pending;b.title='Locate '+r.name;b.setAttribute('aria-label','Locate '+r.name+' · Search match');b.firstElementChild.after(taSearchMatchDot());
  row.append(b);list.append(row);
 }}
 if(!full)appendFolders();
 if(count>shownFolders.length+shownFiles.length){const more=element('button',full?'Show more results':'View all '+count+' results','ta-daily-more');more.type='button';more.onclick=()=>{const top=panel.scrollTop;q.dataset.searchMode='full';q.dataset.dismissed='false';q.dataset.limit=String(full?limit+80:80);renderDailyGlobalSearch();panel.scrollTop=full?top:0;};list.append(more);}
}

function resetReportFilters(){taDailySearchReset();folderEquipment=null;folderStatus=folderStatusTarget='';folderYear=folderMonth=folderLocation='';reportSelectionReset();$('search').value='';$('yearFilter').value='';$('monthFilter').value='';$('sortFiles').value='newest';categoryFilter=reportFilter==='WEEKLY-MONITORING'?'Excel':'Word';}
function selectLibrarySite(site){reportFilter='';$('filter').value=site;resetReportFilters();renderLibrary();}
function syncReportPopup(){const d=$('reportDialog'),show=!!reportFilter&&sites.includes($('filter').value)&&!d.closest('.page').hidden;if(show&&!d.open){d.showModal();$('reportFileTitle').focus({preventScroll:true});}else if(!show&&d.open){closeActionMenu();d.close();}}
/* Utility extracted: filenameReportDate */
/* Utility extracted: reportMonthName */
function folderYears(rows){return [...new Set(rows.map(r=>filenameReportDate(r.name).slice(0,4)).filter(Boolean))].sort((a,b)=>b.localeCompare(a));}
function siteLocationFolders(site){
 const map=new Map();for(const value of presetValues(site,'locations')){const key=nameToken(value,60);if(key&&!map.has(key))map.set(key,value);}
 return [...map].map(([key,label])=>({key,label})).sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}));
}
function technicalLocationKey(r,registeredLocations=null){
 const date=filenameReportDate(r.name);if(!date)return 'review';
 const prefix='TR-'+date+'-'+nameToken(r.site,60)+'-',base=stem(r.name).replace(/_COPY-\d+$/i,'').toUpperCase().replace(/_/g,'-');
 if(!base.startsWith(prefix))return 'review';
 const remainder=base.slice(prefix.length);
 if(remainder==='TECHNICAL-REPORT-DRAFT'||remainder==='LOCATION')return 'review';
 const matches=(registeredLocations||siteLocationFolders(r.site)).filter(x=>remainder===x.key||remainder.startsWith(x.key+'-')).sort((a,b)=>b.key.length-a.key.length);
 return matches[0]?.key||'review';
}

 // Virtual equipment folders: original report paths and documents never change.
 const taVirtualReview='review',taVirtualUnclassified='unclassified';
 function taVirtualCategoryKey(value){const name=String(value||'').trim().toUpperCase();return name&&name!=='UNCLASSIFIED'?'category:'+name:taVirtualUnclassified;}
 function taVirtualLabel(key){return key===taVirtualReview?'Needs review':key===taVirtualUnclassified?'Unclassified':String(key||'').replace(/^category:/,'');}
 function taVirtualSignature(rows,owner,site){return JSON.stringify([owner,site,rows.map(r=>[r.path,r.name,taReportIndexRevision(r)]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]);}
 async function taVirtualClassify(rows,owner,read=taReadAnalyticsReport,alive=()=>owner===taOwner()){
  const map=new Map(),logical=taAnalyticsLogicalRows(rows);let next=0,failed=0;
  async function scan(){while(alive()&&next<logical.length){const {files}=logical[next++],word=files.find(r=>/\.docx$/i.test(r.name));let key=taVirtualReview,status='status-review';
   if(word){try{const value=await read(word,owner,true);key=taVirtualCategoryKey(value.equipmentCategory);status=savedReportType(word)==='DAILY-REPORT'?taDailyVirtualStatus(value):taVirtualStatusKey(value.fields?.Status);}catch{failed++;}}
   if(!alive())return;for(const r of files)map.set(r.path,{key,status,revision:taReportIndexRevision(r)});
  }}
  await Promise.all(Array.from({length:Math.min(4,logical.length)},scan));return {map,failed};
 }
 function taVirtualStatusKey(value){const s=String(value||'').trim().toLowerCase().replace(/[.!]$/,'');return s==='pending'?'pending':s==='resolved'||s==='defective'?'resolved':'status-review';}
 function taDailyStatusKeys(){return ['resolved','pending','no-issue'];}
 function taDailyVirtualStatus(value){const fields=value.fields||{},raw=taAnalyticsMeaningful(fields.Status);if(taAnalyticsNoIssue(raw)||taAnalyticsEmptyWord(fields,value.naming,'DAILY-REPORT')||(value.dailyNoIssue&&taDailyNoIssueFields(fields)))return 'no-issue';return taVirtualStatusKey(raw);}
 function taVirtualStatusLabel(key){return key==='pending'?'Pending':key==='resolved'?'Resolved':key==='no-issue'?'No Issue':'Status review';}
 function taVirtualRowStatus(r){const state=taVirtualEquipment;if(!state||state.owner!==taOwner()||state.site!==r.site||!state.ready)return null;const entry=state.map.get(r.path);if(!entry||entry.revision!==taReportIndexRevision(r))return null;const status=entry.status||'status-review';return savedReportType(r)==='DAILY-REPORT'&&status==='status-review'?'no-issue':status;}
 function taVirtualRowCategory(r){const state=taVirtualEquipment;if(!state||state.owner!==taOwner()||state.site!==r.site||!state.ready)return null;const entry=state.map.get(r.path);return entry&&entry.revision===taReportIndexRevision(r)?entry.key:null;}
 function taVirtualSet(category=null){folderSet(folderYear,folderMonth,folderLocation,false);folderEquipment=category;if(category)taFolderNoticeClearScope($('filter').value,reportFilter,folderScope());renderLibrary();$('reportFileTitle').focus({preventScroll:true});}
 function taVirtualEnsure(site,rows){
  const owner=taOwner();if(!owner)return null;const signature=taVirtualSignature(rows,owner,site);
  if(taVirtualEquipment?.signature===signature)return taVirtualEquipment;
  const state={owner,site,signature,ready:false,map:new Map(),failed:0};taVirtualEquipment=state;
  const alive=()=>taVirtualEquipment===state&&owner===taOwner();
  const refresh=()=>{if(!['TECHNICAL-REPORT','DAILY-REPORT'].includes(reportFilter)||$('filter').value!==site)return;renderLibrary();if(taLocatedFile)taScrollLocatedFile(taLocatedFile);};
  void taVirtualClassify(rows,owner,taReadAnalyticsReport,alive).then(result=>{if(!alive())return;Object.assign(state,result,{ready:true});refresh();}).catch(()=>{if(!alive())return;state.map=new Map(rows.map(r=>[r.path,{key:taVirtualReview,status:'status-review',revision:taReportIndexRevision(r)}]));state.ready=true;state.error=true;refresh();});
  return state;
 }
 function taVirtualGroups(rows){const groups=new Map();for(const r of rows){const key=taVirtualRowCategory(r);if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}return [...groups].sort(([a],[b])=>{const rank=k=>k.startsWith('category:')?0:k===taVirtualUnclassified?1:2;return rank(a)-rank(b)||taVirtualLabel(a).localeCompare(taVirtualLabel(b),undefined,{numeric:true});});}
 function taVirtualRetry(){taVirtualEquipment=null;renderLibrary();}

function calendarFolderType(key=reportFilter){return key==='DAILY-REPORT'||key==='PMS';}
function folderScopedType(key=reportFilter){return calendarFolderType(key)||['TECHNICAL-REPORT','WEEKLY-MONITORING'].includes(key);}
function taTechnicalPeriod(){return !!(folderLocation&&(folderYear==='review'||(folderYear&&folderMonth)));}
function folderLeaf(key=reportFilter){return calendarFolderType(key)?((key!=='DAILY-REPORT'||!!folderStatus)&&(folderYear==='review'||!!(folderYear&&folderMonth))):key==='TECHNICAL-REPORT'?!!(folderStatus&&taTechnicalPeriod()&&folderEquipment):key==='WEEKLY-MONITORING'?!!folderLocation&&folderLocation===$('filter').value&&sites.includes(folderLocation):true;}
function folderScope(key=reportFilter){return calendarFolderType(key)?{key,year:folderYear,month:folderMonth,...(key==='DAILY-REPORT'?{status:folderStatus}:{})}:key==='TECHNICAL-REPORT'?{key,status:folderStatus,location:folderLocation,year:folderYear,month:folderMonth,...(folderEquipment?{equipment:folderEquipment}:{})}:key==='WEEKLY-MONITORING'?{key,site:folderLocation}:null;}
function folderMatches(r,scope){
 if(!scope)return true;
 if(scope.key==='WEEKLY-MONITORING')return r.site===scope.site&&savedReportType(r)==='WEEKLY-MONITORING'&&['Excel','PDF'].includes(fileFormat(r.name));
 if(scope.key==='TECHNICAL-REPORT'){const d=filenameReportDate(r.name);return savedReportType(r)==='TECHNICAL-REPORT'&&(!scope.status||taVirtualRowStatus(r)===scope.status)&&(!scope.location||technicalLocationKey(r)===scope.location)&&(!scope.year||(scope.year==='review'?!d:d.slice(0,4)===scope.year))&&(!scope.month||d.slice(5,7)===scope.month)&&(!scope.equipment||(!r.pending&&taVirtualRowCategory(r)===scope.equipment));}
 const d=filenameReportDate(r.name);if(scope.key==='DAILY-REPORT'){if(savedReportType(r)!==scope.key||(scope.status&&taVirtualRowStatus(r)!==scope.status))return false;if(!scope.year)return true;}return scope.year==='review'?!d:!!d&&(!scope.year||d.slice(0,4)===scope.year)&&(!scope.month||d.slice(5,7)===scope.month);
}
function folderSet(year='',month='',location='',render=true,status=(location||(reportFilter==='DAILY-REPORT'&&year))?folderStatus:''){resetReportFilters();folderYear=year;folderMonth=month;folderLocation=location;folderStatus=['TECHNICAL-REPORT','DAILY-REPORT'].includes(reportFilter)?status:'';if(render){if(reportFilter&&folderLeaf())taFolderNoticeClearScope($('filter').value,reportFilter,folderScope());renderLibrary();$('reportFileTitle').focus({preventScroll:true});}}
function folderOpenReportName(key,site,name){
 if(key==='WEEKLY-MONITORING'&&sites.includes(site))folderSet('','',site,false);
 if(calendarFolderType(key)){const d=filenameReportDate(name);folderSet(d?d.slice(0,4):'review',d?d.slice(5,7):'','',false,'');if(key==='DAILY-REPORT')folderStatusTarget=name;}
 if(key==='TECHNICAL-REPORT'){const d=filenameReportDate(name);folderSet(d?d.slice(0,4):'review',d?d.slice(5,7):'',technicalLocationKey({site,name}),false,'');folderStatusTarget=name;}
}
// Folder artwork: retain the original folder paths; use the actual saved file formats.
function reportFolderPapers(rows=[],hasSubfolders=false){
 if(hasSubfolders)return '<rect x="9" y="-2" width="30" height="29" rx="4" fill="#fff" stroke="#aab7c6" stroke-width=".7"/><rect x="14" y="2" width="20" height="3" rx="1.5" fill="#cbd5e1"/><rect x="14" y="8" width="15" height="2" rx="1" fill="#dbe3ec"/>';
 const types=new Set(rows.filter(r=>!r.pending).map(r=>fileFormat(r.name))),formats=['Word','Excel','PDF','Other'].filter(f=>types.has(f));
 if(!formats.length)return '';
 const colors={Word:'#2864b8',Excel:'#218354',PDF:'#dc2626',Other:'#64748b'},letters={Word:'W',Excel:'X',PDF:'PDF',Other:'·'};
 const layouts=formats.length===1?[{x:12,y:-2,w:24,angle:0}]:formats.length===2?[{x:20,y:-2,w:19,angle:11},{x:7,y:-1,w:22,angle:-9}]:formats.length===3?[{x:24,y:0,w:18,angle:15},{x:15,y:-4,w:18,angle:0},{x:5,y:0,w:18,angle:-14}]:[{x:29,y:1,w:15,angle:15},{x:21,y:-3,w:16,angle:5},{x:12,y:-4,w:17,angle:-4},{x:4,y:0,w:16,angle:-13}];
 // Draw the right-hand sheet first (PDF at right, Word at left for the approved mix).
 return formats.slice().reverse().map((format,i)=>{const {x,y,w,angle}=layouts[i],mark=format==='PDF'?15:10,bx=x+2,by=y+3;return '<g transform="rotate('+angle+' '+(x+w/2)+' 20)"><rect x="'+x+'" y="'+y+'" width="'+w+'" height="29" rx="1" fill="#fff" stroke="#aab7c6" stroke-width=".6"/><rect x="'+bx+'" y="'+by+'" width="'+Math.min(mark,w-4)+'" height="7.5" rx="1" fill="'+colors[format]+'"/><text x="'+(bx+Math.min(mark,w-4)/2)+'" y="'+(by+5.8)+'" text-anchor="middle" font-size="'+(format==='PDF'?5.2:6.5)+'" font-family="Arial,sans-serif" font-weight="700" fill="#fff">'+letters[format]+'</text></g>';}).join('');
}
function folderTile(name,desc,count,activate,rows=[],hasSubfolders=false){
 const b=element('button',undefined,'folder-nav-tile');b.type='button';b.setAttribute('aria-label','Open '+name+', '+count+' reports');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 -6 48 46');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','folder-nav-glyph');svg.innerHTML='<path d="M3 10V6a3 3 0 0 1 3-3h12l5 5h19a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" fill="#E2B556" stroke="#BD8D30" stroke-width="1.3"/>'+reportFolderPapers(rows,hasSubfolders)+'<path d="M3 15h42v18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" fill="#F4D382" stroke="#BD8D30" stroke-width="1.3"/>';
 const details=element('div',undefined,'folder-nav-copy');details.append(element('strong',name),element('span',desc),element('small',count+' report'+(count===1?'':'s')));b.append(svg,details,element('span','›','folder-nav-chevron'));b.onclick=()=>{if(!cloudBrowseBlocked())activate();};return b;
}
function renderExplorerTree(inFolder,rows){
 const tree=$('taExplorerTree'),list=$('taExplorerList'),toggle=$('taExplorerToggle'),key=reportFilter,site=$('filter').value,active=inFolder&&folderScopedType(key);
 const collapse=()=>{tree.dataset.expanded='false';toggle.setAttribute('aria-expanded','false');toggle.firstElementChild.textContent='▸';};
 const showTree=active&&!document.documentElement.classList.contains('ta-mobile-installed');
 tree.hidden=!showTree;if(!showTree){list.replaceChildren();tree.dataset.technicalScope='';collapse();return;}
 const identity=key+'|'+site;if(tree.dataset.identity!==identity){tree.dataset.identity=identity;collapse();}
 const rootOnly=!folderStatus&&!folderLocation&&!folderYear&&folderEquipment===null;
 const previousScope=tree.dataset.technicalScope||'';tree.dataset.technicalScope=rootOnly?'root':'location';
 if(rootOnly)collapse();else if(previousScope==='root'&&matchMedia('(max-width:760px)').matches){tree.dataset.expanded='true';toggle.setAttribute('aria-expanded','true');toggle.firstElementChild.textContent='▾';}
 const top=$('taExplorerNodes').scrollTop;list.replaceChildren();
 const choose=fn=>{if(cloudBrowseBlocked())return;fn();};
 const node=(name,depth,selected,branch,expanded,fn)=>{const b=element('button',undefined,'ta-explorer-node');b.type='button';b.style.setProperty('--tree-depth',depth);b.append(element('span',branch?(expanded?'▾':'▸'):'','ta-explorer-caret'),taDailySearchFolderIcon(),element('span',name,'ta-explorer-name'));if(selected)b.setAttribute('aria-current','page');if(branch)b.setAttribute('aria-expanded',String(expanded));b.title=name;b.onclick=()=>choose(fn);list.append(b);return b;};
 node(reportTypes[key],0,rootOnly,true,!rootOnly,()=>folderSet());
 if(rootOnly){$('taExplorerNodes').scrollTop=0;return;}
 // All report types show the selected path only; siblings remain in the main folder pane.
 const yearPath=(loc,depth)=>{
  if(!folderYear)return;
  const y=folderYear,m=folderMonth;
  const technical=key==='TECHNICAL-REPORT',categorized=technical&&!!folderEquipment;
  node(y==='review'?'Date review':y,depth,!m&&!categorized,y!=='review'||technical,!!m||categorized,()=>folderSet(y,'',loc));
  if(m&&y!=='review')node(reportMonthName(m),depth+1,!categorized,technical,categorized,()=>folderSet(y,m,loc));
  if(categorized)node(taVirtualLabel(folderEquipment),depth+(m?2:1),true,false,false,()=>taVirtualSet(folderEquipment));
 };
 if(key==='WEEKLY-MONITORING'){
  if(folderLocation)node(folderLocation,1,true,false,false,()=>openWeeklySiteFolder(folderLocation));
 }else if(calendarFolderType(key)){
  if(key==='DAILY-REPORT'&&folderStatus){node(taVirtualStatusLabel(folderStatus),1,!folderYear,true,!!folderYear,()=>folderSet('','','',true,folderStatus));yearPath('',2);}else yearPath('',1);
 }else if(key==='TECHNICAL-REPORT'){
  const loc=folderLocation,label=loc==='review'?'Location review':siteLocationFolders(site).find(x=>x.key===loc)?.label||loc;
  if(folderStatus)node(taVirtualStatusLabel(folderStatus),1,!loc,true,!!loc,()=>folderSet('','','',true,folderStatus));
  if(loc){node(label,2,!folderYear,true,!!folderYear,()=>folderSet('','',loc));yearPath(loc,3);}
 }
 $('taExplorerNodes').scrollTop=top;
}
function renderReportFolders(inFolder,rows){
 const active=inFolder&&folderScopedType(),browser=$('reportFolders'),grid=$('folderNavGrid'),daily=calendarFolderType(),site=$('filter').value;
 let state=null;if(active&&reportFilter==='DAILY-REPORT'){const confirmed=taReportFolderFiles(reportFilter,rows);state=taVirtualEnsure(site,confirmed);if(state?.ready){const located=taLocatedFile&&confirmed.find(r=>taIsLocatedFile(r)),target=folderStatusTarget&&confirmed.find(r=>r.name===folderStatusTarget||stem(r.name)===stem(folderStatusTarget));if(located||target){folderStatus=taVirtualRowStatus(located||target)||'';folderStatusTarget='';}if(folderStatus&&!confirmed.some(r=>taVirtualRowStatus(r)===folderStatus)){folderStatus=folderYear=folderMonth='';}else if(folderStatus&&folderYear&&!confirmed.some(r=>folderMatches(r,folderScope()))){if(folderMonth&&confirmed.some(r=>folderMatches(r,{key:reportFilter,status:folderStatus,year:folderYear})))folderMonth='';else folderYear=folderMonth='';}}}
 if(active&&reportFilter==='TECHNICAL-REPORT'){const confirmed=taReportFolderFiles(reportFilter,rows);state=taVirtualEnsure(site,confirmed);if(state?.ready){const located=taLocatedFile&&confirmed.find(r=>taIsLocatedFile(r)),target=folderStatusTarget&&confirmed.find(r=>r.name===folderStatusTarget||stem(r.name)===stem(folderStatusTarget));if(located||target){const r=located||target;folderStatus=taVirtualRowStatus(r)||'';folderEquipment=taVirtualRowCategory(r);folderStatusTarget='';}if(folderStatus&&!confirmed.some(r=>taVirtualRowStatus(r)===folderStatus)){folderStatus=folderYear=folderMonth=folderLocation='';folderEquipment=null;}if(taTechnicalPeriod()){const scope={key:reportFilter,status:folderStatus,location:folderLocation,year:folderYear,month:folderMonth},matching=confirmed.filter(r=>folderMatches(r,scope));if(folderEquipment&&!matching.some(r=>taVirtualRowCategory(r)===folderEquipment))folderEquipment=null;}}}
 const leaf=active&&folderLeaf()&&(reportFilter!=='DAILY-REPORT'||!!state?.ready);
 $('reportDialog').classList.toggle('folder-browse',active&&!leaf);$('reportDialog').classList.toggle('daily-date-folders',active&&daily);
 browser.hidden=!active||leaf;$('siteFiles').hidden=!inFolder||(active&&!leaf);$('folderUp').hidden=!active||!(folderStatus||folderYear||folderLocation||folderEquipment!==null);$('reportSelectToggle').hidden=active&&!leaf;
 $('folderTrailLabel').textContent='Report library';
 if(!active)return;
 if(reportFilter==='WEEKLY-MONITORING'){
  $('reportFolderSite').textContent=taSiteDisplayName(site);$('folderTrailLabel').textContent='Weekly Monitoring'+(leaf?' › '+site:'');$('reportFileTitle').textContent=leaf?site+' · Weekly Monitoring':'Weekly Monitoring folders';$('folderUp').hidden=!leaf;
  if(leaf)return;
  $('folderNavHeading').textContent='Site folders';$('folderNavHint').textContent='Weekly reports for '+taSiteDisplayName(site)+' only.';grid.replaceChildren();
  const workbooks=taReportFolderFiles('WEEKLY-MONITORING',rows.filter(r=>r.site===site&&savedReportType(r)==='WEEKLY-MONITORING'));let count=0;
  for(const name of sites.includes(site)?[site]:[]){const matching=workbooks.filter(r=>r.site===name);if(!matching.length)continue;count++;const wrap=element('div',undefined,'daily-folder-card');const open=folderTile(name,'Weekly Monitoring',countLogicalReports(matching),()=>openWeeklySiteFolder(name),matching,false);taFolderNoticeBindScope(open,name,'WEEKLY-MONITORING',{key:'WEEKLY-MONITORING',site:name});wrap.append(open);grid.append(wrap);}
  $('folderNavCount').textContent=count+' folder'+(count===1?'':'s');if(!count)grid.append(element('div','No folders with saved reports yet.','ta-daily-empty'));return;
 }
 rows=taReportFolderFiles(reportFilter,rows);
 const locations=daily?[]:siteLocationFolders(site),locLabel=folderLocation==='review'?'Location review':locations.find(x=>x.key===folderLocation)?.label||folderLocation;
 const detail=daily?[reportFilter==='DAILY-REPORT'&&folderStatus?taVirtualStatusLabel(folderStatus):'',folderYear==='review'?'Date review':folderYear,folderMonth?reportMonthName(folderMonth):''].filter(Boolean).join(' › '):[folderStatus?taVirtualStatusLabel(folderStatus):'',locLabel,folderYear==='review'?'Date review':folderYear,folderMonth?reportMonthName(folderMonth):'',folderEquipment?taVirtualLabel(folderEquipment):''].filter(Boolean).join(' › ');
 $('folderTrailLabel').textContent=reportTypes[reportFilter]+(detail?' › '+detail:'');
 $('reportFileTitle').textContent=leaf?detail+' · '+reportTypes[reportFilter]+' files':detail?reportTypes[reportFilter]+' · '+detail:reportTypes[reportFilter]+' folders';
 if(leaf)return;
 grid.replaceChildren();let count=0;
 const tile=(name,desc,scope,fn)=>{if(['TECHNICAL-REPORT','DAILY-REPORT'].includes(scope.key)&&folderStatus&&!scope.status)scope={...scope,status:folderStatus};const matching=rows.filter(r=>folderMatches(r,scope));if(!matching.length)return;const open=folderTile(name,desc,countLogicalReports(matching),fn,matching,(calendarFolderType(scope.key)&&((scope.key==='DAILY-REPORT'&&!scope.year)||(!!scope.year&&scope.year!=='review'&&!scope.month)))||(scope.key==='TECHNICAL-REPORT'&&!scope.equipment));const wrap=element('div',undefined,'daily-folder-card'),menu=moreButton('Options for '+name,()=>categoryMenu(menu,site,scope.key,scope,{folderTile:true,name,downloadOnly:reportFilter!=='DAILY-REPORT'}));taFolderNoticeBindScope(menu,site,scope.key,scope);if(scope.status&&!scope.location&&!scope.year){open.dataset.reportStatus=scope.status;const color=scope.status==='pending'?'#a16207':scope.status==='resolved'?'#15803d':'#52657d';open.querySelector('strong').style.color=color;}wrap.append(open,menu);grid.append(wrap);count++;};
 if((!daily||reportFilter==='DAILY-REPORT')&&!state?.ready){$('folderNavHeading').textContent='Status folders';$('folderNavHint').textContent='';$('folderNavCount').textContent='';grid.append(element('div','Loading report status folders…','ta-daily-empty'));return;}
 if((!daily||reportFilter==='DAILY-REPORT')&&!folderStatus){$('folderNavHeading').textContent='Status folders';$('folderNavHint').textContent='Choose a report status for '+site+'.';for(const status of (reportFilter==='DAILY-REPORT'?taDailyStatusKeys():['pending','resolved','status-review']))tile(taVirtualStatusLabel(status),status==='status-review'?'Missing or unreadable status':reportFilter==='DAILY-REPORT'&&status==='no-issue'?'No issue or unverified status':reportTypes[reportFilter],{key:reportFilter,status},()=>folderSet('','','',true,status));if(state.error||state.failed){const retry=element('button','Retry unread reports','small');retry.type='button';retry.onclick=taVirtualRetry;grid.append(retry);} $('folderNavCount').textContent=count+' folder'+(count===1?'':'s');if(!count)grid.append(element('div','No folders with saved reports yet.','ta-daily-empty'));return;}
 if(daily){
  if(reportFilter==='DAILY-REPORT')rows=rows.filter(r=>taVirtualRowStatus(r)===folderStatus);
  $('folderNavHeading').textContent=folderYear?'Monthly folders':'Year folders';
  $('folderNavHint').textContent=folderYear?'Choose a month to view its reports.':'Choose a year to browse its monthly reports.';
  if(!folderYear){
   for(const y of folderYears(rows,localDate().slice(0,4)))tile(y,'January – December',{key:reportFilter,year:y,month:''},()=>folderSet(y));
   if(rows.some(r=>!filenameReportDate(r.name)))tile('Date review','Missing or invalid filename date',{key:reportFilter,year:'review'},()=>folderSet('review'));
  }else for(let i=1;i<=12;i++){const m=String(i).padStart(2,'0'),y=folderYear;tile(reportMonthName(m)+' '+y,'Monthly reports',{key:reportFilter,year:y,month:m},()=>folderSet(y,m));}
 }else if(taTechnicalPeriod()){
  $('folderNavHeading').textContent='Equipment folders';$('folderNavHint').textContent='';
  if(!state?.ready){$('folderNavCount').textContent='';grid.append(element('div','Loading equipment folders…','ta-daily-empty'));return;}
  const scope={key:reportFilter,status:folderStatus,location:folderLocation,year:folderYear,month:folderMonth},matching=rows.filter(r=>folderMatches(r,scope));
  for(const [equipment] of taVirtualGroups(matching))tile(taVirtualLabel(equipment),equipment===taVirtualReview?'Unreadable or missing Word copy':equipment===taVirtualUnclassified?'No saved equipment category':'Technical reports',{...scope,equipment},()=>taVirtualSet(equipment));
  if(state.error||state.failed){const retry=element('button','Retry unread reports','small');retry.type='button';retry.onclick=taVirtualRetry;grid.append(retry);}
 }else if(folderLocation){
  const scoped=rows.filter(r=>technicalLocationKey(r)===folderLocation&&taVirtualRowStatus(r)===folderStatus),loc=folderLocation;
  $('folderNavHeading').textContent=folderYear?'Monthly folders':'Year folders';$('folderNavHint').textContent=folderYear?'Choose a month to view its equipment folders.':'Choose a year to browse monthly reports for '+locLabel+'.';
  if(folderYear){for(let i=1;i<=12;i++){const m=String(i).padStart(2,'0'),y=folderYear;tile(reportMonthName(m)+' '+y,'Technical reports',{key:reportFilter,location:loc,year:y,month:m},()=>folderSet(y,m,loc));}}
  else{for(const y of folderYears(scoped,localDate().slice(0,4)))tile(y,'January – December',{key:reportFilter,location:loc,year:y},()=>folderSet(y,'',loc));
  if(scoped.some(r=>!filenameReportDate(r.name)))tile('Date review','Missing or invalid filename date',{key:reportFilter,location:loc,year:'review'},()=>folderSet('review','',loc));}
 }else{
  $('folderNavHeading').textContent='Location folders';$('folderNavHint').textContent='Choose a location registered for '+site+'.';
  for(const loc of locations)tile(loc.label,'Technical reports',{key:reportFilter,location:loc.key},()=>folderSet('','',loc.key));
  if(rows.some(r=>technicalLocationKey(r)==='review')||!locations.length)tile('Location review','Unmatched or missing location',{key:reportFilter,location:'review'},()=>folderSet('','','review'));
 }
 $('folderNavCount').textContent=count+' folder'+(count===1?'':'s');if(!count)grid.append(element('div','No folders with saved reports yet.','ta-daily-empty'));
}
function openWeeklySiteFolder(site){if(cloudBrowseBlocked()||!sites.includes(site)||site!==$('filter').value)return;$('filter').value=site;reportFilter='WEEKLY-MONITORING';folderSet('','',site);if(!busy&&!nrWorking)void wmMigrateSiteNames(site);}
function openReportFolder(key){if(cloudBrowseBlocked()||!sites.includes($('filter').value)||!Object.hasOwn(reportTypes,key))return;$('reportNotice').hidden=true;reportFilter=key;resetReportFilters();reportDateFilters(allReportRowsForDate(key));$('yearFilter').value='';$('monthFilter').value='';renderLibrary();$('reportFileTitle').focus({preventScroll:true});if(key==='WEEKLY-MONITORING'&&!busy&&!nrWorking)void wmMigrateSiteNames($('filter').value);}
function backToReportTypes(focus=true){if(cloudBrowseBlocked()&&focus)return;const previous=reportFilter;reportFilter='';resetReportFilters();$('reportNotice').hidden=true;renderLibrary();if(focus){const card=[...$('categoryCards').querySelectorAll('.category-card')].find(b=>b.dataset.reportType===previous);card?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}}
function folderDate(r){if(savedReportType(r)==='WEEKLY-MONITORING'){const range=r.name.match(/^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})-/);if(range&&validDate(range[1])&&validDate(range[2]))return range[1].replaceAll('-','/')+' – '+range[2].replaceAll('-','/');}const match=r.name.match(/^(?:TR[-_])?(\d{4}-\d{2}-\d{2})(?=[_. -]|$)/i)||r.name.match(/(?:^|[_ ])(\d{4}-\d{2}-\d{2})(?=[_. -]|$)/);return match&&validDate(match[1])?match[1].replaceAll('-','/'):r.year+'/'+r.month+' (day unknown)';}
function folderDateCell(r){
 const text=folderDate(r),td=element('td',undefined,'report-folder-date');td.title=text;
 const parts=text.split(' – ');
 if(savedReportType(r)==='WEEKLY-MONITORING'&&parts.length===2){
  td.classList.add('report-date-range');
  td.append(element('span',parts[0],'report-range-start'),element('span',' – ','report-range-separator'),element('span',parts[1],'report-range-end'));
 }else td.textContent=text;
 return td;
}
function selectedRows(){return visibleLibrary().filter(r=>r.site===$('filter').value);}
function savedReportType(r){const category=String(r.category||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(['PMS','PREVENTIVEMAINTENANCE','PREVENTIVEMAINTENANCESCHEDULE'].includes(category))return 'PMS';if(['DAILYREPORT','DAILYREPORTS','DAILY'].includes(category))return 'DAILY-REPORT';if(['TECHNICALREPORT','TECHNICALREPORTS','TR'].includes(category))return 'TECHNICAL-REPORT';if(['WEEKLYMONITORING','WEEKLYMONITORINGREPORT','WEEKLYMONITORINGREPORTS'].includes(category))return 'WEEKLY-MONITORING';const base=stem(r.name).toUpperCase().replace(/_COPY-\d+$/,'');return Object.keys(reportTypes).find(t=>base.endsWith('_'+t)||base.endsWith('-'+t))||'';}
function filtered(){const term=taDailySearchNormalize($('search').value),year=$('yearFilter').value,month=$('monthFilter').value,sort=$('sortFiles').value;const rows=selectedRows().filter(r=>(fileFormat(r.name)===categoryFilter)&&(!reportFilter||savedReportType(r)===reportFilter)&&(!folderScopedType()||folderLeaf()&&folderMatches(r,folderScope()))&&(folderScopedType()||(!year||r.year===year)&&(!month||r.month===month))&&taReportSearchFields(term,r.name,r.site,r.year,r.month,r.category));const date=r=>(r.name.match(/^(?:TR[-_])?(\d{4}-\d{2}-\d{2})[-_]/i)||[])[1]||r.year+'-'+r.month;return rows.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='oldest'?date(a).localeCompare(date(b))||a.name.localeCompare(b.name):date(b).localeCompare(date(a))||a.name.localeCompare(b.name));}
function renderLibrarySites(){taHomeCommandControls();const select=$('filter');select.disabled=cloudBrowseBlocked()||!root||!sites.length;$('railCount').textContent=sites.length+' registered site'+(sites.length===1?'':'s');const first=select.querySelector('option[value=""]');if(first)first.textContent=!root?'Loading library…':!sites.length?'No sites registered':'Select site';}
function populateFilter(id,values,label){const el=$(id),prev=el.value;el.replaceChildren(new Option(label,''));for(const v of values)el.append(new Option(v,v));el.value=values.includes(prev)?prev:'';}
async function openSaved(r){try{const f=await r.handle.getFile();download(f,f.name);notice('A copy of '+f.name+' was sent to your browser downloads. Open it using your usual application.');}catch(e){notice('Could not open file: '+e.message,'error');}}
function download(blob,name){const url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download=name;a.target='_blank';a.rel='noopener';a.hidden=true;const host=[...document.querySelectorAll('dialog[open]')].at(-1)||document.body;host.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}}
let wordConfirmPending=null;
function techConfirm(options){return confirmWordAction({subtitle:'',...options});}
window.techConfirm=techConfirm;
function taConfirmVariant({title='',accept='',tone='info',variant=''}={}){
 if(tone==='danger'||variant==='danger')return 'danger';
 if(['new','update','ai','info'].includes(variant))return variant;
 const action=String(title)+' '+String(accept);
 if(/\b(?:generate with|generate suggestions|replace suggestions with|offline suggestions|AI review)\b/i.test(action))return 'ai';
 if(tone==='warning'||/\b(?:update|overwrite|replace|save changes|apply edits|already exists)\b/i.test(action))return 'update';
 if(/\b(?:save|create|add|restore|copy|register)\b/i.test(action))return 'new';
 return 'info';
}
const taConfirmIcons={
 new:'<path d="M6 3h12v18l-6-4-6 4V3ZM12 7v6m-3-3h6"/>',
 update:'<path d="M20 7a9 9 0 0 0-15-2L3 8m0-5v5h5m-4 9a9 9 0 0 0 15 2l2-3m0 5v-5h-5"/>',
 danger:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6m4-6v6"/>',
 ai:'<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.5"/>'
};
function confirmWordAction({title,subtitle,name='',type='Word document',message,notes=[],accept='Save changes',tone='info',variant=''}) {
 const d=$('wordConfirmDialog');if(d.open||wordConfirmPending)return Promise.resolve(false);
 const style=taConfirmVariant({title,accept,tone,variant});d.dataset.variant=style;d.dataset.tone=tone;
 $('wordConfirmTitle').textContent=title;$('wordConfirmSubtitle').textContent=subtitle||'';$('wordConfirmSubtitle').hidden=!subtitle||!!name&&subtitle===type;
 $('wordConfirmSummary').hidden=!name;$('wordConfirmName').textContent=name;$('wordConfirmType').textContent=type;
 $('wordConfirmMessage').textContent=message;$('wordConfirmAccept').textContent=accept;
 d.querySelector('.delete-symbol').innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+taConfirmIcons[style]+'</svg>';
 const host=$('wordConfirmNotes');host.replaceChildren();
 const unique=[...new Set(notes.map(note=>String(note).trim()).filter(Boolean))];
 host.hidden=!unique.length;
 for(const note of unique){const row=element('div',undefined,'word-confirm-note');row.append(element('span',note));host.append(row);}
 return new Promise(resolve=>{wordConfirmPending=resolve;try{d.showModal();$('wordConfirmCancel').focus();}catch(e){wordConfirmPending=null;resolve(false);}});
}
function finishWordConfirm(ok){const resolve=wordConfirmPending;wordConfirmPending=null;if($('wordConfirmDialog').open)$('wordConfirmDialog').close();resolve?.(ok);}
$('wordConfirmAccept').onclick=()=>finishWordConfirm(true);$('wordConfirmCancel').onclick=$('wordConfirmClose').onclick=()=>finishWordConfirm(false);$('wordConfirmDialog').addEventListener('cancel',e=>{e.preventDefault();finishWordConfirm(false);});$('wordConfirmDialog').addEventListener('close',()=>{if(!$('wordConfirmDialog').open&&wordConfirmPending)finishWordConfirm(false);});

// Match a Word/PDF pair by complete basename and exact stored parent, never by a partial search.
function taDeleteParent(r){return r.path.slice(0,r.path.lastIndexOf('/'));}
function taDeletePairTargets(selected,available){
 const result=new Map(selected.map(r=>[r.path,r]));
 for(const r of selected){if(fileFormat(r.name)!=='Word')continue;
  const siblings=available.filter(x=>!x.pending&&taDeleteParent(x)===taDeleteParent(r)&&stem(x.name).toLowerCase()===stem(r.name).toLowerCase());
  const words=siblings.filter(x=>fileFormat(x.name)==='Word'),pdfs=siblings.filter(x=>fileFormat(x.name)==='PDF');
  if(pdfs.length&&(words.length!==1||pdfs.length!==1))throw Error('Ambiguous Word/PDF match. Resolve the duplicate filenames before deleting.');
  if(pdfs.length)result.set(pdfs[0].path,pdfs[0]);
 }
 return [...result.values()];
}
async function taDeleteVerifyTargets(store,selected,targets){
 const all=[];for(const parent of new Set(selected.map(taDeleteParent)))all.push(...(await idbResult(store.index('parent').getAll(parent))).filter(x=>x.kind==='file'));
 const expected=taDeletePairTargets(selected,all);
 if(expected.length!==targets.length||expected.some(x=>!targets.some(t=>t.path===x.path)))throw Error('Matching PDF changed since confirmation. Refresh and try again.');
 for(const r of targets){const current=await idbResult(store.getMeta(r.path));if(!current||current.kind!=='file'||current.id!==r.handle.id||current.modified!==r.handle.modified||(r.handle.cloudId&&current.cloudId!==r.handle.cloudId))throw Error('A report changed on another device. Refresh and try again.');}
}
let fileDeletePending=null;
function confirmFileDelete(r,targets=[r]){const d=$('fileDeleteDialog');if(d.open)return Promise.resolve(false);$('fileDeleteName').textContent=targets.map(t=>t.name).join(' · ');$('fileDeleteFormat').textContent=(targets.length>1?'Word + PDF':fileFormat(r.name))+' report · '+r.site;$('fileDeleteDescription').textContent=targets.length>1?'The Word report and its matching PDF will both move to the Recycle Bin. Original Drive files are retained until you remove the recovery copies.':'Only the selected file will be removed from the library. Other reports and Google Drive files remain unchanged.';$('fileDeleteConfirm').textContent=targets.length>1?'Delete both files':'Delete file';return new Promise(resolve=>{fileDeletePending=resolve;d.showModal();$('fileDeleteCancel').focus();window.techCloudPrime?.();});}
function finishFileDelete(ok){const resolve=fileDeletePending;fileDeletePending=null;$('fileDeleteDialog').close();resolve?.(ok);}
$('fileDeleteConfirm').onclick=()=>finishFileDelete(true);$('fileDeleteCancel').onclick=$('fileDeleteClose').onclick=()=>finishFileDelete(false);$('fileDeleteDialog').addEventListener('cancel',e=>{e.preventDefault();finishFileDelete(false);});$('fileDeleteDialog').addEventListener('close',()=>{if(!$('fileDeleteDialog').open&&fileDeletePending){const r=fileDeletePending;fileDeletePending=null;r(false);}});

// Selection is scoped to site, report type, folder and active file format.
let reportSelection=false,reportSelected=new Map(),reportSelectionScope='';
function reportSelectionKey(){return $('filter').value+'|'+reportFilter+'|'+JSON.stringify(folderScope())+'|'+categoryFilter;}
function reportSelectionReset(){reportSelection=false;reportSelected.clear();reportSelectionScope='';}
function reportBulkRows(){return filtered().filter(r=>!r.pending&&['Word','PDF','Excel'].includes(fileFormat(r.name)));}
function reportSelectionEnter(site,key){
 if(busy||!root||!sites.includes(site)||!Object.hasOwn(reportTypes,key))return;
 if($('filter').value!==site||reportFilter!==key){$('filter').value=site;reportFilter=key;resetReportFilters();}
 if(!folderLeaf(key))return;
 reportSelection=true;reportSelectionScope=reportSelectionKey();reportSelected.clear();$('search').value='';$('yearFilter').value='';$('monthFilter').value='';renderLibrary();
}
function reportBulkControls(rows=reportBulkRows()){
 const mode=reportSelection&&reportSelectionScope===reportSelectionKey();$('reportBulkTools').hidden=!mode;$('reportSelectToggle').textContent=mode?'Cancel':'Select';$('reportSelectToggle').disabled=busy||!reportFilter;
 $('reportBulkCount').textContent=reportSelected.size+' '+categoryFilter+' selected';$('reportBulkAll').disabled=busy||!rows.length;$('reportBulkClear').disabled=busy||!reportSelected.size;$('reportBulkDelete').disabled=busy||taDeleteReportBlocked()||!reportSelected.size;
}
function reportBulkSet(r,selected){
 if(busy||!reportSelection||r.pending||fileFormat(r.name)!==categoryFilter||reportSelectionScope!==reportSelectionKey())return;if(selected)reportSelected.set(r.path,r);else reportSelected.delete(r.path);reportBulkControls();
}
function reportBulkPDFEligible(r,key){const ext=extOf(r.name).toLowerCase();return ext==='.docx'||(key==='WEEKLY-MONITORING'&&ext==='.xlsx');}
async function reportBulkSavePDF(site,key,folder=null){
 if(!Object.hasOwn(reportTypes,key)||busy||!root||taDeleteActive()||$('filter').value!==site)return;
 if(!navigator.onLine||window.techOfflineReadOnly?.()){notice('Reconnect to save reports as PDF.','error');return;}
 const scope=reportSelectionKey(),owner=taOwner(),targets=categoryRows(site,key).filter(r=>folderMatches(r,folder)&&!r.pending&&r.handle&&['Word','Excel'].includes(fileFormat(r.name))),eligible=targets.filter(r=>reportBulkPDFEligible(r,key)),unsupported=targets.length-eligible.length;
 if(!eligible.length){notice('No eligible reports. Supported sources are DOCX and Weekly Monitoring XLSX.','error');return;}
 if(!await techConfirm({title:'Save all '+eligible.length+' report'+(eligible.length===1?'':'s')+' as PDF?',name:site+' · '+reportTypes[key],type:'PDF conversion',message:'Create PDF copies of all supported reports in '+(folder?'this folder':'this site’s '+reportTypes[key])+'? PDFs remain in their original folders.',notes:['Original Word and Excel files remain unchanged. Existing PDFs will be skipped, not overwritten.',...(unsupported?[unsupported+' unsupported file(s) will be skipped.']:[])],accept:'Save as PDF',tone:'info'}))return;
 if(busy||taDeleteActive()||scope!==reportSelectionKey()||owner!==taOwner())return;
 taFileSaveBegin({preserveFolder:true});reportBulkControls();let saved=0,skipped=unsupported,failed=0,errors=[],processed=0;
 const unchanged=(current,r)=>current?.kind==='file'&&current.id===r.handle.id&&current.modified===r.handle.modified&&(!r.handle.cloudId||current.cloudId===r.handle.cloudId);
 try{
  for(const r of eligible){
   if(owner!==taOwner()||!navigator.onLine||window.techOfflineReadOnly?.()){failed+=eligible.length-processed;errors.push('Connection or account changed; remaining files were not processed.');break;}
   const targetName=stem(r.name)+'.pdf',parent=r.path.slice(0,r.path.lastIndexOf('/'));
   try{
    if(r.site!==site||savedReportType(r)!==key)throw Error('Report selection changed.');
    notice('Converting '+(processed+1)+' of '+eligible.length+' reports…');
    const existing=await browserTransaction('readonly',async store=>(await idbResult(store.index('parent').getAll(parent))).some(x=>x.name.toLowerCase()===targetName.toLowerCase()));
    if(existing){skipped++;continue;}
    const source=await r.handle.getFile(),pdf=extOf(r.name).toLowerCase()==='.xlsx'?await convertWeeklyExcelPDF(source):await convertWord(source);if(!(await isPDF(pdf)))throw Error('PDF generation failed.');
    if(owner!==taOwner())throw Error('Account changed.');
    const result=await browserTransaction('readwrite',async store=>{
     const current=await idbResult(store.getMeta(r.path));if(!unchanged(current,r))throw Error('Word report changed; refresh and select again.');
     const rows=await idbResult(store.index('parent').getAll(parent));if(rows.some(x=>x.name.toLowerCase()===targetName.toLowerCase()))return false;
     const path=browserPath(parent,targetName);await idbResult(store.add({path,parent,name:targetName,kind:'file',id:browserEntryId(),modified:Date.now(),blob:pdf}));return true;
    },'fast-report');
    if(result)saved++;else skipped++;
   }catch(e){failed++;errors.push(r.name+': '+e.message);}
   finally{processed++;}
  }
  try{await refreshLibrary();}catch(e){errors.push('Library refresh: '+e.message);}
  if(scope===reportSelectionKey()&&owner===taOwner()){reportSelectionReset();if(saved&&reportFilter===key)categoryFilter='PDF';}
  notice('PDF conversion: '+saved+' saved · '+skipped+' skipped · '+failed+' failed.'+(errors.length?' '+errors.slice(0,2).join(' '):''),failed||errors.length?'error':'ok');
 }finally{taFileSaveEnd();renderLibrary();}
}
async function reportBulkDelete(){
 if(busy||taDeleteReportBlocked()||!root||!reportSelection||!reportSelected.size||reportSelectionScope!==reportSelectionKey())return;
 const deleteOwner=taOwner(),deleteRoot=root;
 const site=$('filter').value,key=reportFilter,scope=reportSelectionScope,format=categoryFilter,selected=[...reportSelected.values()].filter(r=>fileFormat(r.name)===format);
 let targets;try{targets=taDeletePairTargets(selected,library);}catch(e){notice(e.message,'error');return;}
 const extra=targets.length-selected.length;
 if(!await confirmWordAction({tone:'danger',title:'Delete '+targets.length+' file(s)?',subtitle:'This removes files from the shared TechApp library.',name:site+' · '+reportTypes[key],type:selected.length+' selected'+(extra?' + '+extra+' matching PDFs':''),message:'Move the selected reports'+(extra?' and matching PDFs':'')+' to the Recycle Bin?',notes:['Only the confirmed files in this folder will be removed. Other sites and report types are unchanged.','Original Google Drive files are retained until removed from the Recycle Bin.'],accept:'Delete files'}))return;
 if(busy||scope!==reportSelectionKey()||deleteOwner!==taOwner()||deleteRoot!==root)return;
 await taDeleteReportTargets(selected,targets,true);
}
// Only a single selected Weekly Monitoring PDF may bypass an unavailable local recovery copy.
function taWeeklyPdfRecoveryBypass(selected,targets,bulk=false){
 if(bulk||selected.length!==1||targets.length!==1||selected[0].path!==targets[0].path)return false;
 const r=targets[0],p=String(r.path||'').split('/');
 return p.length===5&&fileFormat(r.name)==='PDF'&&savedReportType({category:p[3],name:r.name})==='WEEKLY-MONITORING';
}
async function taDeleteReportTargets(selected,targets,bulk=false){
 let archive=[],recoveryFailure=null,bypassed=false;const job=taDeleteEnqueueReport('Deleting '+targets.length+' file(s)…',targets.map(r=>r.path));if(!job)return;if(bulk)reportSelectionReset();
 try{try{redrawPending();}catch(e){console.warn('Deletion pending view:',e.message);}await job.ready;taDeleteCheck(job);
  const remove=async(skipRecovery=false)=>browserTransaction('readwrite',async store=>{
   taDeleteCheck(job);await taDeleteVerifyTargets(store,selected,targets);taDeleteCheck(job);
   if(!skipRecovery){try{archive=await taArchiveStage(store,targets,'trash',true);}catch(e){recoveryFailure=e;throw e;}}
   taDeleteCheck(job);for(const r of targets)await idbResult(store.delete(r.path));
  },'fast-report');
  try{await remove();}catch(e){
   if(!recoveryFailure||!taWeeklyPdfRecoveryBypass(selected,targets,bulk))throw e;
   taDeleteCheck(job);
   const accepted=await techConfirm({title:'Delete without recovery copy?',name:targets[0].name,type:'Weekly Monitoring PDF',message:'TechApp could not create a safe copy of this PDF. Delete only this PDF from the library without saving it to the Recycle Bin?',notes:['It cannot be restored from the TechApp Recycle Bin.','Your Excel workbook and original Google Drive files will remain unchanged.',String(recoveryFailure.message||recoveryFailure)],accept:'Delete anyway',tone:'danger'});
   taDeleteCheck(job);
   if(!accepted){notice('Deletion cancelled. Your PDF is unchanged.','ok');return;}
   await remove(true);bypassed=true;
  }
  await taArchiveFinish(archive);taDeleteCheck(job);if(archive.length){const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(s){for(const r of targets)if(fileFormat(r.name)==='Word')taFolderNoticeAdd(s,r.site,'trash','d:'+r.handle.id+':'+Date.now());taFolderNoticePersist(owner,s);taFolderNoticePaint();}}const deleted=new Set(targets.map(r=>r.path));library=library.filter(r=>!deleted.has(r.path));try{await refreshLibrary();}catch(e){try{refreshLibraryRows();}catch{}console.warn('Confirmed deletion; view refresh:',e.message);}notice(bypassed?'PDF removed from TechApp without a Recycle Bin copy. Original Drive file retained.':'Moved '+targets.length+' file(s) to Recycle Bin. Original Drive files retained.','ok');
 }catch(e){notice('Deletion could not be confirmed. '+e.message,'error');}
 finally{taDeleteEnd(job);}
}
async function deleteSaved(r){
 if(taDeleteReportBlocked()){notice('Finish the current folder, site or Recycle Bin deletion first.','warning');return;}if(busy||!root||!library.includes(r)||taDeletePathPending(r.path))return;
 const deleteOwner=taOwner(),deleteRoot=root;
 let targets;try{targets=taDeletePairTargets([r],library);}catch(e){notice(e.message,'error');return;}
 if(targets.some(t=>taDeletePathPending(t.path))){notice('A matching report is already queued for deletion.','warning');return;}
 if(!await confirmFileDelete(r,targets)||busy||deleteOwner!==taOwner()||deleteRoot!==root)return;
 await taDeleteReportTargets([r],targets);
}
// Relative timestamps use the persisted file modification time, not the report service date.
/* Utility extracted: relativeUpdated */
function updateRelativeTimes(){const now=Date.now();for(const el of $('library').querySelectorAll('time[data-modified]')){const text=relativeUpdated(el.dataset.modified,now);if(el.textContent!==text)el.textContent=text;}}
function updatedCell(r){const td=element('td',undefined,'updated-column');const stamp=Number(r.modified);if(!Number.isFinite(stamp)||stamp<=0){td.textContent='Unknown';return td;}const t=element('time',relativeUpdated(stamp));t.dataset.modified=String(stamp);t.dateTime=new Date(stamp).toISOString();t.title=new Date(stamp).toLocaleString();td.append(t);return td;}
// Update labels only; no database reads, table rebuilds or popup resets.
setInterval(updateRelativeTimes,5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateRelativeTimes();});
function reportTypeFolderIcon(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 -5 48 45');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','icon report-type-folder-icon');
 const symbols={
 'DAILY-REPORT':['#315d96','<rect x="17" y="19" width="14" height="14" rx="2"/><rect x="21" y="17" width="6" height="4" rx="1" fill="#F4D382"/><path d="M20 24H28M20 27H28M20 30H25"/>'],
 'WEEKLY-MONITORING':['#66509b','<path d="M15 19V31H33M18 27L23 22L27 25L33 18"/><circle cx="33" cy="18" r="1.4"/>'],
 'TECHNICAL-REPORT':['#9e631a','<path d="M27 18a5 5 0 0 0-6 6L15 30a2 2 0 0 0 3 3l7-7a5 5 0 0 0 7-6l-4 4-3-3z"/>'],
 'PMS':['#237659','<rect x="15" y="20" width="18" height="13" rx="2"/><path d="M19 17V23M29 17V23M15 24H33M20 28L23 31L29 26"/>']
 };
 const [color,symbol]=symbols[key]||symbols['DAILY-REPORT'];
 svg.innerHTML='<path d="M3 10V6a3 3 0 0 1 3-3h12l5 5h19a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" fill="#E2B556" stroke="#BD8D30" stroke-width="1.3"/><rect x="10" y="-2" width="28" height="29" rx="2" fill="#fff" stroke="#aab7c6" stroke-width=".7"/><path d="M3 15h42v18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3Z" fill="#F4D382" stroke="#BD8D30" stroke-width="1.3"/><g stroke="'+color+'" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none">'+symbol+'</g>';
 return svg;
}

// Red folder notices are account-scoped and persist locally; no file contents are stored here.
var taFolderNoticeCache=null,taFolderNoticeOwner='',taFolderNoticeScan=false;
function taFolderNoticeAccount(){
 try{if(!root||document.body.classList.contains('ta-locked')||document.querySelector('.layout').inert)return '';return localStorage.getItem('techapp.render.account')||'';}catch{return '';}
}
function taFolderNoticeKey(site,type){return JSON.stringify([site,type]);}
function taFolderNoticeLoad(owner){
 if(!owner)return null;
 if(taFolderNoticeOwner!==owner||!taFolderNoticeCache){
  taFolderNoticeOwner=owner;let saved=null;try{saved=JSON.parse(localStorage.getItem('techapp.folder-notices.v1.'+owner)||'null');}catch{}
  taFolderNoticeCache=saved&&saved.files&&saved.locations&&saved.unread?saved:{initialized:false,files:{},locations:{},unread:{}};
 }
 return taFolderNoticeCache;
}
function taFolderNoticePersist(owner,s){if(owner!==taFolderNoticeOwner||s!==taFolderNoticeCache)return;try{localStorage.setItem('techapp.folder-notices.v1.'+owner,JSON.stringify(s));}catch{}}
function taFolderNoticeAdd(s,site,type,id){
 const key=taFolderNoticeKey(site,type),items=s.unread[key]||(s.unread[key]=[]);if(!items.includes(id))items.push(id);
}
function taFolderNoticeWeeklyDaily(s,site,id,old,revision){
 if(s.initialized&&old&&revision&&old.weeklyDailyRevision!==revision)taFolderNoticeAdd(s,site,'WEEKLY-MONITORING',id);
}
function taFolderNoticeWeeklyPending(s,site,id,entry,pending){
 const key=taFolderNoticeKey(site,'WEEKLY-MONITORING'),marker='p:'+id.slice(2);
 if(pending&&(entry.pending===false||entry.newPendingCandidate))taFolderNoticeAdd(s,site,'WEEKLY-MONITORING',marker);
 if(!pending&&s.unread[key]){s.unread[key]=s.unread[key].filter(x=>x!==marker);if(!s.unread[key].length)delete s.unread[key];}
 entry.newPendingCandidate=false;
}
function taFolderNoticeClear(site,type){const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(!s)return;delete s.unread[taFolderNoticeKey(site,type)];taFolderNoticePersist(owner,s);taFolderNoticePaint();}
function taFolderNoticeClearScope(site,type,scope){
 const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(!s)return;
 const key=taFolderNoticeKey(site,type),unread=s.unread[key];if(!unread?.length)return;
 const matching=new Set(library.filter(r=>r.site===site&&savedReportType(r)===type&&folderMatches(r,scope)).map(r=>'f:'+r.handle?.id));
 s.unread[key]=unread.filter(id=>!matching.has(id)&&!(type==='WEEKLY-MONITORING'&&id.startsWith('p:')&&scope.site===site));if(!s.unread[key].length)delete s.unread[key];taFolderNoticePersist(owner,s);taFolderNoticePaint();
}
function taFolderNoticeClearParking(site,location){
 const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(!s)return;
 const key=taFolderNoticeKey(site,'parking');if(!s.unread[key])return;
 s.unread[key]=s.unread[key].filter(id=>id!=='l:'+location);if(!s.unread[key].length)delete s.unread[key];taFolderNoticePersist(owner,s);taFolderNoticePaint();
}
function taFolderNoticeBindScope(button,site,type,scope){
 button.dataset.noticeScope=JSON.stringify({site,type,scope});
}
function taFolderNoticeResolvedState(s,site,id,entry,resolved){
 const key=taFolderNoticeKey(site,'resolved'),unseenFile=s.unread[taFolderNoticeKey(site,entry.type)]?.includes(id);
 if(resolved&&entry.resolved!==true&&(entry.notifyPending||entry.newPendingCandidate||(entry.resolved==null&&unseenFile)))taFolderNoticeAdd(s,site,'resolved',id);
 if(!resolved&&s.unread[key]){s.unread[key]=s.unread[key].filter(v=>v!==id);if(!s.unread[key].length)delete s.unread[key];}
 entry.resolved=resolved;
}
function taPendingNoticePaint(button,count){
 const marker=button.querySelector('.ta-pending-new-notice');if(!marker)return;
 marker.style.cssText=count?'display:inline;font:inherit;color:inherit':'display:none';marker.textContent=count?' ('+count+')':'';
 const label=button.dataset.pendingStatus==='resolved'?'Resolved':'Pending';button.setAttribute('aria-label',count?label+' — '+count+' new issue'+(count===1?'':'s'):label);
}
function taFolderNoticePaint(){
 const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner),site=$('filter').value,workspaceSite=$('taWorkspaceSite').value||site;
 const paint=(button,active)=>{if(!button)return;button.classList.toggle('ta-folder-unread',!!active);if(active)button.setAttribute('data-new-content','New content');else button.removeAttribute('data-new-content');};
 for(const wrap of $('categoryCards').querySelectorAll('.category-shell'))paint(wrap.querySelector('.more-action'),s?.unread[taFolderNoticeKey(site,wrap.dataset.reportType)]?.length);
 const unread=(site,type)=>s?.unread[taFolderNoticeKey(site,type)]?.length||0;const folderUnread=(site,type)=>unread(site,type)+(type==='pending'?unread(site,'resolved'):0);
 for(const type of ['pending','parking','trash','warranty']){paint($('taWorkspace').querySelector('[data-workspace="'+type+'"]'),folderUnread(workspaceSite,type));paint($('taHomeCommand').querySelector('[data-home-workspace="'+type+'"]'),folderUnread(taCommandSite(),type));}
 for(const button of document.querySelectorAll('[data-pending-notice-site]'))taPendingNoticePaint(button,unread(button.dataset.pendingNoticeSite,button.dataset.pendingStatus==='resolved'?'resolved':'pending'));
 for(const item of document.querySelectorAll('[data-pending-notice-id]')){const type=item.dataset.pendingRowStatus==='resolved'?'resolved':'pending',label='New '+type+' issue',active=!!s?.unread[taFolderNoticeKey(item.dataset.pendingRowSite,type)]?.includes(item.dataset.pendingNoticeId);const dot=item.querySelector('.ta-p7-new-pending-dot');if(dot)dot.style.display=active?'inline-block':'none';if(active)item.setAttribute('data-new-content',label);else item.removeAttribute('data-new-content');item.setAttribute('aria-label',item.dataset.pendingRowLabel+(active?' · '+label:''));}
 for(const button of document.querySelectorAll('[data-notice-scope]')){
  const {site,type,scope}=JSON.parse(button.dataset.noticeScope),ids=new Set(s?.unread[taFolderNoticeKey(site,type)]||[]);
  paint(button,type==='parking'?ids.has('l:'+scope.location):(type==='WEEKLY-MONITORING'&&[...ids].some(id=>id.startsWith('p:')))||library.some(r=>r.site===site&&savedReportType(r)===type&&ids.has('f:'+r.handle?.id)&&folderMatches(r,scope)));
 }
}
function taFolderNoticeObserve(){
 const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(!s)return;
 const previous=s.files,next={},locs={};
 for(const r of library){const type=savedReportType(r),id=r.handle?.id;if(!id||!Object.hasOwn(reportTypes,type)||fileFormat(r.name)==='Other')continue;
  const key='f:'+id,old=previous[key];const incident=!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(type)&&/\.docx$/i.test(r.name);
  next[key]={site:r.site,type,modified:r.modified,weeklyDailyRevision:r.weeklyDailyRevision||old?.weeklyDailyRevision||null,pending:old?.pending??null,resolved:old?.resolved??null,warranty:old?.warranty??null,scan:!!(incident&&(!old||old.modified!==r.modified||old.scan||old.pending==null||old.resolved==null)),newPendingCandidate:!!(incident&&(old?.newPendingCandidate||(s.initialized&&!old))),notifyPending:!!(incident&&(old?.notifyPending||(old?.scan&&old.notifyPending===undefined)||(s.initialized&&(!old||old.modified!==r.modified))))};
  if(s.initialized&&!old)taFolderNoticeAdd(s,r.site,type,key);
  if(type==='WEEKLY-MONITORING'&&fileFormat(r.name)==='Excel'&&!r.pending)taFolderNoticeWeeklyDaily(s,r.site,key,old,r.weeklyDailyRevision);
 }
 for(const site of sites){const ids=siteLocationFolders(site).map(x=>x.key);locs[site]=ids;if(s.initialized&&Object.hasOwn(s.locations,site)){const old=new Set(s.locations[site]);for(const id of ids)if(!old.has(id))taFolderNoticeAdd(s,site,'parking','l:'+id);}}
 for(const key of Object.keys(s.unread)){let group;try{group=JSON.parse(key);}catch{delete s.unread[key];continue;}const [site,type]=group;
  s.unread[key]=s.unread[key].filter(id=>{if(type==='trash'||type==='warranty')return true;if(type==='parking')return (locs[site]||[]).includes(id.slice(2));if(type==='WEEKLY-MONITORING'&&id.startsWith('p:')){const entry=next['f:'+id.slice(2)];return !!entry&&entry.site===site&&entry.pending===true;}return !!next[id]&&next[id].site===site&&(type==='pending'?next[id].pending!==false:type==='resolved'?next[id].resolved!==false:next[id].type===type);});if(!s.unread[key].length)delete s.unread[key];
 }
 s.files=next;s.locations=locs;s.initialized=true;taFolderNoticePersist(owner,s);taFolderNoticePaint();void taFolderNoticeCheckPending();
}
async function taFolderNoticeCheckPending(){
 const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(!s||taFolderNoticeScan||!navigator.onLine)return;taFolderNoticeScan=true;
 try{const candidates=library.filter(r=>s.files['f:'+r.handle?.id]?.scan);
 for(const r of candidates){if(owner!==taFolderNoticeAccount()||s!==taFolderNoticeCache)break;const id='f:'+r.handle.id,before=s.files[id];if(!before?.scan)continue;
  let pending,resolved,warranty=false;try{const {fields,rawFields,naming,equipmentCategory,warrantyLink,dailyNoIssue}=await taReadAnalyticsReport(r,owner,true),type=savedReportType(r),rawStatus=taAnalyticsMeaningful(fields.Status),issue=taAnalyticsMeaningful(taAnalyticsIssueText(fields,naming,type)),noIssue=taAnalyticsNoIssue(rawStatus)||taAnalyticsEmptyWord(fields,naming,type)||(type==='DAILY-REPORT'&&dailyNoIssue&&taDailyNoIssueFields(fields));pending=/^pending$/i.test(String(fields.Status||'').trim())&&!!taAnalyticsIssueText(fields,naming,type);resolved=taResolvedIssueItems([{type,verified:!!issue&&!noIssue,noIssue,status:taNormalizeReportStatus(rawStatus),mode:upMode(naming?.mode)||upMode(fields.Mode)}]).length>0;if(savedReportType(r)==='TECHNICAL-REPORT'&&!warrantyLink&&/^resolved$/i.test(String(fields.Status||'').trim())){const report=taWarrantyEvidence(fields,rawFields,naming,equipmentCategory,stem(r.name));const rules=await browserTransaction('readonly',store=>taWarrantyRulesFromStore(store,r.site));warranty=report.installation&&!!report.equipmentCategory&&rules.rows.some(cat=>taWarrantyCategoryTriggers(report,cat));}}catch{continue;}
  if(owner!==taFolderNoticeAccount()||s!==taFolderNoticeCache)break;const current=s.files[id];if(!current||current.modified!==before.modified)continue;
  if(pending&&current.pending!==true&&current.notifyPending)taFolderNoticeAdd(s,r.site,'pending',id);if(current.notifyPending&&warranty&&current.warranty!==true)taFolderNoticeAdd(s,r.site,'warranty',id);current.warranty=warranty;
  taFolderNoticeResolvedState(s,r.site,id,current,resolved);taFolderNoticeWeeklyPending(s,r.site,id,current,pending);current.pending=pending;current.scan=false;current.notifyPending=false;
  if(!pending){const key=taFolderNoticeKey(r.site,'pending');if(s.unread[key]){s.unread[key]=s.unread[key].filter(x=>x!==id);if(!s.unread[key].length)delete s.unread[key];}}
  taFolderNoticePersist(owner,s);taFolderNoticePaint();
 }
 }finally{taFolderNoticeScan=false;}
}
function taFolderNoticeAcknowledgePending(site,id,type='pending'){
 const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner),key=taFolderNoticeKey(site,type==='resolved'?'resolved':'pending');if(!s||!id||!s.unread[key]?.includes(id))return;
 s.unread[key]=s.unread[key].filter(x=>x!==id);if(!s.unread[key].length)delete s.unread[key];taFolderNoticePersist(owner,s);taFolderNoticePaint();
}
function taFolderNoticeReadPending(site,items){
 const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(!s)return;
 const key=taFolderNoticeKey(site,'pending');
 for(const x of items){const id='f:'+x.r.handle?.id,entry=s.files[id];if(entry&&entry.site===site&&entry.modified===x.r.modified){const pending=/^pending$/i.test(String(x.status||'').trim())&&!x.noIssue;if(pending&&entry.pending!==true&&entry.notifyPending)taFolderNoticeAdd(s,site,'pending',id);if(!pending&&s.unread[key]){s.unread[key]=s.unread[key].filter(v=>v!==id);if(!s.unread[key].length)delete s.unread[key];}taFolderNoticeResolvedState(s,site,id,entry,taResolvedIssueItems([x]).length>0);taFolderNoticeWeeklyPending(s,site,id,entry,pending);entry.pending=pending;entry.scan=false;entry.notifyPending=false;}}
 taFolderNoticePersist(owner,s);taFolderNoticePaint();
}

function renderLibrary(){taExplorerIndex=null;closeActionMenu();renderLibrarySites();const site=$('filter').value,all=selectedRows(),reportCount=countLogicalReports(all),valid=sites.includes(site);$('detailTitle').textContent=valid?taSiteDisplayName(site):'Select a site';paintSiteAvatar($('siteDetailIcon'),valid?site:'');$('detailSubtitle').textContent=valid?'Site · '+reportCount+' report'+(reportCount===1?'':'s'):root?'Create or choose a site.':'Create a site to begin.';const profile=valid?profileFor(site):{company:'',branch:''};$('siteDetailsCard').hidden=!valid;$('detailCompany').textContent=profile.company||'Not set';$('detailBranch').textContent=profile.branch||'Not set';if(!valid||!Object.hasOwn(reportTypes,reportFilter))reportFilter='';const inFolder=valid&&!!reportFilter;if(!inFolder||reportSelection&&reportSelectionScope!==reportSelectionKey())reportSelectionReset();$('siteDetailHead').hidden=false;$('siteInfo').hidden=!valid;$('siteFiles').hidden=!inFolder;$('sitePlaceholder').hidden=valid;const folderActions=$('reportFolderActions');folderActions.replaceChildren();if(inFolder){$('reportDialog').dataset.type=reportFilter;$('reportFolderSite').textContent=taSiteDisplayName(site);$('reportFolderType').textContent=reportTypes[reportFilter];$('reportFileTitle').textContent=reportTypes[reportFilter]+' files';$('search').placeholder='Search '+reportTypes[reportFilter].toLowerCase()+' files…';const key=reportFilter;if(folderLeaf(key)&&!['DAILY-REPORT','PMS','TECHNICAL-REPORT','WEEKLY-MONITORING'].includes(key)){const scope=folderScope(key),settings=moreButton('Settings for '+reportTypes[key],()=>categoryMenu(settings,site,key,scope));folderActions.append(settings);}}const typeRows=inFolder?all.filter(r=>savedReportType(r)===reportFilter):all;
renderReportFolders(inFolder,typeRows);renderExplorerTree(inFolder,typeRows);const folderRows=folderScopedType()&&folderLeaf()?typeRows.filter(r=>folderMatches(r,folderScope())):typeRows;
reportDateFilters(folderRows);
const cards=$('categoryCards');cards.replaceChildren();for(const key of Object.keys(reportTypes)){const b=element('button',undefined,'category-card');b.type='button';b.dataset.reportType=key;b.setAttribute('aria-label','Open '+reportTypes[key]+' files');b.setAttribute('aria-haspopup','dialog');const icon=reportTypeFolderIcon(key);const reportRows=all.filter(r=>savedReportType(r)===key&&fileFormat(r.name)!=='Other'),count=countLogicalReports(reportRows);b.append(icon,element('strong',reportTypes[key]),element('span',count+' report'+(count===1?'':'s')));b.append(element('span','Browse files →','category-open'));b.title='Open '+reportTypes[key]+' files';b.onclick=()=>openReportFolder(key);const wrapper=element('div',undefined,'category-shell');wrapper.dataset.reportType=key;const settings=moreButton('Settings for '+reportTypes[key],()=>categoryMenu(settings,site,key));wrapper.append(b,settings);cards.append(wrapper);}taFolderNoticeObserve();
const tabs=$('categoryTabs');tabs.replaceChildren();tabs.parentElement.hidden=false;const weekly=reportFilter==='WEEKLY-MONITORING',formats=weekly?['Excel','PDF']:['Word','PDF'];if(!formats.includes(categoryFilter)){reportSelectionReset();categoryFilter=formats[0];}for(const format of formats){const tab=element('button');if(format!=='Legacy')tab.append(documentGlyph(format));tab.append(element('span',format==='Legacy'?'Previous documents':format));tab.type='button';tab.setAttribute('aria-pressed',String(categoryFilter===format));tab.onclick=()=>{if(categoryFilter!==format){reportSelectionReset();taClearLocatedFile();}categoryFilter=format;renderLibrary();};tabs.append(tab);}
const host=$('library');host.replaceChildren();const showUpdated=inFolder;$('updatedHeader').hidden=!showUpdated;$('reportDialog').classList.toggle('has-updated',showUpdated);const rows=filtered(),searchLocations=reportFilter==='TECHNICAL-REPORT'?siteLocationFolders(site):null;if(reportSelection){const fresh=new Map(library.map(r=>[r.path,r]));for(const [path,r] of reportSelected){const current=fresh.get(path);if(!current||fileFormat(current.name)!==categoryFilter||current.handle.id!==r.handle.id||current.handle.modified!==r.handle.modified)reportSelected.delete(path);}reportBulkControls(rows.filter(r=>!r.pending));}else reportBulkControls([]);$('total').textContent=rows.length+(' '+categoryFilter)+' file'+(rows.length===1?'':'s')+(reportFilter?' · '+reportTypes[reportFilter]:'');$('emptyWrap').classList.toggle('hidden',!!rows.length);$('empty').textContent=reportFilter==='TECHNICAL-REPORT'&&folderEquipment!==null&&!taVirtualEquipment?.ready?'Loading saved equipment categories…':folderRows.length?'No '+(categoryFilter+' ')+'files match your filters.':'No reports saved in this folder yet.';for(const r of rows){const tr=element('tr'),nameCell=element('td'),fileRow=element('div',undefined,'table-file');if(r.pending)tr.classList.add('ta-pending-row');const fileLink=element('button',r.name,'file-preview-link');fileLink.type='button';fileLink.title='Preview '+r.name;fileLink.setAttribute('aria-label','Preview '+r.name);fileLink.onclick=()=>{closeActionMenu();showSavedPreview(r);};if(r.pending){fileLink.disabled=true;fileLink.title='Waiting for shared storage confirmation';fileLink.setAttribute('aria-label',r.name+' — saving');}if(reportSelection&&!r.pending){const check=element('input');check.type='checkbox';check.className='report-select-check';check.checked=reportSelected.has(r.path);check.disabled=busy;check.setAttribute('aria-label','Select '+r.name);check.onchange=()=>reportBulkSet(r,check.checked);fileRow.append(check);}fileRow.append(fileBadge(r.name),fileLink);if(inFolder&&!reportSelection){tr.dataset.searchMatch=taDailySearchNormalize(r.name);tr.dataset.searchFolder=taDailySearchNormalize(taReportSearchFileFolder(reportFilter,r,searchLocations).detail);if(taIsLocatedFile(r)){tr.classList.add('ta-located-file');fileRow.append(taLocatedCheck());}}nameCell.append(fileRow);tr.append(nameCell,element('td',fileFormat(r.name)),folderDateCell(r),element('td',r.site));if(showUpdated)tr.append(updatedCell(r));const td=element('td'),actions=element('div',undefined,'file-actions');if(r.pending)actions.append(element('span','Saving…','ta-pending-label'));else{const more=moreButton('Actions for '+r.name,()=>fileMenu(more,r));actions.append(more);}td.append(actions);tr.append(td);host.append(tr);}buttons();syncReportPopup();renderDailyGlobalSearch();}