'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
execFileSync(process.execPath, ['scripts/build-app.cjs', '--check'], {cwd:root,stdio:'inherit'});
const html = read('public/index.html');
const baseline = 'bace6a9491b8dc1c26a6eea8f9754d21ffd037cb';
try {
  execFileSync('git',['cat-file','-e',baseline+':public/cloud.js'],{cwd:root,stdio:'ignore'});
  execFileSync('git',['cat-file','-e',baseline+':public/index.html'],{cwd:root,stdio:'ignore'});
} catch {
  execFileSync('git',['fetch','--no-tags','--depth=1','origin','refs/heads/backup/v5.69-pre-modularization'],{cwd:root,stdio:'inherit'});
}
const old = p => execFileSync('git',['show',baseline+':'+p],{cwd:root,encoding:'utf8',maxBuffer:10*1024*1024});
assert.equal(read('public/cloud.js'),old('public/cloud.js'),'Cloud runtime changed');
const originalStyles = [...old('public/index.html').matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi)];
const links = [...html.matchAll(/<link rel="stylesheet" href="(\/css\/[^"]+)">/g)];
let number = 0;
for (const link of links) {
  const source = read('public'+link[1]);
  const fragments = [...source.matchAll(/\/\* Original stylesheet (\d+)(?:: [^*]*)? \*\/\n([\s\S]*?)(?=\n\n\/\* Original stylesheet \d+|$)/g)];
  for (const fragment of fragments) {
    assert.equal(Number(fragment[1]),++number,'CSS order');
    assert.ok(fragment[2]===originalStyles[number-1][2]||fragment[2]===originalStyles[number-1][2]+'\n','CSS content '+number);
  }
}
assert.equal(number,originalStyles.length);
assert.equal(number,174);
assert.equal(links.length,16);
const utilities = [...html.matchAll(/<script src="(\/js\/utils\/[^"]+)"><\/script>/g)].map(m=>m[1]);
const context=vm.createContext({});
vm.runInContext("const reportTypes={'DAILY-REPORT':'Daily Report','PMS':'PMS','TECHNICAL-REPORT':'Technical Report','WEEKLY-MONITORING':'Weekly Monitoring'}; const ND_STATUS_OPTIONS=['Resolved','Defective','Pending'];",context);
for (const p of utilities) vm.runInContext(read('public'+p),context,{filename:p});
const cases=[
['Daily filename',"reportBase({type:'DAILY-REPORT',site:'MCIA',date:'2026-12-07'})",'TR-2026-12-07-MCIA-DAILY-REPORT'],
['Technical filename',"reportBase({type:'TECHNICAL-REPORT',site:'MCIA',date:'2026-12-07',location:'T2',subjectNaming:true,subject:'Scanner not working'})",'TR-2026-12-07-MCIA-T2-SCANNER-NOT-WORKING'],
['Weekly filename',"reportBase({type:'WEEKLY-MONITORING',site:'MCIA',date:'2026-12-07'})",'2026-12-07_2026-12-13-MCIA-WEEKLY-MONITORING'],
['PMS filename',"reportBase({type:'PMS',site:'MCIA',date:'2026-12-07'})",'TR-2026-12-07-MCIA-PMS'],
['Leap date',"validDate('2024-02-29')",true],['Invalid date',"validDate('2026-02-29')",false],['Sunday',"wmWeekStart('2026-12-13')",'2026-12-07'],
['Windows reserved filename',"clean('CON')",'_CON'],['File formats',"[fileFormat('a.docx'),fileFormat('a.pdf'),fileFormat('a.xlsx')]",['Word','PDF','Excel']],
['Unicode subject',"techSubjectFromHex(techSubjectHex('Scanner – café'))",'Scanner – café'],
['Location alias',"upMatchLocation('Terminal 2 Rent a Car Entrance',['T1 RENT A CAR ENTRY','T2 RENT A CAR ENTRY']).value",'T2 RENT A CAR ENTRY'],
['Ambiguous location',"upMatchLocation('T2',['T2 ENTRY','T2 EXIT']).value",''],
['Location context',"upLocationResolution('T2',['T2 ENTRY','T2 EXIT'],['T2 EXIT']).value",'T2 EXIT'],
['Uploaded report parsing',"upParseLines(['Subject: Scanner','Causes: Cable','Action Taken: Tested','Prepared by: John']).values.causes",'Cable'],
['Installation filter',"ntModeEligible({subject:'UPS installation',causes:''},'INSTALLATION')",true],
['Troubleshoot filter',"ntModeEligible({subject:'Scanner fault',causes:'Loose cable'},'DAMAGED')",true],
['Missing causes',"ntModeEligible({subject:'Scanner fault',mode:'DAMAGED',causes:'N/A'},'DAMAGED')",false],
['Opposite meaning',"ntSubjectScore('scanner not working','scanner working')",0],
['Misspelling',"ntSubjectScore('scaner not working','scanner not working')>0",true],
['Daily search',"taSmartScore('printer','printer not printing')",85],
['Equipment alias',"taMatchEquipmentCategory('boom gate damaged',['BARRIER GATE','TICKET PRINTER'])",'BARRIER GATE'],
['Equipment misspelling',"taMatchEquipmentCategory('pritner not printing',['TICKET PRINTER'])",'TICKET PRINTER'],
['Pending',"taPendingStatus('Defective')",true],['Resolved',"taDoneStatus('Resolved')",true],
['Warranty alias',"taWarrantyMatch('new infrared sensor installed','IR sensor')",true],
['Actual installation',"taWarrantyLegacyInstallation('Installed UPS')",true],
['Pending installation',"taWarrantyLegacyInstallation('UPS installation pending')",false],
['Actual replacement',"taWarrantyLegacyReplacement('Replaced IR sensor')",true],
['Future replacement',"taWarrantyLegacyReplacement('For replacement')",false],
['Warranty expiry',"taWarrantyHealth({expiry:'2026-12-06'},'2026-12-07').state",'expired'],
['Recipient duplicate exclusion',"gmailHistoryMatches('a@example.com, a',['a@example.com','ab@example.com'])",['ab@example.com']],
['HTML escaping',"esEscape('<a>')",'&lt;a&gt;']
];
for(const [label,expression,expected] of cases) assert.equal(JSON.stringify(vm.runInContext(expression,context)),JSON.stringify(expected),label);
const origin='https://test.invalid';
const worker=vm.createContext({URL,self:{location:{origin},addEventListener(){}}});
vm.runInContext(read('public/offline-worker.js'),worker,{filename:'offline-worker.js'});
const assets=vm.runInContext('shellAssets',worker)(html);
assert.equal(assets.length,33);
for(const u of assets) {
  assert.equal(u.origin,origin);
  const content=read('public'+u.pathname);assert.ok(content.trim(),u.pathname);
  if(u.pathname.endsWith('.js')) new vm.Script(content,{filename:u.pathname});
  const missing=html.replace(/<(?:script|link)\b[^>]*(?:src|href)="[^"]+"[^>]*>(?:<\/script>)?/gi,m=>{
    const ref=m.match(/(?:src|href)="([^"]+)"/);
    return ref&&new URL(ref[1],origin).pathname===u.pathname?'':m;
  });
  assert.throws(()=>vm.runInContext('shellAssets',worker)(missing),undefined,u.pathname);
}
for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if(m[2].trim()) new vm.Script(m[2]);
console.log('PASS: '+cases.length+' utility cases, '+number+' ordered CSS blocks, '+assets.length+' required offline assets, unchanged cloud runtime, bundle consistency and JavaScript syntax.');
