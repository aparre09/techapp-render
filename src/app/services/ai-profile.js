function ndAIProfileClose(){ $('techAccountMenu').open=false; }
function ndAIProfileFocus(){const trigger=$('techAccountMenu').querySelector('summary');if(trigger?.isConnected&&!document.querySelector('.layout').inert)trigger.focus({preventScroll:true});}
function ndAIProfileAvailable(){return !document.querySelector('.layout').inert&&!busy&&!nrWorking&&!editorWorking&&!ndPresetWorking&&!ndAISetupWorking&&!wordConfirmPending&&!document.querySelector('dialog[open]');}
let ndAIUsageRevision=0;
async function ndAIUsageRefresh(){
 const dialog=$('ndAIUsageDialog');if(!dialog.open)return;
 const revision=++ndAIUsageRevision;
 $('ndAIUsageRefresh').disabled=true;$('ndAIUsageState').textContent='Loading usage…';$('ndAIUsageData').hidden=true;
 try{
  if(typeof window.techAIUsage!=='function')throw Error('Refresh TechApp to load the usage monitor.');
  const d=await window.techAIUsage();
  if(!dialog.open||revision!==ndAIUsageRevision)return;
  $('ndAIUsageRemaining').textContent=d.remaining+' / '+d.limit;
  $('ndAIUsageProgress').max=d.limit;$('ndAIUsageProgress').value=d.used;
  $('ndAIUsageUsed').textContent=d.used+' requests used · '+Math.round(d.used/d.limit*100)+'%';
  $('ndAIUsageGemini').textContent=String(d.gemini);$('ndAIUsageGroq').textContent=String(d.groq);$('ndAIUsageLegacy').textContent=String(d.unclassified);$('ndAIUsageLegacyRow').hidden=d.unclassified===0;
  $('ndAIUsageReset').textContent=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(d.reset_at));
  $('ndAIUsageData').hidden=false;$('ndAIUsageState').textContent='Updated just now.';
 }catch(e){if(dialog.open&&revision===ndAIUsageRevision)$('ndAIUsageState').textContent=e.message||'Could not load AI usage.';}
 finally{if(dialog.open&&revision===ndAIUsageRevision)$('ndAIUsageRefresh').disabled=false;}
}
function ndAIUsageOpen(){
 if(!ndAIProfileAvailable())return;
 ndAIProfileClose();$('ndAIUsageDialog').showModal();void ndAIUsageRefresh();
}
$('ndAIUsageMenu').onclick=ndAIUsageOpen;
$('ndAIUsageRefresh').onclick=()=>void ndAIUsageRefresh();
$('ndAIUsageClose').onclick=()=>$('ndAIUsageDialog').close();
$('ndAIUsageDialog').addEventListener('cancel',e=>{e.preventDefault();$('ndAIUsageDialog').close();});
$('ndAIUsageDialog').addEventListener('close',()=>{ndAIUsageRevision++;$('ndAIUsageData').hidden=true;ndAIProfileFocus();});
function ndAISetupOpen(provider){
 if(!ndAIProfileAvailable())return;
 ndAIProfileClose();ndGeminiShow(provider==='gemini');ndGroqShow(provider==='groq');
 $('ndAISetupTitle').textContent=provider==='gemini'?'Gemini setup':'Groq AI setup';
 $('ndAISetupDialog').showModal();
 void (provider==='gemini'?ndGeminiManage('key-status'):ndGroqManage('key-status'));
}
function ndAISetupClose(){
 if(ndAISetupWorking)return;
 if($('ndAISetupDialog').open)$('ndAISetupDialog').close();
}
$('ndAISetupClose').onclick=ndAISetupClose;
$('ndAISetupDialog').addEventListener('cancel',e=>{e.preventDefault();ndAISetupClose();});
$('ndAISetupDialog').addEventListener('close',()=>{ndGeminiShow(false);ndGroqShow(false);ndAIProfileFocus();});
for(const id of ['ndStatus','nrStatus','ndPresetStatus'])$(id).addEventListener('change',()=>{const el=$(id);if(ND_STATUS_OPTIONS.includes(el.value)||!el.value){for(const opt of [...el.options])if(opt.dataset.legacyStatus==='true')opt.remove();}});$('ndPremade').onclick=()=>ndPresetOpen();$('ndSavePremade').onclick=()=>{ndSuggestClose();void ndReportSavePremade();};$('ndReportGemini').onclick=()=>{ndSuggestClose();void ndReportGenerate('gemini');};$('ndReportGroq').onclick=()=>{ndSuggestClose();void ndReportGenerate('groq');};$('ndPresetClose').onclick=()=>{if(!ndPresetWorking)$('ndPresetDialog').close();};$('ndPresetDialog').addEventListener('cancel',e=>{if(ndPresetWorking){e.preventDefault();return;}if(!$('ndPresetEditorDialog').hidden){e.preventDefault();ndPresetCloseEditor();}});$('ndPresetDialog').addEventListener('close',()=>{ndPresetSetEditorVisible(false);});$('ndPresetSearch').oninput=ndPresetRender;$('ndPresetReset').onclick=$('ndPresetEditorClose').onclick=ndPresetCloseEditor;$('ndPresetGenerate').onclick=()=>ndPresetGenerate(false);$('ndPresetGroq').onclick=()=>ndPresetGenerate(false,'groq');$('ndPresetOffline').onclick=()=>ndPresetGenerate(true);$('ndGeminiSetup').onclick=()=>ndAISetupOpen('gemini');$('ndGroqSetup').onclick=()=>ndAISetupOpen('groq');$('ndGroqSave').onclick=()=>ndGroqManage('key-save');$('ndGroqRemove').onclick=()=>ndGroqManage('key-remove');$('ndGroqKey').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void ndGroqManage('key-save');}});$('ndGeminiSave').onclick=()=>ndGeminiManage('key-save');$('ndGeminiRemove').onclick=()=>ndGeminiManage('key-remove');$('ndGeminiKey').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void ndGeminiManage('key-save');}});$('ndPresetForm').onsubmit=e=>{e.preventDefault();ndPresetChange('save',ndPresetEdit,ndPresetReadFields(1));};
