// Local folder actions. Directory handles are kept only for the current session.
let actionMenu=null,actionAnchor=null;
function moreButton(label,fn){const b=element('button',undefined,'small more-action');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-haspopup','menu');b.setAttribute('aria-expanded','false');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','currentColor');svg.setAttribute('aria-hidden','true');for(const x of [5,12,19]){const c=document.createElementNS(svg.namespaceURI,'circle');c.setAttribute('cx',x);c.setAttribute('cy',12);c.setAttribute('r',1.8);svg.append(c);}b.append(svg);b.disabled=busy;b.onclick=e=>{e.stopPropagation();if(actionAnchor===b){closeActionMenu();return;}fn();};return b;}
function closeActionMenu(focus=false){const old=actionAnchor;if(actionMenu)actionMenu.remove();if(old)old.setAttribute('aria-expanded','false');actionMenu=actionAnchor=null;if(focus&&old?.isConnected)old.focus({preventScroll:true});}
const menuIconPaths={
 'Edit card details':'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 16 1-4 6-6 3 3-6 6-4 1Z"/>',
 'Lock Site':'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2"/>',
 'Unlock Site':'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2M12 15v2"/>',
 'Upload card image':'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 16V7m-4 4 4-4 4 4"/><path d="M7 18h10"/>',
'Download copy':'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
'Restore':'<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7m2-4v5l4 2"/>',
'Delete from Recycle Bin and Drive':'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
'Restore as copy':'<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7m2-4v5l4 2"/>',
'Delete local copy':'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
'Version History':'<path d="M3 12a9 9 0 1 0 3-7L3 8M3 3v5h5m4-2v6l4 2"/>',
'Move to Recycle Bin':'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
'Site picture':'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
'View':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
'View report':'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
'Save as PDF':'<path d="M5 3h9l5 5v13H5ZM14 3v5h5M8 14h8m-4-3v6"/>',
'Share File':'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
'Send to Gmail':'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>',
'Download':'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
'Edit':'<path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15Z"/>',
'Edit Word':'<path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15Z"/>',
'Edit Warranty':'<path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15Z"/>',
'View Word':'<path d="M5 3h9l5 5v13H5ZM14 3v5h5M8 12l1.5 5 2.5-4 2.5 4 1.5-5"/>',
'Create Troubleshoot Report':'<path d="M5 3h9l5 5v13H5ZM14 3v5h5M8 14h8m-4-4v8"/>',
'Troubleshooting History':'<path d="M3 12a9 9 0 1 0 3-7L3 8M3 3v5h5m4-2v6l4 2"/>',
'Save as Word':'<path d="M5 3h9l5 5v13H5ZM14 3v5h5M8 12l1.5 5 2.5-4 2.5 4 1.5-5"/>',
'Save as Excel':'<path d="M5 3h9l5 5v13H5ZM14 3v5h5M9 12l6 6m0-6-6 6"/>',
'Delete site':'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
'Delete':'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
'Download folder (ZIP)':'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v11H3Zm9 3v7m-3-3 3 3 3-3"/>',
'Edit site details':'<path d="M3 21h18M5 21V5h10v16M15 10h4v11M8 8h4M8 12h4M8 16h4"/>','Manage locations':'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>','Manage equipment':'<path d="M3 5h18v12H3ZM8 21h8m-4-4v4"/>','Manage issues':'<path d="M12 3 2 20h20ZM12 9v4m0 3v1"/>','Locate file':'<path d="M3 19V5h6l2 3h10v3M3 19l4-8h15l-4 8Z"/>','Open file location':'<path d="M3 19V5h6l2 3h10v3M3 19l4-8h15l-4 8Z"/>'};
function actionMenuIcon(label){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'menu-icon'}))svg.setAttribute(k,v);svg.innerHTML=menuIconPaths[label]||(label==='Preview'?menuIconPaths.View:label==='Download Excel'?menuIconPaths.Download:label==='Edit Status'?menuIconPaths.Edit:(label==='Edit Word'||label==='Edit Excel')?menuIconPaths.Edit:'')||'';return svg;}
function positionActionMenu(menu,anchor){const r=anchor.getBoundingClientRect(),d=anchor.closest('#reportDialog,#taWorkspaceDialog,#attFolderDialog'),bounds=d?d.getBoundingClientRect():{left:0,top:0,right:innerWidth,bottom:innerHeight};const w=menu.offsetWidth,h=menu.offsetHeight;menu.style.left=Math.max(bounds.left+8,Math.min(r.right-w,bounds.right-w-8))+'px';menu.style.top=Math.max(bounds.top+8,Math.min(bounds.bottom-h-8,r.bottom+h+6<=bounds.bottom?r.bottom+5:r.top-h-5))+'px';}
function showActionMenu(anchor,items,note=''){closeActionMenu();const menu=element('div',undefined,'action-menu');menu.setAttribute('role','menu');const siteMenuLayout=items.some(item=>item.siteDeleteWarning),body=siteMenuLayout?element('div',undefined,'ta-site-menu-panel'):menu;if(siteMenuLayout){menu.classList.add('ta-site-menu');menu.append(body);}for(const item of items){const b=element('button',undefined,item.danger?'danger':'');b.append(actionMenuIcon(item.label),element('span',item.label));b.type='button';b.setAttribute('role','menuitem');b.disabled=!!item.disabled&&!item.siteDeleteWarning;if(item.siteDeleteWarning){b.classList.add('ta-site-delete-option');if(item.disabled){b.setAttribute('aria-disabled','true');const lock=actionMenuIcon('Lock Site');lock.classList.add('ta-site-delete-lock');b.append(lock);}}b.onclick=e=>{e.stopPropagation();if(item.siteDeleteWarning){const existing=menu.querySelector('.ta-site-delete-warning');if(item.disabled){if(!existing){const warning=element('div',undefined,'ta-site-delete-warning');warning.setAttribute('role','alert');const symbol=document.createElementNS('http://www.w3.org/2000/svg','svg');symbol.setAttribute('viewBox','0 0 24 24');symbol.setAttribute('fill','none');symbol.setAttribute('stroke','currentColor');symbol.setAttribute('stroke-width','1.8');symbol.setAttribute('aria-hidden','true');symbol.innerHTML='<path d="M12 3 2 21h20L12 3ZM12 9v5m0 3v1"/>';warning.append(symbol,element('span',item.disabled?'Please unlock the site before deleting.':'Caution: Deleting this site will permanently remove all associated files.'));menu.append(warning);positionActionMenu(menu,anchor);}return;}}closeActionMenu(true);item.run?.();};body.append(b);}if(note)body.append(element('div',note,'menu-note'));(anchor.closest('#reportDialog,#taWorkspaceDialog,#attFolderDialog')||document.body).append(menu);actionMenu=menu;actionAnchor=anchor;anchor.setAttribute('aria-expanded','true');positionActionMenu(menu,anchor);menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});}
document.addEventListener('click',e=>{if(actionMenu&&!actionMenu.contains(e.target)&&!actionAnchor?.contains(e.target))closeActionMenu();});document.addEventListener('keydown',e=>{if(!actionMenu)return;if(e.key==='Escape'){e.preventDefault();closeActionMenu(true);}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const bs=[...actionMenu.querySelectorAll('button:not(:disabled)')],i=bs.indexOf(document.activeElement);bs[(i+(e.key==='ArrowDown'?1:bs.length-1)+bs.length)%bs.length]?.focus();}});window.addEventListener('resize',()=>closeActionMenu());window.addEventListener('scroll',()=>{if(!actionMenu||!actionAnchor)return;positionActionMenu(actionMenu,actionAnchor);},true);
function categoryRows(site,key){return library.filter(r=>!taDeletePathPending(r.path)&&r.site===site&&savedReportType(r)===key&&fileFormat(r.name)!=='Other');}
// Track download requests, not files on the user's computer. Browsers own the final Save As/overwrite decision.
const reportDownloadHistory=new Map(),reportDownloadKey='techapp.reportDownloadRequests.v1';
try{const stored=JSON.parse(localStorage.getItem(reportDownloadKey)||'[]');if(Array.isArray(stored))for(const item of stored.slice(-500))if(Array.isArray(item)&&typeof item[0]==='string'&&Number.isFinite(item[1]))reportDownloadHistory.set(item[0],item[1]);}catch{}
function rememberReportDownload(name){const key=name.toLowerCase();reportDownloadHistory.delete(key);reportDownloadHistory.set(key,Date.now());while(reportDownloadHistory.size>500)reportDownloadHistory.delete(reportDownloadHistory.keys().next().value);try{localStorage.setItem(reportDownloadKey,JSON.stringify([...reportDownloadHistory]));}catch{}}
async function downloadLibraryFile(r){if(busy)return;setBusy(true);try{const previous=reportDownloadHistory.get(r.name.toLowerCase());if(previous&&!await confirmWordAction({title:'Download report again?',subtitle:'A download was previously requested for this filename.',name:r.name,type:fileFormat(r.name)+' report · '+r.site,message:'Download the latest saved version of this report?',notes:['Last download requested: '+new Date(previous).toLocaleString()+'.','Your browser may ask to replace the existing file or save a new copy. TechApp cannot check or overwrite files in your Downloads folder.'],accept:'Download again'})){notice('Download cancelled. Your saved report is unchanged.');return;}const f=await r.handle.getFile();download(f,f.name);rememberReportDownload(f.name);notice((previous?'Latest version sent to browser downloads: ':'Download requested: ')+f.name+'.','ok');}catch(e){notice('Download failed: '+e.message,'error');}finally{setBusy(false);}}
async function downloadCategory(site,key,scope=null){if(busy){notice('Another operation is in progress. Try again after it completes.','warning');return;}const rows=categoryRows(site,key).filter(r=>folderMatches(r,scope)&&!r.pending&&r.handle);if(!rows.length){notice('There are no files to download in this report type.','error');return;}setBusy(true);try{const zip=new JSZip();let size=0;for(const r of rows){const f=await r.handle.getFile();size+=f.size;if(size>200*1024*1024)throw Error('Folder downloads are limited to 200 MB of source files. Download individual files instead.');zip.file([r.year,r.month,r.category,r.name].join('/'),await f.arrayBuffer());}const blob=await zip.generateAsync({type:'blob',compression:'STORE'}),name=clean(site,'Site',60)+'_'+key+(scope?'_'+clean([scope.equipment?taVirtualLabel(scope.equipment):'',scope.location,scope.year,scope.month].filter(Boolean).join('-'),'folder',60):'')+'.zip';download(blob,name);notice('Downloaded '+rows.length+' files as '+name+' using browser downloads.','ok');}catch(e){notice('Folder download failed: '+e.message,'error');}finally{setBusy(false);}}
async function deleteDailyFolder(site,scope,name){
 const wholeType=!!scope.wholeType;
 if(taDeleteActive()){notice('A deletion is already in progress. You can continue using TechApp.','warning');return;}if(busy||!root||!Object.hasOwn(reportTypes,scope.key)||(!wholeType&&!['DAILY-REPORT','TECHNICAL-REPORT'].includes(scope.key)))return;
 const matches=r=>wholeType||folderMatches(r,scope);
 const targets=categoryRows(site,scope.key).filter(r=>!r.pending&&matches(r));
 if(!targets.length){notice('No saved report files are available to delete.','warning');return;}
 if(!await techConfirm({title:wholeType?'Delete all '+name+' files?':'Delete '+name+' folder?',message:'Move all '+targets.length+' report files in this folder to the local Recycle Bin and remove them from the shared TechApp library?',notes:['Includes all Word, PDF and Excel files in this folder. Other sites and report types remain unchanged. Original Drive files are retained under existing deletion behavior. Empty calendar folders remain available for new reports.'],accept:wholeType?'Delete all files':'Delete folder',tone:'danger'}))return;
 if(busy||!root||$('filter').value!==site||(wholeType?!!reportFilter:reportFilter!==scope.key)){notice('Report location changed or the app is busy. Reopen the menu and try again.','error');return;}
 let archive=[];const currentRows=categoryRows(site,scope.key).filter(r=>!r.pending&&matches(r));
 if(currentRows.length!==targets.length||currentRows.some(r=>!targets.some(t=>t.path===r.path))){notice('Folder contents changed. Reopen and confirm again.','error');return;}const job=taDeleteBegin('Deleting '+targets.length+' reports…',targets.map(r=>r.path));if(!job)return;redrawPending();
 try{
 await browserTransaction('readwrite',async store=>{taDeleteCheck(job);
 for(const r of targets){const current=await idbResult(store.getMeta(r.path));if(!current||current.kind!=='file'||current.id!==r.handle.id||current.modified!==r.handle.modified||(r.handle.cloudId&&current.cloudId!==r.handle.cloudId))throw Error('A report changed. Refresh and try again.');}
 archive=await taArchiveStage(store,targets,'trash');for(const r of targets)await idbResult(store.delete(r.path));
 },'fast-report');
 await taArchiveFinish(archive);taDeleteCheck(job);if(archive.length){const owner=taFolderNoticeAccount(),s=taFolderNoticeLoad(owner);if(s){for(const r of targets)if(fileFormat(r.name)==='Word')taFolderNoticeAdd(s,r.site,'trash','d:'+r.handle.id+':'+Date.now());taFolderNoticePersist(owner,s);taFolderNoticePaint();}}const deleted=new Set(targets.map(r=>r.path));library=library.filter(r=>!deleted.has(r.path));try{refreshLibraryRows();}catch(e){console.warn('Folder deletion refresh:',e.message);}notice('Deleted '+targets.length+' report files from '+name+'.','ok');
 }catch(e){notice('Folder deletion could not be confirmed: '+e.message,'error');}finally{taDeleteEnd(job);}
}
function categoryMenu(anchor,site,key,scope=null,options={}){
 closeActionMenu();
 const d=$('categoryActionDialog');if(d.open)return;
 const openedView=JSON.stringify(folderScope(key)),openedType=reportFilter;
 const rows=categoryRows(site,key).filter(r=>folderMatches(r,scope)&&!r.pending&&r.handle);
 $('categoryActionTitle').textContent=options.name||reportTypes[key];
 $('categoryActionInfo').textContent=site+' · '+rows.length+' saved file'+(rows.length===1?'':'s')+(scope?.year?' · '+(scope.year==='review'?'Date review':scope.year):'');
 const downloadBtn=$('categoryActionDownload'),deleteBtn=$('categoryActionDelete'),pdfBtn=$('categoryActionSavePDF');
 const homeMenu=!scope&&!options.folderTile&&!reportFilter&&anchor.closest('#categoryCards')!==null;
 pdfBtn.hidden=!homeMenu||!Object.hasOwn(reportTypes,key);pdfBtn.disabled=pdfBtn.hidden||busy||taDeleteActive()||!rows.some(r=>reportBulkPDFEligible(r,key));
 downloadBtn.disabled=deleteBtn.disabled=!rows.length;const downloadOnly=!!options.downloadOnly||(!scope&&!options.folderTile);deleteBtn.hidden=downloadOnly;
 $('categoryActionHint').textContent=!rows.length?'No saved files are available.':busy?'Another operation is in progress. Try again after it completes.':'';
 function proceed(action){if(busy){$('categoryActionHint').textContent='Another operation is in progress. Try again after it completes.';return;}if(!root||$('filter').value!==site||(options.folderTile?(openedType!==key||reportFilter!==openedType||JSON.stringify(folderScope(key))!==openedView):scope?(reportFilter!==key||JSON.stringify(folderScope(key))!==JSON.stringify(scope)):!!reportFilter)){d.close();notice('Report location changed. Reopen its menu.','error');return;}d.close();void action();}
 downloadBtn.onclick=()=>proceed(()=>downloadCategory(site,key,scope));
 pdfBtn.onclick=()=>{if(homeMenu&&!pdfBtn.hidden&&!pdfBtn.disabled&&Object.hasOwn(reportTypes,key))proceed(()=>reportBulkSavePDF(site,key,null));};
 deleteBtn.onclick=()=>{if(!downloadOnly)proceed(()=>deleteDailyFolder(site,scope||{key,wholeType:true},options.name||reportTypes[key]));};
 const rect=anchor.getBoundingClientRect();
 d.showModal();
 const w=d.offsetWidth,h=d.offsetHeight;
 d.style.left=Math.max(8,Math.min(rect.right-w,innerWidth-w-8))+'px';
 d.style.top=Math.max(8,Math.min(rect.bottom+h+6<=innerHeight?rect.bottom+5:rect.top-h-5,innerHeight-h-8))+'px';
 d.onclick=null;
 (downloadBtn.disabled?d:downloadBtn).focus({preventScroll:true});
}
async function editLibraryWord(r){if(busy||editSession)return;try{const f=await r.handle.getFile();await openWordEditor({wordFile:f,file:f,savedRow:r,pdfFile:null});}catch(e){notice('Could not edit file: '+e.message,'error');}}

