'use strict';
/* TechApp: report feature declarations, preserved verbatim. State initialization remains in core. */
async function nrConfirmExisting(base,names,weekly=false){return techConfirm({title:weekly?'Weekly report already exists':'Report already exists',name:base+(weekly?'.xlsx':'.docx'),type:weekly?'Excel workbook':'Report file',message:weekly?'A report for this week already exists. Continue updating the existing weekly monitoring report?':'A report with this filename already exists. Create a separate copy instead?',notes:weekly?['The existing weekly workbook will be updated using the normal monitoring workflow.']:['Existing files will not be overwritten. The new report will use a COPY suffix.',...names.slice(0,4)],accept:weekly?'Update report':'Create copy',tone:'warning'});}

function nrDuplicateCancelled(){const e=Error('Report creation cancelled.');e.reportCancelled=true;return e;}

function nrSaveInProgress(){return nrBackgroundSave||taFileSaveActive;}

function nrFormBlocked(){return (busy||nrWorking)&&!nrSaveInProgress();}

function nrPageVisible(){return !document.querySelector('[data-page="new-report"]').hidden;}

function nrRequestDeferredSubmit(kind,tech=false){
 if(!nrPageVisible()||!taOwner())return;
 nrDeferredSubmit={kind,tech,snapshot:taCommandFormSnapshot(),owner:taOwner(),token:nrToken};
 techToast('Next report queued. Saving will start after the current save finishes if this form stays unchanged.','info');
}

function nrMessage(s,error=false){$('nrMessage').textContent=s;$('nrMessage').style.color=error?'#b42318':'#52647a';if(error)techToast(s,'error');else if(/^(?:Template registered|Premade issue applied|Report (?:saved|created))/i.test(s))techToast(s,'ok');}

function nrResetPhotos(){for(const k of ['before','after']){if(nrPhotos[k]?.url)URL.revokeObjectURL(nrPhotos[k].url);nrPhotos[k]=null;$('nr-'+k).value='';$('nr-'+k+'-preview').hidden=true;$('nr-'+k+'-preview').removeAttribute('src');$('nr-'+k+'-remove').hidden=true;}}

function nrActiveNaming(){return {mode:$('nrMode').value,location:nrState.location,subjectNaming:true,subject:$('nrSubject').value.trim().toUpperCase()};}

function nrModeValid(){return ['INSTALLATION','DAMAGED'].includes($('nrMode').value);}

function nrModeIndicator(){for(const b of document.querySelectorAll('#nrMobileModes button'))b.setAttribute('aria-pressed',String(b.dataset.mode===$('nrMode').value));const tech=$('nrType').value==='TECHNICAL-REPORT',invalid=tech&&!nrModeValid();$('nrMode').required=tech;$('nrMode').setAttribute('aria-invalid',String(invalid));$('nrModeRequired').hidden=!invalid;}

function nrSubjectContext(){
 const n=nrActiveNaming();
 return [['MODE',n.mode==='INSTALLATION'?'INSTALLATION':'TROUBLESHOOT'],['Location',n.location],['Subject',$('nrSubject').value.trim()],['Reported causes',n.mode==='DAMAGED'?$('nrCauses').value.trim().slice(0,240):''],['Reported action',$('nrAction').value.trim().slice(0,240)]].filter(([,v])=>v).map(([k,v])=>k+': '+v).join('\n').slice(0,1000);
}

async function nrGenerateSubject(provider){
 if(nrWorking||busy||nrDetailsBusy||$('nrType').value!=='TECHNICAL-REPORT'||!nrRequireMode())return;
 $('nrSubjectAiStatus').hidden=true;
 if(!$('nrSubject').value.trim()){const msg=$('nrSubjectAiStatus');msg.hidden=false;msg.textContent='Enter a subject first.';$('nrSubject').focus();return;}
 nrDetailsLast='';
 await nrAutoDetails(provider);
}

