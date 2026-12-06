for(const b of $('taWorkspace').querySelectorAll('[data-workspace]'))b.onclick=()=>{if(busy||!taOwner())return;if(b.dataset.workspace==='parking'){taWorkspaceParking();}else if(b.dataset.workspace==='warranty'){taWorkspaceWarranty();}else if(b.dataset.workspace==='trash'||b.dataset.workspace==='uploads')void taRecoveryOpen(b.dataset.workspace);else void taWorkspaceIncidents(b.dataset.workspace);};
$('taReviewOpen').onclick=taReviewOpen;$('editorReview').onclick=taEditorReviewOpen;$('taReviewClose').onclick=$('taReviewCancel').onclick=()=>$('taReviewDialog').close();$('taReviewDialog').addEventListener('close',()=>{taReviewRun=null;$('taReviewGemini').disabled=$('taReviewGroq').disabled=false;});$('taReviewGemini').onclick=()=>void taReviewGenerate('gemini');$('taReviewGroq').onclick=()=>void taReviewGenerate('groq');$('taReviewApply').onclick=taReviewApply;
window.taDraftFlush=taDraftFlush;window.taDraftBaseline=taDraftBaseline;window.taDraftClear=taDraftClear;
$('taWorkspaceSite').addEventListener('change',taFolderNoticePaint);
new MutationObserver(()=>{if(taFolderNoticeAccount())taFolderNoticeObserve();else taFolderNoticePaint();}).observe(document.body,{attributes:true,attributeFilter:['class']});
window.addEventListener('online',()=>{void taFolderNoticeCheckPending();});

