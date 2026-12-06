
(function(){
 const status=()=>document.getElementById('taOfflineShellState'),button=()=>document.getElementById('taPrepareOffline');
 const say=s=>{const el=status();if(el)el.textContent=s;};
 if(!('serviceWorker' in navigator)||!window.isSecureContext){say('Offline app cache unavailable in this browser');return;}
 let registration=null;
 async function ask(type){
  const worker=navigator.serviceWorker.controller||registration?.active;
  if(!worker)return false;
  return new Promise((resolve,reject)=>{const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();reject(Error('Offline cache check timed out'));},25000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data?.ready===true);};worker.postMessage({type},[ch.port2]);});
 }
 async function verify(){try{const ready=await ask('TA_SHELL_STATUS');say(ready?'Offline app cache ready · cached account required':'Offline app cache not ready · prepare while online');return ready;}catch(e){say('Offline app cache could not be verified · try Prepare offline');return false;}}
 async function start(){try{registration=await navigator.serviceWorker.register('/offline-worker.js',{scope:'/',updateViaCache:'none'});await verify();}catch(e){say('Offline cache setup failed · reconnect and retry');console.warn('Offline shell unavailable:',e.message);}}
 let automaticPreparation=null;
 async function prepareAutomatically(){
  if(automaticPreparation)return automaticPreparation;
  automaticPreparation=(async()=>{if(!navigator.onLine)return;try{if(!registration)await start();if(await verify())return;const ready=await ask('TA_PREPARE_OFFLINE');if(ready){say('Offline app cache ready · cached account required');try{await navigator.storage?.persist?.();}catch{}}}catch(e){console.warn('Automatic offline preparation deferred:',e.message);}})().finally(()=>{automaticPreparation=null;});
  return automaticPreparation;
 }
 navigator.serviceWorker.addEventListener('controllerchange',()=>{void verify().then(ready=>{if(!ready)void prepareAutomatically();});});
 window.addEventListener('online',()=>void prepareAutomatically());
 button()?.addEventListener('click',()=>void prepareAutomatically());
 void start().then(()=>prepareAutomatically());
})();