async function nrAutoDetails(provider){
 if(nrWorking||busy||nrDetailsBusy||$('nrType').value!=='TECHNICAL-REPORT'||!nrModeValid())return;
 const subject=$('nrSubject').value.trim(),mode=$('nrMode').value,site=$('nrSite').value,serial=nrToken,n=nrActiveNaming();
 if(!subject)return;
 const ids=mode==='DAMAGED'?['nrAction','nrCauses','nrRecommendation']:['nrAction'],before=ids.map(id=>$(id).value),key=JSON.stringify([serial,site,mode,subject,n.location,provider]);
 if(key===nrDetailsLast||before.every(v=>v.trim()))return;
 const epoch=++nrDetailsEpoch,msg=$('nrDetailAiStatus'),label=provider==='groq'?'Groq AI':'Gemini AI';nrDetailsBusy=true;
 const current=()=>{const latest=nrActiveNaming();return epoch===nrDetailsEpoch&&serial===nrToken&&$('nrSite').value===site&&$('nrType').value==='TECHNICAL-REPORT'&&$('nrMode').value===mode&&$('nrSubject').value.trim()===subject&&latest.location===n.location&&!document.querySelector('[data-page="new-report"]').hidden;};
 try{
 if(!await techConfirm({title:'Generate with '+label+'?',subtitle:'Technical Report · '+site,message:'Send the subject to '+label+' for technical report suggestions?',notes:['Do not submit confidential information. Free-tier quotas and provider data policies apply.',mode==='DAMAGED'?'Only blank Action Taken, Causes and Recommendation fields will be filled.':'Only the blank Action Taken field will be filled.','Review suggestions and verify actual work before saving.'],accept:'Generate suggestions',tone:'info'}))return;
 if(!current()||nrWorking||busy||ids.some((id,i)=>$(id).value!==before[i]))return;
 nrDetailsLast=key;msg.textContent='Generating technical personnel draft with '+label+'…';
 if(typeof window.techGeneratePresetSuggestions!=='function')throw Error('AI connection unavailable.');
 const context='Subject: '+subject+'. MODE: '+(mode==='DAMAGED'?'TROUBLESHOOT':'INSTALLATION')+'. Write concise professional parking systems technical report prose. '+(mode==='DAMAGED'?'Suggest diagnostic action, state causes directly in remarks without headings or prefixes, and recommend a solution. Use may or could for unconfirmed causes. ':'Suggest installation action, connections, alignment and testing as relevant. ')+'Do not invent completed work, test results or confirmed causes.';
 const draft=await window.techGeneratePresetSuggestions(context.slice(0,500),provider);
 if(!current())return;
 const paragraph=v=>String(v||'').split(/\\r?\\n/).map(x=>x.replace(/^\\s*(?:[-•]|\\d+[.)])\\s*/,'').trim()).filter(Boolean).join(' ');
 const values=mode==='DAMAGED'?[paragraph(draft.action),paragraph(draft.remarks).replace(/^\s*(?:possible|potential|suspected|likely)\s+causes?\s*(?:(?:[—–-]\s*)?(?:verify|to be verified))?\s*[:—–-]\s*/i,'').replace(/^\s*(?:causes?|reason)\s*:\s*/i,'').trim(),paragraph(draft.recommendation)]:[paragraph(draft.action)];
 ids.forEach((id,i)=>{if(!before[i].trim()&&$(id).value===before[i])$(id).value=values[i];});
 msg.textContent='AI draft generated. Verify actual work and causes before saving.';
 }catch(e){if(epoch===nrDetailsEpoch&&serial===nrToken){nrDetailsLast='';msg.textContent='AI draft unavailable: '+e.message;}}
 finally{nrDetailsBusy=false;}
}

function nrRequireMode(){if($('nrType').value!=='TECHNICAL-REPORT'||nrModeValid())return true;nrModeIndicator();nrMessage('Select any mode (INSTALLATION or TROUBLESHOOT) first.',true);(matchMedia('(max-width:760px)').matches?document.querySelector('#nrMobileModes button'):$('nrMode')).focus();return false;}

function nrOutputNames(base){return base+'.docx'+($('nrAlsoPdf').checked?'\n'+base+'.pdf':'');}

function nrUpdateName(){const date=$('nrDate').value,monday=wmWeekStart(date);$('wmWeekRange').textContent=monday?'Week: '+monday+' to '+wmShift(monday,6):'Select a date';$('wmFilename').textContent=reportBase({date:monday||date,site:$('nrSite').value,type:'WEEKLY-MONITORING'})+'.xlsx';$('ndFilename').textContent=nrOutputNames(reportBase({date:$('nrDate').value,site:$('nrSite').value,type:'DAILY-REPORT'}));if($('nrType').value==='TECHNICAL-REPORT'&&nrEmptyReportEnabled()){$('nrFilename').textContent=nrOutputNames(reportBase({...nrData(),createdFromTemplate:true}));return;}if($('nrType').value==='TECHNICAL-REPORT'){if(!nrModeValid()){$('nrFilename').textContent='Select any mode to generate a filename.';return;}if(!nrState.location||!nameToken($('nrSubject').value,120)){$('nrFilename').textContent='Select location and enter subject to generate a filename.';return;}}const q={date:$('nrDate').value,site:$('nrSite').value,type:$('nrType').value,createdFromTemplate:true,...nrActiveNaming()};$('nrFilename').textContent=nrOutputNames(reportBase(q));}

