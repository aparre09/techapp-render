/* TechApp v2.82: Supabase primary metadata; Google Drive document storage. */
(() => {
'use strict';
const DRIVE='https://www.googleapis.com/drive/v3', UP='https://www.googleapis.com/upload/drive/v3', SCOPE='https://www.googleapis.com/auth/drive.file', MAIL='https://www.googleapis.com/auth/gmail.send';
const clientId=()=>window.TECHAPP_CONFIG?.googleClientId||'';
const SESSION_KEY='techapp.render.session.v227', REQUIRED=SCOPE+' '+MAIL;
let token='', expires=0, scopes=new Set(), account='', folder='', running=false, pendingAuth=false, enabled=false, redraw=false;
const memo=new Map(), pathMemo=new Map(), encoder=new TextEncoder(), MAX=18*1024*1024;
const el=id=>document.getElementById(id), status=s=>{el('renderCloudStatus').textContent=s;el('renderCloudStatus').dataset.state=/paused:|error|conflict|expired|failed|reconnect|unavailable|skipped|could not/i.test(s)?'error':/^Drive up to date|^Drive checked/.test(s)?'ok':'working';if(document.body.classList.contains('ta-locked'))el('taLoginStatus').textContent=s;};
let signedIn=false, connecting=false, accountEmail='', offlineAccess=false, offlineUntil=0, offlineEpoch='';
const OFFLINE_TTL=7*24*60*60*1000;
function offlineLeaseValid(){return !!account&&offlineEpoch===epoch()&&!!offlineEpoch&&localStorage.getItem('techapp.render.account')===account&&Date.now()<offlineUntil;}
function offlineReadable(){return enabled&&!!state&&offlineLeaseValid()&&(offlineAccess||navigator.onLine===false);}
function assertReadable(){if(!offlineReadable())assertCloud();}
window.techOfflineReadOnly=()=>offlineReadable();