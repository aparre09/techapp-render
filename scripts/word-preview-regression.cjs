'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/cloud/google-api.js','utf8');
const helper=source.slice(source.indexOf(' // Preview-only conversion:'));
async function run(mode){
 const calls=[],word=new File(['ORIGINAL WORD BYTES'],'sample.docx'),original=await word.text();
 const context={window:{},signedIn:true,connected:()=>true,offlineAccess:false,navigator:{onLine:mode!=='offline'},account:'owner',token:'token',crypto:require('node:crypto').webcrypto,Blob,File,console:{warn(){}},UP:'https://upload.example',DRIVE:'https://drive.example',query:(url,p)=>url+'?'+new URLSearchParams(p),json:async(url,options,access)=>{calls.push(['create',url,access]);assert.equal(access,'token');assert.equal(options.method,'POST');assert.ok((await options.body.text()).includes(original));assert.ok((await options.body.text()).includes('application/vnd.google-apps.document'));return {id:'temporary_only',mimeType:'application/vnd.google-apps.document'};},api:async(url,options,access)=>{calls.push([options.method||'export',url,access]);assert.equal(access,'token');if(options.method==='DELETE'){assert.ok(url.endsWith('/temporary_only'));if(mode==='cleanup')throw Error('network');return {};}if(mode==='export-error')throw Error('network');return {blob:async()=>new Blob(['%PDF-1.4 fake test'],{type:'application/pdf'})};},list:async()=>[]};
 vm.runInNewContext(helper,context);
 if(mode==='offline'){await assert.rejects(context.window.techDriveWordPreview(word),/Connect Google/);assert.equal(calls.length,0);return;}
 if(mode==='export-error')await assert.rejects(context.window.techDriveWordPreview(word),/could not be created/);
 else{const result=await context.window.techDriveWordPreview(word);assert.equal(result.file.name,'sample.pdf');assert.ok((await result.file.text()).startsWith('%PDF-'));assert.equal(Boolean(result.warning),mode==='cleanup');}
 assert.deepEqual(calls.map(c=>c[0]),['create','export','DELETE']);assert.equal(await word.text(),original);
}
(async()=>{for(const mode of ['success','export-error','cleanup','offline'])await run(mode);console.log('Word preview: original bytes, temporary cleanup, export failure and offline guard verified.');})().catch(e=>{console.error(e);process.exitCode=1;});
