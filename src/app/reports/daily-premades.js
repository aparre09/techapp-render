const ndPresetFile='.fileorg-daily-issues.json';
const ndPresetFields={issue:['ndIssue','ndPresetIssue'],action:['ndAction','ndPresetAction'],status:['ndStatus','ndPresetStatus'],remarks:['ndRemarks','ndPresetRemarks'],recommendation:['ndRecommendation','ndPresetRecommendation']};
let ndPresetSite='',ndPresetRoot=null,ndPresetRows=[],ndPresetEdit=null,ndPresetWorking=false,ndPresetReady=false;
let ndAppliedPreset=null,ndExpandedPreset=null,ndPresetEditor=null;
function ndPresetMessage(text,error=false){for(const id of ['ndPresetMessage','ndPresetEditorMessage']){const el=$(id);el.textContent=text;el.style.color=error?'#b42318':'';if(id==='ndPresetEditorMessage')el.hidden=!text;}if(error)techToast(text,'error');else if(/^(?:Preset saved|Preset deleted|Suggestions generated|Imported \d+ premade issue)/i.test(text))techToast(text,'ok');else if(/^(?:General troubleshooting suggestions|Offline suggestions generated)/i.test(text))techToast(text,'info');}
function ndPresetReadFields(index){return {...Object.fromEntries(Object.entries(ndPresetFields).map(([key,ids])=>[key,$(ids[index]).value.trim()])),equipmentCategory:$(index?'ndPresetEquipmentCategory':'ndEquipmentCategory').value};}
const ND_STATUS_OPTIONS=Object.freeze(["Resolved","Defective","Pending"]);
for(const id of ['ndStatus','nrStatus','ndPresetStatus']){const select=$(id),value=select.value;select.replaceChildren(new Option('Select status',''),...(id==='ndPresetStatus'?[]:ND_STATUS_OPTIONS.map(s=>new Option(s,s))));ndSetStatus(select,id==='ndPresetStatus'?'':value);if(id!=='ndPresetStatus')taStatusColorDropdown(select);}
function taStatusColorDropdown(select){
 if(!select)return;
 select.classList.add('ta-status-color-dropdown');
 for(const option of select.options)if(ND_STATUS_OPTIONS.includes(option.value))option.textContent='● '+option.value;
}
function ndSetStatus(select,value){
 const raw=(['ndStatus','nrStatus'].includes(select.id)&&String(value??'')==='No Issue')?'':String(value??'');
 for(const opt of [...select.options])if(opt.dataset.legacyStatus==='true')opt.remove();
 if(raw&&!ND_STATUS_OPTIONS.includes(raw)){
  const opt=new Option(raw+' (existing)',raw);
  opt.dataset.legacyStatus='true';opt.disabled=true;if(/^no\s+issues?[.!]?$/i.test(raw.trim()))opt.hidden=true;select.add(opt);
 }
 select.value=raw;
}
function ndStatusSelect(value){
 const select=document.createElement('select');
 select.className='nd-fixed-status';
 select.add(new Option('Select status',''));
 for(const status of ND_STATUS_OPTIONS)select.add(new Option(status,status));
 ndSetStatus(select,value);
 select.addEventListener('change',()=>{if(ND_STATUS_OPTIONS.includes(select.value)||!select.value){for(const opt of [...select.options])if(opt.dataset.legacyStatus==='true')opt.remove();}});
 return select;
}
function ndPresetSetFields(values,index){for(const [key,ids] of Object.entries(ndPresetFields)){const el=$(ids[index]);if(key==='status')ndSetStatus(el,'');else el.value=values[key]||'';}taApplyPresetCategory($(index?'ndPresetEquipmentCategory':'ndEquipmentCategory'),values.equipmentCategory||'');}
function ndClearIssueDetails(fields){
 if(fields.issue.value.trim())return false;
 let changed=false;
 for(const key of ['action','remarks','recommendation']){
  if(fields[key].value!==''){fields[key].value='';changed=true;}
 }
 return changed;
}
function ndPresetDraft(issue){
 const q=String(issue||'').trim().toLowerCase();
 if(!q)return null;
 const rules=[
 [/\b(mouse|keyboard|peripherals?|touchpad)\b/,['Check the USB connections.','Restart the PC after closing any active transactions or applications.','Disconnect and reconnect the USB connectors.','Test the affected mouse or keyboard for proper operation.'],'The reported peripheral issue requires verification of the USB connections and device functionality.','Monitor the peripherals for recurring connectivity issues.'],
 [/\b(printer|printout|printing|receipt|paper jam|print head|printer head|ticket print)\b/,['Check the paper supply and printer status indicators.','Inspect for paper jams, loose connections or visible obstructions.','Clean accessible printer components according to the manufacturer’s instructions.','Perform a test print and check the output quality.'],'The reported printing issue requires verification of the paper feed, printer connectivity and print quality.','Monitor printer performance and escalate recurring faults for further inspection.'],
 [/\b(wave sensor|ir sensor|infrared|loop detector|sensor)\b/,['Inspect the sensor for obstructions, dirt or misalignment.','Check the accessible sensor connections and status indicators.','Test sensor detection under controlled conditions.','Record the test result and escalate any persistent fault.'],'Sensor detection and connection integrity require verification.','Periodically inspect the sensor area and monitor for recurring detection issues.'],
 [/\b(barrier|boom gate|gate arm)\b/,['Secure the affected lane and coordinate with the parking attendant.','Visually inspect the barrier arm, mounting hardware and visible obstructions.','Check the controller status and safety sensor indicators without bypassing safety devices.','Arrange a controlled functional test with authorized personnel.'],'The reported barrier fault requires inspection of the mechanical assembly and control signals.','Keep the lane secured if operation is unsafe and refer persistent mechanical or electrical faults to authorized maintenance personnel.'],
 [/\b(network|internet|offline|latency|wi-?fi|ethernet|lan cable|connection|connectivity|packet loss)\b/,['Check the network connection and link indicators.','Inspect accessible network cables and connections.','Verify the device network settings and test connectivity to the required service.','Record any intermittent connection or latency and coordinate with the network team.'],'The reported connectivity issue requires verification of the network link and service availability.','Monitor network stability and escalate recurring connectivity issues to the network team.'],
 [/\b(ticket dispenser|ticket machine|ticket not dispensing|not dispensing|no ticket)\b/,['Check the ticket supply and dispenser status indicators.','Inspect the ticket path for visible obstructions or misalignment.','Verify the dispenser connections and perform a controlled test transaction.','Record the result and escalate any persistent dispensing fault.'],'The ticket dispensing mechanism and device communication require verification.','Monitor ticket dispensing and arrange maintenance if the issue recurs.'],
 [/\b(autopay|auto pay|payment|cashier|transaction|cash acceptor|bill acceptor|coin acceptor|receipt mismatch)\b/,['Review the reported transaction and available device logs.','Check the terminal status and communication with the payment service.','Coordinate with the authorized operations team to verify the transaction records.','Perform an approved test or diagnostic check and document the result.'],'The reported payment or terminal issue requires verification against the transaction records and device status.','Monitor subsequent transactions and escalate discrepancies through the approved reconciliation process.'],
 [/\b(card reader|rfid|card not found|card not registered|access card|not tapping|card tap)\b/,['Check the card reader status and accessible connections.','Verify card registration or access permissions with authorized personnel.','Test the reader using an approved test card.','Document the test result and any error messages.'],'The reported card access issue requires verification of reader functionality and card registration.','Monitor card reader performance and refer registration or recurring reader faults to the responsible team.'],
 [/\b(cctv|camera|ivms|nvr|dvr)\b/,['Check the camera or recorder status indicators.','Inspect accessible power and network connections.','Verify the live view and recording availability.','Document any unavailable channels and coordinate further inspection.'],'The reported surveillance issue requires verification of device connectivity and video availability.','Monitor the affected channel and escalate persistent faults to authorized support.'],
 [/\b(pc|computer|monitor|screen|display|windows|application|software|system|terminal|login|error|freeze|frozen)\b/,['Verify the reported behavior and record any error messages.','Check the relevant device connections and application status.','Restart the affected application or device when safe and authorized.','Test the affected function and document the actual result.'],'The reported device or application issue requires verification of functionality and any associated errors.','Monitor system performance and escalate recurring faults for further diagnosis.']
 ];
 const matched=rules.find(row=>row[0].test(q));
 const [,actions,remarks,recommendation]=matched||[null,['Verify the reported issue and record the observed symptoms.','Inspect the affected equipment or application using approved troubleshooting procedures.','Perform a safe functional test and document the actual result.','Escalate the issue if further diagnosis or authorized maintenance is required.'],'The reported issue requires further verification to establish the cause and current condition.','Monitor the affected equipment or process and arrange follow-up if the issue persists.'];
 return {action:actions.map((a,i)=>`${i+1}. ${a}`).join('\n'),remarks,recommendation,matched:!!matched};
}
let ndAISetupWorking=false;
function ndAISetupControls(){for(const el of $('ndAISetupDialog').querySelectorAll('input,button'))el.disabled=ndAISetupWorking;}
function ndGeminiShow(visible){
 $('ndGeminiPanel').hidden=!visible;
 $('ndGeminiKey').value='';
}
async function ndGeminiManage(action){
 if(ndAISetupWorking||!$('ndAISetupDialog').open||$('ndGeminiPanel').hidden)return;
 if(typeof window.techGeminiKey!=='function'){$('ndGeminiState').textContent='Refresh TechApp to load Gemini setup.';return;}
 let key=action==='key-save'?$('ndGeminiKey').value.trim():'';
 if(action==='key-save'&&!key){$('ndGeminiState').textContent='Paste your Google AI Studio API key first.';$('ndGeminiKey').focus();return;}
 ndAISetupWorking=true;ndAISetupControls();
 try{
  if(action==='key-remove'&&!await techConfirm({title:'Remove saved Gemini key?',message:'This disconnects your personal Gemini key from TechApp. Existing presets and reports are unchanged.',accept:'Remove key',tone:'warning'}))return;
  if(action==='key-save'&&!await techConfirm({title:'Connect Google Gemini?',message:'Save this API key securely for your signed-in TechApp account?',notes:['Use a free-tier Google AI Studio project. If your Google project has paid billing enabled, requests may incur charges.'],accept:'Connect Gemini',tone:'info'}))return;
  $('ndGeminiState').textContent=action==='key-save'?'Verifying key with Google…':action==='key-remove'?'Removing key…':'Checking Gemini setup…';
  $('ndGeminiKey').value='';
  const result=await window.techGeminiKey(action,key);
  $('ndGeminiState').textContent=result.personal?'Your Gemini key is saved. Ready to generate suggestions.':result.configured?'Gemini is configured by the administrator.':'Gemini is not connected. Paste your API key below.';
  if(action==='key-save')techToast('Gemini connected successfully.','ok');
  if(action==='key-remove'){techToast('Saved personal Gemini key removed.','ok');}
 }catch(e){$('ndGeminiState').textContent=e.message||'Gemini setup could not be verified.';techToast($('ndGeminiState').textContent,'error');}
 finally{key='';$('ndGeminiKey').value='';ndAISetupWorking=false;ndAISetupControls();}
}
function ndGroqShow(visible){
 $('ndGroqPanel').hidden=!visible;$('ndGroqKey').value='';
}
async function ndGroqManage(action){
 if(ndAISetupWorking||!$('ndAISetupDialog').open||$('ndGroqPanel').hidden)return;
 if(typeof window.techGeminiKey!=='function'){$('ndGroqState').textContent='Refresh TechApp to load Groq AI setup.';return;}
 let key=action==='key-save'?$('ndGroqKey').value.trim():'';
 if(action==='key-save'&&!key){$('ndGroqState').textContent='Paste your Groq API key first.';$('ndGroqKey').focus();return;}
 ndAISetupWorking=true;ndAISetupControls();
 try{
  if(action==='key-remove'&&!await techConfirm({title:'Remove saved Groq key?',message:'This disconnects Groq AI from TechApp. Gemini, existing reports and presets remain unchanged.',accept:'Remove key',tone:'warning'}))return;
  if(action==='key-save'&&!await techConfirm({title:'Connect Groq AI?',message:'Save your Groq API key securely for this TechApp account?',notes:['Use a Groq free-tier account. Connecting verifies the key; generation only occurs when you choose Groq AI.'],accept:'Connect Groq AI',tone:'warning'}))return;
  $('ndGroqState').textContent=action==='key-save'?'Verifying key with Groq…':action==='key-remove'?'Removing key…':'Checking Groq AI setup…';
  $('ndGroqKey').value='';
  const result=await window.techGeminiKey(action,key,'groq');
  $('ndGroqState').textContent=result.configured?'Your Groq key is saved. Ready to generate suggestions.':'Groq AI is not connected. Paste your Groq API key below.';
  if(action==='key-save'){techToast('Groq AI connected successfully.','ok');}
  if(action==='key-remove'){techToast('Saved Groq key removed.','ok');}
 }catch(e){$('ndGroqState').textContent=e.message||'Groq AI setup could not be verified.';techToast($('ndGroqState').textContent,'error');}
 finally{key='';$('ndGroqKey').value='';ndAISetupWorking=false;ndAISetupControls();}
}
async function ndPresetGenerate(offline=false,provider='gemini'){
 const label=provider==='groq'?'Groq AI':'Gemini';
 if(ndPresetWorking||!ndPresetReady||$('ndPresetEditorDialog').hidden)return;
 const issue=$('ndPresetIssue').value.trim();
 if(!issue){ndPresetMessage('Enter an issue first, then generate suggestions.',true);$('ndPresetIssue').focus();return;}
 if(issue.length>1000){ndPresetMessage('Limit the issue description to 1,000 characters.',true);return;}
 const keys=['action','remarks','recommendation'],existing=keys.some(k=>$(ndPresetFields[k][1]).value.trim());
 ndPresetWorking=true;ndPresetControls();
 try{
  if(!offline){
   const accepted=await techConfirm({title:existing?'Replace suggestions with '+label+'?':'Generate with '+label+'?',subtitle:'Premade Issues · Edit preset',message:'Send only this issue description to '+label+' for troubleshooting suggestions?',notes:[provider==='groq'?'Use non-confidential descriptions only. Groq free-tier quotas apply; paid plans may incur charges.':'Use non-confidential descriptions only. Google’s free tier may use submitted content to improve its products.',...(existing?['Existing Action Taken, Remarks and Recommendation will be replaced only if generation succeeds.']:[]),'Issue and Status remain unchanged. Review proposed actions before saving.'],accept:'Generate with '+label,tone:provider==='groq'?'warning':'info'});
   if(!accepted)return;
  }else if(existing&&!await techConfirm({title:'Replace with offline suggestions?',message:'Use basic keyword-based templates instead of Gemini? Existing suggestions will be replaced.',accept:'Use offline suggestions',tone:'warning'}))return;
  if(!offline&&typeof window.techGeneratePresetSuggestions!=='function')throw Error(label+' connection is unavailable. Refresh TechApp and try again.');
  ndPresetMessage(offline?'Preparing offline suggestions…':'Generating suggestions with '+label+'…');
  const generateButton=provider==='groq'?'ndPresetGroq':'ndPresetGenerate';$(generateButton).setAttribute('aria-busy',String(!offline));
  const draft=offline?ndPresetDraft(issue):await window.techGeneratePresetSuggestions(issue,provider);
  if(!$('ndPresetDialog').open||$('ndPresetEditorDialog').hidden||$('ndPresetIssue').value.trim()!==issue)return;
  for(const k of keys)$(ndPresetFields[k][1]).value=k==='action'?draft[k].split(/\r?\n/).map(line=>line.replace(/^\s*(?:(?:\d+[.)]|[-*•])\s*)+/,'').trim()).filter(Boolean).join('\n'):draft[k];
  ndPresetMessage(offline?'Offline suggestions generated (basic templates). Review carefully before saving.':'Suggestions generated with '+label+'. Verify the proposed actions, remarks and recommendation before saving. Status remains manual.');
 }catch(e){ndPresetMessage((e.message||'Unable to generate suggestions.').replace(/(?:Open|open) (Gemini|Groq) setup in Manual Upload\.?/g,'Open $1 setup in your profile.')+' Existing entries are unchanged. Check AI setup in your profile or use offline suggestions.',true);}
 finally{ndPresetWorking=false;$('ndPresetGenerate').removeAttribute('aria-busy');$('ndPresetGroq').removeAttribute('aria-busy');ndPresetControls();}
}
function ndPresetReset(){$('ndPresetGenerateTools').hidden=false;ndPresetEdit=null;ndPresetSetFields({},1);$('ndPresetFormTitle').textContent='Add premade issue';$('ndPresetSaveLabel').textContent='Save preset';$('ndPresetReset').textContent='Cancel';}
function ndPresetControls(){const disabled=ndPresetWorking||!ndPresetReady;for(const el of document.querySelectorAll('#ndPresetDialog input,#ndPresetDialog textarea,#ndPresetDialog select,#ndPresetDialog button'))el.disabled=['ndPresetClose','ndPresetEditorClose','ndPresetReset'].includes(el.id)?ndPresetWorking:disabled;}
function ndPresetShowEditor(p=null){if(!p||ndPresetWorking||!ndPresetReady||!$('ndPresetDialog').open)return;ndPresetReset();ndPresetMessage('');if(p){$('ndPresetGenerateTools').hidden=false;ndPresetEdit=p.id;ndPresetSetFields(p,1);$('ndPresetFormTitle').textContent='Edit premade issue';$('ndPresetSaveLabel').textContent='Save changes';}ndPresetRender();ndPresetSetEditorVisible(true);$('ndPresetIssue').focus({preventScroll:true});if(matchMedia('(max-width:760px)').matches)$('ndPresetEditorDialog').scrollIntoView({block:'start'});}
function ndPresetSetEditorVisible(visible){$('ndPresetEditorDialog').hidden=!visible;$('ndPresetDialog').classList.toggle('nd-has-editor',visible);}
function ndPresetCloseEditor(){if(ndPresetWorking)return;ndPresetSetEditorVisible(false);ndPresetReset();ndPresetMessage('');ndPresetRender();$('ndPresetSearch').focus();}

