// Full-width preview with a fit-to-width default and an independent scrolling viewport.
let previewURL=null,previewSerial=0,editorZoomValue='0.6',wordPreviewActions=null;
function clearWordPreviewActions(){wordPreviewActions?.remove();wordPreviewActions=null;}
function isMobileDocumentView(){
 const ua=navigator.userAgent||'';
 return /Android|iPhone|iPod|iPad|Windows Phone/i.test(ua)||navigator.userAgentData?.mobile===true||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches;
}
function isInstalledReportSharing(){
 return isMobileDocumentView()&&(document.documentElement.classList.contains('ta-mobile-installed')||/^android-app:\/\/com\.techapp\.launcher(?:\/|$)/i.test(document.referrer)||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches);
}
function defaultDocumentZoom(desktop){return isMobileDocumentView()?'0.4':desktop;}

function zoomControls(host){const prefix=host.id==='editorPreviewHost'?'editorZoom':host.classList.contains('doc-render-host')&&host.parentElement===$('savedPreviewHost')?'savedZoom':null;return prefix?{select:$(prefix),percent:$(prefix+'Percent'),out:$(prefix+'Out'),in:$(prefix+'In')}:null;}
function resetZoomControls(controls){if(!controls)return;controls.percent.textContent='—';delete controls.percent.dataset.ratio;controls.out.disabled=controls.in.disabled=true;}
function fitDocument(host,zoom='fit'){const wrapper=host.querySelector('.filedoc-wrapper'),controls=zoomControls(host);if(!wrapper){resetZoomControls(controls);return;}wrapper.style.zoom='1';const pages=[...wrapper.querySelectorAll('section.filedoc')];const width=Math.max(1,...pages.map(p=>Math.max(p.offsetWidth,p.scrollWidth)));const ratio=zoom==='fit'?Math.min(1,Math.max(.1,(host.clientWidth-32)/width)):Math.min(2,Math.max(.1,Number(zoom)||1));wrapper.style.zoom=String(ratio);if(controls){controls.percent.textContent=Math.round(ratio*100)+'%';controls.percent.dataset.ratio=String(ratio);controls.out.disabled=ratio<=.1;controls.in.disabled=ratio>=2;}}
function stepDocumentZoom(host,direction){if(!host)return;const controls=zoomControls(host);if(!controls)return;const steps=Array.from({length:20},(_,i)=>(i+1)/10),ratio=Number(controls.percent.dataset.ratio);if(!Number.isFinite(ratio))return;const next=direction>0?steps.find(x=>x>ratio+.001):[...steps].reverse().find(x=>x<ratio-.001);if(next===undefined)return;if(controls.select)controls.select.value=String(next);else if(host.id==='editorPreviewHost')editorZoomValue=String(next);fitDocument(host,String(next));}
function stepEditorZoom(direction){stepDocumentZoom($('editorPreviewHost'),direction);}
function stepSavedZoom(direction){stepDocumentZoom($('savedPreviewHost').querySelector('.doc-render-host'),direction);}
$('savedZoomOut').onclick=()=>stepSavedZoom(-1);$('savedZoomIn').onclick=()=>stepSavedZoom(1);
$('editorZoomOut').onclick=()=>stepEditorZoom(-1);$('editorZoomIn').onclick=()=>stepEditorZoom(1);
async function renderDocument(f,host){if(extOf(f.name).toLowerCase()!=='.docx')throw Error('Preview is available for DOCX files. Legacy DOC files can be downloaded and opened in Word.');await loadLibrary('https://cdn.jsdelivr.net/npm/docx-preview@0.3.6/dist/docx-preview.min.js',()=>typeof globalThis.docx?.renderAsync==='function');host.replaceChildren();await docx.renderAsync(await f.arrayBuffer(),host,host,{className:'filedoc',inWrapper:true,ignoreWidth:false,ignoreHeight:true,breakPages:true,ignoreLastRenderedPageBreak:false,renderHeaders:true,renderFooters:true,renderFootnotes:true,renderEndnotes:true,renderAltChunks:false,useBase64URL:true});if(document.fonts)await document.fonts.ready;await Promise.all([...host.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));}
// Render PDFs in a canvas instead of Chrome's embedded PDF plugin, which can be blocked in sandboxed web apps.
const pdfPreviewBase='https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/';
let pdfPreviewLibrary=null,pdfPreviewState=null;
function getPdfPreviewLibrary(){if(!pdfPreviewLibrary){pdfPreviewLibrary=import(pdfPreviewBase+'build/pdf.min.mjs').then(lib=>{lib.GlobalWorkerOptions.workerSrc=pdfPreviewBase+'build/pdf.worker.min.mjs';return lib;}).catch(err=>{pdfPreviewLibrary=null;throw err;});}return pdfPreviewLibrary;}
function releasePdfPreview(){const st=pdfPreviewState;pdfPreviewState=null;if(st){if(st.renderTask)st.renderTask.cancel();if(st.task)st.task.destroy().catch(()=>{});if(st.canvas){st.canvas.width=0;st.canvas.height=0;}}$('savedPdfTools').hidden=true;}
function syncPdfTools(st,busy=false){const ready=!!st?.doc&&!busy;$('pdfPrev').disabled=!ready||st.page<=1;$('pdfNext').disabled=!ready||st.page>=st.doc.numPages;$('pdfOut').disabled=!ready||st.zoom<=.2;$('pdfIn').disabled=!ready||st.zoom>=2;$('pdfFit').disabled=!ready;$('pdfPageLabel').textContent=st?.doc?'Page '+st.page+' / '+st.doc.numPages:'Page —';$('pdfPercent').textContent=Math.round((st?.zoom??.7)*100)+'%';}
async function paintPdfPage(st){if(pdfPreviewState!==st||!st.doc||st.rendering)return;st.rendering=true;syncPdfTools(st,true);$('savedPreviewStatus').textContent='Rendering PDF page…';try{const page=await st.doc.getPage(st.page);if(pdfPreviewState!==st)return;const base=page.getViewport({scale:1});if(st.fit){st.zoom=Math.min(2,Math.max(.2,(st.stage.clientWidth-36)/(base.width*96/72)));st.fit=false;}const viewport=page.getViewport({scale:st.zoom*96/72});const pixelRatio=Math.min(Math.max(window.devicePixelRatio||1,2.5),3,Math.sqrt(16000000/(viewport.width*viewport.height)),4096/viewport.width,4096/viewport.height);const canvas=st.canvas;canvas.width=Math.max(1,Math.floor(viewport.width*pixelRatio));canvas.height=Math.max(1,Math.floor(viewport.height*pixelRatio));canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';st.renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:[canvas.width/viewport.width,0,0,canvas.height/viewport.height,0,0]});await st.renderTask.promise;if(pdfPreviewState!==st)return;canvas.hidden=false;st.stage.scrollTop=0;$('savedPreviewStatus').textContent=st.label||'PDF preview · use the arrows to change pages.';}catch(e){if(pdfPreviewState===st)$('savedPreviewStatus').textContent='PDF preview unavailable: '+(e.message||String(e));}finally{st.renderTask=null;st.rendering=false;if(pdfPreviewState===st)syncPdfTools(st);}}
async function showPdfCanvas(f,host,serial,label=''){const st={label,page:1,zoom:Number(defaultDocumentZoom('0.7')),fit:false,doc:null,task:null,renderTask:null,rendering:false};pdfPreviewState=st;st.stage=element('div',undefined,'pdf-canvas-stage');st.canvas=element('canvas');st.canvas.hidden=true;st.canvas.setAttribute('aria-label','PDF page preview');st.stage.append(st.canvas);host.append(st.stage);$('savedPdfTools').hidden=false;syncPdfTools(st,true);try{const lib=await getPdfPreviewLibrary();if(pdfPreviewState!==st||serial!==previewSerial)return;const data=new Uint8Array(await f.arrayBuffer());if(pdfPreviewState!==st||serial!==previewSerial)return;st.task=lib.getDocument({data,isEvalSupported:false,enableXfa:false,cMapUrl:pdfPreviewBase+'cmaps/',cMapPacked:true,standardFontDataUrl:pdfPreviewBase+'standard_fonts/',wasmUrl:pdfPreviewBase+'wasm/'});st.doc=await st.task.promise;if(pdfPreviewState!==st||serial!==previewSerial)return;await paintPdfPage(st);}catch(e){if(pdfPreviewState===st&&serial===previewSerial){releasePdfPreview();host.replaceChildren();$('savedPreviewStatus').textContent='PDF preview unavailable: '+(e.message||String(e))+'. Check internet access or use the individual Download action.';}}}
function changePdfPreview(kind,value){const st=pdfPreviewState;if(!st?.doc||st.rendering)return;if(kind==='page'){const next=Math.min(st.doc.numPages,Math.max(1,st.page+value));if(next===st.page)return;st.page=next;}else if(kind==='zoom'){st.zoom=Math.min(2,Math.max(.2,Math.round((st.zoom+value)*10)/10));}else st.fit=true;paintPdfPage(st);}
$('pdfPrev').onclick=()=>changePdfPreview('page',-1);$('pdfNext').onclick=()=>changePdfPreview('page',1);$('pdfOut').onclick=()=>changePdfPreview('zoom',-.1);$('pdfIn').onclick=()=>changePdfPreview('zoom',.1);$('pdfFit').onclick=()=>changePdfPreview('fit');

// Excel text editing updates the original library record and preserves its previous revision.
let excelEditState=null;
const excelEditNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
function excelEditableCell(n){
 if(!n||n.namespaceURI!==excelEditNS||Array.from(n.children).some(x=>!['v','is'].includes(x.localName)))return false;
 const t=n.getAttribute('t'),v=Array.from(n.children).find(x=>x.localName==='v');
 return ['inlineStr','s','str'].includes(t)||(!t&&!v)||((t==='n'||!t)&&v?.textContent==='');
}
function excelEditKey(path,ref){return path+'\n'+ref;}
// Only compact the simple, generated two-sheet workbook; imported/formula workbooks retain their row addresses.
function excelSimpleWorkbook(zip){
 const allowed=new Set(['[Content_Types].xml','_rels/.rels','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/styles.xml','xl/worksheets/sheet1.xml','xl/worksheets/sheet2.xml']);
 return Object.values(zip.files).every(f=>f.dir||allowed.has(f.name));
}
function excelCompactPlan(doc){
 const ns=excelEditNS,root=doc.documentElement,children=(n,t)=>[...n.children].filter(c=>c.namespaceURI===ns&&c.localName===t);
 const allowed=new Set(['sheetPr','dimension','sheetViews','sheetFormatPr','cols','sheetData','autoFilter','mergeCells','pageMargins','pageSetup']);
 if(root.namespaceURI!==ns||[...root.children].some(c=>c.namespaceURI!==ns||!allowed.has(c.localName)))return null;
 if([...root.getElementsByTagNameNS(ns,'f')].length)return null;
 const data=children(root,'sheetData')[0];if(!data)return null;
 const all=children(data,'row'),headers=all.find(r=>r.getAttribute('r')==='6');
 if(!headers)return null;
 const text=c=>children(c,'is').map(n=>n.textContent).join('');
 const actual=children(headers,'c').map(text),validHeaders=[['DATE','LOCATION','CONCERN','DETAILS','FINDINGS','STATUS','RECOMMENDATION'],['DATE','LOCATION','CONCERN','DETAILS','FINDINGS','REMARKS/STATUS','RECOMMENDATION'],['DATE','LOCATION','DETAILS','REMARKS','STATUS']];
 if(!validHeaders.some(h=>JSON.stringify(h)===JSON.stringify(actual)))return null;
 const width=actual.length;
 if([...root.getElementsByTagNameNS(ns,'mergeCell')].some(n=>!/^([A-G])([1-6]):([A-G])([1-6])$/.test(n.getAttribute('ref')||'')))return null;
 const rows=all.filter(r=>Number(r.getAttribute('r'))>=7),filled=[],empty=[];
 if(!rows.length||rows.length>10000)return null;
 for(const [i,row] of rows.entries()){
  const number=i+7;if(Number(row.getAttribute('r'))!==number||[...row.attributes].some(a=>!['r','ht','customHeight','spans'].includes(a.name)))return null;
  const cells=children(row,'c');if(cells.length!==row.children.length||cells.length>width)return null;
  const seen=new Set();
  for(const c of cells){
   const address=c.getAttribute('r'),match=/^([A-G])([0-9]+)$/.exec(address||'');
   if(!match||Number(match[2])!==number||match[1].charCodeAt(0)-65>=width||seen.has(address)||!excelEditableCell(c)||!['inlineStr',null,'n'].includes(c.getAttribute('t'))||[...c.attributes].some(a=>!['r','s','t'].includes(a.name)))return null;
   seen.add(address);
  }
  (cells.some(c=>text(c)!=='')?filled:empty).push(row);
 }
 const ordered=[...filled,...empty],changed=ordered.some((r,i)=>r!==rows[i])||empty.some(r=>r.hasAttribute('ht')||r.hasAttribute('customHeight'));
 return {data,ordered,empty,changed};
}
function excelCompactRows(doc){
 const plan=excelCompactPlan(doc);if(!plan?.changed)return false;
 const {data,ordered,empty}=plan;
 for(const row of empty){row.removeAttribute('ht');row.removeAttribute('customHeight');}
 for(const [i,row] of ordered.entries()){
  const number=String(i+7);row.setAttribute('r',number);
  for(const c of row.children)c.setAttribute('r',c.getAttribute('r').replace(/[0-9]+$/,number));
  data.append(row);
 }
 return true;
}
function excelHasChanges(st){return !!(st?.changes.size||st?.compactPaths?.size);}
async function excelEditedWorkbook(file,changes,compactPaths=[]){
 const zip=await JSZip.loadAsync(await file.arrayBuffer()),groups=new Map();
 for(const change of changes.values()){
  if(!/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(change.path)||!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(change.ref))throw Error('Invalid worksheet cell.');
  if(!groups.has(change.path))groups.set(change.path,[]);groups.get(change.path).push(change);
 }
 for(const path of compactPaths){if(!/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(path))throw Error('Invalid worksheet path.');if(!groups.has(path))groups.set(path,[]);}
 if(!groups.size)throw Error('No cell changes to save.');
 const canCompact=excelSimpleWorkbook(zip);
 for(const [path,items] of groups){
  const part=zip.file(path);if(!part||part._data?.uncompressedSize>16*1024*1024)throw Error('Worksheet unavailable.');
  const raw=await part.async('string');if(raw.length>16*1024*1024||/<!DOCTYPE/i.test(raw))throw Error('Unsupported worksheet XML.');
  const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.getElementsByTagName('parsererror').length||doc.documentElement.namespaceURI!==excelEditNS)throw Error('Invalid worksheet XML.');
  const cells=new Map([...doc.getElementsByTagNameNS(excelEditNS,'c')].map(n=>[n.getAttribute('r'),n]));
  for(const {ref,value} of items){
   const n=cells.get(ref);if(!excelEditableCell(n))throw Error('Cell '+ref+' cannot be safely edited.');
   if(value.length>32767||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(value))throw Error('Cell '+ref+' contains unsupported text.');
   n.replaceChildren();if(value===''){n.removeAttribute('t');continue;}n.setAttribute('t','inlineStr');
   const inline=doc.createElementNS(excelEditNS,'is'),t=doc.createElementNS(excelEditNS,'t');
   t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=value;inline.append(t);n.append(inline);
  }
  if(canCompact)excelCompactRows(doc);
  zip.file(path,new XMLSerializer().serializeToString(doc));
 }
 return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function excelUpdateExisting(store,row,blob,changes){
 const current=await idbResult(store.getMeta(row.path));
 if(current?.kind!=='file'||current.id!==row.handle.id||current.modified!==row.handle.modified)throw Error('Workbook changed. Reopen the editor.');
 const ledger=await wmReadLedger(store,row.site);
 const linked=Object.values(ledger.data.weeks).filter(w=>w?.file?.id===current.id);
 const recovered=Object.values(ledger.data.weeks).filter(w=>w?.legacyRecovery?.output?.id===current.id);
 if(linked.length+recovered.length>1)throw Error('Workbook has ambiguous weekly links.');
 const week=linked[0]||recovered[0],ref=linked[0]?week.file:recovered[0]?week.legacyRecovery.output:null;
 if(ref&&(ref.modified!==current.modified||ref.name!==current.name||(ref.path&&ref.path!==current.path)))throw Error('Weekly workbook link changed. Refresh and reopen the editor.');
 const next=await editorWriteMoved(store,current,current.parent,current.name,blob);
 if(week){
  wmRememberExcelEdits(week,changes);
  ref.modified=next.modified;
  if(recovered.length&&week.legacyRecovery.source.id===current.id){week.legacyRecovery.source.modified=next.modified;week.legacyRecovery.editedInPlace=true;}
  await wmSaveLedger(store,row.site,ledger.record,ledger.data);
 }
 return next;
}
async function excelSaveExisting(st,file){
 if(st.saving||busy||!excelHasChanges(st))return;
 if(st!==excelEditState||st.owner!==taOwner()||!navigator.onLine||window.techOfflineReadOnly?.()){notice('Reconnect with the same account to save your Excel changes.','error');return;}
 st.saving=true;st.save.disabled=true;setBusy(true);let committed=false,archive=[];
 try{
  const blob=await excelEditedWorkbook(file,st.changes,st.compactPaths);
  const next=await browserTransaction('readwrite',async store=>{
   if(st.owner!==taOwner())throw Error('Account changed.');
   const current=await idbResult(store.getMeta(st.row.path));
   if(current?.kind!=='file'||current.id!==st.row.handle.id||current.modified!==st.row.handle.modified)throw Error('Workbook changed. Reopen the editor.');
   archive=await taArchiveStage(store,[current],'version');
   return excelUpdateExisting(store,st.row,blob,st.changes);
  },'fast-report');
  committed=true;st.changes.clear();st.compactPaths?.clear();st.saving=false;
  const stage=$('savedPreviewHost').querySelector('.excel-preview-grid'),picker=$('savedPreviewHost').querySelector('[aria-label="Worksheet"]'),zoom=$('savedPreviewHost').querySelector('[aria-label="Excel preview zoom"]'),view={sheet:Number(picker?.value||0),zoom:zoom?.value||'fit',top:stage?.scrollTop||0,left:stage?.scrollLeft||0};
  await taArchiveFinish(archive);await refreshLibrary();
  if(excelEditState===st&&st.owner===taOwner()&&$('savedPreview').open){const row=library.find(r=>r.path===next.path&&r.handle?.id===next.id&&r.handle?.modified===next.modified);if(!row)throw Error('Saved workbook could not be reopened. Close and reopen from the library.');const fresh={row,owner:st.owner,changes:new Map(),compactPaths:new Set(),saving:false,view};await showSavedPreview(row,'fit',false,fresh);}
  notice('Updated '+next.name+'. Previous version retained.','ok');
 }catch(e){notice((committed?'Excel saved, but refresh failed: ':'Could not save Excel: ')+e.message,'error');}
 finally{st.saving=false;st.save.disabled=!excelHasChanges(st);setBusy(false);renderLibrary();}
}
async function editLibraryExcel(r){
 if(busy||editSession||r.pending||!root||!library.includes(r)||!taOwner())return;
 if(!navigator.onLine||window.techOfflineReadOnly?.()){notice('Reconnect to edit Excel.','warning');return;}
 const st={row:r,owner:taOwner(),changes:new Map(),compactPaths:new Set(),saving:false};
 await showSavedPreview(r,'fit',false,st);
}

// Local workbook preview. Never execute formulas or load linked resources.
async function showExcelPreview(f,host,serial,exportSheet=null,editing=null){
 const status=$('savedPreviewStatus'),active=()=>!!exportSheet||(serial===previewSerial&&$('savedPreview').open);
 if(!f.size||f.size>18*1024*1024)throw Error('Preview supports XLSX workbooks up to 18 MB.');
 const zip=await JSZip.loadAsync(await f.arrayBuffer());
 const read=async(path,optional=false)=>{
  const part=zip.file(path);if(!part){if(optional)return null;throw Error('Workbook part is missing.');}
  if(part._data?.uncompressedSize>16*1024*1024)throw Error('Worksheet is too large to preview.');
  const raw=await part.async('string');if(raw.length>16*1024*1024||/<!DOCTYPE/i.test(raw))throw Error('Workbook XML is too large or unsupported.');
  const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid workbook XML.');return doc;
 };
 const children=(node,name)=>Array.from(node?.children||[]).filter(x=>x.localName===name);
 const child=(node,name)=>children(node,name)[0];
 const descendants=(node,name)=>Array.from(node?.getElementsByTagNameNS('*',name)||[]);
 const stringText=node=>descendants(node,'t').filter(t=>t.parentElement?.localName!=='rPh').map(t=>t.textContent).join('');
 const [workbook,relationships,shared,styles]=await Promise.all([read('xl/workbook.xml'),read('xl/_rels/workbook.xml.rels'),read('xl/sharedStrings.xml',true),read('xl/styles.xml',true)]);
 if(!active())return;
 const targets=new Map(descendants(relationships,'Relationship').filter(n=>n.getAttribute('TargetMode')!=='External').map(n=>[n.getAttribute('Id'),n.getAttribute('Target')]));
 const activeTab=Number(child(child(workbook.documentElement,'bookViews'),'workbookView')?.getAttribute('activeTab')||0);const sheets=descendants(workbook,'sheet').map((n,index)=>({index,name:n.getAttribute('name')||'Sheet',state:n.getAttribute('state')||'visible',target:targets.get(n.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||n.getAttribute('r:id'))})).filter(n=>n.target&&n.state==='visible');const initialSheet=Math.max(0,sheets.findIndex(n=>n.index===activeTab));
 if(!sheets.length)throw Error('No readable worksheets found.');
 const strings=descendants(shared,'si').map(stringText);
 const root=styles?.documentElement,fonts=children(child(root,'fonts'),'font'),fills=children(child(root,'fills'),'fill'),borders=children(child(root,'borders'),'border'),xfs=children(child(root,'cellXfs'),'xf'),numFormats=new Map(children(child(root,'numFmts'),'numFmt').map(n=>[Number(n.getAttribute('numFmtId')),n.getAttribute('formatCode')||'']));
 const date1904=child(workbook.documentElement,'workbookPr')?.getAttribute('date1904')==='1'||child(workbook.documentElement,'workbookPr')?.getAttribute('date1904')==='true';
 const address=ref=>{const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/i.exec(ref||'');if(!m)return null;let c=0;for(const ch of m[1].toUpperCase())c=c*26+ch.charCodeAt(0)-64;return [Number(m[2]),c];};
 const letters=n=>{let out='';while(n){n--;out=String.fromCharCode(65+n%26)+out;n=Math.floor(n/26);}return out;};
 const rgb=node=>{const c=node?.getAttribute('rgb')||'';return /^(?:[A-Fa-f0-9]{8}|[A-Fa-f0-9]{6})$/.test(c)?'#'+c.slice(-6):'';};
 const formatValue=(n,xf)=>{
  const t=n.getAttribute('t'),raw=child(n,'v')?.textContent??'',formula=child(n,'f');
  if(t==='inlineStr')return stringText(child(n,'is'));
  if(t==='s')return strings[Number(raw)]??'';
  if(t==='b')return raw==='1'?'TRUE':'FALSE';
  if(formula&&raw==='')return '='+formula.textContent;
  if(!t||t==='n'){
   const id=Number(xf?.getAttribute('numFmtId')||0),fmt=numFormats.get(id)||'';
   const isDate=[14,15,16,17,22].includes(id)||(/y/i.test(fmt.replace(/"[^"]*"/g,''))&&/d/i.test(fmt.replace(/"[^"]*"/g,'')));
   const value=Number(raw);if(raw!==''&&isDate&&Number.isFinite(value)&&value>=0&&value<2958466){const epoch=Date.UTC(1899,11,31)+(date1904?1461:0)*86400000;const d=new Date(epoch+(Math.floor(value)-(date1904?0:value>=60?1:0))*86400000);return d.toISOString().slice(0,10);}
   if(raw!==''&&[9,10].includes(id)&&Number.isFinite(value))return (value*100).toFixed(id===10?2:0)+'%';
  }
  return raw;
 };
 const paint=(td,xf)=>{
  if(!xf)return;const font=fonts[Number(xf.getAttribute('fontId')||0)],fill=fills[Number(xf.getAttribute('fillId')||0)],color=rgb(child(font,'color')),bg=rgb(child(child(fill,'patternFill'),'fgColor')),alignment=child(xf,'alignment');
  if(color)td.style.color=color;if(bg)td.style.backgroundColor=bg;const border=borders[Number(xf.getAttribute('borderId')||0)];for(const side of ['top','right','bottom','left']){const edge=child(border,side),kind=edge?.getAttribute('style');if(kind)td.style['border'+side[0].toUpperCase()+side.slice(1)]=(kind==='medium'||kind==='thick'?'2px':'1px')+' '+(kind==='dashed'?'dashed':kind==='dotted'?'dotted':'solid')+' '+(rgb(child(edge,'color'))||'#000');}td.style.fontFamily='Calibri, Arial, sans-serif';if(alignment?.getAttribute('wrapText')==='1')td.style.whiteSpace='pre-wrap';else td.style.whiteSpace='pre';
  if(child(font,'b'))td.style.fontWeight='700';if(child(font,'i'))td.style.fontStyle='italic';
  const size=Number(child(font,'sz')?.getAttribute('val'));if(size>=8&&size<=28)td.style.fontSize=size+'pt';
  const h=alignment?.getAttribute('horizontal');if(['left','center','right'].includes(h))td.style.textAlign=h;
  const v=alignment?.getAttribute('vertical');if(['top','center','bottom'].includes(v))td.style.verticalAlign=v==='center'?'middle':v;
 };
 const frame=element('div',undefined,'excel-preview-frame'),bar=element('div',undefined,'excel-preview-bar'),picker=element('select'),info=element('span','','muted'),stage=element('div',undefined,'excel-preview-grid');picker.setAttribute('aria-label','Worksheet');sheets.forEach((sheet,i)=>picker.append(new Option(sheet.name,String(i))));const zoom=element('select');zoom.setAttribute('aria-label','Excel preview zoom');zoom.append(new Option('Fit width','fit'));for(let percent=10;percent<=200;percent+=10)zoom.append(new Option(percent+'%',String(percent/100)));zoom.value=editing?.view?.zoom&&[...zoom.options].some(o=>o.value===editing.view.zoom)?editing.view.zoom:'fit';function applyExcelZoom(){const t=stage.querySelector('table');if(!t)return;const width=parseFloat(t.style.width)||t.offsetWidth;t.style.zoom=zoom.value==='fit'?String(Math.min(1,Math.max(.01,(stage.clientWidth-24)/width))):zoom.value;}zoom.onchange=applyExcelZoom;bar.append(element('strong','Worksheet'),picker,zoom,info);frame.append(bar,stage);host.replaceChildren(frame);
 let generation=0,selected=null;
 const editor=editing?element('div',undefined,'excel-edit-controls'):null;
 let cellLabel,input;
 if(editing){
  editor.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 12px;max-width:100%;box-sizing:border-box;';
  cellLabel=element('span','Select a text cell','muted');input=element('textarea');input.rows=2;input.maxLength=32767;input.disabled=true;input.setAttribute('aria-label','Selected cell value');input.style.cssText='flex:1 1 180px;min-width:0;max-width:100%;resize:vertical;';
  const footer=element('div',undefined,'excel-edit-footer');footer.style.cssText='display:flex;justify-content:flex-end;align-items:center;flex:0 0 auto;gap:8px;padding:10px 12px max(10px,env(safe-area-inset-bottom));border-top:1px solid var(--line,#d4dbe4);box-sizing:border-box;';
  const save=element('button','Save','primary');save.type='button';save.disabled=true;editing.save=save;
  const hint=element('span','Clear the input to empty a cell. Save moves fully blank rows to the bottom.','muted');hint.style.flexBasis='100%';
  editor.append(cellLabel,input,hint);frame.insertBefore(editor,stage);footer.append(save);(host.closest('.editor-layout')||frame).append(footer);editing.footer=footer;
  input.oninput=()=>{
   if(!selected||editing.saving||editing.owner!==taOwner())return;
   const value=input.value,key=excelEditKey(selected.path,selected.ref);
   if(value===selected.original)editing.changes.delete(key);else editing.changes.set(key,{path:selected.path,ref:selected.ref,value,sheet:selected.sheet,row:selected.row,col:selected.col,rowValues:selected.rowValues});
   selected.td.textContent=value;selected.td.style.whiteSpace='pre-wrap';save.disabled=!excelHasChanges(editing);
   cellLabel.textContent=selected.sheet+' · '+selected.ref+(value===''?' · empty':'');
  };
  save.onclick=()=>void excelSaveExisting(editing,f);
 }
 function clearExcelSelection(){
  if(!editing)return;selected=null;cellLabel.textContent='Select a text cell';input.value='';input.disabled=true;
 }
 async function draw(index){
  const turn=++generation;clearExcelSelection();info.textContent='Loading worksheet…';stage.replaceChildren();
  try{
   const target=sheets[index].target,path=new URL(target,'https://workbook.invalid/xl/workbook.xml');
   if(path.origin!=='https://workbook.invalid'||!path.pathname.startsWith('/xl/')||path.search||path.hash)throw Error('Unsupported worksheet path.');
   const doc=await read(path.pathname.slice(1));if(!active()||turn!==generation)return;if(editing&&excelSimpleWorkbook(zip)&&excelCompactPlan(doc)?.changed){editing.compactPaths??=new Set();editing.compactPaths.add(path.pathname.slice(1));editing.save.disabled=false;}const gridlines=child(child(doc.documentElement,'sheetViews'),'sheetView')?.getAttribute('showGridLines')!=='0';const defaults=child(doc.documentElement,'sheetFormatPr'),defaultWidth=Number(defaults?.getAttribute('defaultColWidth')||8.71),defaultHeight=Number(defaults?.getAttribute('defaultRowHeight')||15);
   const data=child(doc.documentElement,'sheetData'),cells=new Map(),rowHeights=new Map(),widths=new Map(),MAX_ROWS=300,MAX_COLS=40;let maxR=1,maxC=1,limited=false;
   for(const row of children(data,'row')){
    const rowNumber=Number(row.getAttribute('r')),height=Number(row.getAttribute('ht'));if(rowNumber>=1&&rowNumber<=MAX_ROWS&&height>0)rowHeights.set(rowNumber,Math.min(420,height));
    for(const n of children(row,'c')){const pos=address(n.getAttribute('r'));if(!pos)continue;const [ri,ci]=pos;if(ri>MAX_ROWS||ci>MAX_COLS){limited=true;continue;}cells.set(ri+':'+ci,n);maxR=Math.max(maxR,ri);maxC=Math.max(maxC,ci);}
   }
   for(const col of children(child(doc.documentElement,'cols'),'col')){const from=Number(col.getAttribute('min')),to=Number(col.getAttribute('max')),width=Number(col.getAttribute('width'));if(from>0&&to>=from&&width>0)for(let c=from;c<=Math.min(to,MAX_COLS);c++)widths.set(c,Math.min(700,Math.max(24,width*7+5)));}
   const merges=new Map(),covered=new Set();for(const m of descendants(doc,'mergeCell')){const [a,b]=(m.getAttribute('ref')||'').split(':').map(address);if(!a||!b||b[0]<a[0]||b[1]<a[1]||b[0]>MAX_ROWS||b[1]>MAX_COLS)continue;const [r1,c1]=a,[r2,c2]=b;merges.set(r1+':'+c1,[r2-r1+1,c2-c1+1]);maxR=Math.max(maxR,r2);maxC=Math.max(maxC,c2);for(let ri=r1;ri<=r2;ri++)for(let ci=c1;ci<=c2;ci++)if(ri!==r1||ci!==c1)covered.add(ri+':'+ci);}
   const table=element('table',undefined,'excel-preview-table'+(gridlines?'':' no-gridlines')),colgroup=element('colgroup'),corner=element('col');corner.style.width='44px';colgroup.append(corner);let tableWidth=44;for(let c=1;c<=maxC;c++){const col=element('col'),w=widths.get(c)||Math.max(24,defaultWidth*7+5);col.style.width=w+'px';tableWidth+=w;colgroup.append(col);}table.style.width=tableWidth+'px';table.append(colgroup);
   const head=element('thead'),headRow=element('tr');headRow.append(element('th',''));for(let c=1;c<=maxC;c++){const th=element('th',letters(c));th.scope='col';headRow.append(th);}head.append(headRow);table.append(head);
   const monitoringHeaders=[['DATE','LOCATION','CONCERN','DETAILS','FINDINGS','STATUS','RECOMMENDATION'],['DATE','LOCATION','CONCERN','DETAILS','FINDINGS','REMARKS/STATUS','RECOMMENDATION'],['DATE','LOCATION','DETAILS','REMARKS','STATUS']];const monitoringHeaderRow=Array.from({length:Math.min(maxR,20)},(_,i)=>i+1).find(ri=>monitoringHeaders.some(headers=>headers.every((label,i)=>{const n=cells.get(ri+':'+(i+1));return n&&formatValue(n,xfs[Number(n.getAttribute('s')||0)]).trim().toUpperCase()===label;})));const body=element('tbody');for(let ri=1;ri<=maxR;ri++){const tr=element('tr'),th=element('th',String(ri));th.scope='row';tr.append(th);tr.style.height=(rowHeights.get(ri)||defaultHeight)*4/3+'px';for(let ci=1;ci<=maxC;ci++){const key=ri+':'+ci;if(covered.has(key))continue;const n=cells.get(key),xf=n?xfs[Number(n.getAttribute('s')||0)]:null,td=element('td',n?formatValue(n,xf):'');if(merges.has(key)){const [rs,cs]=merges.get(key);td.rowSpan=rs;td.colSpan=cs;}paint(td,xf);if(monitoringHeaderRow&&ri>monitoringHeaderRow&&ci===1)td.style.verticalAlign='top';if(monitoringHeaderRow&&ri>monitoringHeaderRow&&ci===2){td.style.border='1px solid #d4d4d4';td.style.whiteSpace='pre-wrap';td.style.overflowWrap='anywhere';td.style.verticalAlign='top';}if(ci===1&&ri<=2&&n&&/^(COMPANY NAME|BRANCH):/i.test(td.textContent)&&!merges.has(key)){const span=element('span',td.textContent,'excel-overflow-text');td.textContent='';td.append(span);td.style.position='relative';td.style.overflow='visible';td.style.zIndex='1';span.style.maxWidth=Math.max(100,tableWidth-60)+'px';}else if(n&&td.textContent){td.style.whiteSpace='pre-wrap';}if(editing&&excelEditableCell(n)&&ri>6&&/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(path.pathname.slice(1))){
     const part=path.pathname.slice(1),ref=n.getAttribute('r'),original=formatValue(n,xf),key=excelEditKey(part,ref);
     if(editing.changes.has(key)){td.textContent=editing.changes.get(key).value;td.style.whiteSpace='pre-wrap';}
     td.tabIndex=0;td.style.cursor='pointer';td.title='Edit '+ref;td.setAttribute('aria-label','Edit cell '+ref);
     const select=()=>{if(editing.saving||editing.owner!==taOwner())return;const sheet=sheets[index].name,rowValues=Array.from({length:sheet==='Weekly Monitoring'?7:sheet==='Pending Issues'?5:maxC},(_,j)=>{const cell=cells.get(ri+':'+(j+1));return cell?formatValue(cell,xfs[Number(cell.getAttribute('s')||0)]):'';});selected={path:part,ref,original,td,sheet,row:ri,col:ci-1,rowValues};cellLabel.textContent=sheet+' · '+ref;input.disabled=false;input.value=editing.changes.get(key)?.value??original;input.focus();};
     td.onclick=select;td.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}};
    }tr.append(td);}body.append(tr);}table.append(body);stage.replaceChildren(table);if(exportSheet){if(limited)throw Error('Workbook exceeds PDF export limit of 300 rows and 40 columns per sheet.');await exportSheet(table,sheets[index].name);return;}applyExcelZoom();stage.scrollTop=stage.scrollLeft=0;info.textContent=maxR+' rows · '+maxC+' columns'+(limited?' · preview limited to 300 rows and 40 columns':'');status.textContent=editing?'Edit Excel · Select a data cell to edit or clear it. Save below. Formula and numeric cells are protected.':'Excel preview · read-only. Scroll to view cells; formulas show saved results. Advanced formatting may differ from Excel.';
  }catch(e){if(exportSheet)throw e;if(active()&&turn===generation){info.textContent='Preview unavailable';stage.replaceChildren(element('p',e.message,'excel-preview-error'));}}
 }
 if(exportSheet){for(let i=0;i<sheets.length;i++)await draw(i);return;}picker.onchange=()=>void draw(Number(picker.value));const chosen=Number.isInteger(editing?.view?.sheet)&&sheets[editing.view.sheet]?editing.view.sheet:initialSheet;picker.value=String(chosen);await draw(chosen);if(editing?.view&&active()){stage.scrollTop=editing.view.top;stage.scrollLeft=editing.view.left;delete editing.view;}
}
async function wmPreview(){if(nrWorking||busy||$('nrType').value!=='WEEKLY-MONITORING')return;const data=nrData();if(!sites.includes(data.site)||!validDate(data.date)){nrMessage('Select a registered site and a valid date.',true);return;}nrWorking=true;const button=$('wmPreview');button.disabled=true;try{nrMessage('');const monday=wmWeekStart(data.date),view=await browserTransaction('readonly',async store=>{const {data:ledger}=await wmReadLedger(store,data.site),refresh=await wmRefreshSources(store,data.site,ledger,monday,await idbResult(store.getAll()));return {entries:wmRows(ledger,monday,data),skipped:refresh.skipped.length,pendingSnapshot:await wmPendingSnapshot(store,data.site)};});const f=await wmBuildWorkbook({...data,date:monday,entries:view.entries,pendingSnapshot:view.pendingSnapshot});if(view.skipped)nrMessage(view.skipped+' unsupported Daily Report(s) were skipped.',true);await showSavedPreview({name:f.name,handle:{getFile:async()=>f}});}catch(e){nrMessage(e.message,true);}finally{nrWorking=false;button.disabled=false;}}

