// Installed Android app only: refresh the library without reloading or losing draft forms.
function pullRefreshPageAllowed(allowProfile=false){
 return !!document.querySelector('.page[data-page="saved"]:not([hidden]),.page[data-page="sites"]:not([hidden]),.page[data-page="workspace"]:not([hidden]),.page[data-page="new-report"]:not([hidden])')&&!document.querySelector('dialog[open]')&&(allowProfile||!el('techAccountMenu').open)&&!document.body.classList.contains('ta-locked');
}
function pullRefreshReady(allowProfile=false){return signedIn&&connected()&&!connecting&&!pendingAuth&&!reading&&!busy&&!running&&!nrWorking&&!editorWorking&&!ndPresetWorking&&!wordConfirmPending&&!document.hidden&&pullRefreshPageAllowed(allowProfile);}
function techReleaseVersion(markup){return /<span class="techapp-version">v(\d+(?:\.\d+)+)<\/span>/.exec(markup)?.[1]||'';}
function techReleaseNewer(remote,current){
 if(!/^\d+(?:\.\d+)+$/.test(remote)||!/^\d+(?:\.\d+)+$/.test(current))return false;
 const a=remote.split('.').map(Number),b=current.split('.').map(Number);
 for(let i=0;i<Math.max(a.length,b.length);i++){const delta=(a[i]||0)-(b[i]||0);if(delta)return delta>0;}
 return false;
}
async function checkMobileRelease(){
 const current=(document.querySelector('.techapp-version')?.textContent||'').trim().replace(/^v/,'');
 const url=new URL('/index.html',location.origin);url.searchParams.set('_ta_check',String(Date.now()));
 const response=await fetch(url.href,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Release check failed ('+response.status+').');
 const latest=techReleaseVersion(await response.text());
 if(!latest||!/^\d+(?:\.\d+)+$/.test(current))throw Error('Could not verify the current release.');
 if(techReleaseNewer(current,latest))throw Error('Server is currently serving v'+latest+'; keeping v'+current+'.');return techReleaseNewer(latest,current)?latest:'';
}
// Carry the active page in both the fragment and query, so a shell redirect cannot silently select Home.
function techReleaseNavigation(href,latest,page){
 const next=new URL(href);next.searchParams.delete('_ta_check');next.searchParams.set('_ta_release',latest+'-'+Date.now());
 next.searchParams.set('_ta_page',page);next.hash=page;return next;
}
async function pullRefreshLibrary(progress=()=>{},verifiedRelease,allowProfile=false){
 if(!pullRefreshReady(allowProfile))throw Error('Refresh is unavailable while editing or saving.');
 reading=true;setBusy(true);
 try{
  progress('Checking for updates…');
  let latest='',checkFailed=false;
  try{latest=verifiedRelease===undefined?await checkMobileRelease():verifiedRelease;}catch(e){checkFailed=true;versionState(e.message);}
  if(!signedIn||!connected())throw Error('Reconnect Google to refresh.');
  // Draft persistence is disabled; never reload or refresh form data while Create Report is open.
  if(document.querySelector('.page[data-page="new-report"]:not([hidden])')){
   const message=latest?'Update v'+latest+' available. Finish your report, then pull from another page.':checkFailed?'Update check unavailable. Report preserved.':'Up to date · Report preserved';
   versionState(message);return {updating:false,checkFailed,message};
  }
  if(latest){
   if((!pullRefreshPageAllowed(allowProfile)||!!document.querySelector('.page[data-page="new-report"]:not([hidden])'))||document.hidden||connecting||pendingAuth||running||nrWorking||editorWorking||ndPresetWorking||wordConfirmPending||queue.length)throw Error('Update v'+latest+' available. Finish current work, then pull again.');
   progress('Updating to v'+latest+'…');
   // Persist the still-valid session before navigating; no sign-out or storage reset.
   await saveSession();
   if(!signedIn||!connected()||(!pullRefreshPageAllowed(allowProfile)||!!document.querySelector('.page[data-page="new-report"]:not([hidden])'))||document.hidden||running||nrWorking||editorWorking||ndPresetWorking||wordConfirmPending||queue.length)throw Error('Update paused. Finish current work and pull again.');
   try{const registration=await navigator.serviceWorker?.getRegistration();if(registration)await registration.update();}catch(e){console.warn('Worker update check:',e.message);}
   if(!signedIn||!connected()||(!pullRefreshPageAllowed(allowProfile)||!!document.querySelector('.page[data-page="new-report"]:not([hidden])'))||document.hidden||running||nrWorking||editorWorking||ndPresetWorking||wordConfirmPending||queue.length)throw Error('Update paused. Finish current work and try again.');
   const page=document.querySelector('.page[data-page]:not([hidden])')?.dataset.page;
   if(!['saved','sites','workspace'].includes(page))throw Error('Update paused. Finish your current work and try again.');
   const next=techReleaseNavigation(location.href,latest,page);
   try{sessionStorage.setItem('techapp.expected.release',latest);sessionStorage.setItem('techapp.release.return-page',JSON.stringify({page,release:latest,at:Date.now()}));}catch{}
   location.replace(next.href);
   return {updating:true};
  }
  progress('Refreshing reports…');
  await enqueue(async()=>{assertCloud();await refreshHead(true,false);});
  if(!signedIn||!connected())throw Error('Reconnect Google to refresh.');
  await refreshLibrary();status('Supabase refresh verified · '+state.rows.length+' entries');
  return {updating:false,checkFailed};
 }finally{reading=false;setBusy(false);}
}
function versionState(message){const node=el('taVersionState');if(node)node.textContent=message;}
function pullRefreshDistance(dx,dy){return dy>0&&dy>Math.abs(dx)*1.25?Math.min(140,dy):0;}
function installMobilePullRefresh(){
 if(!mobileAuth)return;
 document.documentElement.classList.add('ta-installed-pull-refresh');
 const indicator=el('taPullRefresh'),label=el('taPullRefreshLabel');
 let gesture=null,refreshing=false,hideTimer=0;
 const reset=()=>{gesture=null;if(!refreshing){indicator.hidden=true;indicator.removeAttribute('data-phase');}};
 const show=(phase,message,amount=0)=>{clearTimeout(hideTimer);indicator.hidden=false;indicator.dataset.phase=phase;indicator.style.setProperty('--ta-pull-offset',Math.min(28,amount/5)+'px');label.textContent=message;};
 const eligibleTarget=target=>{
  if(!(target instanceof Element)||target.closest('input,textarea,select,[contenteditable],#taMobileNav,#techAccountMenu,dialog'))return false;
  for(let node=target;node&&node!==document.body;node=node.parentElement){
   const css=getComputedStyle(node);
   if((/(auto|scroll)/.test(css.overflowY)&&node.scrollHeight>node.clientHeight+2&&node.scrollTop>2)||(/(auto|scroll)/.test(css.overflowX)&&node.scrollWidth>node.clientWidth+2&&Math.abs(node.scrollLeft)>2))return false;
  }
  return (document.scrollingElement?.scrollTop||window.scrollY||0)<=2;
 };
 document.addEventListener('touchstart',e=>{
  if(refreshing||e.touches.length!==1||!pullRefreshReady()||!eligibleTarget(e.target)){reset();return;}
  clearTimeout(hideTimer);indicator.hidden=true;
  const t=e.touches[0];gesture={id:t.identifier,x:t.clientX,y:t.clientY,distance:0,active:false};
 },{passive:true});
 document.addEventListener('touchmove',e=>{
  if(!gesture)return;
  if(e.touches.length!==1||!pullRefreshReady()||(document.scrollingElement?.scrollTop||window.scrollY||0)>2||!eligibleTarget(e.target)){reset();return;}
  const t=e.touches[0];if(t.identifier!==gesture.id){reset();return;}
  const dx=t.clientX-gesture.x,dy=t.clientY-gesture.y;
  if(!gesture.active&&(dy< -8||Math.abs(dx)>15&&Math.abs(dx)>dy)){reset();return;}
  const distance=pullRefreshDistance(dx,dy);
  gesture.distance=distance;
  if(distance<12&&!gesture.active)return;
  gesture.active=true;
  if(e.cancelable)e.preventDefault();
  show(distance>=85?'ready':'pull',distance>=85?'Release to refresh':'Pull down to refresh',distance);
 },{passive:false});
 document.addEventListener('touchend',e=>{
  if(!gesture)return;
  const g=gesture;gesture=null;
  if(g.active&&e.cancelable)e.preventDefault();
  if(!g.active||g.distance<85||!pullRefreshReady()){reset();return;}
  refreshing=true;show('refreshing','Refreshing…',85);
  void pullRefreshLibrary(message=>show('refreshing',message,85)).then(result=>{if(!result.updating)show('done',result.message||(result.checkFailed?'Reports refreshed · Update check unavailable':'Up to date'),60);}).catch(err=>show('error',err.message||'Refresh failed. Try again.',60)).finally(()=>{
   refreshing=false;hideTimer=setTimeout(reset,indicator.dataset.phase==='error'?4000:1000);
  });
 },{passive:false});
 document.addEventListener('touchcancel',reset,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
}
installMobilePullRefresh();

// Release checks are separate from cloud data refresh, and never reload an active form.
let versionChecking=false,lastVersionCheck=0;
const versionButton=el('taVersionRefresh');
async function checkVersionAndOffer(force=false){
 if(versionChecking||!navigator.onLine||document.hidden||(!force&&Date.now()-lastVersionCheck<180000))return;
 if(!force&&!pullRefreshReady())return;
 versionChecking=true;lastVersionCheck=Date.now();if(versionButton)versionButton.disabled=true;versionState('Checking deployed version…');
 try{const latest=await checkMobileRelease();if(!latest){versionState('Up to date · '+(document.querySelector('.techapp-version')?.textContent||'').trim());if(versionButton)versionButton.textContent='Refresh / Check updates';return;}
 versionState('Update v'+latest+' is available.');if(versionButton)versionButton.textContent='Update to v'+latest;
 }catch(e){versionState(e.message||'Update check unavailable.');}finally{versionChecking=false;if(versionButton)versionButton.disabled=false;}
}
if(versionButton)versionButton.onclick=async()=>{
 if(versionChecking)return;
 if(!navigator.onLine){versionState('Offline. Connect to refresh TechApp.');return;}
 versionChecking=true;versionButton.disabled=true;lastVersionCheck=Date.now();
 versionState('Checking deployed version…');
 let navigating=false,latest='';
 try{
  latest=await checkMobileRelease();
  if(!pullRefreshReady(true)||queue.length){
   versionButton.textContent=latest?'Update to v'+latest:'Refresh / Check updates';
   versionState(latest?'Update v'+latest+' available. Finish editing or saving and retry.':'App is up to date. Finish current activity before refreshing reports.');
   return;
  }
  const result=await pullRefreshLibrary(versionState,latest,true);
  navigating=result.updating;
  if(!navigating){
   versionButton.textContent=latest?'Update to v'+latest:'Refresh / Check updates';
   versionState(result.message||'Reports refreshed · latest version verified.');
  }
 }catch(e){versionState(e.message||'Refresh failed. Please retry.');}
 finally{versionChecking=false;versionButton.disabled=false;}
};
try{const expected=sessionStorage.getItem('techapp.expected.release'),current=(document.querySelector('.techapp-version')?.textContent||'').trim().replace(/^v/,'');if(expected){sessionStorage.removeItem('techapp.expected.release');versionState(techReleaseNewer(expected,current)?'Update not loaded yet. Check for updates again.':'App updated to v'+current+'.');}}catch{}
window.addEventListener('focus',()=>void checkVersionAndOffer());
window.addEventListener('online',()=>void checkVersionAndOffer());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkVersionAndOffer();});
setInterval(()=>void checkVersionAndOffer(),180000);

el('taImportLocal').onclick=()=>void importLocal();el('taCheckCloud').onclick=()=>void checkCloud();
setInterval(()=>void refreshView(),10000);window.addEventListener('focus',()=>void refreshView());document.addEventListener('visibilitychange',()=>void refreshView());