function ndPresetValidate(data){if(!Array.isArray(data)||data.some(p=>!p||typeof p.id!=='string'||!p.id||Object.keys(ndPresetFields).some(k=>typeof p[k]!=='string')||!p.issue.trim()||(p.equipmentCategory!==undefined&&typeof p.equipmentCategory!=='string'))||new Set(data.map(p=>p.id)).size!==data.length)throw Error('Invalid preset storage. Your existing file has not been overwritten.');return data.map(p=>({...p,status:'',equipmentCategory:p.equipmentCategory||''}));}
async function ndPresetRead(dir){for await(const [name,h] of dir.entries()){if(name!==ndPresetFile)continue;if(h.kind!=='file')throw Error('Preset storage path is not a file.');return ndPresetValidate(JSON.parse(await (await h.getFile()).text()));}return [];}
const ndImportFields=['issue','action','status','remarks','recommendation'];
const ndImportLabels={issue:'Issue',action:'Action Taken',status:'Status',remarks:'Remarks',recommendation:'Recommendation'};
/* Utility extracted: ndImportKey */
function ndParseIncidentLines(lines){
 const result=[];let current=null,field=null;
 const empty=()=>Object.fromEntries(ndImportFields.map(k=>[k,'']));
 const finish=()=>{if(current?.issue.trim())result.push(current);current=null;field=null;};
 const append=(value)=>{value=value.replace(/^[\s]*[-–—•]\s+/,'').trim();if(value&&current&&field)current[field]+=(current[field]?'\n':'')+value;};
 const labels=[['issue',/^(?:issue\s*\/\s*s|issue\s*\(s\)|issues?)\s*(?::\s*(.*)|\s*)$/i],['action',/^action\s+taken\s*(?::\s*(.*)|\s*)$/i],['status',/^status\s*(?::\s*(.*)|\s*)$/i],['remarks',/^remarks?\s*(?::\s*(.*)|\s*)$/i],['recommendation',/^recommendations?\s*(?::\s*(.*)|\s*)$/i]];
 for(const raw of lines){const line=String(raw||'').trim();if(!line)continue;
  if(/^(?:prepared\s+by|noted\s+by|signature\s+over\s+printed\s+name)(?:\s*:|\s*$)/i.test(line)){finish();break;}
  if(/^location\s*:/i.test(line)){finish();continue;}
  let matched=false;for(const [key,re] of labels){const m=re.exec(line);if(!m)continue;matched=true;if(key==='issue'){finish();current=empty();field='issue';}else if(current)field=key;else break;if(current)append(m[1]||'');break;}
  if(!matched&&current&&field)append(line);
 }
 finish();return result;
}
async function ndReadWordIssues(file){
 if(!/\.docx$/i.test(file.name))throw Error('Choose a DOCX Word file.');
 if(file.size>25*1024*1024)throw Error('Word file exceeds 25 MB.');
 const zip=await JSZip.loadAsync(await file.arrayBuffer()),part=zip.file('word/document.xml');if(!part)throw Error('No Word document body found.');
 const raw=await part.async('string');if(raw.length>8*1024*1024)throw Error('Word document text is too large.');
 const xml=new DOMParser().parseFromString(raw,'application/xml');if(xml.getElementsByTagName('parsererror').length)throw Error('Invalid Word XML.');
 const body=xml.getElementsByTagNameNS(WORD_NS,'body')[0];if(!body)throw Error('Word document body not found.');
 const lines=[];for(const child of body.children){if(child.namespaceURI!==WORD_NS||child.localName!=='p')continue;
 let text='';for(const node of child.getElementsByTagNameNS(WORD_NS,'*')){if(node.localName==='t')text+=node.textContent;else if(node.localName==='tab')text+='\t';else if(node.localName==='br'||node.localName==='cr')text+='\n';}
 lines.push(...text.split(/\r?\n/));}
 const rows=ndParseIncidentLines(lines);if(!rows.length)throw Error('No labeled Issue or Issue/s section found in the report body.');return rows;
}
function ndMergeImportedPresets(existing,selected,makeId){const keys=new Set(existing.map(p=>ndImportKey(p.issue))),rows=[...existing];let added=0,skipped=0;
 for(const candidate of selected){const key=ndImportKey(candidate.issue);if(!key||keys.has(key)){skipped++;continue;}const fields=Object.fromEntries(ndImportFields.map(k=>[k,String(candidate[k]||'').trim()]));rows.push({id:makeId(),...fields,status:''});keys.add(key);added++;}
 return {rows,added,skipped};
}
let ndImportCandidates=[],ndImportSaving=false,ndImportSite='';
function ndImportControls(){const selected=ndImportCandidates.filter(p=>p.selected).length;$('ndImportSave').disabled=ndImportSaving||!selected;$('ndImportSave').textContent=ndImportSaving?'Saving…':'Import selected ('+selected+')';$('ndImportClose').disabled=$('ndImportCancel').disabled=ndImportSaving;for(const input of $('ndImportList').querySelectorAll('input'))input.disabled=ndImportSaving||input.dataset.duplicate==='true';}
function ndImportClose(){if(ndImportSaving)return;if($('ndImportDialog').open)$('ndImportDialog').close();ndImportCandidates=[];ndImportSite='';ndPresetWorking=false;ndPresetRender();}
function ndImportRender(){const host=$('ndImportList');host.replaceChildren();for(const p of ndImportCandidates){const card=element('article',undefined,'nd-import-card'),label=element('label'),check=element('input');check.type='checkbox';check.checked=p.selected;check.dataset.duplicate=String(p.duplicate);check.onchange=()=>{p.selected=check.checked;ndImportControls();};label.append(check,element('span',p.values.issue));card.append(label,element('small',p.file+(p.duplicate?' · Already saved or repeated in this batch':' · Ready to import')));const dl=element('dl');for(const k of ndImportFields.slice(1)){dl.append(element('dt',ndImportLabels[k]),element('dd',p.values[k]||'Blank'));}card.append(dl);host.append(card);}ndImportControls();}
async function ndImportPrepare(files){
 if(!files.length||ndPresetWorking||!ndPresetReady||!$('ndPresetDialog').open)return;
 if(files.length>30){ndPresetMessage('Select up to 30 Word reports at a time.',true);return;}
 ndPresetWorking=true;ndPresetControls();ndPresetMessage('Reading Word documents…');ndImportSite=ndPresetSite;ndImportCandidates=[];const errors=[],seen=new Set(ndPresetRows.map(p=>ndImportKey(p.issue)));
 try{for(const f of files){try{for(const values of await ndReadWordIssues(f)){const key=ndImportKey(values.issue),duplicate=seen.has(key);seen.add(key);ndImportCandidates.push({file:f.name,values,duplicate,selected:!duplicate});}}catch(e){errors.push(f.name+': '+e.message);}}
 if(!ndImportCandidates.length){ndPresetMessage(errors.join(' / ')||'No premade issues found.',true);ndImportClose();return;}
 $('ndImportScope').textContent=ndImportSite+' · '+ndImportCandidates.length+' extracted issue(s)';$('ndImportErrors').textContent=errors.join('\n');$('ndImportErrors').hidden=!errors.length;$('ndImportStatus').textContent='';ndImportRender();$('ndImportDialog').showModal();ndPresetMessage('');
 }catch(e){ndPresetMessage('Import failed: '+e.message,true);ndImportClose();}
}
async function ndImportSaveSelected(){
 if(ndImportSaving||!ndPresetReady||!$('ndImportDialog').open||ndImportSite!==ndPresetSite||root!==ndPresetRoot)return;
 const selected=ndImportCandidates.filter(p=>p.selected).map(p=>p.values);if(!selected.length)return;const site=ndImportSite;
 ndImportSaving=true;ndImportControls();$('ndImportStatus').textContent='Saving to the shared database…';
 try{
 const result=await browserTransaction('readwrite',async store=>{
  const dir=await idbResult(store.getMeta(site));if(!dir||dir.kind!=='directory'||dir.parent!=='')throw Error('Site no longer exists. Reopen Premade Issues.');
  const path=site+'/'+ndPresetFile,old=await idbResult(store.get(path));
  if(old&&old.kind!=='file')throw Error('Preset storage path is not a file.');
  const existing=old?ndPresetValidate(JSON.parse(await old.blob.text())):[];
  const merged=ndMergeImportedPresets(existing,selected,browserEntryId);
  if(merged.added){const record={path,parent:site,name:ndPresetFile,kind:'file',id:old?.id||browserEntryId(),modified:Math.max(Date.now(),(old?.modified||0)+1),blob:new Blob([JSON.stringify(merged.rows,null,2)],{type:'application/json'})};await idbResult(store.put(record));}
  return merged;
 },'fast-report');
 ndPresetRows=result.rows;ndImportSaving=false;ndImportClose();$('ndPresetSearch').value='';ndPresetRender();ndPresetMessage('Imported '+result.added+' premade issue(s) to '+site+'. '+result.skipped+' duplicate(s) skipped. Existing presets preserved.');
 }catch(e){$('ndImportStatus').textContent='Import could not be confirmed: '+e.message;techToast($('ndImportStatus').textContent,'error');ndImportSaving=false;ndImportControls();}
}
$('ndImportChoose').onclick=()=>{if(!ndPresetWorking&&ndPresetReady)$('ndImportFiles').click();};
$('ndImportFiles').onchange=()=>{const files=[...$('ndImportFiles').files];$('ndImportFiles').value='';void ndImportPrepare(files);};
$('ndImportClose').onclick=$('ndImportCancel').onclick=ndImportClose;
$('ndImportDialog').addEventListener('cancel',e=>{e.preventDefault();ndImportClose();});
$('ndImportSave').onclick=ndImportSaveSelected;

