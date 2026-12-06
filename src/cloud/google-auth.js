async function acceptSession(a,restoring=false){
 const restoreEpoch=restoring?epoch():null;
 const verifyRestoreEpoch=()=>{if(restoring&&epoch()!==restoreEpoch){const e=Error('Session changed in another tab.');e.superseded=true;throw e;}};
 const granted=new Set(Array.isArray(a.scopes)?a.scopes:String(a.scope||'').split(/\s+/));
 if(!granted.has(SCOPE)||!granted.has(MAIL))throw Error('Allow both Google Drive and Gmail permissions to continue.');
 const end=restoring?a.expires:Date.now()+Number(a.expires_in||3600)*1000;
 const access=restoring?a.token:a.access_token;
 if(!access||!Number.isFinite(end)||end<=Date.now()+60000)throw Error('Google authorization has expired. Continue with Google again.');
 const [u,roots]=await Promise.all([identity(access),discoverRoots(access)]),bound=localStorage.getItem('techapp.render.account');
 verifyRestoreEpoch();
 if((bound&&bound!==u.permissionId)||(restoring&&a.account!==u.permissionId))throw Error('This browser library is bound to another Google account. Use a separate browser profile.');
 if(!bound&&!await window.techConfirm({title:'Connect Google account?',message:'Connect this local library to '+(u.emailAddress||'this Google account')+'? Only app-authorized Drive files are accessible.',accept:'Connect account'}))throw Error('Connection cancelled.');
 if(end<=Date.now()+60000)throw Error('Google authorization has expired. Try again.');
 localStorage.setItem('techapp.render.account',u.permissionId);token=access;expires=end;scopes=granted;account=u.permissionId;accountEmail=u.emailAddress||'Google account';folder='';clearDatabase();enabled=true;offlineAccess=false;
 try{status('Opening your Supabase library and Google Drive…');await openCloud(roots);status('Preparing your workspace…');await restoreStorage();if(browserInitError)throw Error(browserInitError);shownHead=state.id;verifyRestoreEpoch();await saveSession();offlineAccess=false;await cacheSnapshot();if(restoring&&!connected())throw Error('Google authorization expired during restoration.');unlock(u);status('Supabase ready · '+state.rows.length+' entries');}catch(e){clearAuthMemory();if(!e.superseded&&(!restoring||!retryableAuthError(e)))clearSession();throw e;}
 
}
async function connect(){if(running||connecting){if(signedIn)profileMessage('A Google connection or sync is already in progress. Try again when it finishes.');return;}connecting=true;authButtons(true);profileMessage();try{status('Connecting Google Drive and Gmail…');const a=await auth(REQUIRED);await acceptSession(a);}catch(e){status(e.message);if(signedIn)profileMessage(e.message);}finally{connecting=false;authButtons(false);updateAccount();}}
async function restore(attempt=0){if(connecting||signedIn)return;stopRestoreTimer();connecting=true;authButtons(true);restoreScreen('loading');let a=null;try{
 a=await readSession();
 if(navigator.onLine===false){if(await openOffline(a))return;restoreScreen('retry','Offline session or cached library unavailable. Connect to Google to open TechApp.');return;}
 if(!a){if(await openOffline())return;restoreScreen('login');status(rememberedEmail()?'Continue with your last Google account.':'Select your authorized Google account.');return;}
 restoreScreen('loading','Restoring your Google session…');status('Restoring your Google session…');
 await acceptSession(a,true);restoreScreen('login');
 }catch(e){
 if(a&&retryableAuthError(e)&&validSession(a)&&((!a.epoch&&!epoch())||a.epoch===epoch())){
 clearAuthMemory();
 if(attempt<2&&navigator.onLine!==false){restoreScreen('loading','Connection interrupted. Retrying your secure session…');restoreTimer=setTimeout(()=>void restore(attempt+1),attempt===0?1200:3000);}
 else restoreScreen('retry','Could not reach Google or the database. Your valid session is retained. Try again when connected.');
 }else{if(!e.superseded)clearSession();restoreScreen('login');status('Session could not be restored. Continue with Google. '+e.message);}
 }finally{connecting=false;authButtons(false);updateAccount();}}
