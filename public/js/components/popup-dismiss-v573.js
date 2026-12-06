
(function(){
 const editable=new Set(['gmailDialog','siteProfileDialog','taCardDetailsDialog','sitePictureDialog','sigMaker','pictureDialog','presetDialog','ntPremadeDialog','ndPresetDialog','ndAISetupDialog']);
 const changed=new WeakSet(),waiting=new WeakSet();
 const menuIds=['techAccountMenu','taTrashMenu','taAnalyticsMenu'];
 let press=null;
 const isDialog=d=>d instanceof HTMLDialogElement&&d.open;
 const outside=(d,e)=>{if(e.target!==d)return false;const b=d.getBoundingClientRect();return e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom;};
 const isBusy=d=>({
  gmailDialog:()=>gmailSending,siteProfileDialog:()=>profileSaving,taCardDetailsDialog:()=>taCardSaving,sitePictureDialog:()=>sitePhotoWorking,
  sigMaker:()=>sigMaking,presetDialog:()=>presetSaving,ntPremadeDialog:()=>ntModalBusy,
  ndPresetDialog:()=>ndPresetWorking,ndAISetupDialog:()=>ndAISetupWorking,
  wordEditor:()=>editorWorking,ndImportDialog:()=>ndImportSaving,deleteSiteDialog:()=>deleteSiteWorking,
  shareReportDialog:()=>shareReportSending,taWorkspaceDialog:()=>busy,reportDialog:()=>cloudBrowseBlocked(),
  pictureDialog:()=>busy
 }[d.id]?.()||false);
 const dirty=d=>{
  if(d.id==='sigMaker')return sigStrokes.length>0||changed.has(d);
  if(d.id==='pictureDialog')return !!(pictureEdit&&(pictureEdit.angle||pictureEdit.limit))||changed.has(d);
  if(d.id==='sitePictureDialog')return changed.has(d)||!!(sitePhotoTarget&&(sitePhotoDraft?.blob||null)!==(sitePhotoTarget.file?.blob||null));
  return changed.has(d);
 };
 function cancel(d){if(!d.open)return;const ev=new Event('cancel',{cancelable:true});if(d.dispatchEvent(ev)&&d.open)d.close();}
 async function dismiss(d){
  if(!isDialog(d)||waiting.has(d))return;
  // Dismiss the floating menu before its parent dialog.
  if(actionAnchor?.closest('dialog')===d){closeActionMenu(true);return;}
  if(d.id==='reportDialog'&&window.taDismissFolderSuggestions?.())return;
  if(d.id==='taWorkspaceDialog'&&d.dataset.view==='parking'&&window.taDismissParkingSuggestions?.())return;
  const menu=menuIds.map(id=>document.getElementById(id)).find(m=>m?.open&&d.contains(m));if(menu){menu.open=false;return;}
  if(isBusy(d))return;
  if(editable.has(d.id)&&dirty(d)){
   waiting.add(d);
   let ok=false;try{ok=await techConfirm({title:'Discard unsaved changes?',message:'Close this popup without saving your changes?',accept:'Discard changes',tone:'warning'});}finally{waiting.delete(d);}
   if(!ok||!isDialog(d)||isBusy(d))return;
   changed.delete(d);
  }
  // Existing cancel handlers perform cleanup, refuse dismissal during saving, and resolve confirmations as false.
  cancel(d);
 }
 const mark=e=>{if(!e.isTrusted)return;const el=e.target,d=el.closest?.('dialog');if(!d||!editable.has(d.id)||!el.matches('input,textarea,select')||el.matches('input[type=search],#ndPresetSearch,#ntSearch'))return;changed.add(d);};
 document.addEventListener('input',mark,true);document.addEventListener('change',mark,true);
 document.addEventListener('close',e=>{if(e.target instanceof HTMLDialogElement){changed.delete(e.target);if(press?.dialog===e.target)press=null;}},true);
 document.addEventListener('pointerdown',e=>{
  press=null;const d=e.target;
  if(!e.isPrimary||e.button!==0||!isDialog(d)||!outside(d,e))return;
  press={dialog:d,id:e.pointerId,x:e.clientX,y:e.clientY,up:false};
 },true);
 document.addEventListener('pointerup',e=>{
  if(!press||press.id!==e.pointerId)return;
  const d=press.dialog;
  if(!isDialog(d)||!outside(d,e)||Math.hypot(e.clientX-press.x,e.clientY-press.y)>12){press=null;return;}
  press.up=true;
 },true);
 document.addEventListener('pointercancel',()=>{press=null;},true);
 document.addEventListener('click',e=>{
  const p=press;press=null;
  if(p?.up&&isDialog(p.dialog)&&outside(p.dialog,e)){
   e.preventDefault();e.stopImmediatePropagation();void dismiss(p.dialog);return;
  }
  // Close only true popup menus, not ordinary expandable settings/sections.
  for(const id of menuIds){const m=document.getElementById(id);if(m?.open&&!m.contains(e.target))m.open=false;}
 },true);
})();
