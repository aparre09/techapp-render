

let taDraftSession=null,taDraftError=false,taDraftRestoring=false,taReviewRun=null,taWorkspaceEpoch=0;
const taDraftFields={
 'DAILY-REPORT':{equipmentCategory:'ndEquipmentCategory',daily:'ndTasks',issue:'ndIssue',action:'ndAction',status:'ndStatus',recommendation:'ndRecommendation',remarks:'ndRemarks'},
 'TECHNICAL-REPORT':{equipmentCategory:'nrEquipmentCategory',subject:'nrSubject',causes:'nrCauses',action:'nrAction',status:'nrStatus',recommendation:'nrRecommendation',remarks:'nrRemarks'},
 'WEEKLY-MONITORING':{location:'wmLocation',concern:'wmConcern',details:'wmDetails',finding:'wmFinding',remarks:'wmRemarks',recommendation:'wmRecommendation'},
 'PMS':{}
};
let taBoundOwner=null;
function taOwner(){try{if(!root||document.body.classList.contains('ta-locked')||document.querySelector('.layout').inert){taBoundOwner=null;return '';}const email=$('taProfileEmail').textContent.trim().toLowerCase();if(!email.includes('@'))return '';const session=JSON.parse(sessionStorage.getItem('techapp.render.session.v227')||'null');const id=session?.account;if(typeof id==='string'&&id&&id===localStorage.getItem('techapp.render.account')){taBoundOwner={id,email};return id;}return taBoundOwner?.email===email?taBoundOwner.id:'';}catch{return '';}}
function taDraftKey(owner){return 'techapp.drafts.v1.'+owner;}
function taDraftRead(owner=taOwner()){if(!owner)return [];const raw=localStorage.getItem(taDraftKey(owner));if(!raw)return [];const data=JSON.parse(raw);if(!Array.isArray(data))throw Error('Draft storage is invalid.');return data;}
function taDraftWrite(owner,rows){if(!owner||owner!==taOwner())throw Error('Account changed.');localStorage.setItem(taDraftKey(owner),JSON.stringify(rows));}
function taDraftSnapshot(){
 const type=$('nrType').value,site=$('nrSite').value;if(!Object.hasOwn(taDraftFields,type)||!sites.includes(site))return null;
 const data={type,site,date:$('nrDate').value,alsoPdf:$('nrAlsoPdf').checked,mode:type==='TECHNICAL-REPORT'?$('nrMode').value:'',location:type==='DAILY-REPORT'?ndLocation:type==='TECHNICAL-REPORT'?nrState.location:''};
 for(const [key,id] of Object.entries(taDraftFields[type]))data[key]=$(id).value;
 return data;
}
function taDraftLabel(text,error=false){const el=$('taDraftState');if(el){el.textContent=text;el.style.color=error?'#b42318':navigator.onLine?'#218354':'#a66b12';}}
function taDraftBaseline(){const owner=taOwner(),data=taDraftSnapshot();taDraftSession=owner&&data?{owner,id:null,last:JSON.stringify(data)}:null;taDraftError=false;taDraftLabel(navigator.onLine?'Drafts saved on this device':'Offline · Text drafts stay on this device');}
function taDraftFlush(){/* Persistent drafts disabled; keep report creation and duplication independent. */}
function taDraftClear(){const state=taDraftSession;taDraftSession=null;if(!state?.id||state.owner!==taOwner())return;try{taDraftWrite(state.owner,taDraftRead(state.owner).filter(r=>r.id!==state.id));}catch(e){console.warn('Draft cleanup:',e.message);}}
function taDraftRestore(row,duplicate=false){
 if(!row?.data||busy||nrWorking||!sites.includes(row.data.site)||!Object.hasOwn(taDraftFields,row.data.type))throw Error('Draft site or report type is unavailable.');
 taDraftFlush(true);taDraftRestoring=true;try{if($('taWorkspaceDialog').open)$('taWorkspaceDialog').close();if($('reportDialog').open)backToReportTypes(false);nrOpen();
 const d=row.data;$('nrSite').value=d.site;$('nrType').value=d.type;$('nrDate').value=duplicate?localDate():d.date;$('nrMode').value=d.mode||'';nrSiteChanged();
 if(d.type==='DAILY-REPORT'){ndLocation=d.location||'';ndSiteFields();}
 if(d.type==='TECHNICAL-REPORT'){nrState.location=d.location||'';nrPresetFields();}
 for(const [key,id] of Object.entries(taDraftFields[d.type])){if(id==='ndStatus'||id==='nrStatus')ndSetStatus($(id),d[key]||'');else if(key==='equipmentCategory')taApplyPresetCategory($(id),d[key]||'');else $(id).value=d[key]||'';}
 $('nrEmptyReport').checked=d.type==='DAILY-REPORT'&&d.emptyReport===true;nrSyncEmptyStatus();$('nrAlsoPdf').checked=d.type!=='WEEKLY-MONITORING'&&!!d.alsoPdf;nrUpdateName();
 const owner=taOwner();taDraftSession={owner,id:duplicate?null:row.id,last:duplicate?'':JSON.stringify(taDraftSnapshot())};taDraftLabel(duplicate?'Duplicated report · Review before creating':'Draft restored · Reattach any photos and signature');}
 finally{taDraftRestoring=false;}if(duplicate)taDraftFlush(true);
}
function taWorkspaceButton(text,fn,danger=false){const b=element('button',text,danger?'ta-w-danger':'');b.type='button';b.onclick=fn;return b;}
function taWorkspaceOpen(title,subtitle){closeActionMenu();$('taPendingHeaderMenu')?.remove();const analytics=$('taAnalyticsMenu');analytics.parentElement.querySelector('.ta-wc-header-tabs')?.remove();analytics.open=false;analytics.hidden=true;const warrantyDropdown=analytics.querySelector('.ta-wc-dropdown');if(warrantyDropdown){analytics.append($('taAnalyticsCategoryList'));warrantyDropdown.remove();}analytics.querySelector('.ta-wc-rescan')?.remove();analytics.querySelector('summary').setAttribute('aria-label','Analytics actions');analytics.querySelector('summary').title='Analytics actions';$('taAnalyticsBack').hidden=true;$('taAnalyticsBack').onclick=null;$('taAnalyticsCategoryList').onclick=null;const d=$('taWorkspaceDialog'),menu=$('taTrashMenu');menu.open=false;menu.hidden=true;$('taTrashDeleteAll').disabled=true;$('taTrashDeleteAll').onclick=null;d.dataset.view=({'Pending Issues':'pending','Equipment Analytics':'analytics','Notifications':'notifications','Equipment Management':'equipment'})[title]||'';d.dataset.liveKey=d.dataset.view?taLiveWorkspaceKey($('taWorkspaceSite').value):'';if(d.dataset.view==='notifications'){const b=$('taSmartBell').getBoundingClientRect();d.style.setProperty('--ta-notify-top',Math.max(12,b.bottom+10)+'px');d.style.setProperty('--ta-notify-right',Math.max(12,innerWidth-b.right)+'px');}delete $('taWorkspaceBody').taLiveItems;$('taWorkspaceTitle').textContent=title;$('taWorkspaceSubtitle').textContent=subtitle;$('taWorkspaceBody').replaceChildren();if(!d.open)d.showModal();return $('taWorkspaceBody');}
function taWorkspaceDrafts(){
 const owner=taOwner();if(!owner)return;taDraftFlush(true);const host=taWorkspaceOpen('Drafts','Text drafts on this browser · Photos and signatures are not stored.');
 try{const rows=taDraftRead(owner).sort((a,b)=>b.updated-a.updated);if(!rows.length)host.append(element('p','No unfinished drafts.'));
 for(const r of rows){const card=element('div',undefined,'ta-w-card'),d=r.data;card.append(element('strong',(reportTypes[d.type]||d.type)+' · '+d.site),element('small',d.date+' · '+new Date(r.updated).toLocaleString()),element('div',String(d.issue||d.subject||d.concern||'Unfinished report').slice(0,160)));const row=element('div',undefined,'row');row.append(taWorkspaceButton('Resume',()=>{try{taDraftRestore(r);}catch(e){techToast(e.message,'error');}}),taWorkspaceButton('Discard',async()=>{if(owner!==taOwner()||!await techConfirm({title:'Discard draft?',message:'Remove this unfinished local draft? Saved reports are unaffected.',accept:'Discard',tone:'danger'}))return;try{taDraftWrite(owner,taDraftRead(owner).filter(x=>x.id!==r.id));if(taDraftSession?.id===r.id)taDraftBaseline();taWorkspaceDrafts();}catch(e){techToast(e.message,'error');}},true));card.append(row);host.append(card);}
 }catch(e){host.append(element('p',e.message));}
}
async function taReadReportFields(r){
 const f=await r.handle.getFile();if(f.size>25*1024*1024)throw Error('Document exceeds the 25 MB reader limit.');
 const zip=await JSZip.loadAsync(await f.arrayBuffer()),part=zip.file('word/document.xml');if(!part)throw Error('Word document content is unavailable.');const raw=await part.async('string');if(raw.length>8000000||/<!DOCTYPE/i.test(raw))throw Error('Unsupported Word document.');
 const groups=fieldGroups(xmlDoc(raw)).groups,fields=Object.fromEntries(groups.map(g=>[g.field,String(g.original||'').slice((g.prefix||'').length).trim()]));
 if(!Object.hasOwn(fields,'Date of Service')||!Object.hasOwn(fields,'Action Taken'))throw Error('Unsupported report template.');
 return {fields,naming:await readReportNaming(zip),equipmentCategory:await taReadEquipmentCategory(zip),dailyNoIssue:await taReadDailyNoIssue(zip)};
}
async function taDuplicateReport(r){
 if(busy||nrWorking||!taOwner()||r.pending)return;const owner=taOwner();setBusy(true);let draft;
 try{const {fields:f,naming,equipmentCategory,dailyNoIssue}=await taReadReportFields(r),type=savedReportType(r);if(owner!==taOwner())throw Error('Account changed.');if(!['DAILY-REPORT','TECHNICAL-REPORT'].includes(type))throw Error('This report template does not support duplication.');
 if(type==='TECHNICAL-REPORT'&&!['INSTALLATION','DAMAGED'].includes(naming?.mode))throw Error('Technical report mode could not be verified. Create a new report manually.');
 const emptyReport=type==='DAILY-REPORT'&&dailyNoIssue&&taDailyNoIssueFields(f);draft={data:{type,emptyReport,equipmentCategory,site:r.site,date:localDate(),mode:naming?.mode||'',location:f.Location||naming?.location||'',daily:f['Daily Task']||'',issue:emptyReport?'':f.Issue||'',subject:f.Subject||'',causes:f.Causes||'',action:f['Action Taken']||'',status:f.Status||'',remarks:f.Remarks||'',recommendation:f.Recommendation||'',alsoPdf:false}};
 }catch(e){techToast(e.message,'error');}finally{setBusy(false);}
 if(draft&&owner===taOwner()){try{taDraftRestore(draft,true);techToast('Report duplicated into Create Report. Review date, location, photos and signature before creating.','ok');}catch(e){techToast(e.message,'error');}}
}
/* Utility extracted: taSmartWords */
/* Utility extracted: taSmartScore */

