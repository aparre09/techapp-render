'use strict';
// Conservative classification: unknown or shared changes always require full regression.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const git=(args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024});
const attendancePaths=new Set(['public/js/workspace/attendance-beta.js','public/js/workspace/attendance.js']);
const docs=p=>/^(?:README(?:\.[^/]+)?|docs\/.+\.md)$/.test(p);
const normalizeHtml=s=>s.replace(/(attendance-beta\.js\?v=)\d+/g,'$1CACHE_VERSION');
function classify(paths,beforeHtml,afterHtml){
 if(!paths.length)return 'full';
 if(paths.every(docs))return 'docs';
 if(paths.some(p=>attendancePaths.has(p))&&paths.every(p=>attendancePaths.has(p)||docs(p)||p==='public/index.html')){
  if(!paths.includes('public/index.html')||(typeof beforeHtml==='string'&&typeof afterHtml==='string'&&normalizeHtml(beforeHtml)===normalizeHtml(afterHtml)))return 'attendance';
 }
 return 'full';
}
function selfTest(){
 assert.equal(classify(['README.md']),'docs');
 assert.equal(classify(['docs/guide.md','README.md']),'docs');
 assert.equal(classify(['public/js/workspace/attendance-beta.js']),'attendance');
 assert.equal(classify(['public/js/workspace/attendance-beta.js','public/index.html'],'<script src="attendance-beta.js?v=15"></script>','<script src="attendance-beta.js?v=16"></script>'),'attendance');
 assert.equal(classify(['public/js/workspace/attendance-beta.js','public/index.html'],'<p>Old</p>','<p>New</p>'),'full');
 for(const shared of ['public/cloud.js','src/app/reports/weekly-monitoring.js','public/js/core/report-app-v574.js','public/config.js','public/sw.js','supabase/functions/techapp-library/index.js','.github/workflows/migration-regression.yml','scripts/browser-smoke.cjs','android/src/com/techapp/launcher/MainActivity.java','unknown.js'])assert.equal(classify(['public/js/workspace/attendance-beta.js',shared]),'full');
 assert.equal(classify([]),'full');
 assert.equal(classify(['public/index.html'],'attendance-beta.js?v=1','attendance-beta.js?v=2'),'full');
}
selfTest();
if(process.argv.includes('--self-test')){console.log('PASS: smart regression classification');process.exit(0);}
let scope='full';
const event=process.env.GITHUB_EVENT_NAME,branch=process.env.GITHUB_REF;
try{
 if(event==='push'&&branch==='refs/heads/main'){
  const payload=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  const before=payload.before,after=payload.after;
  if(/^[0-9a-f]{40}$/.test(before)&&/^[0-9a-f]{40}$/.test(after)&&!/^0+$/.test(before)&&!payload.forced){
   const paths=git(['diff','--no-renames','--name-only','-z',before,after,'--']).split('\0').filter(Boolean);
   const html=paths.includes('public/index.html');
   scope=classify(paths,html?git(['show',before+':public/index.html']):undefined,html?git(['show',after+':public/index.html']):undefined);
   console.log('Changed files: '+JSON.stringify(paths));
  }
 }
}catch(e){console.warn('Diff could not be verified; running full regression:',e.message);scope='full';}
console.log('Selected regression scope: '+scope);
if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'scope='+scope+'\n');
