// Technical presets include Causes and Status as well as the Daily Report details.
function ntClearSubjectDetails(fields){
 if(fields.subject.value.trim())return false;
 let changed=false;
 for(const key of ['causes','action','remarks','recommendation']){
  if(fields[key].value!==''){fields[key].value='';changed=true;}
 }
 if(fields.status.value!==''){ndSetStatus(fields.status,'');changed=true;}
 return changed;
}
$('nrSubject').addEventListener('input',()=>{
 if($('nrType').value!=='TECHNICAL-REPORT'||$('nrSubject').value.trim())return;
 ntAppliedPreset=null;nrDetailsEpoch++;nrDetailsLast='';$('nrDetailAiStatus').textContent='';$('nrSubjectAiStatus').hidden=true;
 const fields=Object.fromEntries(Object.entries({subject:'nrSubject',causes:'nrCauses',action:'nrAction',remarks:'nrRemarks',recommendation:'nrRecommendation',status:'nrStatus'}).map(([k,id])=>[k,$(id)]));
 const category=$('nrEquipmentCategory'),hadCategory=!!category.value;
 taApplyPresetCategory(category,'');
 if(ntClearSubjectDetails(fields)||hadCategory)nrMessage('Subject cleared. Report details reset.');
});
$('ntEditSubject').addEventListener('input',()=>{
 if($('ntEditSubject').value.trim())return;
 const fields=Object.fromEntries(Object.entries(NT_EDIT_IDS).map(([k,id])=>[k,$(id)]));
 if(ntClearSubjectDetails(fields))ntMessage('Subject cleared. Preset details reset.');
});
// Clear dependent details only when the entire Issue field is empty.
$('ndIssue').addEventListener('input',()=>{if($('ndIssue').value.trim()){if(nrUncheckEmptyForIssue())nrUpdateName();return;}ndAppliedPreset=null;$('ndEquipmentCategory').value='';const fields=Object.fromEntries(Object.entries(ndPresetFields).map(([k,ids])=>[k,$(ids[0])]));if(ndClearIssueDetails(fields))nrMessage('Issue cleared. Action Taken, Remarks and Recommendation cleared.');});
$('ndPresetIssue').addEventListener('input',()=>{if($('ndPresetIssue').value.trim())return;$('ndPresetEquipmentCategory').value='';const fields=Object.fromEntries(Object.entries(ndPresetFields).map(([k,ids])=>[k,$(ids[1])]));if(ndClearIssueDetails(fields))ndPresetMessage('Issue cleared. Action Taken, Remarks and Recommendation cleared.');});
// Search the active site's saved presets as the report author types.
// Stable, session-scoped autocomplete; one cloud read per open panel.
function ndStableSuggestions({input,list,context,active,applied,use,headingText='Premade Issues',fieldName='issue',dialogId='ndPresetDialog',load=async now=>ndPresetRead(await now.storage.getDirectoryHandle(now.site)),eligible=()=>true,score=(query,issue)=>taSmartScore(query,issue),headingFor=()=>headingText,preview=p=>p.action,focusRefresh=false}){
 let epoch=0,timer=null,rows=null,matches=[],index=-1,opened=false,selecting=false,loading=false,failed=false,scope=null;
 const heading=element('div',undefined,'nd-suggest-title'),title=element('span',headingText),count=element('span',''),body=element('div',undefined,'nd-suggest-scroll'),footer=element('div','Select a suggestion to populate report details.','nd-suggest-footer');
 heading.append(title,count);list.replaceChildren(heading,body,footer);list.classList.add('nd-stable-suggest');list.hidden=true;
 function close(){epoch++;clearTimeout(timer);timer=null;opened=false;rows=null;loading=false;failed=false;scope=null;matches=[];index=-1;list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
 function valid(){const now=context();return opened&&!!ndImportKey(input.value)&&active()&&scope&&now.site===scope.site&&now.storage===scope.storage&&now.mode===scope.mode&&document.activeElement===input&&!$(dialogId).open;}
 function highlight(i){index=i;const items=body.querySelectorAll('[role=option]');items.forEach((item,j)=>item.setAttribute('aria-selected',String(i===j)));if(items[i]){input.setAttribute('aria-activedescendant',items[i].id);items[i].scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');}
 function render(){if(!valid())return;const q=ndImportKey(input.value),words=q.split(/\s+/).filter(Boolean),selected=applied();title.textContent=headingFor(scope);matches=(rows||[]).filter(p=>eligible(p,scope)).map(p=>({p,score:score(q,p.issue)})).filter(({p,score})=>score>0&&!(selected?.id===p.id&&ndImportKey(p.issue)===q)).sort((a,b)=>b.score-a.score||a.p.issue.localeCompare(b.p.issue)).slice(0,50).map(x=>x.p);index=-1;input.removeAttribute('aria-activedescendant');count.textContent=loading?'Loading…':failed?'Unavailable':matches.length+' matches';const frag=document.createDocumentFragment();
 if(!matches.length){frag.append(element('div',loading?'Loading saved presets…':failed?'Could not load presets. Reopen the field to retry.':'No matching presets. You can enter a new '+fieldName+'.','nd-suggest-empty'));}
 for(const [i,p] of matches.entries()){const btn=element('button',undefined,'nd-suggest-item');btn.type='button';btn.id=list.id+'-option-'+i;btn.tabIndex=-1;btn.setAttribute('role','option');btn.setAttribute('aria-selected','false');const label=element('span',undefined,'nd-suggest-label');label.append(element('strong',p.issue),element('small',String(preview(p,scope)||'').replace(/\s+/g,' ').trim()||'No action taken saved'));const icon=element('span');icon.style.flex='none';icon.innerHTML=ND_PRESET_ICONS.use;btn.append(label,icon);btn.onpointerdown=e=>e.preventDefault();btn.onclick=()=>choose(p);frag.append(btn);}
 body.replaceChildren(frag);body.scrollTop=0;
 }
 async function choose(p){if(selecting||!valid())return;selecting=true;close();try{if(await use(p))input.focus({preventScroll:true});}finally{selecting=false;close();}}
 function refresh(){if(!ndImportKey(input.value)){close();return;}if(selecting||!active()||document.activeElement!==input||$(dialogId).open)return;const now=context();if(!now.storage||!now.site)return;if(opened&&scope&&(scope.site!==now.site||scope.storage!==now.storage||scope.mode!==now.mode))close();if(!opened){opened=true;scope=now;loading=true;list.hidden=false;input.setAttribute('aria-expanded','true');render();const token=++epoch;timer=setTimeout(async()=>{timer=null;try{const data=await load(now);if(token!==epoch||!valid())return;rows=data;loading=false;render();}catch{if(token===epoch&&valid()){loading=false;failed=true;render();}}},250);}else render();}
 input.addEventListener('input',refresh);if(focusRefresh)input.addEventListener('focus',refresh);input.addEventListener('blur',close);
 input.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();close();return;}if(!opened)return;if(!opened||!matches.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=matches.length;highlight(index<0?(e.key==='ArrowDown'?0:n-1):(index+(e.key==='ArrowDown'?1:-1)+n)%n);}else if(e.key==='Enter'&&index>=0){e.preventDefault();void choose(matches[index]);}});
 return {close,refresh};
}
const ntCreateSuggestions=ndStableSuggestions({input:$('nrSubject'),list:$('ntSubjectSuggestions'),context:()=>({site:$('nrSite').value,storage:root,mode:$('nrMode').value}),active:()=>!!root&&nrModeValid()&&sites.includes($('nrSite').value)&&$('nrType').value==='TECHNICAL-REPORT'&&!$('nrSubject').closest('.page').hidden&&!busy&&!nrWorking,eligible:(p,scope)=>ntModeEligible(p,scope.mode)||!ntPresetMode(p),score:ntSubjectScore,headingFor:scope=>ntModeLabel(scope.mode)+' suggestions',preview:(p,scope)=>(ntPresetMode(p)?'':'Unclassified mode · ')+(scope.mode==='DAMAGED'&&p.causes?'Cause: '+p.causes:p.action||'No action taken saved'),focusRefresh:true,applied:()=>{const p=ntCurrentApplied();return p?{...p,id:ntKey(p.subject)}:null;},headingText:'Premade Subjects',fieldName:'subject',dialogId:'ntPremadeDialog',load:async now=>(await ntRead(now.site)).map(p=>({...p,issue:p.subject,id:ntKey(p.subject)})),use:async p=>{ntSite=$('nrSite').value;return ntApply(p,true);}});
const ndCreateSuggestions=ndStableSuggestions({input:$('ndIssue'),list:$('ndIssueSuggestions'),context:()=>({site:$('nrSite').value,storage:root}),active:()=>!!root&&sites.includes($('nrSite').value)&&$('nrType').value==='DAILY-REPORT'&&!$('ndIssue').closest('.page').hidden&&!busy&&!nrWorking,applied:()=>ndAppliedPreset,use:p=>ndPresetApplyValues(p,true)});
function ndSuggestClose(){ndCreateSuggestions.close();}