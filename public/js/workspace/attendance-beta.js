/* Attendance beta: isolated device-local records; not payroll approved. */
(() => {
'use strict';
function calc(start,end){
 const a=Date.parse(start),b=Date.parse(end),day=86400000,minute=60000;
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||b-a>day)throw Error('Invalid shift (maximum 24 hours).');
 const midnight=Math.floor((a+8*3600000)/day)*day-8*3600000;
 const overlap=(x,y)=>Math.max(0,Math.min(b,y)-Math.max(a,x))/minute;
 const lunch=overlap(midnight+12*3600000,midnight+13*3600000);
 const ot=overlap(midnight+18*3600000,midnight+2*day);
 const night=overlap(midnight-2*3600000,midnight+6*3600000)+overlap(midnight+22*3600000,midnight+30*3600000);
 const otNight=overlap(midnight+22*3600000,midnight+30*3600000);
 return {minutes:Math.floor((b-a)/minute-lunch),ot:Math.floor(ot),otNight:Math.floor(otNight),night:Math.floor(night-otNight)};
}
function cutoff(date){
 const [y,m,d]=date.split('-').map(Number), fmt=x=>x.toISOString().slice(0,10);
 const from=d<=10?new Date(Date.UTC(y,m-2,26)):d<=25?new Date(Date.UTC(y,m-1,11)):new Date(Date.UTC(y,m-1,26));
 const to=d<=10?new Date(Date.UTC(y,m-1,10)):d<=25?new Date(Date.UTC(y,m-1,25)):new Date(Date.UTC(y,m,10));
 const dates=[];for(let t=from.getTime();t<=to.getTime();t+=86400000)dates.push(fmt(new Date(t)));
 return {from:fmt(from),to:fmt(to),dates};
}
const $a=id=>document.getElementById(id), form=$a('taManualDtr');
if(!form)return;
const host=document.createElement('section');
host.id='taAttendanceBeta';
host.innerHTML=`<style>#taAttendanceBeta{padding:12px;display:grid;gap:12px}#taAttendanceBeta .att-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#taAttendanceBeta .att-grid>div{background:#f1f5f9;border-radius:10px;padding:12px;min-width:0}#taAttendanceBeta .att-grid strong{display:block;font-size:19px;overflow-wrap:anywhere}#taAttendanceBeta .att-buttons{display:grid;grid-template-columns:1fr 1fr;gap:8px}#taAttendanceBeta button{min-height:44px;white-space:normal}#taAttendanceBeta select{width:100%;min-width:0}#taAttendanceBeta .att-clock{text-align:center;font-size:28px;font-weight:700}#taAttendanceBeta .att-history{overflow:auto}#taAttendanceBeta table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:12px}#taAttendanceBeta td,#taAttendanceBeta th{padding:8px;border-bottom:1px solid #ddd;text-align:left}</style>
<p class="muted">Test mode · saved in this browser under your signed-in account. Not yet synced or payroll-approved.</p>
<div class="att-clock" id="attClock"></div><div id="attDate" style="text-align:center"></div>
<label>Duty site<select id="attSite"></select></label>
<div>Regular schedule: <strong>9:00 AM – 6:00 PM</strong></div>
<div class="att-buttons"><button type="button" id="attIn" class="primary" style="background:#16834d;color:white">Time In</button><button type="button" id="attOut" style="background:#b53b3b;color:white">Time Out</button></div>
<div class="att-grid" id="attStats"></div>
<p class="muted">Trial rules: actual elapsed minutes less overlap with 12–1 PM lunch; OT after 6 PM; night window 10 PM–6 AM; OT night is included in OT, not counted twice as regular night.</p>
<p id="attStatus" role="status" aria-live="polite"></p>
<label>View cutoff <input id="attPeriod" type="date"></label>
<div id="attRange"></div><div class="att-history"><table><thead><tr><th>Date</th><th>Site</th><th>In</th><th>Out</th><th>Hours</th><th>OT</th><th>OT night</th><th>Night</th></tr></thead><tbody id="attHistory"></tbody></table></div>
<label>Name on DTR <input id="attExportName" maxlength="100" autocomplete="name"></label>
<label>Original DTR Excel template <input id="attTemplate" type="file" accept=".xlsx"></label>
<p class="muted" id="attTemplateStatus"></p>
<label>Position <input id="attPosition" maxlength="100" value="IT STAFF"></label>
<button type="button" id="attExport">Download DTR Excel</button>
<button type="button" id="attReset">Delete today's test record</button>`;
form.before(host);form.hidden=true;
const owner=()=>{try{return taOwner()||''}catch{return ''}};
const dateOf=t=>new Date(t+8*3600000).toISOString().slice(0,10);
const clock=t=>new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(t));
const duration=n=>Math.floor(n/60)+'h '+String(n%60).padStart(2,'0')+'m';
const key=o=>'techapp.attendance.beta.v1.'+o;
function read(o){if(!o)throw Error('Sign in first.');const raw=JSON.parse(localStorage.getItem(key(o))||'{}');if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Attendance storage invalid.');return raw}
function write(o,r){if(!o||owner()!==o)throw Error('Account changed.');localStorage.setItem(key(o),JSON.stringify(r))}
function active(rows){return Object.values(rows).find(r=>r.start&&!r.end)}
const status=s=>$a('attStatus').textContent=s;
const templateKey=o=>key(o)+'.template';
function templateLabel(o){$a('attTemplateStatus').textContent=o&&localStorage.getItem(templateKey(o))?'Original layout saved on this device.':'Choose your original DTR workbook once to preserve its exact layout.';}
let previousOwner='';
function renderAttendance(){
 const o=owner(),now=Date.now(),today=dateOf(now),site=$a('attSite'),period=$a('attPeriod');
 $a('attClock').textContent=clock(now);$a('attDate').textContent=today+' · Philippine time';
 if(previousOwner!==o){previousOwner=o;period.value=today;status('');site.replaceChildren();$a('attExportName').value=o?(localStorage.getItem(key(o)+'.name')||$a('taProfileName')?.textContent.trim()||''):'';$a('attTemplate').value='';$a('attPosition').value=o?(localStorage.getItem(key(o)+'.position')||'IT STAFF'):'';templateLabel(o);}
 if(!period.value)period.value=today;
 let rows={};try{if(o)rows=read(o)}catch(e){status(e.message)}
 let options=[];try{options=sites.map(s=>[s,taSiteDisplayName(s)])}catch{}
 const selected=site.value;site.replaceChildren(new Option('Select duty site',''),...options.map(([id,label])=>new Option(label,id)));
 if(options.some(x=>x[0]===selected))site.value=selected;else if(options.some(x=>x[0]===$a('filter')?.value))site.value=$a('filter').value;
 const open=active(rows),r=open||rows[today],v=r?.end?calc(r.start,r.end):null;
 if(open){site.value=open.siteId;site.disabled=true}else site.disabled=!o;
 $a('attIn').disabled=!o||!site.value||!!open||!!rows[today];$a('attOut').disabled=!o||!open;
 $a('attReset').disabled=!o||!rows[today];$a('attExport').disabled=!o;
 const stats=$a('attStats');stats.replaceChildren();
 for(const [label,value] of [['Time In',r?clock(Date.parse(r.start)):'—'],['Time Out',r?.end?clock(Date.parse(r.end)):'—'],['Hours',v?duration(v.minutes):'—'],['Overtime',v?duration(v.ot):'—'],['OT Night Diff.',v?duration(v.otNight):'—'],['Night Diff.',v?duration(v.night):'—']]){const d=document.createElement('div'),l=document.createElement('small'),b=document.createElement('strong');l.textContent=label;b.textContent=value;d.append(l,b);stats.append(d)}
 const c=cutoff(period.value);$a('attRange').textContent=c.from+' – '+c.to;
 const body=$a('attHistory');body.replaceChildren();
 for(const d of c.dates){const x=rows[d],v=x?.end?calc(x.start,x.end):null;if(!x)continue;const tr=document.createElement('tr');for(const value of [d,x.site,x.start?clock(Date.parse(x.start)):'',x.end?clock(Date.parse(x.end)):'',v?duration(v.minutes):'',v?duration(v.ot):'',v?duration(v.otNight):'',v?duration(v.night):'']){const td=document.createElement('td');td.textContent=value;tr.append(td)}body.append(tr)}
}
// Attendance is optional to the report library; never propagate rendering failures into sign-in.
function refresh(){
 if(!host.isConnected||host.closest('[hidden]'))return;
 try{renderAttendance()}catch(e){console.error('Attendance refresh:',e);status('Attendance could not refresh: '+(e.message||e));for(const id of ['attIn','attOut','attExport','attReset']){const el=$a(id);if(el)el.disabled=true;}}
}
function punch(isIn){try{const o=owner(),rows=read(o),now=new Date(),d=dateOf(now.getTime()),site=$a('attSite'),open=active(rows);if(isIn){if(open||rows[d])throw Error('Attendance already exists.');if(!site.value||!sites.includes(site.value))throw Error('Select a duty site.');rows[d]={date:d,start:now.toISOString(),end:null,siteId:site.value,site:site.selectedOptions[0].textContent}}else{if(!open)throw Error('Time In required.');calc(open.start,now.toISOString());rows[open.date]={...open,end:now.toISOString()}}write(o,rows);refresh();status(isIn?'Time In recorded.':'Time Out recorded.')}catch(e){status(e.message)}}
$a('attIn').onclick=()=>punch(true);$a('attOut').onclick=()=>punch(false);$a('attSite').onchange=refresh;$a('attPeriod').onchange=refresh;
$a('attReset').onclick=()=>{try{const o=owner(),rows=read(o),d=dateOf(Date.now());if(!rows[d]||!confirm('Delete today’s test attendance?'))return;delete rows[d];write(o,rows);refresh();status('Test record deleted.')}catch(e){status(e.message)}};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function dtrFilename(c,name){
 const compact=d=>d.slice(5,7)+d.slice(8,10)+d.slice(0,4);
 const clean=String(name||'').trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().toUpperCase();
 if(!clean)throw Error('Enter your name for the DTR filename.');
 return 'DTR_'+compact(c.from)+'-'+compact(c.to)+'_'+clean+'.xlsx';
}
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const all=(doc,tag)=>Array.from(doc.getElementsByTagNameNS(ns,tag));
async function partDoc(zip,path){
 const part=zip.file(path);if(!part||part._data?.uncompressedSize>16*1024*1024)throw Error('Template part missing or too large: '+path);
 const raw=await part.async('string');if(raw.length>16*1024*1024||/<!DOCTYPE/i.test(raw))throw Error('Unsupported template XML.');
 const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid Excel template.');return doc;
}
const savePart=(zip,path,doc)=>zip.file(path,new XMLSerializer().serializeToString(doc));
const zipLibrary=()=>loadLibrary('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',()=>!!globalThis.JSZip);
async function parts(zip){
 const sheet=await partDoc(zip,'xl/worksheets/sheet1.xml'),book=await partDoc(zip,'xl/workbook.xml'),strings=await partDoc(zip,'xl/sharedStrings.xml'),styles=await partDoc(zip,'xl/styles.xml');
 const ss=all(strings,'si'),cells=new Map(all(sheet,'c').map(c=>[c.getAttribute('r'),c]));
 const val=ref=>{const c=cells.get(ref),v=c&&all(c,'v')[0]?.textContent;return c?.getAttribute('t')==='s'?all(ss[Number(v)],'t').map(t=>t.textContent).join(''):v||''};
 if(all(book,'sheet').length!==1||val('A1')!=='Daily Time Record'||val('A6')!=='DATE'||val('D6')!=='TIME IN'||val('E6')!=='TIME OUT'||val('A23')!=='TOTAL'||!cells.has('C34')||!cells.has('A40'))throw Error('Choose the original 15-row DTR workbook.');
 return {sheet,book,strings,styles,ss};
}
$a('attTemplate').onchange=async()=>{
 const o=owner(),file=$a('attTemplate').files[0];if(!file||!o)return;
 try{
  if(file.size>2*1024*1024)throw Error('Template must be under 2 MB.');
  await zipLibrary();const buf=await file.arrayBuffer(),zip=await JSZip.loadAsync(buf);await parts(zip);
  if(owner()!==o)throw Error('Account changed.');
  const bytes=new Uint8Array(buf);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  localStorage.setItem(templateKey(o),btoa(binary));templateLabel(o);status('Original layout saved. Old attendance is not imported.');
 }catch(e){status(e.message)}finally{$a('attTemplate').value=''}
};
function put(cell,value,formula){
 if(!cell)throw Error('Missing template cell.');
 cell.replaceChildren();cell.removeAttribute('t');const doc=cell.ownerDocument;
 if(formula){const f=doc.createElementNS(ns,'f');f.textContent=formula;cell.append(f);return}
 if(value===''||value==null)return;
 if(typeof value==='number'){const v=doc.createElementNS(ns,'v');v.textContent=String(value);cell.append(v);return}
 cell.setAttribute('t','inlineStr');const inline=doc.createElementNS(ns,'is'),t=doc.createElementNS(ns,'t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=String(value);inline.append(t);cell.append(inline);
}
async function exportBook(){
 const o=owner(),rows=read(o),c=cutoff($a('attPeriod').value),name=$a('attExportName').value.trim(),filename=dtrFilename(c,name),position=$a('attPosition').value.trim();
 const template=localStorage.getItem(templateKey(o));if(!template)throw Error('Choose your original Excel DTR template first.');
 localStorage.setItem(key(o)+'.name',name);localStorage.setItem(key(o)+'.position',position);
 await zipLibrary();const zip=await JSZip.loadAsync(template,{base64:true}),{sheet,book,strings,styles,ss}=await parts(zip);
 if(owner()!==o)throw Error('Account changed.');
 // Keep rich text formatting in retained labels, but remove the old shared-string values.
 for(const cell of all(sheet,'c'))if(cell.getAttribute('t')==='s'){
  const si=ss[Number(all(cell,'v')[0]?.textContent)];cell.replaceChildren();cell.setAttribute('t','inlineStr');const inline=sheet.createElementNS(ns,'is');if(si)for(const child of Array.from(si.children))inline.append(sheet.importNode(child,true));cell.append(inline);
 }
 strings.documentElement.replaceChildren();strings.documentElement.setAttribute('count','0');strings.documentElement.setAttribute('uniqueCount','0');
 const data=all(sheet,'sheetData')[0],oldRows=all(sheet,'row'),rowMap=new Map(oldRows.map(row=>[Number(row.getAttribute('r')),row]));
 const regular=rowMap.get(13),delta=c.dates.length-15,last=7+c.dates.length,total=last+1;
 const shiftRef=(ref,n)=>ref.replace(/([A-Z]+)(\d+)/g,(_,col,r)=>col+(Number(r)+n));
 function renumber(row,n){const old=Number(row.getAttribute('r'));row.setAttribute('r',n);for(const cell of all(row,'c'))cell.setAttribute('r',shiftRef(cell.getAttribute('r'),n-old))}
 for(let n=8;n<=22;n++)rowMap.get(n).remove();
 for(const row of oldRows){const n=Number(row.getAttribute('r'));if(n>40)row.remove();else if(n>=23)renumber(row,n+delta)}
 for(let i=0;i<c.dates.length;i++){const row=regular.cloneNode(true);renumber(row,8+i);for(const cell of all(row,'c'))put(cell,null);data.insertBefore(row,rowMap.get(23))}
 for(const merge of all(sheet,'mergeCell')){const ref=merge.getAttribute('ref');if(Number(ref.match(/\d+/)[0])>=23)merge.setAttribute('ref',shiftRef(ref,delta))}
 all(sheet,'dimension')[0]?.setAttribute('ref','A1:W'+(40+delta));
 const cells=new Map(all(sheet,'c').map(cell=>[cell.getAttribute('r'),cell]));
 const set=(ref,val,f)=>put(cells.get(ref),val,f);
 const monthDay=d=>new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
 set('A2','Cut off Period: '+monthDay(c.from)+' – '+monthDay(c.to)+', '+c.to.slice(0,4));set('B3',name.toUpperCase());set('B4',position.toUpperCase());
 const serial=d=>Date.parse(d+'T00:00:00Z')/86400000+25569;
 const time=t=>((Date.parse(t)+8*3600000)%86400000)/86400000;
 for(let i=0;i<c.dates.length;i++){
  const d=c.dates[i],n=8+i,r=rows[d],v=r?.end?calc(r.start,r.end):null;
  const vals=[serial(d),'9:00 AM - 6:00 PM',v?v.minutes/60:null,r?.start?time(r.start):null,r?.end?time(r.end):null,v?1:null,v?v.ot/60:null,v?v.otNight/60:null,v?v.night/60:null,r?.site||null];
  vals.forEach((value,j)=>set(String.fromCharCode(65+j)+n,value));
 }
 for(const col of ['C','F','G','H','I'])set(col+total,null,'SUM('+col+'8:'+col+last+')');
 const footer=(col,n)=>col+(n+delta);
 for(const [n,f] of [[26,'F'+total],[28,'G'+total],[30,footer('C',27)+'+'+footer('C',28)+'-'+footer('C',29)],[31,'H'+total],[32,'G'+total]])set(footer('C',n),null,f);
 // Do not silently transfer offset, holiday, or signature approval values to another period.
 for(const n of [27,29,33,34])set(footer('C',n),null);
 for(const n of [37,40])set(footer('A',n),'Date: __________________');
 set(footer('A',39),'Verified by: __________________');
 // Center the attendance table, headings, employee values and numeric summary cells,
 // while keeping the original fonts, fills, borders, number formats and label alignment.
 const xfs=all(styles,'cellXfs')[0],original=Array.from(xfs.children),centered=new Map();
 function center(cell){
  if(!cell)return;const id=Number(cell.getAttribute('s')||0);if(!original[id])throw Error('Invalid cell style.');
  if(!centered.has(id)){const xf=original[id].cloneNode(true);let al=all(xf,'alignment')[0];if(!al){al=styles.createElementNS(ns,'alignment');xf.insertBefore(al,Array.from(xf.children).find(x=>x.localName==='protection'||x.localName==='extLst')||null)}al.setAttribute('horizontal','center');al.setAttribute('vertical','center');xf.setAttribute('applyAlignment','1');centered.set(id,xfs.children.length);xfs.append(xf)}
  cell.setAttribute('s',centered.get(id));
 }
 for(const [ref,cell] of cells){const m=ref.match(/^([A-Z]+)(\d+)$/);if(!m)continue;const n=Number(m[2]);if((m[1].length===1&&m[1]<='J'&&n>=6&&n<=total)||['A1','A2','B3','B4'].includes(ref)||(m[1]==='C'&&n>=26+delta&&n<=34+delta))center(cell)}
 xfs.setAttribute('count',String(xfs.children.length));
 // Strip the source's embedded signature image, old cached formula chain, and document properties.
 for(const d of all(sheet,'drawing'))d.remove();
 const relPath='xl/worksheets/_rels/sheet1.xml.rels',rels=await partDoc(zip,relPath);
 for(const rel of Array.from(rels.documentElement.children))if(/\/drawing$/.test(rel.getAttribute('Type')||''))rel.remove();
 savePart(zip,relPath,rels);
 for(const p of Object.keys(zip.files))if(/^xl\/(drawings|media)\//.test(p))zip.remove(p);
 const bookRels=await partDoc(zip,'xl/_rels/workbook.xml.rels');for(const rel of Array.from(bookRels.documentElement.children))if(/\/calcChain$/.test(rel.getAttribute('Type')||''))rel.remove();savePart(zip,'xl/_rels/workbook.xml.rels',bookRels);zip.remove('xl/calcChain.xml');
 const rootRels=await partDoc(zip,'_rels/.rels');for(const rel of Array.from(rootRels.documentElement.children))if(/(core-properties|extended-properties)$/.test(rel.getAttribute('Type')||''))rel.remove();savePart(zip,'_rels/.rels',rootRels);zip.remove('docProps/core.xml');zip.remove('docProps/app.xml');
 const types=await partDoc(zip,'[Content_Types].xml');for(const node of Array.from(types.documentElement.children))if(/^\/(xl\/(drawings\/|calcChain\.xml)|docProps\/)/.test(node.getAttribute('PartName')||''))node.remove();savePart(zip,'[Content_Types].xml',types);
 for(const node of Array.from(book.documentElement.children))if(['AlternateContent','revisionPtr'].includes(node.localName))node.remove();
 all(book,'sheet')[0].setAttribute('name',filename.split('_').slice(0,2).join('_'));const cp=all(book,'calcPr')[0];if(cp){cp.setAttribute('fullCalcOnLoad','1');cp.setAttribute('forceFullCalc','1')}
 // Keep landscape page settings; restrict print area to the actual form.
 let names=all(book,'definedNames')[0];if(!names){names=book.createElementNS(ns,'definedNames');book.documentElement.insertBefore(names,cp||null)}
 for(const n of all(names,'definedName'))if(n.getAttribute('name')==='_xlnm.Print_Area')n.remove();
 const area=book.createElementNS(ns,'definedName');area.setAttribute('name','_xlnm.Print_Area');area.setAttribute('localSheetId','0');area.textContent="'"+all(book,'sheet')[0].getAttribute('name')+"'!$A$1:$J$"+(40+delta);names.append(area);
 const print=all(sheet,'printOptions')[0];if(print)print.setAttribute('horizontalCentered','1');
 savePart(zip,'xl/worksheets/sheet1.xml',sheet);savePart(zip,'xl/styles.xml',styles);savePart(zip,'xl/sharedStrings.xml',strings);savePart(zip,'xl/workbook.xml',book);
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:mime});if(owner()!==o)throw Error('Account changed.');download(blob,filename);
}
$a('attExport').onclick=async()=>{try{$a('attExport').disabled=true;await exportBook();status('Original-layout Excel generated.')}catch(e){status(e.message)}finally{refresh()}};
// Attendance is a first-class entry in Create Report, but keeps its own DTR workflow.
const reportType=$a('nrType');
if(reportType&&!Array.from(reportType.options).some(o=>o.value==='ATTENDANCE-REPORT')){
 reportType.add(new Option('Attendance Report','ATTENDANCE-REPORT'));
 reportType.addEventListener('change',e=>{
  if(reportType.value!=='ATTENDANCE-REPORT')return;
  e.stopImmediatePropagation();
  // Restore the underlying report form's valid type before leaving, preserving drafts.
  const prior=[['DAILY-REPORT','nrDaily'],['TECHNICAL-REPORT','nrTech'],['WEEKLY-MONITORING','nrWeekly'],['PMS','nrOther']].find(([,id])=>!$a(id)?.hidden)?.[0]||'DAILY-REPORT';
  reportType.value=prior;
  if(!owner()||nrFormBlocked())return;
  const site=$a('nrSite')?.value;
  showPage('attendance');
  const select=$a('attSite');
  if(!select.disabled&&Array.from(select.options).some(o=>o.value===site)){select.value=site;refresh();}
 },true);
}
window.taAttendanceRefresh=refresh;
window.addEventListener('storage',()=>{if(!host.closest('[hidden]'))refresh()});
setInterval(()=>{if(!host.closest('[hidden]')){$a('attClock').textContent=clock(Date.now());if(owner()!==previousOwner||$a('attDate').textContent.slice(0,10)!==dateOf(Date.now()))refresh()}},1000);
refresh();
})();
