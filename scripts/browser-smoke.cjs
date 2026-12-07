'use strict';
// Optional browser smoke test. No Google sign-in, personal data, or cloud writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,devices}=require('playwright');
const publicRoot=path.resolve(__dirname,'../public');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(publicRoot,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(publicRoot+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true});
  try {
    for(const [name,opts] of [['Desktop',{viewport:{width:1366,height:768}}],['Android emulation',devices['Pixel 7']]]){
      const context=await browser.newContext(opts);
      try {
        await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
        const page=await context.newPage();const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(origin+'/',{waitUntil:'load',timeout:30000});
        await page.waitForFunction(()=>document.body.dataset.taAuthView==='login'&&!document.getElementById('taSignIn').disabled,{},{timeout:20000});
        const result=await page.evaluate(()=>({
          locked:document.body.classList.contains('ta-locked')&&document.querySelector('.layout').inert,
          version:document.querySelector('.techapp-version').textContent,loginVersion:document.getElementById('taLoginRelease').textContent,
          css:[...document.querySelectorAll('link[rel="stylesheet"]')].every(l=>!!l.sheet),
          report:typeof nrCreate,cloud:typeof window.techCloudTransaction,warranty:typeof taWorkspaceWarranty,
          name:reportBase({type:'PMS',site:'MCIA',date:'2026-12-07'}),
          search:ntSubjectScore('scanner not working','scanner working')
        }));
        assert.equal(result.locked,true);assert.equal(result.version,'v5.95');assert.equal(result.loginVersion,result.version);assert.equal(result.css,true);
        assert.equal(result.report,'function');assert.equal(result.cloud,'function');assert.equal(result.warranty,'function');
        assert.equal(result.name,'TR-2026-12-07-MCIA-PMS');assert.equal(result.search,0);
        await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:30000});
        await page.waitForFunction(async()=>{
          const worker=navigator.serviceWorker.controller;
          if(!worker)return false;
          return await new Promise(resolve=>{const c=new MessageChannel();const timer=setTimeout(()=>resolve(false),1500);c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data?.ready===true);};worker.postMessage({type:'TA_SHELL_STATUS'},[c.port2]);});
        },{},{timeout:30000});
        await context.setOffline(true);
        await page.reload({waitUntil:'load',timeout:30000});
        await page.waitForFunction(()=>document.body.dataset.taAuthView==='retry',{},{timeout:15000});
        assert.equal(await page.evaluate(()=>document.body.classList.contains('ta-locked')&&document.querySelector('.layout').inert),true);
        assert.equal(await page.evaluate(()=>[...document.querySelectorAll('link[rel="stylesheet"]')].every(l=>!!l.sheet)),true);
        assert.deepEqual(errors,[],name+' JavaScript exceptions');
        console.log('PASS: '+name+' signed-out load, CSS, report functions, offline cache and offline login protection.');
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
