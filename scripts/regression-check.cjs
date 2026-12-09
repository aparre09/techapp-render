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
const reference = JSON.parse(read('scripts/regression-baseline-v569.json'));
assert.equal(reference.baseline,baseline,'Baseline identity');
// The v5.69 cloud snapshot remains historical. The reviewed refresh-only changes
// include the approved v6.06 refresh, v6.45 compact profile, v6.46 route retention,
// and v6.57 read-only workspace refresh guard (editing dialogs remain protected).
// Pin the entire approved runtime, not just the changed lines.
const cloud=read('public/cloud.js');
const cloudBlob=require('node:crypto').createHash('sha1').update('blob '+Buffer.byteLength(cloud)+'\0').update(cloud).digest('hex');
assert.equal(cloudBlob,'e2781c4c7cb3c8609cb57752901d7de57f620132','Cloud runtime changed since reviewed refresh update');
const originalStyles = reference.styles.map((style,i) => {
  let approved=style.replace('#taWorkspaceBody .ta-warranty-review-tabs{display:grid;grid-template-columns:repeat(3,','#taWorkspaceBody .ta-warranty-review-tabs{display:grid;grid-template-columns:repeat(2,');
  if(i===69){ // Approved v6.56 filename wrapping and full-width output rows.
    approved=approved.replace('#importPanel .up-combined-files{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}','#importPanel .up-combined-files{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin-top:12px}')
    .replace('#importPanel .up-combined-label small{font-size:11px;font-weight:400;margin-top:1px}','#importPanel .up-combined-label small{display:block;font-size:11px;font-weight:400;margin-top:1px;white-space:normal;overflow-wrap:anywhere;word-break:break-word}');
  }
  return [null,null,approved];
});
const links = [...html.matchAll(/<link rel="stylesheet" href="(\/css\/[^"]+)">/g)];
let number = 0;
for (const link of links) {
  const cssPath=link[1].split('?')[0];
  let source=read('public'+cssPath).split('\n/* Warranty Center overrides */')[0];
  if(cssPath==='/css/ordered-14-v570.css'){
    // The approved report library refresh is appended after original stylesheet 158.
    // Verify the entire reviewed file before isolating its historical fragment.
    const css=read('public'+cssPath);
    const blob=require('node:crypto').createHash('sha1').update('blob '+Buffer.byteLength(css)+'\0').update(css).digest('hex');
    assert.equal(blob,'ab4fe657c0f748eb323b54d57cddf12827385dc3','Report library CSS changed since reviewed refresh');
    const marker='\n\n\n/* Approved report library visual refresh: presentation only. */';
    assert.ok(source.includes(marker),'Expected reviewed CSS appendix');
    source=source.split(marker)[0];
  }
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
vm.runInContext("const reportTypes={'DAILY-REPORT':'Daily Report','PMS':'PMS','TECHNICAL-REPORT':'Technical Report','WEEKLY-MONITORING':'Weekly Monitoring'}; const ND_STATUS_OPTIONS=['Resolved','Pending'];",context);
for (const p of utilities) vm.runInContext(read('public'+p.split('?')[0]),context,{filename:p});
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
['Upload installed equipment',"upDetectMode({subject:'GP60 installation',action:'Installed and tested a new GP60 scanner.'}).mode",'INSTALLATION'],
['Upload completed replacement outweighs fault subject',"upDetectMode({subject:'UPS defective',action:'Replaced defective UPS with a new unit.'}).mode",'INSTALLATION'],
['Upload planned replacement not installation',"upDetectMode({subject:'UPS fault',action:'UPS has not been replaced.',recommendation:'Replace UPS.'}).mode",'DAMAGED'],
['Upload future installation not completed',"upDetectMode({subject:'UPS installation',action:'To be installed next week.'}).mode",'DAMAGED'],
['Upload troubleshooting',"upDetectMode({subject:'Scanner not responding',action:'Reconnected cable.'}).mode",'DAMAGED'],
['Upload recommendation alone is ambiguous',"upDetectMode({recommendation:'Install a new UPS.'}).mode",''],
['Upload subject alone ambiguous',"upDetectMode({subject:'UPS installation'}).mode",''],
['Upload explicit mode precedence',"upDetectMode({mode:'Troubleshoot',action:'Installed scanner.'}).mode",'DAMAGED'],
['Upload embedded mode precedence',"upDetectMode({},'INSTALLATION').mode",'INSTALLATION'],
['Upload missing content',"upDetectMode({}).mode",''],
['Upload conflicting mode fields',"upDetectMode({mode:'INSTALLATION',action:'Installed UPS.'},'', ['mode']).mode",''],
['PDF extracted labeled content mode',"upDetectMode(upParseLines(['Subject: UPS installation','Action Taken: Installed a new UPS.']).values).mode",'INSTALLATION'],
['Installation filter',"ntModeEligible({subject:'UPS installation',causes:''},'INSTALLATION')",true],
['Troubleshoot filter',"ntModeEligible({subject:'Scanner fault',causes:'Loose cable'},'DAMAGED')",true],
['Explicit Troubleshoot with unavailable causes',"ntModeEligible({subject:'Scanner fault',mode:'DAMAGED',causes:'N/A'},'DAMAGED')",true],
['Opposite meaning',"ntSubjectScore('scanner not working','scanner working')",0],
['Misspelling',"ntSubjectScore('scaner not working','scanner not working')>0",true],
['Short equipment prefix',"ntSubjectScore('gp','GP60 scanner')>0",true],
['Short equipment substring',"ntSubjectScore('up','New UPS installation')>0",true],
['Explicit troubleshoot without causes',"ntModeEligible({subject:'GP60 fault',mode:'DAMAGED',causes:''},'DAMAGED')",true],
['Mode isolation',"ntModeEligible({subject:'UPS installation',mode:'INSTALLATION'},'DAMAGED')",false],
['Daily search',"taSmartScore('printer','printer not printing')",85],
['Equipment alias',"taMatchEquipmentCategory('boom gate damaged',['BARRIER GATE','TICKET PRINTER'])",'BARRIER GATE'],
['Equipment misspelling',"taMatchEquipmentCategory('pritner not printing',['TICKET PRINTER'])",'TICKET PRINTER'],
['Legacy Defective is not Pending',"taPendingStatus('Defective')",false],['Resolved',"taDoneStatus('Resolved')",true],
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
const pdfSource=read('src/app/reports/file-actions.js');
const imageHelper=pdfSource.slice(pdfSource.indexOf('function pdfReportImageRegions'),pdfSource.indexOf('async function pdfWordBuild'));
vm.runInContext(imageHelper,context);
const imageRegions=vm.runInContext('pdfReportImageRegions',context);
const ops={save:1,restore:2,transform:3,paintImageXObject:4,paintInlineImageXObject:5,paintFormXObjectBegin:6,paintFormXObjectEnd:7,paintImageXObjectRepeat:8,paintInlineImageXObjectGroup:9};
const vp={width:600,height:800,convertToViewportPoint:(x,y)=>[x,800-y]};
const result=imageRegions(ops,{fnArray:[1,3,4,2,1,3,5,2],argsArray:[[],[100,0,0,80,20,600],['photo1'],[],[],[120,0,0,90,180,590],[{}],[]]},vp);
assert.deepEqual(JSON.parse(JSON.stringify(result.map(({source,rect,...bounds})=>bounds))),[{left:20,top:120,right:120,bottom:200},{left:180,top:120,right:300,bottom:210}],'Mixed text PDF: both image positions survive');
assert.equal(imageRegions(ops,{fnArray:[],argsArray:[]},vp).length,0,'Text-only PDF: no images');
assert.equal(vm.runInContext('pdfReportWholePage',context)({left:0,top:0,right:600,bottom:800},vp),true,'Full-page scan must be excluded');
assert.equal(vm.runInContext('pdfReportWholePage',context)(result[0],vp),false,'Individual evidence photo must remain');
console.log('PASS: PDF evidence image-region regression');
const warrantySource=read('public/js/workspace/warranty-v573.js');
vm.runInContext(warrantySource.slice(warrantySource.indexOf('function taWarrantyCategoryTriggers'),warrantySource.indexOf('function taWarrantyExpiry')),context);
const warrantyCase=vm.runInContext(`(()=>{
 const cat={name:'UPS',keywords:[],installation:true,replacement:false},disabled={...cat,installation:false},replacement={...cat,installation:false,replacement:true};
 const fields={Subject:'UPS setup','Action Taken':'Connected UPS'};
 const installed=taWarrantyEvidence(fields,fields,{mode:'INSTALLATION'},'UPS','TR-UPS');
 const planned=taWarrantyEvidence({Subject:'UPS issue',Recommendation:'For replacement'},null,{mode:'DAMAGED'},'UPS','TR-UPS');
 const replaced=taWarrantyEvidence({Subject:'UPS issue','Action Taken':'Replaced UPS'},null,{mode:'DAMAGED'},'UPS','TR-UPS');
 const candidate=(id,location,start)=>({source:{category:'UPS',fileId:id,fingerprint:id},subject:'UPS',equipment:'UPS',location,start,triggers:['Installation']});
 const a=candidate('a','T2 EXIT','2026-09-08'),b=candidate('b','T1 ENTRY','2026-02-01'),c=candidate('c','T2 EXIT','2025-02-01');
 const eligible=taWarrantyRecoveryEntries([a,b,c],[b],[a]),groups=taWarrantyRecoveryGroups(eligible);
 return {installation:taWarrantyCategoryTriggers(installed,cat)?.triggers,disabled:taWarrantyCategoryTriggers(installed,disabled),planned:taWarrantyCategoryTriggers(planned,replacement),replacement:taWarrantyCategoryTriggers(replaced,replacement),eligible:eligible.map(x=>[x.source.fileId,x.recoveryRejected]),folders:groups.map(x=>[x.location,x.years.map(y=>y.year)])};
})()`,context);
assert.deepEqual(JSON.parse(JSON.stringify(warrantyCase)),{installation:['Installation'],disabled:null,planned:null,replacement:null,eligible:[['a',true],['c',false]],folders:[['T2 EXIT',['2026','2025']]]});
console.log('PASS: Warranty recovery eligibility, Create Report mode, replacement triggers, duplicates and location/year folders');
console.log('PASS: '+cases.length+' utility cases, '+number+' ordered CSS blocks, '+assets.length+' required offline assets, unchanged cloud runtime, bundle consistency and JavaScript syntax.');


// Drive cleanup eligibility regression (no real Drive writes).
{
 const ctx=vm.createContext({blobTag:'render-primary-blob-v1',validPath:p=>typeof p==='string'&&p.length>0});
 const source=read('src/cloud/transactions-and-trash.js');
 vm.runInContext(source.slice(source.indexOf('function techCleanupCandidate('),source.indexOf('const techCleanupFields=')),ctx);
 const result=vm.runInContext(`(()=>{
  const hash='a'.repeat(64),path='MCIA/2026/12/WEEKLY-MONITORING/week.xlsx',now=Date.parse('2026-12-09T12:00:00Z'),cutoff=Date.parse('2026-12-04T00:00:00Z');
  const f={id:'old',name:'week.xlsx',size:'10',sha256Checksum:hash,description:JSON.stringify({path,hash}),parents:['root'],ownedByMe:true,trashed:false,appProperties:{techapp:blobTag},createdTime:'2026-12-06T00:00:00Z',modifiedTime:'2026-12-06T00:00:00Z'};
  const rows=[{kind:'file',path,name:f.name,hash,size:10,cloudId:'active'}],check=(file,protect=[])=>techCleanupCandidate(file,rows,new Set(protect),'root',cutoff,now)?.reason||null;
  return [check(f),check({...f,id:'active'}),check(f,['old']),check({...f,sha256Checksum:'b'.repeat(64)}),check({...f,createdTime:'2026-12-04T00:00:00Z'}),check({...f,modifiedTime:'2026-12-09T00:00:00Z'}),check({...f,size:'0'}),check({...f,parents:['other']}),check({...f,ownedByMe:false})];
 })()`,ctx);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),['Identical unused copy',null,null,null,null,null,'Empty upload',null,null]);
}