function nrPresetFields(){const h=$('nrPresets'),damaged=$('nrMode').value==='DAMAGED';nrModeIndicator();$('nrCausesField').hidden=!damaged;$('nrRecommendationField').hidden=false;h.replaceChildren(createLocationField(nrState.location,v=>{nrState.location=v;nrUpdateName();},$('nrSite').value));$('nrModeHint').textContent='Select a registered location and enter the subject.';nrUpdateName();}

function nrRequireStatus(){
 const type=$('nrType').value;if(!['DAILY-REPORT','TECHNICAL-REPORT'].includes(type))return true;
 const el=$(type==='DAILY-REPORT'?'ndStatus':'nrStatus');
 if(el.value.trim()){el.removeAttribute('aria-invalid');return true;}
 el.setAttribute('aria-invalid','true');nrMessage('Select a status before creating the report.',true);el.focus();return false;
}

function nrRequireLocation(){const type=$('nrType').value;if(!['DAILY-REPORT','TECHNICAL-REPORT'].includes(type))return true;const daily=type==='DAILY-REPORT',select=$(daily?'ndLocationHost':'nrPresets').querySelector('select'),value=daily?ndLocation:nrState.location;if(value&&presetValues($('nrSite').value,'locations').includes(value)){select?.removeAttribute('aria-invalid');return true;}select?.setAttribute('aria-invalid','true');nrMessage('Select a registered location before creating the report.',true);select?.focus();return false;}

function nrRequireTechnicalNaming(){
 if($('nrType').value!=='TECHNICAL-REPORT')return true;
 if(!nrState.location||!presetValues($('nrSite').value,'locations').includes(nrState.location)){nrMessage('Select a registered location.',true);$('nrPresets').querySelector('select')?.focus();return false;}
 const subject=$('nrSubject');if(!nameToken(subject.value,120)){subject.setAttribute('aria-invalid','true');nrMessage('Enter a subject before continuing.',true);subject.focus();return false;}
 subject.removeAttribute('aria-invalid');return true;
}

function nrSyncProfile(){const site=$('nrSite').value,p=sites.includes(site)?profileFor(site):{company:'',branch:''};for(const prefix of ['nd','nr']){$(prefix+'Company').value=p.company;$(prefix+'Branch').value=p.branch;}return p;}

function nrOpen(){if(nrFormBlocked())return;for(const id of ['ndStatus','nrStatus'])$(id).removeAttribute('aria-invalid');window.taDraftFlush?.(true);$('nrMobileSigToggle').setAttribute('aria-expanded','false');if(!root||!sites.length){notice('Create a site first.','error');return;}nrToken++;$('nrSite').replaceChildren(...sites.map(x=>new Option(taSiteDisplayName(x),x)));$('nrSite').value=sites.includes($('filter').value)?$('filter').value:sites[0];$('nrType').value='DAILY-REPORT';$('nrAlsoPdf').checked=false;$('nrEmptyReport').checked=false;$('nrMode').value='';$('nrDate').value=localDate();$('nrSubject').value=$('nrCauses').value=$('nrAction').value=$('nrStatus').value=$('nrRecommendation').value=$('nrRemarks').value='';nrState.location=nrState.equipment=nrState.equipmentIssue='';nrResetPhotos();sigLoad();ndReset();for(const id of ['wmLocation','wmConcern','wmDetails','wmFinding','wmRemarks','wmRecommendation'])$(id).value='';$('nrTemplateFile').value='';showPage('new-report');nrSiteChanged();window.taDraftBaseline?.();taCommandBaseline();window.techCloudPrime?.();}

function nrSiteChanged(){taHomeCommandControls();taFolderNoticePaint();ndAppliedPreset=null;window.taLoadCreateCategories?.($('nrSite').value);$('wmLocation').replaceChildren(...createLocationOptions($('nrSite').value));$('wmLocation').value='';ndSuggestClose();ndLocation='';ndSiteFields();nrState.location=nrState.equipment=nrState.equipmentIssue='';nrPresetFields();nrTypeChanged();}

