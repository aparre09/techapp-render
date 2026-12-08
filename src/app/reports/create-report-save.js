// Create Report saves directly; it never touches the upload review queue.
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
  if(!await taConfirmPendingTechnicalDuplicate(q,null,()=>submittedOwner===taOwner()&&submittedToken===nrToken&&taCommandFormSnapshot()===submittedForm))return;
  window.techCloudPrime?.();presentPendingReport(pathFor(q),reportBase(q),[{ext:reportExt}],data.type,false);
  const photos=nrPhotoSnapshot(),signature=$('sigInclude').checked?sigCurrent:null,storage=root;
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
