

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

let taManualSaveQueue = Promise.resolve();
let taManualPending = 0;
let taManualLoadId = 0;

function taAttendanceRefresh() {
  const form = $('taManualDtr');
  if (!form || form.hidden || form.closest('.page')?.hidden || !form.isConnected) return;
  const owner = taOwner();
  if (form.dataset.owner !== owner) {
    form.reset();
    delete form.dataset.loadedDate;
    form.dataset.owner = owner;
    $('taManualStatus').textContent = '';
    $('taManualBook').textContent = '';
    $('taManualSetup').hidden = false;
    $('taManualDownload').disabled = true;
  }
  return taManualBookState();
}

window.addEventListener('focus', taAttendanceRefresh);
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

async function taDtrWorkbook(file, date, details) {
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

  const readTime = column => {
    if (!chosen) return '';
    const cell = cells.get(column + chosen.getAttribute('r'));
    const raw = value(cell).trim();
    if (!raw) return '';
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0 || num >= 1) return '';
    const minutes = Math.round(num * 1440) % 1440;
    return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
  };
  if (!Object.keys(details).length) {
    return {blob: file, dates: [...byDate.keys()], times: {start: readTime('D'), end: readTime('E')}};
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
  function put(row, column, input) {
    const ref = column + row.getAttribute('r');
    let cell = cells.get(ref);
    if (cell && get(cell, 'f').length) throw Error('The selected DTR cell contains a formula.');
    if (!cell) {
      cell = sheet.createElementNS(ns, 'c');
      cell.setAttribute('r', ref);
      const next = [...row.children].find(child =>
        child.localName === 'c' && child.getAttribute('r').replace(/\d+$/, '') > column);
      row.insertBefore(cell, next || null);
      cells.set(ref, cell);
    }
    applyTimeStyle(cell);
    cell.removeAttribute('t');
    const number = sheet.createElementNS(ns, 'v');
    number.textContent = String(input);
    cell.replaceChildren(number);
  }
  for (const [column, input] of Object.entries(details)) put(chosen, column, input);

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

async function taManualBookState() {
  const form = $('taManualDtr');
  const owner = taOwner();
  if (!owner || !form || form.hidden) return;
  const dateField = form.elements.namedItem('date');
  if (!dateField) return;
  if (!dateField.value) {
    const day = taDtrLocalTime(Date.now()).date;
    dateField.value = new Date((day - 25569) * 86400000).toISOString().slice(0, 10);
  }
  const date = dateField.value;
  const fields = ['start', 'end'].map(name => form.elements.namedItem(name));
  const loadTimes = form.dataset.loadedDate !== date || form.dataset.owner !== owner;
  const loadId = ++taManualLoadId;
  const active = () => loadId === taManualLoadId && owner === taOwner() && date === dateField.value;
  $('taManualDownload').disabled = true;
  if (loadTimes) {
    fields.forEach(field => { field.disabled = true; field.value = ''; });
    $('taManualSave').disabled = true;
    $('taManualBook').textContent = 'Loading selected date…';
  }
  try {
    await taManualSaveQueue;
    const books = await taAttendanceStorage(owner, null, 'dtr-workbooks');
    if (!active()) return;
    const book = books.find(item => item.dates.includes(taDtrSerial(date)));
    if (loadTimes && book) {
      const {times} = await taDtrWorkbook(book.blob, date, {});
      if (!active()) return;
      fields[0].value = times.start;
      fields[1].value = times.end;
    }
    if (!active()) return;
    form.dataset.loadedDate = date;
    form.dataset.owner = owner;
    $('taManualSetup').hidden = Boolean(book);
    $('taManualDownload').disabled = !book || taManualPending > 0;
    $('taManualBook').textContent = book ? 'Excel DTR · ' + book.name : 'Select the Excel workbook covering this date.';
  } catch (error) {
    if (active()) $('taManualStatus').textContent = error.message || 'Could not read saved DTR workbooks.';
  } finally {
    if (active()) {
      fields.forEach(field => { field.disabled = false; });
      $('taManualSave').disabled = false;
    }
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
  const updated = await taDtrWorkbook(source, date, details);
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

function taQueueManualDtr(form, changedField) {
  const owner = taOwner();
  const date = form.elements.namedItem('date').value;
  if (!owner || !date || !form.elements.namedItem('date').validity.valid) return;
  const details = {};
  for (const [name, column] of [['start', 'D'], ['end', 'E']]) {
    const input = form.elements.namedItem(name);
    if ((!changedField || changedField === name) && input.value) {
      details[column] = taDtrClockValue(input.value);
    }
  }
  if (!Object.keys(details).length) return;
  const template = $('taManualFile').files[0];
  const active = () => owner === taOwner() && date === form.elements.namedItem('date').value;
  // Do not overwrite existing times with an empty input or a different date.
  if (!$('taManualSetup').hidden && !template) {
    $('taManualStatus').textContent = 'Choose the Excel DTR for this cutoff to save these times.';
    return;
  }
  taManualPending++;
  $('taManualDownload').disabled = true;
  $('taManualStatus').textContent = 'Updating Excel…';
  const job = taManualSaveQueue.then(async () => {
    if (owner !== taOwner()) throw Error('Your account changed.');
    await taSaveManualDtr(owner, date, details, template);
    if (active()) {
      if ($('taManualFile').files[0] === template) $('taManualFile').value = '';
      $('taManualStatus').textContent = 'Excel updated · ' + date;
    }
  }).catch(error => {
    if (active()) $('taManualStatus').textContent = error.message || 'Could not save the entry. Use Save to retry.';
  }).finally(() => { taManualPending--; });
  taManualSaveQueue = job;
  void job.then(() => {
    if (active()) void taManualBookState();
  });
  return job;
}

const taManualForm = $('taManualDtr');
if (taManualForm) {
  const date = taManualForm.elements.namedItem('date');
  const start = taManualForm.elements.namedItem('start');
  const end = taManualForm.elements.namedItem('end');
  const grid = date.closest('label').parentElement;
  grid.style.gridTemplateColumns = 'repeat(2,minmax(0,1fr))';
  date.closest('label').style.gridColumn = '1 / -1';
  [start, end].forEach(input => {
    input.style.width = '100%';
    input.style.minWidth = '0';
    input.closest('label').style.minWidth = '0';
  });
  const hint = document.createElement('p');
  hint.className = 'muted';
  hint.textContent = 'Choose any date in your cutoff, including a missed day. Edit both times here; valid changes save to Excel automatically.';
  grid.after(hint);
  date.addEventListener('change', () => {
    delete taManualForm.dataset.loadedDate;
    $('taManualFile').value = '';
    $('taManualStatus').textContent = '';
    void taManualBookState();
  });
  [start, end].forEach(input => input.addEventListener('change', () => {
    if (!input.value) {
      $('taManualStatus').textContent = 'Enter a time to update Excel; clearing the field does not delete the saved entry.';
      return;
    }
    // When setting up a new workbook, write both entered times together.
    taQueueManualDtr(taManualForm, $('taManualSetup').hidden ? input.name : undefined);
  }));
  $('taManualFile').addEventListener('change', () => taQueueManualDtr(taManualForm));
  taManualForm.addEventListener('submit', event => {
    event.preventDefault();
    taQueueManualDtr(taManualForm);
  });
}

$('taManualDownload')?.addEventListener('click', async () => {
  const owner = taOwner();
  if (!owner || taManualPending) return;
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
