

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

function taAttendanceStorage(owner, update) {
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
        const get = store.get(owner);
        get.onsuccess = () => {
          try {
            if (owner !== taOwner()) throw Error('Your account changed.');
            rows = get.result ?? [];
            if (update) {
              rows = update(rows);
              store.put(rows, owner);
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
