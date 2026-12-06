'use strict';
/* TechApp: report feature declarations, preserved verbatim. State initialization remains in core. */
function ntNormalize(p){return {...Object.fromEntries(NT_FIELDS.map(k=>[k,k==='status'?'':String(p?.[k]||'').trim().slice(0,k==='subject'?120:12000)])),mode:ntModeValue(p?.mode)};}

function ntValidate(data){
 if(!Array.isArray(data)||data.some(p=>!p||NT_FIELDS.some(k=>typeof p[k]!=='string')||!p.subject.trim())||new Set(data.map(p=>ntKey(p.subject))).size!==data.length)throw Error('Premade Subjects storage is invalid; existing records were preserved.');
 return data.map(p=>({...p,status:''}));
}

function ntSame(a,b){return !!a&&!!b&&ntModeValue(a.mode)===ntModeValue(b.mode)&&NT_FIELDS.every(k=>a[k]===b[k]);}

function ntFindMatch(rows,subject,original=null){const key=ntKey(subject);if(original){const found=rows.find(p=>ntKey(p.subject)===ntKey(original.subject));if(!found)throw Error('The original premade subject no longer exists. Select another preset or start a new subject.');if(!ntSame(found,original))throw Error('The original preset changed on another device. Select it again before updating.');if(rows.some(p=>p!==found&&ntKey(p.subject)===key))throw Error('Another preset already uses this subject. Choose a different subject.');return found;}return rows.find(p=>ntKey(p.subject)===key)||null;}

function ntRememberApplied(p){ntAppliedPreset={site:$('nrSite').value,storage:root,owner:taOwner(),serial:nrToken,preset:{...ntNormalize(p),subject:String(p.subject).trim()}};}

function ntCurrentApplied(){const a=ntAppliedPreset;return a&&a.site===$('nrSite').value&&a.storage===root&&a.owner===taOwner()&&a.serial===nrToken?a.preset:null;}

async function ntRead(site){
 return browserTransaction('readonly',async store=>{const old=await idbResult(store.get(site+'/'+NT_PRESET_FILE));return old?ntValidate(JSON.parse(await old.blob.text())):[];});
}