function closeSavedPreview(){if(excelEditState?.saving)return;if(excelHasChanges(excelEditState)&&!window.confirm('Discard unsaved Excel changes?'))return;excelEditState?.footer?.remove();excelEditState=null;previewSerial++;clearWordPreviewActions();releasePdfPreview();$('savedPreview').close();$('savedPreviewHost').replaceChildren();if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null;}}
async function showSavedPreview(r,initialZoom,hideZoomSelect=false,editing=null,preferDrive=false){
 excelEditState?.footer?.remove();excelEditState=editing;clearWordPreviewActions();releasePdfPreview();
 const serial=++previewSerial,host=$('savedPreviewHost'),kind=fileFormat(r.name),status=$('savedPreviewStatus');
 $('savedPreviewName').textContent=r.name;status.textContent='Loading preview…';$('savedZoom').hidden=hideZoomSelect;
 $('savedZoom').value=defaultDocumentZoom(initialZoom??(kind==='Word'&&savedReportType(r)==='DAILY-REPORT'?'0.7':'fit'));
 $('savedZoomTools').hidden=kind!=='Word';resetZoomControls({percent:$('savedZoomPercent'),out:$('savedZoomOut'),in:$('savedZoomIn')});
 host.replaceChildren();if(!$('savedPreview').open)$('savedPreview').showModal();
 const current=()=>serial===previewSerial&&$('savedPreview').open;
 try{
  const f=await r.handle.getFile();if(!current())return;
  if(kind==='PDF'){if(!await isPDF(f))throw Error('This is not a valid PDF.');if(current())await showPdfCanvas(f,host,serial);return;}
  if(kind==='Excel'){await showExcelPreview(f,host,serial,null,editing);return;}
  const actions=element('div',undefined,'row'),original=element('button','Download Word','small'),layout=element('button','PDF layout','small'),browser=element('button','Browser preview','small');
  for(const b of [original,layout,browser])b.type='button';
  actions.style.flexWrap='wrap';actions.style.gap='8px';actions.append(original,layout,browser);status.after(actions);wordPreviewActions=actions;
  original.onclick=()=>{if(current())download(f,f.name||r.name);};
  const canConvert=()=>extOf(f.name).toLowerCase()==='.docx'&&f.size<=18*1024*1024&&!!window.techDriveWordPreviewAvailable?.();
  let working=false;
  const buttons=(mode)=>{layout.hidden=mode==='pdf';browser.hidden=mode!=='pdf';layout.disabled=working||!canConvert();browser.disabled=working;};
  const local=async(note='')=>{
   if(!current())return;releasePdfPreview();host.replaceChildren();$('savedZoomTools').hidden=false;
   const inner=element('div',undefined,'doc-render-host');host.append(inner);
   try{await renderDocument(f,inner);if(!current())return;fitDocument(inner,$('savedZoom').value);status.textContent=(note?note+' ':'')+'Browser preview is approximate. Download Word for the original layout.';}
   catch(e){if(current())status.textContent=(note?note+' ':'')+'Browser preview unavailable. Download Word to open the original file.';}
   buttons('browser');
  };
  const cloud=async(confirmed=false)=>{
   if(working||!current()||!canConvert())return;
   working=true;buttons('browser');
   try{
    if(!confirmed&&!await techConfirm({title:'Use Google PDF layout?',message:'A temporary private copy will be converted in your signed-in Google Drive, then removed. The original Word file is unchanged.',accept:'Show PDF layout',tone:'info'}))return;
    if(!current())return;
    status.textContent='Preparing Google PDF layout…';
    const result=await window.techDriveWordPreview(f);
    if(!current()){if(result.warning)notice(result.warning,'warning');return;}
    releasePdfPreview();host.replaceChildren();$('savedZoomTools').hidden=true;
    await showPdfCanvas(result.file,host,serial,'Google PDF layout · Word formatting may still differ.'+(result.warning?' '+result.warning:''));
    if(current())buttons('pdf');
   }catch(e){if(current())await local((e.message||'PDF layout unavailable.')+' Using browser preview.');else if(/temporary copy/i.test(e.message||''))notice(e.message,'warning');}
   finally{working=false;if(current()){layout.disabled=!canConvert();browser.disabled=false;}}
  };
  layout.onclick=()=>void cloud();browser.onclick=()=>{if(!working){working=true;void local().finally(()=>{working=false;if(current())buttons('browser');});}};
  buttons('browser');
  if(preferDrive&&canConvert())await cloud(true);else await local(preferDrive?'Google PDF layout is unavailable offline or for this file.':'');
 }catch(e){if(current())status.textContent='Preview unavailable: '+e.message;}
}
$('savedPreviewClose').onclick=closeSavedPreview;$('savedPreview').addEventListener('cancel',e=>{e.preventDefault();closeSavedPreview();});$('savedZoom').onchange=()=>{const h=$('savedPreviewHost').querySelector('.doc-render-host');if(h)fitDocument(h,$('savedZoom').value);};window.addEventListener('resize',()=>{if($('wordEditor').open)fitDocument($('editorPreviewHost'),editorZoomValue);const h=$('savedPreviewHost').querySelector('.doc-render-host');if(h&&$('savedPreview').open)fitDocument(h,$('savedZoom').value);});

