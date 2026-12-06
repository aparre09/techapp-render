async function commitInitialDrive(parent,rows,settings,verifiedAt=0){assertCloud();const recheckFolder=!folder||Date.now()-folderCheckedAt>60000;const fresh=verifiedAt>0&&Date.now()-verifiedAt<FRESH_HEAD_MS&&!recheckFolder;const [,currentHead]=await Promise.all([recheckFolder?ensureFolder():Promise.resolve(folder),fresh?Promise.resolve(parent):head()]);if(currentHead!==parent)throw Error('Another device saved changes. Reopen and retry.');invalidatePrime();const id=await createObject(manifestTag,'TechApp library commit.json',new Blob([JSON.stringify({schema:1,rows,settings})],{type:'application/json'}),JSON.stringify({parent}));for(let i=0;i<5;i++){const current=await head();if(current===id){state={schema:1,id,rows,settings};lastRead=Date.now();return;}if(current!==parent)break;await new Promise(r=>setTimeout(r,300*(i+1)));}throw Error('New revision could not be verified. Reopen before retrying; originals retained.');}
async function commit(parent,rows,settings){
 assertCloud();await checkLegacyDrive();
 const next=crypto.randomUUID(),request={action:'commit',parent,next,rows,settings};let data;
 try{data=await databaseCall(request);}catch(e){if(!e.network)throw e;data=await databaseCall(request);}
 const confirmed=verifiedDbState(data.state);if(confirmed.id!==next)throw Error('Database commit not confirmed. Reopen before retrying.');
 state=confirmed;lastRead=Date.now();await cacheSnapshot();databaseLabel('Primary database connected · '+state.rows.length+' records');
}
async function uploadPrimary(r){const {blob,inline:oldInline,...meta}=r;if(r.kind==='directory')return meta;if(!(blob instanceof Blob)||blob.size>MAX)throw Error('Missing or oversized file: '+r.path);const hash=await sha(blob);let cloudId,inline;
 if(/^\.fileorg-[^/]+\.json$/i.test(r.name)&&blob.size<=262144&&dbSession){const bytes=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));inline=btoa(raw);cloudId='db_'+crypto.randomUUID();}
 else cloudId=await createObject(blobTag,r.name,blob,JSON.stringify({path:r.path,hash}));
 rememberBlob(cloudId+'|'+hash+'|'+blob.size+'|'+(blob.type||''),blob);await offlinePut(account,'blob:'+cloudId+'|'+hash+'|'+blob.size+'|'+(blob.type||''),blob);return {...meta,cloudId,hash,size:blob.size,type:blob.type,...(inline!==undefined?{inline}:{})};
}
function enqueue(fn){const job=serial.then(fn);serial=job.catch(()=>{});return job;}
async function refreshHead(force=false,allowCache=false){
 assertCloud();await checkLegacyDrive();
 if((allowCache&&Date.now()-lastRead<10000)||(!force&&Date.now()-lastRead<2500))return;
 const data=await databaseCall({action:'read',known:state?.id||''});
 if(data.state)state=verifiedDbState(data.state);
 else if(data.id!==state?.id)throw Error('Database revision not confirmed.');
 lastRead=Date.now();await cacheSnapshot();
}
function request(fn){const r={};queueMicrotask(async()=>{try{r.result=await fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();}});return r;}
function makeStore(map,write){
 const all=()=>[...map.values()],check=()=>{if(!write)throw Error('Read-only cloud transaction');};
 const index=new Map();if(!write)for(const r of map.values()){if(!index.has(r.parent))index.set(r.parent,[]);index.get(r.parent).push(r);}
 const children=p=>write?all().filter(r=>r.parent===p):(index.get(p)||[]);
 return {get:k=>request(async()=>{const r=map.get(k);return r?.kind==='file'&&!(r.blob instanceof Blob)?{...r,blob:await fetchBlob(r)}:r;}),
 getMeta:k=>request(()=>map.get(k)),getAll:()=>request(()=>all()),getAllKeys:range=>request(()=>[...map.keys()].filter(k=>!range||range.includes(k)).sort()),
 put:r=>request(()=>{check();map.set(r.path,r);return r.path;}),add:r=>request(()=>{check();if(map.has(r.path))throw Error('Entry already exists');map.set(r.path,r);return r.path;}),delete:k=>request(()=>{check();map.delete(k);}),
 index:n=>{if(n!=='parent')throw Error('Unknown index');return {getAll:p=>request(()=>children(p)),count:p=>request(()=>children(p).length)};}};
}