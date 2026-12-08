const TA_CATEGORY_FILE='.fileorg-equipment-categories.json';
const TA_CATEGORY_DEFAULTS=[['Ticket Printer',['printer','printing','printhead','print head']],['Wave Sensor',['wave sensor','hand sensor']],['Barrier Gate',['barrier','gate arm']],['Autopay',['autopay','auto pay']],['Network',['network','latency','wi-fi','wifi','ethernet','fiber']],['Ticket Dispenser',['ticket dispenser','dispens']],['Cashier Terminal',['cashier','terminal']],['Card Reader',['card reader','card tap']]].map(([name,keywords])=>({name:name.toUpperCase(),keywords}));
 
async function taReadEquipmentCategory(zip){try{const part=zip.file('docProps/custom.xml');if(!part)return '';const x=xmlDoc(await part.async('string')),p=[...x.getElementsByTagNameNS(CP_NS,'property')].find(n=>n.getAttribute('name')==='TechAppEquipmentCategoryV1');const v=p?JSON.parse(p.textContent):'';return typeof v==='string'?v.trim().toUpperCase():'';}catch{return '';}}
function taSetCategoryValue(select,value){value=String(value||'').trim().toUpperCase();for(const o of [...select.options])if(o.dataset.legacyCategory) o.remove();if(value&&![...select.options].some(o=>o.value===value)){const option=new Option(value+' (existing)',value);option.dataset.legacyCategory='1';select.add(option);}select.value=value||'';}
const taCategoryBindings=new WeakMap();
/* Utility extracted: taCategoryTokens */
/* Utility extracted: TA_CATEGORY_ALIASES */
/* Utility extracted: taCategoryDistance */
/* Utility extracted: taMatchEquipmentCategory */
function taCategoryAuto(select){
 const state=taCategoryBindings.get(select);if(!state||state.manual||!state.ready)return;
 const next=taMatchEquipmentCategory(state.source.value,state.rows||[...select.options].filter(o=>o.value&&!o.dataset.legacyCategory&&!o.disabled).map(o=>o.value));
 if(select.value!==next){taSetCategoryValue(select,next);state.changed?.();}
}
function taBindCategoryAuto(select,source,changed,initial=''){
 let state=taCategoryBindings.get(select);if(state){state.manual=!!initial;state.ready=false;return state;}
 state={source,manual:!!initial,ready:false,changed};taCategoryBindings.set(select,state);
 source.addEventListener('input',()=>{if(!source.value.trim()){state.manual=false;taSetCategoryValue(select,'');state.changed?.();}else taCategoryAuto(select);});
 select.addEventListener('change',()=>{state.manual=true;state.changed?.();});
 return state;
}
function taApplyPresetCategory(select,value){const state=taCategoryBindings.get(select),context=taCategoryContexts.get(select);value=String(value||'').trim().toUpperCase();if(context?.strict&&context.ready&&value&&![...select.options].some(o=>o.value===value&&!o.dataset.legacyCategory))value='';if(state)state.manual=!!value;taSetCategoryValue(select,value||'');taCategoryAuto(select);}

