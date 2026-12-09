'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('public/js/workspace/recovery-v573.js','utf8');
const start=source.indexOf('function taRecoveryWarrantyTechnical('),end=source.indexOf('async function taArchiveStage(');
assert(start>=0&&end>start);
const ctx=vm.createContext({Blob,Date,TA_WARRANTY_FILE:'.fileorg-warranty.json',browserPath:(p,n)=>p+'/'+n,stem:n=>n.replace(/\.[^.]+$/,''),idbResult:r=>Promise.resolve(r),browserEntryId:()=> 'new-warranty-file',taWarrantyReadRecord:async r=>r?JSON.parse(await r.blob.text()):{rows:[],rejected:[]},taWarrantySourceMatches:(a,b)=>!!a&&!!b&&(a.fileId&&b.fileId?a.fileId===b.fileId:a.path===b.path)});
vm.runInContext(source.slice(start,end),ctx);
const site='SITE',folder=site+'/TECHNICAL-REPORT/2026/12',wp=site+'/.fileorg-warranty.json';
function file(name,id){return {kind:'file',name,id,path:folder+'/'+name,parent:folder};}
const word=file('INSTALL.docx','w'),pdf=file('INSTALL.pdf','p'),trouble=file('TROUBLE.docx','t'),unrelated=file('OTHER.docx','o');
const row={id:'warranty-1',start:'2026-01-01',expiry:'2027-01-01',source:{fileId:'w',path:word.path,name:word.name}};
const separate={id:'warranty-2',source:{fileId:'o',path:unrelated.path,name:unrelated.name}};
function fixture(){const map=new Map([[site,{id:'site1',kind:'directory',path:site}],[wp,{id:'wf',path:wp,kind:'file',modified:1,blob:new Blob([JSON.stringify({schema:1,rows:[row,separate],rejected:[]})])}],...[word,pdf,trouble,unrelated].map(x=>[x.path,x])]);return {map,store:{get:k=>map.get(k),getMeta:k=>map.get(k),getAll:()=>[...map.values()],put:r=>map.set(r.path,r)}};}
const rec=f=>({kind:'trash',site,name:f.name,path:f.path,refId:f.id});
const rows=async f=>JSON.parse(await f.map.get(wp).blob.text()).rows;
(async()=>{
 let f=fixture(),p=rec(pdf);await ctx.taRecoveryWarrantyStage(f.store,[p]);assert.equal((await rows(f)).length,2);assert(!p.warrantyRecovery);
 let t=rec(trouble);await ctx.taRecoveryWarrantyStage(f.store,[t]);assert.equal((await rows(f)).length,2);
 let w=rec(word);p=rec(pdf);await ctx.taRecoveryWarrantyStage(f.store,[w,p]);assert.deepEqual((await rows(f)).map(x=>x.id),['warranty-2']);assert(w.warrantyRecovery&&p.warrantyRecovery);
 f.map.delete(word.path);f.map.delete(pdf.path);const restoredPdf=file('INSTALL.pdf','p2');f.map.set(restoredPdf.path,restoredPdf);await ctx.taRecoveryWarrantyRestore(f.store,p,restoredPdf);assert.equal((await rows(f)).find(x=>x.id===row.id).source.fileId,'p2');
 const restoredWord=file('INSTALL.docx','w2');f.map.set(restoredWord.path,restoredWord);await ctx.taRecoveryWarrantyRestore(f.store,w,restoredWord);const result=(await rows(f)).filter(x=>x.id===row.id);assert.equal(result.length,1);assert.equal(result[0].source.fileId,'w2');assert.equal(result[0].expiry,row.expiry);assert.equal(result[0].start,row.start);
 f=fixture();w=rec(word);await ctx.taRecoveryWarrantyStage(f.store,[w]);assert.equal((await rows(f)).find(x=>x.id===row.id).source.fileId,'p');assert(!w.warrantyRecovery);
 f=fixture();const wrong={...rec(word),refId:'different'};await ctx.taRecoveryWarrantyStage(f.store,[wrong,rec(pdf)]);assert.equal((await rows(f)).length,2);
 f=fixture();w=rec(word);await ctx.taRecoveryWarrantyStage(f.store,[w,rec(pdf)]);f.map.set(site,{id:'different',kind:'directory'});await assert.rejects(ctx.taRecoveryWarrantyRestore(f.store,w,restoredWord),/site is unavailable/);
 console.log('PASS: warranty deletion, copy retention, troubleshooting isolation, restore order, original dates, ID safety, site isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
