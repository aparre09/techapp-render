// Restore only safe top-level routes; never reconstruct an unsaved report after a full reload.
function taReleaseStartPage(href,pending=null,expected='',current=''){
 const url=new URL(href),allowed=['saved','sites','workspace','attendance'],hash=url.hash.slice(1);
 const page=url.searchParams.get('_ta_page');
 if(url.searchParams.has('_ta_release')&&allowed.includes(page))return page;
 if(expected&&expected===current&&pending?.release===expected&&allowed.includes(pending.page)&&Number.isFinite(pending.at)&&Date.now()-pending.at>=0&&Date.now()-pending.at<300000)return pending.page;
 return allowed.includes(hash)?hash:'saved';
}
function taInitialPage(){
 let pending=null,expected='';
 try{pending=JSON.parse(sessionStorage.getItem('techapp.release.return-page')||'null');expected=sessionStorage.getItem('techapp.expected.release')||'';sessionStorage.removeItem('techapp.release.return-page');}catch{}
 const url=new URL(location.href),current=(document.querySelector('.techapp-version')?.textContent||'').trim().replace(/^v/,'');
 const page=taReleaseStartPage(url.href,pending,expected,current);
 if(url.searchParams.has('_ta_page')||url.searchParams.has('_ta_release')||url.hash!=='#'+page){
  url.searchParams.delete('_ta_page');url.searchParams.delete('_ta_release');url.hash=page;
  try{history.replaceState(history.state,'',url.href);}catch{}
 }
 return page;
}
// Report folder calendar filters.
function allReportRowsForDate(key){return selectedRows().filter(r=>savedReportType(r)===key);}
function reportDateFilters(rows){const [year]=localDate().split('-');const years=[...new Set([year,...rows.map(r=>r.year).filter(Boolean)])].sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));populateFilter('yearFilter',years,'All years');const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));populateFilter('monthFilter',months,'All months');for(const opt of $('monthFilter').options)if(opt.value)opt.textContent=new Date(2000,Number(opt.value)-1,1).toLocaleString('en-US',{month:'long'});}
$('newReport').onclick=nrOpen;$('nrSite').onchange=nrSiteChanged;$('nrType').onchange=nrTypeChanged;for(const b of document.querySelectorAll('#nrMobileModes button'))b.addEventListener('click',()=>{if($('nrMode').disabled||nrFormBlocked())return;$('nrMode').value=b.dataset.mode;$('nrMode').dispatchEvent(new Event('change',{bubbles:true}));});$('nrMobileSigToggle').onclick=()=>{const b=$('nrMobileSigToggle');b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));};$('nrMode').onchange=()=>{nrDetailsEpoch++;nrDetailsLast='';ntCreateSuggestions.close();nrPresetFields();nrMessage('');$('nrSubjectAiStatus').hidden=true;ntCreateSuggestions.refresh();};$('nrSubject').addEventListener('input',()=>{nrUncheckEmptyForIssue();const el=$('nrSubject'),start=el.selectionStart,end=el.selectionEnd;el.value=el.value.toUpperCase();if(start!==null&&end!==null)el.setSelectionRange(start,end);if(nameToken(el.value,120))el.removeAttribute('aria-invalid');nrUpdateName();});$('nrSubject').addEventListener('change',()=>{ $('nrSubject').value=$('nrSubject').value.toUpperCase();$('nrSubjectAiStatus').hidden=true;nrUpdateName();});$('nrSubjectGemini').onclick=()=>void nrGenerateSubject('gemini');$('nrSubjectGroq').onclick=()=>void nrGenerateSubject('groq');$('nrDate').oninput=nrUpdateName;$('nrAlsoPdf').onchange=()=>{nrUpdateName();if($('nrAlsoPdf').checked)void ensureConverter().catch(()=>{});};$('nrEmptyReport').onchange=()=>{nrSyncEmptyStatus();for(const id of ['ndStatus','nrStatus','nrSubject'])$(id).removeAttribute('aria-invalid');nrMessage('');nrUpdateName();};for(const id of ['ndStatus','nrStatus'])$(id).addEventListener('change',()=>{if(nrEmptyFields()?.status!==$(id))return;nrSyncEmptyStatus(true);nrUpdateName();});$('nrPreview').onclick=nrPreview;$('ndPreview').onclick=nrPreview;$('ndCreate').onclick=()=>nrCreate(false);$('nrContinue').onclick=()=>nrCreate(true);$('nrTemplateRegister').onclick=nrRegister;$('nrTemplateUse').onclick=()=>nrCreate(false);$('wmCreate').onclick=wmManualSave;$('wmPreview').onclick=wmPreview;

 document.querySelectorAll('.nav a').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const name=a.getAttribute('href').slice(1);if(name==='saved'&&!busy)backToReportTypes(false);showPage(name);}));document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.go)));window.addEventListener('popstate',()=>showPage(location.hash.slice(1),false));window.addEventListener('hashchange',()=>showPage(location.hash.slice(1),false));renderQueue();renderLibrary();renderSites();buttons();showPage(taInitialPage(),false);renderConverterBanner();checkAI(); // Shared storage opens only after verified Google login.
