async function checkLegacyDrive(force=false){
 if(!legacyConflict&&!force&&Date.now()-legacyCheckedAt<45000)return;
 const access=token,owner=account,rootId=folder;
 const sameAccount=()=>access===token&&owner===account&&rootId===folder;
 if(!legacyConflict){
  const id=await head();
  if(!sameAccount())throw Error('Google account changed.');
  if(id===driveBase){legacyCheckedAt=Date.now();return;}
  legacyConflict=true;
 }
 // A client-side mismatch may be transient. Only the server can confirm the original binding.
 // Never adopt a different Drive baseline or overwrite either library.
 try{await openDatabase();if(!sameAccount())throw Error('Google account changed.');legacyConflict=false;legacyCheckedAt=Date.now();}
 catch(e){if(!sameAccount())throw Error('Google account changed.');legacyConflict=true;databaseLabel('Drive verification required · writes paused');if(e.status===409||/older TechApp version/i.test(e.message))throw Error('Google Drive and the database have different verified revisions. Writes remain paused to protect existing reports. Close older TechApp sessions; if this persists, the libraries require safe reconciliation.');throw Error('Could not reverify Drive safely. Your report is not confirmed saved. Retry while connected. '+e.message);}
}
function updateAccount(){const ok=connected()&&!offlineAccess&&navigator.onLine!==false;el('taConnectionDot').classList.toggle('is-connected',ok);el('taConnectionDot').title=ok?'Drive and Gmail connected':'Google connection needs attention';el('taDriveState').textContent=ok?(state?'Document storage connected':'Opening shared library'):'Reconnect Google';el('taDriveState').dataset.connected=String(ok);el('taMailState').textContent=ok?'Connected to your account':'Reconnect Google';el('taMailState').dataset.connected=String(ok);el('renderConnect').hidden=ok;const offline=offlineReadable();el('taConnectionDot').title=offline?'Offline · cached reports':ok?'Online · cloud connected':'Reconnect Google';el('taDriveState').textContent=offline?'Offline · cached reports and queued new reports':el('taDriveState').textContent;}
function paintGoogleProfile(u){const email=typeof u.emailAddress==='string'?u.emailAddress:'',name=typeof u.displayName==='string'?u.displayName.trim():'';el('taAccountLabel').textContent='Profile';el('taAccountLabel').title=email||'Google account';el('taProfileName').textContent=name||'My profile';el('taProfileEmail').textContent=email||'Email not provided by Google';el('taProfileInitial').textContent=el('taProfileLargeInitial').textContent=((name||email).trim()[0]||'G').toUpperCase();let photo='';try{const url=new URL(u.photoLink);if(url.protocol==='https:'&&(url.hostname==='googleusercontent.com'||url.hostname.endsWith('.googleusercontent.com')))photo=url.href;}catch{}for(const id of ['taProfilePhoto','taProfileLargePhoto']){const img=el(id);img.hidden=true;img.removeAttribute('src');img.onload=()=>{img.hidden=false;};img.onerror=()=>{img.hidden=true;};if(photo)img.src=photo;}}
function unlock(u){signedIn=true;accountEmail=u.emailAddress||'Google account';paintGoogleProfile(u);document.querySelector('.layout').inert=false;document.body.classList.remove('ta-locked');el('techAccountMenu').open=false;updateAccount();}