function taAttendanceRecord(rows, action, site, now) {
  const open = rows.find(row => row.timeOut === null);
  if (action === 'in') {
    if (open) throw Error('Time out of your open shift first.');
    return [...rows, {site, timeIn: now, timeOut: null}];
  }
  if (!open || open.site !== site) throw Error('There is no open shift at this site.');
  if (now < open.timeIn) throw Error('Your device clock is earlier than your time in.');
  return rows.map(row => row === open ? {...row, timeOut: now} : row);
}

function taAttendanceStorage(owner, update, collection) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('techapp-attendance', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('accounts');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      let rows;
      let failure;
      try {
        const tx = db.transaction('accounts', update ? 'readwrite' : 'readonly');
        tx.oncomplete = () => { db.close(); resolve(rows); };
        tx.onabort = () => { db.close(); reject(failure || tx.error); };
        const store = tx.objectStore('accounts');
        const key = collection ? [owner, collection] : owner;
        const get = store.get(key);
        get.onsuccess = () => {
          try {
            if (owner !== taOwner()) throw Error('Your account changed.');
            rows = get.result ?? [];
            if (update) {
              rows = update(rows);
              store.put(rows, key);
            }
          } catch (error) {
            failure = error;
            tx.abort();
          }
        };
      } catch (error) {
        db.close();
        reject(error);
      }
    };
  });
}

