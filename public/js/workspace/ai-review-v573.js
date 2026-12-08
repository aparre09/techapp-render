function taReviewFields(){const type=$('nrType').value,map=taDraftFields[type]||{};return Object.entries(map).filter(([k,id])=>!['status','location','equipmentCategory'].includes(k)&&!(type==='DAILY-REPORT'&&k==='daily')&&!$(id).closest('[hidden]')&&$(id).value.trim()).map(([key,id])=>({key,id,input:$(id),label:document.querySelector('label[for="'+id+'"]')?.textContent||key,raw:$(id).value}));}

function taEditorReviewFields(session){
 const allowed=new Set(['Subject','Issue','Action Taken','Causes','Remarks','Recommendation']);
 const candidates=session.parts.flatMap(p=>p.groups).filter(g=>allowed.has(g.field)&&!g.modeHidden).map(g=>({label:g.field,input:g.input}));
 if(session.tech)for(const [label,input] of Object.entries(session.tech.extra||{}))if(allowed.has(label)&&(label!=='Causes'||session.tech.mode==='DAMAGED'))candidates.push({label,input});
 const seen=new Set();
 return candidates.filter(({input,label})=>{if(!input||seen.has(input)||!input.isConnected||input.disabled||input.readOnly||input.tagName!=='TEXTAREA'||(session.tech?.mode==='INSTALLATION'&&label==='Causes'))return false;seen.add(input);return true;}).map(({label,input})=>({key:label,id:input.id||'',label,input,raw:input.value}));
}
function taEditorReviewOpen(){
 const session=editSession;
 if(!session||session.failed||editorWorking||busy||nrWorking||nrDetailsBusy||wordConfirmPending||!taOwner()||!$('wordEditor').open||$('taReviewDialog').open)return;
 const groups=session.parts.flatMap(p=>p.groups),values=Object.fromEntries(groups.map(g=>[g.field,String(g.input.value||'').trim()])),fields=taEditorReviewFields(session).filter(f=>f.raw.trim());
 const checks=$('taReviewChecks'),flags=[];
 if(Object.hasOwn(values,'Date of Service')&&!validDate(values['Date of Service']))flags.push('Select a valid service date.');
 if(Object.hasOwn(values,'Subject')&&(!values.Subject||!values.Location))flags.push('Technical Report needs a subject and location.');
 if(values.Issue&&(!values['Action Taken']||!values.Status))flags.push('Issue has no action taken or status. Review before saving.');
 if(!fields.length)flags.push('No supported nonempty text fields to review.');
 checks.replaceChildren(element('strong','Completeness check'),...flags.map(f=>element('p',f)));
 if(!flags.length)checks.append(element('p','No missing fields detected by the basic checks.'));
 $('taReviewResults').replaceChildren();$('taReviewStatus').textContent='';$('taReviewApply').disabled=true;
 taReviewRun={owner:taOwner(),storage:root,session,mode:session.tech?.mode,fields,suggestions:[],running:false};
 $('taReviewTitle').textContent='AI Review Report · Edit Word';taReviewDashboardInit(taReviewRun);$('taReviewDialog').showModal();
}

