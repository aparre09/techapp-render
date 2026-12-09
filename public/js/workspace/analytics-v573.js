/* Utility extracted: taPendingStatus */
/* Utility extracted: taDoneStatus */
/* Utility extracted: taPendingSearchMatch */

/* Utility extracted: taAnalyticsMonths */
/* Utility extracted: taAnalyticsNoIssue */
/* Utility extracted: taAnalyticsMeaningful */
function taAnalyticsEmptyWord(fields,naming,type){const issue=taAnalyticsMeaningful(taAnalyticsIssueText(fields,naming,type)),status=taAnalyticsMeaningful(fields.Status);return !issue&&(!status||/^(?:no status|no issues?[.!]?)$/i.test(status))&&!['Action Taken','Causes','Remarks','Recommendation'].some(k=>taAnalyticsMeaningful(fields[k]));}
/* Utility extracted: taAnalyticsConfirmedNoIssue */
/* Utility extracted: taAnalyticsInNoIssueGroup */
/* Utility extracted: TA_ANALYTICS_STATUS_LABELS */
/* Utility extracted: taAnalyticsStatusKey */
/* Utility extracted: taAnalyticsStatusCounts */
function taTechnicalIssueScope(x){return x.type!=='TECHNICAL-REPORT'?upMode(x.mode)!=='INSTALLATION':upMode(x.mode)==='DAMAGED';}
// Read-only analytics fallback. Never write inferred modes to report metadata or warranty eligibility.
function taAnalyticsEffectiveMode(x){return upMode(x.mode)||upMode(x.suggestedMode)||'';}
function taAnalyticsIssueScope(x){return x.type==='TECHNICAL-REPORT'?taAnalyticsEffectiveMode(x)==='DAMAGED':taTechnicalIssueScope(x);}
function taTechnicalModeReview(x){return x.type==='TECHNICAL-REPORT'&&!upMode(x.mode)&&!upMode(x.suggestedMode);}
function taTechnicalScopeTrace(items,year,month){
 const rows=items.filter(x=>x.type==='TECHNICAL-REPORT'&&taAnalyticsPeriodMatch(x,year,month));
 const groups={installation:[],troubleshoot:[],suggestedInstallation:[],suggestedTroubleshoot:[],unknown:[]};
 for(const x of rows){
  const mode=upMode(x.mode),suggested=upMode(x.suggestedMode),key=mode==='INSTALLATION'?'installation':mode==='DAMAGED'?'troubleshoot':suggested==='INSTALLATION'?'suggestedInstallation':suggested==='DAMAGED'?'suggestedTroubleshoot':'unknown';
  const description=key==='installation'?'Recorded INSTALLATION — included in report status counts; excluded from issue graphs':key==='troubleshoot'?'Recorded TROUBLESHOOT — included in status breakdown':key==='suggestedInstallation'?'Suggested INSTALLATION — included in report status counts; excluded from issue graphs':key==='suggestedTroubleshoot'?'Suggested TROUBLESHOOT — included in analytics using recognized layout':'No recognized recorded or suggested mode — excluded from issue graphs, included in report status counts';
  groups[key].push({...x,scopeReason:description});
 }
 const included=groups.troubleshoot.length+groups.suggestedTroubleshoot.length;return {groups,total:rows.length,included,excluded:rows.length-included};
}
// Bound stalled storage operations without treating a timeout as a successful read.
function taAnalyticsDeadline(promise,ms,label){let timer;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms);})]).finally(()=>clearTimeout(timer));}
function taAnalyticsWarrantyActive(row,today){return !!row&&validDate(row.expiry)&&['active','soon'].includes(taWarrantyHealth(row,today).state);}
function taInstallationAnalytics(items,year,month,warranties,today=localDate()){
 const reports=items.filter(x=>x.type==='TECHNICAL-REPORT'&&taAnalyticsPeriodMatch(x,year,month)&&taAnalyticsEffectiveMode(x)==='INSTALLATION');
 const withWarranty=[],withoutWarranty=[],unknownCoverage=[],equipment=new Map();
 const active=Array.isArray(warranties)?warranties.filter(w=>taAnalyticsWarrantyActive(w,today)):null;
 for(const x of reports){
  const category=String(x.equipmentCategory||'').trim().toUpperCase()||'UNCLASSIFIED';const group=equipment.get(category)||[];group.push(x);equipment.set(category,group);
  // Only a verified report identity can establish coverage; never infer it from category/location.
  const linked=active?.filter(w=>w.source&&(w.source.fileId&&x.r?.handle?.id?w.source.fileId===x.r.handle.id:!!w.source.path&&w.source.path===x.r?.path))||[];
  const bucket=active===null?unknownCoverage:linked.length?withWarranty:withoutWarranty;
  bucket.push({...x,scopeReason:active===null?'Warranty data unavailable':linked.length?'Linked active warranty · '+linked.length+' accepted record(s)':'No linked active warranty found'});
 }
 const dates=year==='All'?[...new Set(reports.map(x=>x.date?.slice(0,7)).filter(x=>/^\d{4}-\d{2}$/.test(x)))].sort().slice(-12):month==='All'?Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')):[year+'-'+month];
 return {reports,withWarranty,withoutWarranty,unknownCoverage,equipment:[...equipment].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0])),trend:dates.map(m=>({month:m,count:reports.filter(x=>x.date?.slice(0,7)===m).length}))};
}
// Status counts and traces partition the same report population as Total Reports.
// Mode determines issue-graph eligibility only, never status eligibility.
function taAnalyticsStatusReports(items,year,month,label){return items.filter(x=>taAnalyticsPeriodMatch(x,year,month)&&taAnalyticsStatusKey(x.status)===label.toLowerCase());}
function taAnalyticsStats(items,year,month){
 const all=items.filter(x=>taAnalyticsPeriodMatch(x,year,month)),selected=all.filter(taAnalyticsIssueScope),statusItems=all,issues=selected.filter(x=>!taAnalyticsInNoIssueGroup(x)),normalize=x=>String(x.status||'').trim().toLowerCase();
 const groups=new Map();for(const x of selected){if(taAnalyticsInNoIssueGroup(x))continue;const category=String(x.equipment||'').trim().toUpperCase()||'UNCLASSIFIED';groups.set(category,(groups.get(category)||0)+1);}
 const months=year==='All'?[...new Set(selected.map(x=>x.date?.slice(0,7)).filter(x=>/^\d{4}-\d{2}$/.test(x)))].sort().slice(-12):month==='All'?Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')):[year+'-'+month],trend=months.map(m=>({month:m,count:issues.filter(x=>x.date?.slice(0,7)===m).length}));
 return {statuses:taAnalyticsStatusCounts(statusItems),total:all.length,issueTotal:issues.length,issueScopeTotal:selected.length,verified:selected.filter(x=>x.verified).length,daily:all.filter(x=>x.type==='DAILY-REPORT').length,technical:all.filter(x=>x.type==='TECHNICAL-REPORT').length,resolved:statusItems.filter(x=>taAnalyticsStatusKey(x.status)==='resolved').length,ongoing:selected.filter(x=>normalize(x)==='ongoing').length,replacement:selected.filter(x=>normalize(x)==='for replacement').length,equipment:[...groups].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),trend};
}
/* Utility extracted: taAnalyticsMonthLabel */
function taAnalyticsScale(max){
 if(max<=4)return {step:1,max:Math.max(1,max)};
 const rough=max/4,power=10**Math.floor(Math.log10(rough)),ratio=rough/power,step=(ratio<=1?1:ratio<=2?2:ratio<=5?5:10)*power;
 return {step,max:Math.ceil(max/step)*step};
}
function taAnalyticsSvg(tag,attrs={},label=''){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(label)n.textContent=label;return n;}
function taAnalyticsBars(equipment,onTrace=null){
 const chart=element('div',undefined,'ta-analytics-bars'),scale=taAnalyticsScale(Math.max(0,...equipment.map(x=>x[1]))),ticks=Array.from({length:Math.round(scale.max/scale.step)+1},(_,i)=>i*scale.step);
 if(!equipment.length){chart.append(element('p','No classified incidents in this period.','ta-analytics-empty'));return chart;}
 for(const [label,n] of equipment){const row=element('div',undefined,'ta-analytics-bar-row'),name=element('span',label,'ta-analytics-bar-label'),plot=element('div',undefined,'ta-analytics-bar-plot'),bar=element('div',undefined,'ta-analytics-bar-fill'),value=element('span',String(n),'ta-analytics-bar-value');
 for(const tick of ticks){const grid=element('i',undefined,'ta-analytics-gridline');grid.style.left=tick/scale.max*100+'%';grid.setAttribute('aria-hidden','true');plot.append(grid);}
 bar.style.width=n/scale.max*100+'%';bar.title=label+': '+n+(onTrace?' installation report':' issue')+(n===1?'':'s');bar.tabIndex=0;bar.setAttribute('aria-label',bar.title);if(onTrace){bar.setAttribute('role','button');bar.onclick=()=>onTrace(label);bar.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onTrace(label);}};}value.setAttribute('aria-hidden','true');bar.append(value);plot.append(bar);row.append(name,plot);chart.append(row);}
 const axis=element('div',undefined,'ta-analytics-bar-row ta-analytics-axis');axis.append(element('span'));const plot=element('div',undefined,'ta-analytics-bar-ticks');for(const tick of ticks){const t=element('span',String(tick));t.style.left=tick/scale.max*100+'%';plot.append(t);}axis.append(plot);chart.append(axis);return chart;
}
function taAnalyticsCompactIssues(equipment){
 const chart=element('div',undefined,'ta-analytics-compact-issues'),list=element('div',undefined,'ta-analytics-ranked-list'),limit=5,max=Math.max(1,...equipment.map(x=>x[1]));
 if(!equipment.length){chart.append(element('p','No classified incidents in this period.','ta-analytics-empty'));return chart;}
 const rows=equipment.map(([label,count],i)=>{
  const row=element('div',undefined,'ta-analytics-ranked-row'),rank=element('span',String(i+1).padStart(2,'0'),'ta-analytics-rank'),body=element('div',undefined,'ta-analytics-ranked-body'),head=element('div',undefined,'ta-analytics-ranked-head'),track=element('div',undefined,'ta-analytics-ranked-track'),fill=element('div',undefined,'ta-analytics-ranked-fill');
  head.append(element('span',label),element('strong',String(count)));track.setAttribute('aria-hidden','true');fill.style.width=(100*count/max)+'%';fill.dataset.rank=String(Math.min(i,2));track.append(fill);body.append(head,track);row.append(rank,body);row.hidden=i>=limit;return row;
 });list.append(...rows);chart.append(list);
 if(rows.length>limit){const more=element('button','See all equipment ('+rows.length+')','ta-analytics-ranked-more');more.type='button';more.setAttribute('aria-expanded','false');more.onclick=()=>{const open=more.getAttribute('aria-expanded')!=='true';rows.forEach((row,i)=>{row.hidden=!open&&i>=limit;});more.setAttribute('aria-expanded',String(open));more.textContent=open?'Show less':'See all equipment ('+rows.length+')';};chart.append(more);}return chart;
}
function taAnalyticsCompactLeaders(equipment){
 const section=element('section',undefined,'ta-analytics-compact-leaders');
 for(const [i,[label,count]] of equipment.slice(0,2).entries()){const card=element('div',undefined,'ta-analytics-leader');card.append(element('small',i?'Second highest':'Leading issue'),element('strong',label),element('span',count+' reported '+(count===1?'issue':'issues')));section.append(card);}return section;
}
function taAnalyticsTrend(trend,kind='issue'){
 const wrap=element('div',undefined,'ta-analytics-trend'),W=600,H=280,L=42,R=20,T=14,B=38,plotW=W-L-R,plotH=H-T-B,scale=taAnalyticsScale(Math.max(0,...trend.map(x=>x.count))),chart=taAnalyticsSvg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Monthly '+kind+' trend for the scanned reports',preserveAspectRatio:'xMidYMid meet'});
 const point=(d,i)=>[trend.length===1?L+plotW/2:L+i*plotW/Math.max(1,trend.length-1),T+(1-d.count/scale.max)*plotH];
 for(let n=0;n<=scale.max;n+=scale.step){const y=T+(1-n/scale.max)*plotH;chart.append(taAnalyticsSvg('line',{x1:L,y1:y,x2:W-R,y2:y,stroke:'#e9eef4','stroke-width':1}),taAnalyticsSvg('text',{x:L-8,y:y+4,'text-anchor':'end',fill:'#718096','font-size':11},String(n)));}
 const coords=trend.map(point);chart.append(taAnalyticsSvg('polyline',{points:coords.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#5b9bea','stroke-width':2.4,'stroke-linejoin':'round','stroke-linecap':'round'}));
 for(const [i,d] of trend.entries()){const [x,y]=coords[i],dot=taAnalyticsSvg('circle',{cx:x,cy:y,r:4.1,fill:'#5b9bea',stroke:'#fff','stroke-width':1.5,tabindex:0,'aria-label':taAnalyticsMonthLabel(d.month)+': '+d.count+' '+kind+(d.count===1?'':'s')});dot.append(taAnalyticsSvg('title',{},taAnalyticsMonthLabel(d.month)+': '+d.count+' '+kind+(d.count===1?'':'s')));chart.append(dot,taAnalyticsSvg('text',{x,y:Math.max(11,y-10),'text-anchor':'middle',fill:'#42658c','font-size':11},String(d.count)),taAnalyticsSvg('text',{x,y:H-13,'text-anchor':'middle',fill:'#718096','font-size':11},taAnalyticsMonthLabel(d.month,true)));}
 wrap.append(chart);return wrap;
}
function taCategoryListPanel(host,site){
 const owner=taOwner(),epoch=taWorkspaceEpoch,valid=()=>owner===taOwner()&&epoch===taWorkspaceEpoch&&$('taWorkspaceDialog').open;
 const panel=element('section',undefined,'ta-category-list'),summary=element('h3','Equipment Category List'),body=element('div',undefined,'ta-category-list-body'),list=element('div',undefined,'ta-category-list-rows'),form=element('div',undefined,'ta-category-list-add'),input=element('input'),message=element('p',undefined,'muted');
 input.type='text';input.maxLength=80;input.setAttribute('autocapitalize','characters');input.spellcheck=false;input.placeholder='New equipment category';input.setAttribute('aria-label','New equipment category');message.setAttribute('role','status');
 let config=null,working=false,editing=-1;
 const add=taWorkspaceButton('Add',()=>{if(!config||working)return;const name=input.value.trim().toUpperCase();if(!name){message.textContent='Enter a category name.';input.focus();return;}const rows=editing<0?[...config.rows,{name,keywords:[]}]:config.rows.map((r,i)=>i===editing?{...r,name}:r);void save(rows,true);});
 const cancel=taWorkspaceButton('Cancel',()=>{editing=-1;input.value='';message.textContent='';render();});cancel.hidden=true;
 form.append(input,add,cancel);body.append(element('p','Add, edit or delete category names for '+site+'. Separate alternative names with commas to match any of them as one category. Saved reports retain their recorded categories.','muted'),form,list,message);const head=element('div',undefined,'ta-category-list-head');head.append(summary);panel.append(head,body);host.append(panel);panel.taCanReturn=()=>!working;
 function render(){list.replaceChildren();input.disabled=add.disabled=!config||working;cancel.disabled=working;cancel.hidden=editing<0;add.textContent=editing<0?'Add':'Save';input.placeholder=editing<0?'New equipment category':'Edit equipment category';if(!config)return;if(!config.rows.length)list.append(element('p','No equipment categories registered.','muted'));for(const [i,row] of config.rows.entries()){const item=element('div',undefined,'ta-category-list-row'),label=element('span',String(row.name).toUpperCase()),del=taWorkspaceButton('',()=>{if(!working&&valid()&&config&&confirm('Delete "'+row.name+'" from the equipment category list? Existing reports will not change.')){editing=-1;input.value='';void save(config.rows.filter((_,j)=>i!==j),false);}},true);del.append(actionMenuIcon('Delete'));del.title='Delete '+row.name;del.setAttribute('aria-label',del.title);del.disabled=working;const edit=taWorkspaceButton('',()=>{if(working||!valid())return;editing=i;input.value=String(row.name).toUpperCase();message.textContent='';render();input.focus();input.select();});edit.append(actionMenuIcon('Edit'));edit.title='Edit '+row.name;edit.setAttribute('aria-label',edit.title);edit.disabled=working;const actions=element('div',undefined,'ta-category-row-actions');actions.append(edit,del);item.append(label,actions);list.append(item);}}
 async function load(){if(working||!valid())return;working=true;message.textContent='Loading categories…';render();try{const latest=await taCategoryRead(site);if(valid()){config=latest;message.textContent='';}}catch(e){if(valid())message.textContent='Could not load categories: '+e.message;}finally{working=false;if(valid())render();}}
 async function save(rows,clear){if(!valid()||working||busy||!config)return;try{taCategoryValidate(rows);}catch(e){message.textContent=e.message;return;}working=true;message.textContent='Saving…';render();try{await taCategorySave(site,rows,config.record);if(!valid())return;config=await taCategoryRead(site);if(!valid())return;if(clear){input.value='';editing=-1;}message.textContent='Equipment category list saved.';if($('nrSite').value===site)for(const id of ['ndEquipmentCategory','nrEquipmentCategory'])void taLoadCategorySelect($(id),site);if(ndPresetSite===site)void taLoadCategorySelect($('ndPresetEquipmentCategory'),site);techToast('Equipment category list updated.','ok');}catch(e){if(valid()){message.textContent='Could not confirm category update: '+e.message;config=null;}}finally{working=false;if(valid())render();}}
 const uppercaseInput=()=>{const start=input.selectionStart,end=input.selectionEnd;const before=input.value,upper=before.toUpperCase();if(before!==upper){input.value=upper;input.setSelectionRange(before.slice(0,start).toUpperCase().length,before.slice(0,end).toUpperCase().length);}};input.addEventListener('input',e=>{if(!e.isComposing)uppercaseInput();});input.addEventListener('compositionend',uppercaseInput);input.addEventListener('change',uppercaseInput);input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!add.disabled)add.click();}});render();void load();return panel;
}
function taOpenUnclassifiedTrace(items,site,year,month,review=false,statusLabel=''){
 const parent=$('taWorkspaceDialog'),owner=taOwner();if(!parent.open||!owner||$('taUnclassifiedTraceDialog'))return;
 const dialog=element('dialog',undefined,'ta-unclassified-popup');dialog.id='taUnclassifiedTraceDialog';dialog.setAttribute('aria-labelledby','taUnclassifiedTraceTitle');if(review){dialog.taLiveReview={site,owner,year,month,refs:items.map(x=>({id:x.r?.handle?.id||'',path:x.r?.path||''}))};}
 const header=element('header',undefined,'ta-unclassified-head'),heading=element('div'),title=element('h2',(statusLabel?statusLabel+' reports':review?'Reports needing review':'Trace UNCLASSIFIED')+' ('+items.length+')');title.id='taUnclassifiedTraceTitle';heading.append(title,element('small',site+' · '+taAnalyticsPeriodLabel(year,month)));
 const close=taWorkspaceButton('×',()=>dialog.close());close.setAttribute('aria-label','Close report trace');header.append(heading,close);
 const body=element('div',undefined,'ta-unclassified-body'),search=element('input');search.type='search';search.placeholder='Search reports…';search.setAttribute('aria-label','Search matching reports');const list=element('div',undefined,'ta-unclassified-list');body.append(element('p',statusLabel?.startsWith('Installation:')?'Installation activity reports. Warranty coverage requires a linked accepted, non-expired warranty; unlinked warranties are not inferred.':statusLabel?.startsWith('Report scope:')?'Reports in the selected period.':statusLabel?.startsWith('Technical scope:')?'Read-only trace of Technical Reports in the selected period. Recorded mode takes priority; recognized layout suggestions are used only for analytics.':statusLabel?'Reports with this status in the selected period.':review?'Correct the listed review issues, then save. Verified reports disappear automatically.':'These reports have no saved Equipment Category. Open Edit Word to assign one.','muted'),search,list);
 function render(){list.replaceChildren();const query=taDailySearchNormalize(search.value);const matches=items.filter(x=>!query||taReportSearchFields(query,x.issue,x.date,x.location,x.status,x.r.name,x.equipment,x.scopeReason,reportTypes[x.type]||x.type));if(!matches.length){list.append(element('p','No matching reports.','muted'));return;}
 for(const x of matches){const card=element('div',undefined,'ta-w-card');card.append(element('strong',x.issue),element('small',(reportTypes[x.type]||x.type||'Report')+' · '+(x.date||'Date not recorded')+' · '+(x.location||'Location not recorded')+' · '+(x.status||'Status not recorded')),element('p',x.r.name,'ta-unclassified-filename'));if(x.scopeReason)card.append(element('small',x.scopeReason,'ta-warranty-muted'));if(x.reason||review&&taTechnicalModeReview(x))card.append(element('small',x.reason||'Technical report mode not recorded'));const actions=element('div',undefined,'row');
 for(const [label,edit] of [['View report',false],...(/\.docx$/i.test(x.r.name)?[['Edit Word',true]]:[])])actions.append(taWorkspaceButton(label,()=>{if(owner!==taOwner()||busy||editSession||!parent.open)return;const current=library.find(r=>r.path===x.r.path&&r.handle?.id===x.r.handle?.id);if(!current){techToast('Report changed. Reopen Equipment Analytics.','error');return;}closeActionMenu();if(edit){if(!$('wordEditor').open)void editLibraryWord(current);}else if(!$('savedPreview').open)void showSavedPreview(current);}));if(String(statusLabel).toLowerCase()==='resolved'&&String(x.status||'').trim().toLowerCase()==='resolved'){const del=taWorkspaceButton('Delete',async()=>{if(owner!==taOwner()||busy||editSession||!parent.open||!dialog.open)return;const current=library.find(r=>r.path===x.r.path&&r.handle?.id===x.r.handle?.id&&r.modified===x.r.modified);if(!current){techToast('Report changed. Reopen Equipment Analytics.','error');return;}del.disabled=true;try{await deleteSaved(current);if(owner!==taOwner()||!dialog.open||!parent.open)return;if(!library.some(r=>r.path===current.path&&r.handle?.id===current.handle?.id)){items=items.filter(item=>item!==x);title.textContent=statusLabel+' reports ('+items.length+')';render();}}finally{del.disabled=false;}},true);del.setAttribute('aria-label','Delete '+x.r.name);actions.append(del);}card.append(actions);list.append(card);}}
 search.oninput=render;render();dialog.append(header,body);document.body.append(dialog);
 const closeWithParent=()=>{if(dialog.open)dialog.close();};parent.addEventListener('close',closeWithParent,{once:true});dialog.addEventListener('close',()=>{parent.removeEventListener('close',closeWithParent);dialog.remove();},{once:true});dialog.showModal();
}
function taAnalyticsAvailableWarrantyCount(rows,today=localDate()){return Array.isArray(rows)?rows.filter(row=>taAnalyticsWarrantyActive(row,today)).length:null;}
function taAnalyticsSlideshow(panels,initial=0,onChange=()=>{}){
 const names=['Most frequent equipment issues','Monthly issue trend','Recurring issue detection'],shell=element('section',undefined,'ta-analytics-slideshow'),nav=element('div',undefined,'ta-analytics-slide-nav'),dots=element('div',undefined,'ta-analytics-slide-dots'),viewport=element('div',undefined,'ta-analytics-slide-viewport'),position=element('span',undefined,'ta-analytics-slide-position');
 shell.setAttribute('role','region');shell.setAttribute('aria-label','Equipment issue analytics');position.setAttribute('aria-live','polite');
 function arrow(label,path){const b=element('button',undefined,'ta-analytics-slide-arrow');b.type='button';b.setAttribute('aria-label',label);const svg=taAnalyticsSvg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});svg.append(taAnalyticsSvg('path',{d:path}));b.append(svg);return b;}
 const prev=arrow('Previous analytics slide','m15 18-6-6 6-6'),next=arrow('Next analytics slide','m9 18 6-6-6-6');let active=Math.max(0,Math.min(panels.length-1,initial)),touch=null;
 const buttons=panels.map((panel,i)=>{panel.classList.add('ta-analytics-slide');panel.setAttribute('role','group');panel.setAttribute('aria-label',names[i]);panel.id='taAnalyticsSlide-'+i;const b=element('button',undefined,'ta-analytics-slide-dot');b.type='button';b.setAttribute('aria-label','Show '+names[i]);b.setAttribute('aria-controls',panel.id);b.append(element('span',['Top issues','Monthly','Recurring'][i],'ta-analytics-tab-label'));b.onclick=()=>show(i);dots.append(b);viewport.append(panel);return b;});
 function show(index,animate=true){const target=(index+panels.length)%panels.length,old=active;active=target;panels.forEach((p,i)=>{p.hidden=i!==active;p.inert=i!==active;p.setAttribute('aria-hidden',String(i!==active));p.classList.remove('ta-slide-next','ta-slide-prev');buttons[i].setAttribute('aria-current',String(i===active));});if(animate&&old!==active)panels[active].classList.add(index<old?'ta-slide-prev':'ta-slide-next');position.textContent=(active+1)+' / '+panels.length;onChange(active);}
 prev.onclick=()=>show(active-1);next.onclick=()=>show(active+1);nav.append(prev,dots,position,next);shell.append(nav,viewport);
 nav.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(active+(e.key==='ArrowRight'?1:-1));}});
 viewport.addEventListener('touchstart',e=>{if(e.touches.length!==1||e.target.closest('button,input,select,textarea,a')){touch=null;return;}touch={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});
 viewport.addEventListener('touchend',e=>{if(!touch)return;const end=e.changedTouches[0],dx=end.clientX-touch.x,dy=end.clientY-touch.y;touch=null;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.4)show(active+(dx<0?1:-1));},{passive:true});viewport.addEventListener('touchcancel',()=>{touch=null;},{passive:true});show(active,false);return shell;
}
function taRenderAnalytics(host,items,site,warranties=null){
 // This renderer owns the analytics body. Re-entry must replace the previous dashboard.
 host.replaceChildren();
 const title=$('taWorkspaceTitle'),overview=element('button','Overview','ta-wc-overview-button');overview.type='button';overview.setAttribute('aria-label','Equipment analytics overview');overview.setAttribute('aria-controls','taAnalyticsOverview');overview.setAttribute('aria-haspopup','dialog');title.replaceChildren(overview);title.style.columnGap='10px';$('taWorkspaceSubtitle').textContent='';
 const dated=items.filter(x=>validDate(x.date)),current=localDate().slice(0,4),years=[...new Set([current,...dated.map(x=>x.date.slice(0,4))])].sort().reverse();
 const selector=element('div',undefined,'ta-analytics-filter'),yearLabel=element('label','Year'),yearSelect=element('select'),label=element('label','Month'),select=element('select');yearSelect.id='taAnalyticsYear';yearLabel.htmlFor=yearSelect.id;yearSelect.add(new Option('All years','All'));for(const year of years)yearSelect.add(new Option(year,year));yearSelect.value='All';select.id='taAnalyticsMonth';label.htmlFor=select.id;select.add(new Option('All months','All'));for(let i=1;i<=12;i++){const m=String(i).padStart(2,'0');select.add(new Option(taAnalyticsMonthLabel(current+'-'+m).split(' ')[0],m));}select.value='All';selector.append(yearLabel,yearSelect,label,select);host.append(selector);
 const menu=$('taAnalyticsMenu'),action=$('taAnalyticsCategoryList'),back=$('taAnalyticsBack');menu.hidden=false;back.hidden=true;action.textContent='Equipment Category List';back.onclick=()=>{if(busy)return;const panel=host.querySelector('.ta-category-list');if(!panel||!panel.taCanReturn?.())return;panel.remove();for(const el of host.children)el.hidden=false;back.hidden=true;menu.hidden=false;title.replaceChildren(overview);};action.onclick=()=>{menu.open=false;if(busy||host.querySelector('.ta-category-list'))return;for(const el of host.children)el.hidden=true;taCategoryListPanel(host,site);menu.hidden=true;back.hidden=false;title.textContent='Equipment Category List';};
 const legacy=items.filter(x=>x.legacyDefective&&/\.docx$/i.test(x.r?.name||''));
 if(legacy.length){const owner=taOwner(),epoch=taWorkspaceEpoch,valid=()=>owner===taOwner()&&epoch===taWorkspaceEpoch&&$('taWorkspaceDialog').open&&$('taWorkspaceSite').value===site;const panel=element('section',undefined,'ta-analytics-panel'),message=element('p',legacy.length+' older report(s) already count as Resolved. Update their original Word/PDF files when convenient.','muted');const migrate=taWorkspaceButton('Update legacy reports',async()=>{if(!valid()||busy||editSession||migrate.disabled)return;migrate.disabled=true;try{const result=await taMigrateDefectiveReports(site,owner,valid,text=>{if(valid())message.textContent=text;});if(!valid())return;techToast(result.converted+' report(s) updated.'+(result.skipped?' '+result.skipped+' could not be safely converted; originals preserved.':''),result.skipped?'warning':'ok');await taWorkspaceIncidents('analytics');}catch(e){if(valid())message.textContent='Could not update legacy reports: '+e.message;}finally{migrate.disabled=false;}});panel.append(message,migrate);host.append(panel);}
 const unreadable=items.filter(x=>x.reason==='Word details could not be read'||x.reason==='No DOCX copy available');
 if(unreadable.length||!Array.isArray(warranties)){const notice=element('section',undefined,'ta-analytics-panel');notice.setAttribute('role','status');if(unreadable.length)notice.append(element('p',unreadable.length+' report(s) could not be read. Their issue or installation classification may be incomplete.','muted'));if(!Array.isArray(warranties))notice.append(element('p','Warranty information is unavailable. Report analytics are still available.','muted'));if(unreadable.length)notice.append(taWorkspaceButton('Review unreadable reports',()=>{const owner=taOwner(),epoch=taWorkspaceEpoch;taOpenUnreadReports(unreadable,site,owner,()=>owner===taOwner()&&epoch===taWorkspaceEpoch&&$('taWorkspaceDialog').open&&$('taWorkspaceSite').value===site,()=>taWorkspaceIncidents('analytics'));}));notice.append(taWorkspaceButton('Retry analytics',()=>{if(!busy&&!editSession&&taOwner()&&$('taWorkspaceSite').value===site)void taWorkspaceIncidents('analytics');}));host.append(notice);}
 const content=element('div',undefined,'ta-analytics-content');host.append(content);
 let overviewOpen=false,analyticsSlide=0;
 function syncOverview(){const wrapper=content.querySelector('#taAnalyticsOverview');overview.setAttribute('aria-expanded',String(overviewOpen));if(wrapper){if(overviewOpen&&!wrapper.open)wrapper.showModal();else if(!overviewOpen&&wrapper.open)wrapper.close();}}
 function draw(){
 const year=yearSelect.value,month=select.value,stats=taAnalyticsStats(items,year,month),period=items.filter(x=>taAnalyticsPeriodMatch(x,year,month));content.replaceChildren();
 const metrics=element('div',undefined,'ta-analytics-metrics'),totalCard=element('section',undefined,'ta-analytics-total');totalCard.setAttribute('aria-label','Report summary');
 const breakdown=element('div',undefined,'ta-analytics-breakdown');for(const [label,rows] of [['Total Reports',period],['Daily Report',period.filter(x=>x.type==='DAILY-REPORT')],['Technical Report',period.filter(x=>x.type==='TECHNICAL-REPORT')]]){const item=element('div',undefined,'ta-analytics-summary-item'),button=element('button',undefined,'ta-analytics-summary-trace');button.type='button';button.append(element('small',label),element('strong',String(rows.length)));button.onclick=()=>taOpenUnclassifiedTrace(rows,site,year,month,false,'Report scope: '+label);item.append(button);breakdown.append(item);}totalCard.append(breakdown);metrics.append(totalCard,element('h3','Status breakdown','ta-analytics-status-heading'));
 const statusGrid=element('div',undefined,'ta-analytics-status-grid');for(const {label,count} of stats.statuses){const cls=label.toLowerCase().replace(/[^a-z]+/g,'-'),card=element('button',undefined,'ta-analytics-metric ta-status-'+cls+' ta-analytics-status-click'),head=element('div',undefined,'ta-analytics-status-label'),dot=element('span',undefined,'ta-analytics-status-dot');card.type='button';card.setAttribute('aria-haspopup','dialog');card.setAttribute('aria-label','Trace '+count+' '+label+' reports');if(label==='Resolved')card.title='Resolved Daily and Technical Reports, regardless of technical mode';dot.setAttribute('aria-hidden','true');head.append(dot,element('small',label));card.append(head,element('strong',String(count)));const arrow=element('span','›','ta-analytics-status-arrow');arrow.setAttribute('aria-hidden','true');card.append(arrow);card.onclick=()=>taOpenUnclassifiedTrace(taAnalyticsStatusReports(items,year,month,label),site,year,month,false,label);if(!count)card.classList.add('ta-status-zero');statusGrid.append(card);}
 const warrantyCount=taAnalyticsAvailableWarrantyCount(warranties),warrantyCard=element('button',undefined,'ta-analytics-metric ta-status-resolved ta-analytics-status-click'),warrantyHead=element('div',undefined,'ta-analytics-status-label'),warrantyDot=element('span',undefined,'ta-analytics-status-dot');
 warrantyCard.type='button';warrantyCard.dataset.analyticsWarranty='available';warrantyCard.setAttribute('aria-haspopup','dialog');warrantyCard.setAttribute('aria-label',warrantyCount===null?'Warranty Available — count unavailable; open Warranty Center':warrantyCount+' available warranties across this site; open Warranty Center');warrantyCard.title='Accepted, non-expired warranties today · entire site, independent of report date filters';warrantyDot.setAttribute('aria-hidden','true');warrantyHead.append(warrantyDot,element('small','Warranty Available'));warrantyCard.append(warrantyHead,element('strong',warrantyCount===null?'—':String(warrantyCount)),element('span','›','ta-analytics-status-arrow'));if(warrantyCount===0)warrantyCard.classList.add('ta-status-zero');warrantyCard.onclick=()=>{if(!busy&&!editSession&&taOwner()&&$('taWorkspaceSite').value===site)void taWorkspaceWarranty('all');};statusGrid.append(warrantyCard);
 metrics.append(statusGrid);const wrapper=element('dialog',undefined,'ta-wc-details-popup ta-p7-overview-popup'),head=element('div',undefined,'ta-wc-popup-head'),close=element('button','×','ta-wc-history-close');wrapper.id='taAnalyticsOverview';wrapper.setAttribute('aria-label','Analytics overview');close.type='button';close.setAttribute('aria-label','Close overview');close.onclick=()=>wrapper.close();head.append(element('h3','Overview'),close);wrapper.append(head,metrics);wrapper.addEventListener('close',()=>{overviewOpen=false;overview.setAttribute('aria-expanded','false');});content.append(wrapper);syncOverview();
 const bars=element('section',undefined,'ta-analytics-panel'),line=element('section',undefined,'ta-analytics-panel');bars.append(element('h3','Most frequent equipment issues'),taAnalyticsBars(stats.equipment),taAnalyticsCompactIssues(stats.equipment));if(stats.equipment.length)content.append(taAnalyticsCompactLeaders(stats.equipment));
 const selected=items.filter(x=>taAnalyticsPeriodMatch(x,year,month)),unclassified=selected.filter(x=>taAnalyticsIssueScope(x)&&x.equipment==='UNCLASSIFIED'&&!taAnalyticsInNoIssueGroup(x)),review=selected.filter(taNeedsReview).map(x=>taTechnicalModeReview(x)?{...x,reason:x.reason||'Technical report mode not recorded'}:x);if(review.length){const trace=taWorkspaceButton('Trace reports needing review ('+review.length+')',()=>taOpenUnclassifiedTrace(review,site,year,month,true));trace.className='ta-unclassified-trigger';trace.setAttribute('aria-haspopup','dialog');content.append(trace);}
 if(unclassified.length){const trace=taWorkspaceButton('Trace UNCLASSIFIED ('+unclassified.length+')',()=>taOpenUnclassifiedTrace(unclassified,site,year,month));trace.className='ta-unclassified-trigger';trace.setAttribute('aria-haspopup','dialog');bars.append(trace);}
 line.append(element('h3',year==='All'?'Monthly issue trend · up to 12 recent months':'Monthly issue trend'),taAnalyticsTrend(stats.trend));content.append(taAnalyticsSlideshow([bars,line,taRecurringPanel(selected,site,year,month,taAnalyticsIssueScope)],analyticsSlide,index=>{analyticsSlide=index;}));
 if(!stats.total)content.append(element('p','No dated incidents found for this period in the scanned reports.','ta-analytics-empty'));
 }
 overview.onclick=()=>{overviewOpen=!overviewOpen;syncOverview();};
 yearSelect.onchange=select.onchange=draw;draw();
}