// PDF -> Word download: prefer the existing original Word document, otherwise convert locally.
function pdfWordMatch(rows,r){
 const parent=r.path.split('/').slice(0,-1).join('/'),base=stem(r.name).toLowerCase();
 return rows.filter(x=>x.kind==='file'&&x.parent===parent&&stem(x.name).toLowerCase()===base&&['.docx','.doc'].includes(extOf(x.name).toLowerCase())).sort((a,b)=>Number(extOf(b.name).toLowerCase()==='.docx')-Number(extOf(a.name).toLowerCase()==='.docx'))[0]||null;
}
/* Utility extracted: pdfWordEscape */
function pdfWordLines(items){
 const lines=[];let line='',lastY=null,lastEnd=null;
 const flush=()=>{if(line.trim())lines.push(line.trim());line='';lastY=null;lastEnd=null;};
 for(const item of items){if(typeof item.str!=='string')continue;const y=item.transform?.[5],x=item.transform?.[4],height=Math.abs(item.height||item.transform?.[3]||10);
  if(line&&Number.isFinite(y)&&Number.isFinite(lastY)&&Math.abs(y-lastY)>Math.max(2,height*.35))flush();
  if(item.str){const gap=Number.isFinite(x)&&Number.isFinite(lastEnd)?x-lastEnd:3;if(line&&!/\s$/.test(line)&&!/^\s/.test(item.str)&&gap>Math.max(1,height*.13))line+=' ';line+=item.str;}
  if(Number.isFinite(y))lastY=y;if(Number.isFinite(x))lastEnd=x+(Number(item.width)||0);if(item.hasEOL)flush();
 }flush();return lines;
}
// Capture image paint rectangles in PDF display coordinates, including nested forms.
function pdfReportImageRegions(ops,list,viewport){
 const multiply=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 let matrix=[1,0,0,1,0,0];const stack=[],regions=[];
 const add=(m,source,rect=null)=>{
  const pts=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>viewport.convertToViewportPoint(m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]));
  const left=Math.max(0,Math.min(...pts.map(p=>p[0]))),top=Math.max(0,Math.min(...pts.map(p=>p[1]))),right=Math.min(viewport.width,Math.max(...pts.map(p=>p[0]))),bottom=Math.min(viewport.height,Math.max(...pts.map(p=>p[1])));
  if(right-left<1||bottom-top<1)return;
  if(!regions.some(r=>Math.abs(r.left-left)<.5&&Math.abs(r.top-top)<.5&&Math.abs(r.right-right)<.5&&Math.abs(r.bottom-bottom)<.5))regions.push({left,top,right,bottom,source,rect});
 };
 for(let i=0;i<list.fnArray.length;i++){
  const op=list.fnArray[i],a=list.argsArray[i]||[];
  if(op===ops.save)stack.push(matrix.slice());
  else if(op===ops.restore)matrix=stack.pop()||[1,0,0,1,0,0];
  else if(op===ops.transform)matrix=multiply(matrix,a);
  else if(op===ops.paintFormXObjectBegin){stack.push(matrix.slice());if(a[0]?.length===6)matrix=multiply(matrix,a[0]);}
  else if(op===ops.paintFormXObjectEnd)matrix=stack.pop()||[1,0,0,1,0,0];
  else if(op===ops.paintImageXObject||op===ops.paintInlineImageXObject)add(matrix,a[0]);
  else if(op===ops.paintImageXObjectRepeat){const [id,sx,sy,positions]=a;for(let j=0;j<(positions?.length||0);j+=2)add(multiply(matrix,[sx,0,0,sy,positions[j],positions[j+1]]),id);}
  else if(op===ops.paintInlineImageXObjectGroup){for(const item of a[1]||[])if(item.transform?.length===6)add(multiply(matrix,item.transform),a[0],{x:item.x,y:item.y,width:item.w,height:item.h});}
 }
 return regions.sort((a,b)=>a.top-b.top||a.left-b.left);
}
function pdfReportPictureCategory(region,items,viewport){
 const candidates=[];
 for(const item of items){
  const label=upPictureLabel(item.str)|| (upSignatureLabel(item.str)?'signature':'');
  if(!label||!item.transform)continue;
  const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
  const w=Math.abs(item.width||0),h=Math.abs(item.height||10);
  if(x+w<region.left-12||x>region.right+12)continue;
  const above=region.top-y,below=y-h-region.bottom;
  const distance=above>=-4?Math.max(0,above):below>=-4?Math.max(0,below):Infinity;
  if(distance>(label==='signature'?28:45))continue;
  candidates.push({label,distance,center:Math.abs(x+w/2-(region.left+region.right)/2)});
 }
 candidates.sort((a,b)=>a.distance-b.distance||a.center-b.center);
 if(!candidates.length)return '';
 const first=candidates[0],other=candidates.find(c=>c.label!==first.label);
 if(other&&Math.abs(other.distance-first.distance)<8&&Math.abs(other.center-first.center)<12)return '';
 return first.label;
}
// A page-sized raster is a document scan/background, not a standalone evidence photo.
function pdfReportWholePage(region,viewport){
 return (region.right-region.left)>=viewport.width*.85&&(region.bottom-region.top)>=viewport.height*.85;
}
// Wide, shallow images at the very top/bottom are legacy report branding and signature strips.
// Keep normal equipment photographs, even when near a page edge.
function pdfReportPeripheralImage(region,viewport){
 const w=region.right-region.left,h=region.bottom-region.top;
 return (region.top<=viewport.height*.055&&region.bottom<=viewport.height*.13&&w/h>=2.3&&h<=viewport.height*.10)
 ||(region.top>=viewport.height*.86&&region.bottom>=viewport.height*.94&&w/h>=3.5&&h<=viewport.height*.14);
}
// Map legacy PDF headings only. Original DOCX parsing is untouched.
function pdfReportTextLines(items,regions,viewport){
 const filtered=items.filter(item=>{
  if(!item.str?.trim()||!item.transform)return true;
  const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]),w=Math.abs(item.width||0);
  // Text over the lower third of a photograph is an evidence caption, not a report field.
  return !regions.some(r=>y>=r.top+(r.bottom-r.top)*.66&&y<=r.bottom+3&&x>=r.left-2&&x+w<=r.right+2);
 });
 const headings=[
  [/^problem\s*\/\s*findings\s*[:：]?$/i,'Causes:'],
  [/^troubleshooting\s*\/\s*testing conducted\s*[:：]?$/i,'Action Taken:'],
  [/^assessment\s*[:：]?$/i,'Remarks:']
 ];
 return pdfWordLines(filtered).map(line=>headings.find(([pattern])=>pattern.test(line))?.[1]||line);
}
async function pdfReportImageCanvas(page,region){
 let source=region.source;
 if(typeof source==='string'){
  const store=source.startsWith('g_')?page.commonObjs:page.objs;
  source=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('PDF embedded image could not be loaded.')),15000);
   try{store.get(source,value=>{clearTimeout(timeout);resolve(value);});}catch(e){clearTimeout(timeout);reject(e);}
  });
 }
 if(!source)throw Error('PDF embedded image data is missing.');
 const width=source.width||source.bitmap?.width,height=source.height||source.bitmap?.height;
 if(!width||!height||width*height>50000000)throw Error('PDF image dimensions exceed the conversion limit.');
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 try{
  const ctx=canvas.getContext('2d');
  if(source.bitmap)ctx.drawImage(source.bitmap,0,0);
  else{
   const data=source.data,kind=source.kind;
   if(!data)throw Error('PDF embedded image has no pixel data.');
   const pixels=ctx.createImageData(width,height),out=pixels.data;
   if(kind===3||(!kind&&data.length===width*height*4))out.set(data);
   else if(kind===2||(!kind&&data.length===width*height*3)){for(let i=0,j=0;i<out.length;i+=4,j+=3){out[i]=data[j];out[i+1]=data[j+1];out[i+2]=data[j+2];out[i+3]=255;}}
   else if(kind===1){const stride=Math.ceil(width/8);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const v=(data[y*stride+(x>>3)]&(128>>(x&7)))?255:0,i=(y*width+x)*4;out[i]=out[i+1]=out[i+2]=v;out[i+3]=255;}}
   else throw Error('Unsupported embedded PDF image format.');
   ctx.putImageData(pixels,0,0);
  }
  const r=region.rect||{x:0,y:0,width,height};
  if(!(r.width>0&&r.height>0))throw Error('Invalid PDF inline image region.');
  const scale=Math.min(1,2400/Math.max(r.width,r.height)),crop=document.createElement('canvas');crop.width=Math.max(1,Math.round(r.width*scale));crop.height=Math.max(1,Math.round(r.height*scale));
  const dest=crop.getContext('2d');dest.fillStyle='#ffffff';dest.fillRect(0,0,crop.width,crop.height);dest.drawImage(canvas,r.x,r.y,r.width,r.height,0,0,crop.width,crop.height);return crop;
 }finally{canvas.width=0;canvas.height=0;}
}
async function pdfWordBuild(f,{reportUpload=false}={}){
 if(!await isPDF(f))throw Error('This is not a valid PDF.');
 if(f.size>30*1024*1024)throw Error('PDF-only conversion supports files up to 30 MB.');
 const lib=await getPdfPreviewLibrary(),task=lib.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,enableXfa:false,cMapUrl:pdfPreviewBase+'cmaps/',cMapPacked:true,standardFontDataUrl:pdfPreviewBase+'standard_fonts/',wasmUrl:pdfPreviewBase+'wasm/'});
 const zip=new JSZip(),prolog='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 const p=text=>'<w:p><w:r><w:t xml:space="preserve">'+pdfWordEscape(text)+'</w:t></w:r></w:p>';
 const body=[],relationships=[];let imagePages=0,textPages=0,imageBytes=0,charCount=0,evidenceCount=0,skippedPageImages=0;
 try{
  const doc=await task.promise;if(doc.numPages>100)throw Error('PDF-only conversion supports up to 100 pages.');
  for(let i=1;i<=doc.numPages;i++){
   notice('Preparing Word document · page '+i+' / '+doc.numPages+'…');
   const page=await doc.getPage(i);
   try{
    const content=await page.getTextContent();
    const base=reportUpload?page.getViewport({scale:1}):null,allRegions=reportUpload?pdfReportImageRegions(lib.OPS,await page.getOperatorList(),base):[];
    if(reportUpload)skippedPageImages+=allRegions.filter(r=>pdfReportWholePage(r,base)).length;
    const regions=reportUpload?allRegions.filter(r=>!pdfReportWholePage(r,base)&&!pdfReportPeripheralImage(r,base)).map(r=>({...r,category:pdfReportPictureCategory(r,content.items,base)})).filter(r=>r.category!=='signature'):[];
    const lines=reportUpload?pdfReportTextLines(content.items,regions,base):pdfWordLines(content.items),characters=lines.join('').trim().length;
    if(i>1)body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    if(characters>0){charCount+=characters;if(charCount>1000000)throw Error('PDF text exceeds the conversion limit.');body.push(...lines.map(p));textPages++;}
     if(reportUpload){

      if(regions.length){
       if(evidenceCount+regions.length>40)throw Error('This PDF contains more than 40 report pictures. Split the file before uploading.');
       for(const region of regions){
         const crop=await pdfReportImageCanvas(page,region);
         try{
          const blob=await new Promise((resolve,reject)=>crop.toBlob(b=>b?resolve(b):reject(Error('Could not encode PDF evidence picture.')),'image/jpeg',.9));
          imageBytes+=blob.size;if(imageBytes>40*1024*1024)throw Error('Converted pictures exceed 40 MB.');
          const id='rIdEvidence'+(++evidenceCount),filename='evidence'+evidenceCount+'.jpg',name='PDF evidence '+(region.category||'unlabeled'),drawingId=1000+evidenceCount;
          zip.file('word/media/'+filename,await blob.arrayBuffer());relationships.push('<Relationship Id="'+id+'" Type="'+rel+'/image" Target="media/'+filename+'"/>');
          const width=(region.right-region.left)*12700,height=(region.bottom-region.top)*12700,factor=Math.min(1,6.9*914400/width,9.4*914400/height),cx=Math.max(1,Math.round(width*factor)),cy=Math.max(1,Math.round(height*factor));
          body.push('<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+drawingId+'" name="'+name+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+drawingId+'" name="'+filename+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');
         }finally{crop.width=0;crop.height=0;}
       }
      }
     }
    else if(!characters){
     // Scanned/image-only pages retain their visual content as page images, not editable OCR text.
     const base=page.getViewport({scale:1}),scale=Math.min(2,2400/base.width,2400/base.height,Math.sqrt(4000000/(base.width*base.height))),vp=page.getViewport({scale});
     const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(vp.width));canvas.height=Math.max(1,Math.ceil(vp.height));
     try{
      await page.render({canvasContext:canvas.getContext('2d'),viewport:vp,background:'#ffffff'}).promise;
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not render scanned PDF page.')),'image/jpeg',.86));imageBytes+=blob.size;if(imageBytes>40*1024*1024)throw Error('Converted page images exceed 40 MB.');
      const id='rIdImage'+i,filename='page'+i+'.jpg';zip.file('word/media/'+filename,await blob.arrayBuffer());relationships.push('<Relationship Id="'+id+'" Type="'+rel+'/image" Target="media/'+filename+'"/>');
      const factor=Math.min(1,6.9*914400/(base.width*12700),9.4*914400/(base.height*12700)),cx=Math.max(1,Math.round(base.width*12700*factor)),cy=Math.max(1,Math.round(base.height*12700*factor));
      body.push('<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="0" w:before="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+i+'" name="PDF page '+i+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+i+'" name="'+filename+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');imagePages++;
     }finally{canvas.width=0;canvas.height=0;}
    }
   }finally{page.cleanup();}
  }
  zip.file('[Content_Types].xml',prolog+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels',prolog+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels',prolog+'<Relationships xmlns="'+pkg+'">'+relationships.join('')+'</Relationships>');
  zip.file('word/document.xml',prolog+'<w:document xmlns:w="'+w+'" xmlns:r="'+rel+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body.join('')+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>');
  return {blob:await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:DOCX_MIME}),imagePages,textPages,skippedPageImages};
 }finally{await task.destroy().catch(()=>{});}
}
async function saveDailyPdfAsWord(r){
 const reportType=savedReportType(r),reportLabel=reportTypes[reportType]||reportType;
 if(busy||!root||r.pending)return;
 if(!navigator.onLine||window.techOfflineReadOnly?.()){notice('Reconnect to save a Word report to the library.','error');return;}
 const owner=taOwner();if(!owner)return;taFileSaveBegin({preserveFolder:true});let committed=false;
 try{
  const before=await browserTransaction('readonly',async store=>{
   const source=await idbResult(store.getMeta(r.path));if(source?.kind!=='file'||source.id!==r.handle.id||source.modified!==r.handle.modified)throw Error('PDF changed. Refresh and try again.');
   const rows=await idbResult(store.index('parent').getAll(source.parent));return {source,word:pdfWordMatch(rows,r)};
  });
  const replace=!!before.word;
  if(replace){
   if(!await confirmWordAction({title:'Word report already exists',subtitle:'A matching Word file is already saved in TechApp.',name:before.word.name,type:reportLabel+' · '+r.site,message:'A Word file with the same name already exists. Do you want to continue and overwrite the existing file?',notes:['The original PDF remains unchanged.','Replacement requires a Version History backup. Editable report fields and original document content are protected.'],accept:'Confirm',tone:'warning'}))return;
   if(extOf(before.word.name).toLowerCase()!=='.docx')throw Error('Legacy DOC files cannot be replaced by a DOCX conversion. The original Word report was preserved.');
  }else{
   if(!await confirmWordAction({title:'Save as Word?',subtitle:'No matching Word report is saved.',name:stem(r.name)+'.docx',type:reportLabel+' · '+r.site,message:'Convert this PDF to Word and save it in the TechApp Word list?',notes:['No file will be downloaded to your PC. PDF conversion may not preserve editable text or the original formatting.'],accept:'Download'}))return;
  }
  if(owner!==taOwner())throw Error('Account changed.');
  const name=replace?before.word.name:stem(r.name)+'.docx';
  notice('Converting PDF to Word…');const source=await r.handle.getFile(),result=await pdfWordBuild(source);
  if(!(result.blob instanceof Blob)||!result.blob.size)throw Error('Word conversion failed.');
  if(owner!==taOwner())throw Error('Account changed.');
  let archive=[];
  await browserTransaction('readwrite',async store=>{
   if(owner!==taOwner())throw Error('Account changed.');
   const current=await idbResult(store.getMeta(r.path));if(!editorSameRecord(current,before.source))throw Error('PDF changed during conversion. Try again.');
   const parent=await idbResult(store.getMeta(current.parent));if(parent?.kind!=='directory')throw Error('Report folder is no longer available.');
   const rows=await idbResult(store.index('parent').getAll(current.parent)),existing=pdfWordMatch(rows,r);
   if(replace){
    if(!editorSameRecord(existing,before.word))throw Error('Word report changed during confirmation. Try again.');
    const candidate={...existing,blob:result.blob};
    if(reportType==='DAILY-REPORT'&&!await wmReadDaily(store,candidate))throw Error('This conversion cannot preserve the editable Daily Report fields. Existing Word report protected. Open the original instead.');
    if(reportType!=='DAILY-REPORT'){const z=await JSZip.loadAsync(await result.blob.arrayBuffer()),part=z.file('word/document.xml');if(!part)throw Error('Invalid Word conversion. Existing report protected.');const original=await idbResult(store.get(existing.path)),oz=await JSZip.loadAsync(await original.blob.arrayBuffer()),op=oz.file('word/document.xml');if(!op)throw Error('Original document cannot be verified.');const oldXml=xmlDoc(await op.async('string')),newXml=xmlDoc(await part.async('string'));const oldFields=fieldGroups(oldXml).groups.map(g=>g.field),newFields=new Set(fieldGroups(newXml).groups.map(g=>g.field));if(oldFields.some(f=>!newFields.has(f))||oldXml.getElementsByTagNameNS(WORD_NS,'tbl').length>newXml.getElementsByTagNameNS(WORD_NS,'tbl').length||oldXml.getElementsByTagNameNS(WORD_NS,'drawing').length>newXml.getElementsByTagNameNS(WORD_NS,'drawing').length)throw Error('PDF conversion would lose editable fields, tables or images. Existing Word report protected.');}
    archive=await taArchiveStage(store,[existing],'version');await editorWriteMoved(store,existing,current.parent,name,result.blob);
   }else{
    if(existing||rows.some(x=>x.name.toLowerCase()===name.toLowerCase()))throw Error('A Word report with this name now exists. Reopen Save as Word to confirm.');
    await idbResult(store.add({path:browserPath(current.parent,name),parent:current.parent,name,kind:'file',id:browserEntryId(),modified:Date.now(),blob:result.blob}));
   }
  },'fast-report');
  committed=true;await taArchiveFinish(archive);await refreshLibrary();notice((replace?'Replaced ':'Saved ')+name+' in the Word library. Original PDF unchanged.','ok');
 }catch(e){notice((committed?'Word saved, but library refresh failed: ':'Save as Word failed: ')+e.message,'error');}finally{taFileSaveEnd();renderLibrary();}
}
async function savePdfAsWord(r){
 if(busy||!root||fileFormat(r.name)!=='PDF')return;if(['DAILY-REPORT','TECHNICAL-REPORT','PMS'].includes(savedReportType(r)))return saveDailyPdfAsWord(r);setBusy(true);
 try{
  const original=await browserTransaction('readonly',async store=>{const current=await idbResult(store.getMeta(r.path));if(!current||current.id!==r.handle.id||current.modified!==r.handle.modified)throw Error('PDF changed. Refresh and try again.');return pdfWordMatch(await idbResult(store.index('parent').getAll(current.parent)),r);});
  if(original){
   if(!await confirmWordAction({title:'Save as Word?',subtitle:'Matching Word report found.',name:original.name,type:'Word report · '+r.site,message:'Download the matching saved Word document instead of converting the PDF?',notes:['This preserves the original Word formatting. The saved Word report may contain newer edits than the PDF. Both saved reports stay unchanged.'],accept:'Download Word'}))return;
   const file=await browserHandle(original).getFile();download(file,file.name);rememberReportDownload(file.name);notice('Word download requested: '+file.name+'.','ok');return;
  }
  const name=stem(r.name)+'.docx';
  if(!await confirmWordAction({title:'Save as Word?',subtitle:'No matching Word report is saved.',name,type:'Convert PDF to DOCX',message:'Convert this PDF locally and download a Word copy?',notes:['Text-based pages become editable text; layout, tables and graphics may differ or be omitted. Image-only pages are embedded as images without OCR. The original PDF remains unchanged. No converted file is added to your shared library.'],accept:'Convert and download'}))return;
  const f=await r.handle.getFile(),result=await pdfWordBuild(f);download(result.blob,name);rememberReportDownload(name);notice('Word download requested: '+name+' ('+result.textPages+' text page(s), '+result.imagePages+' image page(s)). Original PDF unchanged.','ok');
 }catch(e){notice('Save as Word failed: '+e.message,'error');}finally{setBusy(false);}
}

