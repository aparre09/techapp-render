async function api(url,opts={},access=token){
 if(!access)throw Error('Connect Google Drive first.');
 const readOnly=['GET','HEAD'].includes(String(opts.method||'GET').toUpperCase());
 for(let attempt=0;attempt<(readOnly?2:1);attempt++){
  const abort=new AbortController(),t=setTimeout(()=>abort.abort(),45000);
  try{
   const r=await fetch(url,{cache:'no-store',...opts,signal:abort.signal,headers:{Authorization:'Bearer '+access,...opts.headers}});
   if(!r.ok){
    if(r.status===401&&access===token){loseConnection();status('Google authorization expired or was revoked. Reconnect Google.');}
    const msg=await r.text(),err=Error('Google API '+r.status+': '+msg.slice(0,250));err.status=r.status;throw err;
   }
   return r;
  }catch(e){
   if(e instanceof TypeError||e.name==='AbortError'||e.name==='TimeoutError')e.network=true;
   if(!(readOnly&&attempt===0&&(!token||token===access)&&(e.network||e.status===408||e.status>=500)))throw e;
  }finally{clearTimeout(t);}
  await new Promise(resolve=>setTimeout(resolve,800));
  if(token&&token!==access)throw Error('Google account changed. Reopen and retry.');
 }
}
const json=async(...args)=>(await api(...args)).json();
function query(base,params){return base+'?'+new URLSearchParams(params);}
async function list(q,fields,access=token){let out=[],pageToken;do{const r=await json(query(DRIVE+'/files',{q,fields:'nextPageToken,incompleteSearch,files('+fields+')',spaces:'drive',corpora:'user',pageSize:'1000',...(pageToken?{pageToken}:{})}),{},access);if(r.incompleteSearch)throw Error('Google Drive returned an incomplete file list. Retry.');out.push(...(r.files||[]));pageToken=r.nextPageToken;}while(pageToken);return out;}
async function identity(access){const r=await json(query(DRIVE+'/about',{fields:'user(permissionId,emailAddress,displayName,photoLink)'}),{},access);if(!r.user?.permissionId)throw Error('Could not verify Drive account.');return r.user;}
 // Preview-only conversion: create and delete only a temporary private Google Docs copy.
 window.techDriveWordPreviewAvailable=()=>signedIn&&connected()&&!offlineAccess&&navigator.onLine!==false&&!!account;
 window.techDriveWordPreview=async function(f){
  if(!window.techDriveWordPreviewAvailable())throw Error('Connect Google and go online to use PDF layout.');
  if(!(f instanceof Blob)||!f.size||f.size>18*1024*1024||!(/\.docx$/i.test(f.name||'')))throw Error('PDF layout supports DOCX files up to 18 MB.');
  const owner=account,access=token,nonce=crypto.randomUUID(),name='TechApp temporary preview '+nonce,boundary='techapp_'+nonce;
  const check=()=>{if(owner!==account||token!==access)throw Error('Google account changed. Reopen the preview.');};
  const meta={name,mimeType:'application/vnd.google-apps.document',appProperties:{techappPreview:nonce}};
  const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n',f,'\r\n--'+boundary+'--\r\n']);
  let id='',pdf=null,error=null,cleanupFailed=false;
  try{
   check();
   const created=await json(query(UP+'/files',{uploadType:'multipart',fields:'id,mimeType'}),{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body},access);
   if(typeof created.id==='string'&&/^[A-Za-z0-9_-]+$/.test(created.id))id=created.id;
   if(!id||created.mimeType!==meta.mimeType)throw Error('Google could not convert this Word document.');
   check();
   const response=await api(query(DRIVE+'/files/'+encodeURIComponent(id)+'/export',{mimeType:'application/pdf'}),{},access);
   pdf=await response.blob();check();
   if(!pdf.size||!(await pdf.slice(0,1024).text()).includes('%PDF-'))throw Error('Google did not return a valid PDF.');
  }catch(e){error=e;}
  finally{
   try{
    const ids=id?[id]:(await list("trashed = false and appProperties has { key='techappPreview' and value='"+nonce+"' }",'id,name,appProperties',access)).filter(x=>x.name===name&&x.appProperties?.techappPreview===nonce).map(x=>x.id);
    for(const temp of ids){if(!/^[A-Za-z0-9_-]+$/.test(temp))throw Error('Invalid temporary file ID.');try{await api(DRIVE+'/files/'+encodeURIComponent(temp),{method:'DELETE'},access);}catch(e){if(e.status!==404)throw e;}}
   }catch(e){cleanupFailed=true;console.warn('TechApp temporary preview cleanup failed');}
  }
  check();
  if(error)throw Error('Google PDF layout could not be created.'+(cleanupFailed?' Check your Drive for "'+name+'" and remove the temporary copy.':''));
  return {file:new File([pdf],f.name.replace(/\.docx$/i,'.pdf'),{type:'application/pdf'}),warning:cleanupFailed?'Temporary copy cleanup failed; remove "'+name+'" from your Drive.':''};
 };
