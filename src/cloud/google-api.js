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