let taAttendanceEpoch = 0;
let taAttendanceSaving = false;

async function taAttendanceRefresh(message = '') {
  const page = $('attendanceTitle').closest('.page');
  if (page.hidden) return;
  const epoch = ++taAttendanceEpoch;
  const owner = taOwner();
  const dtr = $('taDtrForm');
  if (dtr.dataset.owner !== owner) {
    dtr.reset();
    $('taManualDtr').reset();
    $('taManualStatus').textContent = '';
    $('taManualBook').textContent = '';
    $('taManualSetup').hidden = false;
    $('taManualDownload').disabled = true;
    $('taDtrStatus').textContent = '';
    dtr.dataset.owner = owner;
  }
  taManualBookState();
  const select = $('taAttendanceSite');
  const status = $('taAttendanceStatus');
  const history = $('taAttendanceHistory');
  const timeIn = $('taAttendanceIn');
  const timeOut = $('taAttendanceOut');
  timeIn.disabled = timeOut.disabled = true;
  select.disabled = true;
  history.replaceChildren();
  $('taAttendanceEmpty').hidden = true;
  status.textContent = owner ? 'Loading attendance…' : 'Sign in to record attendance.';
  if (!owner) {
    select.replaceChildren();
    return;
  }

  try {
    const rows = await taAttendanceStorage(owner);
    if (epoch !== taAttendanceEpoch || owner !== taOwner() || page.hidden) return;
    const open = rows.find(row => row.timeOut === null);
    const choices = [...new Set([...sites, ...rows.map(row => row.site)])];
    const previous = select.dataset.owner === owner ? select.value : '';
    const home = $('filter').value;
    select.replaceChildren(...choices.map(site => new Option(taSiteDisplayName(site), site)));
    select.dataset.owner = owner;
    select.value = choices.includes(previous) ? previous :
      open?.site || (choices.includes(home) ? home : choices[0] || '');
    select.disabled = !choices.length || taAttendanceSaving;
    timeIn.disabled = !sites.includes(select.value) || Boolean(open) || taAttendanceSaving;
    timeOut.disabled = !open || open.site !== select.value || taAttendanceSaving;
    const format = value => new Date(value).toLocaleString(undefined, {
      dateStyle: 'medium', timeStyle: 'short'
    });
    status.textContent = message || (open
      ? 'Timed in at ' + taSiteDisplayName(open.site) + ' · ' + format(open.timeIn)
      : sites.length ? 'Ready to time in.' : 'Add a site to record attendance.');
    const siteRows = rows.filter(row => row.site === select.value).reverse();
    for (const row of siteRows) {
      const item = document.createElement('li');
      item.textContent = 'Time In: ' + format(row.timeIn) +
        (row.timeOut === null ? ' · In progress' : ' · Time Out: ' + format(row.timeOut));
      history.append(item);
    }
    $('taAttendanceEmpty').hidden = siteRows.length > 0;
  } catch {
    if (epoch === taAttendanceEpoch && owner === taOwner()) {
      status.textContent = 'Attendance could not be loaded from this device.';
    }
  }
}

