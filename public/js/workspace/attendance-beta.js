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
function dtrFilename(c,name){
 const compact=d=>d.slice(5,7)+d.slice(8,10)+d.slice(0,4);
 const clean=String(name||'').trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().toUpperCase();
 if(!clean)throw Error('Enter your name for the DTR filename.');
 return 'DTR_'+compact(c.from)+'-'+compact(c.to)+'_'+clean+'.xlsx';
}

const $a=id=>document.getElementById(id),form=$a('taManualDtr');if(!form)return;
const host=document.createElement('section');host.id='taAttendanceBeta';
host.innerHTML='<style>#taAttendanceBeta{padding:14px;display:grid;gap:14px}#taAttendanceBeta .att-clock{text-align:center;font-size:32px;font-weight:700}#taAttendanceBeta .att-buttons,#taAttendanceBeta .att-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#taAttendanceBeta .att-stats>div{background:#f1f5f9;border-radius:10px;padding:12px;min-width:0}#taAttendanceBeta .att-stats strong{display:block;font-size:18px}#taAttendanceBeta button{min-height:44px}#taAttendanceBeta select{width:100%;min-width:0}#attFolderDialog{width:min(680px,94vw);max-height:85dvh;overflow:auto;padding:18px;border:0;border-radius:14px}#attFolderDialog .att-file{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px;border:1px solid #dce4ef;border-radius:10px;margin:8px 0}#attFolderDialog .att-file strong{overflow-wrap:anywhere;flex:1;min-width:140px}</style><div id="attClock" class="att-clock"></div><div id="attDate" style="text-align:center"></div><label>Duty site <select id="attSite"></select></label><div>Regular schedule: <strong>9:00 AM – 6:00 PM</strong></div><div class="att-buttons"><button type="button" id="attIn" style="background:#16834d;color:white">Time In</button><button type="button" id="attOut" style="background:#b53b3b;color:white">Time Out</button></div><div class="att-stats" id="attStats"></div><p id="attStatus" role="status" aria-live="polite"></p>';
form.before(host);form.hidden=true;
const owner=()=>{try{return taOwner()||''}catch{return ''}};
const key=o=>'techapp.attendance.beta.v1.'+o, dateOf=t=>new Date(t+8*3600000).toISOString().slice(0,10);
const clock=t=>new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(t));
const duration=n=>Math.floor(n/60)+'h '+String(n%60).padStart(2,'0')+'m';
const status=s=>$a('attStatus').textContent=s;
function read(o){if(!o)throw Error('Sign in first.');const r=JSON.parse(localStorage.getItem(key(o))||'{}');if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Attendance storage invalid.');return r}
function write(o,r){if(!o||o!==owner())throw Error('Account changed.');localStorage.setItem(key(o),JSON.stringify(r))}
const active=r=>Object.values(r).find(x=>x.start&&!x.end);
const employee=o=>localStorage.getItem(key(o)+'.name')||$a('taProfileName')?.textContent.trim()||'';
const position=o=>localStorage.getItem(key(o)+'.position')||'IT STAFF';
let pending=false,previousOwner='';
function renderAttendance(){
 const o=owner(),now=Date.now(),today=dateOf(now),site=$a('attSite');
 $a('attClock').textContent=clock(now);$a('attDate').textContent=today+' · Philippine time';
 if(o!==previousOwner){previousOwner=o;site.replaceChildren();status('')}
 const rows=o?read(o):{},opts=typeof sites!=='undefined'?sites.map(s=>[s,taSiteDisplayName(s)]):[],selected=site.value;
 site.replaceChildren(new Option('Select duty site',''),...opts.map(([id,label])=>new Option(label,id)));
 if(opts.some(x=>x[0]===selected))site.value=selected;else if(opts.some(x=>x[0]===$a('filter')?.value))site.value=$a('filter').value;
 const open=active(rows),r=open||rows[today],v=r?.end?calc(r.start,r.end):null;
 if(open)site.value=open.siteId;site.disabled=!o||!!open||pending;
 $a('attIn').disabled=!o||pending||!site.value||!!open||!!rows[today];$a('attOut').disabled=!o||pending||!open;
 const stats=$a('attStats');stats.replaceChildren();
 for(const [label,value] of [['Time In',r?clock(Date.parse(r.start)):'—'],['Time Out',r?.end?clock(Date.parse(r.end)):'—'],['Hours',v?duration(v.minutes):'—'],['Overtime',v?duration(v.ot):'—'],['OT Night Diff.',v?duration(v.otNight):'—'],['Night Diff.',v?duration(v.night):'—']]){const d=document.createElement('div'),l=document.createElement('small'),b=document.createElement('strong');l.textContent=label;b.textContent=value;d.append(l,b);stats.append(d)}
}
function refresh(){if(!host.isConnected||host.closest('[hidden]'))return;try{renderAttendance()}catch(e){console.error('Attendance:',e);status(e.message);for(const id of ['attIn','attOut'])$a(id).disabled=true}}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/package/2006/relationships',off='http://schemas.openxmlformats.org/officeDocument/2006/relationships',mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
// Layout constants transcribed from the supplied DTR workbook. No historical punches,
// employee signature image, verifier identity, or source document metadata are embedded.
const fonts=[['Arial',10,'','000000'],['Calibri',14,'b','000000'],['Arial',10,'','000000'],['Arial',9,'','000000'],['Calibri',9,'b','000000'],['Calibri',9,'','000000'],['Calibri',9,'','000000'],['Calibri',9,'b','000000'],['Arial',9,'b','000000'],['Calibri',9,'','FF0000'],['Calibri',9,'i','000000'],['Arial',9,'b','333333'],['Calibri',9,'b','000000'],['Calibri',9,'','000000'],['Calibri',9,'','000000'],['Calibri',9,'u','000000'],['Calibri',11,'','000000']];
const fills=['none','gray125','8FABDB','FFFFFF','FFFF00','00B050','F2F2F2','EDEDED','D9D9D9','FFFF00','D9D9D9'];
const borders=['','LT','T','RT','L','R','LRT','LRB','RB','LRTB','B','LRTB','LB','LTB','TB','RTB'];
const xfs=[[0,0,0,0],[0,3,0,0],[0,4,0,4],[0,5,0,0],[0,4,0,0],[0,6,0,0],[0,5,0,5],[0,5,0,4],[0,7,2,3],[0,7,2,8],[0,8,0,0],[0,4,6,12],[0,4,6,10],[0,4,6,10],[0,4,7,11],[0,5,3,0],[0,4,0,15],[0,4,0,9],[0,4,6,9],[0,11,0,0],[0,4,0,9],[0,4,5,9],[0,4,4,9],[0,4,0,0],[0,5,0,0],[0,7,0,0],[0,9,0,0],[0,6,8,8],[0,5,8,8],[164,5,8,9],[164,5,8,10],[0,6,8,7],[0,6,8,9],[0,5,8,7],[0,12,0,0],[0,13,0,0],[0,6,0,8],[0,5,0,8],[164,5,0,9],[164,5,0,10],[0,6,0,7],[0,6,0,9],[0,5,0,7],[0,5,0,10],[14,6,0,7],[14,6,9,7],[0,6,9,8],[0,5,9,8],[164,5,9,9],[164,5,9,10],[0,6,9,7],[0,6,9,9],[14,6,10,7],[0,5,9,7],[0,5,9,10],[0,6,0,0],[0,0,0,0],[0,10,0,0],[0,4,0,13],[0,2,0,14],[0,1,0,1],[0,2,0,2],[0,2,0,3],[0,16,0,4],[0,2,0,5],[0,14,0,0],[0,7,2,6],[0,2,0,7],[0,7,2,6]];
const center=new Set([8,9,11,13,14,16,18,20,23,24,27,28,29,30,31,32,33,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,60,63,65,66,68]);
function stylesXml(){
 const f=fonts.map(([name,size,flag,color])=>'<font>'+(flag?'<'+flag+'/>':'')+'<sz val="'+size+'"/><color rgb="FF'+color+'"/><name val="'+name+'"/><family val="2"/></font>').join('');
 const fl=fills.map((c,i)=>i<2?'<fill><patternFill patternType="'+c+'"/></fill>':'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join('');
 const b=borders.map(s=>'<border>'+[['left','L'],['right','R'],['top','T'],['bottom','B']].map(([tag,l])=>s.includes(l)?'<'+tag+' style="thin"><color rgb="FF000000"/></'+tag+'>':'<'+tag+'/>').join('')+'<diagonal/></border>').join('');
 const x=xfs.map(([num,font,fill,border],i)=>'<xf numFmtId="'+num+'" fontId="'+font+'" fillId="'+fill+'" borderId="'+border+'" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" horizontal="'+(center.has(i)?'center':'left')+'"'+(i===68?' wrapText="1"':'')+'/></xf>').join('');
 return '<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="hh:mm"/></numFmts><fonts count="'+fonts.length+'">'+f+'</fonts><fills count="'+fills.length+'">'+fl+'</fills><borders count="'+borders.length+'">'+b+'</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+xfs.length+'">'+x+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
const topStyles=[[60,61,61,61,61,61,61,61,61,62],[63,56,56,56,56,56,56,56,56,64],[2,65,56,3,4,4,5,5,5,6],[2,65,56,3,4,4,5,5,5,6],[7,5,5,5,5,5,5,5,5,6],[66,68,68,66,66,68,68,68,8,66],[67,67,67,67,67,67,67,67,9,67]];
const normal=[44,36,37,38,39,40,41,36,36,42];
const summaryStyles=[[11,12,13,12,12,13,14,14,14,15],[5,5,55,56,5,5,5,5,5,5],[57,56,5,5,5,5,5,5,5,5],[58,59,16,5,4,4,4,4,4,5],[17,17,18,5,5,5,5,5,5,19],[17,17,18,5,5,5,5,5,5,19],[17,17,18,5,5,5,5,5,5,19],[17,17,18,5,5,5,5,5,5,19],[17,17,20,5,5,5,5,5,5,5],[17,17,20,5,5,5,5,5,5,19],[21,17,20,3,5,5,5,5,5,19],[22,17,20,5,5,5,5,5,5,19],[4,4,23,5,5,5,5,5,5,19],[34,5,19,5,24,24,5,5,5,25],[5,5,5,5,5,5,5,5,5,26],[1,1,1,1,1,1,1,1,1,1],[35,5,19,5,24,24,5,5,5,25],[5,5,5,5,5,5,5,5,5,26]];
function sheetXml(c,rows,name,pos){
 const fmt=d=>new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
 const serial=d=>Date.parse(d+'T00:00:00Z')/86400000+25569;
 const time=t=>((Date.parse(t)+8*3600000)%86400000)/86400000;
 const t=8+c.dates.length, end=t+17, f=s=>({f:s});
 const headers=[['Daily Time Record'],['Cut off Period: '+fmt(c.from)+'- '+fmt(c.to)+', '+c.to.slice(0,4)],['Employee Name:',name.toUpperCase()],['Position:',pos.toUpperCase()],[],['DATE','REGULAR TIME SCHEDULE','NO. OF HOURS / MINUTES','TIME IN','TIME OUT','NO. OF DAYS','OVERTIME HRS ','O.T NIGHT DIFF.','','REMARKS'],['','','','','','','','','NIGHT DIFF']];
 const data=headers.map((r,i)=>[r,topStyles[i],[19.05,19.2,12.9,12.9,5.95,12.9,12.9][i]]);
 for(const d of c.dates){const r=rows[d],v=r?.end?calc(r.start,r.end):null;data.push([[serial(d),'9:00 AM - 6:00 PM',v?v.minutes/60:null,r?.start?time(r.start):null,r?.end?time(r.end):null,v?1:null,v?v.ot/60:null,v?v.otNight/60:null,v?v.night/60:null,r?.site||null],normal,12.9])}
 const sum=col=>f('SUM('+col+'8:'+col+(t-1)+')');
 const foot=[['TOTAL',null,sum('C'),null,null,sum('F'),sum('G'),sum('H'),sum('I')],[null,null,'HRS/Mins:Sec'],['*Summary'],['No. of Days:',null,f('F'+t)],['Overtime Offset Previous:',null,0],['Overtime Offset Current:',null,f('G'+t)],['Overtime Offset Used',null,0],['Overtime Offset Total:',null,f('C'+(t+4)+'+C'+(t+5)+'-C'+(t+6))],['O.T NIGHT DIFF',null,f('H'+t)],['OVERTIME HRS',null,f('G'+t)],['R. HOLIDAY',null,0],['S. HOLIDAY',null,0],[],["Employee's Signature: _______________"],['Date: __________________'],[],['Verified by: __________________'],['Date: __________________']];
 foot.forEach((r,i)=>data.push([r,summaryStyles[i],12.9]));
 const xml=data.map(([values,styles,height],i)=>'<row r="'+(i+1)+'" ht="'+height+'" customHeight="1">'+styles.map((style,j)=>{const r=String.fromCharCode(65+j)+(i+1),v=values[j],p='<c r="'+r+'" s="'+style+'"';if(v==null||v==='')return p+'/>';if(typeof v==='number')return p+'><v>'+v+'</v></c>';if(typeof v==='object')return p+'><f>'+esc(v.f)+'</f></c>';return p+' t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>'}).join('')+'</row>').join('');
 const merges=['A1:J1','A2:J2','B3:C3','B4:C4','A6:A7','B6:B7','C6:C7','D6:D7','E6:E7','F6:F7','G6:G7','H6:H7','J6:J7','C'+(t+1)+':D'+(t+1),'A'+(t+2)+':B'+(t+2),'A'+(t+3)+':B'+(t+3)];
 return '<worksheet xmlns="'+ns+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:J'+end+'"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultColWidth="12.75" defaultRowHeight="15.8"/><cols>'+[13.25,15.125,10.25,7.75,8.25,6.25,9.25,8.875,9.375,46.25].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+xml+'</sheetData><mergeCells count="'+merges.length+'">'+merges.map(m=>'<mergeCell ref="'+m+'"/>').join('')+'</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.590551181102362" right="0.590551181102362" top="0.393700787401575" bottom="0.393700787401575" header="0" footer="0"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="1"/></worksheet>';
}
async function makeBook(o,c,rows){
 const name=employee(o),filename=dtrFilename(c,name),pos=position(o);
 await loadLibrary('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',()=>!!globalThis.JSZip);
 if(owner()!==o)throw Error('Account changed.');
 const zip=new JSZip(),sheet=sheetXml(c,rows,name,pos);
 zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
 zip.file('_rels/.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+off+'"><sheets><sheet name="DTR" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">DTR!$A$1:$J$'+(25+c.dates.length)+'</definedName></definedNames><calcPr fullCalcOnLoad="1" forceFullCalc="1"/></workbook>');
 zip.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+off+'/styles" Target="styles.xml"/></Relationships>');
 zip.file('xl/styles.xml',stylesXml());zip.file('xl/worksheets/sheet1.xml',sheet);
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:mime});if(owner()!==o)throw Error('Account changed.');return {from:c.from,to:c.to,name:filename,blob};
}
async function saveCutoff(o,c,rows){
 const book=await makeBook(o,c,rows);
 await taAttendanceStorage(o,latest=>{if(owner()!==o)throw Error('Account changed.');return [...latest.filter(x=>x.from!==c.from),book]},'attendance-cutoff-v2');return book;
}
function periods(rows){return [...new Map(Object.keys(rows).map(d=>{const c=cutoff(d);return [c.from,c]})).values()].sort((a,b)=>b.from.localeCompare(a.from))}
async function punch(isIn){
 if(pending)return;let o,rows,d;
 try{o=owner();rows=read(o);const now=new Date(),today=dateOf(now.getTime()),site=$a('attSite'),open=active(rows);
 if(isIn){if(open||rows[today])throw Error('Attendance already exists.');if(!site.value||!sites.includes(site.value))throw Error('Select a duty site.');d=today;rows[d]={date:d,start:now.toISOString(),end:null,siteId:site.value,site:site.selectedOptions[0].textContent}}
 else{if(!open)throw Error('Time In required.');calc(open.start,now.toISOString());d=open.date;rows[d]={...open,end:now.toISOString()}}
 pending=true;write(o,rows);refresh();status('Attendance recorded. Creating cutoff Excel…');
 try{await saveCutoff(o,cutoff(d),rows);if(owner()===o)status((isIn?'Time In':'Time Out')+' recorded. DTR saved in Attendance Report.')}
 catch(e){if(owner()===o)status('Attendance saved; Excel not yet saved. Open Attendance Report to retry. '+e.message)}
 }catch(e){status(e.message)}finally{pending=false;refresh();paintFolder()}
}
$a('attIn').onclick=()=>void punch(true);$a('attOut').onclick=()=>void punch(false);$a('attSite').onchange=refresh;
const dialog=document.createElement('dialog');dialog.id='attFolderDialog';dialog.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><h2>Attendance Report</h2><button type="button" id="attFolderClose" aria-label="Close">×</button></div><p class="muted">Daily Time Record · Cutoff files on this device</p><p id="attFolderStatus" role="status"></p><div id="attFolderList"></div>';document.body.append(dialog);
$a('attFolderClose').onclick=()=>dialog.close();
let folderOwner='';
function openFolder(){
 const o=owner();if(!o)return;folderOwner=o;const list=$a('attFolderList');list.replaceChildren();$a('attFolderStatus').textContent='';
 try{const rows=read(o),ps=periods(rows);if(!ps.length)list.textContent='No cutoff records yet. Time In to create your first DTR.';
 for(const c of ps){const folder=document.createElement('details');folder.className='att-file';const summary=document.createElement('summary');summary.textContent=c.from+' – '+c.to;folder.append(summary);const name=document.createElement('strong');name.textContent=dtrFilename(c,employee(o));const btn=document.createElement('button');btn.type='button';btn.textContent='Download Excel';btn.onclick=async()=>{btn.disabled=true;try{if(owner()!==o)throw Error('Account changed.');const book=await saveCutoff(o,c,read(o));if(owner()!==o)throw Error('Account changed.');download(book.blob,book.name);$a('attFolderStatus').textContent='Excel downloaded.'}catch(e){$a('attFolderStatus').textContent=e.message}finally{btn.disabled=false}};const row=document.createElement('div');row.className='att-file';row.append(name,btn);folder.append(row);list.append(folder)}
 if(ps.length===1)list.firstElementChild.open=true;
 if(!dialog.open)dialog.showModal();
 }catch(e){$a('attFolderStatus').textContent=e.message;if(!dialog.open)dialog.showModal()}
}
function paintFolder(){
 try{const cards=$a('categoryCards'),o=owner();if(!cards||!o)return;
 let wrap=cards.querySelector('[data-attendance-folder]');if(!wrap){wrap=document.createElement('div');wrap.className='category-shell';wrap.dataset.attendanceFolder='true';const button=document.createElement('button');button.className='category-card';button.type='button';button.setAttribute('aria-label','Open Attendance Report files');button.setAttribute('aria-haspopup','dialog');button.append(reportTypeFolderIcon('DAILY-REPORT'));const title=document.createElement('strong');title.textContent='Attendance Report';const count=document.createElement('span');count.className='att-count';const link=document.createElement('span');link.className='category-open';link.textContent='Browse files →';button.append(title,count,link);button.onclick=openFolder;wrap.append(button);cards.append(wrap)}
 const count=wrap.querySelector('.att-count'),n=periods(read(o)).length,label=n+' cutoff'+(n===1?'':'s');if(count.textContent!==label)count.textContent=label;
 }catch(e){console.warn('Attendance folder:',e)}
}
const cards=$a('categoryCards');if(cards)new MutationObserver(()=>paintFolder()).observe(cards,{childList:true});
window.taAttendanceRefresh=()=>{refresh();paintFolder()};
window.addEventListener('storage',()=>{refresh();paintFolder();if(dialog.open&&owner()!==folderOwner){dialog.close();$a('attFolderList').replaceChildren();folderOwner=''}});
setInterval(()=>{if(dialog.open&&owner()!==folderOwner){dialog.close();$a('attFolderList').replaceChildren();folderOwner=''};if(!host.closest('[hidden]')){$a('attClock').textContent=clock(Date.now());if(owner()!==previousOwner||$a('attDate').textContent.slice(0,10)!==dateOf(Date.now()))refresh()}},1000);
refresh();paintFolder();
})();
