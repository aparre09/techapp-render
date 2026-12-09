'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('src/app/core/app-state.js','utf8'),bundle=fs.readFileSync('public/js/core/report-app-v574.js','utf8'),html=fs.readFileSync('public/index.html','utf8'),init=fs.readFileSync('public/js/workspace/init-v573.js','utf8');
const guard=source.match(/function taWorkspaceBrowseBlocked\(\)\{[^}]+\}/)?.[0];
assert(guard&&bundle.includes(guard));const ctx=vm.createContext({busy:false,saving:false,nrSaveInProgress(){return ctx.saving}});vm.runInContext(guard,ctx);
for(const [busy,saving,blocked] of [[false,false,false],[true,false,true],[true,true,false],[false,true,false]]){ctx.busy=busy;ctx.saving=saving;assert.equal(ctx.taWorkspaceBrowseBlocked(),blocked);}
assert(source.includes('b.disabled=taWorkspaceBrowseBlocked()||!root'));assert(html.includes("if(taWorkspaceBrowseBlocked()||!taOwner())return;"));assert(init.includes("if(taWorkspaceBrowseBlocked()||!taOwner())return;"));
console.log('PASS: workspace browsing during report save, unrelated busy lock preserved, both entry points use shared guard');