async function taAttendancePunch(action) {
  const button = $(action === 'in' ? 'taAttendanceIn' : 'taAttendanceOut');
  const owner = taOwner();
  const site = $('taAttendanceSite').value;
  if (!owner || !site || button.disabled || taAttendanceSaving) return;
  taAttendanceSaving = true;
  $('taAttendanceIn').disabled = $('taAttendanceOut').disabled = true;
  $('taAttendanceSite').disabled = true;
  let message;
  try {
    await taAttendanceStorage(owner, rows => {
      if (action === 'in' && !sites.includes(site)) throw Error('Select an active site.');
      return taAttendanceRecord(rows, action, site, Date.now());
    });
    message = action === 'in' ? 'Time In recorded.' : 'Time Out recorded.';
  } catch (error) {
    message = error instanceof DOMException
      ? 'Attendance could not be saved on this device.'
      : error?.message || 'Attendance could not be saved on this device.';
  } finally {
    taAttendanceSaving = false;
    taAttendanceRefresh(owner === taOwner() ? message : '');
  }
}

$('taAttendanceSite').addEventListener('change', () => taAttendanceRefresh());
$('taAttendanceIn').addEventListener('click', () => taAttendancePunch('in'));
$('taAttendanceOut').addEventListener('click', () => taAttendancePunch('out'));
window.addEventListener('focus', () => taAttendanceRefresh());
taAttendanceRefresh();