async function ntWrite(site,entries,mode='merge',remove='',expected=null){
 const owner=taOwner();if(!owner||!navigator.onLine||window.techOfflineReadOnly?.())throw Error('Reconnect to save Premade Subjects.');
 return browserTransaction('readwrite',async store=>{
  if(owner!==taOwner())throw Error('Account changed.');const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory'||dir.parent!=='')throw Error('Site no longer exists.');
  const path=site+'/'+NT_PRESET_FILE,old=await idbResult(store.get(path));if(old&&old.kind!=='file')throw Error('Preset storage path is not a file.');
  let rows=old?ntValidate(JSON.parse(await old.blob.text())):[];
  if(expected){const found=rows.find(p=>ntKey(p.subject)===ntKey(expected.subject));if(!ntSame(found,expected))throw Error('This subject changed on another device. Reopen the list before editing.');if(entries.some(p=>ntKey(p.subject)!==ntKey(expected.subject)&&rows.some(x=>ntKey(x.subject)===ntKey(p.subject))))throw Error('Another preset already uses this subject.');}
  if(mode==='create'&&entries.some(p=>rows.some(x=>ntKey(x.subject)===ntKey(p.subject))))throw Error('This premade subject was saved on another device. Review it before updating.');
  if(remove&&(!expected||!entries.length||entries.some(p=>ntKey(p.subject)!==remove)))rows=rows.filter(p=>ntKey(p.subject)!==remove);
  for(const raw of entries){const p=ntNormalize(raw);if(!p.subject)continue;p.subject=p.subject.toUpperCase();const i=rows.findIndex(x=>ntKey(x.subject)===ntKey(p.subject));if(i<0)rows.push(p);else if(mode==='replace')rows[i]=p;else{const existing=rows[i],oldMode=ntPresetMode(existing),newMode=ntPresetMode(p);if(oldMode&&newMode&&oldMode!==newMode)continue;rows[i]={...existing,...Object.fromEntries(NT_FIELDS.filter(k=>p[k]&&!existing[k]&&!(k==='causes'&&oldMode==='INSTALLATION')).map(k=>[k,p[k]])),mode:ntModeValue(existing.mode)||p.mode};}}
  const json=JSON.stringify(rows);if(new Blob([json]).size>250000)throw Error('Premade Subjects library is full. Remove unused subjects.');
  if(old&&await old.blob.text()===json)return rows;
  await idbResult(store.put({path,parent:site,name:NT_PRESET_FILE,kind:'file',id:old?.id||browserEntryId(),modified:Math.max(Date.now(),(old?.modified||0)+1),blob:new Blob([json],{type:'application/json'})}));return rows;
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
 return ntNormalize(p);
}

function ntFormValues(){const mode=$('nrMode').value;return ntNormalize({mode,subject:$('nrSubject').value,causes:mode==='INSTALLATION'?'':$('nrCauses').value,action:$('nrAction').value,recommendation:$('nrRecommendation').value,status:$('nrStatus').value,remarks:$('nrRemarks').value});}

async function ntApply(p){
 if(nrFormBlocked()||$('nrType').value!=='TECHNICAL-REPORT'||$('nrSite').value!==ntSite)return;
 const selectedMode=$('nrMode').value,presetMode=ntPresetMode(p);if(!nrModeValid()){nrMessage('Select Installation or Troubleshoot before applying a premade.',true);return false;}if(presetMode&&presetMode!==selectedMode){techToast('This preset belongs to '+ntModeLabel(presetMode)+'. Select that mode first.','error');return false;}
 const site=ntSite,current=ntFormValues(),conflict=!!$('nrStatus').value||NT_FIELDS.some(k=>current[k]&&current[k]!==p[k]);
 if(conflict&&!await techConfirm({title:'Apply premade subject?',message:'Replace the current subject and report details with this saved preset? Status will remain unselected. Review the action before creating a new report.',accept:'Apply',tone:'warning'}))return;
 if(site!==$('nrSite').value||$('nrType').value!=='TECHNICAL-REPORT'||$('nrMode').value!==selectedMode)return;
 $('nrSubject').value=p.subject;$('nrCauses').value=selectedMode==='INSTALLATION'?'':p.causes;$('nrAction').value=p.action;$('nrRecommendation').value=p.recommendation;$('nrRemarks').value=p.remarks;ndSetStatus($('nrStatus'),'');ntRememberApplied(p);
 nrPresetFields();nrUpdateName();$('ntSubjectSuggestions').hidden=true;if($('ntPremadeDialog').open)$('ntPremadeDialog').close();techToast('Premade subject applied. Review the report before creating.','ok');return true;
}

function ntMessage(message='',error=false){for(const id of ['ntMessage','ntEditorMessage']){const el=$(id);el.textContent=message;el.style.color=error?'#b42318':'';if(id==='ntEditorMessage')el.hidden=!message;}}

function ntControls(){for(const el of $('ntPremadeDialog').querySelectorAll('button,input,textarea,select'))el.disabled=el.id==='ntEditStatus'||ntModalBusy||(!ntReady&&!['ntClose','ntSearch'].includes(el.id));}

function ntEditorClose(){ntEditing=null;$('ntEditorDialog').hidden=true;$('ntPremadeDialog').classList.remove('nd-has-editor');$('ntEditorMessage').hidden=true;}

function ntEditorOpen(p){if(ntModalBusy||!ntReady)return;ntEditing={...p};for(const [k,id] of Object.entries(NT_EDIT_IDS)){const el=$(id);if(k==='status'){el.replaceChildren(new Option('Select status',''));ndSetStatus(el,'');}else el.value=k==='mode'?ntPresetMode(p):p[k];}$('ntFormTitle').textContent='Edit premade subject';$('ntSaveLabel').textContent='Save changes';$('ntReset').hidden=false;ntMessage();$('ntEditorDialog').hidden=false;$('ntPremadeDialog').classList.add('nd-has-editor');ntRender();$('ntEditSubject').focus({preventScroll:true});if(matchMedia('(max-width:760px)').matches)$('ntEditorDialog').scrollIntoView({block:'start'});}

function ntRender(){
 const host=$('ntList');host.replaceChildren();const term=ntKey($('ntSearch').value),rows=ntRows.filter(p=>!term||NT_FIELDS.some(k=>ntKey(p[k]).includes(term))).sort((a,b)=>a.subject.localeCompare(b.subject));
 $('ntCount').textContent=term?rows.length+' of '+ntRows.length+' saved':ntRows.length+' saved '+(ntRows.length===1?'preset':'presets');
 if(!rows.length){const empty=element('div',undefined,'nd-empty'),icon=element('span');icon.innerHTML=ND_PRESET_ICONS.list;empty.append(icon,element('strong',ntLoading?'Loading presets…':!ntReady?'Presets unavailable':term?'No matching presets':'No premade subjects yet'),element('span',term?'Try another search.':ntReady?'Use Save Premade in Technical Report.':'Check the message below.','muted'));host.append(empty);}
 for(const p of rows){const key=ntKey(p.subject),card=element('article',undefined,'nd-preset-row'+(ntEditing&&ntKey(ntEditing.subject)===key?' is-editing':'')),top=element('div',undefined,'nd-preset-top'),head=element('button',undefined,'nd-preset-head'),quick=element('button',undefined,'nd-quick-use'),chevron=element('span');head.type=quick.type='button';chevron.innerHTML='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';head.append(element('strong',p.subject),chevron);quick.innerHTML=ND_PRESET_ICONS.use;quick.title='Use preset';quick.setAttribute('aria-label','Quick use: '+p.subject);quick.onclick=()=>ntApply(p);top.append(head,quick);card.append(top);
 const details=element('div',undefined,'nd-preset-expanded');details.hidden=ntExpanded!==key;head.setAttribute('aria-expanded',String(!details.hidden));head.onclick=()=>{const expand=details.hidden;ntExpanded=expand?key:null;for(const item of host.querySelectorAll('.nd-preset-row')){const show=item===card&&expand;item.querySelector('.nd-preset-head').setAttribute('aria-expanded',String(show));item.querySelector('.nd-preset-expanded').hidden=!show;}};
 const dl=element('dl');dl.append(element('dt','Mode'),element('dd',ntModeLabel(ntPresetMode(p))));for(const k of ['causes','action','status','remarks','recommendation'])if(p[k])dl.append(element('dt',NT_LABELS[k]),element('dd',p[k]));details.append(dl.children.length?dl:element('p','No additional details saved.','nd-no-details'));const actions=element('div',undefined,'nd-card-actions');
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

async function ntGenerateEditor(provider='gemini',offline=false){if(ntModalBusy||!ntEditing||!ntReady)return;const subject=$('ntEditSubject').value.trim(),original=ntEditing;if(!subject){ntMessage('Enter a subject first.',true);return;}ntModalBusy=true;ntControls();try{const label=offline?'offline suggestions':provider==='groq'?'Groq AI':'Gemini AI';if(!await techConfirm({title:'Generate with '+label+'?',message:offline?'Use basic local templates to replace Action Taken, Causes and Recommendation?':'Send only this subject to '+label+' for technical suggestions? Existing Action Taken, Causes and Recommendation will be replaced only on success.',notes:['Do not submit confidential information. Verify suggestions before saving. Status and Remarks remain unchanged.'],accept:'Generate suggestions',tone:'info'}))return;ntMessage('Generating suggestions…');const draft=offline?ndPresetDraft(subject):await window.techGeneratePresetSuggestions(('Subject: '+subject+'. Suggest diagnostic action, potential causes in remarks, and recommendations for a technical report. Do not invent completed work or confirmed causes.').slice(0,500),provider);if(ntEditing!==original||!$('ntPremadeDialog').open)return;for(const [id,key] of [['ntEditAction','action'],['ntEditCauses','remarks'],['ntEditRecommendation','recommendation']])$(id).value=String(draft[key]||'');ntMessage('Suggestions generated. Review before saving.');}catch(e){ntMessage(e.message||'Unable to generate suggestions.',true);}finally{ntModalBusy=false;ntControls();}}

function ntClearSubjectDetails(fields){
 if(fields.subject.value.trim())return false;
 let changed=false;
 for(const key of ['causes','action','remarks','recommendation']){
  if(fields[key].value!==''){fields[key].value='';changed=true;}
 }
 if(fields.status.value!==''){ndSetStatus(fields.status,'');changed=true;}
 return changed;
}
