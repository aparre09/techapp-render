
(function(){
 const q=document.getElementById('dailyGlobalQuery'),clear=document.getElementById('dailyGlobalClear');
 let technicalSearchTimer;
 const panel=$('dailyGlobalResults'),box=$('dailyGlobalSearch'),dialog=$('reportDialog');
 dialog.addEventListener('close',()=>{if(!dialog.open)taClearLocatedFile();});
 q.setAttribute('aria-controls','dailyGlobalResults');q.setAttribute('aria-expanded','false');
 const run=()=>{clearTimeout(technicalSearchTimer);renderDailyGlobalSearch();};
 const reset=()=>{taClearLocatedFile();q.value='';q.dataset.limit='80';q.dataset.searchMode='suggest';q.dataset.dismissed='false';run();};
 const dismiss=()=>{if(panel.hidden||q.dataset.searchMode==='full')return false;q.dataset.dismissed='true';run();return true;};
 window.taDismissFolderSuggestions=dismiss;
 q.addEventListener('input',()=>{taClearLocatedFile();taRefreshSearchDots(taDailySearchNormalize(q.value));clearTimeout(technicalSearchTimer);q.dataset.limit='80';q.dataset.searchMode='suggest';q.dataset.dismissed='false';if(q.value.trim()){technicalSearchTimer=setTimeout(()=>{if(dialog.open)renderDailyGlobalSearch();},130);}else run();});
 q.addEventListener('focus',()=>{if(q.value.trim()&&q.dataset.searchMode!=='full'){q.dataset.dismissed='false';run();}});
 q.addEventListener('keydown',e=>{if(e.key==='Escape'&&q.value){e.preventDefault();e.stopPropagation();if(!dismiss())reset();}else if(e.key==='Enter'&&q.value.trim()){e.preventDefault();q.dataset.searchMode='full';q.dataset.dismissed='false';q.dataset.limit='80';run();}else if(e.key==='ArrowDown'&&q.value.trim()){e.preventDefault();q.dataset.dismissed='false';run();$('dailyGlobalList').querySelector('.ta-daily-result:not(:disabled)')?.focus();}});
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();q.focus();if(!dismiss())reset();return;}if(!['ArrowDown','ArrowUp'].includes(e.key))return;const items=[...panel.querySelectorAll('.ta-daily-result:not(:disabled)')],i=items.indexOf(document.activeElement);if(i<0)return;e.preventDefault();if(e.key==='ArrowUp'&&i===0)q.focus();else items[Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();});
 document.addEventListener('pointerdown',e=>{if(dialog.open&&!box.contains(e.target)&&q.dataset.searchMode!=='full'&&!panel.hidden&&e.target!==dialog)dismiss();},true);
 box.addEventListener('focusout',e=>{if(e.relatedTarget&&!box.contains(e.relatedTarget)&&q.dataset.searchMode!=='full')dismiss();});
 clear.addEventListener('click',()=>{reset();q.focus();});
 window.visualViewport?.addEventListener('resize',()=>{if(dialog.open&&!panel.hidden&&q.dataset.searchMode!=='full')run();});
 const tree=$('taExplorerTree'),toggle=$('taExplorerToggle');toggle.onclick=()=>{const expanded=tree.dataset.expanded!=='true';tree.dataset.expanded=String(expanded);toggle.setAttribute('aria-expanded',String(expanded));toggle.firstElementChild.textContent=expanded?'▾':'▸';};
 matchMedia('(max-width:760px)').addEventListener('change',()=>renderDailyGlobalSearch());
 renderDailyGlobalSearch();
})();