function taDtrSerial(date) {
  return (Date.parse(date + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000;
}

function taDtrLocalTime(timestamp) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(timestamp);
  const p = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return {
    date: taDtrSerial(p.year + '-' + p.month + '-' + p.day),
    time: (+p.hour * 3600 + +p.minute * 60 + +p.second) / 86400
  };
}

async function taDtrWorkbook(file, punches, date, details) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();
  const sheetPath = 'xl/worksheets/sheet1.xml';
  const part = zip.file(sheetPath);
  if (!part) throw Error('Choose your Daily Time Record .xlsx template.');
  const sheet = parser.parseFromString(await part.async('string'), 'application/xml');
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const get = (node, tag) => node.getElementsByTagNameNS(ns, tag);
  const sharedPart = zip.file('xl/sharedStrings.xml');
  const shared = sharedPart ? [...get(parser.parseFromString(
    await sharedPart.async('string'), 'application/xml'), 'si')] : [];
  const cells = new Map([...get(sheet, 'c')].map(cell => [cell.getAttribute('r'), cell]));
  const value = cell => {
    if (!cell) return '';
    const raw = get(cell, 'v')[0]?.textContent ?? '';
    const type = cell.getAttribute('t');
    if (type === 's') return shared[Number(raw)]?.textContent ?? '';
    if (type === 'inlineStr') return [...get(cell, 't')].map(t => t.textContent).join('');
    return raw;
  };
  const label = ref => value(cells.get(ref)).trim().toUpperCase();
  if (label('A1') !== 'DAILY TIME RECORD' || label('A6') !== 'DATE' ||
      label('D6') !== 'TIME IN' || label('E6') !== 'TIME OUT' || label('J6') !== 'REMARKS') {
    throw Error('This workbook does not match your Daily Time Record template.');
  }
  const byDate = new Map();
  for (const row of get(sheet, 'row')) {
    const n = Number(row.getAttribute('r'));
    if (n < 8) continue;
    const raw = value(cells.get('A' + n));
    if (raw.trim().toUpperCase() === 'TOTAL') break;
    const serial = Number(raw);
    if (Number.isInteger(serial) && serial > 0) byDate.set(serial, row);
  }
  if (!byDate.size) throw Error('The template has no Excel dates in its cutoff rows.');
  const chosen = date ? byDate.get(taDtrSerial(date)) : null;
  if (Object.keys(details).length && !chosen) {
    throw Error('Choose a detail date within the workbook cutoff.');
  }

  const stylesPart = zip.file('xl/styles.xml');
  let styles;
  let formats;
  const timeStyles = new Map();
  if (stylesPart && ('D' in details || 'E' in details)) {
    styles = parser.parseFromString(await stylesPart.async('string'), 'application/xml');
    formats = get(styles, 'cellXfs')[0];
  }
  function applyTimeStyle(cell) {
    if (!formats) return;
    const index = Number(cell.getAttribute('s') || 0);
    const style = formats.children[index];
    if (!style) return;
    const id = Number(style.getAttribute('numFmtId'));
    const custom = [...get(styles, 'numFmt')].find(fmt => Number(fmt.getAttribute('numFmtId')) === id);
    if ([18, 19, 20, 21, 22, 45, 47].includes(id) || /h/i.test(custom?.getAttribute('formatCode') || '')) return;
    if (!timeStyles.has(index)) {
      const copy = style.cloneNode(true);
      copy.setAttribute('numFmtId', '18');
      copy.setAttribute('applyNumberFormat', '1');
      timeStyles.set(index, formats.children.length);
      formats.append(copy);
      formats.setAttribute('count', String(formats.children.length));
    }
    cell.setAttribute('s', String(timeStyles.get(index)));
  }
  let written = 0;
  function put(row, column, input, overwrite = false) {
    const ref = column + row.getAttribute('r');
    let cell = cells.get(ref);
    if (overwrite && cell && get(cell, 'f').length) throw Error('The selected DTR cell contains a formula.');
    if (cell && (get(cell, 'f').length || (!overwrite && value(cell) !== ''))) return;
    if (!cell) {
      cell = sheet.createElementNS(ns, 'c');
      cell.setAttribute('r', ref);
      const next = [...row.children].find(child =>
        child.localName === 'c' && child.getAttribute('r').replace(/\d+$/, '') > column);
      row.insertBefore(cell, next || null);
      cells.set(ref, cell);
    }
    if (column === 'D' || column === 'E') applyTimeStyle(cell);
    if (typeof input === 'number') {
      cell.removeAttribute('t');
      const number = sheet.createElementNS(ns, 'v');
      number.textContent = String(input);
      cell.replaceChildren(number);
    } else {
      cell.setAttribute('t', 'inlineStr');
      const inline = sheet.createElementNS(ns, 'is');
      const content = sheet.createElementNS(ns, 't');
      content.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
      content.textContent = input;
      inline.append(content);
      cell.replaceChildren(inline);
    }
    written++;
  }

  const daily = new Map();
  for (const punch of punches) {
    const start = taDtrLocalTime(punch.timeIn);
    if (!byDate.has(start.date)) continue;
    const shifts = daily.get(start.date) ?? [];
    shifts.push(punch);
    daily.set(start.date, shifts);
  }
  for (const [serial, shifts] of daily) {
    const row = byDate.get(serial);
    shifts.sort((a, b) => a.timeIn - b.timeIn);
    const first = shifts[0];
    const last = shifts[shifts.length - 1];
    put(row, 'D', taDtrLocalTime(first.timeIn).time);
    if (last.timeOut !== null) put(row, 'E', taDtrLocalTime(last.timeOut).time);
    put(row, 'J', [...new Set(shifts.map(shift => taSiteDisplayName(shift.site)))].join(' / '));
  }
  for (const [column, input] of Object.entries(details)) put(chosen, column, input, true);
  if (!written) throw Error('No blank DTR cells matched saved punches. You can enter details for a cutoff date.');

  const serializer = new XMLSerializer();
  zip.file(sheetPath, serializer.serializeToString(sheet));
  if (timeStyles.size) zip.file('xl/styles.xml', serializer.serializeToString(styles));
  const workbookPart = zip.file('xl/workbook.xml');
  if (workbookPart) {
    const workbook = parser.parseFromString(await workbookPart.async('string'), 'application/xml');
    const calc = get(workbook, 'calcPr')[0];
    if (calc) {
      calc.setAttribute('fullCalcOnLoad', '1');
      zip.file('xl/workbook.xml', serializer.serializeToString(workbook));
    }
  }
  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  return {blob, dates: [...byDate.keys()]};
}