const ND_PRESET_ICONS={"list": "<svg aria-hidden=\"true\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 6h16M4 12h16M4 18h10M18 15v6m-3-3h6\"/></svg>", "plus": "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 5v14M5 12h14\"/></svg>", "search": "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M21 21l-4.5-4.5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0z\"/></svg>", "copy": "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8 8h12v12H8zM16 8V4H4v12h4\"/></svg>", "folder": "<svg aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 6h7l2 2h9v12H3z\"/></svg>", "use": "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m5 12 4 4L19 6\"/></svg>", "edit": "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m16 3 5 5L8 21H3v-5L16 3zM13 6l5 5\"/></svg>", "delete": "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5\"/></svg>", "save": "<svg aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 3h13l4 4v14H3V3h1zM7 3v6h10V3M7 21v-8h10v8\"/></svg>"};
function ndPresetRender(){
 const list=$('ndPresetList'),q=$('ndPresetSearch').value.trim().toLowerCase();list.replaceChildren();
 const rows=ndPresetRows.filter(p=>Object.keys(ndPresetFields).some(k=>p[k].toLowerCase().includes(q)));
 $('ndPresetCount').textContent=q?`${rows.length} of ${ndPresetRows.length} saved`:`${ndPresetRows.length} saved ${ndPresetRows.length===1?'preset':'presets'}`;
 if(!rows.length){const empty=document.createElement('div');empty.className='nd-empty';const icon=document.createElement('span');icon.innerHTML=ND_PRESET_ICONS.list;const title=document.createElement('strong');title.textContent=ndPresetWorking?'Loading presets…':!ndPresetReady?'Presets unavailable':q?'No matching presets':'No premade issues yet';const hint=document.createElement('span');hint.className='muted';hint.textContent=q?'Try another search.':!ndPresetReady?'Check the message below.':'Use Save Premade in Daily Report or Auto Upload to import Word reports.';empty.append(icon,title,hint);list.append(empty);}
 for(const p of rows){const card=document.createElement('article');card.className='nd-preset-row'+(ndPresetEdit===p.id?' is-editing':'');
 const head=document.createElement('button');head.type='button';head.className='nd-preset-head';const title=document.createElement('strong');title.textContent=p.issue;head.append(title);const chevron=document.createElement('span');chevron.innerHTML='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';head.append(chevron);const top=document.createElement('div');top.className='nd-preset-top';const quick=document.createElement('button');quick.type='button';quick.className='nd-quick-use';quick.innerHTML=ND_PRESET_ICONS.use;quick.title='Use preset';quick.setAttribute('aria-label','Quick use: '+p.issue);quick.onclick=()=>ndPresetApply(p);top.append(head,quick);card.append(top);
 const details=document.createElement('div');details.className='nd-preset-expanded';details.hidden=ndExpandedPreset!==p.id;head.setAttribute('aria-expanded',String(!details.hidden));head.onclick=()=>{const expand=details.hidden;ndExpandedPreset=expand?p.id:null;for(const other of list.querySelectorAll('.nd-preset-row')){const h=other.querySelector('.nd-preset-head'),d=other.querySelector('.nd-preset-expanded');const show=other===card&&expand;h.setAttribute('aria-expanded',String(show));d.hidden=!show;}};
 const populated=[['Action Taken',p.action],['Status','Select status'],['Remarks',p.remarks],['Recommendation',p.recommendation]].filter(x=>x[1]);
 if(populated.length){const dl=document.createElement('dl');for(const [label,val] of populated){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=val;dl.append(dt,dd);}details.append(dl);}else{const hint=document.createElement('p');hint.className='nd-no-details';hint.textContent='No additional details saved.';details.append(hint);}
 const actions=document.createElement('div');actions.className='nd-card-actions';
 for(const [label,icon,fn] of [['Use preset','use',()=>ndPresetApply(p)],['Edit','edit',()=>ndPresetShowEditor(p)],['Delete','delete',async()=>{if(await techConfirm({"title":"Delete premade issue?","message":"This saved preset will be removed. Existing reports will not change.","accept":"Delete preset","tone":"danger"}))ndPresetChange('delete',p.id);}]]){const b=document.createElement('button');b.type='button';b.innerHTML=ND_PRESET_ICONS[icon];b.setAttribute('aria-label',label);b.title=label;if(label==='Use preset'){b.className='primary';b.append(document.createTextNode(label));}else b.className='nd-icon-action'+(label==='Delete'?' nd-delete':'');b.onclick=fn;actions.append(b);}details.append(actions);card.append(details);list.append(card);}
 ndPresetControls();
}
async function ndPresetOpen(editor=null){if((editor?(busy||nrWorking):nrFormBlocked())||ndPresetWorking||$('ndPresetDialog').open)return;if(editor){if(editor!==editSession||editorWorking||!editor.dailyPresetGroups)return;}else if($('nrType').value!=='DAILY-REPORT')return;const site=editor?editor.q.savedRow.site:$('nrSite').value;if(!root||!sites.includes(site)||taDeleteJob?.site===site){if(editor)editorStatus('Select a registered site first.','error');else nrMessage('Select a registered site first.',true);return;}ndPresetEditor=editor;ndPresetSite=site;ndPresetRoot=root;taBindCategoryAuto($('ndPresetEquipmentCategory'),$('ndPresetIssue'));void taLoadCategorySelect($('ndPresetEquipmentCategory'),site,'');ndPresetReady=false;ndPresetWorking=true;ndPresetRows=[];ndExpandedPreset=null;ndPresetSetEditorVisible(false);ndPresetReset();$('ndPresetSearch').value='';$('ndPresetTitle').textContent=site+' · Premade issues';ndPresetMessage('Loading presets…');ndPresetRender();$('ndPresetDialog').showModal();try{ndPresetRows=await ndPresetRead(await ndPresetRoot.getDirectoryHandle(site));ndPresetReady=true;ndPresetMessage('');}catch(e){ndPresetMessage('Could not load presets: '+e.message,true);}finally{ndPresetWorking=false;ndPresetRender();}}
function ndPresetSame(a,b){return !!a&&!!b&&a.id===b.id&&Object.keys(ndPresetFields).every(k=>a[k]===b[k])&&(a.equipmentCategory||'')===(b.equipmentCategory||'');}
function ndPresetSaveError(e){return e?.network||/failed to fetch|network request|networkerror|load failed|timed out/i.test(e?.message||'')?'Connection interrupted while saving. Your draft is still here. Reconnect and retry Save Premade or Save changes.':(e?.message||'Save could not be confirmed. Your draft is still here.');}
async function ndPresetFindMatch(site,issue,original=null){
 return browserTransaction('readwrite',async store=>{
  const dir=await idbResult(store.getMeta(site));if(!dir||dir.kind!=='directory'||dir.parent!=='')throw Error('Site no longer exists.');
  const old=await idbResult(store.get(site+'/'+ndPresetFile));if(old&&old.kind!=='file')throw Error('Preset storage path is not a file.');
  const rows=old?ndPresetValidate(JSON.parse(await old.blob.text())):[];
  if(original?.id){const found=rows.find(p=>p.id===original.id);if(!found)throw Error('The original preset no longer exists. Select another preset or start a new issue.');if(!ndPresetSame(found,original))throw Error('The original preset changed on another device. Select it again before updating.');if(rows.some(p=>p.id!==found.id&&ndImportKey(p.issue)===ndImportKey(issue)))throw Error('Another preset already uses this issue. Choose a different issue name.');return found;}
  const matches=rows.filter(p=>ndImportKey(p.issue)===ndImportKey(issue));
  if(matches.length>1)throw Error('Multiple matching presets exist. Choose the specific preset in Premade Issues and edit it.');
  return matches[0]||null;
 },'preset-write');
}
async function ndPresetWrite(site,kind,id,values,expected=null){
 return browserTransaction('readwrite',async store=>{
   const dir=await idbResult(store.getMeta(site));if(!dir||dir.kind!=='directory'||dir.parent!=='')throw Error('Site no longer exists.');
   const path=site+'/'+ndPresetFile,old=await idbResult(store.get(path));if(old&&old.kind!=='file')throw Error('Preset storage path is not a file.');
   const rows=old?ndPresetValidate(JSON.parse(await old.blob.text())):[];
   if(id!==null&&!rows.some(p=>p.id===id))throw Error('This preset no longer exists. Close and reopen the list.');
   if(expected&&!ndPresetSame(rows.find(p=>p.id===id),expected))throw Error('This preset changed on another device. Review the latest version before overwriting.');
   if(kind==='save'){
    if(!values.issue)throw Error('Enter an issue first.');
    if(rows.some(p=>p.id!==id&&ndImportKey(p.issue)===ndImportKey(values.issue)))throw Error('An identical issue is already saved. Edit the existing preset or use a different issue.');
    if(id===null)rows.push({id:browserEntryId(),...values,status:''});else rows[rows.findIndex(p=>p.id===id)]={id,...values,status:''};
   }else rows.splice(rows.findIndex(p=>p.id===id),1);
   await idbResult(store.put({path,parent:site,name:ndPresetFile,kind:'file',id:old?.id||browserEntryId(),modified:Math.max(Date.now(),(old?.modified||0)+1),blob:new Blob([JSON.stringify(rows,null,2)],{type:'application/json'})}));return rows;
  },'preset-write');
}
async function ndPresetChange(kind,id=null,values=null){
 if(ndPresetWorking||!ndPresetReady||root!==ndPresetRoot)return;
 ndPresetWorking=true;ndPresetControls();const site=ndPresetSite,owner=taOwner();const deleting=kind==='delete';const job=deleting?taDeleteBegin('Deleting premade issue…'):null;if(deleting&&!job){ndPresetWorking=false;ndPresetControls();return;}if(deleting)$('ndPresetDialog').close();
 try{
  const expected=id===null?null:ndPresetRows.find(p=>p.id===id)||null;
  const rows=await ndPresetWrite(site,kind,id,values,expected);
  if(owner===taOwner()){ndPresetRows=rows;ndPresetSetEditorVisible(false);ndPresetReset();ndPresetMessage(kind==='delete'?'Preset deleted.':'Preset saved.');}
 }catch(e){ndPresetMessage('Could not save presets: '+ndPresetSaveError(e),true);}finally{ndPresetWorking=false;ndPresetRender();if(job)taDeleteEnd(job);}
}