async function nrTypeChanged(){nrSyncProfile();ndSuggestClose();const serial=++nrToken;const tech=$('nrType').value==='TECHNICAL-REPORT',daily=$('nrType').value==='DAILY-REPORT',weekly=$('nrType').value==='WEEKLY-MONITORING';$('nrDaily').hidden=!daily;$('nrTech').hidden=!tech;$('nrWeekly').hidden=!weekly;$('nrOther').hidden=tech||daily||weekly;const review=$('taReviewOpen');if(tech||daily||weekly){$(tech?'nrPreview':daily?'ndPreview':'wmPreview').before(review);review.hidden=false;}else review.hidden=true;$('nrDateLabel').textContent=weekly?'Date':'Date of service';const pdfOption=$('nrPdfOption'),target=tech?$('nrTech').querySelector('.nr-buttons'):daily?$('nrDaily').querySelector('.nr-buttons'):$('nrTemplateUse').parentElement;target.before(pdfOption);pdfOption.hidden=weekly;$('nrEmptyReport').closest('label').hidden=!(tech||daily);if(!(tech||daily))$('nrEmptyReport').checked=false;else nrSyncEmptyStatus();if(weekly)$('nrAlsoPdf').checked=false;$('nrTemplateFile').accept=weekly?'.xlsx':'.docx';$('nrTemplateHeading').textContent=weekly?'Excel template':'Word template';$('nrTemplateHint').textContent=weekly?'Register an XLSX workbook for this site. Create saves an unchanged Excel copy with the selected date in its filename.':'Register a DOCX template for this site. Create saves a Word copy to the selected report folder.';const sig=$('nrSignature');sig.hidden=!(tech||daily);if(tech||daily)(tech?$('nrFilename'):$('ndFilename')).before(sig);$('nrModeField').hidden=!tech;if(!tech)$('nrMode').value='';nrPresetFields();nrMessage('');if(tech||daily||weekly)return;$('nrTemplateUse').disabled=true;$('nrTemplateStatus').textContent='Checking for a registered template…';try{const d=await nrTemplateDir(false);await d.getFileHandle($('nrType').value+(weekly?'.xlsx':'.docx'));if(serial!==nrToken)return;$('nrTemplateStatus').textContent='Template registered.';$('nrTemplateUse').disabled=false;}catch{if(serial===nrToken)$('nrTemplateStatus').textContent='Register a '+(weekly?'XLSX':'DOCX')+' template.';}}

async function nrTemplateDir(create){const site=$('nrSite').value;if(!root||!sites.includes(site))throw Error('Select a registered site.');return (await root.getDirectoryHandle(site)).getDirectoryHandle('.fileorg-templates',{create});}

async function nrRegister(){if(nrWorking||busy)return;const f=$('nrTemplateFile').files[0],weekly=$('nrType').value==='WEEKLY-MONITORING';if(!f)return nrMessage('Choose a '+(weekly?'Excel (.xlsx)':'Word (.docx)')+' template first.',true);nrWorking=true;try{if(weekly)await validateExcel(f);else{const z=await JSZip.loadAsync(await f.arrayBuffer());if(!z.file('word/document.xml'))throw Error('Invalid DOCX template.');if(Object.keys(z.files).some(n=>n.startsWith('_xmlsignatures/')))throw Error('Use an unsigned template.');}const d=await nrTemplateDir(true),name=$('nrType').value+(weekly?'.xlsx':'.docx');let exists=false;try{await d.getFileHandle(name);exists=true;}catch{}if(exists&&!await techConfirm({"title":"Replace existing template?","message":"The existing template for this site and report type will be replaced. Existing reports will not change.","accept":"Replace template","tone":"warning"}))return;const h=await d.getFileHandle(name,{create:true}),w=await h.createWritable();await w.write(f);await w.close();$('nrTemplateFile').value='';await nrTypeChanged();nrMessage('Template registered.');}catch(e){nrMessage(e.message,true);}finally{nrWorking=false;}}

async function nrImage(file){if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024)throw Error('Choose a JPG, PNG or WebP image under 20 MB.');const u=URL.createObjectURL(file);try{const img=new Image();img.src=u;await img.decode();if(img.naturalWidth*img.naturalHeight>50000000)throw Error('Image is too large.');const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));if(!blob)throw Error('Could not encode image.');return {blob,width:c.width,height:c.height,url:URL.createObjectURL(blob)};}finally{URL.revokeObjectURL(u);}}

function nrWordText(p){return [...p.getElementsByTagNameNS(WORD_NS,'t')].map(t=>t.textContent).join('');}

function nrW(xml,name){return xml.createElementNS(WORD_NS,'w:'+name);}

function nrRun(xml,value,style){const r=nrW(xml,'r');if(style)r.append(style.cloneNode(true));const t=nrW(xml,'t');t.setAttributeNS(XML_NS,'xml:space','preserve');t.textContent=value;r.append(t);return r;}

function nrReplaceInline(xml,p,label,value){const ts=[...p.getElementsByTagNameNS(WORD_NS,'t')];let remaining=label.length;for(const t of ts){const text=t.textContent,n=Math.min(remaining,text.length);t.textContent=text.slice(0,n);remaining-=n;}const style=childNS(p,WORD_NS,'rPr')?.cloneNode(true);if(style){for(const n of [...style.children])if(['b','bCs'].includes(n.localName))n.remove();}p.append(nrRun(xml,' '+value,style));}