const taCategoryLoadTokens=new WeakMap(),taCategoryContexts=new WeakMap();
const TA_NON_WARRANTY_CATEGORY='OTHER / NON-WARRANTY EQUIPMENT';
function taCategorySelectMode(select){return select.id==='nrEquipmentCategory'?upMode($('nrMode').value):select.id==='ntEditEquipmentCategory'?upMode($('ntEditMode').value):null;}
function taCategoryRowsForMode(master,rules,mode){
 if(mode===null||mode==='DAMAGED')return master;
 if(mode!=='INSTALLATION')return [];
 const enabled=new Set(rules.filter(r=>r.installation===true).map(r=>taCategoryKey(r.name)));
 return master.filter(r=>enabled.has(taCategoryKey(r.name))&&taCategoryKey(r.name)!==taCategoryKey(TA_NON_WARRANTY_CATEGORY));
}
async function taReadInstallationCategories(site){return browserTransaction('readonly',async store=>(await taWarrantyRulesFromStore(store,site)).rows);}
async function taLoadCategorySelect(select,site,initial,options={}){
 const token={},mode=Object.hasOwn(options,'mode')?options.mode:taCategorySelectMode(select),strict=mode!==null&&!options.preserveExisting,previous=String(initial===undefined?select.value:initial||'').trim().toUpperCase(),state=taCategoryBindings.get(select),context={mode,strict,ready:false};
 taCategoryLoadTokens.set(select,token);taCategoryContexts.set(select,context);
 if(state)state.ready=false;
 const placeholder=mode===''?'Select mode first':mode==='INSTALLATION'?'List of Warranty':'Select category';
 select.replaceChildren(new Option(placeholder,''));if(previous&&options.preserveExisting)taSetCategoryValue(select,previous);
 try{
  const master=mode===''?[]:(await taCategoryRead(site)).rows;
  const rules=mode==='INSTALLATION'?await taReadInstallationCategories(site):[];
  if(taCategoryLoadTokens.get(select)!==token)return;
  const rows=taCategoryRowsForMode(master,rules,mode),requested=select.value||previous;
  select.replaceChildren(new Option(placeholder,''),...rows.map(r=>new Option(r.name,r.name)));
  if(mode==='INSTALLATION')select.add(new Option('Other / Non-warranty equipment',TA_NON_WARRANTY_CATEGORY));
  const permitted=[...select.options].some(o=>o.value===requested);
  const selected=permitted||options.preserveExisting||mode===null?requested:'';
  taSetCategoryValue(select,selected);context.ready=true;
  select.title=mode==='INSTALLATION'?'Enabled Warranty Category List or Other / Non-warranty equipment.':mode==='DAMAGED'?'Equipment Category List for troubleshooting issues.':mode===''?'Choose Installation or Troubleshoot first.':'Equipment Category List.';
  if(state){state.rows=rows;state.ready=true;state.manual=!!selected;taCategoryAuto(select);}
 }catch(e){if(taCategoryLoadTokens.get(select)!==token)return;select.title='Category settings unavailable: '+e.message;if(mode==='INSTALLATION'){select.add(new Option('Other / Non-warranty equipment',TA_NON_WARRANTY_CATEGORY));if(previous===TA_NON_WARRANTY_CATEGORY)select.value=previous;}if(options.preserveExisting)taSetCategoryValue(select,previous);}
}
function taRefreshTechnicalCategory(){const select=$('nrEquipmentCategory');void taLoadCategorySelect(select,$('nrSite').value);}
window.taLoadCreateCategories=site=>{for(const [id,source] of [['ndEquipmentCategory','ndIssue'],['nrEquipmentCategory','nrSubject']]){const select=$(id);taBindCategoryAuto(select,$(source));void taLoadCategorySelect(select,site,'');}};
$('nrMode').addEventListener('change',taRefreshTechnicalCategory);
$('nrType').addEventListener('change',()=>{if($('nrType').value!=='TECHNICAL-REPORT')void taLoadCategorySelect($('nrEquipmentCategory'),$('nrSite').value,'',{mode:''});else taRefreshTechnicalCategory();});
$('ntEditMode').addEventListener('change',()=>void taLoadCategorySelect($('ntEditEquipmentCategory'),ntSite));
function taClassifyIncident(x){const value=String(x.equipmentCategory||'').trim().toUpperCase();return value||'UNCLASSIFIED';}
async function taAttachEditorCategory(s,zip){if(!s.q.savedRow||!['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(s.q.savedRow)))return;const value=await taReadEquipmentCategory(zip);if(s!==editSession)return;const row=element('label',undefined,'editor-field'),select=element('select');select.add(new Option('Select equipment category',''));select.setAttribute('aria-label','Equipment Category');row.append(element('span','Equipment Category','editor-field-label'),select);s.equipmentCategoryInput=select;s.initialEquipmentCategory=value;const g=s.parts.flatMap(p=>p.groups).find(g=>['Issue','Subject'].includes(g.field));if(g)g.row.after(row);else $('editorFields').append(row);if(g)taBindCategoryAuto(select,g.input,()=>updateEditorCount(),value);else select.onchange=()=>updateEditorCount();const technical=savedReportType(s.q.savedRow)==='TECHNICAL-REPORT',mode=technical?(s.tech?.mode||upMode((await readReportNaming(zip))?.mode)):null;if(s!==editSession)return;await taLoadCategorySelect(select,s.q.savedRow.site,value,{mode:mode||null,preserveExisting:true});}

function taCategoryDefaults(){return TA_CATEGORY_DEFAULTS.map(x=>({name:x.name,keywords:[...x.keywords]}));}
/* Utility extracted: taCategoryKey */
/* Utility extracted: taCategoryValidate */
function taEquipment(text,categories=TA_CATEGORY_DEFAULTS){return taMatchEquipmentCategory(text,categories)||'Unclassified';}
async function taCategoryRead(site){return browserTransaction('readonly',async store=>{const record=await idbResult(store.get(site+'/'+TA_CATEGORY_FILE));if(!record)return {rows:taCategoryDefaults(),record:null};if(record.kind!=='file'||!(record.blob instanceof Blob))throw Error('Equipment category settings unavailable.');return {rows:taCategoryValidate(JSON.parse(await record.blob.text())),record};});}
async function taCategorySave(site,rows,expected){const clean=taCategoryValidate(rows);return browserTransaction('readwrite',async store=>{const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory'||dir.parent!=='')throw Error('Site no longer exists.');const path=site+'/'+TA_CATEGORY_FILE,old=await idbResult(store.getMeta(path));if(!!old!==!!expected||(old&&!editorSameRecord(old,expected)))throw Error('Settings changed on another device. Reopen Analytics and try again.');await idbResult(store.put({path,parent:site,name:TA_CATEGORY_FILE,kind:'file',id:old?.id||browserEntryId(),modified:Math.max(Date.now(),(old?.modified||0)+1),blob:new Blob([JSON.stringify(clean)],{type:'application/json'})}));return clean;});}