async function saveWeeklyPdfAsExcel(r){
 if(busy||!root||r.pending||savedReportType(r)!=='WEEKLY-MONITORING')return;
 if(!navigator.onLine||window.techOfflineReadOnly?.()){notice('Reconnect to save an Excel report.','error');return;}
 const owner=taOwner();if(!owner)return;setBusy(true);let committed=false;
 try{
  const match=(rows)=>rows.find(x=>x.kind==='file'&&x.name.toLowerCase()===(stem(r.name)+'.xlsx').toLowerCase())||null;
  const before=await browserTransaction('readonly',async store=>{const source=await idbResult(store.getMeta(r.path));if(source?.kind!=='file'||source.id!==r.handle.id||source.modified!==r.handle.modified)throw Error('PDF changed. Refresh and try again.');const existing=match(await idbResult(store.index('parent').getAll(source.parent)));const ledger=await wmReadLedger(store,r.site);return {source,existing,ledger,pendingSnapshot:await wmPendingSnapshot(store,r.site)};});
  const replacing=!!before.existing,name=before.existing?.name||stem(r.name)+'.xlsx',monday=wmWeekStart(wmNameDate(r)),week=before.ledger.data.weeks[monday];
  const linked=!!(week?.file&&replacing&&week.file.id===before.existing.id&&week.file.modified===before.existing.modified&&week.file.name===name);
  if(!await confirmWordAction({title:replacing?'Excel report already exists':'Save as Excel?',name,type:'Weekly Monitoring · '+r.site,message:replacing?'Replace the existing Excel report in TechApp?':'Save an Excel report in the TechApp library?',notes:[linked?'Rebuild from the verified Weekly Monitoring records, not the PDF.':'Select the original XLSX workbook to preserve its formatting and formulas. PDF conversion cannot recover them.','The PDF remains unchanged. Existing files are backed up before replacement.'],accept:replacing?'Replace Excel':'Download',tone:replacing?'warning':'info'}))return;
  let blob;
  if(linked){blob=await wmBuildWorkbook({...profileFor(r.site),site:r.site,date:monday,entries:wmRows(before.ledger.data,monday),pendingSnapshot:before.pendingSnapshot,excelEdits:week.excelEdits});}
  else{
   if(week?.file&&(!replacing||week.file.id===before.existing.id))throw Error('The linked weekly workbook could not be verified. Existing weekly records protected.');
   const f=await new Promise(resolve=>{const input=document.createElement('input');input.type='file';input.accept='.xlsx';input.style.display='none';document.body.append(input);const finish=value=>{input.remove();resolve(value);};input.onchange=()=>finish(input.files[0]||null);input.oncancel=()=>finish(null);input.click();});
   if(!f)return;await validateExcel(f);blob=f;
  }
  if(owner!==taOwner())throw Error('Account changed.');
  let archive=[];
  await browserTransaction('readwrite',async store=>{
   if(owner!==taOwner())throw Error('Account changed.');
   const current=await idbResult(store.getMeta(r.path));if(!editorSameRecord(current,before.source))throw Error('PDF changed. Try again.');
   const existing=match(await idbResult(store.index('parent').getAll(current.parent)));
   if(replacing?!editorSameRecord(existing,before.existing):!!existing)throw Error('Excel file changed. Reopen Save as Excel.');
   const ledger=await wmReadLedger(store,r.site);
   if(!!ledger.record!==!!before.ledger.record||(ledger.record&&!editorSameRecord(ledger.record,before.ledger.record)))throw Error('Weekly records changed. Try again.');
   if(replacing)archive=await taArchiveStage(store,[existing],'version');
   if(linked){await wmWriteNamedWeek(store,current.parent,ledger.data.weeks[monday],existing,name,blob);ledger.data.weeks[monday].pendingSheetVersion=WM_PENDING_VERSION;await wmSaveLedger(store,r.site,ledger.record,ledger.data);}
   else if(replacing)await editorWriteMoved(store,existing,current.parent,name,blob);
   else await idbResult(store.add({path:browserPath(current.parent,name),parent:current.parent,name,kind:'file',id:browserEntryId(),modified:Date.now(),blob}));
  },'fast-report');
  committed=true;await taArchiveFinish(archive);await refreshLibrary();selectLibrarySite(r.site);reportFilter='WEEKLY-MONITORING';folderOpenReportName(reportFilter,r.site,name);categoryFilter='Excel';$('search').value='';$('yearFilter').value='';$('monthFilter').value='';showPage('saved');renderLibrary();notice((replacing?'Replaced ':'Saved ')+name+' in the Excel library. Original PDF unchanged.','ok');
 }catch(e){notice((committed?'Excel saved, but refresh failed: ':'Save as Excel failed: ')+e.message,'error');}finally{setBusy(false);renderLibrary();}
}