function nrList(xml,placeholder,text){const lines=String(text).split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,40);if(!lines.length)return;const style=childNS(placeholder,WORD_NS,'rPr');for(const line of lines){const p=placeholder.cloneNode(true);for(const c of [...p.children])if(c.localName!=='pPr')c.remove();p.append(nrRun(xml,line,style));placeholder.parentNode.insertBefore(p,placeholder);}placeholder.remove();}

async function nrInsertPhoto(zip,xml,rels,ct,cell,photo,key,id,opts={}){if(!photo)return;const extension=opts.extension||'jpeg',imagePath='media/fileorg-'+key+'.'+extension,rid='rIdFileOrg'+key;const rel=rels.createElementNS(NR_REL,'Relationship');rel.setAttribute('Id',rid);rel.setAttribute('Type',NR_OFFREL+'/image');rel.setAttribute('Target',imagePath);rels.documentElement.append(rel);if(![...ct.documentElement.children].some(n=>n.getAttribute('Extension')===extension)){const n=ct.createElementNS(NR_CT,'Default');n.setAttribute('Extension',extension);n.setAttribute('ContentType','image/'+extension);ct.documentElement.append(n);}zip.file('word/'+imagePath,await photo.blob.arrayBuffer());const scale=Math.min((opts.width||3010000)/photo.width,(opts.height||1470000)/photo.height),cx=Math.round(photo.width*scale),cy=Math.round(photo.height*scale);const drawing=xmlDoc(`<w:drawing xmlns:w="${WORD_NS}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:r="${NR_OFFREL}"><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${id}" name="${key}${opts.extension?'':' evidence'}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${key}.${extension}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`).documentElement;const p=cell.getElementsByTagNameNS(WORD_NS,'p')[0];for(const c of [...p.children])if(c.localName!=='pPr')c.remove();const r=nrW(xml,'r');r.append(xml.importNode(drawing,true));p.append(r);}

function nrFilledData(){const profile=nrSyncProfile();if($('nrType').value==='WEEKLY-MONITORING')return {date:$('nrDate').value,site:$('nrSite').value,type:'WEEKLY-MONITORING',location:$('wmLocation').value.trim(),company:profile.company,branch:profile.branch,concern:$('wmConcern').value.trim(),details:$('wmDetails').value.trim(),finding:$('wmFinding').value.trim(),remarks:$('wmRemarks').value.trim(),recommendation:$('wmRecommendation').value.trim()};if($('nrType').value==='DAILY-REPORT')return {date:$('nrDate').value,site:$('nrSite').value,type:'DAILY-REPORT',equipmentCategory:$('ndEquipmentCategory').value,location:ndLocation,company:profile.company,branch:profile.branch,daily:$('ndTasks').value,issue:$('ndIssue').value,action:$('ndAction').value,status:$('ndStatus').value.trim(),recommendation:$('ndRecommendation').value,remarks:$('ndRemarks').value};return {date:$('nrDate').value,site:$('nrSite').value,type:$('nrType').value,equipmentCategory:$('nrEquipmentCategory').value,...nrActiveNaming(),company:profile.company,branch:profile.branch,subject:$('nrSubject').value.trim().toUpperCase(),causes:$('nrMode').value==='INSTALLATION'?'':$('nrCauses').value,action:$('nrAction').value,status:$('nrStatus').value.trim(),recommendation:$('nrRecommendation').value.trim(),remarks:$('nrRemarks').value.trim()};}

function nrEmptyFields(){const type=$('nrType').value;if(type==='DAILY-REPORT')return {issue:$('ndIssue'),status:$('ndStatus')};if(type==='TECHNICAL-REPORT')return {issue:$('nrSubject'),status:$('nrStatus')};return null;}

function nrUncheckEmptyForIssue(){const f=nrEmptyFields();if(!f||!f.issue.value.trim())return false;let changed=false;if($('nrEmptyReport').checked){$('nrEmptyReport').checked=false;changed=true;}if(f.status.value==='No Issue'){ndSetStatus(f.status,'');changed=true;}return changed;}

function nrSyncEmptyStatus(fromStatus=false){const f=nrEmptyFields();if(!f)return;const box=$('nrEmptyReport');if(fromStatus&&f.status.value)box.checked=false;nrUncheckEmptyForIssue();if(box.checked)ndSetStatus(f.status,'');}

function nrEmptyReportEnabled(){nrUncheckEmptyForIssue();const f=nrEmptyFields();if(!f)return false;if($('nrEmptyReport').checked){ndSetStatus(f.status,'');return true;}return false;}

function nrData(){const data=nrFilledData();if(!nrEmptyReportEnabled())return data;return {...data,emptyReport:true,mode:data.type==='TECHNICAL-REPORT'?(nrModeValid()?data.mode:'DAMAGED'):data.mode,equipmentCategory:'',daily:data.type==='DAILY-REPORT'?data.daily:'',issue:'',subject:'',causes:'',action:'',status:'No Issue',remarks:'',recommendation:''};}

