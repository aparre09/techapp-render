'use strict';
// Real PDF.js + JSZip import fixture; no cloud access or personal data.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'../public');
const lib=path.resolve(__dirname,'../node_modules/pdfjs-dist');
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json'})[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
});
function fixture(scan=false,legacy=false){
 const stream=(s,dict='')=>'<< '+dict+' /Length '+Buffer.byteLength(s)+' >>\nstream\n'+s+'\nendstream';
 const text=[
 ['Date of Service: 04/15/2026',720],['Subject: UPS REPLACEMENT',690],['Location: T2 RENT A CAR ENTRANCE',660],['Mode: Installation',630],['Action Taken: Installed UPS',600],['Status: Resolved',570]
 ].map(([v,y])=>'BT /F1 12 Tf 45 '+y+' Td ('+v+') Tj ET').join('\n');
 const paint=(name,x,y,w,h)=>'q '+w+' 0 0 '+h+' '+x+' '+y+' cm /'+name+' Do Q';
 const legacyText=[['Date of Service: September 26, 2026',690],['Subject: DEVICE TEST',665],['Location: T2 RENT A CAR ENTRANCE',640],['Problem / Findings',610],['Reader not responding',590],['Troubleshooting / Testing Conducted',565],['Cable inspection OK',545],['Assessment',520],['Fault remains',500],['Recommendation',475],['Replace reader',455],['OLD COM',158],['New ready made COM',158]].map(([v,y],i)=>'BT /F1 12 Tf '+(i===13?315:110)+' '+y+' Td ('+v+') Tj ET').join('\n');
 const content=legacy?legacyText+'\n'+paint('Scan',40,740,150,50)+'\n'+paint('Scan',105,8,370,70)+'\n'+paint('Photo1',100,95,190,250)+'\n'+paint('Photo2',310,95,190,250):scan?paint('Scan',0,0,600,800)+'\n'+paint('Photo1',45,300,150,100):text+'\nBT /F1 12 Tf 45 450 Td (Before) Tj ET\nBT /F1 12 Tf 300 450 Td (After) Tj ET\n'+paint('Photo1',45,330,150,100)+'\n'+paint('Photo2',300,330,150,100);
 const img=(rgb)=>stream(rgb.repeat(16)+'>','/Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode');
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> /XObject << /Photo1 6 0 R /Photo2 7 0 R /Scan 8 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',stream(content),img('ff0000'),img('00ff00'),img('cccccc')];
 let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
 const xref=Buffer.byteLength(pdf);pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(pdf).toString('base64');
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true});
 try{
  for(const [name,opts] of [['Desktop',{viewport:{width:1366,height:768}}],['Android emulation',devices['Pixel 7']]]){
   const context=await browser.newContext({...opts,serviceWorkers:'block'});
   try{
    await context.route('**/*',async route=>{
     const url=route.request().url(),prefix='https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/';
     if(url.startsWith(origin+'/'))return route.continue();
     if(url.startsWith(prefix)){
      const file=path.resolve(lib,url.slice(prefix.length).split('?')[0]);if(!file.startsWith(lib+path.sep)||!fs.existsSync(file))return route.abort();
      return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'application/javascript':file.endsWith('.wasm')?'application/wasm':'application/octet-stream',headers:{'Access-Control-Allow-Origin':'*'}});
     }
     return route.abort();
    });
    const page=await context.newPage();
    await page.goto(origin+'/',{waitUntil:'load',timeout:30000});
    const result=await page.evaluate(async ({pdf,scan,legacy})=>{
     const file=(base64,name)=>new File([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],name,{type:'application/pdf'});
     const f=file(pdf,'MCIA-fixture.pdf'),converted=await pdfWordBuild(f,{reportUpload:true}),word=new File([converted.blob],'MCIA-fixture.docx',{type:DOCX_MIME});
     const pictures=async file=>{const z=await JSZip.loadAsync(await file.arrayBuffer()),x=xmlDoc(await z.file('word/document.xml').async('string'));return upEmbeddedPictures(z,x);};
     const before=await pictures(word);
     sites=['MCIA'];sitePresets.set('MCIA',{locations:['T2 RENT A CAR ENTRANCE']});
     const q={wordFile:word,pdfFile:f,type:'TECHNICAL-REPORT',site:'MCIA',text:'',date:''};
     await upInit(q,'TECHNICAL-REPORT');
     const old=upRememberedSignature;let transformed;try{upRememberedSignature=async()=>null;transformed=await upBuildStandardWord(q,word,upValues(q),q.up);}finally{upRememberedSignature=old;}
     const after=await pictures(transformed),parsed=await upReadWord(transformed);
     const flattened=await pdfWordBuild(file(scan,'scan.pdf'),{reportUpload:true}),flattenedFile=new File([flattened.blob],'scan.docx',{type:DOCX_MIME}),scanPics=await pictures(flattenedFile);
     const legacyConverted=await pdfWordBuild(file(legacy,'legacy.pdf'),{reportUpload:true}),legacyWord=new File([legacyConverted.blob],'legacy.docx',{type:DOCX_MIME}),legacyPictures=await pictures(legacyWord),legacyParsed=await upReadWord(legacyWord);
     return {legacyCount:legacyPictures.length,legacyCategories:legacyPictures.map(x=>x.category),legacyFields:legacyParsed.values,date:q.date,location:q.location,subject:q.subject,mode:q.mode,before:before.map(x=>x.category),after:after.length,wordDate:parsed.values.date,wordSubject:parsed.values.subject,scanPics:scanPics.length,scanSkipped:flattened.skippedPageImages};
    },{pdf:fixture(),scan:fixture(true),legacy:fixture(false,true)});
    assert.equal(result.date,'2026-04-15');assert.equal(result.location,'T2 RENT A CAR ENTRANCE');assert.equal(result.subject,'UPS REPLACEMENT');assert.equal(result.mode,'INSTALLATION');
    assert.deepEqual(result.before,['before','after']);assert.equal(result.after,2);assert.equal(result.wordDate,'04/15/2026');assert.equal(result.wordSubject,'UPS REPLACEMENT');assert.equal(result.scanPics,1);assert.equal(result.scanSkipped,1);
    assert.equal(result.legacyCount,2);assert.deepEqual(result.legacyCategories,['','']);assert.equal(result.legacyFields.date,'09/26/2026');assert.equal(result.legacyFields.causes,'Reader not responding');assert.equal(result.legacyFields.action,'Cable inspection OK');assert.equal(result.legacyFields.remarks,'Fault remains');assert.equal(result.legacyFields.recommendation,'Replace reader');
    console.log('PASS: '+name+' actual PDF import, date, registered location, before/after photos, Word transformation and full-page image exclusion.');
   }finally{await context.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