$('taDtrForm').addEventListener('submit', async event => {
  event.preventDefault();
  const owner = taOwner();
  const form = event.currentTarget;
  const button = $('taDtrDownload');
  const status = $('taDtrStatus');
  if (!owner || button.disabled) return;
  button.disabled = true;
  status.textContent = 'Filling the DTR workbook…';
  try {
    const fields = new FormData(form);
    const details = {};
    for (const column of ['B', 'C', 'F', 'G', 'H', 'I', 'J']) {
      const value = String(fields.get(column) ?? '').trim();
      if (value) details[column] = ['B', 'J'].includes(column) ? value : Number(value);
    }
    const file = $('taDtrTemplate').files[0];
    if (!file) throw Error('Choose your DTR workbook.');
    if (file.size > 10 * 1024 * 1024) throw Error('Choose a workbook smaller than 10 MB.');
    const rows = await taAttendanceStorage(owner);
    const {blob} = await taDtrWorkbook(file, rows, String(fields.get('date') ?? ''), details);
    if (owner !== taOwner()) return;
    taDownloadDtr(blob, file.name);
    status.textContent = 'DTR workbook downloaded.';
  } catch (error) {
    if (owner === taOwner()) status.textContent = error.message || 'Could not create the DTR workbook.';
  } finally {
    button.disabled = false;
  }
});