async function nrBuildUnsignedZip(data,photos=nrPhotos){if(data.type==='DAILY-REPORT')return ndBuildZip(data);if(data.type==='TECHNICAL-REPORT'&&!['INSTALLATION','DAMAGED'].includes(data.mode))throw Error('Select any mode first.');if(!validDate(data.date))throw Error('Choose a valid Date of Service.');const zip=await JSZip.loadAsync(NEW_TECH_TEMPLATE,{base64:true}),xml=xmlDoc(await zip.file('word/document.xml').async('string')),rels=xmlDoc(await zip.file('word/_rels/document.xml.rels').async('string')),ct=xmlDoc(await zip.file('[Content_Types].xml').async('string'));const body=childNS(xml,WORD_NS,'body'),ps=[...body.children].filter(p=>p.localName==='p');const find=label=>ps.find(p=>nrWordText(p).trim().startsWith(label));const [y,m,d]=data.date.split('-');for(const [label,v] of [['Date of Service:',`${m}/${d}/${y}`],['Company:',data.company],['Branch:',data.branch],['Subject:',data.subject],['Location:',data.location],['Status:',data.status]])nrReplaceInline(xml,find(label),label,v);if(data.type==='TECHNICAL-REPORT'){if(data.hideMode){for(const p of ps)if(/^Mode\s*[:：]/i.test(nrWordText(p).trim()))p.remove();}else if(!data.emptyReport)upModeParagraph(xml,data.mode);}if(data.mode==='INSTALLATION'){const cause=find('Causes:'),action=find('Action Taken:');if(!cause||!action)throw Error('Technical Report template is missing its section labels.');let n=cause;while(n&&n!==action){const next=n.nextElementSibling;n.remove();n=next;}}else{nrList(xml,find('Causes:').nextElementSibling,data.causes);}const rec=find('Recommendation:'),recommendation=String(data.recommendation??'').trim(),remarks=String(data.remarks??'').trim();if(!recommendation)rec?.remove();else if(rec)nrReplaceInline(xml,rec,'Recommendation:',recommendation);nrList(xml,find('Action Taken:').nextElementSibling,data.action);if(remarks&&!data.emptyReport){const statusP=find('Status:'),p=statusP.cloneNode(true);for(const c of [...p.children])if(c.localName!=='pPr')c.remove();for(const attr of [...p.attributes])if(['paraId','textId'].includes(attr.localName))p.removeAttributeNode(attr);p.append(nrRun(xml,'Remarks: '+remarks.replace(/\s*\n\s*/g,' '),childNS(statusP,WORD_NS,'rPr')));const anchor=rec?.parentNode?rec:statusP;anchor.after(p);}if(data.emptyReport){for(const label of ['Causes:','Action Taken:']){const p=find(label)?.nextElementSibling;if(p?.localName==='p'&&!/^(?:Status|Recommendation|Action Taken):/i.test(nrWordText(p).trim()))for(const t of [...p.getElementsByTagNameNS(WORD_NS,'t')])t.textContent='';}}const table=[...body.children].find(p=>p.localName==='tbl'&&nrWordText(p)==='BEFOREAFTER');const row=table.getElementsByTagNameNS(WORD_NS,'tr')[1],cells=row.getElementsByTagNameNS(WORD_NS,'tc');await nrInsertPhoto(zip,xml,rels,ct,cells[0],photos.before,'before',101);await nrInsertPhoto(zip,xml,rels,ct,cells[1],photos.after,'after',102);const ser=new XMLSerializer();zip.file('word/document.xml',ser.serializeToString(xml));zip.file('word/_rels/document.xml.rels',ser.serializeToString(rels));zip.file('[Content_Types].xml',ser.serializeToString(ct));return zip;}