// Read-only analytics parser: independent of the stricter editable-template rules.
// Local, account-scoped report metadata. Original documents remain the source of truth.
const taAnalyticsReadCache=new Map(),taReportIndexInflight=new Map();
let taReportIndexOwner='',taReportIndexDBPromise=null;
function taReportIndexDB(){
 if(!taReportIndexDBPromise)taReportIndexDBPromise=new Promise((resolve,reject)=>{
  const request=indexedDB.open('techapp-report-index',1);
  request.onupgradeneeded=()=>{const store=request.result.createObjectStore('reports',{keyPath:['owner','path']});store.createIndex('owner','owner');};
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();taReportIndexDBPromise=null;};resolve(db);};
  request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error('Report index unavailable'));
 }).catch(()=>null);
 return taReportIndexDBPromise;
}
function taReportIndexRevision(r){return JSON.stringify(['optional-mode-review-v718',r.handle?.id||'',r.modified,r.handle?.cloudId||'']);}
async function taReportIndexGet(owner,r,revision){
 try{const db=await taReportIndexDB();if(!db||owner!==taOwner())return null;const row=await idbResult(db.transaction('reports').objectStore('reports').get([owner,r.path]));return owner===taOwner()&&row?.revision===revision&&row.data?.fields?row.data:null;}catch{return null;}
}
async function taReportIndexPut(owner,r,revision,data){
 try{const db=await taReportIndexDB();if(!db||owner!==taOwner())return;const tx=db.transaction('reports','readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error);});done.catch(()=>{});tx.objectStore('reports').put({owner,path:r.path,revision,data});await done;}catch{}
}
function taReportIndexRemember(key,data){taAnalyticsReadCache.set(key,data);if(taAnalyticsReadCache.size>1500)taAnalyticsReadCache.delete(taAnalyticsReadCache.keys().next().value);}
async function taReadAnalyticsReport(r,owner,forWarranty=false){
 if(!owner||owner!==taOwner())throw Error('Account changed.');
 if(taReportIndexOwner!==owner){taAnalyticsReadCache.clear();taReportIndexOwner=owner;}
 const revision=taReportIndexRevision(r),key=JSON.stringify([owner,r.path,revision]);
 let data=taAnalyticsReadCache.get(key);
 if(!data){
  let pending=taReportIndexInflight.get(key);
  if(!pending){pending=taAnalyticsDeadline((async()=>{let value=await taReportIndexGet(owner,r,revision);if(!value){value=await taParseIndexedReport(r);if(owner!==taOwner())throw Error('Account changed.');await taReportIndexPut(owner,r,revision,value);}if(owner!==taOwner())throw Error('Account changed.');taReportIndexRemember(key,value);return value;})(),20000,'Report read');taReportIndexInflight.set(key,pending);}
  try{data=await pending;}finally{if(taReportIndexInflight.get(key)===pending)taReportIndexInflight.delete(key);}
 }
 if(owner!==taOwner())throw Error('Account changed.');
 const {fields,naming,equipmentCategory,dailyNoIssue,rawFields,warrantyLink,suggestedMode}=data;
 if(!forWarranty&&!taAnalyticsNoIssue(fields.Status)&&!Object.hasOwn(fields,'Issue')&&!Object.hasOwn(fields,'Subject')&&!naming?.subject&&!naming?.equipmentIssue)throw Error('No issue or subject field recognized.');
 return {fields,naming,equipmentCategory,dailyNoIssue,warrantyLink,suggestedMode,...(forWarranty?{rawFields}:{})};
}
function taAnalyticsExtractFields(paragraphs){
 const fields={},labels=[['Mode',/^mode\s*[:：]\s*(.*)$/i],['Date of Service',/^(?:date\s+of\s+service|service\s+date|date)\s*[:：]\s*(.*)$/i],['Daily Task',/^daily\s+tasks?\s*(?:[:：]\s*(.*)|$)/i],['Issue',/^(?:issues?(?:\/s)?|problem|concern)\s*(?:[:：]\s*(.*)|$)/i],['Subject',/^subject\s*(?:[:：]\s*(.*)|$)/i],['Location',/^location\s*(?:[:：]\s*(.*)|$)/i],['Action Taken',/^actions?\s+taken\s*(?:[:：]\s*(.*)|$)/i],['Status',/^status\s*(?:[:：]\s*(.*)|$)/i],['Causes',/^causes?\s*(?:[:：]\s*(.*)|$)/i],['Remarks',/^remarks?\s*(?:[:：]\s*(.*)|$)/i],['Recommendation',/^recommendations?\s*(?:[:：]\s*(.*)|$)/i]];
 let active='';
 for(const raw of paragraphs){const line=String(raw||'').trim();if(!line)continue;
  if(/^(?:prepared\s+by|noted\s+by|approved\s+by|signature)\s*(?:[:：]|$)/i.test(line))break;
  if(/^(?:company|branch)\s*[:：]|^(?:BARRIER OPERATION REPORT|Please see the Attached Pictures?|Attached Pictures?|BEFORE|AFTER)$/i.test(line)){active='';continue;}
  let matched=false;for(const [field,re] of labels){const m=line.match(re);if(!m||m[0].length!==line.length)continue;active=field;const val=(m[1]||'').trim();if(val)fields[field]=[fields[field],val].filter(Boolean).join('\n');else if(!Object.hasOwn(fields,field))fields[field]='';matched=true;break;}
  if(!matched&&active)fields[active]=[fields[active],line].filter(Boolean).join('\n');
 }
 return fields;
}
const TA_WARRANTY_LINK_PROP='TechAppWarrantyLinkV1';
async function taReadWarrantyLink(zip){
 try{const part=zip.file('docProps/custom.xml');if(!part)return null;const doc=xmlDoc(await part.async('string')),p=[...doc.getElementsByTagNameNS(CP_NS,'property')].find(x=>x.getAttribute('name')===TA_WARRANTY_LINK_PROP);if(!p)return null;const v=JSON.parse(p.textContent);return v&&typeof v.id==='string'&&v.id&&typeof v.site==='string'&&v.site?{id:v.id,site:v.site}:null;}catch{return null;}
}
async function taParseIndexedReport(r){
 const f=await r.handle.getFile();if(f.size>25*1024*1024)throw Error('Document exceeds reader limit.');const zip=await JSZip.loadAsync(await f.arrayBuffer()),part=zip.file('word/document.xml');if(!part)throw Error('Word document content unavailable.');const raw=await part.async('string');if(raw.length>8000000||/<!DOCTYPE/i.test(raw))throw Error('Unsupported Word document.');const xml=xmlDoc(raw),body=xml.getElementsByTagNameNS(WORD_NS,'body')[0];if(!body)throw Error('Word body unavailable.');
 const fields=taAnalyticsExtractFields([...body.getElementsByTagNameNS(WORD_NS,'p')].map(nrWordText)),rawFields={...fields};
 // The established template parser takes precedence for fields it can read.
 let recognizedGroups=[];try{recognizedGroups=fieldGroups(xml).groups;for(const g of recognizedGroups)if(g.field){const value=String(g.original||'').slice((g.prefix||'').length).trim();if(value||!Object.hasOwn(fields,g.field))fields[g.field]=value;}}catch{}
 const inlineStatuses=[...body.children].filter(p=>p.localName==='p').map(p=>nrWordText(p).trim().match(/^status\s*[:：]\s*(Resolved|Pending|Defective|No Issues?)[.!]?\s*$/i)).filter(Boolean);if(inlineStatuses.length===1){fields.Status=inlineStatuses[0][1];rawFields.Status=inlineStatuses[0][1];}
 const naming=await readReportNaming(zip),equipmentCategory=await taReadEquipmentCategory(zip),dailyNoIssue=await taReadDailyNoIssue(zip),recordedMode=taRecordedTechnicalMode(naming,xml);if(recordedMode){fields.Mode=recordedMode;rawFields.Mode=recordedMode;}else{delete fields.Mode;delete rawFields.Mode;}
 return {fields,naming,equipmentCategory,dailyNoIssue,rawFields,suggestedMode:recordedMode?'':taSuggestedTechnicalMode(xml,recognizedGroups),warrantyLink:await taReadWarrantyLink(zip)};
}
/* Utility extracted: taAnalyticsIssueText */
function taAnalyticsLogicalRows(rows){
 const groups=new Map(),result=[],unique=new Map();
 // Duplicate snapshots of the same physical file must not become another report.
 // Never merge different file paths or genuinely separate reports with the same subject.
 for(const r of rows){const id=r.handle?.id,key=r.path?JSON.stringify(['path',r.path]):id?JSON.stringify(['id',id]):null;if(key===null){unique.set(Symbol(),r);continue;}const previous=unique.get(key);if(!previous||Number(r.modified||0)>Number(previous.modified||0))unique.set(key,r);}
 for(const r of unique.values()){const format=fileFormat(r.name);if(!['Word','PDF'].includes(format)){result.push({r,files:[r]});continue;}
 const parent=r.path?r.path.slice(0,r.path.lastIndexOf('/')):JSON.stringify([r.site,r.year,r.month,r.category]),key=JSON.stringify([parent,stem(r.name).toLowerCase()]);
 const g=groups.get(key)||{Word:[],PDF:[]};g[format].push(r);groups.set(key,g);}
 for(const g of groups.values()){g.Word.sort((a,b)=>Number(/\.docx$/i.test(b.name))-Number(/\.docx$/i.test(a.name)));for(let i=0;i<Math.max(g.Word.length,g.PDF.length);i++){const files=[g.Word[i],g.PDF[i]].filter(Boolean);result.push({r:files[0],files});}}
 return result;
}
/* Utility extracted: taAnalyticsPeriodMatch */
/* Utility extracted: taAnalyticsPeriodLabel */
// Share a complete, unchanged report index across Home, Pending Issues, Analytics and Notifications.
const taAnalyticsSnapshots=new Map(),taAnalyticsFlights=new Map();
let taAnalyticsSnapshotOwner='';
function taAnalyticsSnapshotKey(rows,owner){
 if(rows.length>2500||rows.some(r=>!r.path||!r.handle?.id||!Number.isFinite(r.modified)))return '';
 return JSON.stringify([owner,rows.map(r=>[r.path,r.name,r.site,r.year,r.month,r.category,taReportIndexRevision(r)]).sort((a,b)=>a[0].localeCompare(b[0]))]);
}
// Advisory duplicate detection: compare only verified unresolved technical troubleshooting reports.
function taDuplicateNormalize(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function taDuplicateSubject(value){
 let s=taDuplicateNormalize(value).replace(/\b(?:not responding|does not respond|doesn t respond|unresponsive|not working|not functioning|unable to read|cannot read|can t read|reading failure|read failure|reader failure)\b/g,' fault ').replace(/\bcards\b/g,'card').replace(/\b(?:the|a|an|to|of|on|at|is|was|with|for|and)\b/g,' ');
 return [...new Set(s.split(/\s+/).filter(Boolean))].sort();
}
function taDuplicateSubjectMatches(a,b){
 const aa=taDuplicateNormalize(a),bb=taDuplicateNormalize(b);if(!aa||!bb)return false;if(aa===bb)return true;
 const x=taDuplicateSubject(a),y=taDuplicateSubject(b),common=x.filter(v=>y.includes(v)).length;
 return common>=2&&common/Math.max(x.length,y.length)>=0.75;
}
function taPendingTechnicalDuplicates(q,items,link=null){
 if(q.type!=='TECHNICAL-REPORT'||upMode(q.mode)!=='DAMAGED'||q.emptyReport||!q.subject||!q.location)return [];
 const norm=taDuplicateNormalize,site=q.site,location=norm(q.location),category=norm(q.equipmentCategory);
 return items.filter(x=>{
  if(!x.verified||x.noIssue||x.type!=='TECHNICAL-REPORT'||x.r?.site!==site||norm(x.status)!=='pending'||upMode(x.mode)!=='DAMAGED'||norm(x.location)!==location)return false;
  if(link&&x.warrantyLink&&(x.warrantyLink.site!==link.site||x.warrantyLink.id!==link.id))return false;
  const equipment=norm(x.equipmentCategory);if(category&&equipment&&category!=='unclassified'&&equipment!=='unclassified'&&category!==equipment)return false;
  return taDuplicateSubjectMatches(q.subject,x.issue);
 }).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
}
async function taConfirmPendingTechnicalDuplicate(q,link,valid){
 if(q.type!=='TECHNICAL-REPORT'||upMode(q.mode)!=='DAMAGED'||q.emptyReport||!q.subject||!q.location)return true;
 const owner=taOwner(),alive=()=>!!owner&&owner===taOwner()&&valid();
 if(!alive())return false;
 const rows=visibleLibrary().filter(r=>r.site===q.site&&!r.pending&&savedReportType(r)==='TECHNICAL-REPORT'&&/\.docx$/i.test(r.name));
 const items=await taAnalyticsCollect(rows,owner,alive);if(!alive())return false;
 const matches=taPendingTechnicalDuplicates(q,items,link);
 if(!matches.length)return true;
 const first=matches[0],notes=matches.slice(0,4).map(x=>[x.issue,x.date,x.location,'Pending'].filter(Boolean).join(' · '));
 if(matches.length>4)notes.push('Plus '+(matches.length-4)+' more related pending reports.');
 notes.push('Recommended: cancel and edit the existing report in Pending Issues. No existing file will be overwritten.');
 return !!await techConfirm({title:'Possible duplicate report',name:first.r.name,type:'Existing Pending Technical Report',message:'A similar unresolved issue already exists at this location. Create a separate report only if this is a different incident.',notes,accept:'Create separate report',tone:'warning'})&&alive();
}
async function taAnalyticsCollect(rows,owner,valid,progress){
 if(!owner||owner!==taOwner()||!valid()||!rows.length)return [];
 if(taAnalyticsSnapshotOwner!==owner){taAnalyticsSnapshots.clear();taAnalyticsFlights.clear();taAnalyticsSnapshotOwner=owner;}
 const key=taAnalyticsSnapshotKey(rows,owner);
 if(!key)return taAnalyticsScan(rows,owner,valid,progress);
 const saved=taAnalyticsSnapshots.get(key);
 if(saved&&Date.now()-saved.at<120000){
  taAnalyticsSnapshots.delete(key);taAnalyticsSnapshots.set(key,saved);
  if(progress)progress.textContent='Report index ready';
  return saved.items.slice();
 }
 if(saved)taAnalyticsSnapshots.delete(key);
 let flight=taAnalyticsFlights.get(key);
 if(!flight){flight={clients:new Set(),promise:null,message:''};taAnalyticsFlights.set(key,flight);}
 const client={valid,progress};flight.clients.add(client);
 if(progress&&flight.message)progress.textContent=flight.message;
 if(!flight.promise){
  const alive=()=>owner===taOwner()&&[...flight.clients].some(c=>c.valid());
  const sharedProgress={set textContent(value){flight.message=value;for(const c of flight.clients)if(c.progress&&c.valid())c.progress.textContent=value;}};
  const logical=taAnalyticsLogicalRows(rows);
  flight.promise=(async()=>{
   const items=await taAnalyticsScan(rows,owner,alive,sharedProgress,logical),complete=items.length===logical.length;
   // Never retain a failed Word read: a transient network or decoding failure must be retried.
   if(complete&&alive()&&taAnalyticsSnapshotOwner===owner&&!items.some(x=>x.reason==='Word details could not be read')){
    taAnalyticsSnapshots.set(key,{items,at:Date.now()});
    while(taAnalyticsSnapshots.size>4)taAnalyticsSnapshots.delete(taAnalyticsSnapshots.keys().next().value);
   }
   return {items,complete};
  })().finally(()=>{if(taAnalyticsFlights.get(key)===flight)taAnalyticsFlights.delete(key);});
 }
 try{
  const {items,complete}=await flight.promise;
  if(owner!==taOwner()||!valid())return [];
  // A later subscriber may arrive after every earlier subscriber cancelled.
  return complete?items.slice():taAnalyticsScan(rows,owner,valid,progress);
 }finally{flight.clients.delete(client);}
}
function taPendingItems(items){return items.filter(x=>x.verified&&!x.noIssue&&/^pending$/i.test(String(x.status||'').trim()));}
async function taAnalyticsScan(rows,owner,valid,progress,logical=taAnalyticsLogicalRows(rows),readReport=taReadAnalyticsReport){
 const items=[];let next=0,processed=0,lastProgress=0;
 async function worker(){while(valid()&&next<logical.length){const {r,files}=logical[next++],type=savedReportType(r),word=files.find(x=>/\.docx$/i.test(x.name));let fields={},naming=null,equipmentCategory='',dailyNoIssue=false,warrantyLink=null,suggestedMode='',reason='';
 try{if(!word)reason='No DOCX copy available';else({fields,naming,equipmentCategory,dailyNoIssue,warrantyLink,suggestedMode=''}=await readReport(word,owner));}catch{reason='Word details could not be read';}
 const rawStatus=taAnalyticsMeaningful(fields.Status),rawIssue=taAnalyticsMeaningful(taAnalyticsIssueText(fields,naming,type)),emptyWord=!reason&&taAnalyticsEmptyWord(fields,naming,type),noIssue=taAnalyticsNoIssue(rawStatus)||emptyWord||(type==='DAILY-REPORT'&&dailyNoIssue&&taDailyNoIssueFields(fields)),issue=noIssue?'':rawIssue;if(noIssue)reason='';if(!reason&&!issue&&!noIssue)reason=type==='DAILY-REPORT'?'Issue field is empty':'Subject field is empty';
 const date=filenameReportDate(r.name)||serviceDateISO(String(fields['Date of Service']||''))||'';
 items.push({r:word||r,type,date,issue:noIssue?'No Issue':issue||stem(r.name),noIssue,verified:!reason&&!noIssue,reason,location:fields.Location||naming?.location||'',status:noIssue?'No Issue':taNormalizeReportStatus(rawStatus),legacyDefective:!noIssue&&taLegacyDefective(rawStatus),remarks:taDefectiveRemarks(rawStatus,fields.Remarks),recommendation:fields.Recommendation||'',equipmentCategory,warrantyLink,mode:upMode(naming?.mode)||upMode(fields.Mode)||'',suggestedMode,equipment:noIssue?'':taClassifyIncident({equipmentCategory})});
 processed++;if(valid()&&progress&&(processed===logical.length||Date.now()-lastProgress>=100)){lastProgress=Date.now();progress.textContent='Reading reports… '+processed+' / '+logical.length;}
 }}
 await Promise.all(Array.from({length:Math.min(3,logical.length)},worker));return items.sort((a,b)=>b.date.localeCompare(a.date)||b.r.modified-a.r.modified);
}

// Equipment history, age and alerts are derived from the current site's indexed reports.
function taEquipmentKey(category,location){const norm=v=>String(v||'').trim().replace(/\s+/g,' ').toUpperCase();return JSON.stringify([norm(category),norm(location)]);}
function taIssueAge(date,today=localDate()){if(!validDate(date)||!validDate(today))return null;const days=Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(date+'T00:00:00Z'))/86400000);return days>=0?days:null;}
function taAgeBucket(date,today=localDate()){const n=taIssueAge(date,today);return n===null?'unknown':n<=3?'0-3':n<=7?'4-7':n<=14?'8-14':'15+';}
function taAgeLabel(date,today=localDate()){const n=taIssueAge(date,today);return n===null?'Age unknown':n+' day'+(n===1?'':'s')+' open';}
const TA_AGE_BUCKETS=[['0-3','0–3 days'],['4-7','4–7 days'],['8-14','8–14 days'],['15+','15+ days'],['unknown','Unknown age']];
function taEquipmentGroups(items,warranties=[]){
 const groups=new Map();
 function add(category,location){category=String(category||'').trim();location=String(location||'').trim();if(!category||!location||category.toUpperCase()==='UNCLASSIFIED')return null;const key=taEquipmentKey(category,location);let g=groups.get(key);if(!g){g={key,category,location,reports:[],warranties:[]};groups.set(key,g);}return g;}
 for(const x of items){if(!x.verified||x.noIssue||!taTechnicalIssueScope(x))continue;const g=add(x.equipmentCategory,x.location);if(g)g.reports.push(x);}
 for(const w of warranties){const g=add(w.equipment,w.location);if(g)g.warranties.push(w);}
 return [...groups.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.location.localeCompare(b.location));
}
function taRecurringIncidents(items,today=localDate(),scope=taTechnicalIssueScope){
 const groups=new Map(),normalize=v=>String(v||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 for(const x of items){const age=taIssueAge(x.date,today),fault=normalize(x.issue);if(!x.verified||x.noIssue||!scope(x)||!x.equipmentCategory||!String(x.location||'').trim()||!fault||age===null||age>=30)continue;
 const key=JSON.stringify([taEquipmentKey(x.equipmentCategory,x.location),fault]);let g=groups.get(key);if(!g){g={key,category:x.equipmentCategory,location:x.location,issue:x.issue,dates:new Set(),reports:[]};groups.set(key,g);}g.dates.add(x.date);g.reports.push(x);}
 return [...groups.values()].filter(g=>g.dates.size>=3).sort((a,b)=>b.dates.size-a.dates.size||a.issue.localeCompare(b.issue));
}
function taReviewReason(x){return x.reason||(taTechnicalModeReview(x)?'Technical report mode not recorded':'');}
function taNeedsReview(x){return !taAnalyticsConfirmedNoIssue(x)&&(taTechnicalModeReview(x)||(!x.verified&&!taAnalyticsInNoIssueGroup(x)))&&x.reason!=='Word details could not be read'&&x.reason!=='No DOCX copy available';}
function taLiveReviewItems(items,context){return items.filter(x=>taNeedsReview(x)&&taAnalyticsPeriodMatch(x,context.year,context.month)&&context.refs.some(ref=>ref.id&&x.r?.handle?.id?ref.id===x.r.handle.id:ref.path===x.r?.path));}
// Re-read the committed report from storage rather than trusting a stale analytics snapshot.
async function taVerifyReviewRecord(r,owner,valid){
 if(!r||!valid()||owner!==taOwner())return null;
 const revision=taReportIndexRevision(r),key=JSON.stringify([owner,r.path,revision]);
 // A fresh parsing result is shared with subsequent workspace and bell scans.
 const items=await taAnalyticsScan([r],owner,valid,null,taAnalyticsLogicalRows([r]),async(word)=>{const data=await taParseIndexedReport(word);if(!valid()||owner!==taOwner())throw Error('Report changed during verification.');taReportIndexRemember(key,data);await taReportIndexPut(owner,word,revision,data);return data;});
 if(!valid()||owner!==taOwner()||!items.length)return null;
 const item=items[0];taAnalyticsSnapshots.clear();
 return {item,verified:!taNeedsReview(item)&&!item.reason,reason:taReviewReason(item)};
}
function taSmartAlerts(items,warranties,today=localDate()){
 const alerts=[];
 for(const x of items){
  const unreadable=x.reason==='Word details could not be read'||x.reason==='No DOCX copy available';
  const review=taNeedsReview(x);
  if(taAnalyticsConfirmedNoIssue(x)||(!unreadable&&!review)||!x.r?.name)continue;
  const kind=unreadable?'unreadable':'review',reason=taReviewReason(x)||'Report needs review';
  alerts.push({kind,severity:unreadable?'high':'warning',key:JSON.stringify([kind,x.r.handle?.id||x.r.path||x.r.name,x.r.modified||0,x.date,reason]),location:x.location||x.date||'Location not recorded',title:x.r.name,detail:(unreadable?'Unreadable report · ':'Needs review · ')+(reason==='No DOCX copy available'?'No Word copy available':reason),reports:[x]});
 }
 for(const x of items){if(!x.verified||x.noIssue||!/^pending$/i.test(String(x.status||'').trim()))continue;const age=taIssueAge(x.date,today);if(age!==null&&age>=7)alerts.push({kind:'pending',severity:age>=15?'high':'warning',key:JSON.stringify(['pending',x.r?.handle?.id||x.r?.path||'',x.date,x.issue,x.location]),age,location:x.location||'Unknown location',title:x.issue,detail:age+' days open',reports:[x]});}
 for(const g of taRecurringIncidents(items,today))alerts.push({kind:'recurring',severity:'warning',key:JSON.stringify(['recurring',g.key,[...g.dates].sort()]),location:g.location,title:g.issue,detail:g.category+' · '+g.dates.size+' service dates in 30 days',reports:g.reports});
 const conditionHistory=typeof taWarrantyConditionHistory==='function'?taWarrantyConditionHistory(warranties,items,today):new Map();
 for(const w of warranties){
  const history=conditionHistory.get(w.id)||[],{latest,condition}=typeof taWarrantyCondition==='function'?taWarrantyCondition(history):{};
  const days=taWarrantyDays(w.expiry,today);
  if(latest&&validDate(w.expiry)&&Number.isFinite(days)&&days>=0&&['Defective','Under troubleshooting'].includes(condition)){
   alerts.push({kind:'warranty',state:'all',severity:condition==='Defective'?'high':'warning',key:JSON.stringify(['warranty-incident',w.id,latest.r?.handle?.id||latest.r?.path,latest.r?.modified||0,latest.date,latest.status]),days,location:w.location,title:w.equipment+' · '+condition,detail:'Still covered by warranty · '+latest.issue,reports:[latest]});
  }if(!validDate(w.expiry)||!Number.isFinite(days)||days>30)continue;
  const expired=days<0,state=expired?'expired':'soon',identity=[w.id||w.serial||'',w.equipment,w.location,w.expiry],key=JSON.stringify(expired?['warranty-expired',...identity]:['warranty',...identity]);
  const detail=expired?'Warranty expired '+Math.abs(days)+' day'+(days===-1?'':'s')+' ago':days===0?'Warranty expires today':'Warranty expires in '+days+' day'+(days===1?'':'s');
  alerts.push({kind:'warranty',state,severity:days<=7?'high':'warning',key,days,location:w.location||'Unknown location',title:w.equipment,detail:detail+' · '+w.expiry,reports:[]});
 }
 return alerts.sort((a,b)=>Number(b.severity==='high')-Number(a.severity==='high')||a.kind.localeCompare(b.kind)||(a.kind==='pending'?b.age-a.age:a.kind==='warranty'?a.days-b.days:0)||a.title.localeCompare(b.title));
}
// Warranty summary consumers share a read only for the same account and verified file revision.
const taWarrantySummaryCache=new Map();let taWarrantySummaryOwner='';
function taWarrantySummaryKey(owner,site){
 try{const meta=window.techCloudSnapshot().rows.find(r=>r.path===browserPath(site,TA_WARRANTY_FILE));return JSON.stringify([owner,site,meta?[meta.id,meta.modified,meta.cloudId,meta.hash||meta.cloudHash||'']:null]);}catch{return '';}
}
async function taEquipmentWarrantyRows(site){
 const owner=taOwner(),key=owner?taWarrantySummaryKey(owner,site):'';
 const read=async()=>{const record=await browserTransaction('readonly',store=>idbResult(store.get(browserPath(site,TA_WARRANTY_FILE))));const data=await taWarrantyReadRecord(record);if(owner&&owner!==taOwner())throw Error('Account changed.');return data.rows;};
 if(!key)return taAnalyticsDeadline(read(),10000,'Warranty read');
 if(taWarrantySummaryOwner!==owner){taWarrantySummaryCache.clear();taWarrantySummaryOwner=owner;}
 const existing=taWarrantySummaryCache.get(key);if(existing){taWarrantySummaryCache.delete(key);taWarrantySummaryCache.set(key,existing);return (await existing).slice();}
 const promise=taAnalyticsDeadline(read(),10000,'Warranty read');taWarrantySummaryCache.set(key,promise);
 while(taWarrantySummaryCache.size>6)taWarrantySummaryCache.delete(taWarrantySummaryCache.keys().next().value);
 try{const rows=await promise;if(taWarrantySummaryKey(owner,site)!==key&&taWarrantySummaryCache.get(key)===promise)taWarrantySummaryCache.delete(key);return rows.slice();}
 catch(e){if(taWarrantySummaryCache.get(key)===promise)taWarrantySummaryCache.delete(key);throw e;}
}
// Read receipts are scoped to the signed-in account and registered site.
const taSmartReadMemory=new Map();
function taSmartReadStorageKey(owner,site){return 'techapp.notification-read.v1.'+JSON.stringify([owner,site]);}
function taSmartReadKeys(owner,site){
 if(!owner||owner!==taOwner())return new Set();
 const key=taSmartReadStorageKey(owner,site),result=new Set(taSmartReadMemory.get(key)||[]);
 try{const saved=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(saved))for(const id of saved)if(typeof id==='string')result.add(id);}catch{}
 return result;
}
function taSmartStoreReadKeys(keys,owner,site){
 if(!owner||owner!==taOwner())return;
 const key=taSmartReadStorageKey(owner,site),read=taSmartReadKeys(owner,site);
 for(const id of keys)if(typeof id==='string')read.add(id);
 taSmartReadMemory.set(key,read);
 try{localStorage.setItem(key,JSON.stringify([...read]));}catch{}
}
function taSmartMarkRead(alert,owner,site){taSmartStoreReadKeys([alert?.key],owner,site);}
function taSmartClearedKey(key){return 'cleared:'+key;}
function taSmartVisibleAlerts(alerts,owner,site){const read=taSmartReadKeys(owner,site);return alerts.filter(a=>!read.has(taSmartClearedKey(a.key)));}
function taSmartClearAll(alerts,owner,site){taSmartStoreReadKeys(alerts.flatMap(a=>typeof a.key==='string'?[a.key,taSmartClearedKey(a.key)]:[]),owner,site);}
function taSmartUnreadCount(alerts,owner,site){const read=taSmartReadKeys(owner,site);return new Set(alerts.filter(a=>!read.has(a.key)).map(a=>a.key)).size;}
function taSmartBadge(count,site,owner){
 const b=$('taSmartBell');if(!b)return;
 const n=owner&&owner===taOwner()&&$('filter').value===site&&Number.isSafeInteger(count)&&count>0?count:0;
 let badge=b.querySelector('.ta-smart-count');
 if(n){if(!badge){badge=element('span',undefined,'ta-smart-count');badge.setAttribute('aria-hidden','true');b.append(badge);}badge.textContent=n>99?'99+':String(n);b.setAttribute('aria-label','Smart Notifications, '+n+' unread notifications');}else{badge?.remove();b.setAttribute('aria-label','Smart Notifications');}
}
async function taSmartRefreshBadge(items,site,owner,valid){
 let warranties=[],ok=true;try{warranties=await taEquipmentWarrantyRows(site);}catch{ok=false;}
 if(valid()&&owner===taOwner())taSmartBadge(taSmartUnreadCount(taSmartAlerts(items,warranties),owner,site),site,owner);
 return ok;
}
function taEquipmentReportButton(x,owner,valid){
 return taWorkspaceButton('View report',()=>{if(!valid()||owner!==taOwner()||busy||editSession)return;const current=library.find(r=>r.path===x.r.path&&r.handle?.id===x.r.handle?.id);if(!current){techToast('Report changed. Reopen the workspace.','error');return;}if(!$('savedPreview').open)void showSavedPreview(current);});
}
function taEquipmentPanel(title,subtitle){const section=element('section',undefined,'ta-eq-panel ta-wc-panel');section.append(element('h3',title));if(subtitle)section.append(element('p',subtitle,'muted'));return section;}
function taRecurringPanel(items,site,year='All',month='All',scope=taTechnicalIssueScope){
 const panel=taEquipmentPanel('Recurring issue detection','Same recorded issue, category and location on at least 3 distinct service dates in the last 30 days. Installation reports are excluded.');
 const groups=taRecurringIncidents(items,localDate(),scope);if(!groups.length)panel.append(element('p','No repeated issue patterns detected.','muted'));
 for(const g of groups){const card=element('div',undefined,'ta-w-card');card.append(element('strong',g.category+' · '+g.location),element('small',g.issue),element('small',g.dates.size+' distinct service dates · '+g.reports.length+' reports'),taWorkspaceButton('View related reports',()=>taOpenUnclassifiedTrace(g.reports,site,year,month,false,'Recurring issue')));panel.append(card);}return panel;
}
function taNotificationIcon(kind){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',kind==='caught-up'?'0 0 80 80':'0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.setAttribute('data-notification-glyph',kind);
 const glyphs={
 'caught-up':[['circle',{cx:40,cy:40,r:38,fill:'#eff5f3',stroke:'none'}],['circle',{cx:40,cy:40,r:29,fill:'#e2f0e9',stroke:'none'}],['path',{d:'M25 50h28l-5-7V33a9 9 0 0 0-18 0v10z',fill:'#fff',stroke:'#467c69','stroke-width':2}],['path',{d:'M35 56q4 5 8 0',stroke:'#467c69','stroke-width':2}],['circle',{cx:57,cy:53,r:12,fill:'#28846a',stroke:'#fff','stroke-width':2.5}],['path',{d:'m51 53 4 4 7-8',stroke:'#fff','stroke-width':2.2}]],
 'mark':[['path',{d:'m2 12 5 5L18 6M12 17 23 6'}]],
 'clear':[['path',{d:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'}]],
 'pending':[['rect',{x:5,y:5,width:14,height:16,rx:2}],['rect',{x:9,y:2,width:6,height:5,rx:1,fill:'white'}],['path',{d:'M9 11h6M9 15h6M9 18h4'}]],
 'warranty':[['path',{d:'M12 3l8 3v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6l8-3zM12 8v5'}],['circle',{cx:12,cy:16,r:.65,fill:'currentColor'}]],
 'review':[['path',{d:'M13 21H5V3h9l4 4v4M14 3v5h4'}],['circle',{cx:16,cy:15,r:4}],['path',{d:'m19 18 3 3'}]],
 'unreadable':[['path',{d:'M6 3h8l4 4v14H6zM14 3v5h4M12 11v4'}],['circle',{cx:12,cy:18,r:.65,fill:'currentColor'}]],
 'recurring':[['path',{d:'M20 7H7a4 4 0 0 0-4 4m14-7 3 3-3 3M4 17h13a4 4 0 0 0 4-4M7 14l-3 3 3 3'}]],
 'shield':[['path',{d:'M12 3l8 3v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6l8-3zM9 12l2 2 4-4'}]]
 };
 for(const [tag,attrs] of glyphs[kind]||glyphs.recurring){const node=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));svg.append(node);}return svg;
}
function taRenderNotificationInbox(host,alerts,site,owner,valid,initialFilter='all'){
 const panel=element('section',undefined,'ta-notify-inbox'),toolbar=element('div',undefined,'ta-notify-toolbar'),filters=element('select',undefined,'ta-notify-filters'),list=element('div',undefined,'ta-notify-list'),clear=element('button','Clear all','ta-notify-clear'),mark=element('button','Mark all read','ta-notify-mark'),actions=element('div',undefined,'ta-notify-actions');
 clear.type='button';clear.setAttribute('aria-label','Clear all notifications for this site');clear.title='Clear all notifications without deleting reports';
 filters.setAttribute('aria-label','Filter notifications');list.setAttribute('aria-live','polite');mark.type='button';mark.title='Mark all notifications read without hiding alerts';mark.prepend(taNotificationIcon('mark'));clear.textContent='';clear.append(taNotificationIcon('clear'));
 const categories=[['all','All'],['pending','Pending'],['warranty','Warranty'],['recurring','Recurring'],['review','Needs review'],['unreadable','Unreadable']];
 let selected=categories.some(([kind])=>kind===initialFilter)?initialFilter:'all';
 const draw=()=>{const read=taSmartReadKeys(owner,site),remaining=alerts.filter(a=>!read.has(taSmartClearedKey(a.key))),counts=new Map();for(const a of remaining)counts.set(a.kind,(counts.get(a.kind)||0)+1);clear.disabled=remaining.length===0;mark.disabled=!remaining.some(a=>!read.has(a.key));const unread=new Set(remaining.filter(a=>!read.has(a.key)).map(a=>a.key)).size;if(host===$('taWorkspaceBody'))$('taWorkspaceSubtitle').textContent=taSiteDisplayName(site)+' · '+unread+' unread';for(const b of filters.children){const count=b.dataset.kind==='all'?remaining.length:counts.get(b.dataset.kind)||0;b.textContent=b.dataset.label+' · '+count;}list.replaceChildren();const visible=remaining.filter(a=>selected==='all'||a.kind===selected);
 if(!visible.length){const empty=element('div',undefined,'ta-notify-empty'),art=element('span',undefined,'ta-notify-empty-art');art.append(taNotificationIcon('caught-up'));empty.append(art,element('strong',selected==='all'?"You're all caught up!":'No alerts in this category'),element('span',selected==='all'?'No current alerts.':'Choose another category to see other alerts.'));list.append(empty);return;}
 for(const a of visible){const row=element('button',undefined,'ta-notify-row');row.type='button';row.dataset.kind=a.kind;row.dataset.severity=a.severity;row.dataset.read=String(read.has(a.key));
 const icon=element('span',undefined,'ta-notify-icon');icon.append(taNotificationIcon(a.kind));const copy=element('span',undefined,'ta-notify-copy');copy.append(element('strong',a.title,'ta-notify-title'),element('span',a.location||'Unknown location','ta-notify-location'),element('span',a.detail,'ta-notify-detail'));
 const indicator=element('span',undefined,'ta-notify-unread');indicator.setAttribute('aria-hidden','true');const arrow=element('span','›','ta-notify-arrow');arrow.setAttribute('aria-hidden','true');row.append(icon,copy,indicator,arrow);
 row.onclick=()=>{if(!valid()||owner!==taOwner()||busy||editSession)return;taSmartMarkRead(a,owner,site);row.dataset.read='true';taSmartBadge(taSmartUnreadCount(alerts,owner,site),site,owner);draw();if(a.kind==='pending'){taEquipmentReportButton(a.reports[0],owner,valid).click();}else if(a.kind==='recurring'){taOpenUnclassifiedTrace(a.reports,site,'All','All',false,'Recurring issue');}else if(a.kind==='review'){taOpenUnclassifiedTrace(a.reports,site,'All','All',true);}else if(a.kind==='unreadable'){taOpenUnreadReports(a.reports,site,owner,valid,()=>taWorkspaceEquipment('notifications',selected));}else if(a.kind==='warranty')void taWorkspaceWarranty(a.state);};row.dataset.alertKey=a.key;list.append(row);}
 };
 for(const [kind,label] of categories){const count=kind==='all'?alerts.length:alerts.filter(a=>a.kind===kind).length;const b=element('option',label+' · '+count,'ta-notify-filter');b.value=kind;b.dataset.kind=kind;b.dataset.label=label;filters.append(b);}
 clear.onclick=()=>{if(!valid()||owner!==taOwner()||busy||editSession)return;taSmartClearAll(alerts,owner,site);taSmartBadge(taSmartUnreadCount(alerts,owner,site),site,owner);selected='all';filters.value=selected;draw();};
 filters.value=selected;filters.onchange=()=>{selected=filters.value;draw();};mark.onclick=()=>{if(!valid()||owner!==taOwner()||busy||editSession)return;taSmartStoreReadKeys(alerts.map(a=>a.key),owner,site);taSmartBadge(taSmartUnreadCount(alerts,owner,site),site,owner);draw();};actions.append(mark,clear);toolbar.append(filters,actions);const footer=element('div',undefined,'ta-notify-footer');footer.append(taNotificationIcon('shield'),element('span','TechApp Smart Notifications'));panel.append(toolbar,list,footer);host.append(panel);draw();
}
async function taWorkspaceEquipment(mode='equipment',initialFilter='all'){
 const owner=taOwner(),site=$('taWorkspaceSite').value;if(!owner)return;if(!sites.includes(site)){techToast('Select a registered site first.','info');return;}
 const epoch=++taWorkspaceEpoch,host=taWorkspaceOpen(mode==='notifications'?'Notifications':'Equipment Management',taSiteDisplayName(site));const valid=()=>epoch===taWorkspaceEpoch&&owner===taOwner()&&$('taWorkspaceDialog').open&&$('taWorkspaceSite').value===site;
 const progress=element('p','Loading report index…');host.append(progress);
 const rows=library.filter(r=>r.site===site&&!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(r))&&fileFormat(r.name)!=='Other'&&!taDeletePathPending(r.path));
 try{
 const [items,warranty]=await Promise.all([taAnalyticsCollect(rows,owner,valid,progress),taEquipmentWarrantyRows(site).then(rows=>({rows,error:false}),()=>({rows:[],error:true}))]);if(!valid())return;const warranties=warranty.rows,warrantyError=warranty.error;
 taSmartBadge(taSmartUnreadCount(taSmartAlerts(items,warranties),owner,site),site,owner);host.taLiveItems=items;host.replaceChildren();if(warrantyError)host.append(element('p','Warranty records could not be loaded; report data is still available.','muted'));
 if(mode==='notifications'){taRenderNotificationInbox(host,taSmartAlerts(items,warranties),site,owner,valid,initialFilter);return;}

 const groups=taEquipmentGroups(items,warranties),panel=taEquipmentPanel('Equipment history','Grouped by saved equipment category and location. A group may contain multiple physical units; warranty matches are possible matches, not verified asset links.');
 const search=element('input'),list=element('div',undefined,'ta-eq-list');search.type='search';search.placeholder='Search equipment or location';search.setAttribute('aria-label','Search equipment or location');panel.append(search,list);host.append(panel);
 const draw=()=>{list.replaceChildren();const q=search.value.trim().toLowerCase(),filtered=groups.filter(g=>[g.category,g.location].join(' ').toLowerCase().includes(q));if(!filtered.length)list.append(element('p','No matching classified equipment history.','muted'));
 for(const g of filtered){const card=element('details',undefined,'ta-w-card ta-eq-group'),summary=element('summary'),pending=g.reports.filter(x=>/^pending$/i.test(String(x.status||'').trim())).length;summary.append(element('strong',g.category),element('small',g.location+' · '+g.reports.length+' reports · '+pending+' pending'));card.append(summary);
 const body=element('div',undefined,'ta-eq-history');for(const w of g.warranties){const info=element('div',undefined,'ta-eq-history-row');info.append(element('strong','Possible warranty match'),element('small',(w.serial?'Serial: '+w.serial+' · ':'')+'Expires '+w.expiry));body.append(info);}
 for(const x of g.reports){const info=element('div',undefined,'ta-eq-history-row');info.append(element('strong',x.issue),element('small',(x.date||'Date unknown')+' · '+(x.status||'Status unknown')),taEquipmentReportButton(x,owner,valid));body.append(info);}card.append(body);list.append(card);}
 };search.oninput=draw;draw();host.append(taRecurringPanel(items,site));
 }catch(e){if(valid()){delete $('taWorkspaceDialog').dataset.liveKey;host.replaceChildren(element('p','Could not load workspace: '+e.message));}}
}