async function taManualBookState() {
  const form = $('taManualDtr');
  const owner = taOwner();
  if (!owner) return;
  const dateField = form.elements.namedItem('date');
  if (!dateField.value) {
    const day = taDtrLocalTime(Date.now()).date;
    dateField.value = new Date((day - 25569) * 86400000).toISOString().slice(0, 10);
  }
  const date = dateField.value;
  $('taManualDownload').disabled = true;
  try {
    const books = await taAttendanceStorage(owner, null, 'dtr-workbooks');
    if (owner !== taOwner() || date !== dateField.value) return;
    const book = books.find(item => item.dates.includes(taDtrSerial(date)));
    $('taManualSetup').hidden = Boolean(book);
    $('taManualDownload').disabled = !book;
    $('taManualBook').textContent = book ? 'Workbook on this device: ' + book.name : '';
  } catch {
    if (owner === taOwner()) $('taManualStatus').textContent = 'Could not read saved DTR workbooks.';
  }
}

function taDtrClockValue(time) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Enter a valid time.');
  const [hours, minutes] = time.split(':').map(Number);
  return (hours * 60 + minutes) / 1440;
}

async function taSaveManualDtr(owner, date, details, template) {
  const collection = 'dtr-workbooks';
  const serial = taDtrSerial(date);
  const books = await taAttendanceStorage(owner, null, collection);
  const current = books.find(item => item.dates.includes(serial));
  const source = current?.blob || template;
  if (!source) throw Error('Choose a DTR workbook that includes this date.');
  if (source.size > 10 * 1024 * 1024) throw Error('Choose a workbook smaller than 10 MB.');
  const updated = await taDtrWorkbook(source, [], date, details);
  const name = current?.name || template.name;
  await taAttendanceStorage(owner, latest => {
    const index = latest.findIndex(book => book.dates.some(day => updated.dates.includes(day)));
    const existing = latest[index];
    if (existing?.revision !== current?.revision) {
      throw Error('Another tab updated this cutoff. Save again to apply your entry.');
    }
    const book = {...updated, name, revision: (current?.revision || 0) + 1};
    if (index === -1) latest.push(book);
    else latest[index] = book;
    return latest;
  }, collection);
}

$('taManualDtr').elements.namedItem('date').addEventListener('change', () => {
  const form = $('taManualDtr');
  form.elements.namedItem('start').value = '';
  form.elements.namedItem('end').value = '';
  $('taManualStatus').textContent = '';
  taManualBookState();
});

$('taManualDtr').addEventListener('submit', async event => {
  event.preventDefault();
  const owner = taOwner();
  const button = $('taManualSave');
  if (!owner || button.disabled) return;
  const form = event.currentTarget;
  const data = new FormData(form);
  const date = data.get('date');
  button.disabled = true;
  try {
    const details = {};
    if (data.get('start')) details.D = taDtrClockValue(data.get('start'));
    if (data.get('end')) details.E = taDtrClockValue(data.get('end'));
    if (!Object.keys(details).length) throw Error('Enter Time In, Time Out, or both.');
    $('taManualStatus').textContent = 'Saving to Excel…';
    await taSaveManualDtr(owner, date, details, $('taManualFile').files[0]);
    if (owner !== taOwner()) return;
    $('taManualFile').value = '';
    $('taManualStatus').textContent = 'Saved to your Excel DTR for ' + date + '.';
    await taManualBookState();
  } catch (error) {
    if (owner === taOwner()) $('taManualStatus').textContent = error.message || 'Could not save the entry.';
  } finally {
    button.disabled = false;
  }
});

$('taManualDownload').addEventListener('click', async () => {
  const owner = taOwner();
  if (!owner) return;
  const serial = taDtrSerial($('taManualDtr').elements.namedItem('date').value);
  try {
    const books = await taAttendanceStorage(owner, null, 'dtr-workbooks');
    const book = books.find(item => item.dates.includes(serial));
    if (!book || owner !== taOwner()) return;
    taDownloadDtr(book.blob, book.name);
  } catch {
    if (owner === taOwner()) $('taManualStatus').textContent = 'Could not download the saved workbook.';
  }
});

function taDownloadDtr(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/\.xlsx$/i, '') + ' - TechApp.xlsx';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
