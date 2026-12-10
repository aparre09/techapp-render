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
<button type="button" id="attExport">Download DTR Excel (test format)</button>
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
let previousOwner='';
function refresh(){
 const o=owner(),now=Date.now(),today=dateOf(now),site=$a('attSite'),period=$a('attPeriod');
 $a('attClock').textContent=clock(now);$a('attDate').textContent=today+' · Philippine time';
 if(previousOwner!==o){previousOwner=o;period.value=today;status('');site.replaceChildren();$a('attExportName').value=o?(localStorage.getItem(key(o)+'.name')||$a('taProfileName')?.textContent.trim()||''):'';}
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
async function exportBook(){
 const o=owner(),rows=read(o),c=cutoff($a('attPeriod').value),name=$a('attExportName').value,filename=dtrFilename(c,name);
 localStorage.setItem(key(o)+'.name',name.trim());
 await loadLibrary('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',()=>!!globalThis.JSZip);
 if(owner()!==o)throw Error('Account changed.');
 const zip=new JSZip(), ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/package/2006/relationships', off='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const data=[['Daily Time Record'],['Cut off Period: '+c.from+' – '+c.to],['Test export – provisional calculations'],[],[],['DATE','REGULAR TIME SCHEDULE','NO. OF HOURS / MINUTES','TIME IN','TIME OUT','NO. OF DAYS','OVERTIME HRS','O.T NIGHT DIFF.','NIGHT DIFF','REMARKS'],[]];
 for(const d of c.dates){const r=rows[d],v=r?.end?calc(r.start,r.end):null;data.push([d,'9:00 AM - 6:00 PM',v?v.minutes/60:'',r?clock(Date.parse(r.start)):'',r?.end?clock(Date.parse(r.end)):'',v?1:'',v?v.ot/60:'',v?v.otNight/60:'',v?v.night/60:'',r?.site||''])}
 const last=data.length,total=last+1;data.push(['TOTAL','',{f:'SUM(C8:C'+last+')'},'','',{f:'SUM(F8:F'+last+')'},{f:'SUM(G8:G'+last+')'},{f:'SUM(H8:H'+last+')'},{f:'SUM(I8:I'+last+')'}]);data.push([],['Summary'],['No. of Days','',{f:'F'+total}],['Overtime Offset Current','',{f:'G'+total}],['O.T NIGHT DIFF','',{f:'H'+total}],['NIGHT DIFF','',{f:'I'+total}]);
 const xml=data.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const r=String.fromCharCode(65+j)+(i+1);return typeof v==='number'?'<c r="'+r+'"><v>'+v+'</v></c>':v&&typeof v==='object'?'<c r="'+r+'"><f>'+esc(v.f)+'</f></c>':'<c r="'+r+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>'}).join('')+'</row>').join('');
 zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 zip.file('_rels/.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+off+'"><sheets><sheet name="DTR" sheetId="1" r:id="rId1"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>');
 zip.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
 zip.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'"><cols>'+[15,25,24,15,15,14,16,18,16,35].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+xml+'</sheetData></worksheet>');
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:mime});if(owner()!==o)throw Error('Account changed.');download(blob,filename);
}
$a('attExport').onclick=async()=>{try{$a('attExport').disabled=true;await exportBook();status('Excel test file generated.')}catch(e){status(e.message)}finally{refresh()}};
window.taAttendanceRefresh=refresh;
window.addEventListener('storage',()=>{if(!host.closest('[hidden]'))refresh()});
setInterval(()=>{if(!host.closest('[hidden]')){$a('attClock').textContent=clock(Date.now());if(owner()!==previousOwner||$a('attDate').textContent.slice(0,10)!==dateOf(Date.now()))refresh()}},1000);
refresh();
})();
