// Site-specific reusable Daily Report incidents, stored separately from site settings.

const NT_PRESET_FILE='.fileorg-technical-subjects.json';
const NT_FIELDS=['subject','causes','action','recommendation','status','remarks'];
const NT_CATEGORY_FIELD='equipmentCategory';
let ntRows=[],ntSite='',ntEpoch=0,ntLoading=false,ntSearchTimer,ntAppliedPreset=null;
/* Utility extracted: ntKey */
/* Utility extracted: ntModeValue */
/* Utility extracted: ntHasCauses */
/* Utility extracted: ntPresetMode */
/* Utility extracted: ntModeLabel */
/* Utility extracted: ntModeEligible */
/* Utility extracted: ntSubjectTokens */
/* Utility extracted: ntSubjectPolarity */
/* Utility extracted: ntWordNear */
/* Utility extracted: ntSubjectScore */
function ntNormalize(p){return {...Object.fromEntries(NT_FIELDS.map(k=>[k,k==='status'?'':String(p?.[k]||'').trim().slice(0,k==='subject'?120:12000)])),mode:ntModeValue(p?.mode),equipmentCategory:String(p?.equipmentCategory||'').trim().slice(0,80)};}
function ntValidate(data){
 if(!Array.isArray(data)||data.some(p=>!p||NT_FIELDS.some(k=>typeof p[k]!=='string')||(p.equipmentCategory!==undefined&&typeof p.equipmentCategory!=='string')||!p.subject.trim())||new Set(data.map(p=>ntKey(p.subject))).size!==data.length)throw Error('Premade Subjects storage is invalid; existing records were preserved.');
 return data.map(p=>({...p,status:'',equipmentCategory:p.equipmentCategory||''}));
}
function ntSame(a,b){return !!a&&!!b&&ntModeValue(a.mode)===ntModeValue(b.mode)&&NT_FIELDS.every(k=>a[k]===b[k])&&(a.equipmentCategory||'')===(b.equipmentCategory||'');}
function ntFindMatch(rows,subject,original=null){const key=ntKey(subject);if(original){const found=rows.find(p=>ntKey(p.subject)===ntKey(original.subject));if(!found)throw Error('The original premade subject no longer exists. Select another preset or start a new subject.');if(!ntSame(found,original))throw Error('The original preset changed on another device. Select it again before updating.');if(rows.some(p=>p!==found&&ntKey(p.subject)===key))throw Error('Another preset already uses this subject. Choose a different subject.');return found;}return rows.find(p=>ntKey(p.subject)===key)||null;}
function ntRememberApplied(p){ntAppliedPreset={site:$('nrSite').value,storage:root,owner:taOwner(),serial:nrToken,preset:{...ntNormalize(p),subject:String(p.subject).trim()}};}
function ntCurrentApplied(){const a=ntAppliedPreset;return a&&a.site===$('nrSite').value&&a.storage===root&&a.owner===taOwner()&&a.serial===nrToken?a.preset:null;}
// Account-scoped shared configuration. Legacy site files are read only during migration.
function taSharedLibraryNames(){return [ndPresetFile,NT_PRESET_FILE,TA_CATEGORY_FILE,TA_WARRANTY_CATEGORY_FILE];}
function taSharedMerge(name,entries){
 if(name===TA_CATEGORY_FILE||name===TA_WARRANTY_CATEGORY_FILE){
  const rows=new Map();for(const {rows:source} of entries)for(const row of source){const key=taCategoryKey(row.name),previous=rows.get(key);if(!previous){rows.set(key,{...row,keywords:[...(row.keywords||[])]});continue;}previous.keywords=[...new Set([...previous.keywords,...(row.keywords||[])])];if(name===TA_WARRANTY_CATEGORY_FILE){previous.installation=previous.installation!==false||row.installation!==false;previous.replacement=previous.replacement===true||row.replacement===true;}}
  const merged=[...rows.values()];return name===TA_CATEGORY_FILE?taCategoryValidate(merged):taWarrantyValidateCategories(merged);
 }
 const technical=name===NT_PRESET_FILE,key=technical?ntKey:ndImportKey,field=technical?'subject':'issue',rows=[],used=new Set(),ids=new Set(),variants=new Map();
 const comparable=p=>JSON.stringify(technical?{...ntNormalize(p),subject:key(p.subject)}:{...Object.fromEntries(Object.keys(ndPresetFields).map(k=>[k,k==='issue'?key(p.issue):p[k]])),equipmentCategory:p.equipmentCategory||''});
 for(const {site,rows:source} of entries)for(const raw of source){
  const signature=comparable(raw),base=key(raw[field]);if(variants.get(base)?.has(signature))continue;if(!variants.has(base))variants.set(base,new Set());variants.get(base).add(signature);
  const p={...raw};if(used.has(base)){let i=1,label;do{const suffix=' ['+site+(i>1?' '+i:'')+']';label=technical?String(raw[field]).slice(0,Math.max(1,120-suffix.length))+suffix:String(raw[field])+suffix;i++;}while(used.has(key(label)));p[field]=label;}
  used.add(key(p[field]));if(!technical){if(ids.has(p.id)){const baseId='shared:'+encodeURIComponent(site)+':'+p.id;let id=baseId,i=2;while(ids.has(id))id=baseId+':'+i++;p.id=id;}ids.add(p.id);}rows.push(p);
 }
 return technical?ntValidate(rows):ndPresetValidate(rows);
}
async function taSharedRecord(store,name){
 if(!taSharedLibraryNames().includes(name))throw Error('Unknown shared library.');
 const master=await idbResult(store.get(name));if(master){if(master.kind!=='file'||!(master.blob instanceof Blob))throw Error('Shared library is unavailable: '+name);return master;}
 const all=await idbResult(store.index('parent').getAll('')),directories=all.filter(r=>r.kind==='directory').sort((a,b)=>a.name.localeCompare(b.name)),entries=[],revisions=[];
 for(const dir of directories){const record=await idbResult(store.get(dir.path+'/'+name));if(!record)continue;if(record.kind!=='file'||!(record.blob instanceof Blob))throw Error('Legacy library unavailable in '+dir.name+'. Original files retained.');
  const data=JSON.parse(await record.blob.text()),rows=name===NT_PRESET_FILE?ntValidate(data):name===ndPresetFile?ndPresetValidate(data):name===TA_CATEGORY_FILE?taCategoryValidate(data):taWarrantyValidateCategories(data);entries.push({site:dir.name,rows});revisions.push([record.path,record.id,record.modified,record.cloudId,record.hash,record.size]);
 }
 if(!entries.length)return null;
 const rows=taSharedMerge(name,entries),blob=new Blob([JSON.stringify(rows)],{type:'application/json'});
 return {path:name,parent:'',name,kind:'file',id:'legacy:'+JSON.stringify(revisions),modified:0,size:blob.size,blob,sharedLegacy:true};
}
async function taSharedPut(store,name,rows){
 if(!taSharedLibraryNames().includes(name))throw Error('Unknown shared library.');
 const old=await idbResult(store.getMeta(name));if(old&&old.kind!=='file')throw Error('Shared library path conflicts with a folder.');
 const blob=new Blob([JSON.stringify(rows)],{type:'application/json'});if(blob.size>262144)throw Error('Shared library exceeds its safe storage limit. Existing entries retained.');
 await idbResult(store.put({path:name,parent:'',name,kind:'file',id:old?.id||browserEntryId(),modified:Math.max(Date.now(),(old?.modified||0)+1),blob}));
}
async function taSharedMaterializeAll(store){
 for(const name of taSharedLibraryNames()){const record=await taSharedRecord(store,name);if(record?.sharedLegacy)await taSharedPut(store,name,JSON.parse(await record.blob.text()));}
}
async function ntRead(site){
 return browserTransaction('readonly',async store=>{const old=await taSharedRecord(store,NT_PRESET_FILE);return old?ntValidate(JSON.parse(await old.blob.text())):[];});
}
async function ntWrite(site,entries,mode='merge',remove='',expected=null){
 const owner=taOwner();if(!owner||!navigator.onLine||window.techOfflineReadOnly?.())throw Error('Reconnect to save Premade Subjects.');
 return browserTransaction('readwrite',async store=>{
  if(owner!==taOwner())throw Error('Account changed.');const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory'||dir.parent!=='')throw Error('Site no longer exists.');
  const old=await taSharedRecord(store,NT_PRESET_FILE);if(old&&old.kind!=='file')throw Error('Preset storage path is not a file.');
  let rows=old?ntValidate(JSON.parse(await old.blob.text())):[];
  if(expected){const found=rows.find(p=>ntKey(p.subject)===ntKey(expected.subject));if(!ntSame(found,expected))throw Error('This subject changed on another device. Reopen the list before editing.');if(entries.some(p=>ntKey(p.subject)!==ntKey(expected.subject)&&rows.some(x=>ntKey(x.subject)===ntKey(p.subject))))throw Error('Another preset already uses this subject.');}
  if(mode==='create'&&entries.some(p=>rows.some(x=>ntKey(x.subject)===ntKey(p.subject))))throw Error('This premade subject was saved on another device. Review it before updating.');
  if(remove&&(!expected||!entries.length||entries.some(p=>ntKey(p.subject)!==remove)))rows=rows.filter(p=>ntKey(p.subject)!==remove);
  for(const raw of entries){const p=ntNormalize(raw);if(!p.subject)continue;p.subject=p.subject.toUpperCase();const i=rows.findIndex(x=>ntKey(x.subject)===ntKey(p.subject));if(i<0)rows.push(p);else if(mode==='replace')rows[i]=p;else{const existing=rows[i],oldMode=ntPresetMode(existing),newMode=ntPresetMode(p);if(oldMode&&newMode&&oldMode!==newMode)continue;rows[i]={...existing,...Object.fromEntries([...NT_FIELDS,NT_CATEGORY_FIELD].filter(k=>p[k]&&!existing[k]&&!(k==='causes'&&oldMode==='INSTALLATION')).map(k=>[k,p[k]])),mode:ntModeValue(existing.mode)||p.mode};}}
  const json=JSON.stringify(rows);if(new Blob([json]).size>250000)throw Error('Premade Subjects library is full. Remove unused subjects.');
  if(old&&!old.sharedLegacy&&await old.blob.text()===json)return rows;
  await taSharedPut(store,NT_PRESET_FILE,rows);return rows;
 },'preset-write');
}
async function ntExtract(f){
 if(!/\.docx$/i.test(f.name))throw Error('Choose a DOCX report.');
 const zip=await JSZip.loadAsync(await f.arrayBuffer()),part=zip.file('word/document.xml');if(!part)throw Error('Invalid Word report.');
 const xml=xmlDoc(await part.async('string')),p=ntNormalize({});
 const labels=[['subject',/^subject\s*(?::[ \t]*(.*)|\s*)$/i],['causes',/^causes?\s*(?::[ \t]*(.*)|\s*)$/i],['action',/^action\s+taken\s*(?::[ \t]*(.*)|\s*)$/i],['recommendation',/^recommendations?\s*(?::[ \t]*(.*)|\s*)$/i],['status',/^status\s*(?::[ \t]*(.*)|\s*)$/i],['remarks',/^remarks?\s*(?::[ \t]*(.*)|\s*)$/i]];
 let active='';
 const lines=[...xml.getElementsByTagNameNS(WORD_NS,'p')].map(n=>nrWordText(n).trim());
 for(const line of lines){if(!line)continue;
  const modeMatch=line.match(/^mode\s*[:：]\s*(.*)$/i);if(modeMatch){p.mode=ntModeValue(modeMatch[1]);active='';continue;}
  if(/^(?:prepared\s+by|noted\s+by|approved\s+by|signature)(?:\s*:|\s*$)/i.test(line))break;
  if(/^(?:date(?:\s+of\s+service)?|company|branch|location|equipment|issue|daily\s+task)\s*[:：]/i.test(line)||/^(?:please see the attached pictures|attached pictures|before|after)$/i.test(line)){active='';continue;}
  let matched=false;for(const [key,re] of labels){const m=line.replace('：',':').match(re);if(!m)continue;active=key;matched=true;if(m[1])p[key]+=(p[key]?'\n':'')+m[1].trim();break;}
  if(matched)continue;
  if(active){if(['subject','status'].includes(active)&&p[active]){active='';continue;}p[active]+=(p[active]?'\n':'')+line;}
 }
 if(!p.subject)throw Error('No Subject field was found in '+f.name+'.');
 p.equipmentCategory=await taReadEquipmentCategory(zip);return ntNormalize(p);
}
function ntFormValues(){const mode=$('nrMode').value;return ntNormalize({mode,subject:$('nrSubject').value,equipmentCategory:$('nrEquipmentCategory').value,causes:mode==='INSTALLATION'?'':$('nrCauses').value,action:$('nrAction').value,recommendation:$('nrRecommendation').value,status:$('nrStatus').value,remarks:$('nrRemarks').value});}
async function ntApply(p,fromSuggestion=false){
 if(nrFormBlocked()||$('nrType').value!=='TECHNICAL-REPORT'||$('nrSite').value!==ntSite)return;
 const selectedMode=$('nrMode').value,presetMode=ntPresetMode(p);if(!nrModeValid()){nrMessage('Select Installation or Troubleshoot before applying a premade.',true);return false;}if(presetMode&&presetMode!==selectedMode){techToast('This preset belongs to '+ntModeLabel(presetMode)+'. Select that mode first.','error');return false;}
 const site=ntSite,current=ntFormValues(),conflict=!!$('nrStatus').value||[...NT_FIELDS,NT_CATEGORY_FIELD].some(k=>(!fromSuggestion||k!=='subject')&&current[k]&&current[k]!==(p[k]||''));
 if(conflict&&!await techConfirm({title:'Apply premade subject?',message:'Replace the current subject and report details with this saved preset? Status will remain unselected. Review the action before creating a new report.',accept:'Apply',tone:'warning'}))return;
 if(site!==$('nrSite').value||$('nrType').value!=='TECHNICAL-REPORT'||$('nrMode').value!==selectedMode)return;
 $('nrSubject').value=p.subject;$('nrCauses').value=selectedMode==='INSTALLATION'?'':p.causes;$('nrAction').value=p.action;$('nrRecommendation').value=p.recommendation;$('nrRemarks').value=p.remarks;ndSetStatus($('nrStatus'),'');taApplyPresetCategory($('nrEquipmentCategory'),p.equipmentCategory||'');ntRememberApplied(p);
 nrPresetFields();nrUpdateName();$('ntSubjectSuggestions').hidden=true;if($('ntPremadeDialog').open)$('ntPremadeDialog').close();techToast('Premade subject applied. Review the report before creating.','ok');return true;
}
let ntExpanded=null,ntEditing=null,ntReady=false,ntModalBusy=false;
const NT_LABELS={equipmentCategory:'Equipment Category',causes:'Causes',action:'Action Taken',recommendation:'Recommendation',status:'Status',remarks:'Remarks'};
const NT_EDIT_IDS={mode:'ntEditMode',subject:'ntEditSubject',equipmentCategory:'ntEditEquipmentCategory',causes:'ntEditCauses',action:'ntEditAction',recommendation:'ntEditRecommendation',status:'ntEditStatus',remarks:'ntEditRemarks'};
function ntMessage(message='',error=false){for(const id of ['ntMessage','ntEditorMessage']){const el=$(id);el.textContent=message;el.style.color=error?'#b42318':'';if(id==='ntEditorMessage')el.hidden=!message;}}
function ntControls(){for(const el of $('ntPremadeDialog').querySelectorAll('button,input,textarea,select'))el.disabled=el.id==='ntEditStatus'||(el.id==='ntModeFilter'&&$('ntPremadeDialog').dataset.createMode==='true')||ntModalBusy||(!ntReady&&!['ntClose','ntSearch','ntModeFilter'].includes(el.id));}
function ntEditorClose(){ntEditing=null;$('ntEditorDialog').hidden=true;$('ntPremadeDialog').classList.remove('nd-has-editor');$('ntEditorMessage').hidden=true;}
function ntEditorOpen(p){if(ntModalBusy||!ntReady)return;ntEditing={...p};for(const [k,id] of Object.entries(NT_EDIT_IDS)){const el=$(id);if(k==='status'){el.replaceChildren(new Option('Select status',''));ndSetStatus(el,'');}else if(k==='equipmentCategory'){taBindCategoryAuto(el,$('ntEditSubject'),null,p.equipmentCategory||'');void taLoadCategorySelect(el,ntSite,p.equipmentCategory||'');}else el.value=k==='mode'?ntPresetMode(p):p[k];}$('ntFormTitle').textContent='Edit premade subject';$('ntSaveLabel').textContent='Save changes';$('ntReset').hidden=false;ntMessage();$('ntEditorDialog').hidden=false;$('ntPremadeDialog').classList.add('nd-has-editor');ntRender();$('ntEditSubject').focus({preventScroll:true});if(matchMedia('(max-width:760px)').matches)$('ntEditorDialog').scrollIntoView({block:'start'});}
function ntSetCreateModeScope(locked){
 const dialog=$('ntPremadeDialog'),filter=$('ntModeFilter');
 if(locked){dialog.dataset.createMode='true';filter.value=nrModeValid()?$('nrMode').value:'';}
 else{delete dialog.dataset.createMode;filter.value='';}
 filter.hidden=locked;filter.disabled=locked;
}
function ntRender(){
 const host=$('ntList');host.replaceChildren();const locked=$('ntPremadeDialog').dataset.createMode==='true',term=ntKey($('ntSearch').value),mode=locked?$('nrMode').value:$('ntModeFilter').value,filtered=!!(term||mode||locked);if(locked){$('ntModeFilter').value=mode;$('ntTitle').textContent='All sites · '+ntModeLabel(mode)+' Premade Subjects';}const rows=ntRows.filter(p=>((!locked&&!mode)||ntModeEligible(p,mode))&&(!term||[...NT_FIELDS,NT_CATEGORY_FIELD].some(k=>ntKey(p[k]).includes(term)))).sort((a,b)=>a.subject.localeCompare(b.subject));
 $('ntCount').textContent=filtered?rows.length+' of '+ntRows.length+' saved':ntRows.length+' saved '+(ntRows.length===1?'preset':'presets');
 if(!rows.length){const empty=element('div',undefined,'nd-empty'),icon=element('span');icon.innerHTML=ND_PRESET_ICONS.list;empty.append(icon,element('strong',ntLoading?'Loading presets…':!ntReady?'Presets unavailable':filtered?'No matching presets':'No premade subjects yet'),element('span',filtered?(locked?'No saved subjects match this report mode and search.':'Try another search or mode.'):ntReady?'Use Save Premade in Technical Report.':'Check the message below.','muted'));host.append(empty);}
 for(const p of rows){const key=ntKey(p.subject),card=element('article',undefined,'nd-preset-row'+(ntEditing&&ntKey(ntEditing.subject)===key?' is-editing':'')),top=element('div',undefined,'nd-preset-top'),head=element('button',undefined,'nd-preset-head'),quick=element('button',undefined,'nd-quick-use'),chevron=element('span');head.type=quick.type='button';chevron.innerHTML='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';head.append(element('strong',p.subject),chevron);quick.innerHTML=ND_PRESET_ICONS.use;quick.title='Use preset';quick.setAttribute('aria-label','Quick use: '+p.subject);quick.onclick=()=>ntApply(p);top.append(head,quick);card.append(top);
 const details=element('div',undefined,'nd-preset-expanded');details.hidden=ntExpanded!==key;head.setAttribute('aria-expanded',String(!details.hidden));head.onclick=()=>{const expand=details.hidden;ntExpanded=expand?key:null;for(const item of host.querySelectorAll('.nd-preset-row')){const show=item===card&&expand;item.querySelector('.nd-preset-head').setAttribute('aria-expanded',String(show));item.querySelector('.nd-preset-expanded').hidden=!show;}};
 const dl=element('dl');dl.append(element('dt','Mode'),element('dd',ntModeLabel(ntPresetMode(p))));for(const k of ['equipmentCategory','causes','action','status','remarks','recommendation'])if(p[k])dl.append(element('dt',NT_LABELS[k]),element('dd',p[k]));details.append(dl.children.length?dl:element('p','No additional details saved.','nd-no-details'));const actions=element('div',undefined,'nd-card-actions');
 for(const [label,icon,fn] of [['Use preset','use',()=>ntApply(p)],['Edit','edit',()=>ntEditorOpen(p)],['Delete','delete',()=>ntDelete(p)]]){const button=element('button');button.type='button';button.innerHTML=ND_PRESET_ICONS[icon];button.title=label;button.setAttribute('aria-label',label);button.className=label==='Use preset'?'primary':'nd-icon-action'+(label==='Delete'?' nd-delete':'');if(label==='Use preset')button.append(document.createTextNode(label));button.onclick=fn;actions.append(button);}details.append(actions);card.append(details);host.append(card);}
 ntControls();
}
async function ntDelete(p){if(ntModalBusy||!ntReady)return;const site=ntSite;let job=null;ntModalBusy=true;ntControls();try{if(!await techConfirm({title:'Delete premade subject?',message:'Remove this preset only? Saved reports stay unchanged.',accept:'Delete preset',tone:'danger'}))return;job=taDeleteBegin('Deleting premade subject…');if(!job)return;$('ntPremadeDialog').close();const rows=await ntWrite(site,[],'merge',ntKey(p.subject),p);taDeleteCheck(job);if(ntSite===site){ntRows=rows;if(ntEditing&&ntKey(ntEditing.subject)===ntKey(p.subject))ntEditorClose();ntExpanded=null;ntMessage('Preset deleted.');}techToast('Premade subject deleted.','ok');}catch(e){techToast(e.message,'error');}finally{ntModalBusy=false;if($('ntPremadeDialog').open)ntRender();if(job)taDeleteEnd(job);}}
async function ntLoad(site){
 const serial=++ntEpoch;ntSite=site;ntRows=[];ntLoading=true;ntReady=false;
 try{const rows=await ntRead(site);if(serial===ntEpoch&&site===$('nrSite').value){ntRows=rows;ntReady=true;}}
 catch(e){if(serial===ntEpoch&&$('ntPremadeDialog').open)ntMessage('Could not load Premade Subjects: '+e.message,true);}
 finally{if(serial===ntEpoch){ntLoading=false;if($('ntPremadeDialog').open)ntRender();}}
}
function ntSuggest(){ntCreateSuggestions.close();}
$('ntPremadeOpen').onclick=async()=>{if(nrFormBlocked()||ntModalBusy||$('nrType').value!=='TECHNICAL-REPORT'||!nrRequireMode())return;const site=$('nrSite').value;if(!sites.includes(site))return;ntSite=site;ntSuggest();ntRows=[];ntExpanded=null;ntReady=false;ntEditorClose();ntMessage();$('ntSearch').value='';ntSetCreateModeScope(true);$('ntTitle').textContent='All sites · '+ntModeLabel($('nrMode').value)+' Premade Subjects';ntLoading=true;ntRender();$('ntPremadeDialog').showModal();await ntLoad(site);};
$('ntClose').onclick=()=>{if(!ntModalBusy)$('ntPremadeDialog').close();};
$('ntPremadeDialog').addEventListener('cancel',e=>{if(ntModalBusy)e.preventDefault();});
$('ntPremadeDialog').addEventListener('close',()=>{if($('ntPremadeDialog').open)return;ntEditorClose();ntExpanded=null;ntSetCreateModeScope(false);});
$('ntSearch').oninput=ntRender;$('ntModeFilter').onchange=()=>{ntExpanded=null;ntRender();};
$('ntEditorClose').onclick=$('ntReset').onclick=()=>{if(ntModalBusy)return;ntEditorClose();ntMessage();ntRender();$('ntSearch').focus();};
$('ntForm').onsubmit=async e=>{e.preventDefault();if(ntModalBusy||!ntEditing||!ntReady)return;const site=ntSite,original={...ntEditing},p=ntNormalize(Object.fromEntries(Object.entries(NT_EDIT_IDS).map(([k,id])=>[k,$(id).value])));if(!p.subject){ntMessage('Enter a subject first.',true);return;}if(p.mode==='INSTALLATION'&&ntHasCauses(p)){ntMessage('Remove Causes before saving as Installation, or select Troubleshoot.',true);return;}ntModalBusy=true;ntControls();try{ntRows=await ntWrite(site,[p],'replace',ntKey(original.subject),original);const saved=ntRows.find(x=>ntKey(x.subject)===ntKey(p.subject));if(!saved)throw Error('Saved preset could not be verified.');ntEditing={...saved};$('ntEditSubject').value=saved.subject;ntExpanded=ntKey(saved.subject);ntMessage('Preset saved.');techToast('Premade subject updated.','ok');}catch(e){ntMessage(e.message,true);}finally{ntModalBusy=false;ntRender();}};
async function ntGenerateEditor(provider='gemini',offline=false){if(ntModalBusy||!ntEditing||!ntReady)return;const subject=$('ntEditSubject').value.trim(),original=ntEditing;if(!subject){ntMessage('Enter a subject first.',true);return;}ntModalBusy=true;ntControls();try{const label=offline?'offline suggestions':provider==='groq'?'Groq AI':'Gemini AI';if(!await techConfirm({title:'Generate with '+label+'?',name:subject,type:'Technical Report preset',variant:'ai',message:offline?'Use basic local templates to replace Action Taken, Causes and Recommendation?':'Send only this subject to '+label+' for technical suggestions? Existing Action Taken, Causes and Recommendation will be replaced only on success.',notes:['Do not submit confidential information. Verify suggestions before saving. Status and Remarks remain unchanged.'],accept:'Generate suggestions',tone:'info'}))return;ntMessage('Generating suggestions…');const draft=offline?ndPresetDraft(subject):await window.techGeneratePresetSuggestions(('Subject: '+subject+'. Suggest diagnostic action, potential causes in remarks, and recommendations for a technical report. Do not invent completed work or confirmed causes.').slice(0,500),provider);if(ntEditing!==original||!$('ntPremadeDialog').open)return;for(const [id,key] of [['ntEditAction','action'],['ntEditCauses','remarks'],['ntEditRecommendation','recommendation']])$(id).value=String(draft[key]||'');ntMessage('Suggestions generated. Review before saving.');}catch(e){ntMessage(e.message||'Unable to generate suggestions.',true);}finally{ntModalBusy=false;ntControls();}}
$('ntGenerate').onclick=()=>ntGenerateEditor('gemini');$('ntGroq').onclick=()=>ntGenerateEditor('groq');$('ntOffline').onclick=()=>ntGenerateEditor('gemini',true);
$('ntPremadeSave').onclick=async()=>{
 if(busy||nrWorking||ntModalBusy||!root||$('nrType').value!=='TECHNICAL-REPORT'||!nrPageVisible())return;
 const site=$('nrSite').value,storage=root,owner=taOwner(),serial=nrToken,p=ntFormValues(),original=ntCurrentApplied();
 if(!p.subject){nrMessage('Enter a subject before saving a preset.',true);$('nrSubject').focus();return;}
 if(!nrModeValid()){nrMessage('Select Installation or Troubleshoot before saving a premade.',true);return;}
 if(!owner||!sites.includes(site))return;
 const current=()=>root===storage&&taOwner()===owner&&nrToken===serial&&sites.includes(site)&&$('nrSite').value===site&&$('nrType').value==='TECHNICAL-REPORT'&&nrPageVisible();
 const unchanged=()=>current()&&ntSame(ntFormValues(),p);
 nrWorking=true;
 const controls=[...document.querySelectorAll('[data-page="new-report"] input,[data-page="new-report"] select,[data-page="new-report"] textarea,[data-page="new-report"] button')],prior=controls.map(el=>el.disabled);
 controls.forEach(el=>el.disabled=true);
 try{
  nrMessage('Checking saved premade subjects…');
  const renamed=!!original&&ntKey(original.subject)!==ntKey(p.subject);
  const match=ntFindMatch(await ntRead(site),p.subject,renamed?null:original);
  if(!unchanged())return;
  if(!await techConfirm({title:match?'Update premade subject?':renamed?'Save as new premade subject?':'Save premade subject?',name:p.subject,type:'Technical Report · '+site,message:match?'Update this preset with your current report details? No duplicate will be created.':renamed?'Save as a separate preset? Your original preset will remain unchanged.':'Save these report details as a reusable preset?',notes:['Subject, Equipment Category, Causes, Action Taken, Remarks and Recommendation will be saved. Status remains unselected.',...(renamed?['Original subject: '+original.subject]:[]),'Your current report and other presets remain unchanged.'],accept:match?'Update Premade':renamed?'Save as New':'Save Premade',tone:match?'warning':'info',variant:match?'update':'new'})){if(current())nrMessage('Preset save cancelled.');return;}
  if(!unchanged())return;
  const rows=await ntWrite(site,[p],match?'replace':'create',match?ntKey(match.subject):'',match);
  const saved=rows.find(x=>ntKey(x.subject)===ntKey(p.subject));
  if(!saved||!ntSame(saved,{...p,subject:p.subject.toUpperCase()}))throw Error('The saved preset could not be verified. Reopen Premade Subjects before retrying.');
  if(current()){ntRows=rows;ntSite=site;ntRememberApplied(saved);nrMessage(match?'Premade subject updated. Status remains unselected.':'Premade subject saved to '+site+' presets.');techToast(match?'Premade subject updated.':'Premade subject saved.','ok');ntSuggest();}
 }catch(e){if(current())nrMessage('Could not save preset: '+ndPresetSaveError(e),true);}
 finally{controls.forEach((el,i)=>el.disabled=prior[i]);nrWorking=false;}
};
$('nrSite').addEventListener('change',()=>{ntEpoch++;ntRows=[];ntSite='';ntSuggest();});
$('nrType').addEventListener('change',()=>{ntSuggest();if($('nrType').value==='TECHNICAL-REPORT'&&sites.includes($('nrSite').value))void ntLoad($('nrSite').value);});
