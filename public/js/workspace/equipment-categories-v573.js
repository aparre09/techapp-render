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
function taApplyPresetCategory(select,value){const state=taCategoryBindings.get(select);if(state)state.manual=!!value;taSetCategoryValue(select,value||'');taCategoryAuto(select);}

const taCategoryLoadTokens=new WeakMap();
async function taLoadCategorySelect(select,site,initial){const token={};taCategoryLoadTokens.set(select,token);if(initial!==undefined)taSetCategoryValue(select,initial);try{const {rows}=await taCategoryRead(site);if(taCategoryLoadTokens.get(select)!==token)return;const selected=select.value;select.replaceChildren(new Option(['ndEquipmentCategory','nrEquipmentCategory'].includes(select.id)?'Select category':'Select equipment category',''),...rows.map(r=>new Option(r.name,r.name)));taSetCategoryValue(select,selected);select.title='Select the equipment category to be counted in Analytics.';const state=taCategoryBindings.get(select);if(state){state.rows=rows;state.ready=true;taCategoryAuto(select);}}catch(e){if(taCategoryLoadTokens.get(select)!==token)return;select.title='Category settings unavailable: '+e.message;}}
window.taLoadCreateCategories=site=>{for(const [id,source] of [['ndEquipmentCategory','ndIssue'],['nrEquipmentCategory','nrSubject']]){const select=$(id);taBindCategoryAuto(select,$(source));select.replaceChildren(new Option('Select category',''));void taLoadCategorySelect(select,site,'');}};
function taClassifyIncident(x){const value=String(x.equipmentCategory||'').trim().toUpperCase();return value||'UNCLASSIFIED';}
async function taAttachEditorCategory(s,zip){if(!s.q.savedRow||!['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(s.q.savedRow)))return;const value=await taReadEquipmentCategory(zip);if(s!==editSession)return;const row=element('label',undefined,'editor-field'),select=element('select');select.add(new Option('Select equipment category',''));select.setAttribute('aria-label','Equipment Category');row.append(element('span','Equipment Category','editor-field-label'),select);s.equipmentCategoryInput=select;s.initialEquipmentCategory=value;const g=s.parts.flatMap(p=>p.groups).find(g=>['Issue','Subject'].includes(g.field));if(g)g.row.after(row);else $('editorFields').append(row);if(g)taBindCategoryAuto(select,g.input,()=>updateEditorCount(),value);else select.onchange=()=>updateEditorCount();await taLoadCategorySelect(select,s.q.savedRow.site,value);}

function taCategoryDefaults(){return TA_CATEGORY_DEFAULTS.map(x=>({name:x.name,keywords:[...x.keywords]}));}
/* Utility extracted: taCategoryKey */
/* Utility extracted: taCategoryValidate */
function taEquipment(text,categories=TA_CATEGORY_DEFAULTS){return taMatchEquipmentCategory(text,categories)||'Unclassified';}
async function taCategoryRead(site){return browserTransaction('readonly',async store=>{const record=await idbResult(store.get(site+'/'+TA_CATEGORY_FILE));if(!record)return {rows:taCategoryDefaults(),record:null};if(record.kind!=='file'||!(record.blob instanceof Blob))throw Error('Equipment category settings unavailable.');return {rows:taCategoryValidate(JSON.parse(await record.blob.text())),record};});}
async function taCategorySave(site,rows,expected){const clean=taCategoryValidate(rows);return browserTransaction('readwrite',async store=>{const dir=await idbResult(store.getMeta(site));if(dir?.kind!=='directory'||dir.parent!=='')throw Error('Site no longer exists.');const path=site+'/'+TA_CATEGORY_FILE,old=await idbResult(store.getMeta(path));if(!!old!==!!expected||(old&&!editorSameRecord(old,expected)))throw Error('Settings changed on another device. Reopen Analytics and try again.');await idbResult(store.put({path,parent:site,name:TA_CATEGORY_FILE,kind:'file',id:old?.id||browserEntryId(),modified:Math.max(Date.now(),(old?.modified||0)+1),blob:new Blob([JSON.stringify(clean)],{type:'application/json'})}));return clean;});}