async function nrApplySavedSignature(zip,signature){if(!signature)return;
const xml=xmlDoc(await zip.file('word/document.xml').async('string')),rels=xmlDoc(await zip.file('word/_rels/document.xml.rels').async('string')),ct=xmlDoc(await zip.file('[Content_Types].xml').async('string'));
const norm=p=>nrWordText(p).replace(/\s+/g,' ').trim();const tables=[...xml.getElementsByTagNameNS(WORD_NS,'tbl')];const table=tables.find(t=>[...t.getElementsByTagNameNS(WORD_NS,'p')].some(p=>norm(p).toUpperCase()==='PREPARED BY:'));if(!table)throw Error('Prepared By section was not found.');const rows=[...table.children].filter(n=>n.localName==='tr');const headerIndex=rows.findIndex(r=>[...r.getElementsByTagNameNS(WORD_NS,'p')].some(p=>norm(p).toUpperCase()==='PREPARED BY:'));const header=rows[headerIndex],col=[...header.children].filter(n=>n.localName==='tc').findIndex(c=>norm(c).toUpperCase()==='PREPARED BY:');const cell=[...rows[headerIndex+1].children].filter(n=>n.localName==='tc')[col];const name=[...cell.children].find(p=>p.localName==='p'&&norm(p));if(!name)throw Error('Prepared By printed name was not found.');
const p=nrW(xml,'p'),pr=nrW(xml,'pPr'),spacing=nrW(xml,'spacing'),jc=nrW(xml,'jc'),keep=nrW(xml,'keepNext');spacing.setAttributeNS(WORD_NS,'w:before','0');spacing.setAttributeNS(WORD_NS,'w:after','0');spacing.setAttributeNS(WORD_NS,'w:line','240');spacing.setAttributeNS(WORD_NS,'w:lineRule','auto');jc.setAttributeNS(WORD_NS,'w:val','center');pr.append(keep,spacing,jc);p.append(pr);const temp=nrW(xml,'tc');temp.append(p);const ids=[...xml.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing','docPr')].map(n=>Number(n.getAttribute('id'))||0);await nrInsertPhoto(zip,xml,rels,ct,temp,signature,'signature',Math.max(102,...ids)+1,{extension:'png',width:1463040,height:304800});cell.insertBefore(p,name);
// Reuse the blank space above the name so the added image does not unnecessarily extend the page.
const height=header.getElementsByTagNameNS(WORD_NS,'trHeight')[0];if(height&&Number(height.getAttributeNS(WORD_NS,'val'))>340)height.setAttributeNS(WORD_NS,'w:val','340');const ser=new XMLSerializer();zip.file('word/document.xml',ser.serializeToString(xml));zip.file('word/_rels/document.xml.rels',ser.serializeToString(rels));zip.file('[Content_Types].xml',ser.serializeToString(ct));
}

async function nrBuild(data,photos=nrPhotos,naming=null,signature=$('sigInclude').checked?sigCurrent:null){const zip=await nrBuildUnsignedZip(data,data.emptyReport?{before:null,after:null}:photos);if(data.type==='TECHNICAL-REPORT'&&!data.emptyReport&&String(data.remarks??'').trim())await upFormatRemarksRecommendation(zip,{remarks:data.remarks},false);await nrApplySavedSignature(zip,signature);if(naming)await applyReportNamingToZip(zip,naming);if(data.equipmentCategory)await applyReportNamingToZip(zip,String(data.equipmentCategory),'TechAppEquipmentCategoryV1');const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3},mimeType:DOCX_MIME});return new File([blob],data.type==='DAILY-REPORT'?'Daily Report.docx':'Technical Report.docx',{type:DOCX_MIME});}

async function nrPreview(){if(nrDetailsBusy){nrMessage('AI draft is still generating. Review it before saving.',true);return;}if(sigBusy){nrMessage('Signature is still loading. Try again.',true);return;}if(nrWorking||busy||(!nrEmptyReportEnabled()&&(!nrRequireMode()||!nrRequireTechnicalNaming())))return;nrWorking=true;try{const f=await nrBuild(nrData());await showSavedPreview({name:f.name,handle:{getFile:async()=>f}},'0.7',true);}catch(e){nrMessage(e.message,true);}finally{nrWorking=false;}}