async function convertWeeklyExcelPDF(f){
 await ensureConverter();
 const host=document.createElement('div');host.setAttribute('aria-hidden','true');host.style.cssText='position:absolute;left:-16000px;top:0;width:max-content;background:white;color:black;pointer-events:none';document.body.append(host);
 const pages=[];
 try{await showExcelPreview(f,host,null,async(table,sheet)=>{
  table.style.zoom='1';table.tHead?.remove();table.querySelector('colgroup col')?.remove();for(const th of table.querySelectorAll('tbody th'))th.remove();
  table.style.width=Math.max(100,parseFloat(table.style.width)-44)+'px';table.style.borderCollapse='collapse';
  for(const td of table.querySelectorAll('td')){td.style.overflowWrap='anywhere';td.style.whiteSpace='pre-wrap';}
  const stage=table.parentElement;stage.style.cssText='overflow:visible;max-height:none;width:max-content;padding:0';stage.parentElement.style.cssText='overflow:visible;max-height:none;width:max-content';stage.parentElement.querySelector('.excel-preview-bar')?.remove();
  if(document.fonts)await document.fonts.ready;
  const rect=table.getBoundingClientRect(),w=Math.ceil(rect.width),h=Math.ceil(rect.height);
  if(!w||!h||w>12000)throw Error('Unsupported worksheet size.');
  const scale=Math.min(1.5,794/w),maxHeight=Math.floor(547/scale),edges=[...table.rows].map(row=>Math.round(row.getBoundingClientRect().bottom-rect.top));
  for(let y=0;y<h;){
   if(pages.length>=150)throw Error('PDF exceeds 150 pages.');
   let end=Math.min(h,y+maxHeight);if(end<h){const fitting=edges.filter(v=>v>y&&v<=end);if(fitting.length)end=fitting[fitting.length-1];}
   const slice=end-y;if(slice<=0)throw Error('Invalid PDF page size.');
   const shot=await html2canvas(table,{backgroundColor:'#ffffff',scale:Math.min(2,2400/w),logging:false,x:0,y,width:w,height:slice,windowWidth:Math.max(1200,w+20),windowHeight:Math.max(900,slice+20),scrollX:0,scrollY:0});
   const page=document.createElement('canvas');page.width=1684;page.height=1190;const ctx=page.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,page.width,page.height);ctx.drawImage(shot,48,48,w*scale*2,slice*scale*2);shot.width=shot.height=1;
   const jpg=await new Promise(resolve=>page.toBlob(resolve,'image/jpeg',.92));if(!jpg)throw Error('PDF rendering failed.');pages.push({width:842,height:595,imageHeight:595,pixelsW:page.width,pixelsH:page.height,bytes:new Uint8Array(await jpg.arrayBuffer())});page.width=page.height=1;y=end;
  }
 });if(!pages.length)throw Error('No printable worksheet found.');return imagePagesPDF(pages);}finally{host.remove();}
}
async function saveLibraryAsPDF(r){
 const excel=extOf(r.name).toLowerCase()==='.xlsx'&&savedReportType(r)==='WEEKLY-MONITORING';
 if(busy||!root||!library.includes(r)||(!excel&&extOf(r.name).toLowerCase()!=='.docx'))return;
 taFileSaveBegin({preserveFolder:true});let writer=null,created=false,target=null,targetName=stem(r.name)+'.pdf',saved=false;
 try{
  const current=await r.parent.getFileHandle(r.name);if(current.isSameEntry&&!(await current.isSameEntry(r.handle)))throw Error('File changed. Refresh the library and try again.');
  const source=await current.getFile();
  notice('Converting '+source.name+' to PDF…');const pdf=excel?await convertWeeklyExcelPDF(source):await convertWord(source);if(!(await isPDF(pdf)))throw Error('PDF generation failed.');
  const latest=await current.getFile();if(latest.size!==source.size||latest.lastModified!==source.lastModified)throw Error('The source document changed during conversion. Please try again.');
  for await(const [name,h] of r.parent.entries())if(name.toLowerCase()===targetName.toLowerCase()){if(h.kind!=='file')throw Error('A folder has the same name as the PDF.');targetName=name;target=h;break;}
  const replacing=!!target;
  if(target){const before=await target.getFile();if(!await confirmWordAction({title:'Replace existing PDF?',subtitle:'A PDF with this filename is already saved.',name:targetName,type:'PDF report · '+r.site,message:'Replace the existing PDF in TechApp with the latest conversion?',notes:['The original source document will remain unchanged.','The existing PDF in TechApp will be overwritten. Any previously downloaded copies on your computer will remain unchanged.'],accept:'Replace PDF'})){notice('PDF replacement cancelled. Both existing files are unchanged.');return;}const currentTarget=await r.parent.getFileHandle(targetName),after=await currentTarget.getFile(),latestWord=await current.getFile();if((currentTarget.isSameEntry&&!(await currentTarget.isSameEntry(target)))||after.size!==before.size||after.lastModified!==before.lastModified||latestWord.size!==source.size||latestWord.lastModified!==source.lastModified)throw Error('A report changed while confirming replacement. Refresh and try again.');}
  if(!target){target=await r.parent.getFileHandle(targetName,{create:true});created=true;}
  writer=await target.createWritable();await writer.write(pdf);await writer.close();writer=null;saved=true;
  await refreshLibrary();notice((replacing?'Replaced ':'Saved ')+targetName+'. Original source document is unchanged.','ok');
 }catch(e){if(writer)try{await writer.abort();}catch{}let cleanup='';if(created&&!saved)try{await r.parent.removeEntry(targetName);}catch{cleanup=' Check the PDF folder for an incomplete file.';}notice(saved?'PDF saved, but library refresh failed: '+e.message:'Could not save as PDF: '+e.message+cleanup,'error');}
 finally{taFileSaveEnd();renderLibrary();}
}