function taReviewOpen(){if(busy||nrWorking||nrDetailsBusy||!taOwner())return;const data=nrData();if(data.type==='PMS'){techToast('PMS uses a registered document template; review its Word file after creating.','info');return;}const d=$('taReviewDialog'),checks=$('taReviewChecks');checks.replaceChildren();const flags=[];if(!validDate(data.date))flags.push('Select a valid service date.');if(data.type==='TECHNICAL-REPORT'&&(!data.subject||!data.location||!data.mode))flags.push('Technical Report needs a mode, location and subject.');if(data.type==='DAILY-REPORT'&&data.issue.trim()&&(!data.action.trim()||!data.status))flags.push('Issue has no action taken or status. Review before creating.');if(data.type==='WEEKLY-MONITORING'&&!data.concern&&!data.details)flags.push('No monitoring details entered.');checks.append(element('strong','Completeness check'),...flags.map(f=>element('p',f)));if(!flags.length)checks.append(element('p','No missing fields detected by the basic checks.'));$('taReviewResults').replaceChildren();$('taReviewStatus').textContent='';$('taReviewApply').disabled=true;taReviewRun={owner:taOwner(),storage:root,serial:nrToken,fields:taReviewFields(),suggestions:[],running:false};$('taReviewTitle').textContent='AI Review Report';taReviewDashboardInit(taReviewRun);d.showModal();}
function taReviewCurrent(run){return taReviewRun===run&&$('taReviewDialog').open&&run.owner===taOwner()&&root===run.storage&&!busy&&!nrWorking&&!editorWorking&&!nrDetailsBusy&&(run.upload?queue.includes(run.upload)&&taUploadStep===2&&!document.querySelector('[data-page="import"]').hidden:run.session?editSession===run.session&&$('wordEditor').open&&!run.session.failed&&run.mode===run.session.tech?.mode:run.serial===nrToken&&!document.querySelector('[data-page="new-report"]').hidden)&&run.fields.every(f=>f.input?.isConnected&&!f.input.disabled&&!f.input.readOnly&&f.input.value===f.raw);}
function taReviewStep(run,delta,focusDirection){
 if(taReviewRun!==run||!$('taReviewDialog').open)return false;
 const index=run.fields.indexOf(run.activeField),next=index+delta;
 if(index<0||next<0||next>=run.fields.length)return false;
 run.activeField=run.fields[next];taReviewDashboard(run);
 const panel=$('taReviewResults'),nav=$('taReviewSections'),active=nav.querySelector('[aria-current="true"]');
 if(active&&nav.scrollWidth>nav.clientWidth){const a=active.getBoundingClientRect(),n=nav.getBoundingClientRect();if(a.left<n.left)nav.scrollLeft+=a.left-n.left;else if(a.right>n.right)nav.scrollLeft+=a.right-n.right;}
 if(focusDirection){const buttons=[...panel.querySelectorAll('.ta-review-carousel-nav button')];(buttons.find(b=>b.dataset.direction===focusDirection&&!b.disabled)||buttons.find(b=>!b.disabled))?.focus({preventScroll:true});}
 return true;
}
function taReviewBindSwipe(run){
 const panel=$('taReviewResults');let start=null;
 // Register real touch listeners even on desktops with touch-capable input.
 panel.taReviewSwipeController?.abort();
 const controller=new AbortController();panel.taReviewSwipeController=controller;
 const options={signal:controller.signal,passive:true};
 panel.addEventListener('touchstart',e=>{start=null;if(e.touches.length!==1||e.target.closest('button,input,label,a,textarea,select'))return;const p=e.touches[0];start={x:p.clientX,y:p.clientY,id:p.identifier,field:run.activeField};},options);
 panel.addEventListener('touchcancel',()=>{start=null;},options);
 panel.addEventListener('touchend',e=>{const a=start;start=null;if(!a||taReviewRun!==run||run.activeField!==a.field||e.touches.length)return;const p=Array.from(e.changedTouches).find(x=>x.identifier===a.id);if(!p||String(window.getSelection()||'').trim())return;const dx=p.clientX-a.x,dy=p.clientY-a.y;if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.5)taReviewStep(run,dx<0?1:-1);},options);
}
function taReviewCarouselNav(run){
 const index=run.fields.indexOf(run.activeField),nav=element('div',undefined,'ta-review-carousel-nav'),progress=element('div',undefined,'ta-review-carousel-progress'),count=element('span',(index+1)+' of '+run.fields.length+' sections');
 count.setAttribute('aria-live','polite');progress.append(count,element('small','Swipe left or right','ta-review-swipe-hint'));
 for(const [delta,direction,label,symbol] of [[-1,'previous','Previous section','‹'],[1,'next','Next section','›']]){
  const b=element('button',symbol);b.type='button';b.dataset.direction=direction;b.setAttribute('aria-label',label);b.disabled=index+delta<0||index+delta>=run.fields.length;b.onclick=()=>taReviewStep(run,delta,direction);if(delta<0)nav.append(b,progress);else nav.append(b);
 }
 return nav;
}
function taReviewDashboard(run){
 if(taReviewRun!==run)return;
 const nav=$('taReviewSections'),panel=$('taReviewResults');nav.replaceChildren();panel.replaceChildren();
 if(!run.fieldStates)run.fieldStates=new Map();
 if(!run.activeField||!run.fields.includes(run.activeField))run.activeField=run.fields[0]||null;
 $('taReviewGemini').setAttribute('aria-pressed',String(run.provider==='gemini'));$('taReviewGroq').setAttribute('aria-pressed',String(run.provider==='groq'));
 const selected=run.suggestions.filter(f=>f.check.checked).length;
 $('taReviewSelectionCount').textContent=selected+' selected';$('taReviewApply').disabled=run.running||!selected;
 for(const f of run.fields){
  const suggestion=run.suggestions.find(s=>s.input===f.input),state=run.fieldStates.get(f.input),btn=element('button',undefined,'ta-review-section'),label=element('span',f.label),mark=element('small',suggestion?(suggestion.check.checked?'✓':'○'):state?.kind==='same'?'✓':state?.kind==='error'?'!':state?.kind==='working'?'…':f.raw.trim().length>1000?'–':'·');
  btn.type='button';btn.setAttribute('aria-current',f===run.activeField?'true':'false');mark.setAttribute('aria-hidden','true');mark.dataset.state=suggestion?'suggestion':state?.kind||'idle';btn.append(label,mark);
  btn.onclick=()=>{run.activeField=f;taReviewDashboard(run);[...nav.children].find(b=>b.getAttribute('aria-current')==='true')?.focus();};nav.append(btn);
 }
 const f=run.activeField;if(!f){panel.append(element('p','No supported nonempty text fields to review.','ta-review-empty'));return;}
 const previousIndex=run.fields.indexOf(run.renderedField),currentIndex=run.fields.indexOf(f),shell=element('div',undefined,'ta-review-reveal-shell');
 if(previousIndex>=0&&previousIndex!==currentIndex)shell.dataset.reveal=currentIndex>previousIndex?'forward':'backward';
 run.renderedField=f;
 const title=element('h3',f.label),original=element('div',f.raw,'ta-review-original'),suggestion=run.suggestions.find(s=>s.input===f.input),state=run.fieldStates.get(f.input);
 if(run.fields.length>1)panel.append(taReviewCarouselNav(run));
 panel.append(shell);
 shell.append(title,element('small','Original text','ta-review-field-label'),original,element('small','Improved text','ta-review-field-label'));
 if(suggestion){
  const box=element('div',suggestion.corrected,'ta-review-improved'),choice=element('label',undefined,'ta-review-choice');choice.append(suggestion.check,element('span','Apply this suggestion'));suggestion.check.onchange=()=>taReviewDashboard(run);shell.append(box,choice);
 }else{
  const message=f.raw.trim().length>1000?'This field exceeds the 1,000-character review limit.':state?.kind==='same'?'No changes suggested. Your original text is retained.':state?.kind==='error'?state.message:state?.kind==='working'?'Reviewing this section…':run.running?'Waiting for review…':'Choose Gemini AI or Groq AI to review this section.';
  shell.append(element('div',message,'ta-review-empty'));
 }
}
function taReviewDashboardInit(run){$('taReviewDialog').classList.toggle('ta-upload-review-clean',!!run.upload);run.activeField=run.fields[0]||null;run.renderedField=null;run.fieldStates=new Map();run.provider='';taReviewBindSwipe(run);$('taReviewCheckPanel').open=!!$('taReviewChecks').querySelector('p:not(:last-child)')||$('taReviewChecks').textContent.includes('needs')||$('taReviewChecks').textContent.includes('Select a valid');taReviewDashboard(run);}
async function taReviewGenerate(provider){
 const run=taReviewRun;if(!run||run.running||!taReviewCurrent(run))return;const fields=run.fields.filter(f=>f.raw.trim().length<=1000);if(!fields.length){$('taReviewStatus').textContent='Enter text (1–1,000 characters per field) before reviewing.';return;}
 if(!await techConfirm({title:'Review '+fields.length+' report fields?',message:'Send these text fields to '+(provider==='groq'?'Groq':'Gemini')+' for automatic grammar correction, sentence improvement and professional technical wording. This uses up to '+fields.length+' existing AI requests.',notes:['Do not submit confidential information. Review the suggestions before applying.'],accept:'Review text',tone:'info'})||run.running||!taReviewCurrent(run))return;
 run.running=true;run.provider=provider;run.suggestions=[];run.fieldStates=new Map();$('taReviewGemini').disabled=$('taReviewGroq').disabled=true;taReviewDashboard(run);
 try{
  for(const [i,f] of fields.entries()){
   if(!taReviewCurrent(run))break;
   $('taReviewStatus').textContent='Reviewing '+(i+1)+' of '+fields.length+' fields…';run.fieldStates.set(f.input,{kind:'working'});taReviewDashboard(run);
   try{
    let corrected=await window.techCorrectGrammar(f.raw,provider);if(!taReviewCurrent(run))break;
    if(f.id==='nrSubject'||f.label==='Subject')corrected=corrected.replace(/\s+/g,' ').toUpperCase();
    const max=f.input.maxLength>0?f.input.maxLength:(f.label==='Subject'||f.id==='nrSubject'?120:2000);if(corrected.length>max)throw Error('Suggestion exceeds the field limit. Original text unchanged.');
    if(corrected.trim()===f.raw.trim())run.fieldStates.set(f.input,{kind:'same'});
    else{const check=element('input');check.type='checkbox';check.checked=true;run.suggestions.push({...f,corrected,check});run.fieldStates.set(f.input,{kind:'suggestion'});}
   }catch(e){if(!taReviewCurrent(run))break;run.fieldStates.set(f.input,{kind:'error',message:e.message});}
   if(taReviewCurrent(run))taReviewDashboard(run);
  }
  if(taReviewCurrent(run)){$('taReviewStatus').textContent=run.upload?'':run.suggestions.length+' suggested changes · '+(run.fields.length-fields.length)+' longer fields skipped. Review meaning and factual accuracy before applying.';}
 }finally{run.running=false;if(taReviewRun===run){$('taReviewGemini').disabled=$('taReviewGroq').disabled=false;taReviewDashboard(run);}}
}
function taReviewApply(){const run=taReviewRun;if(!run||run.running||!taReviewCurrent(run))return;const chosen=run.suggestions.filter(f=>f.check.checked);if(!chosen.length){$('taReviewStatus').textContent='Select at least one suggestion to apply.';return;}for(const f of chosen){const el=f.input;el.value=f.corrected;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}if(run.session){updateEditorCount();queueLivePreview(run.session,0);}else if(!run.upload)nrUpdateName();$('taReviewDialog').close();if(!run.session&&!run.upload)taDraftFlush(true);techToast(run.session?'Suggestions applied to editor. Apply edits to save the Word report.':'Selected suggestions applied.','ok');}