async function nrCreate(tech){
 if(sigBusy){nrMessage('Signature is still loading. Try again.',true);return;}
 if(nrFormBlocked()||nrDetailsBusy||(!nrEmptyReportEnabled()&&(!nrRequireMode()||!nrRequireLocation()||!nrRequireTechnicalNaming()||!nrRequireStatus())))return;
 if(nrSaveInProgress()){if(!sites.includes($('nrSite').value)||!validDate($('nrDate').value)){nrMessage('Select an available registered site and a valid date.',true);return;}nrRequestDeferredSubmit('report',tech);return;}
 window.taDraftFlush?.(true);const submittedForm=taCommandFormSnapshot(),submittedOwner=taOwner(),submittedToken=nrToken,previousBaseline=taCommandFormBaseline,data=nrData(),weekly=data.type==='WEEKLY-MONITORING',reportExt=weekly?'.xlsx':'.docx',alsoPdf=!weekly&&$('nrAlsoPdf').checked;let dir,w,name,committed=false,pdfName,pdfCommitted=false,pdfCreated=false,pdfError='',pdf,pdfJob=null;
 if(!navigator.onLine||window.techOfflineReadOnly?.()){await taQueueOfflineReport(data,alsoPdf);return;}
 nrWorking=true;setBusy(true);const controls=[...document.querySelectorAll('[data-page="new-report"] input,[data-page="new-report"] select,[data-page="new-report"] button,[data-page="new-report"] textarea')],disabled=controls.map(x=>x.disabled);controls.forEach(x=>x.disabled=true);
 try{
  if(!root||!sites.includes(data.site)||taDeleteJob?.site===data.site||!validDate(data.date))throw Error('Select an available registered site and a valid date.');
  const q={...data,createdFromTemplate:true};if(reportBase(q).length>225)throw Error('Shorten the filename details (maximum 225 characters).');
  window.techCloudPrime?.();presentPendingReport(pathFor(q),reportBase(q),[{ext:reportExt}],data.type,false);
  const photos={...nrPhotos},signature=$('sigInclude').checked?sigCurrent:null,storage=root;
  const build=()=>weekly?wmBuildWorkbook(data):(tech||data.type==='DAILY-REPORT')?nrBuild(data,photos,tech&&data.type==='TECHNICAL-REPORT'?q:null,signature):(async()=>{const d=await (await storage.getDirectoryHandle(data.site)).getDirectoryHandle('.fileorg-templates');return (await d.getFileHandle(data.type+reportExt)).getFile();})();
  controls.forEach((x,i)=>x.disabled=disabled[i]);nrBackgroundSave=true;if(submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm)taCommandBaseline();
  reportFilter='';resetReportFilters();showPage('saved');selectLibrarySite(data.site);cloudUi.message='Preparing your report…';paintCloudPending();buttons();
  await new Promise(resolve=>setTimeout(resolve,0));const f=await build();
  if(submittedOwner!==taOwner()||storage!==root)throw Error('Account changed before saving.');
  const wordJob=saveReportWithPending(pathFor(q),reportBase(q),[{ext:reportExt,blob:f}],data.type,true);
  if(alsoPdf)pdfJob=(async()=>{try{await wordJob;}catch(error){return {error};}await new Promise(resolve=>setTimeout(resolve,0));try{return {pdf:await convertWord(new File([f],reportBase(q)+'.docx',{type:DOCX_MIME}))};}catch(error){return {error};}})();
  const saved=await wordJob;dir=saved.dir;name=saved.names[0];pdfName=saved.base+'.pdf';committed=true;if(submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm)taCommandBaseline();
  if(alsoPdf){
   try{
    cloudUi.message='Word saved. Preparing PDF…';paintCloudPending();
    const converted=await pdfJob;if(converted.error)throw converted.error;pdf=converted.pdf;if(!(await isPDF(pdf)))throw Error('PDF generation failed.');
    // Never overwrite another PDF which appeared during conversion.
    for await(const [n] of dir.entries())if(n.toLowerCase()===pdfName.toLowerCase())throw Error('A PDF with this name already exists. Use Save as PDF from the Word action menu.');
    await savePdfWithPending(dir,pdfName,pdf,data.type);pdfCommitted=true;
   }catch(e){if(w)try{await w.abort()}catch{}w=null;if(pdfCreated&&!pdfCommitted)try{await dir.removeEntry(pdfName)}catch{pdfError=' Check the folder for an incomplete PDF.';}pdfError=e.message+pdfError;}
  }
  await refreshLibrary();
  if(pdfError)notice('Word report saved: '+name+'. PDF not saved: '+pdfError+' Retry using Word → three-dot menu → Save as PDF.','error');
  else if(alsoPdf)notice('Created '+name+' and '+pdfName+'. Both are in your report folder.','ok');
  else notice('Created '+name+(weekly?'. Download to edit in Excel.':'. Use the three-dot menu to edit it directly from Home.'),'ok');
 }catch(e){if(!committed&&submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm)taCommandFormBaseline=previousBaseline;if(e.reportCancelled){if(cloudUi.active&&!document.querySelector('[data-page="saved"]').hidden&&submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm)showPage('new-report');if(submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm)nrMessage('');return;}if(w)try{await w.abort()}catch{}if(dir&&name&&!committed)try{await dir.removeEntry(name)}catch{}if(submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm)nrMessage('');if(committed)notice('Saved '+name+(pdfCommitted?' and '+pdfName:'')+'. Library refresh failed: '+e.message,'error');else{if(cloudUi.active&&!document.querySelector('[data-page="saved"]').hidden&&submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm)showPage('new-report');notice('Could not confirm the previous report save. '+e.message,'error');}}
 finally{if(pdfJob)await pdfJob;if(!nrBackgroundSave)controls.forEach((x,i)=>x.disabled=disabled[i]);nrBackgroundSave=false;nrWorking=false;finishCloudPending();setBusy(false);redrawPending();}
}
