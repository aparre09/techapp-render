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
function taAnalyticsStatusReports(items,year,month,label){return items.filter(x=>taAnalyticsPeriodMatch(x,year,month)&&taAnalyticsStatusKey(x.status)===label.toLowerCase());}
function taAnalyticsStats(items,year,month){
 const selected=items.filter(x=>taAnalyticsPeriodMatch(x,year,month)),normalize=x=>String(x.status||'').trim().toLowerCase();
 const groups=new Map();for(const x of selected){if(taAnalyticsInNoIssueGroup(x))continue;const category=String(x.equipment||'').trim().toUpperCase()||'UNCLASSIFIED';groups.set(category,(groups.get(category)||0)+1);}
 const months=year==='All'?[...new Set(selected.map(x=>x.date?.slice(0,7)).filter(x=>/^\d{4}-\d{2}$/.test(x)))].sort().slice(-12):month==='All'?Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')):[year+'-'+month],trend=months.map(m=>({month:m,count:selected.filter(x=>x.date?.slice(0,7)===m).length}));
 return {statuses:taAnalyticsStatusCounts(selected),total:selected.length,verified:selected.filter(x=>x.verified).length,daily:selected.filter(x=>x.type==='DAILY-REPORT').length,technical:selected.filter(x=>x.type==='TECHNICAL-REPORT').length,resolved:selected.filter(x=>['working','resolved'].includes(normalize(x))).length,ongoing:selected.filter(x=>normalize(x)==='ongoing').length,replacement:selected.filter(x=>normalize(x)==='for replacement').length,equipment:[...groups].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),trend};
}
/* Utility extracted: taAnalyticsMonthLabel */
function taAnalyticsScale(max){
 if(max<=4)return {step:1,max:Math.max(1,max)};
 const rough=max/4,power=10**Math.floor(Math.log10(rough)),ratio=rough/power,step=(ratio<=1?1:ratio<=2?2:ratio<=5?5:10)*power;
 return {step,max:Math.ceil(max/step)*step};
}
function taAnalyticsSvg(tag,attrs={},label=''){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(label)n.textContent=label;return n;}
function taAnalyticsBars(equipment){
 const chart=element('div',undefined,'ta-analytics-bars'),scale=taAnalyticsScale(Math.max(0,...equipment.map(x=>x[1]))),ticks=Array.from({length:Math.round(scale.max/scale.step)+1},(_,i)=>i*scale.step);
 if(!equipment.length){chart.append(element('p','No classified incidents in this period.','ta-analytics-empty'));return chart;}
 for(const [label,n] of equipment){const row=element('div',undefined,'ta-analytics-bar-row'),name=element('span',label,'ta-analytics-bar-label'),plot=element('div',undefined,'ta-analytics-bar-plot'),bar=element('div',undefined,'ta-analytics-bar-fill'),value=element('span',String(n),'ta-analytics-bar-value');
 for(const tick of ticks){const grid=element('i',undefined,'ta-analytics-gridline');grid.style.left=tick/scale.max*100+'%';grid.setAttribute('aria-hidden','true');plot.append(grid);}
 bar.style.width=n/scale.max*100+'%';bar.title=label+': '+n+' issue'+(n===1?'':'s');bar.tabIndex=0;bar.setAttribute('aria-label',bar.title);value.setAttribute('aria-hidden','true');bar.append(value);plot.append(bar);row.append(name,plot);chart.append(row);}
 const axis=element('div',undefined,'ta-analytics-bar-row ta-analytics-axis');axis.append(element('span'));const plot=element('div',undefined,'ta-analytics-bar-ticks');for(const tick of ticks){const t=element('span',String(tick));t.style.left=tick/scale.max*100+'%';plot.append(t);}axis.append(plot);chart.append(axis);return chart;
}
function taAnalyticsTrend(trend){
 const wrap=element('div',undefined,'ta-analytics-trend'),W=600,H=280,L=42,R=20,T=14,B=38,plotW=W-L-R,plotH=H-T-B,scale=taAnalyticsScale(Math.max(0,...trend.map(x=>x.count))),chart=taAnalyticsSvg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Monthly issue trend for the scanned reports',preserveAspectRatio:'xMidYMid meet'});
 const point=(d,i)=>[trend.length===1?L+plotW/2:L+i*plotW/Math.max(1,trend.length-1),T+(1-d.count/scale.max)*plotH];
 for(let n=0;n<=scale.max;n+=scale.step){const y=T+(1-n/scale.max)*plotH;chart.append(taAnalyticsSvg('line',{x1:L,y1:y,x2:W-R,y2:y,stroke:'#e9eef4','stroke-width':1}),taAnalyticsSvg('text',{x:L-8,y:y+4,'text-anchor':'end',fill:'#718096','font-size':11},String(n)));}
 const coords=trend.map(point);chart.append(taAnalyticsSvg('polyline',{points:coords.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#5b9bea','stroke-width':2.4,'stroke-linejoin':'round','stroke-linecap':'round'}));
 for(const [i,d] of trend.entries()){const [x,y]=coords[i],dot=taAnalyticsSvg('circle',{cx:x,cy:y,r:4.1,fill:'#5b9bea',stroke:'#fff','stroke-width':1.5,tabindex:0,'aria-label':taAnalyticsMonthLabel(d.month)+': '+d.count+' issues'});dot.append(taAnalyticsSvg('title',{},taAnalyticsMonthLabel(d.month)+': '+d.count+' issues'));chart.append(dot,taAnalyticsSvg('text',{x,y:Math.max(11,y-10),'text-anchor':'middle',fill:'#42658c','font-size':11},String(d.count)),taAnalyticsSvg('text',{x,y:H-13,'text-anchor':'middle',fill:'#718096','font-size':11},taAnalyticsMonthLabel(d.month,true)));}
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
 const dialog=element('dialog',undefined,'ta-unclassified-popup');dialog.id='taUnclassifiedTraceDialog';dialog.setAttribute('aria-labelledby','taUnclassifiedTraceTitle');
 const header=element('header',undefined,'ta-unclassified-head'),heading=element('div'),title=element('h2',(statusLabel?statusLabel+' reports':review?'Reports needing review':'Trace UNCLASSIFIED')+' ('+items.length+')');title.id='taUnclassifiedTraceTitle';heading.append(title,element('small',site+' · '+taAnalyticsPeriodLabel(year,month)));
 const close=taWorkspaceButton('×',()=>dialog.close());close.setAttribute('aria-label','Close report trace');header.append(heading,close);
 const body=element('div',undefined,'ta-unclassified-body'),search=element('input');search.type='search';search.placeholder='Search reports…';search.setAttribute('aria-label','Search matching reports');const list=element('div',undefined,'ta-unclassified-list');body.append(element('p',statusLabel?'Reports with this status in the selected period.':review?'These reports count in the report total but need readable issue or subject details.':'These reports have no saved Equipment Category. Open Edit Word to assign one.','muted'),search,list);
 function render(){list.replaceChildren();const query=taDailySearchNormalize(search.value);const matches=items.filter(x=>!query||taReportSearchFields(query,x.issue,x.date,x.location,x.status,x.r.name,x.equipment,reportTypes[x.type]||x.type));if(!matches.length){list.append(element('p','No matching reports.','muted'));return;}
 for(const x of matches){const card=element('div',undefined,'ta-w-card');card.append(element('strong',x.issue),element('small',(reportTypes[x.type]||x.type||'Report')+' · '+(x.date||'Date not recorded')+' · '+(x.location||'Location not recorded')+' · '+(x.status||'Status not recorded')),element('p',x.r.name,'ta-unclassified-filename'));if(x.reason)card.append(element('small',x.reason));const actions=element('div',undefined,'row');
 for(const [label,edit] of [['View report',false],...(/\.docx$/i.test(x.r.name)?[['Edit Word',true]]:[])])actions.append(taWorkspaceButton(label,()=>{if(owner!==taOwner()||busy||editSession||!parent.open)return;const current=library.find(r=>r.path===x.r.path&&r.handle?.id===x.r.handle?.id);if(!current){techToast('Report changed. Reopen Equipment Analytics.','error');return;}dialog.close();parent.close();if(edit)void editLibraryWord(current);else void showSavedPreview(current);}));card.append(actions);list.append(card);}}
 search.oninput=render;render();dialog.append(header,body);document.body.append(dialog);
 const closeWithParent=()=>{if(dialog.open)dialog.close();};parent.addEventListener('close',closeWithParent,{once:true});dialog.addEventListener('close',()=>{parent.removeEventListener('close',closeWithParent);dialog.remove();},{once:true});dialog.showModal();
}
function taRenderAnalytics(host,items,site){
 const dated=items.filter(x=>validDate(x.date)),current=localDate().slice(0,4),years=[...new Set([current,...dated.map(x=>x.date.slice(0,4))])].sort().reverse();
 const selector=element('div',undefined,'ta-analytics-filter'),yearLabel=element('label','Year'),yearSelect=element('select'),label=element('label','Month'),select=element('select');yearSelect.id='taAnalyticsYear';yearLabel.htmlFor=yearSelect.id;yearSelect.add(new Option('All years','All'));for(const year of years)yearSelect.add(new Option(year,year));yearSelect.value='All';select.id='taAnalyticsMonth';label.htmlFor=select.id;select.add(new Option('All','All'));for(let i=1;i<=12;i++){const m=String(i).padStart(2,'0');select.add(new Option(taAnalyticsMonthLabel(current+'-'+m).split(' ')[0],m));}select.value='All';selector.append(yearLabel,yearSelect,label,select);host.append(selector);
 const menu=$('taAnalyticsMenu'),action=$('taAnalyticsCategoryList'),back=$('taAnalyticsBack');menu.hidden=false;back.hidden=true;action.textContent='Equipment Category List';back.onclick=()=>{if(busy)return;const panel=host.querySelector('.ta-category-list');if(!panel||!panel.taCanReturn?.())return;panel.remove();for(const el of host.children)el.hidden=false;back.hidden=true;menu.hidden=false;};action.onclick=()=>{menu.open=false;if(busy||host.querySelector('.ta-category-list'))return;for(const el of host.children)el.hidden=true;taCategoryListPanel(host,site);menu.hidden=true;back.hidden=false;};
 const content=element('div',undefined,'ta-analytics-content');host.append(content);
 const note=element('p','Report-based totals match Home for the same site and period. Each Word/PDF pair counts once. The No Issue status group includes empty reports and missing or unrecognized statuses. All reports in the No Issue status group are excluded from review, unclassified tracing and equipment issue counts. Reports with other statuses still require review or classification when information is missing. No Issue includes missing and unrecognized statuses; inspect its report list to distinguish them from confirmed empty reports.','ta-analytics-note');host.append(note);
 function draw(){
 const year=yearSelect.value,month=select.value,stats=taAnalyticsStats(items,year,month);content.replaceChildren();$('taWorkspaceSubtitle').textContent=site+' · '+taAnalyticsPeriodLabel(year,month);
 const metrics=element('div',undefined,'ta-analytics-metrics'),totalCard=element('section',undefined,'ta-analytics-total');totalCard.setAttribute('aria-label','Report summary');const totalInfo=element('div',undefined,'ta-analytics-total-info');totalInfo.append(element('small','Total Issues'),element('strong',String(stats.total)));totalCard.append(totalInfo);
 const breakdown=element('div',undefined,'ta-analytics-breakdown');for(const [label,count] of [['Daily Report',stats.daily],['Technical Report',stats.technical],['Verified issues',stats.verified]]){const item=element('div',undefined,'ta-analytics-summary-item');item.append(element('small',label),element('strong',String(count)));breakdown.append(item);}totalCard.append(breakdown);metrics.append(totalCard,element('h3','Status breakdown','ta-analytics-status-heading'));
 const statusGrid=element('div',undefined,'ta-analytics-status-grid');for(const {label,count} of stats.statuses){const cls=label.toLowerCase().replace(/[^a-z]+/g,'-'),card=element('button',undefined,'ta-analytics-metric ta-status-'+cls+' ta-analytics-status-click'),head=element('div',undefined,'ta-analytics-status-label'),dot=element('span',undefined,'ta-analytics-status-dot');card.type='button';card.setAttribute('aria-haspopup','dialog');card.setAttribute('aria-label','Trace '+count+' '+label+' reports');dot.setAttribute('aria-hidden','true');head.append(dot,element('small',label));card.append(head,element('strong',String(count)));const arrow=element('span','›','ta-analytics-status-arrow');arrow.setAttribute('aria-hidden','true');card.append(arrow);card.onclick=()=>taOpenUnclassifiedTrace(taAnalyticsStatusReports(items,year,month,label),site,year,month,false,label);if(!count)card.classList.add('ta-status-zero');statusGrid.append(card);}metrics.append(statusGrid);content.append(metrics);
 const bars=element('section',undefined,'ta-analytics-panel'),line=element('section',undefined,'ta-analytics-panel');bars.append(element('h3','Most frequent equipment issues'),taAnalyticsBars(stats.equipment));
 const selected=items.filter(x=>taAnalyticsPeriodMatch(x,year,month)),unclassified=selected.filter(x=>x.equipment==='UNCLASSIFIED'&&!taAnalyticsInNoIssueGroup(x)),review=selected.filter(x=>!x.verified&&!taAnalyticsInNoIssueGroup(x));if(review.length){const trace=taWorkspaceButton('Trace reports needing review ('+review.length+')',()=>taOpenUnclassifiedTrace(review,site,year,month,true));trace.className='ta-unclassified-trigger';trace.setAttribute('aria-haspopup','dialog');content.append(trace);}
 if(unclassified.length){const trace=taWorkspaceButton('Trace UNCLASSIFIED ('+unclassified.length+')',()=>taOpenUnclassifiedTrace(unclassified,site,year,month));trace.className='ta-unclassified-trigger';trace.setAttribute('aria-haspopup','dialog');bars.append(trace);}
 line.append(element('h3',year==='All'?'Monthly report trend · up to 12 recent months':'Monthly report trend'),taAnalyticsTrend(stats.trend));content.append(bars,line);
 if(!stats.total)content.append(element('p','No dated incidents found for this period in the scanned reports.','ta-analytics-empty'));
 }
 yearSelect.onchange=select.onchange=draw;draw();
}

// Read-only analytics parser: independent of the stricter editable-template rules.
const taAnalyticsReadCache=new Map();
function taAnalyticsExtractFields(paragraphs){
 const fields={},labels=[['Mode',/^mode\s*[:：]\s*(.*)$/i],['Date of Service',/^(?:date\s+of\s+service|service\s+date|date)\s*[:：]\s*(.*)$/i],['Daily Task',/^daily\s+tasks?\s*(?:[:：]\s*(.*)|$)/i],['Issue',/^(?:issues?(?:\/s)?|problem|concern)\s*(?:[:：]\s*(.*)|$)/i],['Subject',/^subject\s*(?:[:：]\s*(.*)|$)/i],['Location',/^location\s*(?:[:：]\s*(.*)|$)/i],['Action Taken',/^actions?\s+taken\s*(?:[:：]\s*(.*)|$)/i],['Status',/^status\s*(?:[:：]\s*(.*)|$)/i],['Causes',/^causes?\s*(?:[:：]\s*(.*)|$)/i],['Remarks',/^remarks?\s*(?:[:：]\s*(.*)|$)/i],['Recommendation',/^recommendations?\s*(?:[:：]\s*(.*)|$)/i]];
 let active='';
 for(const raw of paragraphs){const line=String(raw||'').trim();if(!line)continue;
  if(/^(?:prepared\s+by|noted\s+by|approved\s+by|signature)\s*(?:[:：]|$)/i.test(line))break;
  if(/^(?:company|branch)\s*[:：]|^(?:BARRIER OPERATION REPORT|Please see the Attached Pictures|Attached Pictures|BEFORE|AFTER)$/i.test(line)){active='';continue;}
  let matched=false;for(const [field,re] of labels){const m=line.match(re);if(!m||m[0].length!==line.length)continue;active=field;const val=(m[1]||'').trim();if(val)fields[field]=[fields[field],val].filter(Boolean).join('\n');else if(!Object.hasOwn(fields,field))fields[field]='';matched=true;break;}
  if(!matched&&active)fields[active]=[fields[active],line].filter(Boolean).join('\n');
 }
 return fields;
}
async function taReadAnalyticsReport(r,owner,forWarranty=false){
 const key=JSON.stringify([owner,r.path,r.handle?.id,r.modified,...(forWarranty?['warranty']:[])]);if(taAnalyticsReadCache.has(key))return taAnalyticsReadCache.get(key);
 const f=await r.handle.getFile();if(f.size>25*1024*1024)throw Error('Document exceeds reader limit.');const zip=await JSZip.loadAsync(await f.arrayBuffer()),part=zip.file('word/document.xml');if(!part)throw Error('Word document content unavailable.');const raw=await part.async('string');if(raw.length>8000000||/<!DOCTYPE/i.test(raw))throw Error('Unsupported Word document.');const xml=xmlDoc(raw),body=xml.getElementsByTagNameNS(WORD_NS,'body')[0];if(!body)throw Error('Word body unavailable.');
 const fields=taAnalyticsExtractFields([...body.getElementsByTagNameNS(WORD_NS,'p')].map(nrWordText)),rawFields=forWarranty?{...fields}:null;
 // The established template parser takes precedence for fields it can read.
 try{for(const g of fieldGroups(xml).groups)if(g.field){const value=String(g.original||'').slice((g.prefix||'').length).trim();if(value||!Object.hasOwn(fields,g.field))fields[g.field]=value;}}catch{}
 const naming=await readReportNaming(zip),equipmentCategory=await taReadEquipmentCategory(zip);
 if(!forWarranty&&!taAnalyticsNoIssue(fields.Status)&&!Object.hasOwn(fields,'Issue')&&!Object.hasOwn(fields,'Subject')&&!naming?.subject&&!naming?.equipmentIssue)throw Error('No issue or subject field recognized.');
 const result={fields,naming,equipmentCategory,...(forWarranty?{rawFields}: {})};if(owner===taOwner()){taAnalyticsReadCache.set(key,result);if(taAnalyticsReadCache.size>1500)taAnalyticsReadCache.delete(taAnalyticsReadCache.keys().next().value);}return result;
}
/* Utility extracted: taAnalyticsIssueText */
function taAnalyticsLogicalRows(rows){
 const groups=new Map(),result=[];
 for(const r of rows){const format=fileFormat(r.name);if(!['Word','PDF'].includes(format)){result.push({r,files:[r]});continue;}
 const parent=r.path?r.path.slice(0,r.path.lastIndexOf('/')):JSON.stringify([r.site,r.year,r.month,r.category]),key=JSON.stringify([parent,stem(r.name).toLowerCase()]);
 const g=groups.get(key)||{Word:[],PDF:[]};g[format].push(r);groups.set(key,g);}
 for(const g of groups.values()){g.Word.sort((a,b)=>Number(/\.docx$/i.test(b.name))-Number(/\.docx$/i.test(a.name)));for(let i=0;i<Math.max(g.Word.length,g.PDF.length);i++){const files=[g.Word[i],g.PDF[i]].filter(Boolean);result.push({r:files[0],files});}}
 return result;
}
/* Utility extracted: taAnalyticsPeriodMatch */
/* Utility extracted: taAnalyticsPeriodLabel */
async function taAnalyticsCollect(rows,owner,valid,progress){
 const logical=taAnalyticsLogicalRows(rows),items=[];let next=0,processed=0;
 async function worker(){while(valid()&&next<logical.length){const {r,files}=logical[next++],type=savedReportType(r),word=files.find(x=>/\.docx$/i.test(x.name));let fields={},naming=null,equipmentCategory='',reason='';
 try{if(!word)reason='No DOCX copy available';else({fields,naming,equipmentCategory}=await taReadAnalyticsReport(word,owner));}catch{reason='Word details could not be read';}
 const rawStatus=taAnalyticsMeaningful(fields.Status),rawIssue=taAnalyticsMeaningful(taAnalyticsIssueText(fields,naming,type)),emptyWord=!reason&&taAnalyticsEmptyWord(fields,naming,type),noIssue=taAnalyticsNoIssue(rawStatus)||emptyWord,issue=noIssue?'':rawIssue;if(noIssue)reason='';if(!reason&&!issue&&!noIssue)reason=type==='DAILY-REPORT'?'Issue field is empty':'Subject field is empty';
 const date=filenameReportDate(r.name)||serviceDateISO(String(fields['Date of Service']||''))||'';
 items.push({r:word||r,type,date,issue:noIssue?'No Issue':issue||stem(r.name),noIssue,verified:!reason&&!noIssue,reason,location:fields.Location||naming?.location||'',status:noIssue?'No Issue':rawStatus,equipmentCategory,equipment:noIssue?'':taClassifyIncident({equipmentCategory})});
 processed++;if(valid()&&progress)progress.textContent='Reading reports… '+processed+' / '+logical.length;
 }}
 await Promise.all(Array.from({length:Math.min(3,logical.length)},worker));return items.sort((a,b)=>b.date.localeCompare(a.date)||b.r.modified-a.r.modified);
}
function taOpenPendingStatus(r,x,owner,valid){
 if(!valid()||busy||document.getElementById('taPendingStatusDialog'))return;
 const dlg=element('dialog',undefined,'preset-dialog');dlg.id='taPendingStatusDialog';dlg.setAttribute('aria-label','Edit status');
 const head=element('div',undefined,'location-header'),title=element('h2','Edit status'),close=element('button','×','location-close');close.type='button';close.setAttribute('aria-label','Close');head.append(title,close);
 const body=element('div',undefined,'preset-body'),form=element('form',undefined,'site-profile-form'),select=ndStatusSelect('Pending'),label=element('label','Status'),msg=element('p',undefined,'muted'),actions=element('div',undefined,'row'),cancel=element('button','Cancel'),save=element('button','Save status','primary');
 select.id='taPendingStatusSelect';label.htmlFor=select.id;taStatusColorDropdown(select);select.required=true;select.value='Pending';msg.setAttribute('role','status');cancel.type='button';save.type='submit';save.disabled=true;actions.append(cancel,save);form.append(element('strong',x.issue),label,select,msg,actions);body.append(form);dlg.append(head,body);document.body.append(dlg);
 let working=false;const dismiss=()=>{if(!working)dlg.close();};close.onclick=cancel.onclick=dismiss;dlg.addEventListener('cancel',e=>{e.preventDefault();dismiss();});dlg.addEventListener('close',()=>dlg.remove());dlg.addEventListener('click',e=>{if(e.target!==dlg)return;const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss();});select.onchange=()=>save.disabled=working||!ND_STATUS_OPTIONS.includes(select.value)||select.value==='Pending';dlg.showModal();
 form.onsubmit=async e=>{e.preventDefault();const status=select.value;if(working||busy||!valid()||owner!==taOwner()||!ND_STATUS_OPTIONS.includes(status)||status==='Pending')return;working=true;select.disabled=save.disabled=cancel.disabled=close.disabled=true;setBusy(true);msg.textContent='Saving status…';let committed=false;
 try{
 const before=await browserTransaction('readonly',async store=>{const word=await idbResult(store.get(r.path));if(!word||word.kind!=='file'||word.id!==r.handle.id||word.modified!==r.modified||(r.handle.cloudId&&word.cloudId!==r.handle.cloudId))throw Error('Report changed. Reopen Pending Issues.');return {word,pair:editorPairIn(await idbResult(store.index('parent').getAll(word.parent)),r)};});
 const original=new File([before.word.blob],r.name,{type:DOCX_MIME,lastModified:before.word.modified}),zip=await JSZip.loadAsync(await original.arrayBuffer());if(Object.keys(zip.files).some(n=>n.startsWith('_xmlsignatures/')))throw Error('Digitally signed reports cannot be edited.');const settings=zip.file('word/settings.xml');if(settings){const p=xmlDoc(await settings.async('string')).getElementsByTagNameNS(WORD_NS,'documentProtection')[0];if(p&&['1','true','on'].includes(p.getAttributeNS(WORD_NS,'enforcement')))throw Error('This report is protected against editing.');}
 const part=zip.file('word/document.xml');if(!part)throw Error('Document content unavailable.');const raw=await part.async('string');if(raw.length>8000000||/<!DOCTYPE/i.test(raw))throw Error('Unsupported document.');const xml=xmlDoc(raw),groups=fieldGroups(xml).groups.filter(g=>g.field==='Status');if(groups.length!==1)throw Error('A unique editable Status field could not be found.');const g=groups[0];if(String(g.original).slice((g.prefix||'').length).trim().toLowerCase()!=='pending')throw Error('Status has already changed. Reopen Pending Issues.');g.input={value:status};patchWordGroup(g);const serialized=new XMLSerializer().serializeToString(xml);assertAnchorsPreserved(xmlDoc(raw),xmlDoc(serialized));zip.file('word/document.xml',serialized);const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:DOCX_MIME}),f=new File([blob],r.name,{type:DOCX_MIME});let pdf=null;if(before.pair){msg.textContent='Updating matching PDF…';pdf=await convertWord(f);if(!await isPDF(pdf))throw Error('PDF regeneration failed. Original files retained.');}
 let archive=[];await browserTransaction('readwrite',async store=>{if(owner!==taOwner()||!valid())throw Error('Account or workspace changed.');const current=await idbResult(store.getMeta(r.path));if(!editorSameRecord(current,before.word))throw Error('Report changed on another device.');const pair=editorPairIn(await idbResult(store.index('parent').getAll(current.parent)),r);if((pair||before.pair)&&!editorSameRecord(pair,before.pair))throw Error('Matching PDF changed. Reopen Pending Issues.');archive=await taArchiveStage(store,[current,...(pair?[pair]:[])],'version');await editorWriteMoved(store,current,current.parent,current.name,f);if(pair)await editorWriteMoved(store,pair,pair.parent,pair.name,pdf);});committed=true;await taArchiveFinish(archive);await refreshLibrary();working=false;dlg.close();notice('Status updated to '+status+'.','ok');if(valid())void taWorkspaceIncidents('pending');
 }catch(err){if(committed){working=false;dlg.close();notice('Status saved, but refresh failed: '+err.message,'warning');}else msg.textContent='Could not save status: '+err.message;}finally{working=false;setBusy(false);if(dlg.open){select.disabled=cancel.disabled=close.disabled=false;save.disabled=!ND_STATUS_OPTIONS.includes(select.value)||select.value==='Pending';}}
 };
}
async function taWorkspaceIncidents(mode){
 const owner=taOwner(),site=$('taWorkspaceSite').value;if(!owner)return;if(!sites.includes(site)){techToast('Select a registered site first.','info');return;}const epoch=++taWorkspaceEpoch,host=taWorkspaceOpen(mode==='analytics'?'Equipment Analytics':'Pending Issues',mode==='analytics'?site+' · Daily and Technical Reports':site);host.append(element('p','Reading reports…'));
 const reportRows=library.filter(r=>r.site===site&&!r.pending&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(r))),rows=reportRows.filter(r=>/\.docx$/i.test(r.name)).sort((a,b)=>(filenameReportDate(b.name)||'').localeCompare(filenameReportDate(a.name)||'')||b.modified-a.modified),items=[];let skipped=0,processed=0,empty=0;
 const scan=rows.slice(0,100),valid=()=>epoch===taWorkspaceEpoch&&owner===taOwner()&&$('taWorkspaceDialog').open;
 if(mode==='analytics'){try{const all=await taAnalyticsCollect(reportRows.filter(r=>fileFormat(r.name)!=='Other'&&!taDeletePathPending(r.path)),owner,valid,host.firstElementChild);if(valid()){host.replaceChildren();taRenderAnalytics(host,all,site);}}catch(e){if(valid())host.replaceChildren(element('p','Could not display equipment analytics: '+e.message));}return;}
 const progress=host.firstElementChild;let next=0;
 async function worker(){while(valid()&&next<scan.length){const r=scan[next++];try{const type=savedReportType(r),{fields:f,naming,equipmentCategory}=mode==='analytics'?await taReadAnalyticsReport(r,owner):await taReadReportFields(r);const issue=taAnalyticsIssueText(f,naming,type);if(issue)items.push({r,type,issue,equipmentCategory,remarks:f.Remarks||'',recommendation:f.Recommendation||'',location:f.Location||naming?.location||'',status:f.Status||'',equipment:taClassifyIncident({equipmentCategory}),date:serviceDateISO(String(f['Date of Service']||''))||filenameReportDate(r.name)});else empty++;}catch{skipped++;}finally{processed++;if(valid()&&progress)progress.textContent='Reading reports… '+processed+' / '+scan.length;}}}
 await Promise.all(Array.from({length:mode==='analytics'?Math.min(3,scan.length):1},worker));
 items.sort((a,b)=>b.date.localeCompare(a.date)||b.r.modified-a.r.modified);
 if(epoch!==taWorkspaceEpoch||owner!==taOwner()||!$('taWorkspaceDialog').open)return;host.replaceChildren();if(mode!=='analytics'&&skipped)host.append(element('p',skipped+' report'+(skipped===1?' could':'s could')+' not be read.','muted'));
 const pending=items.filter(x=>/^pending$/i.test(String(x.status||'').trim()));
 if(mode!=='analytics')taFolderNoticeReadPending(site,items);

 const filter=element('div',undefined,'ta-pending-filter ta-pending-v504-filter'),search=element('input',undefined,'ta-pending-search');
 search.type='search';search.id='taPendingSearch';search.placeholder='Search pending issues…';search.setAttribute('aria-label','Search pending issues');search.autocomplete='off';
 const searchBox=element('div',undefined,'ta-pending-searchbox'),searchIcon=element('span',undefined,'ta-pending-search-icon');searchIcon.setAttribute('aria-hidden','true');searchIcon.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>';searchBox.append(searchIcon,search);
 const locationFilter=element('select');locationFilter.setAttribute('aria-label','Filter pending issues by location');locationFilter.append(new Option('All locations',''));for(const loc of [...new Set(pending.map(x=>x.location).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})))locationFilter.append(new Option(loc,loc));
 filter.append(searchBox,locationFilter);host.append(filter);
 const count=element('div',undefined,'ta-pending-v504-count');count.setAttribute('role','status');host.append(count);
 const list=element('div',undefined,'ta-pending-table-wrap ta-pending-v504');host.append(list);
 const currentReport=x=>{if(owner!==taOwner()||busy||editSession)return null;const current=library.find(r=>r.path===x.r.path&&r.handle?.id===x.r.handle?.id);if(!current)techToast('Report changed. Reopen Pending Issues and try again.','error');return current||null;};
 const openReport=(x,edit)=>{const current=currentReport(x);if(!current)return;$('taWorkspaceDialog').close();if(edit)void editLibraryWord(current);else void showSavedPreview(current);};
 const render=()=>{
  if(actionAnchor?.closest('.ta-pending-v504'))closeActionMenu();list.replaceChildren();
  const visible=pending.filter(x=>taPendingSearchMatch(x,search.value)&&(!locationFilter.value||x.location===locationFilter.value));
  count.textContent=visible.length+' pending issue'+(visible.length===1?'':'s')+(visible.length!==pending.length?' of '+pending.length:'');
  const table=element('table',undefined,'ta-pending-table ta-pending-v504-table');table.setAttribute('aria-label','Pending issues');
  const thead=element('thead'),head=element('tr');for(const name of ['Date','Location / Issue','Status','Actions']){const th=element('th',name);th.scope='col';head.append(th);}thead.append(head);const tbody=element('tbody');
  if(!visible.length){const tr=element('tr'),td=element('td',search.value.trim()||locationFilter.value?'No issues match your filters.':'No matching issues.','ta-pending-empty');td.colSpan=4;tr.append(td);tbody.append(tr);}
  for(const x of visible){
   const tr=element('tr'),date=element('td',x.date||'—','ta-pending-v504-date'),details=element('td',undefined,'ta-pending-v504-details'),statusCell=element('td'),actions=element('td',undefined,'ta-pending-v504-action');
   date.title=x.date||'';details.append(element('strong',x.issue||'—','ta-pending-v504-issue'),element('small',x.location||'—','ta-pending-v504-location'),element('small',x.date||'—','ta-pending-v504-mobile-date'));
   if(x.recommendation){const rec=element('div',undefined,'ta-pending-v504-rec');rec.append(element('span','Recommendation: '),document.createTextNode(x.recommendation));details.append(rec);}
   const status=element('span',undefined,'ta-pending-v504-status'),dot=element('span',undefined,'ta-pending-v504-dot');dot.setAttribute('aria-hidden','true');status.append(dot,element('span','Pending'));statusCell.append(status);
   const menu=moreButton('Actions for '+x.issue,()=>showActionMenu(menu,[{label:'Edit Status',run:()=>{const current=currentReport(x);if(current)taOpenPendingStatus(current,x,owner,valid);}},{label:'Edit Word',run:()=>openReport(x,true)},{label:'View report',run:()=>openReport(x,false)}]));menu.classList.add('ta-pending-v504-more');actions.append(menu);
   tr.append(date,details,statusCell,actions);tbody.append(tr);
  }
  table.append(thead,tbody);list.append(table);
 };
 search.addEventListener('input',render);locationFilter.addEventListener('change',render);render();
}
$('taWorkspaceClose').onclick=()=>$('taWorkspaceDialog').close();$('taWorkspaceDialog').addEventListener('close',()=>{if(actionAnchor?.closest('#taWorkspaceDialog'))closeActionMenu();taWorkspaceEpoch++;$('taAnalyticsMenu').open=false;$('taAnalyticsMenu').hidden=true;$('taAnalyticsBack').hidden=true;$('taAnalyticsBack').onclick=null;$('taAnalyticsCategoryList').onclick=null;});
$('taWorkspaceDialog').addEventListener('cancel',e=>{if(actionAnchor?.closest('#taWorkspaceDialog')){e.preventDefault();closeActionMenu(true);return;}if(busy)e.preventDefault();});

