function taWorkspaceParking(){
 const owner=taOwner(),site=$('taWorkspaceSite').value;if(!owner)return;if(!sites.includes(site)){techToast('Select a registered site first.','info');return;}
 const epoch=++taWorkspaceEpoch,host=taWorkspaceOpen('Parking Checklist',site),dialog=$('taWorkspaceDialog'),back=$('taAnalyticsBack');dialog.dataset.view='parking';
 const valid=()=>owner===taOwner()&&epoch===taWorkspaceEpoch&&dialog.open&&sites.includes(site)&&dialog.dataset.view==='parking';
 const locations=siteLocationFolders(site);let query='',cleanup=()=>{};
 function showFolders(){
  if(!valid())return;cleanup();back.hidden=true;back.onclick=null;$('taWorkspaceTitle').textContent='Parking Checklist';$('taWorkspaceSubtitle').textContent=site;host.replaceChildren();
  const toolbar=element('div',undefined,'ta-parking-toolbar'),box=element('div',undefined,'ta-parking-search-wrap'),field=element('div',undefined,'ta-daily-search-field ta-parking-search'),icon=taAnalyticsSvg('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','aria-hidden':'true'});icon.append(taAnalyticsSvg('circle',{cx:10.5,cy:10.5,r:6.5}),taAnalyticsSvg('path',{d:'m16 16 4 4','stroke-linecap':'round'}));
  const search=element('input');search.type='search';search.id='taParkingSearch';search.placeholder='Search location folders…';search.setAttribute('aria-label','Search parking checklist locations');search.setAttribute('aria-controls','taParkingSuggestions');search.setAttribute('aria-expanded','false');search.autocomplete='off';search.enterKeyHint='search';search.value=query;
  const clear=element('button','×','ta-parking-clear');clear.type='button';clear.setAttribute('aria-label','Clear search');clear.hidden=!query;
  const panel=element('section',undefined,'ta-parking-suggestions');panel.id='taParkingSuggestions';panel.hidden=true;panel.setAttribute('aria-label','Location search suggestions');
  const count=element('div',undefined,'ta-parking-suggestion-count');count.setAttribute('role','status');count.setAttribute('aria-live','polite');const list=element('div',undefined,'ta-parking-suggestion-list');panel.append(count,list);field.append(icon,search,clear);box.append(field,panel);toolbar.append(box);
  const content=element('div',undefined,'ta-parking-content'),heading=element('div',undefined,'ta-parking-heading'),title=element('strong','Locations'),total=element('small',locations.length+' location'+(locations.length===1?'':'s'));heading.append(title,total);
  const grid=element('div',undefined,'ta-parking-grid');content.append(heading,grid);host.append(toolbar,content);
  const ctl=new AbortController(),opts={signal:ctl.signal};let full=false;
  const matching=()=>{const q=taDailySearchNormalize(search.value);return locations.filter(loc=>!q||taReportSearchFields(q,loc.label,loc.key));};
  function renderFolders(rows=locations){grid.replaceChildren();title.textContent=full?'Matching locations':'Locations';total.textContent=rows.length+' location'+(rows.length===1?'':'s');if(!rows.length){grid.append(element('p',locations.length?'No matching location folders.':'No registered locations. Add locations in Sites → Manage locations.','ta-parking-empty'));return;}for(const loc of rows){const tile=folderTile(loc.label,'Parking Checklist',0,()=>openLocation(loc));tile.setAttribute('aria-label','Open parking checklist for '+loc.label);tile.querySelector('.folder-nav-copy small')?.remove();taFolderNoticeBindScope(tile,site,'parking',{location:loc.key});grid.append(tile);}taFolderNoticePaint();}
  function dismiss(){if(panel.hidden)return false;panel.hidden=true;search.setAttribute('aria-expanded','false');return true;}
  function suggestions(){if(!valid())return;query=search.value;clear.hidden=!query;if(full||!taDailySearchNormalize(query)){dismiss();return;}const matches=matching();count.textContent='Search suggestions · '+matches.length+' match'+(matches.length===1?'':'es');list.replaceChildren();if(!matches.length)list.append(element('p','No matching location folders.','ta-parking-empty'));for(const loc of matches.slice(0,6)){const b=taDailySearchResult(loc.label,'Parking Checklist · '+site,taDailySearchFolderIcon(),()=>openLocation(loc));b.setAttribute('aria-label','Open parking checklist for '+loc.label);taFolderNoticeBindScope(b,site,'parking',{location:loc.key});list.append(b);}if(matches.length>6){const more=element('button','View all '+matches.length+' results','ta-parking-more');more.type='button';more.onclick=showAll;list.append(more);}const rect=field.getBoundingClientRect(),bounds=dialog.getBoundingClientRect(),vp=window.visualViewport,bottom=Math.min(bounds.bottom,vp?vp.offsetTop+vp.height:innerHeight);panel.style.maxHeight=Math.max(80,Math.min(420,bottom-rect.bottom-12))+'px';panel.hidden=false;search.setAttribute('aria-expanded','true');taFolderNoticePaint();}
  function showAll(){query=search.value;full=!!taDailySearchNormalize(query);dismiss();renderFolders(full?matching():locations);}
  function reset(){query='';search.value='';clear.hidden=true;full=false;dismiss();renderFolders();search.focus();}
  search.addEventListener('input',()=>{if(full){full=false;renderFolders();}suggestions();},opts);
  search.addEventListener('focus',()=>{if(!full)suggestions();},opts);
  search.addEventListener('keydown',e=>{if(e.key==='Escape'&&search.value){e.preventDefault();e.stopPropagation();if(!dismiss())reset();}else if(e.key==='Enter'&&search.value.trim()){e.preventDefault();showAll();}else if(e.key==='ArrowDown'&&search.value.trim()){e.preventDefault();full=false;suggestions();list.querySelector('button')?.focus();}},opts);
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();search.focus();dismiss();return;}if(!['ArrowDown','ArrowUp'].includes(e.key))return;const items=[...list.querySelectorAll('button')],i=items.indexOf(document.activeElement);if(i<0)return;e.preventDefault();if(i===0&&e.key==='ArrowUp')search.focus();else items[Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();},opts);
  box.addEventListener('focusout',e=>{if(e.relatedTarget&&!box.contains(e.relatedTarget))dismiss();},opts);
  dialog.addEventListener('pointerdown',e=>{if(e.target!==dialog&&!box.contains(e.target))dismiss();},opts);
  window.visualViewport?.addEventListener('resize',()=>{if(!panel.hidden)suggestions();},opts);
  window.taDismissParkingSuggestions=()=>valid()&&host.contains(box)&&dismiss();
  cleanup=()=>{ctl.abort();window.taDismissParkingSuggestions=null;};
  dialog.addEventListener('close',cleanup,{once:true,signal:ctl.signal});
  renderFolders();
 }
 function openLocation(loc){if(!valid()||cloudBrowseBlocked())return;cleanup();query='';taFolderNoticeClearParking(site,loc.key);$('taWorkspaceTitle').textContent=loc.label+' · Parking Checklist';$('taWorkspaceSubtitle').textContent=site;host.replaceChildren();back.hidden=false;back.onclick=showFolders;const empty=element('div',undefined,'ta-parking-empty');empty.append(element('strong','No checklist configured'),element('p','No checklist items have been added for this location.'));host.append(empty);}
 showFolders();
}