function ndReportContext(session=null){
 if(busy||nrWorking||ndPresetWorking||wordConfirmPending||$('ndPresetDialog').open||!root)return null;
 if(session){if(session!==editSession||editorWorking||!session.dailyPresetGroups)return null;}
 else if(editSession||$('nrType').value!=='DAILY-REPORT'||$('ndIssue').closest('.page').hidden)return null;
 const site=session?session.q.savedRow.site:$('nrSite').value,storage=root,serial=nrToken;
 if(!sites.includes(site))return null;
 const fields=session?Object.fromEntries(Object.entries(session.dailyPresetGroups).map(([k,g])=>[k,g.input])):Object.fromEntries(Object.entries(ndPresetFields).map(([k,ids])=>[k,$(ids[0])]));
 const read=()=>({...Object.fromEntries(Object.entries(fields).map(([k,el])=>[k,el.value.trim()])),equipmentCategory:session?(session.equipmentCategoryInput?.value||''):$('ndEquipmentCategory').value});
 const current=()=>root===storage&&sites.includes(site)&&(session?session===editSession&&session.q.savedRow.site===site:!editSession&&serial===nrToken&&$('nrSite').value===site&&$('nrType').value==='DAILY-REPORT'&&!$('ndIssue').closest('.page').hidden);
 const message=(msg,error=false,success=false)=>{if(session)editorStatus(msg,error?'error':success?'ok':'');else{nrMessage(msg,error);if(success)techToast(msg,'ok');}};
 const lock=()=>{if(session){editorBusy(true);return ()=>{if(session===editSession)editorBusy(false);};}nrWorking=true;const controls=[...document.querySelectorAll('[data-page="new-report"] input,[data-page="new-report"] select,[data-page="new-report"] textarea,[data-page="new-report"] button')],prior=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);return ()=>{controls.forEach((el,i)=>el.disabled=prior[i]);nrWorking=false;};};
 return {site,fields,read,current,message,lock};
}
async function ndReportGenerate(provider,session=null){
 const c=ndReportContext(session);if(!c)return;
 const before=c.read(),issue=before.issue,label=provider==='groq'?'Groq AI':'Gemini AI',keys=['action','remarks','recommendation'];
 if(!issue){c.message('Enter an issue first.',true);c.fields.issue.focus();return;}
 if(issue.length>1000){c.message('Limit the issue to 1,000 characters.',true);return;}
 const release=c.lock();let applied=false;
 try{
  if(!await techConfirm({title:keys.some(k=>before[k])?'Replace suggestions with '+label+'?':'Generate with '+label+'?',subtitle:'Daily Report · '+c.site,message:'Send only the issue description to '+label+' for troubleshooting suggestions?',notes:['Do not submit confidential information. Free-tier quotas and provider data policies apply.','Only Action Taken, Remarks and Recommendation will change after a successful response.','Review proposed actions and verify what was actually done before saving.'],accept:'Generate suggestions',tone:'info'}))return;
  if(!c.current()||keys.some(k=>c.read()[k]!==before[k])||c.read().issue!==issue)return;
  if(typeof window.techGeneratePresetSuggestions!=='function')throw Error('AI connection unavailable. Refresh TechApp.');
  c.message('Generating suggestions with '+label+'…');
  const draft=await window.techGeneratePresetSuggestions(issue,provider);
  if(!c.current()||c.read().issue!==issue||keys.some(k=>c.read()[k]!==before[k]))return;
  const values={...draft,action:draft.action.split(/\r?\n/).map(line=>line.replace(/^\s*(?:(?:\d+[.)]|[-*•])\s*)+/,'').trim()).filter(Boolean).join('\n')};
  if(!keys.every(k=>typeof values[k]==='string'&&values[k].trim()))throw Error('Invalid AI suggestions.');
  for(const k of keys)c.fields[k].value=values[k];
  applied=true;c.message('Suggestions generated with '+label+'. Review before saving.',false,true);
 }catch(e){if(c.current())c.message((e.message||'AI generation failed.').replace(/(?:Open|open) (Gemini|Groq) setup in Manual Upload\.?/g,'Open $1 setup in your profile.')+' Existing details are unchanged. Check AI setup in your profile.',true);}
 finally{release();if(applied&&session&&session===editSession){updateEditorCount();queueLivePreview(session,0);}}
}
async function ndReportSavePremade(session=null){
 const c=ndReportContext(session);if(!c)return;
 const values=c.read();
 if(!values.issue){c.message('Enter an issue before saving a preset.',true);c.fields.issue.focus();return;}
 const release=c.lock();
 try{
  c.message('Checking saved premade issues…');
  const original=session?session.dailyAppliedPreset:ndAppliedPreset;
  const renamed=!!original&&ndImportKey(original.issue)!==ndImportKey(values.issue);
  const match=await ndPresetFindMatch(c.site,values.issue,renamed?null:original);
  if(!c.current()||Object.keys(values).some(k=>c.read()[k]!==values[k]))return;
  if(!await techConfirm({title:match?'Update existing premade issue?':renamed?'Save as new premade issue?':'Save premade issue?',subtitle:'Saved presets · '+c.site,name:values.issue,type:'Daily Report preset',message:match?'This issue is already saved. Update that preset with the current Issue, Action Taken, Remarks and Recommendation? Status will remain unselected.':renamed?'Save the changed issue and current details as a separate premade issue? Status will remain unselected.':'Save the current Issue, Action Taken, Remarks and Recommendation as a reusable preset? Status will remain unselected.',notes:[...(renamed?['Original issue: '+original.issue,'New issue: '+values.issue,'Your original premade issue will remain unchanged.']:[]),...(match?['Only the matching preset will be updated. No duplicate will be created.']:[]),'Your current report and other presets will remain unchanged.'],accept:match?'Update Premade':renamed?'Save as New':'Save Premade',tone:match?'warning':'info'})){if(c.current())c.message('Preset save cancelled.');return;}
  if(!c.current()||Object.keys(values).some(k=>c.read()[k]!==values[k]))return;
  const rows=await ndPresetWrite(c.site,'save',match?.id??null,values,match);
  const saved=rows.find(p=>ndImportKey(p.issue)===ndImportKey(values.issue));
  if(!saved||!Object.keys(ndPresetFields).every(k=>saved[k]===(k==='status'?'':values[k]))||(saved.equipmentCategory||'')!==(values.equipmentCategory||''))throw Error('The updated preset could not be verified. Reopen Premade Issues before retrying.');
  if(root===ndPresetRoot&&ndPresetSite===c.site)ndPresetRows=rows;
  if(c.current()){
   if(session)session.dailyAppliedPreset={...saved};else ndAppliedPreset={...saved};
   c.message(match?'Premade updated: Action Taken, Remarks and Recommendation saved. Status remains unselected.':'Premade issue saved to '+c.site+' presets.',false,true);
  }
 }catch(e){if(c.current())c.message('Could not save preset: '+ndPresetSaveError(e),true);}
 finally{release();}
}
async function ndPresetApplyValues(p,fromSuggestion=false){if(nrFormBlocked()||$('nrType').value!=='DAILY-REPORT'||!root||!sites.includes($('nrSite').value))return false;const current=ndPresetReadFields(0);if(Object.keys(ndPresetFields).some(k=>(!fromSuggestion||k!=='issue')&&current[k]&&current[k]!==p[k])&&!await techConfirm({"title":"Apply premade issue?","message":"Replace the current Issue, Action Taken, Status, Remarks and Recommendation with this preset.","accept":"Apply preset","tone":"warning"}))return false;ndPresetSetFields(p,0);ndAppliedPreset={...p};nrMessage('Premade issue applied. You can still edit the report before creating it.');return true;}
async function ndPresetApply(p){if(!ndPresetReady||ndPresetWorking||root!==ndPresetRoot)return;const s=ndPresetEditor;if(!s){if($('nrSite').value===ndPresetSite&&await ndPresetApplyValues(p))$('ndPresetDialog').close();return;}if(s!==editSession||editorWorking||s.q.savedRow.site!==ndPresetSite||wordConfirmPending)return;
 await dailyEditorUsePreset(s,p,false);
}
async function dailyEditorUsePreset(s,p,suggestion=false){if(s!==editSession||editorWorking||wordConfirmPending)return false;const fields=s.dailyPresetGroups;const changes=Object.entries(fields).some(([k,g])=>(!suggestion||k!=='issue')&&g.input.value.trim()&&g.input.value!==(p[k]||''));
 if(changes&&!await confirmWordAction({title:'Apply premade issue?',subtitle:'Update the current Daily Report.',name:p.issue,type:'Saved preset · '+s.q.savedRow.site,message:'Replace Issue, Action Taken, Status, Remarks and Recommendation with this preset?',notes:['Date of Service, Daily Task and Location will stay unchanged.','The report is not saved until you apply edits.'],accept:'Use preset'}))return;
 if(s!==editSession||editorWorking||(!suggestion&&(s!==ndPresetEditor||!$('ndPresetDialog').open)))return false;
 for(const [k,g] of Object.entries(fields)){if(k==='status'&&g.input.tagName==='SELECT')ndSetStatus(g.input,'');else g.input.value=p[k]||'';}
 if(s.equipmentCategoryInput)taApplyPresetCategory(s.equipmentCategoryInput,p.equipmentCategory||'');s.dailyAppliedPreset={...p};updateEditorCount();queueLivePreview(s,0);editorStatus('Premade issue applied. Review the live preview, then apply edits to save.');s.dailySuggestClose?.();if(!suggestion)$('ndPresetDialog').close();return true;
}
async function attachDailyEditorPresets(s){
 if(!s.q.savedRow||savedReportType(s.q.savedRow)!=='DAILY-REPORT')return;
 const site=s.q.savedRow.site,storage=root,groups=s.parts.flatMap(p=>p.groups);
 // The report's actual site, not the currently selected Create Report site.
 const names={issue:'Issue',action:'Action Taken',status:'Status',remarks:'Remarks',recommendation:'Recommendation'},fields={};for(const [k,label] of Object.entries(names)){const matches=groups.filter(g=>g.field===label);if(matches.length!==1)return;fields[k]=matches[0];}
 const statusGroup=fields.status,oldStatus=statusGroup.input,statusSelect=ndStatusSelect(oldStatus.value);statusSelect.id=oldStatus.id||'editorDailyStatus';statusSelect.setAttribute('aria-label','Status');statusSelect.disabled=oldStatus.disabled;oldStatus.replaceWith(statusSelect);statusGroup.input=statusSelect;taStatusColorDropdown(statusSelect);statusSelect.addEventListener('change',()=>{if(s===editSession){updateEditorCount();queueLivePreview(s);}});s.dailyPresetGroups=fields;s.dailyAppliedPreset=null;
 const wrap=element('div',undefined,'editor-preset-wrap');const row=fields.issue.row,input=fields.issue.input;row.before(wrap);wrap.append(row);const button=element('button',undefined,'editor-premade-button');button.type='button';button.innerHTML=ND_PRESET_ICONS.list;button.append(document.createTextNode('Premade Issues'));button.onclick=()=>{close();ndPresetOpen(s);};const toolbar=element('div',undefined,'editor-report-preset-actions');const save=element('button','Save Premade','editor-premade-button nd-save-premade');save.type='button';save.onclick=()=>{close();void ndReportSavePremade(s);};toolbar.append(button,save);const ai=element('div',undefined,'nd-report-ai-actions');for(const [provider,label] of [['gemini','Generate with Gemini AI'],['groq','Generate with Groq AI']]){const b=element('button',label);b.type='button';b.dataset.aiProvider=provider;b.onclick=()=>{close();void ndReportGenerate(provider,s);};ai.append(b);}wrap.append(ai,toolbar);
 const list=element('div',undefined,'editor-issue-suggestions');list.id='editorIssueSuggestions';list.hidden=true;list.setAttribute('role','listbox');list.setAttribute('aria-label','Matching premade issues');row.append(list);input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
 const normalized=v=>ndImportKey(v);
 const controller=ndStableSuggestions({input,list,context:()=>({site,storage}),active:()=>s===editSession&&storage===root&&!editorWorking,applied:()=>s.dailyAppliedPreset,use:p=>dailyEditorUsePreset(s,p,true)});
 function close(){controller.close();}s.dailySuggestClose=close;
 input.addEventListener('input',()=>{if(!input.value.trim()){s.dailyAppliedPreset=null;const inputs=Object.fromEntries(Object.entries(fields).map(([k,g])=>[k,g.input]));if(ndClearIssueDetails(inputs)){updateEditorCount();queueLivePreview(s);editorStatus('Issue cleared. Action Taken, Remarks and Recommendation cleared.');}}});
 // Recognize a saved report that was previously populated with an existing preset.
 try{const rows=await ndPresetRead(await storage.getDirectoryHandle(site));const p=rows.find(p=>normalized(p.issue)===normalized(input.value));if(s===editSession&&p&&!s.dailyAppliedPreset&&normalized(input.value)===normalized(p.issue))s.dailyAppliedPreset={...p};}catch{}
}
