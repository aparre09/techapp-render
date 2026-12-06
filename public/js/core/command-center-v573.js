
document.getElementById('taHomeCreate').onclick=()=>{if(nrFormBlocked()||!taOwner())return;const page=document.querySelector('[data-page="new-report"]');if(!page.hidden){page.scrollTo({top:0,behavior:'instant'});$('nrSite').focus({preventScroll:true});return;}if(taCommandResume()){showPage('new-report');taHomeCommandControls();return;}nrOpen();};
document.getElementById('taHomeUpload').onclick=()=>{if(!busy&&root&&taOwner())showPage('import');};
for(const b of document.querySelectorAll('#taHomeCommand [data-home-workspace]'))b.onclick=()=>{
 if(busy||!taOwner())return;
 const site=taCommandSite();taSyncWorkspaceSites(true);if(sites.includes(site)){$('taWorkspaceSite').value=site;taFolderNoticePaint();}
 const target=document.querySelector('#taWorkspace [data-workspace="'+b.dataset.homeWorkspace+'"]');
 target?.click();
};
taHomeCommandControls();
