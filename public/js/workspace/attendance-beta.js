/* Attendance: account-scoped shared records with device-local cache. */
(() => {
'use strict';
function calc(start,end){
 const a=Date.parse(start),b=Date.parse(end),day=86400000,minute=60000;
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<a||b-a>day)throw Error('Invalid shift (maximum 24 hours).');
 const midnight=Math.floor((a+8*3600000)/day)*day-8*3600000;
 const overlap=(x,y)=>Math.max(0,Math.min(b,y)-Math.max(a,x))/minute;
 const lunch=overlap(midnight+12*3600000,midnight+13*3600000);
 // Overtime is actual work after scheduled 18:00, never early Time In.
 const ot=Math.max(0,b-Math.max(a,midnight+18*3600000))/minute;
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
host.innerHTML=`<style>
[data-page="attendance"]>.panel{padding:0;overflow:hidden;max-width:680px;margin-inline:auto}
[data-page="attendance"]>.panel>h2{display:none}
#taAttendanceBeta{display:grid;gap:14px;padding:20px;color:#172b4d;min-width:0;background:#fff}
#taAttendanceBeta .att-hero{position:relative;padding:18px 20px 22px;background:linear-gradient(145deg,#f3f7ff,#e8f0ff);border:1px solid #dbe6fb;border-radius:16px;display:grid;gap:10px;text-align:center;min-width:0}
#taAttendanceBeta .att-hero-top{position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;font-size:12px;font-weight:650;color:#52677d}
#taAttendanceBeta .att-state{border-radius:20px;padding:5px 9px;background:#e0e7ef;color:#43586b;font-size:11px;white-space:normal;overflow-wrap:anywhere;text-align:center;min-width:0}
#taAttendanceBeta .att-state[data-state="open"]{background:#d9f3e5;color:#16633c}
#taAttendanceBeta .att-state[data-state="done"]{background:#dbe8f8;color:#294f76}
#taAttendanceBeta .att-menu-wrap{display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;max-width:66%}
#taAttendanceBeta #attMore{width:36px;height:36px;min-width:36px;min-height:36px;padding:0;display:grid;place-items:center;border:1px solid #d5e0eb;border-radius:9px;background:#fff;color:#31465a}
#taAttendanceBeta #attMore svg{width:20px;height:20px}
#taAttendanceBeta #attMoreMenu{position:fixed;inset:0;margin:auto;width:min(350px,calc(100vw - 32px));max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);min-width:0;box-sizing:border-box;overflow:auto;padding:16px;background:#fff;border:1px solid #dbe5f2;border-radius:20px;box-shadow:0 18px 64px #14263a33;text-align:left;color:#172b4d}
#taAttendanceBeta #attMoreMenu[open]:not([hidden]){display:grid;gap:6px}
#taAttendanceBeta #attMoreMenu[hidden]{display:none!important}
#taAttendanceBeta #attMoreMenu::backdrop{background:#172b4d66}
#taAttendanceBeta .att-popup-head,#taAttendanceBeta .att-edit-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:5px}
#taAttendanceBeta .att-popup-head h3,#taAttendanceBeta .att-edit-head h3{margin:0;font-size:17px;color:#172b4d}
#taAttendanceBeta .att-close{width:40px;height:40px;min-width:40px;padding:0;border:1px solid #dce4ef;border-radius:11px;background:#fff;color:#31465a;font-size:22px}
#taAttendanceBeta #attMoreMenu .att-option{display:flex;align-items:center;gap:12px;min-height:56px;padding:10px 12px;text-align:left;border:1px solid #edf1f6;border-radius:12px;background:#f8faff;color:#24384d;font-weight:650;white-space:normal}
#taAttendanceBeta #attMoreMenu .att-option:hover,#taAttendanceBeta #attMoreMenu .att-option:focus-visible{background:#eaf1ff;border-color:#d6e4ff}
#taAttendanceBeta .att-option svg{width:20px;height:20px;flex:none;color:#2563eb}
#taAttendanceBeta .att-clock{font-size:clamp(34px,8vw,44px);font-weight:780;line-height:1.15;font-variant-numeric:tabular-nums;letter-spacing:-.045em}
#taAttendanceBeta .att-date{font-size:14px;color:#52677d;font-weight:600}
#taAttendanceBeta label{display:grid;gap:6px;font-size:12px;font-weight:650;min-width:0;color:#52677d}
#taAttendanceBeta select,#taAttendanceBeta input{width:100%;min-width:0;min-height:46px;box-sizing:border-box;border:1px solid #dce4ef;border-radius:11px;background:#fff;color:#172b4d;font-size:14px}
#taAttendanceBeta select:focus,#taAttendanceBeta input:focus{outline:2px solid #93b6ff;outline-offset:1px}
#taAttendanceBeta .att-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#taAttendanceBeta .att-buttons button{min-height:54px;border:0;border-radius:12px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap}
#taAttendanceBeta .att-buttons button:disabled{background:#e9eef3!important;color:#758598!important;opacity:1}
#taAttendanceBeta #attRest{grid-column:1/-1;background:#edf2f7;color:#31465a;border:1px solid #d5e0eb;min-height:44px}
#taAttendanceBeta .att-state[data-state="rest"]{background:#e8e9f4;color:#4e5077}
#taAttendanceBeta .att-buttons svg{width:18px;height:18px;flex:none}
#taAttendanceBeta #attEdit{position:fixed;inset:0;margin:auto;width:min(480px,calc(100vw - 28px));max-width:calc(100vw - 28px);max-height:calc(100dvh - 28px);height:max-content;box-sizing:border-box;overflow:auto;overscroll-behavior:contain;border:1px solid #dce6f5;border-radius:18px;padding:18px;background:#f8faff;color:#172b4d;box-shadow:0 18px 64px #14263a33}
#taAttendanceBeta #attEdit[open]:not([hidden]){display:grid;gap:13px}
#taAttendanceBeta #attEdit[hidden]{display:none!important}
#taAttendanceBeta #attEdit::backdrop{background:#172b4d66}
@media(max-width:380px){#taAttendanceBeta #attEdit{padding:12px}#taAttendanceBeta #attEdit .att-buttons{grid-template-columns:minmax(0,1fr)}}
#taAttendanceBeta #attEditSave{width:100%;min-height:46px;border:0;border-radius:11px;background:#2563eb;color:white;font-weight:700}
#taAttendanceBeta #attEditStatus,#taAttendanceBeta #attStatus{margin:0;font-size:12px;color:#52677d;overflow-wrap:anywhere}
#taAttendanceBeta #attEditStatus:empty,#taAttendanceBeta #attStatus:empty{display:none}
#attFolderDialog .att-date-filter{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:12px;color:#52677d}
#attFolderDialog .att-date-filter input{min-width:0;max-width:100%;min-height:36px}
@media(max-width:480px){#taAttendanceBeta{padding:12px;gap:10px}#taAttendanceBeta .att-hero{padding:13px}#taAttendanceBeta .att-clock{font-size:34px}}
</style>
<div class="att-hero"><div class="att-hero-top"><span>DAILY TIME RECORD</span><div class="att-menu-wrap"><span class="att-state" id="attState">Ready</span><button type="button" id="attMore" aria-label="Attendance actions" aria-expanded="false" aria-haspopup="dialog" aria-controls="attMoreMenu"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button></div></div><div id="attClock" class="att-clock"></div><div class="att-date"><span>Date: </span><time id="attDate"></time></div></div>
<dialog id="attMoreMenu" hidden aria-labelledby="attMenuTitle"><div class="att-popup-head"><h3 id="attMenuTitle">Attendance</h3><button type="button" class="att-close" id="attMoreClose" aria-label="Close attendance options">×</button></div><button class="att-option" type="button" id="attEditToggle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16 4l4 4L9 19l-5 1 1-5z"/></svg><span>Edit</span></button><button class="att-option" type="button" id="attOpenRecords" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 14h16M10 9v12"/></svg><span>Attendance Record</span></button></dialog>
<div class="att-buttons"><label>Duty site<select id="attSite"></select></label><label>Holiday<select id="attHoliday"><option value="auto">Auto · PH calendar</option><option value="none">No holiday</option><option value="regular">Regular Holiday</option><option value="special">Special Holiday</option><option value="working">Special Working Day</option></select></label></div>
<div class="att-buttons"><button type="button" id="attIn" style="background:#16834d;color:white"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3m12-9h5v18h-5"/></svg>Time In</button><button type="button" id="attOut" style="background:#b53b3b;color:white"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 7l5 5-5 5m5-5H7m2-9H4v18h5"/></svg>Time Out</button><button type="button" id="attRest"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 5h6"/></svg><span id="attRestLabel">Restday</span></button></div>
<dialog id="attEdit" hidden aria-labelledby="attEditTitle"><div class="att-edit-head"><h3 id="attEditTitle">Edit attendance</h3><button type="button" class="att-close" id="attEditClose" aria-label="Close attendance editor">×</button></div>
<label>Attendance date<input id="attEditDate" type="date" style="width:100%;min-width:0"></label>
<div class="att-buttons"><label>Duty site<select id="attEditSite"></select></label><label>Holiday<select id="attEditHoliday"><option value="auto">Auto · PH calendar</option><option value="none">No holiday</option><option value="regular">Regular Holiday</option><option value="special">Special Holiday</option><option value="working">Special Working Day</option></select></label></div>
<div class="att-buttons"><label>Time In<span style="display:grid;grid-template-columns:minmax(0,1fr) 58px;gap:4px;align-items:center"><input id="attEditStart" type="text" inputmode="text" placeholder="09:00" maxlength="5" pattern="(?:0?[1-9]|1[0-2]):[0-5][0-9]" autocomplete="off" style="width:100%;min-width:0;min-height:44px;box-sizing:border-box"><select id="attEditPeriod" aria-label="Time In AM or PM" style="min-width:0;padding-inline:4px"><option value="AM">AM</option><option value="PM">PM</option></select></span></label><label>Time Out (24-hour)<input id="attEditEnd" type="text" inputmode="text" placeholder="HH:MM" maxlength="5" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]" title="Enter 24-hour time, for example 18:30. Future Time Out is allowed in manual edits." autocomplete="off" style="width:100%;min-width:0"></label></div>
<label>Time Out date<select id="attEditNext"><option value="0">Same day</option><option value="1">Next day</option></select></label>
<button type="button" id="attEditSave" class="primary">Update</button><p id="attEditStatus" role="status"></p></dialog>
<p id="attCloudStatus" role="status" hidden style="margin:0;font-size:12px;color:#b45309"></p><p id="attStatus" role="status" aria-live="polite"></p>
`;
form.before(host);form.hidden=true;
const owner=()=>{try{return taOwner()||''}catch{return ''}};
const key=o=>'techapp.attendance.beta.v1.'+o, dateOf=t=>new Date(t+8*3600000).toISOString().slice(0,10);
function timeIn24(value,period){if(!/^(?:0?[1-9]|1[0-2]):[0-5][0-9]$/.test(value)||!['AM','PM'].includes(period))return '';const [h,m]=value.split(':').map(Number);return String(h%12+(period==='PM'?12:0)).padStart(2,'0')+':'+String(m).padStart(2,'0');}
const clock=t=>new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(t));
const militaryClock=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(t));
const duration=n=>Math.floor(n/60)+'h '+String(n%60).padStart(2,'0')+'m';
// Count completed whole hours per day; never round an incomplete hour up.
const wholeHours=n=>Math.floor(n/60);
const status=s=>$a('attStatus').textContent=s;
function read(o){if(!o)throw Error('Sign in first.');const r=JSON.parse(localStorage.getItem(key(o))||'{}');if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Attendance storage invalid.');return r}
function write(o,r){if(!o||o!==owner())throw Error('Account changed.');localStorage.setItem(key(o),JSON.stringify(r))}
const attendancePath='.fileorg-attendance-v1.json', migrationKey=o=>key(o)+'.cloud-imported-v1';
let syncTask=null,syncOwner='',syncAt=0;
const syncLabel=msg=>{const el=$a('attCloudStatus');el.textContent=msg;el.hidden=!msg.startsWith('Not synced')&&!msg.includes('conflicting old entries');};
async function sharedAttendance(o,change){
 if(!o||o!==owner())throw Error('Sign in first.');
 const local=read(o),importing=!localStorage.getItem(migrationKey(o)),library=root;
 const check=()=>{if(o!==owner()||library!==root)throw Error('Account changed.')};
 let result;
 await window.techCloudTransaction('readwrite',async store=>{
  check();const entry=await idbResult(store.get(attendancePath));check();
  let data={schema:1,rows:{},deleted:{}};
  if(entry){
   if(entry.kind!=='file'||!entry.blob||entry.blob.size>262144)throw Error('Shared attendance file is invalid.');
   data=JSON.parse(await entry.blob.text());
   if(data?.schema!==1||!data.rows||typeof data.rows!=='object'||Array.isArray(data.rows)||!data.deleted||typeof data.deleted!=='object'||Array.isArray(data.deleted))throw Error('Shared attendance format is invalid.');
  }
  const before=JSON.stringify(data),rows=data.rows,conflicts=[];
  if(importing)for(const [day,row] of Object.entries(local)){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||row?.date!==day)throw Error('Invalid local attendance date.');
   if(Object.hasOwn(rows,day)||Object.hasOwn(data.deleted,day)){if(JSON.stringify(rows[day])!==JSON.stringify(row))conflicts.push(day);continue;}
   if(!isRest(row)&&row.start&&Object.values(rows).some(r=>!isRest(r)&&r.start&&Date.parse(row.start)<(r.end?Date.parse(r.end):Infinity)&&(row.end?Date.parse(row.end):Infinity)>Date.parse(r.start))){conflicts.push(day);continue;}
   rows[day]=row;
  }
  const previous={...rows},value=change?change(rows):undefined;
  for(const day of Object.keys(previous))if(!Object.hasOwn(rows,day))data.deleted[day]=true;
  for(const day of Object.keys(rows))if(Object.hasOwn(data.deleted,day))delete data.deleted[day];
  const serialized=JSON.stringify(data);
  if(serialized!==before){
   const blob=new Blob([serialized],{type:'application/json'});
   if(blob.size>262144)throw Error('Shared attendance limit reached. No records changed.');
   check();await idbResult(store.put({path:attendancePath,parent:'',name:attendancePath,kind:'file',id:entry?.id||browserEntryId(),modified:Date.now(),blob}));
  }
  result={rows,value,conflicts};
 },false);
 check();
 if(importing){
  if(result.conflicts.length)localStorage.setItem(key(o)+'.migration-backup',JSON.stringify({rows:local,conflicts:result.conflicts}));
  localStorage.setItem(migrationKey(o),'1');
 }
 const changed=JSON.stringify(read(o))!==JSON.stringify(result.rows);
 write(o,result.rows);
 syncLabel(localStorage.getItem(key(o)+'.migration-backup')?'Synced · conflicting old entries retained in local backup':'Synced across your signed-in devices');
 if(changed){refresh();paintFolder();if(dialog.open&&folderOwner===o)renderFolder();}
 return result;
}
function syncAttendance(force=false){
 const o=owner();if(!o)return Promise.resolve();
 if(syncTask&&syncOwner===o)return syncTask;
 if(pending||(!force&&syncOwner===o&&Date.now()-syncAt<12000))return Promise.resolve();
 syncOwner=o;syncAt=Date.now();
 const task=sharedAttendance(o).catch(e=>{if(owner()===o)syncLabel('Not synced · '+e.message)}).finally(()=>{if(syncTask===task)syncTask=null});
 syncTask=task;return task;
}
const isRest=r=>r?.kind==='restday';
// National dates from Proclamations 1006 (2026), 1189, 1264 and 1427 (2027).
// Source: https://www.lawphil.net/executive/proc/proc2025/proc_1006_2025.html
// https://www.lawphil.net/executive/proc/proc2026/proc_1427_2026.html
// 2027 Eid dates await separate official proclamations; regional dates are manual.
const phHolidayCalendar=Object.freeze({
 '2026':{regular:'01-01 03-20 04-02 04-03 04-09 05-01 05-27 06-12 08-31 11-30 12-25 12-30',special:'02-17 04-04 08-21 11-01 11-02 12-08 12-24 12-31',working:'02-25'},
 '2027':{regular:'01-01 03-25 03-26 04-09 05-01 06-12 08-30 11-30 12-25 12-30',special:'02-06 03-27 08-21 11-01 11-02 12-08 12-24 12-31',working:'02-25'}
});
function calendarHoliday(date){const calendar=phHolidayCalendar[String(date).slice(0,4)],day=String(date).slice(5);return calendar?Object.keys(calendar).find(k=>calendar[k].split(' ').includes(day))||'none':'none';}
const holidayValue=value=>['regular','special','working','none'].includes(value)?value:'auto';
const holidayLabel=value=>value==='regular'?'REGULAR HOLIDAY':value==='special'?'SPECIAL HOLIDAY':value==='working'?'SPECIAL WORKING DAY':'';
const effectiveHoliday=(date,value)=>holidayValue(value)==='auto'?calendarHoliday(date):holidayValue(value);
function showHoliday(select,date,value){const mode=holidayValue(value),known=Object.hasOwn(phHolidayCalendar,String(date).slice(0,4));select.options[0].textContent='Auto · '+(known?(holidayLabel(calendarHoliday(date))||'No holiday'):'Year not loaded');select.value=mode;}
function attendanceRemarks(r,date){return [isRest(r)?'':r?.site||'',holidayLabel(effectiveHoliday(date,r?.holiday))].filter(Boolean).join(' - ')||null;}
function withHoliday(row,value){const next={...row};if(holidayValue(value)!=='auto')next.holiday=value;else delete next.holiday;return next;}
const active=r=>Object.values(r).find(x=>!isRest(x)&&!x.planned&&x.start&&!x.end);
const futureOut=(r,now)=>!!(r?.start&&r.end&&Date.parse(r.end)>now);
function checkoutTarget(rows,now){const today=dateOf(now);return active(rows)||(!isRest(rows[today])&&!rows[today]?.planned&&rows[today]?.start?rows[today]:null)||Object.values(rows).find(r=>!isRest(r)&&!r.planned&&futureOut(r,now)&&Date.parse(r.start)<=now)||null;}
function toggleRestday(rows,today,now,holiday=''){
 if(active(rows)||futureOut(checkoutTarget(rows,Date.parse(now)),Date.parse(now)))throw Error('Time Out first before marking a Restday.');
 const existing=rows[today];
 if(isRest(existing)){delete rows[today];return false;}
 if(existing)throw Error('Attendance already exists for this date.');
 rows[today]=withHoliday({date:today,kind:'restday',recordedAt:now},holiday);return true;
}
const employee=o=>localStorage.getItem(key(o)+'.name')||$a('taProfileName')?.textContent.trim()||'';
const position=o=>localStorage.getItem(key(o)+'.position')||'IT STAFF';
let pending=false,previousOwner='',lastRenderedDate='',nextStateRefresh=0;
const testKey=o=>key(o)+'.test';
function readTest(o){if(!o)throw Error('Sign in first.');const r=JSON.parse(localStorage.getItem(testKey(o))||'{}');if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Invalid test attendance.');return r}
function writeTest(o,r){if(!o||o!==owner())throw Error('Account changed.');localStorage.setItem(testKey(o),JSON.stringify(r))}
function currentRows(o){return read(o)}
function renderAttendance(){
 const o=owner(),now=Date.now(),today=dateOf(now),site=$a('attSite'),holiday=$a('attHoliday');
 if(o!==previousOwner||lastRenderedDate!==today)holiday.value='auto';
 $a('attClock').textContent=clock(now);lastRenderedDate=today;$a('attDate').dateTime=today;$a('attDate').textContent=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',weekday:'long',year:'numeric',month:'long',day:'numeric'}).format(new Date(now));
 if(o!==previousOwner){previousOwner=o;site.replaceChildren();status('');closeAttendanceMenu();closeEdit()}
 const rows=o?currentRows(o):{},opts=typeof sites!=='undefined'?sites.map(s=>[s,taSiteDisplayName(s)]):[],selected=site.value;
 site.replaceChildren(new Option('Select duty site',''),...opts.map(([id,label])=>new Option(label,id)));
 if(opts.some(x=>x[0]===selected))site.value=selected;else if(opts.some(x=>x[0]===$a('filter')?.value))site.value=$a('filter').value;
 const open=active(rows),target=checkoutTarget(rows,now),r=target||rows[today],rest=isRest(r);
 nextStateRefresh=!r?.planned&&futureOut(r,now)?Date.parse(r.end):0;
 if(r?.start&&r.date!==today){$a('attDate').dateTime=r.date;$a('attDate').textContent=new Intl.DateTimeFormat('en-PH',{timeZone:'UTC',weekday:'long',year:'numeric',month:'long',day:'numeric'}).format(new Date(r.date+'T00:00:00Z'))+' · shift start';}
 const state=$a('attState');state.dataset.state=open?'open':rest?'rest':r?.planned?'planned':r?.end?'done':'ready';state.textContent=!o?'Sign in required':open?'On duty':rest?'Restday':r?.planned?'Planned attendance':r?.end?(futureOut(r,now)?'Future Time Out entered':'Completed'):'Ready to time in';
 if(r?.siteId&&opts.some(x=>x[0]===r.siteId))site.value=r.siteId;site.disabled=!o||!!(r&&!r.planned)||pending;
 showHoliday(holiday,r?.date||today,r?r.holiday:holiday.value);holiday.disabled=!o||pending;eh.disabled=!o||pending;
 $a('attIn').disabled=!o||pending||!site.value||!!open||!!(rows[today]&&!rows[today].planned)||futureOut(target,now);$a('attOut').disabled=!o||pending||!target;$a('attOut').title=target?.end?'Update the saved Time Out to the current time':'Record Time Out';
 $a('attRest').disabled=!o||pending||!!open||futureOut(target,now)||!!(rows[today]&&!isRest(rows[today]));$a('attRestLabel').textContent=rest?'Undo Restday':'Restday';
}
const edit=$a('attEdit'),ed=$a('attEditDate'),es=$a('attEditStart'),ep=$a('attEditPeriod'),ee=$a('attEditEnd'),en=$a('attEditNext'),ei=$a('attEditSite'),eh=$a('attEditHoliday');
let editOwner='',editQueue=Promise.resolve(),editVersion=0,editBaseline=null;
const editStatus=msg=>$a('attEditStatus').textContent=msg;
const attendanceMenu=$a('attMoreMenu');
function closeAttendanceMenu(focus=false){const trigger=$a('attMore');if(attendanceMenu.open)attendanceMenu.close();attendanceMenu.hidden=true;trigger.setAttribute('aria-expanded','false');if(focus&&!trigger.disabled)trigger.focus();}
$a('attMore').onclick=()=>{if(attendanceMenu.open)return closeAttendanceMenu(true);if(!owner())return;attendanceMenu.hidden=false;attendanceMenu.showModal();$a('attMore').setAttribute('aria-expanded','true');};
$a('attMoreClose').onclick=()=>closeAttendanceMenu(true);
attendanceMenu.addEventListener('cancel',e=>{e.preventDefault();closeAttendanceMenu(true);});
attendanceMenu.addEventListener('click',e=>{if(e.target===attendanceMenu){const r=attendanceMenu.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeAttendanceMenu(true);}});
attendanceMenu.addEventListener('close',()=>{if(!attendanceMenu.open){attendanceMenu.hidden=true;$a('attMore').setAttribute('aria-expanded','false');}});
function closeEdit(){editVersion++;editOwner='';if(edit.open)edit.close();edit.hidden=true;ed.value=es.value=ee.value='';ep.value='AM';ei.replaceChildren();eh.value='auto';editStatus('')}
function loadEdit(){
 const o=owner();editVersion++;if(!o||o!==editOwner)return closeEdit();
 const r=read(o)[ed.value];$a('attEditTitle').textContent=r?'Edit attendance':'Add attendance';editBaseline=JSON.stringify(r||null);const hm=t=>new Date(Date.parse(t)+28800000).toISOString().slice(11,16);
 ei.replaceChildren(new Option('Select duty site',''),...sites.map(s=>new Option(taSiteDisplayName(s),s)));
 ei.value=r?.siteId||$a('attSite').value||'';showHoliday(eh,ed.value,r?.holiday);const startHm=r?.start?hm(r.start):'',startHour=Number(startHm.slice(0,2));es.value=startHm?String(startHour%12||12).padStart(2,'0')+startHm.slice(2):'';ep.value=startHm&&startHour>=12?'PM':'AM';ee.value=r?.end?hm(r.end):'';
 en.value=r?.end&&dateOf(Date.parse(r.end))!==ed.value?'1':'0';
 editStatus(isRest(r)?'Undo Restday before editing.':r?.planned?'Planned attendance loaded. Confirm actual times on the duty date.':r?'Saved times loaded.':'No attendance recorded.');
}
function queueEdit(){
 const o=editOwner,d=ed.value,a=timeIn24(es.value,ep.value),b=ee.value,next=Number(en.value),siteId=ei.value,site=ei.selectedOptions[0]?.textContent||'',holiday=holidayValue(eh.value),v=++editVersion;
 const current=()=>o===owner()&&o===editOwner&&v===editVersion;
 if(!o||o!==owner()||!es.value||!b){if(current())editStatus('Enter both times to update Excel.');return;}
 if(!a){if(current())editStatus('Enter Time In as HH:MM with AM or PM.');return;}
 if(!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(b)){if(current())editStatus('Enter Time Out in 24-hour format (HH:MM), for example 18:30.');return;}
 editStatus('Updating Excel…');
 editQueue=editQueue.catch(()=>{}).then(async()=>{
  if(o!==owner())return;
  if(pending){if(current())editStatus('Attendance action in progress. Use Update to retry.');return;}
  pending=true;
  try{
   const now=Date.now();
   const result=await sharedAttendance(o,rows=>{
   if(JSON.stringify(rows[d]||null)!==editBaseline)throw Error('Attendance changed on another device. Reselect the date before editing.');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d||!sites.includes(siteId))throw Error('Select a valid attendance date and duty site.');
   if(isRest(rows[d]))throw Error('Undo Restday before editing.');
   const start=new Date(d+'T'+a+':00+08:00').toISOString(),end=new Date(Date.parse(d+'T'+b+':00+08:00')+next*86400000).toISOString();
   const planned=Date.parse(start)>now;
   calc(start,end);
   for(const [day,r] of Object.entries(rows)){if(day!==d&&!isRest(r)&&r.start&&!(planned&&!r.end&&day<d)&&Date.parse(start)<(r.end?Date.parse(r.end):Infinity)&&Date.parse(end)>Date.parse(r.start))throw Error('Times overlap another attendance entry.');}
   rows[d]=withHoliday({...rows[d],date:d,start,end,siteId,site,recordedAt:new Date(now).toISOString(),manualTimeOut:true,planned},holiday);
   });const rows=result.rows;if(o===editOwner&&ed.value===d)editBaseline=JSON.stringify(rows[d]||null);refresh();
   try{const book=await saveCutoff(o,cutoff(d),rows);if(current())editStatus('Excel updated for '+d+'. '+(rows[d].planned?'Planned attendance saved in advance. Confirm actual times on the duty date. ':Date.parse(rows[d].end)>Date.now()?'Future Time Out entered manually. Confirm actual time after your shift. ':'')+book.warning)}
   catch(e){if(current())editStatus('Attendance saved; Excel update failed. Use Update to retry. '+e.message)}
  }catch(e){if(current())editStatus(e.message)}finally{pending=false;refresh();paintFolder();if(dialog.open&&folderOwner===owner())renderFolder()}
 });return editQueue;
}
function openAttendanceEditor(){closeAttendanceMenu();editOwner=owner();if(!editOwner)return;const rows=read(editOwner),today=dateOf(Date.now());let selected=checkoutTarget(rows,Date.now())?.date||today;
 edit.hidden=false;ed.removeAttribute('max');ed.value=selected;loadEdit();if(!edit.open)edit.showModal();ed.focus();
}
$a('attEditToggle').onclick=()=>openAttendanceEditor();
$a('attEditClose').onclick=()=>{closeEdit();$a('attMore').focus();};
edit.addEventListener('cancel',e=>{e.preventDefault();closeEdit();$a('attMore').focus();});
edit.addEventListener('close',()=>{if(!edit.open&&!edit.hidden)closeEdit();});
ed.onchange=loadEdit;eh.onchange=()=>{const o=editOwner,d=ed.value,value=eh.value;if(!o||o!==owner())return;const current=read(o)[d];if(!current){if(es.value&&ee.value)queueEdit();return;}void saveHoliday(o,d,value,editBaseline,true);};for(const field of [es,ep,ee,en,ei])field.addEventListener('change',queueEdit);$a('attEditSave').onclick=queueEdit;
async function saveHoliday(o,d,value,expected,fromEditor=false){
 if(!o||o!==owner()||pending)return;
 const show=msg=>{if(o!==owner())return;if(fromEditor&&editOwner===o&&ed.value===d&&!edit.hidden)editStatus(msg);else status(msg);};
 show('Updating holiday…');pending=true;refresh();
 try{
  const {rows}=await sharedAttendance(o,rows=>{const row=rows[d];if(!row||JSON.stringify(row)!==expected)throw Error('Attendance changed on another device. Reselect the date and retry.');rows[d]=withHoliday(row,holidayValue(value));});
  if(editOwner===o&&ed.value===d&&!edit.hidden){editBaseline=JSON.stringify(rows[d]);eh.value=holidayValue(rows[d].holiday);}
  try{await saveCutoff(o,cutoff(d),rows);show('Holiday updated in Excel.');}catch(e){show('Holiday saved; Excel can be regenerated. '+e.message);}
 }catch(e){show(e.message);if(fromEditor&&editOwner===o&&ed.value===d)eh.value=holidayValue(read(o)[d]?.holiday);}finally{pending=false;refresh();paintFolder();if(dialog.open&&folderOwner===o)renderFolder();}
}
$a('attHoliday').onchange=()=>{const o=owner();if(!o||pending)return;const rows=read(o),now=Date.now(),r=checkoutTarget(rows,now)||rows[dateOf(now)];if(r)void saveHoliday(o,r.date,$a('attHoliday').value,JSON.stringify(r));};
function refresh(){if(!host.isConnected||host.closest('[hidden]'))return;try{renderAttendance()}catch(e){console.error('Attendance:',e);status(e.message);for(const id of ['attIn','attOut','attRest'])$a(id).disabled=true}}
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
 const x=xfs.concat(xfs.map(x=>[165,...x.slice(1)])).map(([num,font,fill,border],i)=>'<xf numFmtId="'+num+'" fontId="'+font+'" fillId="'+fill+'" borderId="'+border+'" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" horizontal="'+(center.has(i%xfs.length)?'center':'left')+'"'+(i%xfs.length===68?' wrapText="1"':'')+'/></xf>').join('');
 return '<styleSheet xmlns="'+ns+'"><numFmts count="2"><numFmt numFmtId="164" formatCode="hh:mm"/><numFmt numFmtId="165" formatCode="[h]:mm"/></numFmts><fonts count="'+fonts.length+'">'+f+'</fonts><fills count="'+fills.length+'">'+fl+'</fills><borders count="'+borders.length+'">'+b+'</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+(2*xfs.length)+'">'+x+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
