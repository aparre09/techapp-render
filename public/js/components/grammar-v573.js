
let taGrammarState=null,taGrammarProvider='groq';
const taGrammarIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 17 4-11 4 11M4.5 13h5M13 15l3 3 5-7"/></svg>';
function taGrammarControl(input,label,heading){
 // Preserve field layout without individual grammar AI buttons.
 if(!input||input.dataset.grammarAttached||!heading||!input.closest('[data-page="new-report"],#wordEditor'))return;
 input.dataset.grammarAttached='true';
 const wrap=element('div',undefined,'ta-grammar-label');heading.before(wrap);wrap.append(heading);
 const field=element('div',undefined,'ta-mobile-writing-box');input.before(field);field.append(input);
}
function taGrammarAttachStatic(){
 const fields={nrSubject:'Subject',nrCauses:'Causes',nrAction:'Action Taken',nrRecommendation:'Recommendation',ndTasks:'Daily Task',ndIssue:'Issue',ndAction:'Action Taken',ndRemarks:'Remarks',ndRecommendation:'Recommendation',wmConcern:'Concern',wmDetails:'Details',wmFinding:'Findings',wmRemarks:'Remarks',wmRecommendation:'Recommendation',gmailBody:'Message'};
 for(const [id,label] of Object.entries(fields)){const input=$(id),heading=document.querySelector('label[for="'+id+'"]');if(input&&heading)taGrammarControl(input,label,heading);}
}
function taGrammarAttachEditor(session){
 const allowed=new Set(['Subject','Issue','Daily Task','Action Taken','Causes','Remarks','Recommendation']);
 for(const g of session.parts.flatMap(p=>p.groups)){if(!allowed.has(g.field)||g.input.tagName!=='TEXTAREA')continue;let row=g.row;if(row.tagName==='LABEL'){const replacement=element('div');for(const attr of row.attributes)replacement.setAttribute(attr.name,attr.value);replacement.append(...row.childNodes);row.replaceWith(replacement);g.row=row=replacement;}taGrammarControl(g.input,g.field,row.querySelector('.editor-field-label'));}
 for(const [label,input] of Object.entries(session.tech?.extra||{})){let row=input.parentElement;if(row.tagName==='LABEL'){const replacement=element('div');for(const attr of row.attributes)replacement.setAttribute(attr.name,attr.value);replacement.append(...row.childNodes);row.replaceWith(replacement);row=replacement;}taGrammarControl(input,label,row.querySelector('.editor-field-label'));}
}
function taGrammarOpen(input,label){
 if(input.disabled||input.readOnly||busy||nrWorking||editorWorking||nrDetailsBusy||wordConfirmPending||$('taGrammarDialog').open)return;
 const raw=input.value;if(!raw.trim()){techToast('Enter text before improving writing.','error');return;}if(raw.trim().length>1000){techToast('Check up to 1,000 characters at a time. Shorten this field before checking.','error');return;}
 const session=input.closest('#wordEditor')?editSession:null,create=input.closest('[data-page="new-report"]'),gmail=input.id==='gmailBody',serial=nrToken,storage=root;
 taGrammarState={input,label,raw,session,create,gmail,serial,storage,corrected:'',running:false,provider:taGrammarProvider};
 $('taGrammarField').textContent=label;$('taGrammarOriginal').textContent=raw;$('taGrammarCorrected').textContent='';$('taGrammarChoose').hidden=false;$('taGrammarResult').hidden=true;$('taGrammarCheck').hidden=false;$('taGrammarCheck').disabled=false;$('taGrammarApply').hidden=true;$('taGrammarApply').disabled=false;taGrammarStatus('');taGrammarSelect(taGrammarProvider);
 $('taGrammarDialog').showModal();
}
function taGrammarStatus(message,error=false){$('taGrammarStatus').textContent=message;$('taGrammarStatus').dataset.error=String(error);}
function taGrammarSelect(provider){const s=taGrammarState;if(!s||s.running)return;s.provider=provider;taGrammarProvider=provider;for(const b of $('taGrammarDialog').querySelectorAll('[data-grammar-provider]'))b.setAttribute('aria-pressed',String(b.dataset.grammarProvider===provider));}
function taGrammarCurrent(s){return taGrammarState===s&&$('taGrammarDialog').open&&s.input.isConnected&&s.input.value===s.raw&&root===s.storage&&!busy&&!nrWorking&&!editorWorking&&!nrDetailsBusy&&(!s.session||editSession===s.session&&$('wordEditor').open)&&(!s.create||nrToken===s.serial&&!s.create.hidden)&&(!s.gmail||!!s.input.closest('dialog[open]'));}
function taGrammarClose(){taGrammarState=null;if($('taGrammarDialog').open)$('taGrammarDialog').close();}
async function taGrammarCheck(){
 const s=taGrammarState;if(!s||s.running||!taGrammarCurrent(s))return;
 s.running=true;$('taGrammarCheck').disabled=true;for(const b of $('taGrammarDialog').querySelectorAll('[data-grammar-provider]'))b.disabled=true;taGrammarStatus('Improving writing…');
 try{if(typeof window.techCorrectGrammar!=='function')throw Error('AI connection unavailable. Refresh TechApp.');let corrected=await window.techCorrectGrammar(s.raw,s.provider);if(!taGrammarCurrent(s))return;
 if(s.input.id==='nrSubject')corrected=corrected.replace(/\s+/g,' ').toUpperCase();
 const max=s.input.maxLength>0?s.input.maxLength:s.label==='Subject'?120:2000;if(corrected.length>max)throw Error('The correction exceeds this field’s character limit. Original text is unchanged.');
 s.corrected=corrected;$('taGrammarCorrected').textContent=corrected;$('taGrammarResult').hidden=false;$('taGrammarChoose').hidden=true;$('taGrammarCheck').hidden=true;$('taGrammarApply').hidden=false;taGrammarStatus(corrected===s.raw?'No changes needed.':'Review the improved text before applying it.');
 }catch(e){if(taGrammarState===s)taGrammarStatus(e.message||'Improve Writing unavailable.',true);}
 finally{if(taGrammarState===s){s.running=false;$('taGrammarCheck').disabled=false;for(const b of $('taGrammarDialog').querySelectorAll('[data-grammar-provider]'))b.disabled=false;}}
}
function taGrammarApply(){const s=taGrammarState;if(!s||s.running||!s.corrected||!taGrammarCurrent(s)){taGrammarStatus('The original text changed. Close and try again.',true);return;}s.input.value=s.corrected;s.input.dispatchEvent(new Event('input',{bubbles:true}));s.input.dispatchEvent(new Event('change',{bubbles:true}));if(s.session&&s.session===editSession){updateEditorCount();queueLivePreview(s.session,0);}taGrammarClose();techToast('Improve Writing applied.','ok');}
$('taGrammarCheck').onclick=taGrammarCheck;$('taGrammarApply').onclick=taGrammarApply;$('taGrammarCancel').onclick=taGrammarClose;$('taGrammarClose').onclick=taGrammarClose;$('taGrammarDialog').addEventListener('cancel',e=>{e.preventDefault();taGrammarClose();});$('taGrammarDialog').addEventListener('close',()=>{taGrammarState=null;});for(const b of $('taGrammarDialog').querySelectorAll('[data-grammar-provider]'))b.onclick=()=>taGrammarSelect(b.dataset.grammarProvider);
taGrammarAttachStatic();