const topStyles=[[60,61,61,61,61,61,61,61,61,62],[63,56,56,56,56,56,56,56,56,64],[2,65,56,3,4,4,5,5,5,6],[2,65,56,3,4,4,5,5,5,6],[7,5,5,5,5,5,5,5,5,6],[66,68,68,66,66,68,68,68,8,66],[67,67,67,67,67,67,67,67,9,67]];
// Style 38 belongs to Time In; Time Out retains military hh:mm.
xfs[38][0]=18;
const normal=[44,36,37,38,39,40,41,36,36,42];
const summaryStyles=[[11,12,13,12,12,13,14,14,14,15],[5,5,55,56,5,5,5,5,5,5],[57,56,5,5,5,5,5,5,5,5],[58,59,16,5,4,4,4,4,4,5],[17,17,18,5,5,5,5,5,5,19],[17,17,18,5,5,5,5,5,5,19],[17,17,18,5,5,5,5,5,5,19],[17,17,18,5,5,5,5,5,5,19],[17,17,20,5,5,5,5,5,5,5],[17,17,20,5,5,5,5,5,5,19],[21,17,20,3,5,5,5,5,5,19],[22,17,20,5,5,5,5,5,5,19],[4,4,23,5,5,5,5,5,5,19],[34,5,19,5,24,24,5,5,5,25],[5,5,5,5,5,5,5,5,5,26],[1,1,1,1,1,1,1,1,1,1],[35,5,19,5,24,24,5,5,5,25],[5,5,5,5,5,5,5,5,5,26]];
function sheetXml(c,rows,name,pos,signature=false,testing=false){
 const fmt=d=>new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
 const serial=d=>Date.parse(d+'T00:00:00Z')/86400000+25569;
 const time=t=>((Date.parse(t)+8*3600000)%86400000)/86400000;
 const t=8+c.dates.length, end=t+17, f=(formula,value)=>({f:formula,value});
 const totals={C:0,F:0,G:0,H:0,I:0};
 const headers=[[testing?'Daily Time Record — TEST / NOT FOR SUBMISSION':'Daily Time Record'],['Cut off Period: '+fmt(c.from)+'- '+fmt(c.to)+', '+c.to.slice(0,4)],['Employee Name:',name.toUpperCase()],['Position:',pos.toUpperCase()],[],['DATE','REGULAR TIME SCHEDULE','NO. OF HOURS / MINUTES','TIME IN','TIME OUT','NO. OF DAYS','OVERTIME HRS ','O.T NIGHT DIFF.','','REMARKS'],['','','','','','','','','NIGHT DIFF']];
 const data=headers.map((r,i)=>[r,topStyles[i],[19.05,19.2,12.9,12.9,5.95,12.9,12.9][i]]);
 for(const d of c.dates){const r=rows[d],rest=isRest(r),v=!rest&&r?.end?calc(r.start,r.end):null;if(v){totals.C+=wholeHours(v.minutes);totals.F+=1;totals.G+=wholeHours(v.ot);totals.H+=v.otNight/1440;totals.I+=v.night/1440;}data.push([[serial(d),rest?null:'9:00 AM - 6:00 PM',rest?'Restday':v?wholeHours(v.minutes):null,!rest&&r?.start?time(r.start):null,!rest&&r?.end?time(r.end):null,v?1:null,v?wholeHours(v.ot):null,v?v.otNight/1440:null,v?v.night/1440:null,attendanceRemarks(r,d)],normal,12.9])}
 const sum=col=>f('SUM('+col+'8:'+col+(t-1)+')',totals[col]);
 const foot=[['TOTAL',null,sum('C'),null,null,sum('F'),sum('G'),sum('H'),sum('I')],[null,null,'Whole hours'],['*Summary'],['No. of Days:',null,f('F'+t,totals.F)],['Overtime Offset Previous:',null,0],['Overtime Offset Current:',null,0],['Overtime Offset Used',null,0],['Overtime Offset Total:',null,f('C'+(t+4)+'+C'+(t+5)+'-C'+(t+6),0)],['O.T NIGHT DIFF',null,f('H'+t,totals.H)],['OVERTIME HRS',null,f('G'+t,totals.G)],['R. HOLIDAY',null,0],['S. HOLIDAY',null,0],[],["Employee's Signature:"],['Date: '+c.to.slice(5,7)+'/'+c.to.slice(8,10)+'/'+c.to.slice(0,4)],[],['Verified by: __________________'],['Date: __________________']];
 foot.forEach((r,i)=>data.push([r,summaryStyles[i],i===13?34:12.9]));
 const xml=data.map(([values,styles,height],i)=>'<row r="'+(i+1)+'" ht="'+height+'" customHeight="1">'+styles.map((style,j)=>{const r=String.fromCharCode(65+j)+(i+1),v=values[j],durationCell=(i+1>=8&&i+1<=t&&[7,8].includes(j))||(j===2&&i+1===t+8),p='<c r="'+r+'" s="'+(durationCell?style+xfs.length:style)+'"';if(v==null||v==='')return p+'/>';if(typeof v==='number')return p+'><v>'+v+'</v></c>';if(typeof v==='object')return p+'><f>'+esc(v.f)+'</f><v>'+Number(v.value.toFixed(10))+'</v></c>';return p+' t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>'}).join('')+'</row>').join('');
 const merges=['A1:J1','A2:J2','B3:C3','B4:C4','A6:A7','B6:B7','C6:C7','D6:D7','E6:E7','F6:F7','G6:G7','H6:H7','J6:J7','C'+(t+1)+':D'+(t+1),'A'+(t+2)+':B'+(t+2),'A'+(t+3)+':B'+(t+3),'A'+(t+13)+':B'+(t+13),'C'+(t+13)+':E'+(t+13),'A'+(t+14)+':C'+(t+14)];
 return '<worksheet xmlns="'+ns+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:J'+end+'"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultColWidth="12.75" defaultRowHeight="15.8"/><cols>'+[13.25,15.125,10.25,7.75,8.25,6.25,9.25,8.875,9.375,46.25].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+xml+'</sheetData><mergeCells count="'+merges.length+'">'+merges.map(m=>'<mergeCell ref="'+m+'"/>').join('')+'</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.590551181102362" right="0.590551181102362" top="0.393700787401575" bottom="0.393700787401575" header="0" footer="0"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="1"/>'+(signature?'<drawing xmlns:r="'+off+'" r:id="rId1"/>':'')+'</worksheet>';
}
async function savedEmployeeSignature(o){
 const library=root;if(!library||owner()!==o)throw Error('Account changed or library unavailable.');
 try{
  const file=await (await library.getFileHandle(SIG_FILE)).getFile();
  if(owner()!==o||root!==library)throw Error('Account changed.');
  const result=await sigImage(file);
  if(owner()!==o||root!==library)throw Error('Account changed.');
  return {image:result,warning:''};
 }catch(e){
  if(owner()!==o||root!==library)throw Error('Account changed.');
  return {image:null,warning:e.name==='NotFoundError'?'No saved employee signature. Save one in Create Report.':'Employee signature could not be loaded: '+e.message};
 }
}
function signatureDrawing(c,image){
 const row=8+c.dates.length+12;
 const scale=Math.min(150/image.width,38/image.height),cx=Math.max(1,Math.round(image.width*scale*9525)),cy=Math.max(1,Math.round(image.height*scale*9525));
 const xdr='http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',a='http://schemas.openxmlformats.org/drawingml/2006/main';
 return '<xdr:wsDr xmlns:xdr="'+xdr+'" xmlns:a="'+a+'" xmlns:r="'+off+'"><xdr:oneCellAnchor><xdr:from><xdr:col>2</xdr:col><xdr:colOff>19050</xdr:colOff><xdr:row>'+row+'</xdr:row><xdr:rowOff>19050</xdr:rowOff></xdr:from><xdr:ext cx="'+cx+'" cy="'+cy+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Employee Signature"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>';
}
async function makeBook(o,c,rows,testing=false){
 const name=employee(o),filename=dtrFilename(c,name),pos=position(o);
 await loadLibrary('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',()=>!!globalThis.JSZip);
 if(owner()!==o)throw Error('Account changed.');
 const {image,warning}=await savedEmployeeSignature(o);
 const zip=new JSZip(),sheet=sheetXml(c,rows,name,pos,!!image,testing);
 zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+(image?'<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>':'')+'</Types>');
 zip.file('_rels/.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+off+'"><sheets><sheet name="DTR" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">DTR!$A$1:$J$'+(25+c.dates.length)+'</definedName></definedNames><calcPr fullCalcOnLoad="1" forceFullCalc="1"/></workbook>');
 zip.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+off+'/styles" Target="styles.xml"/></Relationships>');
 zip.file('xl/styles.xml',stylesXml());zip.file('xl/worksheets/sheet1.xml',sheet);
 if(image){
  zip.file('xl/media/employee-signature.png',await image.blob.arrayBuffer());
  zip.file('xl/drawings/drawing1.xml',signatureDrawing(c,image));
  zip.file('xl/worksheets/_rels/sheet1.xml.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/drawing" Target="../drawings/drawing1.xml"/></Relationships>');
  zip.file('xl/drawings/_rels/drawing1.xml.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+off+'/image" Target="../media/employee-signature.png"/></Relationships>');
 }
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:mime});if(owner()!==o)throw Error('Account changed.');return {from:c.from,to:c.to,name:filename,blob,warning};
}
async function saveCutoff(o,c,rows,testing=false){
 const book=await makeBook(o,c,rows,testing);if(testing)book.name=book.name.replace(/\.xlsx$/i,'_TEST.xlsx');book.modified=Date.now();
 await taAttendanceStorage(o,latest=>{if(owner()!==o)throw Error('Account changed.');return [...latest.filter(x=>x.from!==c.from),book]},testing?'attendance-test-cutoff-v1':'attendance-cutoff-v2');return book;
}
function periods(rows){return [...new Map(Object.keys(rows).map(d=>{const c=cutoff(d);return [c.from,c]})).values()].sort((a,b)=>b.from.localeCompare(a.from))}
async function punch(isIn){
 if(pending)return;let o='';
 pending=true;refresh();
 try{
  o=owner();const now=new Date(),today=dateOf(now.getTime()),site=$a('attSite'),siteId=site.value,siteLabel=site.selectedOptions[0]?.textContent||'';
  const local=read(o),target=isIn?null:checkoutTarget(local,now.getTime()),priorPlan=isIn&&local[today]?.planned?local[today]:null;
  if(priorPlan&&!confirm('Replace planned attendance with actual Time In? The planned Time Out will be cleared.'))return;
  if(!isIn&&target?.end&&!confirm('Replace the saved Time Out with the current time?'))return;
  const {rows,value:d}=await sharedAttendance(o,rows=>{
   const open=active(rows);
   if(isIn){if(open||(rows[today]&&!rows[today].planned)||futureOut(checkoutTarget(rows,now.getTime()),now.getTime()))throw Error('Attendance already exists on a signed-in device.');if(JSON.stringify(rows[today]||null)!==JSON.stringify(priorPlan||null))throw Error('Attendance changed on another device. Refresh and retry.');if(!sites.includes(siteId))throw Error('Select a duty site.');rows[today]=withHoliday({date:today,start:now.toISOString(),end:null,siteId,site:siteLabel},$a('attHoliday').value);return today;}
   const current=checkoutTarget(rows,now.getTime());if(!current)throw Error('Time In required.');
   if(!target||JSON.stringify(current)!==JSON.stringify(target))throw Error('Attendance changed on another device. Refresh and retry Time Out.');
   calc(current.start,now.toISOString());
   for(const [date,r] of Object.entries(rows)){if(date!==current.date&&!isRest(r)&&r.start&&Date.parse(current.start)<(r.end?Date.parse(r.end):Infinity)&&now.getTime()>Date.parse(r.start))throw Error('Times overlap another attendance entry.');}
   rows[current.date]={...current,end:now.toISOString(),manualTimeOut:false};return current.date;
  });
  refresh();if(editOwner===o&&ed.value===d&&!edit.hidden)loadEdit();status('Attendance synced. Updating cutoff Excel…');
  try{const book=await saveCutoff(o,cutoff(d),rows);if(owner()===o)status((isIn?'Time In':'Time Out')+' synced. DTR saved in Attendance Report.'+(book.warning?' '+book.warning:''))}
  catch(e){if(owner()===o)status('Attendance synced; Excel can be regenerated in Attendance Report. '+e.message)}
 }catch(e){if(o===owner())status(e.message)}finally{pending=false;refresh();paintFolder();void syncAttendance(true)}
}
async function markRestday(){
 if(pending)return;let o='';pending=true;refresh();
 try{
  o=owner();const now=new Date(),today=dateOf(now.getTime()),existing=read(o)[today];
  if(isRest(existing)&&!confirm('Undo the Restday for '+today+'?'))return;
  const {rows,value:marked}=await sharedAttendance(o,rows=>{
   if(JSON.stringify(rows[today]||null)!==JSON.stringify(existing||null))throw Error('Attendance changed on another device. Refresh and retry.');
   return toggleRestday(rows,today,now.toISOString(),$a('attHoliday').value);
  }),c=cutoff(today);
  refresh();status('Attendance synced. Updating cutoff Excel…');
  try{
   if(c.dates.some(d=>rows[d]))await saveCutoff(o,c,rows);
   else await taAttendanceStorage(o,latest=>latest.filter(x=>x.from!==c.from),'attendance-cutoff-v2');
   if(owner()===o)status(marked?'Restday synced in Number of Hours / Minutes.':'Restday removed on your devices.');
  }catch(e){if(owner()===o)status('Attendance synced. Excel can be regenerated. '+e.message)}
 }catch(e){if(o===owner())status(e.message)}finally{pending=false;refresh();paintFolder();if(dialog.open&&folderOwner===owner())renderFolder();void syncAttendance(true)}
}
$a('attRest').onclick=()=>void markRestday();
$a('attIn').onclick=()=>void punch(true);$a('attOut').onclick=()=>void punch(false);$a('attSite').onchange=refresh;

const dialog=document.createElement('dialog');dialog.id='attFolderDialog';dialog.setAttribute('aria-labelledby','attFolderTitle');
dialog.innerHTML='<style>#attFolderDialog{box-sizing:border-box;width:min(1280px,calc(100vw - 32px));height:min(830px,calc(100dvh - 28px));max-width:calc(100vw - 32px);max-height:calc(100dvh - 28px);padding:0;border:1px solid #d5e0ed;border-radius:20px;color:#24384d;background:#fff;overflow:hidden}#attFolderDialog[open]{display:flex;flex-direction:column}#attFolderDialog::backdrop{background:#14263a99}#attFolderDialog .att-head{background:linear-gradient(110deg,#fff,#cce1fb);display:flex;align-items:center;gap:14px;padding:20px 24px;border-bottom:1px solid #cbd9e7;flex:none}#attFolderDialog .att-head svg{width:44px;height:44px}#attFolderDialog h2{margin:3px 0 0;font-size:23px}#attFolderDialog .att-head-copy{flex:1;min-width:0}#attFolderDialog .att-toolbar{background:#f5f7fb;padding:12px 24px;display:grid;gap:10px;border-bottom:1px solid #dce3ec}#attFolderDialog .att-search{width:100%;box-sizing:border-box;border:1px solid #d4dce6;border-radius:10px;padding:13px;background:#fff}#attFolderDialog .att-controls{display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap}#attFolderDialog .att-controls select{width:auto;max-width:100%}#attFolderDialog .att-excel{display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:9px;background:#20364e;color:white;font-weight:600}#attFolderDialog .att-excel svg{width:18px;height:22px}#attFolderDialog .att-body{display:grid;grid-template-columns:230px minmax(0,1fr);flex:1;min-height:0}#attFolderDialog .att-tree{background:#f5f7fb;border-right:1px solid #dbe3ed;padding:15px 10px;overflow:auto}#attFolderDialog .att-tree-label{font-size:11px;letter-spacing:.08em;margin:4px 6px 14px;color:#617589}#attFolderDialog .att-tree button{width:100%;text-align:left;white-space:normal;background:transparent;border:1px solid transparent;padding:8px;border-radius:6px;color:#2e435b;font-size:13px}#attFolderDialog .att-tree button[aria-current=true]{background:#dce8f6;border-color:#c7d7e9;font-weight:650}#attFolderDialog .att-tree .att-child{padding-left:23px}#attFolderDialog .att-table-wrap{overflow:auto;min-width:0}#attFolderDialog table{width:100%;border-collapse:collapse;text-align:left;font-size:13px}#attFolderDialog th{background:#eaf0f6;color:#53697e;padding:14px 16px;font-size:11px;text-transform:uppercase;white-space:nowrap}#attFolderDialog td{padding:17px 16px;border-bottom:1px solid #e2e8ef;vertical-align:middle}#attFolderDialog tbody tr:nth-child(even){background:#f4f7fa}#attFolderDialog .att-name{display:flex;align-items:center;gap:12px;min-width:0}#attFolderDialog .att-name svg{width:25px;height:31px;flex:none}#attFolderDialog .att-name button{border:0;background:transparent;padding:0;min-width:0;text-align:left;white-space:normal;overflow-wrap:anywhere;text-decoration:underline;color:#2d4968;font-weight:600}#attFolderDialog details summary{cursor:pointer;list-style:none;text-align:center;border:1px solid #dce3ec;background:white;border-radius:9px;padding:7px 12px;font-size:18px}#attFolderDialog details summary::-webkit-details-marker{display:none}#attFolderDialog .att-menu{display:grid;gap:4px;margin-top:5px}#attFolderDialog .att-menu button{white-space:nowrap;padding:6px 10px}#attFolderDialog .att-footer{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#f7f9fc;padding:12px 24px;border-top:1px solid #e0e7ef;flex:none}#attFolderDialog .att-footer p{margin:0;font-size:12px;color:#52677d}#attFolderDialog .att-empty{padding:24px;text-align:center;color:#52677d}#attFolderDialog .att-test-tag{font-size:11px;color:#96620d;display:block;font-weight:600}@media(max-width:700px){#attFolderDialog{width:calc(100vw - 12px);max-width:calc(100vw - 12px);height:calc(100dvh - 20px);max-height:calc(100dvh - 20px);border-radius:14px}#attFolderDialog .att-head,#attFolderDialog .att-toolbar,#attFolderDialog .att-footer{padding:10px}#attFolderDialog h2{font-size:18px}#attFolderDialog .att-head svg{width:32px;height:32px}#attFolderDialog .att-body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}#attFolderDialog .att-tree{display:flex;gap:4px;border-right:0;border-bottom:1px solid #dbe3ed;padding:6px;overflow:auto}#attFolderDialog .att-tree-label{display:none}#attFolderDialog .att-tree button{width:auto;flex:none;padding:6px 10px}#attFolderDialog th,#attFolderDialog td{padding:10px 8px}#attFolderDialog .att-format,#attFolderDialog .att-updated{display:none}#attFolderDialog .att-name{gap:5px}#attFolderDialog .att-name svg{width:18px;height:24px}#attFolderDialog .att-name button{font-size:12px}#attFolderDialog .att-date-cell{font-size:11px}#attFolderDialog .att-menu button{font-size:11px}}</style><header class="att-head"><span id="attFolderIcon"></span><div class="att-head-copy"><small>Workspace › Attendance</small><h2 id="attFolderTitle">Attendance Report</h2></div><button type="button" id="attFolderBack">← Back</button><button type="button" id="attFolderClose" aria-label="Close">×</button></header><div class="att-toolbar"><input class="att-search" id="attFolderSearch" type="search" placeholder="Search Excel files or folders…" aria-label="Search Excel files or folders"><div class="att-date-filter"><label for="attFolderDate">Attendance date</label><input type="date" id="attFolderDate"><button type="button" id="attDateClear">All dates</button></div><div class="att-controls"><select id="attFolderSort" aria-label="Sort files"><option value="newest">Newest report first</option><option value="oldest">Oldest report first</option><option value="name">Name A–Z</option></select><span class="att-excel" id="attExcelTab">Excel</span></div></div><div class="att-body"><aside class="att-tree" id="attTree" aria-label="Folders"></aside><div class="att-table-wrap"><table><thead><tr><th>File name</th><th class="att-format">Format</th><th>Cutoff date</th><th class="att-updated">Updated</th><th>Actions</th></tr></thead><tbody id="attFolderList"></tbody></table><div class="att-empty" id="attEmpty" hidden></div></div></div><footer class="att-footer"><p id="attFolderStatus" role="status">Excel is generated from shared attendance records.</p><button type="button" class="primary" id="attFolderBottom">Close</button></footer>';
document.body.append(dialog);$a('attFolderIcon').append(reportTypeFolderIcon('WEEKLY-MONITORING'));$a('attExcelTab').prepend(documentGlyph('Excel'));
let folderOwner='',folderScope='real',folderBusy=false,actionTarget=null;
const removedKey=o=>key(o)+'.removed-cutoffs';
function removedCutoffs(o){return JSON.parse(localStorage.getItem(removedKey(o))||'{}')}
function cutoffSnapshot(c,rows){return JSON.stringify(c.dates.map(d=>rows[d]||null))}
function visiblePeriods(o,rows){const removed=removedCutoffs(o);return periods(rows).filter(c=>removed[c.from]!==cutoffSnapshot(c,rows))}
const actionsPopup=document.createElement('dialog');
actionsPopup.id='attActionsPopup';actionsPopup.setAttribute('aria-labelledby','attActionsTitle');
actionsPopup.innerHTML=`<style>
#attActionsPopup{box-sizing:border-box;width:min(380px,calc(100vw - 32px));max-width:calc(100vw - 32px);padding:20px;border:1px solid #d5e0ed;border-radius:16px;background:white;color:#24384d;box-shadow:0 16px 48px #14263a33}
#attActionsPopup::backdrop{background:#14263a66}
#attActionsPopup h3{margin:0;font-size:18px}#attActionsPopup p{overflow-wrap:anywhere;margin:9px 0 14px;font-size:13px}
#attActionsPopup .att-popup-buttons{display:grid;gap:8px}
#attActionsPopup [hidden]{display:none!important}
#attActionsPopup button{min-height:44px;text-align:left;padding:10px 14px;border:1px solid #dce3ec;border-radius:9px;background:#f7f9fc;color:#24384d;font-weight:600}
#attActionsPopup .att-danger{color:#b42318;background:#fff1f0;border-color:#f3c6c3}
#attActionsPopup .att-popup-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
#attActionsPopup .att-popup-head button{min-height:36px;padding:4px 12px}
#attFolderDialog .file-actions{display:flex;justify-content:center;align-items:center}
</style><div class="att-popup-head"><h3 id="attActionsTitle">Delete report?</h3><button type="button" id="attActionsClose" aria-label="Close file actions">×</button></div><p id="attActionsName"></p><div id="attDeleteConfirm"><p>Delete this Excel report from Attendance Report? Your original time-in and time-out records will be kept. Updating this cutoff will recreate the report.</p><div class="att-popup-buttons"><button type="button" id="attDeleteApply" class="att-danger">Delete report</button><button type="button" id="attDeleteCancel">Cancel</button></div></div>`;
document.body.append(actionsPopup);
function closeActions(){if(actionAnchor&&dialog.contains(actionAnchor))closeActionMenu();if(actionsPopup.open)actionsPopup.close();actionTarget=null}
function openDeleteConfirmation(o,e,trigger){if(folderBusy||pending||owner()!==o||folderOwner!==o||!dialog.open)return;actionTarget={o,e,trigger,snapshot:cutoffSnapshot(e.c,e.testing?readTest(o):read(o))};$a('attActionsName').textContent=e.name;actionsPopup.showModal()}
function openActions(o,e,trigger){if(folderBusy||pending||owner()!==o||folderOwner!==o||!dialog.open)return;showActionMenu(trigger,[{label:'Preview',run:()=>void fileAction(o,e,true,trigger)},{label:'Download Excel',run:()=>void fileAction(o,e,false,trigger)},{label:'Delete',danger:true,run:()=>openDeleteConfirmation(o,e,trigger)}])}
actionsPopup.addEventListener('close',()=>{if(!actionsPopup.open)actionTarget=null});
$a('attActionsClose').onclick=$a('attDeleteCancel').onclick=closeActions;
$a('attDeleteApply').onclick=async()=>{
 const target=actionTarget;if(!target||folderBusy||pending)return;
 const {o,e,snapshot}=target;if(owner()!==o||folderOwner!==o||e.testing)return;
 folderBusy=true;closeActions();
 try{
  if(cutoffSnapshot(e.c,read(o))!==snapshot)throw Error('Attendance changed. Open the file actions again.');
  await taAttendanceStorage(o,latest=>latest.filter(x=>x.from!==e.c.from),'attendance-cutoff-v2');
  if(owner()!==o)throw Error('Account changed.');
  if(cutoffSnapshot(e.c,read(o))!==snapshot)throw Error('Attendance changed; the report remains available.');
  localStorage.setItem(removedKey(o),JSON.stringify({...removedCutoffs(o),[e.c.from]:snapshot}));
  setFolderStatus(o,'Excel report deleted. Attendance entries retained.');
 }catch(err){setFolderStatus(o,err.message||'Could not delete report.')}
 finally{folderBusy=false;paintFolder();if(dialog.open&&folderOwner===owner())renderFolder()}
};
function setFolderStatus(o,msg){if(dialog.open&&folderOwner===o&&owner()===o)$a('attFolderStatus').textContent=msg}
dialog.addEventListener('close',()=>{closeActions();folderOwner='';$a('attFolderList').replaceChildren();$a('attTree').replaceChildren();$a('attFolderSearch').value=''});
$a('attFolderClose').onclick=$a('attFolderBottom').onclick=()=>dialog.close();
$a('attFolderBack').onclick=()=>dialog.close();$a('attFolderSearch').oninput=$a('attFolderSort').onchange=$a('attFolderDate').onchange=()=>renderFolder();$a('attDateClear').onclick=()=>{$a('attFolderDate').value='';renderFolder()};
function folderEntries(o){const result=[];for(const [testing,rows] of [[false,read(o)]])for(const c of visiblePeriods(o,rows)){const name=dtrFilename(c,employee(o)).replace(/\.xlsx$/i,testing?'_TEST.xlsx':'.xlsx');const updated=Math.max(0,...c.dates.map(d=>Date.parse(rows[d]?.end||rows[d]?.start||rows[d]?.recordedAt||'')||0));result.push({testing,c,name,updated})}return result}
function folderButton(label,scope,child=false){const b=document.createElement('button');b.type='button';b.className=child?'att-child':'';b.textContent='📁 '+label;b.setAttribute('aria-current',String(folderScope===scope));b.onclick=()=>{folderScope=scope;renderFolder()};return b}
async function fileAction(o,e,preview,btn){if(folderBusy||pending||owner()!==o||folderOwner!==o)return;folderBusy=true;btn.disabled=true;try{if(!e.testing)await sharedAttendance(o);const rows=e.testing?readTest(o):read(o);if(!visiblePeriods(o,rows).some(c=>c.from===e.c.from))throw Error('Cutoff no longer available.');let book;try{book=await saveCutoff(o,e.c,rows,e.testing)}catch(err){if(owner()!==o||folderOwner!==o)throw err;book=await makeBook(o,e.c,rows,e.testing);book.warning=[book.warning,'Excel cache could not be updated; original attendance is retained.'].filter(Boolean).join(' ')}if(owner()!==o||folderOwner!==o)return;if(preview){if(book.warning)setFolderStatus(o,book.warning);const file=new File([book.blob],book.name,{type:mime});await showSavedPreview({name:book.name,category:'ATTENDANCE-REPORT',handle:{getFile:async()=>file}},'fit')}else{download(book.blob,book.name);setFolderStatus(o,'Excel downloaded.'+(book.warning?' '+book.warning:''))}}catch(err){setFolderStatus(o,err.message)}finally{folderBusy=false;btn.disabled=false}}
function renderFolder(){const o=folderOwner;if(!o||o!==owner())return;if(actionAnchor&&dialog.contains(actionAnchor))closeActionMenu();try{const entries=folderEntries(o),tree=$a('attTree'),body=$a('attFolderList');tree.replaceChildren();body.replaceChildren();const label=document.createElement('div');label.className='att-tree-label';label.textContent='FOLDERS';tree.append(label,folderButton('Attendance Report','all'),folderButton('Daily Time Record','real',true));if(entries.some(x=>x.testing)||folderScope==='test')tree.append(folderButton('Test records','test',true));$a('attFolderTitle').textContent='Attendance Report · '+(folderScope==='test'?'Test records':'Daily Time Record');const q=$a('attFolderSearch').value.trim().toLowerCase(),sort=$a('attFolderSort').value;const selectedDate=$a('attFolderDate').value;const list=entries.filter(e=>(folderScope==='all'||(folderScope==='test')===e.testing)&&(!selectedDate||(e.c.from<=selectedDate&&selectedDate<=e.c.to))&&(!q||[e.name,e.c.from,e.c.to,e.testing?'test records':'daily time record'].join(' ').toLowerCase().includes(q))).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name):sort==='oldest'?a.c.from.localeCompare(b.c.from):b.c.from.localeCompare(a.c.from)||Number(a.testing)-Number(b.testing));for(const e of list){const tr=document.createElement('tr'),nameTd=document.createElement('td'),wrap=document.createElement('div'),name=document.createElement('button');wrap.className='att-name';name.type='button';name.textContent=e.name;name.onclick=()=>void fileAction(o,e,true,name);wrap.append(documentGlyph('Excel'),name);nameTd.append(wrap);if(e.testing){const tag=document.createElement('small');tag.className='att-test-tag';tag.textContent='TEST · not an official DTR';nameTd.append(tag)}const td=(v,cls='')=>{const t=document.createElement('td');t.className=cls;t.textContent=v;return t};const actions=document.createElement('td'),actionWrap=document.createElement('div'),more=moreButton('Actions for '+e.name,()=>openActions(o,e,more));actionWrap.className='file-actions';actionWrap.append(more);actions.append(actionWrap);tr.append(nameTd,td('Excel','att-format'),td(e.c.from.replaceAll('-','/')+' – '+e.c.to.replaceAll('-','/'),'att-date-cell'),td(e.updated?relativeUpdated(e.updated):'Unknown','att-updated'),actions);body.append(tr)}$a('attEmpty').hidden=!!list.length;$a('attEmpty').textContent=q||selectedDate?'No matching files.':'No DTR files yet. Time In to create a cutoff.'}catch(e){setFolderStatus(o,e.message)}}
function openFolder(){const o=owner();if(!o)return;folderOwner=o;folderScope='real';$a('attFolderSearch').value='';$a('attFolderDate').value='';$a('attFolderStatus').textContent='Excel is generated from shared attendance records.';if(!dialog.open)dialog.showModal();renderFolder();void syncAttendance(true)}
// Attendance reports are accessible from Attendance only, not the Report Types grid.
$a('attOpenRecords').onclick=()=>{closeAttendanceMenu();openFolder();};
function paintFolder(){
 try{
  const o=owner(),button=$a('attOpenRecords');
  button.disabled=!o;$a('attMore').disabled=!o;$a('attEditToggle').disabled=!o;if(!o||host.closest('[hidden]')){closeAttendanceMenu();if(edit.open)closeEdit();}

 }catch(e){console.warn('Attendance records:',e)}
}
window.taAttendanceRefresh=()=>{refresh();paintFolder();if(!host.closest('[hidden]')||dialog.open)void syncAttendance()};
window.addEventListener('focus',()=>{if(!host.closest('[hidden]')||dialog.open)void syncAttendance(true)});
window.addEventListener('online',()=>{if(!host.closest('[hidden]')||dialog.open)void syncAttendance(true)});
window.addEventListener('storage',()=>{refresh();paintFolder();if(dialog.open&&owner()!==folderOwner){closeActions();dialog.close();$a('attFolderList').replaceChildren();folderOwner=''}else if(dialog.open){closeActions();renderFolder()}});
setInterval(()=>{if(dialog.open&&owner()!==folderOwner){closeActions();dialog.close();$a('attFolderList').replaceChildren();folderOwner=''};if(!host.closest('[hidden]')){$a('attClock').textContent=clock(Date.now());if(owner()!==previousOwner||lastRenderedDate!==dateOf(Date.now())||(nextStateRefresh&&Date.now()>=nextStateRefresh)){refresh();paintFolder();}}if(!host.closest('[hidden]')||dialog.open)void syncAttendance()},1000);
refresh();paintFolder();
})();
