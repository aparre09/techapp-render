'use strict';
// Optional browser smoke test. No Google sign-in, personal data, or cloud writes.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium,devices}=require('playwright');
const smokeScope=process.env.TECHAPP_SMOKE_SCOPE||'full';
assert.ok(['full','attendance'].includes(smokeScope),'Unknown browser smoke scope: '+smokeScope);
const publicRoot=path.resolve(__dirname,'../public');
// Compare the browser's release to the checked-out release, not an obsolete hard-coded version.
const releaseMarkup=fs.readFileSync(path.join(publicRoot,'index.html'),'utf8');
const releaseMatches=[...releaseMarkup.matchAll(/<span class="techapp-version">(v\d+(?:\.\d+)+)<\/span>/g)];
assert.equal(releaseMatches.length,1,'Expected one valid release version in index.html');
const expectedRelease=releaseMatches[0][1];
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
    for(const [name,opts] of [['Desktop',{viewport:{width:1366,height:768}}],['Android emulation',devices['Pixel 7']],['Android installed app',devices['Pixel 7']]]){
      const context=await browser.newContext(opts);
      try {
        await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
        if(name==='Android installed app')await context.addInitScript(()=>{const original=window.matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?new Proxy(original(q),{get:(target,key)=>key==='matches'?true:Reflect.get(target,key,target)}):original(q);});
        const page=await context.newPage();const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(origin+'/',{waitUntil:'load',timeout:30000});
        await page.waitForFunction(()=>document.body.dataset.taAuthView==='login'&&!document.getElementById('taSignIn').disabled,{},{timeout:20000});
        const result=await page.evaluate(()=>({
          locked:document.body.classList.contains('ta-locked')&&document.querySelector('.layout').inert,
          version:document.querySelector('.techapp-version').textContent,loginVersion:document.getElementById('taLoginRelease').textContent,
          css:[...document.querySelectorAll('link[rel="stylesheet"]')].every(l=>!!l.sheet),
          report:typeof nrCreate,cloud:typeof window.techCloudTransaction,warranty:typeof taWorkspaceWarranty,driveCleanup:[typeof taDriveCleanupOpen,typeof window.techScanDriveCleanup,typeof window.techTrashDriveCleanup],
          name:reportBase({type:'PMS',site:'MCIA',date:'2026-12-07'}),
          search:ntSubjectScore('scanner not working','scanner working')
        }));
        assert.equal(result.locked,true);assert.equal(result.version,expectedRelease);assert.equal(result.loginVersion,result.version);assert.equal(result.css,true);
        const issueLabels=await page.evaluate(()=>[document.querySelector('[data-home-workspace="pending"] span:last-child').textContent,document.querySelector('[data-workspace="pending"] strong').textContent]);assert.deepEqual(issueLabels,['Issue','Issue']);
        const workspaceOrder=await page.evaluate(()=>['data-home-workspace','data-workspace'].map(attr=>[...document.querySelectorAll('button['+attr+']')].map(b=>b.getAttribute(attr)).filter(k=>k==='parking'||k==='warranty')));assert.deepEqual(workspaceOrder,[['warranty','parking'],['warranty','parking']]);
        assert.equal(result.report,'function');assert.equal(result.cloud,'function');assert.equal(result.warranty,'function');assert.deepEqual(result.driveCleanup,['function','function','function']);
        assert.equal(result.name,'TR-2026-12-07-MCIA-PMS');assert.equal(result.search,0);



        assert.deepEqual(await page.locator('[data-page="attendance"] form').evaluateAll(forms => forms.map(form => form.id)), ['taManualDtr']);
        assert.equal(await page.locator('#taAttendanceSite, #taAttendanceHistory, #taDtrForm').count(), 0);
        const attendance = await page.evaluate(async () => {
          const originalOwner = taOwner;
          let owner = 'attendance-test-a';
          taOwner = () => owner;
          try {
            const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
            const label = (ref, text) => '<c r="' + ref + '" t="inlineStr"><is><t>' + text + '</t></is></c>';
            const zip = new JSZip();
            zip.file('xl/worksheets/sheet1.xml', '<worksheet xmlns="' + ns + '"><sheetData>' +
              '<row r="1">' + label('A1','Daily Time Record') + '</row><row r="6">' +
              label('A6','DATE') + label('D6','TIME IN') + label('E6','TIME OUT') + label('J6','REMARKS') +
              '</row><row r="8"><c r="A8"><v>46365</v></c></row><row r="9"><c r="A9"><v>46366</v></c></row>' +
              '<row r="10">' + label('A10','TOTAL') + '<c r="C10"><f>SUM(C8:C9)</f></c></row></sheetData></worksheet>');
            zip.file('xl/styles.xml','<styleSheet xmlns="' + ns + '"><cellXfs count="1"><xf numFmtId="0"/></cellXfs></styleSheet>');
            const file = new File([await zip.generateAsync({type:'blob'})], 'Test DTR.xlsx');
            await taSaveManualDtr(owner, '2026-12-09', {D:taDtrClockValue('09:00')}, file);
            await taSaveManualDtr(owner, '2026-12-09', {E:taDtrClockValue('18:00')}, null);
            await taSaveManualDtr(owner, '2026-12-10', {D:taDtrClockValue('00:00')}, null);
            const books = await taAttendanceStorage(owner, null, 'dtr-workbooks');
            const saved = await JSZip.loadAsync(await books[0].blob.arrayBuffer());
            const sheet = new DOMParser().parseFromString(await saved.file('xl/worksheets/sheet1.xml').async('string'), 'application/xml');
            const values = ['D8','E8','D9','C10'].map(ref => sheet.querySelector('c[r="' + ref + '"]').textContent);
            owner = 'attendance-test-b';
            const other = await taAttendanceStorage(owner, null, 'dtr-workbooks');
            return {values, books:books.length, other:other.length};
          } finally {
            taOwner = originalOwner;
          }
        });
        assert.deepEqual(attendance, {values:['0.375','0.75','0','SUM(C8:C9)'], books:1, other:0});
        console.log('PASS: '+name+' DTR Excel saves time in and out on the same row and retains earlier dates.');
        const correctedAttendance=await page.evaluate(async()=>{
          const originalOwner=taOwner, originalRoot=root, originalSites=sites, originalCloud=window.techCloudTransaction;
          let sharedEntry, cloudQueue=Promise.resolve();
          const request=fn=>{const req={};queueMicrotask(()=>{try{req.result=fn();req.onsuccess?.()}catch(e){req.error=e;req.onerror?.()}});return req};
          const page=document.querySelector('[data-page="attendance"]'),wasHidden=page.hidden;
          const o='attendance-correction-fixture',key='techapp.attendance.beta.v1.'+o;
          const wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,50));}throw Error('Attendance correction timed out: '+$('attEditStatus').textContent)};
          try{
            taOwner=()=>o;root={getFileHandle:async()=>{throw new DOMException('Not found','NotFoundError')}};sites=['MCIA'];
            localStorage.setItem(key+'.name','Test Employee');localStorage.removeItem(key);localStorage.removeItem(key+'.cloud-imported-v1');
            window.techCloudTransaction=(mode,work)=>{const job=cloudQueue.then(()=>work({get:()=>request(()=>sharedEntry),put:entry=>request(()=>{sharedEntry=entry;return entry.path})}));cloudQueue=job.catch(()=>{});return job};
            page.hidden=false;window.taAttendanceRefresh();
            await wait(()=>$('attCloudStatus').textContent.startsWith('Synced'));
            if($('attStats')||!$('attCloudStatus').hidden)throw Error('Removed Attendance summary or normal sync message is still visible');
            const more=$('attMore'),menu=$('attMoreMenu');
            if(!menu.hidden||more.getAttribute('aria-expanded')!=='false')throw Error('Attendance options not collapsed by default');
            const fixedGeometry=()=>['.att-hero','#attClock','#attDate','#attSite','#attIn'].map(sel=>{const r=document.querySelector('#taAttendanceBeta '+sel).getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
            const closedGeometry=JSON.stringify(fixedGeometry());
            more.click();if(menu.hidden||!menu.open||!menu.matches(':modal')||more.getAttribute('aria-expanded')!=='true'||!menu.contains($('attEditToggle'))||!menu.contains($('attOpenRecords'))||!more.querySelector('svg'))throw Error('Attendance popup missing actions');
            if([...menu.querySelectorAll('.att-option')].map(b=>b.textContent).join('|')!=='Edit|Attendance Record')throw Error('Attendance popup labels incorrect');
            if(JSON.stringify(fixedGeometry())!==closedGeometry||getComputedStyle(menu).position!=='fixed')throw Error('Attendance menu stretched or shifted the layout');
            const menuRect=menu.getBoundingClientRect();
            if(menuRect.left<0||menuRect.top<0||menuRect.right>innerWidth||menuRect.bottom>innerHeight||Math.abs((menuRect.left+menuRect.right)/2-innerWidth/2)>2)throw Error('Attendance popup is not centered within viewport');
            menu.dispatchEvent(new Event('cancel',{cancelable:true}));if(!menu.hidden||menu.open)throw Error('Attendance popup did not close on Escape');
            const editor=$('attEdit');
            const openEditor=()=>{more.click();$('attEditToggle').click();if(!menu.hidden||!editor.open||!editor.matches(':modal')||editor.hidden)throw Error('Attendance Edit must open as a modal');};
            openEditor();
            if($('attEditSave').textContent!=='Update'||editor.textContent.includes('Enter actual or planned working times')||JSON.stringify(fixedGeometry())!==closedGeometry)throw Error('Edit popup shifted the page or displayed outdated controls');
            const editRect=editor.getBoundingClientRect();if(editRect.left<0||editRect.top<0||editRect.right>innerWidth||editRect.bottom>innerHeight||Math.abs((editRect.left+editRect.right)/2-innerWidth/2)>2)throw Error('Edit popup not centered or exceeds viewport');
            editor.dispatchEvent(new Event('cancel',{cancelable:true}));if(editor.open||!editor.hidden||JSON.stringify(fixedGeometry())!==closedGeometry)throw Error('Edit popup cancel changed page geometry');
            openEditor();
            $('attEditDate').value='2026-12-01';$('attEditDate').dispatchEvent(new Event('change'));
            if($('attEditPeriod').value!=='AM')throw Error('New Time In did not default to AM');
            $('attEditSite').value='MCIA';$('attEditStart').value='09:00';$('attEditEnd').value='18:00';$('attEditEnd').dispatchEvent(new Event('change'));
            await wait(()=>$('attEditStatus').textContent.startsWith('Excel updated'));
            $('attEditEnd').value='18:01';$('attEditEnd').dispatchEvent(new Event('change'));
            await wait(()=>$('attEditStatus').textContent.startsWith('Excel updated'));
            const partialBooks=await taAttendanceStorage(o,null,'attendance-cutoff-v2'),partialZip=await JSZip.loadAsync(await partialBooks[0].blob.arrayBuffer()),partialDoc=new DOMParser().parseFromString(await partialZip.file('xl/worksheets/sheet1.xml').async('string'),'application/xml');
            const partial=ref=>Number(partialDoc.querySelector('c[r="'+ref+'"] v').textContent);
            if(partial('C13')!==8||partial('G13')!==0||Math.round(partial('E13')*1440)!==1081)throw Error('Incomplete hours were rounded up or actual Time Out changed');
            // Late arrival must complete eight paid hours before overtime.
            for(const [start,end,hours,ot] of [['09:56','19:00',8,0],['09:56','20:04',9,1],['09:59','20:04',9,1],['08:36','19:35',9,1],['10:00','19:00',8,0],['10:00','20:00',9,1]]){
             $('attEditStart').value=start;$('attEditEnd').value=end;$('attEditEnd').dispatchEvent(new Event('change'));
             await wait(()=>$('attEditStatus').textContent.startsWith('Excel updated')&&!$('attEditHoliday').disabled);
             const lateBooks=await taAttendanceStorage(o,null,'attendance-cutoff-v2'),lateZip=await JSZip.loadAsync(await lateBooks[0].blob.arrayBuffer()),lateDoc=new DOMParser().parseFromString(await lateZip.file('xl/worksheets/sheet1.xml').async('string'),'application/xml');
             const readCell=ref=>Number(lateDoc.querySelector('c[r="'+ref+'"] v').textContent);
             if(readCell('C13')!==hours||readCell('G13')!==ot)throw Error('Late/early attendance overtime incorrect: '+start+'–'+end);
            }
            $('attEditStart').value='08:45';$('attEditStart').dispatchEvent(new Event('change'));$('attEditEnd').value='19:00';$('attEditEnd').dispatchEvent(new Event('change'));
            await wait(()=>$('attEditStatus').textContent.startsWith('Excel updated'));
            const beforeHoliday=JSON.parse(await sharedEntry.blob.text()).rows['2026-12-01'];
            $('attEditHoliday').value='regular';$('attEditHoliday').dispatchEvent(new Event('change'));
            await wait(()=>$('attEditStatus').textContent==='Holiday updated in Excel.'&&!$('attEditHoliday').disabled);
            const afterHoliday=JSON.parse(await sharedEntry.blob.text()).rows['2026-12-01'];
            if(afterHoliday.holiday!=='regular'||beforeHoliday.start!==afterHoliday.start||beforeHoliday.end!==afterHoliday.end)throw Error('Holiday edit changed recorded times');
            $('attEditDate').value='2026-12-02';$('attEditDate').dispatchEvent(new Event('change'));
            $('attEditHoliday').value='special';$('attEditHoliday').dispatchEvent(new Event('change'));
            $('attEditSite').value='MCIA';$('attEditStart').value='09:00';$('attEditEnd').value='18:00';$('attEditEnd').dispatchEvent(new Event('change'));
            await wait(()=>$('attEditStatus').textContent.startsWith('Excel updated'));
            $('attEditDate').value='2026-12-01';$('attEditDate').dispatchEvent(new Event('change'));
            const loaded=[$('attEditStart').value,$('attEditEnd').value];
            if($('attEditEnd').type!=='text'||!$('attEditEnd').checkValidity())throw Error('Time Out must use a 24-hour editor');
            $('attEditEnd').value='25:00';$('attEditEnd').dispatchEvent(new Event('change'));
            if(!$('attEditStatus').textContent.includes('24-hour format'))throw Error('Invalid military time accepted');
            $('attEditEnd').value=loaded[1];
            const books=await taAttendanceStorage(o,null,'attendance-cutoff-v2');
            const zip=await JSZip.loadAsync(await books[0].blob.arrayBuffer());
            const doc=new DOMParser().parseFromString(await zip.file('xl/worksheets/sheet1.xml').async('string'),'application/xml');
            const v=ref=>Number(doc.querySelector('c[r="'+ref+'"] v').textContent);
            const styles=new DOMParser().parseFromString(await zip.file('xl/styles.xml').async('string'),'application/xml'),outStyle=Number(doc.querySelector('c[r="E13"]').getAttribute('s')),fmtId=styles.querySelector('cellXfs').children[outStyle].getAttribute('numFmtId');
            if(styles.querySelector('numFmt[numFmtId="'+fmtId+'"]').getAttribute('formatCode')!=='hh:mm')throw Error('Excel Time Out must retain 24-hour format');
            if(styles.querySelector('cellXfs').children[Number(doc.querySelector('c[r="D13"]').getAttribute('s'))].getAttribute('numFmtId')!=='18'||$('attEditPeriod').value!=='AM')throw Error('Time In AM/PM format not retained');
            const durationStyle=ref=>styles.querySelector('cellXfs').children[Number(doc.querySelector('c[r="'+ref+'"]').getAttribute('s'))].getAttribute('numFmtId');
            for(const ref of ['C13','G13','H13','I13','C14','G14','H14','I14'])if(durationStyle(ref)!=='0')throw Error('Whole hour number format missing for '+ref);
            if(v('C13')!==9||v('G13')!==1||v('C14')!==8||v('G14')!==0||v('H13')!==0||v('I13')!==0)throw Error('Whole worked or overtime hours incorrect');
            const totalRow=[...doc.getElementsByTagName('row')].find(r=>[...r.getElementsByTagName('t')].some(t=>t.textContent==='TOTAL')).getAttribute('r');
            if(v('G'+totalRow)!==1||v('C'+totalRow)!==17||durationStyle('G'+totalRow)!=='0'||durationStyle('C'+totalRow)!=='0')throw Error('Whole hour total format or value incorrect');
            const total=Number(totalRow);
            for(const i of [4,5,6,7])if(v('C'+(total+i))!==0)throw Error('Overtime incorrectly populated an offset balance');
            if(doc.querySelector('c[r="C'+(total+5)+'"] f')||v('C'+(total+9))!==1)throw Error('Overtime must stay in OVERTIME HRS, not offset');
            if(doc.querySelector('c[r="J13"]').textContent!=='MCIA - REGULAR HOLIDAY'||doc.querySelector('c[r="J14"]').textContent!=='MCIA - SPECIAL HOLIDAY')throw Error('Holiday Excel remarks incorrect');
            if($('attEditHoliday').value!=='regular')throw Error('Holiday preference not retained on date change');
            const rows=JSON.parse(localStorage.getItem(key));
            if(document.querySelector('#categoryCards [data-attendance-folder]'))throw Error('Attendance must not appear in Report Types');
            $('attEditClose').click();
            const folder=$('attOpenRecords');
            if(!folder||folder.disabled)throw Error('Attendance records button missing');
            more.click();folder.click();if(!menu.hidden||!$('attFolderDialog').open)throw Error('Attendance Record action failed');
            const count=()=>$('attFolderList').querySelectorAll('tr').length;
            if(count()!==1)throw Error('Expected one attendance report');
            const trigger=$('attFolderList').querySelector('.more-action');
            const openMenu=()=>{trigger.click();const menu=$('attFolderDialog').querySelector('.action-menu');if(!menu||trigger.getAttribute('aria-expanded')!=='true')throw Error('Shared report menu did not open');const items=[...menu.querySelectorAll('[role="menuitem"]')];if(items.map(b=>b.textContent).join('|')!=='Preview|Download Excel|Delete'||items.some(b=>!b.querySelector('svg path')))throw Error('Attendance actions or icons missing');return items};
            openMenu();trigger.click();if($('attFolderDialog').querySelector('.action-menu'))throw Error('Menu did not toggle closed');
            openMenu()[2].click();if(!$('attActionsPopup').open)throw Error('Delete confirmation did not open');$('attDeleteCancel').click();
            if(count()!==1||$('attActionsPopup').open)throw Error('Cancel did not preserve report');
            openMenu()[2].click();$('attDeleteApply').click();
            await wait(()=>count()===0&&$('attFolderStatus').textContent.startsWith('Excel report deleted'));
            if(JSON.stringify(JSON.parse(localStorage.getItem(key)))!==JSON.stringify(rows))throw Error('Deletion changed attendance records');
            if((await taAttendanceStorage(o,null,'attendance-cutoff-v2')).length)throw Error('Deleted cache remains');
            $('attFolderClose').click();more.click();folder.click();
            if(count()!==0)throw Error('Deleted file reappeared after reopening');
            $('attFolderClose').click();
            await cloudQueue;await new Promise(r=>setTimeout(r,100));
            // Simulate a second device committing Time In to the same cloud library.
            const remote=JSON.parse(await sharedEntry.blob.text()),now=Date.now()-60000,day=new Date(now+28800000).toISOString().slice(0,10);
            remote.rows[day]={date:day,start:new Date(now).toISOString(),end:null,siteId:'MCIA',site:'MCIA'};
            sharedEntry={...sharedEntry,blob:new Blob([JSON.stringify(remote)],{type:'application/json'})};
            localStorage.removeItem(key); // no records cached on this device
            window.dispatchEvent(new Event('focus'));
            await wait(()=>$('attState').dataset.state==='open'&&!$('attOut').disabled);
            $('attOut').click();
            await wait(()=>$('attStatus').textContent.startsWith('Time Out synced'));
            const cloudAfter=JSON.parse(await sharedEntry.blob.text());
            if(!cloudAfter.rows[day]?.end||Object.keys(cloudAfter.rows).length!==3)throw Error('Shared punch did not retain history and close the remote shift');
            openEditor();$('attEditDate').value=day;$('attEditDate').dispatchEvent(new Event('change'));
            const out=$('attEditEnd').value;
            const expectedOut=new Date(Date.parse(cloudAfter.rows[day].end)+28800000).toISOString().slice(11,16);
            if(out!==expectedOut||!/^\d{2}:\d{2}$/.test(out))throw Error('Time Out must render in Philippine 24-hour time');
            // Manually enter a future Time Out; preserve the original shift and verify shared storage plus Excel.
            const future=new Date(Date.now()+7200000+28800000).toISOString(),futureDay=future.slice(0,10),futureHm=future.slice(11,16);
            $('attEditDate').value=day;$('attEditDate').dispatchEvent(new Event('change'));
            $('attEditNext').value=futureDay===day?'0':'1';
            $('attEditEnd').value=futureHm;$('attEditEnd').dispatchEvent(new Event('change'));
            await wait(()=>$('attEditStatus').textContent.startsWith('Excel updated')&&$('attEditStatus').textContent.includes('Future Time Out'));
            const advanced=JSON.parse(await sharedEntry.blob.text()).rows[day];
            if(!advanced.manualTimeOut||Date.parse(advanced.end)<=Date.now()||new Date(Date.parse(advanced.end)+28800000).toISOString().slice(0,16)!==future.slice(0,16))throw Error('Future manual Time Out was not stored correctly');
            if($('attState').textContent!=='Future Time Out entered')throw Error('Future Time Out must not be represented as a completed actual punch');
            const futureBooks=await taAttendanceStorage(o,null,'attendance-cutoff-v2'),futureBook=futureBooks.find(b=>b.from<=day&&b.to>=day);
            if(!futureBook)throw Error('Future Time Out Excel not generated');
            const futureZip=await JSZip.loadAsync(await futureBook.blob.arrayBuffer()),futureDoc=new DOMParser().parseFromString(await futureZip.file('xl/worksheets/sheet1.xml').async('string'),'application/xml');
            const futureRow=8+Math.round((Date.parse(day)-Date.parse(futureBook.from))/86400000),futureValue=Number(futureDoc.querySelector('c[r="E'+futureRow+'"] v').textContent);
            if(Math.round(futureValue*1440)!==Number(futureHm.slice(0,2))*60+Number(futureHm.slice(3,5)))throw Error('Future Time Out not reflected in Excel');
            // Future and completed checkouts must not lock the Attendance page.
            if($('attOut').disabled||more.disabled||$('attEditToggle').disabled||folder.disabled)throw Error('Future Time Out locked Attendance actions');
            $('attEditClose').click();more.click();if(menu.hidden)throw Error('Future Time Out prevented options menu');
            folder.click();if(!$('attFolderDialog').open)throw Error('Future Time Out prevented attendance records');
            $('attFolderClose').click();await cloudQueue;
            const originalConfirm=window.confirm;
            try{
             window.confirm=()=>false;$('attOut').click();
             if(JSON.stringify(JSON.parse(await sharedEntry.blob.text()).rows[day])!==JSON.stringify(advanced))throw Error('Cancelled checkout changed a saved time');
             window.confirm=()=>true;$('attOut').click();
             await wait(()=>$('attState').textContent==='Completed'&&!$('attOut').disabled&&$('attStatus').textContent.startsWith('Time Out synced'));
             const actual=JSON.parse(await sharedEntry.blob.text()).rows[day];
             if(actual.manualTimeOut||Date.parse(actual.end)>Date.now()||actual.start!==advanced.start||Date.parse(actual.end)>=Date.parse(advanced.end))throw Error('Actual Time Out failed to replace future entry');
             if($('attState').textContent!=='Completed'||$('attOut').disabled||more.disabled)throw Error('Completed Time Out locked Attendance actions');
             openEditor();if($('attEditEnd').value!==new Date(Date.parse(actual.end)+28800000).toISOString().slice(11,16))throw Error('Reopened editor did not refresh after checkout');$('attEditClose').click();
             more.click();folder.click();if(!$('attFolderDialog').open)throw Error('Completed checkout prevented attendance records');$('attFolderClose').click();
             openEditor();if($('attEdit').hidden||$('attEditTitle').textContent!=='Edit attendance')throw Error('Completed checkout prevented Edit');
             if(!$('attIn').disabled)throw Error('Duplicate Time In unexpectedly enabled');
            }finally{window.confirm=originalConfirm}
            // The calendar uses verified national dates, while manual overrides are allowed.
            if($('attEditDate').hasAttribute('max'))throw Error('Advance dates are still limited');
            for(const [d,label] of [['2026-12-25','REGULAR HOLIDAY'],['2026-12-24','SPECIAL HOLIDAY'],['2026-02-17','SPECIAL HOLIDAY'],['2026-02-25','SPECIAL WORKING DAY'],['2026-03-20','REGULAR HOLIDAY'],['2027-01-01','REGULAR HOLIDAY'],['2027-02-06','SPECIAL HOLIDAY']]){
             $('attEditDate').value=d;$('attEditDate').dispatchEvent(new Event('change'));
             if($('attEditHoliday').value!=='auto'||!$('attEditHoliday').options[0].textContent.endsWith(label))throw Error('Philippine holiday calendar mismatch: '+d);
            }
            const planDay=new Date(Date.now()+7*86400000+28800000).toISOString().slice(0,10);
            $('attEditDate').value=planDay;$('attEditDate').dispatchEvent(new Event('change'));
            $('attEditSite').value='MCIA';$('attEditHoliday').value='regular';$('attEditStart').value='04:30';$('attEditEnd').value='23:30';$('attEditEnd').dispatchEvent(new Event('change'));
            await wait(()=>$('attEditStatus').textContent.includes('Planned attendance saved in advance')&&!$('attEditHoliday').disabled);
            const plan=JSON.parse(await sharedEntry.blob.text()).rows[planDay];
            if(!plan?.planned||plan.holiday!=='regular'||$('attState').textContent!=='Completed'||$('attOut').disabled)throw Error('Future attendance blocked current attendance');
            const planBooks=await taAttendanceStorage(o,null,'attendance-cutoff-v2'),planBook=planBooks.find(b=>b.from<=planDay&&b.to>=planDay);
            const planZip=await JSZip.loadAsync(await planBook.blob.arrayBuffer()),planDoc=new DOMParser().parseFromString(await planZip.file('xl/worksheets/sheet1.xml').async('string'),'application/xml'),planRow=8+Math.round((Date.parse(planDay)-Date.parse(planBook.from))/86400000);
            if(planDoc.querySelector('c[r="J'+planRow+'"]').textContent!=='MCIA - REGULAR HOLIDAY')throw Error('Planned DTR remarks missing');
            const planStyles=new DOMParser().parseFromString(await planZip.file('xl/styles.xml').async('string'),'application/xml');
            for(const col of ['H','I']){
             const cell=planDoc.querySelector('c[r="'+col+planRow+'"]');
             if(Number(cell.querySelector('v').textContent)!==1||planStyles.querySelector('cellXfs').children[Number(cell.getAttribute('s'))].getAttribute('numFmtId')!=='0')throw Error('Night differential must be completed whole hours: '+col);
            }
            const planTotal=[...planDoc.getElementsByTagName('row')].find(r=>[...r.getElementsByTagName('t')].some(t=>t.textContent==='TOTAL')).getAttribute('r');
            for(const ref of ['H'+planTotal,'I'+planTotal,'C'+(Number(planTotal)+8)]){const cell=planDoc.querySelector('c[r="'+ref+'"]');if(!Number.isInteger(Number(cell.querySelector('v').textContent))||planStyles.querySelector('cellXfs').children[Number(cell.getAttribute('s'))].getAttribute('numFmtId')!=='0')throw Error('Night differential total must use whole hours');}
            return {synced:true,loaded,dates:Object.keys(rows).sort(),books:books.length,first:[Math.round(v('D13')*1440),Math.round(v('E13')*1440)],second:[Math.round(v('D14')*1440),Math.round(v('E14')*1440)]};
          }finally{
            if(!$('attEdit').hidden)$('attEditClose').click();if($('attMoreMenu').open)$('attMoreClose').click();
            if($('attActionsPopup')?.open)$('attActionsPopup').close();if($('attFolderDialog')?.open)$('attFolderDialog').close();localStorage.removeItem(key+'.removed-cutoffs');localStorage.removeItem(key+'.cloud-imported-v1');localStorage.removeItem(key+'.migration-backup');localStorage.removeItem(key);localStorage.removeItem(key+'.name');page.hidden=wasHidden;taOwner=originalOwner;root=originalRoot;sites=originalSites;window.techCloudTransaction=originalCloud;window.taAttendanceRefresh();
          }
        });
        assert.deepEqual(correctedAttendance,{synced:true,loaded:['08:45','19:00'],dates:['2026-12-01','2026-12-02'],books:1,first:[525,1140],second:[540,1080]});
        console.log('PASS: '+name+' active attendance editor backfills missed dates, updates Excel and reloads corrections.');

        // Targeted Attendance still runs startup and offline/login checks below.
        if(smokeScope==='full'){
        const uploadToolbar=await page.evaluate(()=>{const prev=taUploadStep;try{taUploadStep=2;upFileActions({wordFile:{name:'test.docx'}});const word=[...$('taUploadActions').querySelectorAll('button')].map(b=>[b.getAttribute('aria-label'),!!b.querySelector('svg'),b.textContent.trim()]);upFileActions({pdfFile:{name:'test.pdf'}});const pdf=[...$('taUploadActions').querySelectorAll('button')].map(b=>b.getAttribute('aria-label'));return {word,pdf};}finally{taUploadStep=prev;upFileActions(null);}});
        assert.deepEqual(uploadToolbar,{word:[['View document',true,'']],pdf:['View document']});
        console.log('PASS: '+name+' upload review toolbar contains only the eye icon.');
        const uploadPictures=await page.evaluate(async()=>{
          const w=WORD_NS,a='http://schemas.openxmlformats.org/drawingml/2006/main',p='http://schemas.openxmlformats.org/drawingml/2006/picture',r=NR_OFFREL,wp='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
          const picture=(name,id)=>'<w:p><w:r><w:drawing><wp:inline><wp:docPr id="1" name="'+name+'"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="'+id+'"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
          const xml='<w:document xmlns:w="'+w+'" xmlns:a="'+a+'" xmlns:pic="'+p+'" xmlns:r="'+r+'" xmlns:wp="'+wp+'"><w:body><w:p><w:r><w:t>Report text</w:t></w:r></w:p>'+picture('Evidence 1','rId1')+picture('Evidence 2','rId1')+picture('Signature','rId2')+'</w:body></w:document>';
          const zip=new JSZip();zip.file('word/document.xml',xml);zip.file('word/media/photo.png','original bytes');const original=new File([await zip.generateAsync({type:'blob'})],'picture-test.docx');
          const initial=await upPictureDraft(original,new Set()),draft=await upPictureDraft(original,new Set([0])),out=await JSZip.loadAsync(await draft.file.arrayBuffer()),modified=xmlDoc(await out.file('word/document.xml').async('string')),unchanged=await JSZip.loadAsync(await original.arrayBuffer());
          return {targets:initial.targets.length,remaining:upPictureTargets(modified).length,drawings:modified.getElementsByTagNameNS(w,'drawing').length,text:nrWordText(modified),media:await out.file('word/media/photo.png').async('string'),original:await unchanged.file('word/document.xml').async('string')===xml};
        });
        assert.deepEqual(uploadPictures,{targets:2,remaining:1,drawings:2,text:'Report text',media:'original bytes',original:true});
        console.log('PASS: '+name+' upload picture removal targets one drawing, preserves shared media, text, signatures and the source DOCX.');

        const uploadPictureAdjustments=await page.evaluate(async()=>{
          const data={type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-07',company:'Test',branch:'Test',subject:'UPS fault',location:'T2',status:'Pending',causes:'Check UPS',action:'Check cable',recommendation:'',remarks:''};
          const c=document.createElement('canvas');c.width=80;c.height=40;const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,40,40);ctx.fillStyle='blue';ctx.fillRect(40,0,40,40);const blob=await new Promise(r=>c.toBlob(r,'image/png')),photo={blob,width:80,height:40,extension:'png'};
          const zip=await nrBuildUnsignedZip(data,{});await upInsertPictures(zip,[{photo,category:'before'},{photo,category:'after'}],data.type);const original=new File([await zip.generateAsync({type:'blob'})],'pictures.docx');
          const start=await upPictureDraft(original,new Set()),g=upPictureGeometry(start.targets[0].node),second=upPictureGeometry(start.targets[1].node),originalIds=start.targets.map(upPictureIdentity);
          const changed=await upPictureDraft(original,new Set(),new Map([[0,{turns:1,scale:50}]]),originalIds),out=await upPictureDraft(changed.file,new Set()),first=upPictureGeometry(out.targets[0].node),other=upPictureGeometry(out.targets[1].node),photos=await upEmbeddedPictures(out.zip,out.xml);
          const rebuilt=await nrBuildUnsignedZip(data,{});await upInsertPictures(rebuilt,photos,data.type);const rebuiltXml=xmlDoc(await rebuilt.file('word/document.xml').async('string')),rebuiltG=upPictureGeometry(upPictureTargets(rebuiltXml)[0].node),originalAgain=await upPictureDraft(original,new Set()),unchanged=upPictureGeometry(originalAgain.targets[0].node);
          return {rotation:[photos[0].photo.width,photos[0].photo.height],size:[first.width,first.height],expected:[Math.round(g.height/2),Math.round(g.width/2)],other:[other.width,other.height,other.meta.getAttribute('name')],expectedOther:[second.width,second.height,second.meta.getAttribute('name')],original:[unchanged.width,unchanged.height],expectedOriginal:[g.width,g.height],rebuilt:[rebuiltG.width,rebuiltG.height],newRelationship:out.targets[0].id!==start.targets[0].id,otherRelationship:out.targets[1].id===start.targets[1].id};
        });
        assert.deepEqual(uploadPictureAdjustments.rotation,[40,80]);assert.deepEqual(uploadPictureAdjustments.size,uploadPictureAdjustments.expected);assert.deepEqual(uploadPictureAdjustments.other,uploadPictureAdjustments.expectedOther);assert.deepEqual(uploadPictureAdjustments.original,uploadPictureAdjustments.expectedOriginal);assert.deepEqual(uploadPictureAdjustments.rebuilt,uploadPictureAdjustments.expected);assert.equal(uploadPictureAdjustments.newRelationship,true);assert.equal(uploadPictureAdjustments.otherRelationship,true);
        console.log('PASS: '+name+' upload Word picture rotation and proportional resize survive standard transformation; other pictures and original are unchanged.');

        const uploadLiveReview=await page.evaluate(async()=>{
          const originalQueue=queue,originalStep=taUploadStep,originalRender=renderDocument,originalOwner=taOwner;
          const data={type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-07',company:'Test',branch:'Test',subject:'Test',location:'T2',status:'Pending',causes:'Test',action:'Test',remarks:'',recommendation:''};
          const canvas=document.createElement('canvas');canvas.width=80;canvas.height=40;canvas.getContext('2d').fillRect(0,0,80,40);const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
          const zip=await nrBuildUnsignedZip(data,{});await upInsertPictures(zip,[{photo:{blob,width:80,height:40,extension:'png'},category:'additional'}],data.type);const existingXml=xmlDoc(await zip.file('word/document.xml').async('string')),existing=upPictureGeometry(upPictureTargets(existingXml)[0].node);existing.transform.setAttribute('rot','5400000');existing.transform.setAttribute('flipH','1');const fill=upPictureTargets(existingXml)[0].pic.parentNode,crop=existing.crop||existingXml.createElementNS(UP_DRAW_NS,'a:srcRect');crop.setAttribute('l','10000');if(!crop.parentNode)fill.insertBefore(crop,fill.firstElementChild.nextSibling);zip.file('word/document.xml',new XMLSerializer().serializeToString(existingXml));const file=new File([await zip.generateAsync({type:'blob'})],'review.docx'),q={wordFile:file,up:{}};
          const waitFor=async fn=>{for(let i=0;i<100;i++){if(fn())return true;await new Promise(r=>setTimeout(r,50));}return false;};
          try{
            queue=[q];taUploadStep=2;taOwner=()=> 'fixture';renderDocument=async(f,host)=>{const x=await upPictureDraft(f,new Set()),g=upPictureGeometry(x.targets[0]?.node);const wrap=element('div',undefined,'filedoc-wrapper'),p=element('section',undefined,'filedoc');p.dataset.width=String(g?.width||0);p.dataset.height=String(g?.height||0);p.dataset.transformed=String(!!g?.hasTransform);const rels=xmlDoc(await x.zip.file('word/_rels/document.xml.rels').async('string'));for(const target of x.targets){const rel=[...rels.documentElement.children].find(n=>n.getAttribute('Id')===target.id);const img=element('img');img.src='data:image/png;base64,'+await x.zip.file('word/'+rel.getAttribute('Target')).async('base64');img.style.width='120px';img.style.height='80px';p.append(img);}const logo=element('img');logo.alt='Uneditable logo';logo.src='data:image/png;base64,'+await new JSZip().file('logo',await blob.arrayBuffer()).file('logo').async('base64');p.append(logo);wrap.append(p);host.replaceChildren(wrap);};
            await upPreviewFile(q);const dialog=$('wordEditor'),host=$('editorPreviewHost'),bar=$('editorDirectTools');const initial=await waitFor(()=>!!host.querySelector('[data-up-direct-index="0"]'));const page=host.querySelector('.filedoc'),before=Number(page?.dataset.width),height=Number(page?.dataset.height);const orientationSynced=page?.dataset.transformed==='false'&&before===Number(existing.extent.getAttribute('cy'))&&height===Number(existing.extent.getAttribute('cx'));
            const visible=el=>{const b=el.getBoundingClientRect(),c=getComputedStyle(el);return b.width>0&&b.height>0&&c.display!=='none'&&c.visibility==='visible';};const opened=dialog.open&&visible(host)&&visible(bar)&&!visible(dialog.querySelector('.editor-fields'))&&!visible($('editorPictureToggle'));const zoom=visible($('editorZoomPercent'))&&/^\d+%$/.test($('editorZoomPercent').textContent.trim())&&visible($('editorZoomOut'))&&visible($('editorZoomIn'));
            const hint=bar.querySelector('.up-direct-hint-action');const hintStyle=hint&&getComputedStyle(hint),pictureHint=!!hint&&visible(hint)&&hint.querySelector('.up-review-title')?.textContent==='Tap a picture to edit it.'&&!!hint.querySelector('.up-review-help')?.textContent&&!!hint.querySelector('svg[aria-hidden="true"]')&&parseFloat(getComputedStyle(hint.querySelector('.up-review-title')).fontSize)>=15&&Number(getComputedStyle(hint.querySelector('.up-review-title')).fontWeight)>=700&&hint.getBoundingClientRect().height>=44;const heading=dialog.querySelector('.preview-heading'),meta=heading.querySelector('.up-review-meta'),zoomGroup=heading.querySelector('.editor-zoom-tools'),reviewLayout=visible(meta)&&visible(zoomGroup)&&bar.getBoundingClientRect().bottom<=heading.getBoundingClientRect().top+1&&heading.getBoundingClientRect().bottom<=host.getBoundingClientRect().top+1&&heading.scrollWidth<=heading.clientWidth+1&&parseFloat(getComputedStyle(host).borderRadius)>=8;const photo=host.querySelector('[data-up-direct-index="0"]');const protectedLogo=!host.querySelector('img[alt="Uneditable logo"]').hasAttribute('data-up-direct-index');photo.click();const selected=photo.classList.contains('up-direct-selected')&&visible(safelyHandle());function safelyHandle(){return host.querySelector('.up-direct-handle');}
            const rotate=()=>bar.querySelector('[aria-label="Rotate picture 1 right"]'),left=()=>bar.querySelector('[aria-label="Rotate picture 1 left"]'),sizeField=()=>bar.querySelector('[aria-label="Picture 1 size percent"]');const compact=!!rotate()?.querySelector('svg')&&!rotate().disabled&&!!left()?.querySelector('svg')&&sizeField()?.nextElementSibling?.textContent==='%'&&!!bar.querySelector('[aria-label="Remove picture 1"]')?.querySelector('svg');const fixedScreen=getComputedStyle(dialog).touchAction==='pan-x pan-y'&&parseFloat(getComputedStyle(sizeField()).fontSize)>=16;rotate().click();const rotated=await waitFor(()=>Number(host.querySelector('.filedoc')?.dataset.width)===Number(existing.extent.getAttribute('cx'))&&Number(host.querySelector('.filedoc')?.dataset.height)===Number(existing.extent.getAttribute('cy'))&&host.querySelector('.up-direct-selected'));
            left().click();const fullTurn=await waitFor(()=>!editSession.uploadPictures.adjustments.has(0)&&Number(host.querySelector('.filedoc')?.dataset.width)===before&&Number(host.querySelector('.filedoc')?.dataset.height)===height);sizeField().value='50';sizeField().dispatchEvent(new Event('change'));const resized=await waitFor(()=>Number(host.querySelector('.filedoc')?.dataset.width)===Math.round(before/2)&&Number(host.querySelector('.filedoc')?.dataset.height)===Math.round(height/2));const actual=await editedFile(snapshotLiveEditor(editSession)),actualZip=await JSZip.loadAsync(await actual.arrayBuffer()),actualXml=xmlDoc(await actualZip.file('word/document.xml').async('string')),actualGeometry=upPictureGeometry(upPictureTargets(actualXml)[0].node),savedResize=actualGeometry.width===Math.round(before/2)&&actualGeometry.height===Math.round(height/2)&&!Object.keys(actualZip.files).some(n=>n.includes('techapp-direct-preview-'));
            bar.querySelector('[aria-label="Remove picture 1"]').click();const removed=await waitFor(()=>!host.querySelector('[data-up-direct-index]'));bar.querySelector('button').click();const restored=await waitFor(()=>!!host.querySelector('[data-up-direct-index="0"]'));return {initial,opened,zoom,pictureHint,reviewLayout,protectedLogo,selected,compact,fixedScreen,orientationSynced,rotated,fullTurn,resized,savedResize,removed,restored,original:q.wordFile===file};
          }finally{await closeWordEditor(true);queue=originalQueue;taUploadStep=originalStep;renderDocument=originalRender;taOwner=originalOwner;}
        });
        assert.deepEqual(uploadLiveReview,{initial:true,opened:true,zoom:true,pictureHint:true,reviewLayout:true,protectedLogo:true,selected:true,compact:true,fixedScreen:true,orientationSynced:true,rotated:true,fullTurn:true,resized:true,savedResize:true,removed:true,restored:true,original:true});
        console.log('PASS: '+name+' direct document picture selection, rotation, resize, removal/undo and isolation of preview-only markers.');
        const noIssue=await page.evaluate(async()=>{const data={type:'DAILY-REPORT',date:'2026-12-07',daily:'Routine checks',location:'T2',company:'Test',branch:'Test',issue:'',action:'',status:'',remarks:'',recommendation:'',emptyReport:true};const f=await nrBuild(data,{},null,null),zip=await JSZip.loadAsync(await f.arrayBuffer()),groups=fieldGroups(xmlDoc(await zip.file('word/document.xml').async('string'))).groups,fields=Object.fromEntries(groups.map(g=>[g.field,String(g.original||'').slice((g.prefix||'').length).trim()]));return {issue:fields.Issue,status:fields.Status,marker:await taReadDailyNoIssue(zip),classified:taDailyNoIssueFields(fields),changed:taDailyNoIssueFields({...fields,Issue:'UPS defective',Status:'Pending'})};});
        assert.deepEqual(noIssue,{issue:'',status:'',marker:true,classified:true,changed:false});
        console.log('PASS: '+name+' Daily No Issue metadata and blank document status.');
        const recBullet=await page.evaluate(async()=>{
          const data={type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-07',company:'Test',branch:'Test',subject:'UPS fault',location:'T2',status:'Pending',causes:'Inspect UPS',action:'Check connection',recommendation:'Inspect cable\n• Monitor UPS',remarks:'',emptyReport:false};
          async function inspect(file){
            const zip=await JSZip.loadAsync(await file.arrayBuffer()),xml=xmlDoc(await zip.file('word/document.xml').async('string')),num=xmlDoc(await zip.file('word/numbering.xml').async('string')),body=childNS(xml,WORD_NS,'body'),head=[...body.children].find(p=>p.localName==='p'&&/^Recommendation:/.test(nrWordText(p).trim()));
            if(!head)return null;
            const lines=[];for(let p=head.nextElementSibling;p?.localName==='p'&&nrWordText(p).trim()&&!/^Remarks:/.test(nrWordText(p).trim());p=p.nextElementSibling){
              const id=p.getElementsByTagNameNS(WORD_NS,'numId')[0]?.getAttributeNS(WORD_NS,'val'),n=[...num.getElementsByTagNameNS(WORD_NS,'num')].find(n=>n.getAttributeNS(WORD_NS,'numId')===id),aid=n?.getElementsByTagNameNS(WORD_NS,'abstractNumId')[0]?.getAttributeNS(WORD_NS,'val'),a=[...num.getElementsByTagNameNS(WORD_NS,'abstractNum')].find(n=>n.getAttributeNS(WORD_NS,'abstractNumId')===aid);
              lines.push({text:nrWordText(p),bullet:a?.getElementsByTagNameNS(WORD_NS,'numFmt')[0]?.getAttributeNS(WORD_NS,'val'),glyph:a?.getElementsByTagNameNS(WORD_NS,'lvlText')[0]?.getAttributeNS(WORD_NS,'val'),bold:p.getElementsByTagNameNS(WORD_NS,'b')[0]?.getAttributeNS(WORD_NS,'val')});
            }
            return {heading:nrWordText(head),bold:head.getElementsByTagNameNS(WORD_NS,'b')[0]?.getAttributeNS(WORD_NS,'val'),lines};
          }
          const created=await inspect(await nrBuild(data,{},null,null)),installed=await inspect(await nrBuild({...data,mode:'INSTALLATION',remarks:'Verified condition'}, {},null,null)),blank=await inspect(await nrBuild({...data,recommendation:''},{},null,null));
          const legacy=await nrBuildUnsignedZip({...data,recommendation:'Old inline recommendation'},{}),raw=await legacy.file('word/document.xml').async('string'),xml=xmlDoc(raw),groups=fieldGroups(xml).groups;
          for(const g of groups){g.label=g.field;g.input={value:g.original.slice((g.prefix||'').length),validity:{valid:true}};}
          const rec=groups.find(g=>g.field==='Recommendation');if(!rec)throw Error('Legacy Recommendation field not found');rec.input.value='First revised action\nSecond revised action';
          const original=new File([await legacy.generateAsync({type:'blob'})],'fixture.docx');
          const edited=await inspect(await editedFile({original,parts:[{path:'word/document.xml',raw,xml,groups}],tech:{mode:'DAMAGED',initialMode:'DAMAGED',photos:{},extra:{}}}));
          return {created,installed,blank,edited};
        });
        const expectedBullet=(text)=>({text,bullet:'bullet',glyph:'•',bold:'0'});
        assert.deepEqual(recBullet.created,{heading:'Recommendation:',bold:'1',lines:[expectedBullet('Inspect cable'),expectedBullet('Monitor UPS')]});
        assert.deepEqual(recBullet.installed,recBullet.created);assert.equal(recBullet.blank,null);
        assert.deepEqual(recBullet.edited,{heading:'Recommendation:',bold:'1',lines:[expectedBullet('First revised action'),expectedBullet('Second revised action')]});
        console.log('PASS: '+name+' Technical Report recommendation uses bold heading and actual circular Word bullets on create and legacy edit, including multiline and blank sections.');
        const missingRemarksEdit=await page.evaluate(async()=>{
          const data={type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-07',company:'Test',branch:'Test',subject:'UPS fault',location:'T2',status:'Pending',causes:'Inspect UPS',action:'Check connection',recommendation:'Monitor UPS',remarks:'',emptyReport:false};
          const original=await nrBuild(data,{},null,null),zip=await JSZip.loadAsync(await original.arrayBuffer()),raw=await zip.file('word/document.xml').async('string'),xml=xmlDoc(raw),groups=fieldGroups(xml,{allowMissingRemarks:true}).groups;
          for(const g of groups){g.label=g.field;g.input={value:g.original.slice((g.prefix||'').length),validity:{valid:true}};}
          const remarks=groups.find(g=>g.field==='Remarks'),initial=!!remarks?.missingRemarks&&remarks.input.value==='',state={original,parts:[{path:'word/document.xml',raw,xml,groups}],tech:{mode:'DAMAGED',initialMode:'DAMAGED',photos:{},extra:{}}};
          const unchanged=(await editedFile(state))===original;remarks.input.value='Pending supplier response\nFollow up tomorrow';
          const result=await editedFile(snapshotLiveEditor(state)),z=await JSZip.loadAsync(await result.arrayBuffer()),after=xmlDoc(await z.file('word/document.xml').async('string')),read=fieldGroups(after).groups,rg=read.find(g=>g.field==='Remarks');
          const actual=rg?.original.slice((rg.prefix||'').length),status=read.find(g=>g.field==='Status'),statusValue=status?.original.slice((status.prefix||'').length),head=techLabel(after,'Remarks:'),bulletCount=[head?.nextElementSibling,head?.nextElementSibling?.nextElementSibling].filter(p=>p?.getElementsByTagNameNS(WORD_NS,'numPr').length).length;
          remarks.input.value='';const cleared=(await editedFile(state))===original;
          const daily=await nrBuild({...data,type:'DAILY-REPORT',daily:'Routine checks',issue:'UPS fault',remarks:'',recommendation:'Monitor UPS'}, {},null,null),dz=await JSZip.loadAsync(await daily.arrayBuffer()),dx=xmlDoc(await dz.file('word/document.xml').async('string')),existing=fieldGroups(dx,{allowMissingRemarks:true}).groups.filter(g=>g.field==='Remarks');
          return {initial,unchanged,actual,statusValue,bulletCount,cleared,daily:existing.length};
        });
        assert.deepEqual(missingRemarksEdit,{initial:true,unchanged:true,actual:'Pending supplier response\nFollow up tomorrow',statusValue:'Pending',bulletCount:2,cleared:true,daily:1});
        console.log('PASS: '+name+' missing Remarks field is editable, saves as Word bullets, retains status and leaves blank document unchanged.');
        const photoLayout=await page.evaluate(async()=>{
          const data={type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-07',company:'Test',branch:'Test',subject:'UPS fault',location:'T2',status:'Pending',causes:'Inspect UPS',action:'Check connection',recommendation:'Monitor UPS',remarks:'',emptyReport:false};
          const c=document.createElement('canvas');c.width=120;c.height=80;c.getContext('2d').fillRect(0,0,120,80);const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg')),photo={blob,width:120,height:80};
          const inspect=async file=>{const z=await JSZip.loadAsync(await file.arrayBuffer()),xml=xmlDoc(await z.file('word/document.xml').async('string')),info=nrEvidenceInfo(xml),groups=fieldGroups(xml).groups;return {mode:info?.mode,heading:info?.heading?nrWordText(info.heading):'',cells:info?.cells.length,pictures:info?.cells.reduce((n,c)=>n+c.getElementsByTagNameNS(WORD_NS,'drawing').length,0),editable:groups.some(g=>g.field==='Action Taken'),text:info?.table?nrWordText(info.table):''};};
          $('nrPhotoChoices').querySelector('[data-photo-layout="single"]').click();const singleUI=nrPhotoMode()==='single'&&$('nrPairPhotos').hidden&&!$('nrSinglePhoto').hidden;const singleGrid=$('nrSinglePhoto'),pairGrid=$('nrPairPhotos'),picker=singleGrid.querySelector('.nr-mobile-photo-add');const photoPage=document.querySelector('[data-page="new-report"]'),photoTech=$('nrTech'),oldHidden=[photoPage.hidden,photoTech.hidden];let fullWidth;try{photoPage.hidden=false;photoTech.hidden=false;const gridRect=singleGrid.getBoundingClientRect(),cardRect=singleGrid.firstElementChild.getBoundingClientRect();fullWidth=gridRect.width>0&&Math.abs(gridRect.width-cardRect.width)<2&&getComputedStyle(picker).display==='flex'&&getComputedStyle(picker).flexDirection==='row'&&picker.htmlFor==='nr-single'&&getComputedStyle(pairGrid).display==='none';}finally{[photoPage.hidden,photoTech.hidden]=oldHidden;}
          $('nrPhotoChoices').querySelector('[data-photo-layout="pair"]').click();const pairUI=nrPhotoMode()==='pair'&&!$('nrPairPhotos').hidden&&$('nrSinglePhoto').hidden;
          const pair=await nrBuild(data,{layout:'pair',before:photo,after:photo,single:photo},null,null),single=await nrBuild(data,{layout:'single',before:photo,single:photo},null,null),none=await nrBuild(data,{layout:'single',before:photo},null,null);
          const partial=await nrBuild(data,{layout:'pair',before:photo},null,null);
          const zip=await JSZip.loadAsync(await pair.arrayBuffer()),raw=await zip.file('word/document.xml').async('string'),xml=xmlDoc(raw),groups=fieldGroups(xml).groups;
          for(const g of groups){g.label=g.field;g.input={value:g.original.slice((g.prefix||'').length),validity:{valid:true}};}
          const edited=await editedFile({original:pair,parts:[{path:'word/document.xml',raw,xml,groups}],tech:{mode:'DAMAGED',initialMode:'DAMAGED',photoLayout:'single',initialPhotoLayout:'pair',photos:{single:photo},originalPhotos:{before:photo,after:photo,single:null},extra:{}}});
          return {singleUI,pairUI,fullWidth,pair:await inspect(pair),single:await inspect(single),none:await inspect(none),partial:await inspect(partial),edited:await inspect(edited)};
        });
        assert.equal(photoLayout.singleUI,true);assert.equal(photoLayout.pairUI,true);assert.equal(photoLayout.fullWidth,true);
        assert.deepEqual(photoLayout.pair,{mode:'pair',heading:'Please see the Attached Pictures',cells:2,pictures:2,editable:true,text:'BEFOREAFTER'});
        assert.deepEqual(photoLayout.single,{mode:'single',heading:'Please see the Attached Picture',cells:1,pictures:1,editable:true,text:''});
        assert.deepEqual(photoLayout.none,{mode:'pair',heading:'',cells:0,pictures:0,editable:true,text:''});
        assert.equal(photoLayout.partial.pictures,1);assert.equal(photoLayout.partial.cells,2);assert.deepEqual(photoLayout.edited,photoLayout.single);
        console.log('PASS: '+name+' photo layout cards, before/after and single DOCX evidence, empty section omission and edit layout switching.');


        const legacyStatus=await page.evaluate(async()=>{
          const data={type:'DAILY-REPORT',date:'2026-12-07',company:'Test',branch:'Test',daily:'Routine checks',location:'T2',issue:'Card reader fault',action:'Inspected',status:'Defective',remarks:'Existing note',recommendation:'Replace'},original=await nrBuild(data,{},null,null),changed=await taMigrateDefectiveWord(original),z=await JSZip.loadAsync(await changed.arrayBuffer()),fields=Object.fromEntries(fieldGroups(xmlDoc(await z.file('word/document.xml').async('string'))).groups.map(g=>[g.field,String(g.original).slice((g.prefix||'').length).trim()]));
          const tech=await nrBuild({...data,type:'TECHNICAL-REPORT',mode:'DAMAGED',subject:'Card reader fault',causes:'Fault',remarks:''}, {},null,null),techChanged=await taMigrateDefectiveWord(tech),tz=await JSZip.loadAsync(await techChanged.arrayBuffer()),tf=taAnalyticsExtractFields([...xmlDoc(await tz.file('word/document.xml').async('string')).getElementsByTagNameNS(WORD_NS,'p')].map(nrWordText));
          return {status:fields.Status,remarks:fields.Remarks,techStatus:tf.Status,techRemarks:tf.Remarks,options:[...$('ndStatus').options].map(o=>o.value),legacy:taAnalyticsStatusKey('Defective'),condition:taWarrantyCondition([{status:'Resolved',remarks:TA_DEFECTIVE_REMARK}]).condition};
        });
        assert.equal(legacyStatus.status,'Resolved');assert.ok(legacyStatus.remarks.includes('Existing note')&&legacyStatus.remarks.includes('Defective'));assert.equal(legacyStatus.techStatus,'Resolved');assert.ok(legacyStatus.techRemarks.includes('Defective'));assert.deepEqual(legacyStatus.options,['','Resolved','Pending']);assert.equal(legacyStatus.legacy,'resolved');assert.equal(legacyStatus.condition,'Defective');
        console.log('PASS: '+name+' legacy Defective status migration preserves Remarks, normalizes analytics and protects warranty condition.');
        const technicalPresetCategory=await page.evaluate(async()=>{
          const base={subject:'GP20 NOT RESPONDING',causes:'Fault',action:'Checked',recommendation:'Replace',status:'',remarks:'Defective',mode:'DAMAGED'};
          const legacy=ntValidate([base])[0],saved=ntNormalize({...base,equipmentCategory:'GP20'}),normalized=ntValidate([saved])[0];
          const oldRead=taCategoryRead,oldReady=ntReady,oldSite=ntSite,oldRows=ntRows,oldMode=$('nrMode').value,oldCat=$('nrEquipmentCategory').value;
          let editorValue='',editorOptions=[],rendered=false,formCategory='',extracted='';
          try{
            taCategoryRead=async()=>({rows:[{name:'GP20',keywords:[]},{name:'UPS',keywords:[]}]});
            ntReady=true;ntSite='MCIA';ntRows=[saved];ntEditorOpen(saved);await taLoadCategorySelect($('ntEditEquipmentCategory'),'MCIA','GP20');
            editorValue=$('ntEditEquipmentCategory').value;editorOptions=[...$('ntEditEquipmentCategory').options].map(o=>o.value);
            ntExpanded=ntKey(saved.subject);ntRender();rendered=$('ntList').textContent.includes('Equipment Category')&&$('ntList').textContent.includes('GP20');
            taSetCategoryValue($('nrEquipmentCategory'),'GP20');formCategory=ntFormValues().equipmentCategory;
            const doc=await nrBuild({type:'TECHNICAL-REPORT',date:'2026-12-07',company:'Test',branch:'Test',location:'T2',mode:'DAMAGED',...saved}, {},null,null);
            extracted=(await ntExtract(doc)).equipmentCategory;
          }finally{ntEditorClose();ntExpanded=null;ntReady=oldReady;ntSite=oldSite;ntRows=oldRows;taCategoryRead=oldRead;$('nrMode').value=oldMode;taSetCategoryValue($('nrEquipmentCategory'),oldCat);}
          return {legacy:legacy.equipmentCategory,saved:normalized.equipmentCategory,changed:!ntSame(saved,{...saved,equipmentCategory:'UPS'}),editorValue,editorOptions,rendered,formCategory,extracted};
        });
        assert.deepEqual(technicalPresetCategory,{legacy:'',saved:'GP20',changed:true,editorValue:'GP20',editorOptions:['','GP20','UPS'],rendered:true,formCategory:'GP20',extracted:'GP20'});
        console.log('PASS: '+name+' technical Premade Subject equipment category persistence, legacy compatibility, editor options, list display and DOCX extraction.');

        const modeCategories=await page.evaluate(async()=>{
          const oldRead=taCategoryRead,oldRules=taReadInstallationCategories,master=[{name:'GP60',keywords:[]},{name:'PRINTER HEAD',keywords:[]},{name:'GP20',keywords:[]}],rules=[{name:'GP60',installation:true},{name:'PRINTER HEAD',installation:true},{name:'GP20',installation:false}],select=element('select');
          const values=()=>[...select.options].map(o=>o.value);
          try{
            taCategoryRead=async()=>({rows:master});taReadInstallationCategories=async()=>rules;
            await taLoadCategorySelect(select,'MCIA','GP20',{mode:'INSTALLATION'});const install=values(),reset=select.value,installLabel=select.options[0].textContent;
            select.value='GP60';await taLoadCategorySelect(select,'MCIA',undefined,{mode:'DAMAGED'});const trouble=values(),retained=select.value,troubleLabel=select.options[0].textContent;
            select.value='GP20';await taLoadCategorySelect(select,'MCIA',undefined,{mode:'INSTALLATION'});const resetAgain=select.value;
            select.value=TA_NON_WARRANTY_CATEGORY;await taLoadCategorySelect(select,'MCIA',undefined,{mode:'DAMAGED'});const noOther=select.value;
            await taLoadCategorySelect(select,'MCIA','LEGACY',{mode:'INSTALLATION',preserveExisting:true});const legacy=select.value,legacyFlag=select.selectedOptions[0].dataset.legacyCategory;
            await taLoadCategorySelect(select,'MCIA','',{mode:null});const daily=values(),dailyLabel=select.options[0].textContent;
            const otherEligible=taWarrantyCategoryTriggers({mode:'INSTALLATION',equipmentCategory:TA_NON_WARRANTY_CATEGORY},{name:TA_NON_WARRANTY_CATEGORY,installation:true});
            return {install,reset,trouble,retained,resetAgain,noOther,legacy,legacyFlag,daily,otherEligible,master:master.map(x=>x.name),installLabel,troubleLabel,dailyLabel};
          }finally{taCategoryRead=oldRead;taReadInstallationCategories=oldRules;}
        });
        assert.deepEqual(modeCategories,{install:['','GP60','PRINTER HEAD','OTHER / NON-WARRANTY EQUIPMENT'],reset:'',trouble:['','GP60','PRINTER HEAD','GP20'],retained:'GP60',resetAgain:'',noOther:'',legacy:'LEGACY',legacyFlag:'1',daily:['','GP60','PRINTER HEAD','GP20'],otherEligible:null,master:['GP60','PRINTER HEAD','GP20'],installLabel:'List of Warranty',troubleLabel:'List of Equipment',dailyLabel:'List of Equipment'});
        console.log('PASS: '+name+' mode-specific category options, selection reset, non-warranty installations and legacy preservation.');
        const presetModeFilter=await page.evaluate(()=>{
          const oldRows=ntRows,oldReady=ntReady,oldExpanded=ntExpanded,search=$('ntSearch'),filter=$('ntModeFilter'),oldSearch=search.value,oldFilter=filter.value;
          const base={causes:'',action:'Checked',recommendation:'',status:'',remarks:'',equipmentCategory:'GP20'};
          try{
            ntReady=true;ntRows=[{...base,subject:'GP20 INSTALLATION',mode:'INSTALLATION'},{...base,subject:'GP20 FAULT',mode:'DAMAGED'},{...base,subject:'UPS FAULT',mode:'DAMAGED',equipmentCategory:'UPS'},{...base,subject:'Legacy inspection',mode:''}];
            const names=()=>[...$('ntList').querySelectorAll('.nd-preset-head strong')].map(x=>x.textContent);
            search.value='';filter.value='';ntRender();const all=names().length;
            filter.value='INSTALLATION';filter.dispatchEvent(new Event('change'));const install=names();
            filter.value='DAMAGED';filter.dispatchEvent(new Event('change'));const troubleshoot=names();
            search.value='UPS';search.dispatchEvent(new Event('input'));const combined=names();
            filter.value='INSTALLATION';filter.dispatchEvent(new Event('change'));const empty=names().length===0&&$('ntList').textContent.includes('No matching presets');
            return {all,install,troubleshoot,combined,empty,options:[...filter.options].map(o=>o.textContent),sideBySide:filter.parentElement.contains(search)&&getComputedStyle(filter.parentElement).display==='grid'};
          }finally{ntRows=oldRows;ntReady=oldReady;ntExpanded=oldExpanded;search.value=oldSearch;filter.value=oldFilter;ntRender();}
        });
        assert.deepEqual(presetModeFilter,{all:4,install:['GP20 INSTALLATION'],troubleshoot:['GP20 FAULT','UPS FAULT'],combined:['UPS FAULT'],empty:true,options:['All Modes','Installation','Troubleshoot'],sideBySide:true});
        console.log('PASS: '+name+' premade subject side-by-side mode filter, combined search, counts and legacy compatibility.');
        const createPresetScope=await page.evaluate(async()=>{
          const old={rows:ntRows,ready:ntReady,site:ntSite,expanded:ntExpanded,mode:$('nrMode').value,type:$('nrType').value,filter:$('ntModeFilter').value,search:$('ntSearch').value,title:$('ntTitle').textContent,sites,read:ntRead,siteOptions:[...$('nrSite').children],siteValue:$('nrSite').value};
          const base={causes:'',action:'Checked',recommendation:'',status:'',remarks:'',equipmentCategory:'GP20'},rows=[{...base,subject:'GP20 INSTALLATION',mode:'INSTALLATION'},{...base,subject:'GP20 FAULT',mode:'DAMAGED'},{...base,subject:'Legacy inspection',mode:''}];
          const names=()=>[...$('ntList').querySelectorAll('.nd-preset-head strong')].map(x=>x.textContent),dialog=$('ntPremadeDialog'),open=$('ntPremadeOpen'),mode=$('nrMode'),filter=$('ntModeFilter');
          try{
            sites=['MCIA'];$('nrSite').replaceChildren(new Option('MCIA','MCIA'));$('nrSite').value='MCIA';$('nrType').value='TECHNICAL-REPORT';ntRead=async()=>rows;
            mode.value='';nrModeIndicator();const disabled=open.disabled;
            mode.value='INSTALLATION';nrModeIndicator();const enabled=!open.disabled;await open.onclick();const installation=names(),locked=filter.hidden&&filter.disabled&&dialog.open;
            filter.value='DAMAGED';ntRender();const cannotOverride=names();
            mode.value='DAMAGED';nrModeIndicator();const troubleshoot=names(),title=$('ntTitle').textContent.includes('Troubleshoot');
            dialog.close();await new Promise(r=>setTimeout(r,50));const reset=!filter.hidden&&dialog.dataset.createMode===undefined;
            return {disabled,enabled,installation,locked,cannotOverride,troubleshoot,title,reset};
          }finally{if(dialog.open)dialog.close();ntSetCreateModeScope(false);ntRows=old.rows;ntReady=old.ready;ntSite=old.site;ntExpanded=old.expanded;sites=old.sites;ntRead=old.read;$('nrSite').replaceChildren(...old.siteOptions);$('nrSite').value=old.siteValue;mode.value=old.mode;$('nrType').value=old.type;filter.value=old.filter;$('ntSearch').value=old.search;$('ntTitle').textContent=old.title;nrModeIndicator();ntRender();}
        });
        assert.deepEqual(createPresetScope,{disabled:true,enabled:true,installation:['GP20 INSTALLATION'],locked:true,cannotOverride:['GP20 INSTALLATION'],troubleshoot:['GP20 FAULT'],title:true,reset:true});
        console.log('PASS: '+name+' Create Report locks Premade Subject to selected mode, hides manual filter and excludes unclassified presets.');
        const retainPreset=await page.evaluate(async()=>{
          const oldRows=ntRows,oldReady=ntReady,oldSite=ntSite,oldWrite=ntWrite,oldRead=taCategoryRead,oldSearch=$('ntSearch').value,oldFilter=$('ntModeFilter').value;
          const p=ntNormalize({subject:'GP20 FAULT',mode:'DAMAGED',equipmentCategory:'GP20',action:'Checked'});let calls=0,baseline='';
          try{
            taCategoryRead=async()=>({rows:[{name:'GP20',keywords:[]}]});ntReady=true;ntSite='MCIA';ntRows=[p];$('ntSearch').value='GP20';$('ntModeFilter').value='DAMAGED';ntEditorOpen(p);
            ntWrite=async(site,entries,mode,remove,expected)=>{calls++;baseline=expected.action;return entries.map(x=>({...x,subject:x.subject.toUpperCase()}));};
            $('ntEditAction').value='First edit';await $('ntForm').onsubmit(new Event('submit'));const open=!$('ntEditorDialog').hidden&&ntEditing.action==='First edit';
            $('ntEditAction').value='Second edit';await $('ntForm').onsubmit(new Event('submit'));
            return {open,calls,baseline,search:$('ntSearch').value,mode:$('ntModeFilter').value,action:ntEditing.action};
          }finally{ntEditorClose();ntRows=oldRows;ntReady=oldReady;ntSite=oldSite;ntWrite=oldWrite;taCategoryRead=oldRead;$('ntSearch').value=oldSearch;$('ntModeFilter').value=oldFilter;ntRender();}
        });
        assert.deepEqual(retainPreset,{open:true,calls:2,baseline:'First edit',search:'GP20',mode:'DAMAGED',action:'Second edit'});
        console.log('PASS: '+name+' Premade Subject stays open and supports consecutive saves with refreshed revision baseline.');
        const analyticsAccess=await page.evaluate(async()=>{
          const oldOwner=taOwner,oldSites=sites,oldLibrary=library,oldCollect=taAnalyticsCollect,oldMigrate=taMigrateDefectiveReports,select=$('taWorkspaceSite'),oldOptions=[...select.options].map(o=>o.cloneNode(true)),oldValue=select.value,dialog=$('taWorkspaceDialog');
          try{
            taOwner=()=> 'analytics-access-fixture';sites=['MCIA'];library=[];select.replaceChildren(new Option('MCIA','MCIA'));select.value='MCIA';
            let migrations=0;taMigrateDefectiveReports=async()=>{migrations++;throw Error('Conversion unavailable');};
            taAnalyticsCollect=async()=>[{r:{name:'legacy.docx'},type:'DAILY-REPORT',date:'2026-12-07',issue:'Reader fault',status:'Resolved',legacyDefective:true,verified:true,equipment:'GP20',location:'T2'}];
            await taWorkspaceIncidents('analytics');const host=$('taWorkspaceBody'),ready=!!host.querySelector('.ta-analytics-content'),button=[...host.querySelectorAll('button')].find(b=>b.textContent==='Update legacy reports'),before=migrations;
            await button.onclick();return {ready,before,after:migrations,stillOpen:dialog.open&&!!host.querySelector('.ta-analytics-content'),error:host.textContent.includes('Conversion unavailable')};
          }finally{if(dialog.open)dialog.close();taOwner=oldOwner;sites=oldSites;library=oldLibrary;taAnalyticsCollect=oldCollect;taMigrateDefectiveReports=oldMigrate;select.replaceChildren(...oldOptions);select.value=oldValue;}
        });
        assert.deepEqual(analyticsAccess,{ready:true,before:0,after:1,stillOpen:true,error:true});
        console.log('PASS: '+name+' Analytics opens independently of legacy conversion and remains usable after migration failure.');
        const weeklyStatus=await page.evaluate(async()=>{const file=await wmBuildWorkbook({date:'2026-12-07',company:'Test',branch:'Test',entries:[{date:'2026-12-07',location:'T2 RENT A CAR ENTRANCE — LONG LOCATION',concern:'UPS',details:'Checked',finding:'Tested',remarks:'Pending',recommendation:'Monitor'}]});const zip=await JSZip.loadAsync(await file.arrayBuffer()),doc=new DOMParser().parseFromString(await zip.file('xl/worksheets/sheet1.xml').async('string'),'application/xml');const cells=[...doc.getElementsByTagName('c')],value=ref=>cells.find(c=>c.getAttribute('r')===ref)?.textContent;return {headers:['A','B','C','D','E','F','G'].map(c=>value(c+'6')),status:value('F7'),location:value('B7'),locationStyle:cells.find(c=>c.getAttribute('r')==='B7')?.getAttribute('s'),formLabel:document.querySelector('label[for="wmRemarks"]').textContent};});
        assert.deepEqual(weeklyStatus,{headers:['DATE','LOCATION','CONCERN','DETAILS','FINDINGS','STATUS','RECOMMENDATION'],status:'Pending',location:'T2 RENT A CAR ENTRANCE — LONG LOCATION',locationStyle:'6',formLabel:'Status'});
        console.log('PASS: '+name+' weekly monitoring Excel status header and retained value.');
        const excelEdit=await page.evaluate(async()=>{
          const file=await wmBuildWorkbook({date:'2026-12-07',company:'Test',branch:'Test',entries:[{date:'2026-12-07',location:'Gate',concern:'UPS',details:'Checked',finding:'Tested',remarks:'Pending',recommendation:'Monitor'}],pendingSnapshot:{rows:[{date:'2026-12-07',location:'Gate',details:'Fault',remarks:'Open',status:'Pending'}],unreadable:0,asOf:'2026-12-07'}});
          const original=await JSZip.loadAsync(await file.arrayBuffer()),changes=new Map([['one',{path:'xl/worksheets/sheet1.xml',ref:'D7',value:'Edited <&> detail'}],['two',{path:'xl/worksheets/sheet2.xml',ref:'D7',value:'Follow up'}]]);
          const blob=await excelEditedWorkbook(file,changes),edited=await JSZip.loadAsync(await blob.arrayBuffer()),cell=async(zip,path,ref)=>{const doc=new DOMParser().parseFromString(await zip.file(path).async('string'),'application/xml');return [...doc.getElementsByTagNameNS('*','c')].find(n=>n.getAttribute('r')===ref)?.textContent;};
          const a='xl/worksheets/sheet1.xml',b='xl/worksheets/sheet2.xml';return {main:await cell(edited,a,'D7'),pending:await cell(edited,b,'D7'),original:await cell(original,b,'D7'),sameStyles:await original.file('xl/styles.xml').async('string')===await edited.file('xl/styles.xml').async('string'),sameWorkbook:await original.file('xl/workbook.xml').async('string')===await edited.file('xl/workbook.xml').async('string')};
        });
        assert.deepEqual(excelEdit,{main:'Edited <&> detail',pending:'Follow up',original:'Open',sameStyles:true,sameWorkbook:true});
        console.log('PASS: '+name+' Excel editing preserves both worksheets, styles and original bytes.');
        const excelInPlace=await page.evaluate(async()=>{
          const site='MCIA',date='2026-12-07',parent=pathFor({site,date,type:'WEEKLY-MONITORING'}).join('/'),name=reportBase({site,date,type:'WEEKLY-MONITORING'})+'.xlsx',path=parent+'/'+name;
          const data={site,date,company:'Test',branch:'Test',entries:[{date,location:'Gate',concern:'UPS',details:'Checked',finding:'Tested',remarks:'Pending',recommendation:'Monitor'}],pendingSnapshot:{rows:[{date,location:'Gate',details:'Fault',remarks:'Open',status:'Pending'}],unreadable:0,asOf:date}};
          const file=await wmBuildWorkbook(data),zip=await JSZip.loadAsync(await file.arrayBuffer()),main='xl/worksheets/sheet1.xml',pending='xl/worksheets/sheet2.xml';
          const getCells=async(z,p,r)=>{const d=new DOMParser().parseFromString(await z.file(p).async('string'),'application/xml');return [...d.getElementsByTagNameNS('*','c')].filter(c=>c.getAttribute('r')?.match(new RegExp('^[A-Z]+'+r+'$')));};
          const base=(await getCells(zip,main,7)).map(c=>c.textContent),basePending=(await getCells(zip,pending,7)).map(c=>c.textContent);
          const changes=new Map([['one',{path:main,ref:'D7',value:'',sheet:'Weekly Monitoring',row:7,col:3,rowValues:base}],['two',{path:pending,ref:'D7',value:'Updated',sheet:'Pending Issues',row:7,col:3,rowValues:basePending}]]);
          const blob=await excelEditedWorkbook(file,changes),edited=await JSZip.loadAsync(await blob.arrayBuffer()),cleared=(await getCells(edited,main,7))[3];
          const current={path,parent,name,kind:'file',id:'same-id',modified:2,blob:file},ledgerPath=site+'/'+WM_LEDGER,ledger={version:1,sources:{},weeks:{[date]:{manual:[],file:{id:current.id,name,modified:2}}}},ledgerRec={path:ledgerPath,parent:site,name:WM_LEDGER,kind:'file',id:'ledger',modified:1,blob:new Blob([JSON.stringify(ledger)])},map=new Map([[path,current],[ledgerPath,ledgerRec]]);
          const req=result=>{const r={};queueMicrotask(()=>{r.result=result;r.onsuccess?.();});return r;},store={getMeta:k=>req(map.get(k)),get:k=>req(map.get(k)),put:v=>{map.set(v.path,v);return req(v);},add:()=>{throw Error('Unexpected new file');}};
          const next=await excelUpdateExisting(store,{path,site,handle:{id:current.id,modified:2}},blob,changes),saved=await wmReadLedger(store,site),edits=saved.data.weeks[date].excelEdits;
          const rebuilt=await wmBuildWorkbook({...data,excelEdits:edits}),rebuiltZip=await JSZip.loadAsync(await rebuilt.arrayBuffer()),clearedAgain=(await getCells(rebuiltZip,main,7))[3],pendingAgain=(await getCells(rebuiltZip,pending,7))[3];
          let stale=false;try{await excelUpdateExisting(store,{path,site,handle:{id:current.id,modified:2}},blob,changes);}catch{stale=true;}
          return {sameId:next.id===current.id,samePath:next.path===path,count:map.size,linked:saved.data.weeks[date].file.modified===next.modified,empty:!cleared.hasAttribute('t')&&!cleared.children.length,rebuiltEmpty:!clearedAgain.children.length,pending:pendingAgain.textContent,stale};
        });
        assert.deepEqual(excelInPlace,{sameId:true,samePath:true,count:2,linked:true,empty:true,rebuiltEmpty:true,pending:'Updated',stale:true});
        console.log('PASS: '+name+' in-place Excel save, true blank cell, retained weekly edits, unchanged file count and stale-write protection.');
        const excelCompact=await page.evaluate(async()=>{
          const date='2026-12-07',entries=['First','Delete me','Third','Fourth'].map((location,i)=>({date,location,concern:'Issue '+i,details:'Detail '+i,finding:'Checked',remarks:'Pending',recommendation:'Monitor'})),rows=entries.map(e=>({date,location:e.location,details:e.concern,remarks:e.finding,status:'Pending'}));
          const data={date,company:'Test',branch:'Test',entries,pendingSnapshot:{rows,unreadable:0,asOf:date}},file=await wmBuildWorkbook(data),original=await JSZip.loadAsync(await file.arrayBuffer()),main='xl/worksheets/sheet1.xml',pending='xl/worksheets/sheet2.xml';
          const doc=async(z,path)=>new DOMParser().parseFromString(await z.file(path).async('string'),'application/xml');
          const row=(d,r)=>[...d.getElementsByTagNameNS('*','c')].filter(c=>c.getAttribute('r')?.match(new RegExp('^[A-Z]+'+r+'$')));
          const val=(d,r)=>row(d,r).map(c=>c.textContent);
          const m=await doc(original,main),p=await doc(original,pending),changes=new Map();
          for(const [path,sheet,d] of [[main,'Weekly Monitoring',m],[pending,'Pending Issues',p]])for(const [col,c] of row(d,8).entries()){changes.set(path+col,{path,ref:c.getAttribute('r'),value:'',sheet,row:8,col,rowValues:val(d,8)});}
          // A partly blank row stays; a fully blank row moves behind the last nonempty row.
          changes.set('partial',{path:main,ref:'D9',value:'',sheet:'Weekly Monitoring',row:9,col:3,rowValues:val(m,9)});
          const blob=await excelEditedWorkbook(file,changes),edited=await JSZip.loadAsync(await blob.arrayBuffer()),em=await doc(edited,main),ep=await doc(edited,pending);
          const week={};wmRememberExcelEdits(week,changes);
          const regen=await JSZip.loadAsync(await (await wmBuildWorkbook({...data,excelEdits:week.excelEdits})).arrayBuffer()),rm=await doc(regen,main),rp=await doc(regen,pending);
          const oldGap=await doc(original,main);for(const c of row(oldGap,8)){c.replaceChildren();c.removeAttribute('t');}original.file(main,new XMLSerializer().serializeToString(oldGap));const oldFile=await original.generateAsync({type:'blob'}),fixed=await JSZip.loadAsync(await (await excelEditedWorkbook(oldFile,new Map(),[main])).arrayBuffer()),fm=await doc(fixed,main);
          const protectedDoc=await doc(original,main),formula=protectedDoc.createElementNS(excelEditNS,'f');formula.textContent='1+1';row(protectedDoc,9)[3].append(formula);const formulaProtected=!excelCompactRows(protectedDoc);
          return {main:[val(em,7)[1],val(em,8)[1],val(em,9)[1]],partial:val(em,8)[3],blank:val(em,10).every(v=>v===''),pending:[val(ep,7)[1],val(ep,8)[1],val(ep,9)[1]],rebuilt:[val(rm,8)[1],val(rm,8)[3],val(rp,8)[1]],oldGap:val(fm,8)[1],header:val(em,6)[0],formulaProtected,styles:await original.file('xl/styles.xml').async('string')===await edited.file('xl/styles.xml').async('string')};
        });
        assert.deepEqual(excelCompact,{main:['First','Third','Fourth'],partial:'',blank:true,pending:['First','Third','Fourth'],rebuilt:['Third','','Third'],oldGap:'Third',header:'DATE',formulaProtected:true,styles:true});
        console.log('PASS: '+name+' fully cleared Excel rows shift up, partial rows stay, old gaps repair, regeneration retains edits and formula worksheets are protected.');
        const recovery=await page.evaluate(async()=>{
          const site='MCIA',monday='2026-12-07',q={site,date:monday,type:'WEEKLY-MONITORING'},parent=pathFor(q).join('/'),name=reportBase(q)+'.xlsx',original={path:parent+'/'+name,parent,name,kind:'file',id:'original',modified:2,blob:new Blob(['original content'])},map=new Map([[original.path,original]]);
          const req=fn=>{const r={};queueMicrotask(()=>{try{r.result=fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();}});return r;};
          const store={getMeta:k=>req(()=>map.get(k)),add:r=>req(()=>{if(map.has(r.path))throw Error('duplicate');map.set(r.path,r);}),put:r=>req(()=>map.set(r.path,r)),delete:k=>req(()=>map.delete(k)),index:()=>({getAll:p=>req(()=>[...map.values()].filter(x=>x.parent===p))})};
          const ledger={version:1,sources:{},weeks:{[monday]:{manual:[{date:monday,location:'T2',concern:'UPS',details:'Checked',finding:'Tested',remarks:'Pending',recommendation:'Monitor'}],file:{name,id:'original',modified:1}}}};
          const snapshot={rows:[],unreadable:0,asOf:monday};
          const stale=await wmTrustedFile(store,parent,ledger.weeks[monday]),saved=await wmRecoverUnverifiedWeek(store,site,ledger,monday,snapshot),copy=map.get(parent+'/'+saved),zip=await JSZip.loadAsync(await copy.blob.arrayBuffer()),book=await zip.file('xl/workbook.xml').async('string');
          const empty=await wmRecoverUnverifiedWeek(store,site,{sources:{},weeks:{}},monday,snapshot);
          return {stale:stale===null,preserved:map.get(original.path)===original,distinct:copy.id!==original.id&&saved!==name,linked:ledger.weeks[monday].file.id===copy.id,sheets:book.includes('name="Pending Issues"')&&book.includes('name="Weekly Monitoring"'),empty:empty===null};
        });
        assert.deepEqual(recovery,{stale:true,preserved:true,distinct:true,linked:true,sheets:true,empty:true});
        console.log('PASS: '+name+' unverified weekly link recovery preserves the original and creates a linked two-sheet workbook.');
        const legacyWeekly=await page.evaluate(async()=>{
          const site='MCIA',monday='2026-12-07',data={site,date:monday,type:'WEEKLY-MONITORING',entries:[],pendingSnapshot:{rows:[],unreadable:0,asOf:monday}},parent=pathFor(data).join('/'),name=reportBase(data)+'.xlsx';
          const file=await wmBuildWorkbook(data),zip=await JSZip.loadAsync(await file.arrayBuffer()),original=await zip.file('xl/worksheets/sheet1.xml').async('string');
          const already=(await wmUpgradeLegacyWorkbook(file,data)).existing;
          for(const [p,re] of [['xl/workbook.xml',/<sheet name="Pending Issues"[^>]*\/>/],['xl/_rels/workbook.xml.rels',/<Relationship Id="rId3"[^>]*\/>/],['[Content_Types].xml',/<Override PartName="\/xl\/worksheets\/sheet2.xml"[^>]*\/>/]])zip.file(p,(await zip.file(p).async('string')).replace(re,''));
          zip.remove('xl/worksheets/sheet2.xml');
          zip.file('xl/workbook.xml',(await zip.file('xl/workbook.xml').async('string')).replace('rId1','rId9'));
          zip.file('xl/_rels/workbook.xml.rels',(await zip.file('xl/_rels/workbook.xml.rels').async('string')).replace('rId1','rId9'));
          const legacy=await zip.generateAsync({type:'blob'}),source={kind:'file',id:'legacy',modified:2,name,parent,path:parent+'/'+name,blob:legacy},map=new Map([[source.path,source]]);
          const req=fn=>{const r={};queueMicrotask(()=>{try{r.result=fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();}});return r;};
          const store={get:k=>req(()=>map.get(k)),getMeta:k=>req(()=>map.get(k)),getAll:()=>req(()=>[...map.values()]),add:r=>req(()=>{if(map.has(r.path))throw Error('duplicate');map.set(r.path,r);}),index:()=>({getAll:p=>req(()=>[...map.values()].filter(x=>x.parent===p))})};
          const ledger={version:1,sources:{},weeks:{[monday]:{manual:[],file:{name,id:'old',modified:1}}}},week=ledger.weeks[monday];
          const movedParent=site+'/2025/01/Weekly Monitoring',moved={...source,parent:movedParent,path:movedParent+'/'+name},other={...moved,path:'OTHER/2025/01/Weekly Monitoring/'+name,id:'other'},duplicate={...moved,path:site+'/2025/02/Weekly Monitoring/'+name,id:'duplicate'};
          if(wmRecoveryMatch([moved,other],parent,week,reportBase(data)).source!==moved)throw Error('Moved workbook not recovered');
          if(wmRecoveryMatch([moved,duplicate],parent,week,reportBase(data)).source!==null)throw Error('Ambiguous workbook accepted');
          if(wmRecoveryMatch([other],parent,week,reportBase(data)).source!==null)throw Error('Cross-site workbook accepted');
          const missing=wmRecoveryMatch([],parent,week,reportBase(data)),ambiguous=wmRecoveryMatch([moved,duplicate],parent,week,reportBase(data));
          const originalLink=JSON.stringify(week.file);
          if(wmInactiveReference(week,ambiguous,[],{skipped:[]})||wmInactiveReference(week,missing,[{date:monday}],{skipped:[]})||wmInactiveReference(week,missing,[],{skipped:['unreadable.docx']}))throw Error('Active or uncertain reference marked inactive');
          if(!wmInactiveReference(week,missing,[],{skipped:[]})||week.recoveryState!=='inactive-missing'||JSON.stringify(week.file)!==originalLink||wmInactiveReference(week,missing,[],{skipped:[]}))throw Error('Inactive reference preservation or idempotence failed');
          map.delete(source.path);map.set(moved.path,moved);
          const found=await wmRecoverySource(store,parent,week,reportBase(data)),outcome=await wmRecoverLegacyWorkbook(store,site,ledger,monday,parent,found,data.pendingSnapshot),copy=map.get(week.legacyRecovery.output.path),checked=await JSZip.loadAsync(await copy.blob.arrayBuffer());
          return {already,outcome,original:map.get(moved.path)===moved,bytes:await checked.file('xl/worksheets/sheet1.xml').async('string')===original,hasPending:(await wmUpgradeLegacyWorkbook(copy.blob,data)).existing,repeat:await wmLegacyRecoveryCurrent(store,parent,week),unlinked:week.file.id==='old'&&!week.recoveryState};
        });
        assert.deepEqual(legacyWeekly,{already:true,outcome:'copied',original:true,bytes:true,hasPending:true,repeat:true,unlinked:true});
        console.log('PASS: '+name+' legacy workbook recovery without ledger rows, original sheet bytes preserved, no duplicate copies.');


        const pendingWorkbook=await page.evaluate(async()=>{
          const oldOwner=taOwner;taOwner=()=> 'fixture-owner';
          try{
           const daily={type:'DAILY-REPORT',date:'2026-10-01',company:'Test',branch:'Test',daily:'Checks',location:'T2 Entry',issue:'Printer fault',action:'Inspect',status:'Pending',remarks:'Awaiting parts',recommendation:'Monitor'};
           const tech={type:'TECHNICAL-REPORT',date:'2026-12-07',mode:'DAMAGED',company:'Test',branch:'Test',subject:'UPS fault',location:'T1 Exit',causes:'Power issue',action:'Inspect',status:'Pending',remarks:'Check & verify',recommendation:'Monitor'};
           const make=async(data,site,id)=>{const blob=await nrBuild(data,{},null,null),name='TR-'+data.date+'-'+site+'-'+id+'.docx',path=[site,data.date.slice(0,4),data.date.slice(5,7),data.type,name].join('/');return {kind:'file',id,path,name,parent:path.slice(0,path.lastIndexOf('/')),modified:Date.now(),blob};};
           const d=await make(daily,'MCIA','daily'),t=await make(tech,'MCIA','tech'),resolved=await make({...daily,status:'Resolved'},'MCIA','resolved'),other=await make(daily,'PANGLAO','other');
           const pdf={...d,id:'pdf',name:d.name.replace('.docx','.pdf'),path:d.path.replace('.docx','.pdf'),blob:new Blob(['PDF'])};
           const orphan={...pdf,id:'orphan',name:'TR-2026-12-07-MCIA-orphan.pdf',path:pdf.parent+'/TR-2026-12-07-MCIA-orphan.pdf'};
           const records=[d,t,resolved,other,pdf,orphan],snapshot=await wmPendingSnapshot({},'MCIA',records);
           const data={site:'MCIA',type:'WEEKLY-MONITORING',date:'2026-12-07',company:'Test',branch:'Test',entries:[],pendingSnapshot:snapshot};
           const file=await wmBuildWorkbook(data),zip=await JSZip.loadAsync(await file.arrayBuffer()),sheet=await zip.file('xl/worksheets/sheet2.xml').async('string'),xml=new DOMParser().parseFromString(sheet,'application/xml'),get=ref=>[...xml.getElementsByTagName('c')].find(c=>c.getAttribute('r')===ref)?.textContent;
           const book=await zip.file('xl/workbook.xml').async('string'),rels=await zip.file('xl/_rels/workbook.xml.rels').async('string'),types=await zip.file('[Content_Types].xml').async('string');
           const original=await zip.file('xl/worksheets/sheet1.xml').async('string');zip.remove('xl/worksheets/sheet2.xml');zip.file('xl/workbook.xml',book.replace('<sheet name="Pending Issues" sheetId="2" r:id="rId3"/>',''));zip.file('xl/_rels/workbook.xml.rels',rels.replace(/<Relationship Id="rId3"[^>]*\/>/,''));zip.file('[Content_Types].xml',types.replace(/<Override PartName="\/xl\/worksheets\/sheet2.xml"[^>]*\/>/,''));
           await wmAttachPendingSheet(zip,data);const unchanged=original===await zip.file('xl/worksheets/sheet1.xml').async('string');
           let duplicateBlocked=false;try{await wmAttachPendingSheet(zip,data);}catch{duplicateBlocked=true;}
           const updated=await wmPendingSnapshot({},'MCIA',[await make({...daily,status:'Resolved'},'MCIA','daily'),t,other]);
           const refreshed=await wmUpgradeLegacyWorkbook(file,{...data,pendingSnapshot:updated},true),liveZip=await JSZip.loadAsync(await refreshed.blob.arrayBuffer()),liveSheet=await liveZip.file('xl/worksheets/sheet2.xml').async('string');
           const unchangedAgain=await wmUpgradeLegacyWorkbook(refreshed.blob,{...data,pendingSnapshot:updated},true);
           if(!refreshed.changed||!liveSheet.includes('UPS fault')||liveSheet.includes('Printer fault')||await liveZip.file('xl/worksheets/sheet1.xml').async('string')!==original||unchangedAgain.changed)throw Error('Live pending sheet replacement failed');
           const parent=pathFor(data).join('/'),name=reportBase(data)+'.xlsx',weekly={path:parent+'/'+name,parent,name,kind:'file',id:'week',modified:1,blob:file};
           const ledger={version:1,sources:{},weeks:{[data.date]:{manual:[],file:{name,id:weekly.id,modified:weekly.modified},detailsVersion:WM_DETAILS_VERSION,pendingSheetVersion:WM_PENDING_VERSION}}};
           const ledgerPath='MCIA/'+WM_LEDGER,ledgerFile={path:ledgerPath,parent:'MCIA',name:WM_LEDGER,kind:'file',id:'ledger',modified:1,blob:new Blob([JSON.stringify(ledger)])};
           const map=new Map([[weekly.path,weekly],[ledgerPath,ledgerFile],['MCIA',{path:'MCIA',kind:'directory'}],[d.path,d],[t.path,t]]);
           const req=fn=>{const r={};queueMicrotask(()=>{try{r.result=fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();}});return r;};
           const store={get:p=>req(()=>map.get(p)),getMeta:p=>req(()=>map.get(p)),getAll:()=>req(()=>[...map.values()]),put:r=>req(()=>map.set(r.path,r)),add:r=>req(()=>{if(map.has(r.path))throw Error('duplicate');map.set(r.path,r);}),delete:p=>req(()=>map.delete(p)),index:()=>({getAll:p=>req(()=>[...map.values()].filter(r=>r.parent===p))})};
           const resolvedTech=await make({...tech,status:'Resolved'},'MCIA','tech');map.set(t.path,resolvedTech);
           await window.techWeeklyOnWrite(store,[resolvedTech],[]);
           const syncedZip=await JSZip.loadAsync(await map.get(weekly.path).blob.arrayBuffer()),syncedSheet=await syncedZip.file('xl/worksheets/sheet2.xml').async('string');
           if(syncedSheet.includes('UPS fault')||!syncedSheet.includes('Printer fault')||await syncedZip.file('xl/worksheets/sheet1.xml').async('string')!==original)throw Error('Technical report resolution did not refresh existing workbook');
           map.set(t.path,t);await window.techWeeklyOnWrite(store,[t],[]);
           const reopenedZip=await JSZip.loadAsync(await map.get(weekly.path).blob.arrayBuffer());
           if(!(await reopenedZip.file('xl/worksheets/sheet2.xml').async('string')).includes('UPS fault'))throw Error('Pending technical report did not reappear');
           const newDaily=await make({...daily,date:'2026-12-08',issue:'New daily incident',daily:'Inspection',remarks:'New remark'},'MCIA','new-daily');
           map.set(newDaily.path,newDaily);await window.techWeeklyOnWrite(store,[newDaily],[]);
           const syncedLedger=(await wmReadLedger(store,'MCIA')).data,newWeek=syncedLedger.weeks['2026-12-07'];
           const newWeekly=map.get(parent+'/'+newWeek.file.name);if(!newWeekly.weeklyDailyRevision||newWeekly.id!==weekly.id)throw Error('Existing workbook did not receive a Daily Report notice revision');const newZip=await JSZip.loadAsync(await newWeekly.blob.arrayBuffer());
           if(!(await newZip.file('xl/worksheets/sheet1.xml').async('string')).includes('New daily incident')||!(await newZip.file('xl/worksheets/sheet2.xml').async('string')).includes('New daily incident'))throw Error('New Daily Report did not reach both worksheets');
           const missed=await make({...daily,date:'2026-12-09',issue:'Missed daily incident',daily:'Inspection'},'MCIA','missed-daily');
           map.set(missed.path,missed);const repaired=await wmReconcileDailyReports(store,'MCIA',syncedLedger,[...map.values()]);
           if(!repaired.affected.has('2026-12-07')||!wmRows(syncedLedger,'2026-12-07').some(row=>row.concern==='Missed daily incident'))throw Error('Missed Daily Report not recovered');
           const again=await wmReconcileDailyReports(store,'MCIA',syncedLedger,[...map.values()]);if(again.changed)throw Error('Daily reconciliation not idempotent');
           const empty=await make({...daily,date:'2026-12-10',location:'T1 and T2 Parking Area',daily:'Routine barrier inspection',issue:'',action:'',remarks:'',recommendation:'',status:'',emptyReport:true},'MCIA','empty-daily');
           map.set(empty.path,empty);const oldEntry=wmEntry({date:'2026-12-10',location:'T1 and T2 Parking Area',details:'Routine barrier inspection',remarks:'No Issue'});syncedLedger.sources[empty.id]={modified:empty.modified,entry:oldEntry,readerVersion:2};
           const emptyRepair=await wmReconcileDailyReports(store,'MCIA',syncedLedger,[...map.values()]),emptyRows=wmRows(syncedLedger,'2026-12-07'),entry=syncedLedger.sources[empty.id].entry;
           if(!emptyRepair.affected.has('2026-12-07')||!entry?.emptyDailyReport||emptyRows.some(r=>r.date==='2026-12-10')||['location','concern','details','finding','remarks','recommendation'].some(k=>entry[k]))throw Error('Explicit empty Daily Report was not omitted');
           syncedLedger.sources[empty.id].readerVersion=3;const dateOnlyRepair=await wmReconcileDailyReports(store,'MCIA',syncedLedger,[...map.values()]);if(!dateOnlyRepair.affected.has('2026-12-07'))throw Error('Previously generated date-only row was not scheduled for removal');
           const emptyWorkbook=await wmBuildWorkbook({...data,entries:emptyRows}),emptyZip=await JSZip.loadAsync(await emptyWorkbook.arrayBuffer()),emptySheet=xmlDoc(await emptyZip.file('xl/worksheets/sheet1.xml').async('string')),emptyRow=[...emptySheet.getElementsByTagNameNS('*','row')].find(r=>[...r.getElementsByTagNameNS('*','c')].some(c=>c.getAttribute('r')?.startsWith('A')&&c.textContent==='12-10-2026'));
           if(emptyRow)throw Error('Empty report worksheet retained the service date');
           if(!emptyRows.some(r=>r.concern==='New daily incident')||!emptyRows.some(r=>r.concern==='Missed daily incident'))throw Error('Nonempty daily entries lost during empty report migration');
           if((await wmReconcileDailyReports(store,'MCIA',syncedLedger,[...map.values()])).changed)throw Error('Empty report migration not idempotent');
           // Close unrelated outstanding incidents before testing the last-Daily deletion behavior.
           const closedDaily=await make({...daily,status:'Resolved'},'MCIA','daily');map.set(d.path,closedDaily);map.set(t.path,resolvedTech);await window.techWeeklyOnWrite(store,[closedDaily,resolvedTech],[]);
           // Exercise the real transaction hook with multiple same-week Daily Reports.
           await window.techWeeklyOnWrite(store,[missed,empty],[]);
           const deletionLedger=(await wmReadLedger(store,'MCIA')).data,deletionPath=parent+'/'+deletionLedger.weeks['2026-12-07'].file.name;
           const beforeDeleteRevision=map.get(deletionPath).weeklyDailyRevision;map.delete(newDaily.path);await window.techWeeklyOnWrite(store,[],[newDaily]);if(map.get(deletionPath)?.weeklyDailyRevision!==beforeDeleteRevision)throw Error('Daily deletion changed notice revision');
           if(!map.has(deletionPath))throw Error('Workbook deleted while another Daily Report exists');
           const remainingLedger=(await wmReadLedger(store,'MCIA')).data,removalPath=parent+'/'+remainingLedger.weeks['2026-12-07'].file.name;
           map.delete(missed.path);await window.techWeeklyOnWrite(store,[],[missed]);
           if(!map.has(removalPath))throw Error('Workbook deleted while tagged empty Daily Report remains');
           map.delete(empty.path);await window.techWeeklyOnWrite(store,[],[empty]);
           if(map.has(removalPath)||(await wmReadLedger(store,'MCIA')).data.weeks['2026-12-07'])throw Error('Last Daily Report deletion did not remove generated workbook');
           const protectedLedger={version:1,sources:{},weeks:{[data.date]:{manual:[],manualCreated:true,file:{name:weekly.name,id:weekly.id,modified:weekly.modified}}}};
           map.set(weekly.path,weekly);if(await wmRemoveEmptyLinkedWeek(store,'MCIA',protectedLedger,data.date,[...map.values()])||!map.has(weekly.path))throw Error('Manual workbook not protected');
           protectedLedger.weeks[data.date].manualCreated=false;protectedLedger.weeks[data.date].file.modified=999;if(await wmRemoveEmptyLinkedWeek(store,'MCIA',protectedLedger,data.date,[...map.values()])||!map.has(weekly.path))throw Error('Unverified workbook not protected');
           // A tagged empty Daily Report creates a real workbook with blank data cells, even when it is the first report of the week.
           const emptyOnly=await make({...daily,date:'2026-12-14',location:'Parking area',daily:'Routine inspection',issue:'',action:'',remarks:'',recommendation:'',status:'',emptyReport:true},'MCIA','empty-only');
           map.set(emptyOnly.path,emptyOnly);await window.techWeeklyOnWrite(store,[emptyOnly],[]);
           const emptyLedger=(await wmReadLedger(store,'MCIA')).data,emptyLink=emptyLedger.weeks['2026-12-14']?.file;
           if(!emptyLink)throw Error('Empty-only Daily Report did not create weekly workbook');
           const emptyPath=pathFor({site:'MCIA',type:'WEEKLY-MONITORING',date:'2026-12-14'}).join('/')+'/'+emptyLink.name;
           const blankZip=await JSZip.loadAsync(await map.get(emptyPath).blob.arrayBuffer()),blankDoc=xmlDoc(await blankZip.file('xl/worksheets/sheet1.xml').async('string'));
           const blankCells=[...blankDoc.getElementsByTagNameNS('*','c')],blankHeaders=blankCells.filter(c=>/^[A-G]6$/.test(c.getAttribute('r'))).map(c=>c.textContent);
           if(JSON.stringify(blankHeaders)!==JSON.stringify(['DATE','LOCATION','CONCERN','DETAILS','FINDINGS','STATUS','RECOMMENDATION'])||blankCells.filter(c=>Number(c.getAttribute('r').slice(1))>=7).some(c=>c.textContent))throw Error('Empty-only workbook must retain headers and no data');
           const secondEmpty=await make({...daily,date:'2026-12-15',location:'Parking area',daily:'Routine inspection',issue:'',action:'',remarks:'',recommendation:'',status:'',emptyReport:true},'MCIA','empty-second');
           const firstEmptyRevision=map.get(emptyPath).weeklyDailyRevision;map.set(secondEmpty.path,secondEmpty);await window.techWeeklyOnWrite(store,[secondEmpty],[]);if(!firstEmptyRevision||map.get(emptyPath).weeklyDailyRevision===firstEmptyRevision)throw Error('New No Issue Daily Report did not advance notice revision');
           if((await wmReadLedger(store,'MCIA')).data.weeks['2026-12-14'].file.id!==emptyLink.id)throw Error('Empty-only week duplicated');
           map.delete(emptyOnly.path);await window.techWeeklyOnWrite(store,[],[emptyOnly]);if(!map.has(emptyPath))throw Error('Empty-only workbook removed too early');
           map.delete(secondEmpty.path);await window.techWeeklyOnWrite(store,[],[secondEmpty]);if(map.has(emptyPath))throw Error('Last empty report deletion failed');
           const priorEmpty=await make({...daily,date:'2026-12-21',location:'Parking area',daily:'Routine inspection',issue:'',action:'',remarks:'',recommendation:'',status:'',emptyReport:true},'MCIA','empty-prior');
           map.set(priorEmpty.path,priorEmpty);const priorLedger=(await wmReadLedger(store,'MCIA')).data;priorLedger.sources[priorEmpty.id]={modified:priorEmpty.modified,entry:await wmReadDaily(store,priorEmpty),readerVersion:WM_DAILY_READER_VERSION};
           const backfill=await wmReconcileDailyReports(store,'MCIA',priorLedger,[...map.values()]);
           if(!backfill.affected.has('2026-12-21'))throw Error('Previously skipped empty-only week not scheduled for recovery');
           await wmSaveWeek(store,'MCIA',priorLedger,'2026-12-21',snapshot);
           if(wmDailyNeedsReconcile(priorEmpty,priorLedger))throw Error('Empty-only backfill not idempotent');
           // A second site with no Daily Reports must get a current-week workbook from a pending Technical Report alone.
           const park='PARKMALL',current=localDate(),monday=wmWeekStart(current),parkTech=await make({...tech,date:current,subject:'Parkmall barrier fault'},park,'park-tech');
           map.set(park,{path:park,kind:'directory'});map.set(parkTech.path,parkTech);
           const mciaBefore=JSON.stringify((await wmReadLedger(store,'MCIA')).data);
           await window.techWeeklyOnWrite(store,[parkTech],[]);
           const parkLedger=(await wmReadLedger(store,park)).data,parkLink=parkLedger.weeks[monday]?.file;
           if(!parkLink)throw Error('Technical-only site did not receive a Weekly Monitoring workbook');
           const parkParent=pathFor({site:park,date:monday,type:'WEEKLY-MONITORING'}).join('/'),parkPath=parkParent+'/'+parkLink.name;
           const parkZip=await JSZip.loadAsync(await map.get(parkPath).blob.arrayBuffer()),parkMain=xmlDoc(await parkZip.file('xl/worksheets/sheet1.xml').async('string')),parkPending=await parkZip.file('xl/worksheets/sheet2.xml').async('string');
           if(!parkPending.includes('Parkmall barrier fault')||parkPending.includes('UPS fault')||parkPending.includes('Printer fault')||[...parkMain.getElementsByTagNameNS('*','c')].some(c=>Number(c.getAttribute('r')?.slice(1))>=7&&c.textContent))throw Error('Pending-only workbook has incorrect site or main sheet contents');
           await window.techWeeklyOnWrite(store,[parkTech],[]);
           if((await wmReadLedger(store,park)).data.weeks[monday].file.id!==parkLink.id||[...map.values()].filter(r=>r.parent===parkParent&&/\.xlsx$/i.test(r.name)).length!==1)throw Error('Pending-only workbook duplicated');
           const parkDaily=await make({...daily,date:current,issue:'Parkmall daily incident'},park,'park-daily');map.set(parkDaily.path,parkDaily);await window.techWeeklyOnWrite(store,[parkDaily],[]);
           if((await wmReadLedger(store,park)).data.weeks[monday].file.id!==parkLink.id)throw Error('Daily Report replaced pending-only workbook');
           map.delete(parkDaily.path);await window.techWeeklyOnWrite(store,[],[parkDaily]);if(!map.has(parkPath))throw Error('Last Daily Report removed still-pending current week');
           const parkClosed=await make({...tech,date:current,subject:'Parkmall barrier fault',status:'Resolved'},park,'park-tech');map.set(parkTech.path,parkClosed);await window.techWeeklyOnWrite(store,[parkClosed],[]);
           const closedZip=await JSZip.loadAsync(await map.get(parkPath).blob.arrayBuffer());
           if((await closedZip.file('xl/worksheets/sheet2.xml').async('string')).includes('Parkmall barrier fault')||JSON.stringify((await wmReadLedger(store,'MCIA')).data)!==mciaBefore)throw Error('Resolution or site isolation failed');
           const backfillSite='BACKFILL',backfillTech=await make({...tech,date:current,subject:'Existing pending issue'},backfillSite,'old-tech');map.set(backfillSite,{path:backfillSite,kind:'directory'});map.set(backfillTech.path,backfillTech);
           const backfillLedger=(await wmReadLedger(store,backfillSite)).data,backfillPending=await wmPendingSnapshot(store,backfillSite,[...map.values()]);
           if(!await wmEnsurePendingWeek(store,backfillSite,backfillLedger,backfillPending)||await wmEnsurePendingWeek(store,backfillSite,backfillLedger,backfillPending))throw Error('Existing pending-only recovery failed or duplicated workbook');
           return {rows:snapshot.rows,unreadable:snapshot.unreadable,headers:['A','B','C','D','E'].map(c=>get(c+'6')),sheets:book.includes('name="Weekly Monitoring"')&&book.includes('name="Pending Issues"'),first:get('C7'),remarks:get('D7'),oldDate:get('A8'),status:get('E8'),note:get('A5'),unchanged,duplicateBlocked,updated:updated.rows.map(x=>x.details)};
          }finally{taOwner=oldOwner;}
        });
        assert.deepEqual(pendingWorkbook.headers,['DATE','LOCATION','DETAILS','REMARKS','STATUS']);assert.equal(pendingWorkbook.sheets,true);assert.equal(pendingWorkbook.rows.length,2);assert.equal(pendingWorkbook.unreadable,1);assert.equal(pendingWorkbook.first,'UPS fault');assert.equal(pendingWorkbook.remarks,'Check & verify');assert.equal(pendingWorkbook.oldDate,'10-01-2026');assert.equal(pendingWorkbook.status,'Pending');assert.ok(pendingWorkbook.note.includes('1 report(s)'));assert.equal(pendingWorkbook.unchanged,true);assert.equal(pendingWorkbook.duplicateBlocked,true);assert.deepEqual(pendingWorkbook.updated,['UPS fault']);
        console.log('PASS: '+name+' Pending Issues worksheet, verified same-site reports, older pending issues, Word/PDF deduplication, unreadable warning, resolved exclusion and unchanged original sheet.');

        const bellLayout=await page.evaluate(()=>{const bell=$('taSmartBell'),profile=$('techAccountMenu');if(!bell.querySelector('svg[data-notification-icon="priority"]'))throw new Error('Priority notification icon missing');const iconStyle=getComputedStyle(bell.querySelector('svg'));if(iconStyle.width!=='16px'||iconStyle.height!=='16px')throw new Error('Notification icon size mismatch');return {adjacent:bell.nextElementSibling===profile,label:bell.getAttribute('aria-label'),shortcut:!!document.querySelector('[data-workspace="notifications"],[data-home-workspace="notifications"]'),click:typeof bell.onclick};});
        assert.deepEqual(bellLayout,{adjacent:true,label:'Smart Notifications',shortcut:false,click:'function'});
        if(name==='Desktop'){
          const position=await page.evaluate(()=>{const bell=$('taSmartBell'),profile=$('techAccountMenu'),b=bell.getBoundingClientRect(),p=profile.getBoundingClientRect();return {gap:p.left-b.right,vertical:Math.abs((b.top+b.bottom-p.top-p.bottom)/2),profileMargin:getComputedStyle(profile).marginLeft};});
          assert.ok(position.gap>=-1&&position.gap<=12,'Desktop bell/profile gap: '+position.gap);assert.ok(position.vertical<=2,'Desktop bell/profile alignment');assert.equal(position.profileMargin,'0px');
          console.log('PASS: Desktop notification icon positioned beside profile.');
        }
        const profileLayout=await page.evaluate(()=>{const menu=$('techAccountMenu'),close=$('taProfileClose'),row=menu.querySelector('.ta-google-service>div');menu.open=true;const shape={display:getComputedStyle(row).display,columns:getComputedStyle(row).gridTemplateColumns,closeLabel:close.getAttribute('aria-label'),signout:$('renderDisconnect').textContent.trim(),settings:!!menu.querySelector('#taAISettings #ndGeminiSetup')&&!!menu.querySelector('#taDatabaseMonitor #taDbUsageRefresh')};close.click();shape.closed=!menu.open;return shape;});
        assert.equal(profileLayout.display,'grid');assert.notEqual(profileLayout.columns,'none');assert.equal(profileLayout.closeLabel,'Close profile menu');assert.equal(profileLayout.signout,'Sign out');assert.equal(profileLayout.settings,true);assert.equal(profileLayout.closed,true);
        console.log('PASS: '+name+' compact profile controls.');
        const releaseRoute=await page.evaluate(()=>{
          const base=location.origin+'/';
          return {workspace:taReleaseStartPage(base+'?_ta_release=6.46-1&_ta_page=workspace#saved'),sites:taReleaseStartPage(base+'#sites'),fallback:taReleaseStartPage(base+'#saved',{page:'workspace',release:'6.46',at:Date.now()},'6.46','6.46'),draft:taReleaseStartPage(base+'?_ta_release=6.46-1&_ta_page=new-report#new-report'),normal:taReleaseStartPage(base+'#saved')};
        });
        assert.deepEqual(releaseRoute,{workspace:'workspace',sites:'sites',fallback:'workspace',draft:'saved',normal:'saved'});
        await page.evaluate(()=>showPage('workspace'));
        await page.reload({waitUntil:'load'});
        await page.waitForFunction(()=>document.body.dataset.taAuthView==='login'&&!$('taSignIn').disabled);
        assert.equal(await page.evaluate(()=>document.querySelector('.page[data-page]:not([hidden])').dataset.page),'workspace');
        await page.evaluate(()=>showPage('saved'));
        console.log('PASS: '+name+' refresh route retention and safe startup.');
        const reviewSwipe=await page.evaluate(()=>{
          const dialog=$('taReviewDialog'),panel=$('taReviewResults'),previous=taReviewRun;
          const fields=['Issue','Action Taken','Recommendation'].map(label=>({label,raw:'Original '+label,input:element('textarea')}));
          const suggestions=fields.map(f=>{const check=element('input');check.type='checkbox';check.checked=true;return {...f,corrected:'Improved '+f.label,check};});
          const run={fields,suggestions,running:false};taReviewRun=run;
          try{
            taReviewDashboardInit(run);dialog.showModal();
            const title=()=>panel.querySelector('h3').textContent,button=direction=>panel.querySelector('[data-direction="'+direction+'"]');
            const swipe=(dx,dy)=>{const target=panel.querySelector('.ta-review-improved'),a={identifier:1,clientX:120,clientY:120},b={identifier:1,clientX:120+dx,clientY:120+dy};for(const [type,touches,changedTouches] of [['touchstart',[a],[a]],['touchend',[],[b]]]){const e=new Event(type,{bubbles:true});Object.defineProperties(e,{touches:{value:touches},changedTouches:{value:changedTouches}});target.dispatchEvent(e);}};
            const shell=()=>panel.querySelector('.ta-review-reveal-shell'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
            const first=title()==='Issue'&&button('previous').disabled&&!shell().dataset.reveal;
            suggestions[0].check.checked=false;suggestions[0].check.dispatchEvent(new Event('change'));
            const checkboxStable=!shell().dataset.reveal;
            swipe(-90,5);const next=title()==='Action Taken'&&panel.querySelector('.ta-review-improved').textContent==='Improved Action Taken';
            const forward=shell().dataset.reveal==='forward'&&getComputedStyle(shell()).animationName===(reduced?'none':'taReviewRevealForward');
            swipe(8,95);const vertical=title()==='Action Taken';
            button('next').click();const last=title()==='Recommendation'&&button('next').disabled;
            swipe(-90,0);const bounded=title()==='Recommendation';
            swipe(90,0);button('previous').click();const retained=title()==='Issue'&&!suggestions[0].check.checked&&$('taReviewSelectionCount').textContent==='2 selected';
            const backward=shell().dataset.reveal==='backward'&&getComputedStyle(shell()).animationName===(reduced?'none':'taReviewRevealBackward');
            panel.querySelector('h3');taReviewDashboard(run);const noRepeat=!shell().dataset.reveal;
            return {first,next,vertical,last,bounded,retained,forward,backward,checkboxStable,noRepeat,privacyRemoved:!dialog.querySelector('.ta-review-privacy')};
          }finally{dialog.close();taReviewRun=previous;}
        });
        assert.deepEqual(reviewSwipe,{first:true,next:true,vertical:true,last:true,bounded:true,retained:true,forward:true,backward:true,checkboxStable:true,noRepeat:true,privacyRemoved:true});
        console.log('PASS: '+name+' AI Review swipe, navigation and retained selections.');
        const features=await page.evaluate(()=>{
          const make=(date,extra={})=>({date,verified:true,noIssue:false,equipmentCategory:'GP60',location:'T2 ENTRY',issue:'Communication failure',status:'Pending',...extra});
          const items=[make('2026-12-01'),make('2026-12-02'),make('2026-12-03'),make('2026-12-03'),make('2026-12-04',{mode:'INSTALLATION'}),make('2026-12-05',{noIssue:true}),make('2026-12-06',{location:'T1'})];
          const w=[{equipment:'GP60',location:'T2 ENTRY',expiry:'2026-12-15'}],today='2026-12-08';
          return {ages:['2026-12-08','2026-12-04','2026-11-24','2026-11-23','bad'].map(d=>taAgeBucket(d,today)),groups:taEquipmentGroups(items,w).length,recurring:taRecurringIncidents(items,today).map(g=>g.dates.size),alerts:taSmartAlerts(items,w,today).map(a=>a.kind).sort()};
        });
        assert.deepEqual(features,{ages:['0-3','4-7','8-14','15+','unknown'],groups:2,recurring:[3],alerts:['pending','recurring','warranty']});
        console.log('PASS: '+name+' equipment grouping, aging, recurring detection and smart alerts.');
        const warrantyAlerts=await page.evaluate(()=>{
          const oldOwner=taOwner,owner='warranty-alert-smoke',site='MCIA',key=taSmartReadStorageKey(owner,site),old=localStorage.getItem(key);
          const w=(id,expiry)=>({id,equipment:id,location:'T2',expiry}),rows=[w('Expired','2026-12-07'),w('Today','2026-12-08'),w('Seven','2026-12-15'),w('Thirty','2027-01-07'),w('Later','2027-01-08'),w('Invalid','bad')];
          try{taOwner=()=>owner;localStorage.removeItem(key);taSmartReadMemory.delete(key);
            const alerts=taSmartAlerts([],rows,'2026-12-08'),summary=alerts.map(a=>[a.title,a.state,a.days,a.severity]);
            const before=alerts.find(a=>a.title==='Today');taSmartClearAll([before],owner,site);
            const after=taSmartAlerts([],[rows[1]],'2026-12-09')[0],visible=taSmartVisibleAlerts([after],owner,site).length,unread=taSmartUnreadCount([after],owner,site);
            const renewed=taSmartAlerts([],[w('Today','2027-02-01')],'2026-12-09').length;
            return {summary,visible,unread,newKey:before.key!==after.key,renewed};
          }finally{taOwner=oldOwner;taSmartReadMemory.delete(key);if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);}
        });
        assert.deepEqual(warrantyAlerts,{summary:[['Expired','expired',-1,'high'],['Today','soon',0,'high'],['Seven','soon',7,'high'],['Thirty','soon',30,'warning']],visible:1,unread:1,newKey:true,renewed:0});
        console.log('PASS: '+name+' expired and expiring warranty alerts, expiration transition and renewal.');
        const inbox=await page.evaluate(()=>{
          const host=element('div'),today='2026-12-08',make=(date,issue)=>({date,issue,verified:true,noIssue:false,status:'Pending',location:'T2',equipmentCategory:'GP60'});
          const alerts=taSmartAlerts([make('2026-11-20','Newer fault'),make('2026-10-01','Older fault')],[{equipment:'UPS',location:'T1',expiry:'2026-12-15'}],today);
          taRenderNotificationInbox(host,alerts,'MCIA','test',()=>false);
          const getTitles=()=>[...host.querySelectorAll('.ta-notify-title')].map(x=>x.textContent);
          const initial=getTitles(),filters=[...host.querySelectorAll('.ta-notify-filter')].map(x=>x.textContent);if(host.querySelector('.ta-notify-filters').tagName!=='SELECT'||!host.querySelector('.ta-notify-mark svg[data-notification-glyph="mark"]')||!host.querySelector('.ta-notify-clear svg[data-notification-glyph="clear"]')||!host.querySelector('.ta-notify-footer svg[data-notification-glyph="shield"]'))throw Error('Premium notification icons missing');
          const row=host.querySelector('.ta-notify-row'),clickable=row.tagName==='BUTTON'&&typeof row.onclick==='function'&&!row.querySelector('button');
          (host.querySelector('.ta-notify-filters').value='warranty',host.querySelector('.ta-notify-filters').dispatchEvent(new Event('change')));const warranty=getTitles();
          (host.querySelector('.ta-notify-filters').value='recurring',host.querySelector('.ta-notify-filters').dispatchEvent(new Event('change')));const empty=!!host.querySelector('.ta-notify-empty svg[data-notification-glyph="caught-up"]');
          return {initial,filters,clickable,warranty,empty};
        });
        assert.deepEqual(inbox,{initial:['Older fault','Newer fault','UPS'],filters:['All · 3','Pending · 2','Warranty · 1','Recurring · 0','Needs review · 0','Unreadable · 0'],clickable:true,warranty:['UPS'],empty:true});
        console.log('PASS: '+name+' compact notification inbox, live category filters and oldest pending first.');
        const attention=await page.evaluate(()=>{
          const oldOwner=taOwner,owner='attention-smoke',site='MCIA',key=taSmartReadStorageKey(owner,site),old=localStorage.getItem(key),workspace=$('taWorkspaceDialog');
          const make=(name,reason,status='',extra={})=>({r:{name,path:site+'/'+name,modified:1},date:'2026-12-07',type:'TECHNICAL-REPORT',mode:'DAMAGED',location:'T2',issue:name,reason,status,verified:false,noIssue:false,...extra});
          const missing=make('missing.pdf','No DOCX copy available'),broken=make('broken.docx','Word details could not be read','Pending'),review=make('review.docx','Subject field is empty','Pending'),excluded=make('empty.docx','Subject field is empty','No Issue',{noIssue:true}),unknown=make('unknown.docx','Subject field is empty'),fixed=make('fixed.docx','','Resolved',{verified:true});
          try{taOwner=()=>owner;localStorage.removeItem(key);taSmartReadMemory.delete(key);
            const alerts=taSmartAlerts([missing,broken,review,excluded,unknown,fixed],[],'2026-12-08'),kinds=alerts.map(a=>[a.kind,a.title]);
            const host=taWorkspaceOpen('Notifications',site);taRenderNotificationInbox(host,alerts,site,owner,()=>workspace.open);
            (host.querySelector('.ta-notify-filters').value='review',host.querySelector('.ta-notify-filters').dispatchEvent(new Event('change')));host.querySelector('.ta-notify-row').click();const reviewDialog=$('taUnclassifiedTraceDialog'),reviewOpened=!!reviewDialog?.open;reviewDialog?.close();reviewDialog?.remove();
            (host.querySelector('.ta-notify-filters').value='unreadable',host.querySelector('.ta-notify-filters').dispatchEvent(new Event('change')));host.querySelector('.ta-notify-row').click();const unreadableDialog=$('taUnreadReportsDialog'),unreadableOpened=!!unreadableDialog?.open;unreadableDialog?.close();unreadableDialog?.remove();
            const unread=taSmartUnreadCount(alerts,owner,site),repaired=taSmartAlerts([fixed],[],'2026-12-08').length;
            return {kinds,reviewOpened,unreadableOpened,unread,repaired};
          }finally{for(const id of ['taUnreadReportsDialog','taUnclassifiedTraceDialog']){const d=$(id);if(d?.open)d.close();d?.remove();}if(workspace.open)workspace.close();taOwner=oldOwner;taSmartReadMemory.delete(key);if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);}
        });
        assert.deepEqual(attention,{kinds:[['unreadable','broken.docx'],['unreadable','missing.pdf'],['review','review.docx']],reviewOpened:true,unreadableOpened:true,unread:1,repaired:0});
        console.log('PASS: '+name+' report review and unreadable notifications, trace routing and no duplicate alerts.');
        const reviewReadback=await page.evaluate(async()=>{
          const owner='review-readback-smoke',site='MCIA',oldOwner=taOwner,oldLibrary=library,oldSites=sites,oldWarranty=taEquipmentWarrantyRows,filter=$('filter'),oldFilters=[...filter.options].map(o=>o.cloneNode(true)),oldFilter=filter.value,key=taSmartReadStorageKey(owner,site),oldRead=localStorage.getItem(key);
          const q={type:'TECHNICAL-REPORT',mode:'INSTALLATION',site,date:'2026-12-08',company:'Test',branch:'Test',location:'T2',equipmentCategory:'GP60',subject:'INSTALL UNIT',action:'Installed',status:'Resolved',subjectNaming:true};
          const legacy=await nrBuild(q,{},null,null),fresh=await nrBuild(q,{},q,null),z=await JSZip.loadAsync(await legacy.arrayBuffer()),xml=xmlDoc(await z.file('word/document.xml').async('string')),company=techLabel(xml,'Company:');for(const n of company.getElementsByTagNameNS(WORD_NS,'t'))if(n.textContent.includes('Company'))n.textContent=n.textContent.replace('Company','Organization');z.file('word/document.xml',new XMLSerializer().serializeToString(xml));const stale=await z.generateAsync({type:'blob'});let content=stale;
          const r={name:'TR-2026-12-08-MCIA-T2-INSTALL.docx',site,category:'TECHNICAL-REPORT',path:'MCIA/2026/12/TECHNICAL-REPORT/test.docx',modified:1,handle:{id:'readback-test',getFile:async()=>content}};
          try{taOwner=()=>owner;sites=[site];library=[r];filter.replaceChildren(new Option(site,site));filter.value=site;taEquipmentWarrantyRows=async()=>[];localStorage.removeItem(key);taSmartReadMemory.delete(key);
            const before=await taAnalyticsCollect([r],owner,()=>true);taSmartBadge(taSmartUnreadCount(taSmartAlerts(before,[]),owner,site),site,owner);const badgeBefore=$('taSmartBell').querySelector('.ta-smart-count')?.textContent;
            content=fresh;const result=await window.taVerifyReviewAfterSave(site,r.path,r.handle.id,owner);const after=await taAnalyticsCollect([r],owner,()=>true);
            const noBadge=!$('taSmartBell').querySelector('.ta-smart-count'),noReview=!taSmartAlerts(after,[]).some(x=>x.kind==='review');
            content=stale;const remaining=await window.taVerifyReviewAfterSave(site,r.path,r.handle.id,owner);return {badgeBefore,verified:result?.verified,mode:after[0].mode,noBadge,noReview,remaining:remaining?.reason};
          }finally{taOwner=oldOwner;library=oldLibrary;sites=oldSites;taEquipmentWarrantyRows=oldWarranty;filter.replaceChildren(...oldFilters);filter.value=oldFilter;taSmartReadMemory.delete(key);if(oldRead===null)localStorage.removeItem(key);else localStorage.setItem(key,oldRead);}
        });
        assert.deepEqual(reviewReadback,{badgeBefore:'1',verified:true,mode:'INSTALLATION',noBadge:true,noReview:true,remaining:'Technical report mode not recorded'});
        console.log('PASS: '+name+' fresh committed Word readback replaces stale scan and updates Home bell without opening Notifications.');
        const liveReview=await page.evaluate(async()=>{
          const owner='live-review-smoke',site='MCIA',workspace=$('taWorkspaceDialog'),siteSelect=$('taWorkspaceSite'),filter=$('filter'),host=$('taWorkspaceBody');
          const oldOwner=taOwner,oldLibrary=library,oldSites=sites,oldCollect=taAnalyticsCollect,oldWarranty=taEquipmentWarrantyRows,oldOptions=[...siteSelect.options].map(o=>o.cloneNode(true)),oldValue=siteSelect.value,oldFilters=[...filter.options].map(o=>o.cloneNode(true)),oldFilter=filter.value,key=taSmartReadStorageKey(owner,site),oldRead=localStorage.getItem(key);
          const make=(id,modified,mode)=>({r:{name:id+'.docx',site,category:'TECHNICAL-REPORT',path:site+'/2026/12/TECHNICAL-REPORT/'+id+'.docx',modified,handle:{id}},type:'TECHNICAL-REPORT',date:'2026-12-08',location:'T2',issue:id,status:'Resolved',verified:true,mode,reason:''});
          let items=[make('fix',1,''),make('still',1,'')];
          try{taOwner=()=>owner;sites=[site];library=items.map(x=>x.r);siteSelect.replaceChildren(new Option(site,site));siteSelect.value=site;filter.replaceChildren(new Option(site,site));filter.value=site;localStorage.removeItem(key);taSmartReadMemory.delete(key);
            taAnalyticsCollect=async()=>items;taEquipmentWarrantyRows=async()=>[];
            await taWorkspaceEquipment('notifications','review');
            const count=()=>host.querySelector('[data-kind="review"].ta-notify-filter')?.textContent;
            const before=count();host.querySelector('.ta-notify-row').click();const trace=$('taUnclassifiedTraceDialog'),canRefresh=taLiveWorkspaceCanRefresh();
            await taLiveRefresh();const unchanged=$('taUnclassifiedTraceDialog')===trace;
            items=[make('fix',2,'INSTALLATION'),make('still',1,'')];library=items.map(x=>x.r);await taLiveRefresh();
            const after=count(),closed=!$('taUnclassifiedTraceDialog'),other=host.querySelector('.ta-notify-title')?.textContent,remaining=host.querySelectorAll('.ta-notify-row').length,unread=$('taSmartBell').querySelector('.ta-smart-count')?.textContent;
            host.querySelector('.ta-notify-row').click();items=[make('fix',2,'INSTALLATION'),make('still',2,'')];library=items.map(x=>x.r);await taLiveRefresh();const retained=!!$('taUnclassifiedTraceDialog')?.open,still=count();
            items=[make('fix',2,'INSTALLATION'),make('still',3,'DAMAGED')];library=items.map(x=>x.r);await taLiveRefresh();const final=count(),empty=!host.querySelector('.ta-notify-row'),noBadge=!$('taSmartBell').querySelector('.ta-smart-count');
            return {before,canRefresh,unchanged,after,closed,other,remaining,unread,retained,still,final,empty,noBadge};
          }finally{const d=$('taUnclassifiedTraceDialog');if(d?.open)d.close();d?.remove();if(workspace.open)workspace.close();taOwner=oldOwner;library=oldLibrary;sites=oldSites;taAnalyticsCollect=oldCollect;taEquipmentWarrantyRows=oldWarranty;siteSelect.replaceChildren(...oldOptions);siteSelect.value=oldValue;filter.replaceChildren(...oldFilters);filter.value=oldFilter;taSmartReadMemory.delete(key);if(oldRead===null)localStorage.removeItem(key);else localStorage.setItem(key,oldRead);}
        });
        assert.deepEqual(liveReview,{before:'Needs review · 2',canRefresh:true,unchanged:true,after:'Needs review · 1',closed:true,other:'still.docx',remaining:1,unread:'1',retained:true,still:'Needs review · 1',final:'Needs review · 0',empty:true,noBadge:true});
        console.log('PASS: '+name+' live Needs Review clears only verified repairs, preserves unresolved alerts and updates the notification count.');
        const repair=await page.evaluate(async()=>{
          const owner='repair-alert-smoke',site='MCIA',key=taSmartReadStorageKey(owner,site),old=localStorage.getItem(key),workspace=$('taWorkspaceDialog'),siteSelect=$('taWorkspaceSite');
          const oldOwner=taOwner,oldLibrary=library,oldSave=savePdfAsWord,oldCollect=taAnalyticsCollect,oldWarranty=taEquipmentWarrantyRows,oldOptions=[...siteSelect.options].map(o=>o.cloneNode(true)),oldValue=siteSelect.value;
          const r={name:'missing.pdf',path:site+'/missing.pdf',modified:1,handle:{id:'repair-pdf'},site},x={r,date:'2026-12-07',type:'TECHNICAL-REPORT',location:'T2',issue:'Missing',status:'',reason:'No DOCX copy available',verified:false,noIssue:false};
          let repaired=false,attempt=0,scans=0;
          try{taOwner=()=>owner;localStorage.removeItem(key);taSmartReadMemory.delete(key);library=[r];siteSelect.replaceChildren(new Option(site,site));siteSelect.value=site;
            savePdfAsWord=async()=>{attempt++;if(attempt===2)repaired=true;};
            taAnalyticsCollect=async()=>{scans++;return repaired?[{...x,r:{...r,name:'missing.docx'},reason:'',status:'Resolved',mode:'DAMAGED',verified:true}]:[x];};
            taEquipmentWarrantyRows=async()=>[];
            const host=taWorkspaceOpen('Notifications',site),valid=()=>workspace.open;
            const reload=async()=>{const items=await taAnalyticsCollect();const alerts=taSmartAlerts(items,[],'2026-12-08');host.replaceChildren();taRenderNotificationInbox(host,alerts,site,owner,valid,'unreadable');};
            // Exercise the real trace conversion callback and the production inbox renderer.
            const open=()=>taOpenUnreadReports([x],site,owner,valid,reload);
            await reload();const before=host.querySelector('[data-kind="unreadable"].ta-notify-filter').textContent;
            const doSave=async()=>{open();const d=$('taUnreadReportsDialog');d.querySelector('.ta-unread-more').click();d.querySelector('[data-action="word"]').click();await new Promise(resolve=>setTimeout(resolve,0));d.remove();};
            await doSave();const cancelled=host.querySelector('[data-kind="unreadable"].ta-notify-filter').textContent;
            await doSave();const after=host.querySelector('[data-kind="unreadable"].ta-notify-filter').textContent,remaining=host.querySelectorAll('.ta-notify-row').length;
            return {before,cancelled,after,remaining,scans};
          }finally{const d=$('taUnreadReportsDialog');if(d?.open)d.close();d?.remove();if(workspace.open)workspace.close();taOwner=oldOwner;library=oldLibrary;savePdfAsWord=oldSave;taAnalyticsCollect=oldCollect;taEquipmentWarrantyRows=oldWarranty;siteSelect.replaceChildren(...oldOptions);siteSelect.value=oldValue;taSmartReadMemory.delete(key);if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);}
        });
        assert.deepEqual(repair,{before:'Unreadable · 1',cancelled:'Unreadable · 1',after:'Unreadable · 0',remaining:0,scans:3});
        console.log('PASS: '+name+' unreadable notification clears after verified repair, not cancelled conversion.');
        const readState=await page.evaluate(()=>{
          const oldOwner=taOwner,owner='notify-read-smoke',site='MCIA',key=taSmartReadStorageKey(owner,site),old=localStorage.getItem(key);
          try{taOwner=()=>owner;localStorage.removeItem(key);taSmartReadMemory.delete(key);
          const make=(i)=>({key:'alert-'+i}),alerts=Array.from({length:8},(_,i)=>make(i)),counts=[taSmartUnreadCount(alerts,owner,site)];
          for(const alert of alerts){taSmartMarkRead(alert,owner,site);counts.push(taSmartUnreadCount(alerts,owner,site));}
          taSmartMarkRead(alerts[0],owner,site);const duplicate=taSmartUnreadCount(alerts,owner,site);
          taSmartReadMemory.delete(key);const persisted=taSmartUnreadCount(alerts,owner,site),newAlert=taSmartUnreadCount([...alerts,make(8)],owner,site),otherSite=taSmartUnreadCount(alerts,owner,'OTHER');
          taOwner=()=>owner+'-other';const otherAccount=taSmartUnreadCount(alerts,owner+'-other',site);
          return {counts,duplicate,persisted,newAlert,otherSite,otherAccount};
          }finally{taOwner=oldOwner;taSmartReadMemory.delete(key);if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);}
        });
        assert.deepEqual(readState,{counts:[8,7,6,5,4,3,2,1,0],duplicate:0,persisted:0,newAlert:1,otherSite:8,otherAccount:8});
        console.log('PASS: '+name+' notification unread countdown, persistence and account/site isolation.');
        const cleared=await page.evaluate(()=>{
          const oldOwner=taOwner,owner='notify-clear-smoke',site='MCIA',key=taSmartReadStorageKey(owner,site),old=localStorage.getItem(key);
          const make=i=>({key:'clear-'+i,kind:'pending',severity:'warning',title:'Issue '+i,location:'T2',detail:'Pending',reports:[]}),alerts=[make(1),make(2)],host=element('div');
          try{taOwner=()=>owner;localStorage.removeItem(key);taSmartReadMemory.delete(key);
          taRenderNotificationInbox(host,alerts,site,owner,()=>true);
          const clear=host.querySelector('.ta-notify-clear');(host.querySelector('.ta-notify-filters').value='warranty',host.querySelector('.ta-notify-filters').dispatchEvent(new Event('change')));clear.click();
          const empty=host.querySelector('.ta-notify-empty>span:last-child')?.textContent,disabled=clear.disabled,unread=taSmartUnreadCount(alerts,owner,site),filters=[...host.querySelectorAll('.ta-notify-filter')].map(b=>b.textContent);
          taSmartReadMemory.delete(key);const reopened=element('div');taRenderNotificationInbox(reopened,[...alerts,make(3)],site,owner,()=>true);
          const fresh=[...reopened.querySelectorAll('.ta-notify-title')].map(x=>x.textContent),newUnread=taSmartUnreadCount([...alerts,make(3)],owner,site),otherSite=taSmartVisibleAlerts(alerts,owner,'OTHER').length;
          taOwner=()=>owner+'-other';const otherAccount=taSmartVisibleAlerts(alerts,owner+'-other',site).length;
          return {empty,disabled,unread,filters,fresh,newUnread,otherSite,otherAccount};
          }finally{taOwner=oldOwner;taSmartReadMemory.delete(key);if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);}
        });
        assert.deepEqual(cleared,{empty:'No current alerts.',disabled:true,unread:0,filters:['All · 0','Pending · 0','Warranty · 0','Recurring · 0','Needs review · 0','Unreadable · 0'],fresh:['Issue 3'],newUnread:1,otherSite:2,otherAccount:2});
        console.log('PASS: '+name+' clear-all notifications, persistent dismissal and new alerts.');
        const indexed=await page.evaluate(async()=>{
          const oldOwner=taOwner;let reads=0;const owner='report-index-smoke';
          try{taOwner=()=>owner;const file=await nrBuild({type:'DAILY-REPORT',date:'2026-12-07',daily:'Routine checks',location:'T2',company:'Test',branch:'Test',issue:'UPS defective',action:'',status:'Pending',remarks:'',recommendation:'Check UPS'}, {},null,null);
          const r={path:'MCIA/2026/12/DAILY-REPORT/smoke-'+Date.now()+'.docx',name:'smoke.docx',modified:1,handle:{id:'smoke',getFile:async()=>{reads++;return file;}}};
          const a=await Promise.all([taReadAnalyticsReport(r,owner),taReadAnalyticsReport(r,owner,true)]);taAnalyticsReadCache.clear();const b=await taReadAnalyticsReport(r,owner);const reused=reads;
          await taReadAnalyticsReport({...r,modified:2},owner);return {reused,reads,status:b.fields.Status,warranty:!!a[1].rawFields};
          }finally{taOwner=oldOwner;taAnalyticsReadCache.clear();}
        });
        assert.deepEqual(indexed,{reused:1,reads:2,status:'Pending',warranty:true});
        console.log('PASS: '+name+' persistent revision-aware report index.');
        const perf=await page.evaluate(async()=>{
          const oldOwner=taOwner,oldRead=taReadAnalyticsReport,oldScan=taAnalyticsScan;
          let owner='perf-report-fixture',reads=0,scans=0,fail=false,firstValid=true;
          const rows=Array.from({length:120},(_,i)=>({name:'TR-2026-12-07-MCIA-T2-TEST-'+i+'.docx',path:'MCIA/2026/12/TECHNICAL-REPORT/TR-2026-12-07-MCIA-T2-TEST-'+i+'.docx',category:'TECHNICAL-REPORT',site:'MCIA',year:'2026',month:'12',modified:1,handle:{id:'perf-'+i}}));
          try{
            taOwner=()=>owner;taAnalyticsScan=(...args)=>{scans++;return oldScan(...args);};
            taReadAnalyticsReport=async()=>{reads++;if(fail)throw Error('temporary read failure');return {fields:{Subject:'UPS issue',Status:'Pending',Location:'T2'},naming:null,equipmentCategory:'UPS',dailyNoIssue:false};};
            const t0=performance.now();await Promise.all([1,2,3].map(()=>taAnalyticsScan(rows,owner,()=>true,null)));const baseline={scans,reads,ms:performance.now()-t0};
            reads=scans=0;const t1=performance.now();
            const a=taAnalyticsCollect(rows,owner,()=>firstValid,null),b=taAnalyticsCollect(rows,owner,()=>true,null),c=taAnalyticsCollect(rows,owner,()=>true,null);firstValid=false;
            const shared=await Promise.all([a,b,c]);const optimized={scans,reads,ms:performance.now()-t1};
            const warm=await taAnalyticsCollect(rows,owner,()=>true,null),warmCounts={scans,reads};
            const revised=rows.map((r,i)=>i===0?{...r,modified:2}:r);await taAnalyticsCollect(revised,owner,()=>true,null);const revisionScans=scans;
            const unique=[{...rows[0],path:'MCIA/2026/12/TECHNICAL-REPORT/retry.docx',name:'retry.docx'}];
            fail=true;const failed=await taAnalyticsCollect(unique,owner,()=>true,null);fail=false;const retried=await taAnalyticsCollect(unique,owner,()=>true,null);
            const beforeSwitch=scans;owner='perf-other-account';await taAnalyticsCollect(rows,owner,()=>true,null);
            return {baseline,optimized,warmCounts,shared:shared.map(x=>x.length),warm:warm.length,revisionScans,failed:failed[0].reason,retried:retried[0].reason,isolated:scans===beforeSwitch+1};
          }finally{taOwner=oldOwner;taReadAnalyticsReport=oldRead;taAnalyticsScan=oldScan;taAnalyticsSnapshots.clear();taAnalyticsFlights.clear();taAnalyticsSnapshotOwner='';}
        });
        assert.deepEqual([perf.baseline.scans,perf.baseline.reads],[3,360]);
        assert.deepEqual([perf.optimized.scans,perf.optimized.reads],[1,120]);
        assert.deepEqual(perf.shared,[0,120,120]);assert.equal(perf.warm,120);assert.deepEqual(perf.warmCounts,{scans:1,reads:120});
        assert.equal(perf.revisionScans,2);assert.equal(perf.failed,'Word details could not be read');assert.equal(perf.retried,'');assert.equal(perf.isolated,true);
        console.log('PASS: '+name+' 120-report shared scan benchmark: 3 -> 1 index passes; 360 -> 120 field lookups; warm index adds no lookups; edits, retries and account isolation verified.');
        const inboxPerf=await page.evaluate(()=>{
          const oldRead=taSmartReadKeys,oldOwner=taOwner,owner='perf-inbox';let reads=0;const host=element('div');
          try{taOwner=()=>owner;taSmartReadKeys=()=>{reads++;return new Set();};
            const alerts=Array.from({length:40},(_,i)=>({key:'perf-'+i,kind:'review',severity:'warning',title:'Report '+i,location:'T2',detail:'Review needed'}));
            taRenderNotificationInbox(host,alerts,'MCIA',owner,()=>true);
            return {reads,rows:host.querySelectorAll('.ta-notify-row').length};
          }finally{taSmartReadKeys=oldRead;taOwner=oldOwner;}
        });
        assert.deepEqual(inboxPerf,{reads:1,rows:40});
        console.log('PASS: '+name+' 40 notification rows use one read-state lookup per render.');
        const warrantyPerf=await page.evaluate(async()=>{
          const oldOwner=taOwner,oldSnapshot=window.techCloudSnapshot,oldTransaction=browserTransaction,oldParse=taWarrantyReadRecord;
          let owner='perf-warranty',revision=1,reads=0,fail=false;
          const site='MCIA';
          try{taOwner=()=>owner;window.techCloudSnapshot=()=>({rows:[{path:browserPath(site,TA_WARRANTY_FILE),id:'warranty-file',modified:revision,cloudId:'warranty-rev-'+revision}]});
            browserTransaction=async()=>{reads++;if(fail)throw Error('temporary warranty failure');return {rows:[{id:'sample',expiry:'2027-01-01'}]};};taWarrantyReadRecord=async r=>r;
            await Promise.all([taEquipmentWarrantyRows(site),taEquipmentWarrantyRows(site),taEquipmentWarrantyRows(site)]);await taEquipmentWarrantyRows(site);const shared=reads;
            revision++;await taEquipmentWarrantyRows(site);const edited=reads;
            revision++;fail=true;let rejected=false;try{await taEquipmentWarrantyRows(site);}catch{rejected=true;}fail=false;await taEquipmentWarrantyRows(site);const retried=reads;
            owner='perf-other-warranty';await taEquipmentWarrantyRows(site);return {shared,edited,rejected,retried,isolated:reads===retried+1};
          }finally{taOwner=oldOwner;window.techCloudSnapshot=oldSnapshot;browserTransaction=oldTransaction;taWarrantyReadRecord=oldParse;taWarrantySummaryCache.clear();taWarrantySummaryOwner='';}
        });
        assert.deepEqual(warrantyPerf,{shared:1,edited:2,rejected:true,retried:4,isolated:true});
        console.log('PASS: '+name+' unchanged warranty reads shared; edited revisions, retries and account isolation verified.');

        const uploadOutput=await page.evaluate(async()=>{
          const host=$('taUploadName'),resume=$('taUploadResumeName'),meta=$('taUploadMeta'),oldNodes=[...host.childNodes],oldResume=resume.textContent,oldMeta=meta.textContent;
          const q={type:'TECHNICAL-REPORT',date:'2026-04-13',site:'MCIA',location:'T2 EXIT 3',subject:'BARRIER ARM FOR REPLACEMENT',subjectNaming:true,saveAs:'both',wordFile:new File(['doc fixture'],'old.docx'),pdfFile:new File(['pdf fixture'],'old.pdf')};
          try{taUploadFilename(q,3);const rows=[...host.querySelectorAll('.up-combined-option')],names=rows.map(r=>r.querySelector('.up-output-name').textContent),actions=rows.map(r=>[...r.querySelectorAll('button')].map(b=>b.title.split(' ')[0]));const files=await Promise.all(names.map(n=>taUploadOutputFile(q,n)));let rejected=false;try{await taUploadOutputFile({...q,wordFile:new File([],'empty.docx')},names[0]);}catch{rejected=true;}return {names,actions,contents:await Promise.all(files.map(f=>f.text())),fileNames:files.map(f=>f.name),rejected};}
          finally{host.replaceChildren(...oldNodes);resume.textContent=oldResume;meta.textContent=oldMeta;}
        });
        const outputBase='TR-2026-04-13-MCIA-T2-EXIT-3-BARRIER-ARM-FOR-REPLACEMENT';
        assert.deepEqual(uploadOutput,{names:[outputBase+'.docx',outputBase+'.pdf'],actions:[['Preview','Download'],['Preview','Download']],contents:['doc fixture','pdf fixture'],fileNames:[outputBase+'.docx',outputBase+'.pdf'],rejected:true});
        console.log('PASS: '+name+' output filename, preview/download controls, byte preservation and empty-file rejection.');
        const paired=await page.evaluate(async()=>{
          const base='MCIA/2026/12/TECHNICAL-REPORT/',word={name:'REPORT.docx',path:base+'REPORT.docx',handle:{id:'word',modified:1},modified:1},pdf={name:'REPORT.PDF',path:base+'REPORT.PDF',handle:{id:'pdf',modified:1},modified:1},other={name:'REPORT.pdf',path:'OTHER/2026/12/TECHNICAL-REPORT/REPORT.pdf',handle:{id:'other',modified:1},modified:1},copy={name:'REPORT_COPY-2.pdf',path:base+'REPORT_COPY-2.pdf',handle:{id:'copy',modified:1},modified:1};
          const available=[word,pdf,other,copy],targets=taDeletePairTargets([word],available),pdfOnly=taDeletePairTargets([pdf],available),single=taDeletePairTargets([word],[word,other,copy]);
          let ambiguous=false;try{taDeletePairTargets([word],[...available,{...pdf,path:base+'REPORT.pdf',name:'REPORT.pdf'}]);}catch{ambiguous=true;}
          const req=result=>{const r={};queueMicrotask(()=>{r.result=result;r.onsuccess?.();});return r;};
          const metadata=available.map(r=>({...r,kind:'file',id:r.handle.id}));
          let actual=metadata;const store={index:()=>({getAll:()=>req(actual.filter(r=>r.path.startsWith(base)))}),getMeta:path=>req(actual.find(r=>r.path===path))};
          await taDeleteVerifyTargets(store,[word],targets);
          const weeklyPdf={...pdf,path:'MCIA/2026/12/Weekly Monitoring/test.pdf',name:'test.pdf'},weeklyExcel={...word,path:'MCIA/2026/12/Weekly Monitoring/test.xlsx',name:'test.xlsx'};
          if(!taWeeklyPdfRecoveryBypass([weeklyPdf],[weeklyPdf])||taWeeklyPdfRecoveryBypass([weeklyPdf],[weeklyPdf],true)||taWeeklyPdfRecoveryBypass([weeklyExcel],[weeklyExcel])||taWeeklyPdfRecoveryBypass([weeklyPdf],[weeklyPdf,weeklyExcel])||taWeeklyPdfRecoveryBypass([pdf],[pdf]))throw Error('Weekly PDF recovery override scope failed');
          actual=metadata.filter(r=>r.path!==pdf.path);let changed=false;try{await taDeleteVerifyTargets(store,[word],targets);}catch{changed=true;}
          actual=metadata.map(r=>r.path===pdf.path?{...r,modified:2}:r);let edited=false;try{await taDeleteVerifyTargets(store,[word],targets);}catch{edited=true;}
          const deleted=[word,pdf,other].map((r,i)=>({...r,id:'trash-'+i,owner:'fixture',kind:'trash',pairId:i<2?'pair-one':null,created:100,blob:new Blob(['test'])}));
          const visible=taTrashDisplayRows(deleted),group=visible.find(r=>r.name===word.name);
          const remaining=taTrashDisplayRows(deleted.filter(r=>r.name!==word.name));
          return {targets:targets.map(r=>r.path),pdfOnly:pdfOnly.length,single:single.length,ambiguous,changed,edited,visible:visible.map(r=>r.name),pair:group.pairedRecords.map(r=>r.name),remaining:remaining.map(r=>r.name)};
        });
        assert.deepEqual(paired.targets,['MCIA/2026/12/TECHNICAL-REPORT/REPORT.docx','MCIA/2026/12/TECHNICAL-REPORT/REPORT.PDF']);
        assert.equal(paired.pdfOnly,1);assert.equal(paired.single,1);assert.ok(paired.ambiguous&&paired.changed&&paired.edited);
        assert.deepEqual(paired.visible,['REPORT.pdf','REPORT.docx']);assert.deepEqual(paired.pair,['REPORT.docx','REPORT.PDF']);assert.deepEqual(paired.remaining,['REPORT.pdf','REPORT.PDF']);
        console.log('PASS: '+name+' exact-folder Word/PDF deletion matching, revision checks, grouped trash and standalone PDF visibility.');
        const downloadPage=await page.evaluate(()=>{showPage('workspace');return {url:location.href,page:document.querySelector('.page:not([hidden])').dataset.page};});
        for(const filename of ['download-test.docx','download-test.pdf']){
          const event=page.waitForEvent('download');
          await page.evaluate(name=>download(new Blob(['download test']),name),filename);
          const dl=await event;assert.equal(dl.suggestedFilename(),filename);
          assert.equal(page.url(),downloadPage.url);assert.equal(await page.evaluate(()=>document.querySelector('.page:not([hidden])').dataset.page),downloadPage.page);
        }
        console.log('PASS: '+name+' actual Word and PDF downloads retain active page and URL.');
        await page.evaluate(()=>showPage('saved'));
        const conversionNav=await page.evaluate(async()=>{
          const filter=$('filter'),dialog=$('reportDialog'),oldOptions=[...filter.children],oldFilter=filter.value,oldSite=sites,oldRoot=root,oldOwner=taOwner,oldTx=browserTransaction,oldConfirm=confirmWordAction,oldBuild=pdfWordBuild,oldRefresh=refreshLibrary,oldRender=renderLibrary,oldArchive=taArchiveFinish,oldOffline=window.techOfflineReadOnly;
          const oldFolder=[reportFilter,folderYear,folderMonth,folderLocation,categoryFilter,$('search').value];
          const parent='MCIA/2026/12/DAILY-REPORT',name='TR-2026-12-07-MCIA-DAILY-REPORT.pdf',path=parent+'/'+name,source={kind:'file',parent,name,path,id:'test-pdf',modified:1},directory={kind:'directory',path:parent,id:'test-parent',modified:1};
          const r={site:'MCIA',name,path,category:'DAILY-REPORT',modified:1,handle:{id:'test-pdf',modified:1,getFile:async()=>new File(['pdf fixture'],name)}};
          const request=result=>{const q={};queueMicrotask(()=>{q.result=result;q.onsuccess?.();});return q;};
          let accepted=false,fail=false,added=0,refreshes=0;
          try{
            root={};sites=['MCIA'];filter.replaceChildren(new Option('MCIA','MCIA'));filter.value='MCIA';taOwner=()=> 'conversion-nav-fixture';window.techOfflineReadOnly=()=>false;
            reportFilter='DAILY-REPORT';folderYear='2026';folderMonth='12';folderLocation='';categoryFilter='PDF';$('search').value='TR-2026';
            renderLibrary=()=>syncReportPopup();syncReportPopup();
            confirmWordAction=async()=>accepted;pdfWordBuild=async()=>{if(fail)throw Error('Conversion failure fixture');return {blob:new Blob(['word fixture'])};};
            browserTransaction=async(mode,work)=>work({getMeta:p=>request(p===path?source:directory),index:()=>({getAll:()=>request([source])}),add:value=>{added++;return request(value);}});
            taArchiveFinish=async()=>{};refreshLibrary=async()=>{refreshes++;syncReportPopup();};
            const state=()=>({open:dialog.open,site:filter.value,type:reportFilter,year:folderYear,month:folderMonth,format:categoryFilter,query:$('search').value,page:document.querySelector('.page:not([hidden])').dataset.page,busy});
            const before=state();await savePdfAsWord(r);const cancelled=state();
            accepted=true;fail=true;await savePdfAsWord(r);const failed=state();
            fail=false;await savePdfAsWord(r);const saved=state();
            taFileSaveBegin({preserveFolder:true});const pdfBegin=dialog.open;taFileSaveEnd();
            return {before,cancelled,failed,saved,pdfBegin,added,refreshes};
          }finally{
            if(busy)taFileSaveEnd();if(dialog.open)dialog.close();root=oldRoot;sites=oldSite;filter.replaceChildren(...oldOptions);filter.value=oldFilter;taOwner=oldOwner;browserTransaction=oldTx;confirmWordAction=oldConfirm;pdfWordBuild=oldBuild;refreshLibrary=oldRefresh;renderLibrary=oldRender;taArchiveFinish=oldArchive;window.techOfflineReadOnly=oldOffline;
            [reportFilter,folderYear,folderMonth,folderLocation,categoryFilter]=oldFolder;
            $('search').value=oldFolder[5];buttons();
          }
        });
        const retained={open:true,site:'MCIA',type:'DAILY-REPORT',year:'2026',month:'12',format:'PDF',query:'TR-2026',page:'saved',busy:false};
        assert.deepEqual(conversionNav.before,retained);assert.deepEqual(conversionNav.cancelled,retained);assert.deepEqual(conversionNav.failed,retained);assert.deepEqual(conversionNav.saved,retained);assert.equal(conversionNav.pdfBegin,true);assert.equal(conversionNav.added,1);assert.equal(conversionNav.refreshes,1);
        console.log('PASS: '+name+' Save as Word retains report folder, filters and page on success, cancellation and failure; Save as PDF guard retained.');
        const nonempty=await page.evaluate(()=>{
          const filter=$('filter'),oldOptions=[...filter.children],oldSite=filter.value,oldSites=sites,oldLibrary=library,oldPresets=siteLocationFolders;
          const oldFolder=[reportFilter,folderYear,folderMonth,folderLocation,categoryFilter,folderStatus,folderStatusTarget],oldVirtual=taVirtualEquipment,oldOwner=taOwner;
          const make=(site,type,name,extra={})=>({site,name,category:type,path:site+'/2025/01/'+type+'/'+name,modified:1,...extra});
          const daily=[make('MCIA','DAILY-REPORT','TR-2025-01-08-MCIA-DAILY-REPORT.docx'),make('MCIA','DAILY-REPORT','TR-2025-01-08-MCIA-DAILY-REPORT.pdf'),make('MCIA','DAILY-REPORT','TR-2025-04-09-MCIA-DAILY-REPORT.pdf'),make('MCIA','DAILY-REPORT','TR-2026-07-09-MCIA-DAILY-REPORT.docx',{pending:true})];
          const pms=[make('MCIA','PMS','TR-2024-02-12-MCIA-PMS.docx')];
          const tech=[make('MCIA','TECHNICAL-REPORT','TR-2025-03-12-MCIA-T2-UPS.pdf'),make('MCIA','TECHNICAL-REPORT','TR-2025-03-14-MCIA-T2-SENSOR.docx'),make('MCIA','TECHNICAL-REPORT','TR-2025-08-11-MCIA-UNKNOWN-ISSUE.pdf')];
          const weekly=[make('MCIA','WEEKLY-MONITORING','2025-01-06_2025-01-12-MCIA-WEEKLY-MONITORING.xlsx'),make('OTHER','WEEKLY-MONITORING','2025-01-06_2025-01-12-OTHER-WEEKLY-MONITORING.xlsx'),make('OTHER','WEEKLY-MONITORING','2025-01-06_2025-01-12-OTHER-WEEKLY-MONITORING.pdf')];
          try{
           sites=['MCIA','OTHER','EMPTY'];filter.replaceChildren(...sites.map(site=>new Option(site,site)));filter.value='MCIA';library=[...daily,...pms,...tech,...weekly];
           siteLocationFolders=()=>[{key:'T2',label:'T2'},{key:'T3',label:'T3'}];taOwner=()=> 'status-fixture';taVirtualEquipment={owner:taOwner(),site:'MCIA',signature:taVirtualSignature(tech,taOwner(),'MCIA'),ready:true,map:new Map(tech.map(r=>[r.path,{key:taVirtualReview,status:'status-review',revision:taReportIndexRevision(r)}]))};
           const read=()=>[...$('folderNavGrid').querySelectorAll('.folder-nav-tile strong')].map(x=>x.textContent);
           const seed=(key,rows)=>{if(!['DAILY-REPORT','TECHNICAL-REPORT'].includes(key))return;const confirmed=taReportFolderFiles(key,rows);taVirtualEquipment={owner:taOwner(),site:'MCIA',signature:taVirtualSignature(confirmed,taOwner(),'MCIA'),ready:true,map:new Map(confirmed.map(r=>[r.path,{key:taVirtualReview,status:key==='DAILY-REPORT'&&r.name.includes('2025-01')?'resolved':'status-review',revision:taReportIndexRevision(r)}]))};};
           const render=(key,rows,year='',month='',loc='',status='')=>{seed(key,rows);reportFilter=key;folderYear=year;folderMonth=month;folderLocation=loc;folderStatus=status;folderEquipment=null;renderReportFolders(true,rows);return read();};
           const dailyStatuses=render('DAILY-REPORT',daily),years=render('DAILY-REPORT',daily,'','','','resolved'),months=render('DAILY-REPORT',daily,'2025','','','resolved'),pmsYears=render('PMS',pms),pmsMonths=render('PMS',pms,'2024'),statuses=render('TECHNICAL-REPORT',tech),locations=render('TECHNICAL-REPORT',tech,'','','','status-review'),techYears=render('TECHNICAL-REPORT',tech,'','','T2','status-review'),techMonths=render('TECHNICAL-REPORT',tech,'2025','','T2','status-review'),weeklySites=render('WEEKLY-MONITORING',weekly);
           const search=Object.fromEntries([['DAILY-REPORT',daily],['PMS',pms],['TECHNICAL-REPORT',tech],['WEEKLY-MONITORING',weekly]].map(([key,rows])=>{seed(key,rows);return [key,taReportSearchFolders(key,'MCIA',rows,'2026').map(f=>({name:f.name,count:f.count}))];}));
           const mciaIndex=taBuildExplorerIndex('WEEKLY-MONITORING','MCIA').files.map(x=>x.r.site);
           filter.value='OTHER';const otherFolders=render('WEEKLY-MONITORING',weekly),otherIndex=taBuildExplorerIndex('WEEKLY-MONITORING','OTHER').files.map(x=>x.r.site);
           filter.value='EMPTY';const emptyWeekly=render('WEEKLY-MONITORING',weekly),emptyIndex=taBuildExplorerIndex('WEEKLY-MONITORING','EMPTY').files.length;filter.value='MCIA';
           const afterDelete=render('DAILY-REPORT',daily.filter(r=>!r.name.includes('2025-04')),'2025','','','resolved');
           const afterSave=render('DAILY-REPORT',[...daily,make('MCIA','DAILY-REPORT','TR-2025-06-10-MCIA-DAILY-REPORT.pdf')],'2025','','','no-issue');
           const empty=render('PMS',[]),emptyMessage=$('folderNavGrid').textContent;
           return {dailyStatuses,years,months,pmsYears,pmsMonths,statuses,locations,techYears,techMonths,weeklySites,search,afterDelete,afterSave,empty,emptyMessage,mciaIndex,otherFolders,otherIndex,emptyWeekly,emptyIndex};
          }finally{sites=oldSites;library=oldLibrary;siteLocationFolders=oldPresets;filter.replaceChildren(...oldOptions);filter.value=oldSite;[reportFilter,folderYear,folderMonth,folderLocation,categoryFilter,folderStatus,folderStatusTarget]=oldFolder;taVirtualEquipment=oldVirtual;taOwner=oldOwner;renderLibrary();}
        });
        assert.deepEqual(nonempty.dailyStatuses,['Resolved','No Issue']);assert.deepEqual(nonempty.years,['2025']);assert.deepEqual(nonempty.months,['January 2025']);
        assert.deepEqual(nonempty.pmsYears,['2024']);assert.deepEqual(nonempty.pmsMonths,['February 2024']);
        assert.deepEqual(nonempty.statuses,['Status review']);assert.deepEqual(nonempty.locations,['T2','Location review']);assert.deepEqual(nonempty.techYears,['2025']);assert.deepEqual(nonempty.techMonths,['March 2025']);
        assert.deepEqual(nonempty.weeklySites,['MCIA']);assert.deepEqual(nonempty.mciaIndex,['MCIA']);assert.deepEqual(nonempty.otherFolders,['OTHER']);assert.deepEqual(nonempty.otherIndex,['OTHER']);assert.deepEqual(nonempty.emptyWeekly,[]);assert.equal(nonempty.emptyIndex,0);assert.deepEqual(nonempty.afterDelete,['January 2025']);assert.deepEqual(nonempty.afterSave,['April 2025','June 2025']);
        assert.deepEqual(nonempty.empty,[]);assert.match(nonempty.emptyMessage,/No folders with saved reports/);
        assert.deepEqual(nonempty.search['DAILY-REPORT'],[{name:'Resolved',count:1},{name:'2025',count:1},{name:'January 2025',count:1},{name:'No Issue',count:1},{name:'2025',count:1},{name:'April 2025',count:1}]);
        assert.deepEqual(nonempty.search['PMS'].map(f=>f.name),['2024','February 2024']);
        assert.deepEqual(nonempty.search['TECHNICAL-REPORT'].map(f=>f.name),['Status review','T2','2025','March 2025','Needs review','Location review','2025','August 2025','Needs review']);
        assert.deepEqual(nonempty.search['WEEKLY-MONITORING'].map(f=>f.name),['MCIA']);
        assert.ok(Object.values(nonempty.search).flat().every(f=>f.count>0));
        console.log('PASS: '+name+' only nonempty confirmed report folders and search results, including PDF-only folders, deletion and new file visibility.');

        const dailyVirtual=await page.evaluate(async()=>{
          const owner=taOwner,old=taVirtualEquipment,oldNav=[reportFilter,folderYear,folderMonth,folderLocation,folderStatus,folderStatusTarget,folderEquipment],filter=$('filter'),oldOptions=[...filter.children],oldSite=filter.value;
          const base={type:'DAILY-REPORT',site:'MCIA',date:'2026-12-09',daily:'Routine checks',location:'T2',company:'Test',branch:'Test',issue:'Reader fault',action:'Inspect',remarks:'',recommendation:''};
          const make=async(id,extra)=>{const q={...base,...extra},f=await nrBuild(q,{},null,null),name='TR-2026-12-09-MCIA-'+id+'-DAILY-REPORT.docx';return {name,site:q.site,category:q.type,path:'MCIA/2026/12/DAILY-REPORT/'+name,modified:1,handle:{id,getFile:async()=>f}};};
          try{
            taOwner=()=> 'daily-status-fixture';filter.replaceChildren(new Option('MCIA','MCIA'));filter.value='MCIA';
            const pending=await make('pending',{status:'Pending'}),resolved=await make('resolved',{status:'Resolved'}),empty=await make('empty',{issue:'',action:'',status:'',emptyReport:true}),pdf={...pending,name:pending.name.replace('.docx','.pdf'),path:pending.path.replace('.docx','.pdf'),handle:{id:'pdf'}},orphan={...pdf,name:'TR-2026-12-09-MCIA-orphan-DAILY-REPORT.pdf',path:'MCIA/2026/12/DAILY-REPORT/orphan.pdf',handle:{id:'orphan'}},rows=[pending,pdf,resolved,empty,orphan];
            const result=await taVirtualClassify(rows,taOwner(),taParseIndexedReport);taVirtualEquipment={owner:taOwner(),site:'MCIA',signature:taVirtualSignature(rows,taOwner(),'MCIA'),ready:true,...result};
            reportFilter='DAILY-REPORT';folderYear=folderMonth=folderLocation=folderStatus=folderStatusTarget='';folderEquipment=null;
            renderReportFolders(true,rows);const tiles=[...$('folderNavGrid').querySelectorAll('.folder-nav-tile strong')].map(x=>x.textContent);
            folderStatus='pending';renderReportFolders(true,rows);const years=[...$('folderNavGrid').querySelectorAll('.folder-nav-tile strong')].map(x=>x.textContent);
            folderYear='2026';renderReportFolders(true,rows);const months=[...$('folderNavGrid').querySelectorAll('.folder-nav-tile strong')].map(x=>x.textContent);
            folderMonth='12';renderReportFolders(true,rows);const leaf=folderLeaf(),files=rows.filter(r=>folderMatches(r,folderScope())).map(r=>r.handle.id),statuses=rows.map(r=>taVirtualRowStatus(r)),search=taReportSearchFileFolder('DAILY-REPORT',empty);
            return {tiles,years,months,leaf,files,statuses,search};
          }finally{taOwner=owner;taVirtualEquipment=old;[reportFilter,folderYear,folderMonth,folderLocation,folderStatus,folderStatusTarget,folderEquipment]=oldNav;filter.replaceChildren(...oldOptions);filter.value=oldSite;renderLibrary();}
        });
        assert.deepEqual(dailyVirtual,{tiles:['Resolved','Pending','No Issue'],years:['2026'],months:['December 2026'],leaf:true,files:['pending','pdf'],statuses:['pending','pending','resolved','no-issue','no-issue'],search:{year:'2026',month:'12',status:'no-issue',detail:'No Issue / 2026 / December 2026'}});
        console.log('PASS: '+name+' Daily Report status-first folders, actual generated Word classification and paired PDF.');
        const virtual=await page.evaluate(async()=>{
          const row=(name,site='MCIA',modified=1)=>({name,site,modified,category:'TECHNICAL-REPORT',path:site+'/2025/01/TECHNICAL-REPORT/'+name,handle:{id:name,modified}});
          const a=row('TR-2025-01-01-MCIA-T2-UPS.docx'),pdf=row('TR-2025-01-01-MCIA-T2-UPS.pdf'),b=row('TR-2025-01-02-MCIA-T2-OTHER.docx'),c=row('TR-2025-01-03-MCIA-T2-OLD.pdf'),d=row('TR-2025-01-04-MCIA-T2-BROKEN.docx');
          const owner=taOwner,old=taVirtualEquipment,oldFolder=folderEquipment,oldPresets=siteLocationFolders,oldNav=[reportFilter,folderYear,folderMonth,folderLocation,folderStatus,folderStatusTarget],filter=$('filter'),oldOptions=[...filter.children],oldSite=filter.value;
          try{taOwner=()=> 'virtual-fixture';siteLocationFolders=()=>[{key:'T2',label:'T2'},{key:'T3',label:'T3'}];filter.replaceChildren(new Option('MCIA','MCIA'));filter.value='MCIA';
            const sibling=row('TR-2025-02-01-MCIA-T2-UPS.docx'),otherLoc=row('TR-2025-01-01-MCIA-T3-UPS.docx');
            const rows=[a,pdf,b,c,d,sibling,otherLoc],read=async r=>{if(r===d)throw Error('Unreadable');return {equipmentCategory:[a,sibling,otherLoc].includes(r)?' ups ':'',fields:{Status:r===sibling?'Resolved':'Pending'}};};
            const result=await taVirtualClassify(rows,taOwner(),read);taVirtualEquipment={owner:taOwner(),site:'MCIA',signature:taVirtualSignature(rows,taOwner(),'MCIA'),ready:true,...result};
            const scope={key:'TECHNICAL-REPORT',location:'T2',year:'2025',month:'01'};const grouped=taVirtualGroups(rows.filter(r=>folderMatches(r,scope))).map(([key,files])=>[taVirtualLabel(key),countLogicalReports(files)]);
            reportFilter='TECHNICAL-REPORT';folderYear=folderMonth=folderLocation=folderStatus=folderStatusTarget='';folderEquipment=null;renderReportFolders(true,rows);const statusTiles=[...$('folderNavGrid').querySelectorAll('.folder-nav-tile strong')].map(x=>x.textContent);const statusCounts=['pending','resolved','status-review'].map(status=>countLogicalReports(rows.filter(r=>folderMatches(r,{key:reportFilter,status}))));folderStatus='pending';folderYear='2025';folderMonth='01';folderLocation='T2';renderReportFolders(true,rows);const monthTiles=[...$('folderNavGrid').querySelectorAll('.folder-nav-tile strong')].map(x=>x.textContent),monthIsFolder=!folderLeaf()&&!$('reportFolders').hidden&&$('siteFiles').hidden;
            const search=taReportSearchFolders(reportFilter,'MCIA',rows,'2025').filter(f=>f.equipment==='category:UPS').map(f=>[f.location,f.year,f.month]);
            scope.status='pending';scope.equipment='category:UPS';folderEquipment='category:UPS';renderReportFolders(true,rows);renderExplorerTree(true,rows);const trail=$('folderTrailLabel').textContent,leaf=folderLeaf()&&!$('siteFiles').hidden,tree=[...$('taExplorerList').querySelectorAll('.ta-explorer-name')].map(x=>x.textContent);const route=taReportSearchFileFolder(reportFilter,a);
            const correct=rows.filter(r=>folderMatches(r,scope)).map(r=>r.name);
            const revisionSafe=taVirtualRowCategory({...a,modified:2})===null,siteSafe=taVirtualRowCategory({...a,site:'OTHER'})===null;
            taOwner=()=> 'other';const ownerSafe=taVirtualRowCategory(a)===null;
            return {grouped,correct,revisionSafe,siteSafe,ownerSafe,failed:result.failed,statusTiles,statusCounts,monthTiles,monthIsFolder,search,trail,leaf,tree,route};
          }finally{taOwner=owner;taVirtualEquipment=old;folderEquipment=oldFolder;siteLocationFolders=oldPresets;[reportFilter,folderYear,folderMonth,folderLocation,folderStatus,folderStatusTarget]=oldNav;filter.replaceChildren(...oldOptions);filter.value=oldSite;renderLibrary();}
        });
        assert.deepEqual(virtual.grouped,[['UPS',1],['Unclassified',1],['Needs review',2]]);
        assert.equal(virtual.correct.length,2);assert.ok(virtual.revisionSafe&&virtual.siteSafe&&virtual.ownerSafe);assert.equal(virtual.failed,1);
        assert.deepEqual(virtual.statusTiles,['Pending','Resolved','Status review']);assert.deepEqual(virtual.statusCounts,[3,1,2]);assert.deepEqual(virtual.monthTiles,['UPS','Unclassified']);assert.ok(virtual.monthIsFolder&&virtual.leaf);assert.match(virtual.trail,/Pending › T2 › 2025 › January › UPS/);assert.equal(virtual.route.status,'pending');assert.equal(virtual.route.equipment,'category:UPS');assert.equal(virtual.route.month,'01');assert.equal(virtual.search.length,3);assert.ok(virtual.search.some(x=>x[0]==='T3'));assert.ok(virtual.search.some(x=>x[2]==='02'));if(virtual.tree.length)assert.deepEqual(virtual.tree,['Technical Report','Pending','T2','2025','January','UPS']);
        console.log('PASS: '+name+' virtual equipment folders share Word/PDF classification, isolate account/site/revision, and retain unclassified and unreadable reports.');
        const aiRegenerate=await page.evaluate(async()=>{
          const old={root,owner:taOwner,confirm:techConfirm,generate:window.techGeneratePresetSuggestions,mode:$('nrMode').value,type:$('nrType').value,site:$('nrSite').value,subject:$('nrSubject').value,action:$('nrAction').value,causes:$('nrCauses').value,recommendation:$('nrRecommendation').value,epoch:nrDetailsEpoch,last:nrDetailsLast,siteOptions:[...$('nrSite').children],location:nrState.location};
          const calls=[],confirmations=[];let accept=true,fail=false;
          try{
            root={};taOwner=()=> 'ai-regenerate-fixture';showPage('new-report');$('nrSite').replaceChildren(new Option('MCIA','MCIA'));$('nrSite').value='MCIA';$('nrType').value='TECHNICAL-REPORT';$('nrMode').value='DAMAGED';$('nrSubject').value='UPS FAULT';nrState.location='T2';
            const inputs=['nrAction','nrCauses','nrRecommendation'],values=()=>inputs.map(id=>$(id).value),fill=arr=>inputs.forEach((id,i)=>$(id).value=arr[i]);
            techConfirm=async opts=>{confirmations.push({title:opts.title,notes:opts.notes});return accept;};
            window.techGeneratePresetSuggestions=async(context,provider)=>{calls.push(provider);if(fail)throw Error('Provider unavailable');return {action:provider+' action',remarks:provider+' causes',recommendation:provider+' recommendation'};};
            fill(['Existing action','Existing causes','Existing recommendation']);await nrGenerateSubject('gemini');const gemini=values();
            await nrGenerateSubject('groq');const groq=values();
            accept=false;await nrGenerateSubject('gemini');const cancelled=values();
            accept=true;fail=true;await nrGenerateSubject('gemini');const failed=values(),error=$('nrDetailAiStatus').textContent;
            fail=false;fill(['Preserve action','','']);await nrGenerateSubject('groq');const partial=values();
            return {calls,confirmations,gemini,groq,cancelled,failed,error,partial};
          }finally{root=old.root;taOwner=old.owner;techConfirm=old.confirm;window.techGeneratePresetSuggestions=old.generate;$('nrSite').replaceChildren(...old.siteOptions);$('nrSite').value=old.site;$('nrType').value=old.type;$('nrMode').value=old.mode;$('nrSubject').value=old.subject;$('nrAction').value=old.action;$('nrCauses').value=old.causes;$('nrRecommendation').value=old.recommendation;nrState.location=old.location;nrDetailsEpoch=old.epoch;nrDetailsLast=old.last;showPage('saved');}
        });
        assert.deepEqual(aiRegenerate.calls,['gemini','groq','gemini','groq']);
        assert.deepEqual(aiRegenerate.gemini,['gemini action','gemini causes','gemini recommendation']);
        assert.deepEqual(aiRegenerate.groq,['groq action','groq causes','groq recommendation']);
        assert.deepEqual(aiRegenerate.cancelled,aiRegenerate.groq);assert.deepEqual(aiRegenerate.failed,aiRegenerate.groq);
        assert.match(aiRegenerate.error,/Provider unavailable/);assert.deepEqual(aiRegenerate.partial,['Preserve action','groq causes','groq recommendation']);
        assert.match(aiRegenerate.confirmations[0].title,/Regenerate with Gemini/);assert.match(aiRegenerate.confirmations[0].notes.join(' '),/replaced only after successful generation/);
        console.log('PASS: '+name+' both Technical Report AI providers regenerate populated fields with confirmation, preserve drafts on cancel and errors, and fill only blank fields when partially populated.');




        const sharp=await page.evaluate(async()=>{
          const canvas=document.createElement('canvas'),st={doc:{numPages:1,getPage:async()=>({getViewport:()=>({width:480,height:640}),render:()=>({promise:Promise.resolve()})})},page:1,zoom:.7,fit:false,stage:document.createElement('div'),canvas,rendering:false};
          try{pdfPreviewState=st;await paintPdfPage(st);return {width:canvas.width,height:canvas.height,cssWidth:canvas.style.width,cssHeight:canvas.style.height};}finally{releasePdfPreview();}
        });
        assert.ok(sharp.width>=1200&&sharp.width<=1440&&sharp.height>=1600&&sharp.height<=1920,'High-density PDF canvas within limits');
        assert.equal(sharp.cssWidth,'480px');assert.equal(sharp.cssHeight,'640px');
        console.log('PASS: '+name+' high-density PDF preview retains CSS layout.');
        const live=await page.evaluate(()=>{
          const oldOwner=taOwner,oldSites=sites,oldLibrary=library,d=$('taWorkspaceDialog'),preview=$('savedPreview');
          const r={site:'MCIA',name:'TR-2026-12-07-MCIA-DAILY-REPORT.docx',category:'DAILY-REPORT',path:'MCIA/2026/12/DAILY-REPORT/TR-2026-12-07-MCIA-DAILY-REPORT.docx',modified:1,handle:{id:'fixture',cloudId:'version1'}};
          try{taOwner=()=> 'audit-fixture';sites=['MCIA','OTHER'];library=[r];const first=taLiveWorkspaceKey('MCIA');library=[r,{...r,site:'OTHER',path:'OTHER/test.docx'}];const unrelated=taLiveWorkspaceKey('MCIA')===first;library=[{...r,modified:2}];const edited=taLiveWorkspaceKey('MCIA')!==first;library=[];const removed=taLiveWorkspaceKey('MCIA')!==first;taWorkspaceOpen('Pending Issues','MCIA');const readable=taLiveWorkspaceCanRefresh();preview.showModal();const blocked=!taLiveWorkspaceCanRefresh();preview.close();return {unrelated,edited,removed,readable,blocked};}
          finally{if(preview.open)preview.close();if(d.open)d.close();taOwner=oldOwner;sites=oldSites;library=oldLibrary;}
        });
        assert.deepEqual(live,{unrelated:true,edited:true,removed:true,readable:true,blocked:true});
        console.log('PASS: '+name+' site-scoped revision changes and active-preview refresh protection.');

        const home=await page.evaluate(()=>{
          const host=$('categoryCards'),overview=$('taHomeOverview'),badge=$('taHomeSelectedBadge'),info=$('siteInfo');
          const old=info.hidden, oldOverview=overview.hidden, oldCards=[...host.children];
          try{
            info.hidden=false;overview.hidden=false;host.replaceChildren();
            for(const key of Object.keys(reportTypes)){
              const shell=element('div',undefined,'category-shell');shell.dataset.reportType=key;
              const card=element('button',undefined,'category-card');card.append(reportTypeFolderIcon(key),element('strong',reportTypes[key]),element('span','0 reports'));
              shell.append(card);host.append(shell);
            }
            const order=[...host.children].sort((a,b)=>Number(getComputedStyle(a).order)-Number(getComputedStyle(b).order)).map(x=>x.dataset.reportType);
            return {order,labels:[...overview.querySelectorAll('small')].map(x=>x.textContent),badge:badge.textContent,style:!!$('taHomeDesign607').sheet,columns:getComputedStyle(host).gridTemplateColumns};
          }finally{host.replaceChildren(...oldCards);info.hidden=old;overview.hidden=oldOverview;}
        });
        assert.deepEqual(home.order,['DAILY-REPORT','PMS','TECHNICAL-REPORT','WEEKLY-MONITORING']);
        assert.deepEqual(home.labels,['Total Reports','Needs Review','Pending']);
        assert.equal(home.badge,'Active');assert.equal(home.style,true);
        assert.ok(/^repeat\(2,/.test(home.columns)||home.columns.trim().split(/\s+/).length===2,'Home must have two columns');
        console.log('PASS: '+name+' Design 4 overview, folder order and responsive card grid.');
        const fixedHome=await page.evaluate(()=>{
          const main=$('main'),page=main.querySelector('[data-page="saved"]'),layout=document.querySelector('.layout'),info=$('siteInfo'),overview=$('taHomeOverview'),placeholder=$('sitePlaceholder'),cards=$('categoryCards');
          if(!matchMedia('(min-width:761px)').matches)return {desktop:false};
          const old={inert:layout.inert,info:info.hidden,overview:overview.hidden,placeholder:placeholder.hidden,cards:[...cards.children],pages:[...main.querySelectorAll(':scope > .page')].map(p=>[p,p.hidden])};
          try{
            layout.inert=false;for(const [p] of old.pages)p.hidden=p!==page;info.hidden=false;overview.hidden=false;placeholder.hidden=true;cards.replaceChildren();
            for(const key of Object.keys(reportTypes)){const shell=element('div',undefined,'category-shell');shell.dataset.reportType=key;const card=element('button',undefined,'category-card');card.append(reportTypeFolderIcon(key),element('strong',reportTypes[key]),element('span','0 reports'));shell.append(card);cards.append(shell);}
            const card=cards.querySelector('.category-card'),bodyLocked=getComputedStyle(document.body).overflowY==='hidden';
            return {desktop:true,bodyLocked,compact:parseFloat(getComputedStyle(card).minHeight)<=130,allCards:cards.children.length===4,style:!!$('taFixedDesktopHome672').sheet};
          }finally{layout.inert=old.inert;info.hidden=old.info;overview.hidden=old.overview;placeholder.hidden=old.placeholder;cards.replaceChildren(...old.cards);for(const [p,h] of old.pages)p.hidden=h;}
        });
        if(fixedHome.desktop)assert.deepEqual(fixedHome,{desktop:true,bodyLocked:true,compact:true,allCards:true,style:true});
        console.log('PASS: '+name+' fixed web Home shell and compact folder layout.');

        const modes=await page.evaluate(()=>{
          const q={type:'TECHNICAL-REPORT',pdfValues:{subject:'UPS defective',action:'Installed a new UPS.'}};
          upApplyDetectedMode(q,{},'',[]);
          const automatic=q.mode,reason=upModeHint(q).textContent;
          q.mode='DAMAGED';q.upModeManual=true;upApplyDetectedMode(q,{action:'Installed a new UPS.'});
          const manual=q.mode;
          const unknown={type:'TECHNICAL-REPORT'};upApplyDetectedMode(unknown,{subject:'UPS report'});
          return {automatic,reason,manual,unknown:unknown.mode};
        });
        assert.equal(modes.automatic,'INSTALLATION');assert.match(modes.reason,/completed installation/);
        assert.equal(modes.manual,'DAMAGED');assert.equal(modes.unknown,'');
        console.log('PASS: '+name+' upload mode inference, manual override and ambiguous fallback.');

        const modeCategoryLabels=await page.evaluate(()=>{
          const mode=$('nrMode'),type=$('nrType'),oldMode=mode.value,oldType=type.value,label=document.querySelector('label[for="nrEquipmentCategory"]'),daily=document.querySelector('label[for="ndEquipmentCategory"]'),select=$('nrEquipmentCategory'),before=select.value;
          try{type.value='TECHNICAL-REPORT';mode.value='INSTALLATION';nrModeIndicator();const installation=label.textContent;mode.value='DAMAGED';nrModeIndicator();const troubleshoot=label.textContent;mode.value='';nrModeIndicator();return {installation,troubleshoot,neutral:label.textContent,daily:daily.textContent,unchanged:select.value===before};}finally{mode.value=oldMode;type.value=oldType;nrModeIndicator();}
        });
        assert.deepEqual(modeCategoryLabels,{installation:'Equipment Warranty',troubleshoot:'Equipment Issue',neutral:'Equipment Category',daily:'Equipment Category',unchanged:true});
        console.log('PASS: '+name+' mode-dependent Technical Report labels preserve saved category and Daily Report.');
        const requiredEquipment=await page.evaluate(()=>{
          const type=$('nrType'),mode=$('nrMode'),select=$('nrEquipmentCategory'),subject=$('nrSubject'),empty=$('nrEmptyReport'),label=document.querySelector('label[for="nrEquipmentCategory"]'),old={type:type.value,mode:mode.value,subject:subject.value,empty:empty.checked,value:select.value,options:[...select.children],message:$('nrMessage').textContent};
          try{
            type.value='TECHNICAL-REPORT';subject.value='TEST';empty.checked=false;select.replaceChildren(new Option('Select category',''),new Option('GP60','GP60'));
            const states=[];for(const m of ['INSTALLATION','DAMAGED']){mode.value=m;select.value='';nrModeIndicator();const required=select.required&&label.dataset.required==='true',blocked=!nrRequireEquipment()&&select.getAttribute('aria-invalid')==='true',warning=$('nrMessage').textContent.includes(m==='INSTALLATION'?'Equipment Warranty':'Equipment Issue');select.value='GP60';select.dispatchEvent(new Event('change'));states.push({required,blocked,warning,allowed:nrRequireEquipment()&&!select.hasAttribute('aria-invalid')});}
            select.value='';subject.value='';empty.checked=true;nrModeIndicator();const emptyAllowed=!select.required&&nrRequireEquipment();empty.checked=false;type.value='DAILY-REPORT';nrModeIndicator();const dailyAllowed=!select.required&&nrRequireEquipment();return {states,emptyAllowed,dailyAllowed};
          }finally{type.value=old.type;mode.value=old.mode;subject.value=old.subject;empty.checked=old.empty;select.replaceChildren(...old.options);select.value=old.value;nrModeIndicator();$('nrMessage').textContent=old.message;}
        });
        assert.deepEqual(requiredEquipment,{states:[{required:true,blocked:true,warning:true,allowed:true},{required:true,blocked:true,warning:true,allowed:true}],emptyAllowed:true,dailyAllowed:true});
        console.log('PASS: '+name+' required mode-specific equipment, validation feedback, and unchanged Daily/Empty Report behavior.');
        const technicalIncident=await page.evaluate(()=>{
          const page=document.querySelector('[data-page="new-report"]'),tech=$('nrTech'),daily=$('nrDaily'),shell=document.querySelector('.layout');
          const saved={page:page.hidden,tech:tech.hidden,daily:daily.hidden,inert:shell.inert};
          const location=$('nrPresets'),date=$('nrDate'),heading=tech.querySelector('.nr-incident-heading h3');
          try{
            shell.inert=false;page.hidden=false;tech.hidden=false;daily.hidden=true;
            const sameField=location.parentElement===$('nrDateField')&&date.nextElementSibling===location;
            const visible=getComputedStyle(location).display!=='none';
            const wide=matchMedia('(min-width:981px)').matches&&!document.documentElement.classList.contains('ta-mobile-installed');
            const dateStyle=getComputedStyle($('nrDateField')),locationStyle=getComputedStyle(location);
            const aligned=wide?dateStyle.display==='grid'&&dateStyle.gridTemplateColumns.split(/\s+/).length===2&&locationStyle.gridColumnStart==='2'&&parseFloat(locationStyle.marginTop)===0:parseFloat(locationStyle.marginTop)===8;

            const headingText=heading.textContent;
            const card=tech.querySelector('.nr-incident-details'),fields=card.querySelector('.nr-incident-fields');
            const ids=['nrEquipmentCategory','nrCauses','nrAction','nrStatus','nrRecommendation','nrRemarks'];
            const combined=ids.every(id=>card.contains($(id)))&&tech.querySelectorAll(':scope > .nr-section').length===2;
            const order=[...fields.children].map(el=>el.querySelector('select,textarea')?.id);
            const separatePictures=tech.querySelector('.nr-photo-grid').closest('.nr-section')!==card;
            const subjectFirst=!!($('nrSubject').compareDocumentPosition($('nrEquipmentCategory'))&Node.DOCUMENT_POSITION_FOLLOWING);
            const unique=ids.every(id=>document.querySelectorAll('#'+id).length===1);
            const causes=$('nrCausesField'),wasHidden=causes.hidden;
            causes.hidden=true;const causesHidden=getComputedStyle(causes).display==='none';
            causes.hidden=false;const causesVisible=getComputedStyle(causes).display!=='none';causes.hidden=wasHidden;
            const actions=['nrSubject','nrAction','nrSubjectGemini','nrSubjectGroq','ntPremadeOpen','ntPremadeSave','nrUploadExisting'].every(id=>tech.contains($(id)));
            const gap=parseFloat(getComputedStyle(tech.querySelector('.nr-incident-details')).gap);
            tech.hidden=true;daily.hidden=false;
            const otherHidden=getComputedStyle(location).display==='none';
            const dailyLocation=daily.contains($('ndLocationHost'));
            return {sameField,visible,aligned,headingText,actions,gap,otherHidden,dailyLocation,combined,order,separatePictures,subjectFirst,unique,causesHidden,causesVisible};
          }finally{page.hidden=saved.page;tech.hidden=saved.tech;daily.hidden=saved.daily;shell.inert=saved.inert;}
        });
        assert.equal(technicalIncident.headingText,'Incident Details');
        assert.ok(technicalIncident.sameField&&technicalIncident.visible&&technicalIncident.aligned&&technicalIncident.actions&&technicalIncident.otherHidden&&technicalIncident.dailyLocation);
        assert.ok(technicalIncident.gap<=10,'Incident Details spacing must be compact');
        assert.deepEqual(technicalIncident.order,['nrEquipmentCategory','nrCauses','nrAction','nrStatus','nrRecommendation','nrRemarks']);
        assert.ok(technicalIncident.combined&&technicalIncident.separatePictures&&technicalIncident.subjectFirst&&technicalIncident.unique&&technicalIncident.causesHidden&&technicalIncident.causesVisible,'Unified incident fields, conditional Causes and separate pictures');
        console.log('PASS: '+name+' technical incident layout, location placement and unchanged Daily location.');
        const subjectMode=await page.evaluate(()=>{
          const type=$('nrType'),mode=$('nrMode'),subject=$('nrSubject'),warning=$('nrSubjectModeWarning'),old=[type.value,mode.value,subject.value];
          try{
            type.value='TECHNICAL-REPORT';mode.value='';subject.value='';mode.setAttribute('aria-invalid','false');nrUpdateName();const quiet=warning.hidden;
            subject.value='UPS NOT WORKING';subject.dispatchEvent(new Event('input',{bubbles:true}));const visible=!warning.hidden&&subject.dataset.modeWarning==='true'&&mode.getAttribute('aria-invalid')==='true'&&$('nrMobileModes').getAttribute('aria-invalid')==='true';
            mode.value='INSTALLATION';nrUpdateName();const cleared=warning.hidden&&subject.value==='UPS NOT WORKING'&&mode.getAttribute('aria-invalid')==='false'&&!subject.hasAttribute('data-mode-warning');
            mode.value='';nrUpdateName();subject.value='';nrUpdateName();const blank=warning.hidden&&mode.getAttribute('aria-invalid')==='false';
            subject.value='UPS';nrUpdateName();type.value='DAILY-REPORT';nrUpdateName();const daily=warning.hidden&&!subject.hasAttribute('data-mode-warning');
            return {quiet,visible,cleared,blank,daily};
          }finally{[type.value,mode.value,subject.value]=old;nrUpdateName();}
        });
        assert.deepEqual(subjectMode,{quiet:true,visible:true,cleared:true,blank:true,daily:true});
        console.log('PASS: '+name+' inline Subject warning, mobile and desktop Mode highlights and preserved subject.');
        const modeValidation=await page.evaluate(()=>{
          const type=$('nrType'),mode=$('nrMode'),group=$('nrMobileModes'),oldType=type.value,oldMode=mode.value,oldMessage=$('nrMessage').textContent,oldSubject=$('nrSubject').value;
          try{
            type.value='TECHNICAL-REPORT';mode.value='';$('nrSubject').value='';mode.setAttribute('aria-invalid','false');nrModeIndicator();
            const quiet=mode.getAttribute('aria-invalid')==='false'&&group.getAttribute('aria-invalid')==='false'&&!$('nrModeRequired');
            const blocked=nrRequireMode()===false;
            const single=mode.getAttribute('aria-invalid')==='true'&&group.getAttribute('aria-invalid')==='true'&&$('nrMessage').textContent===''&&[...document.querySelectorAll('.tech-toast')].filter(n=>n.dataset.message==='Select a report mode.').length===1;
            nrRequireMode();const dedup=[...document.querySelectorAll('.tech-toast')].filter(n=>n.dataset.message==='Select a report mode.').length===1;
            mode.value='INSTALLATION';nrModeIndicator();
            const cleared=mode.getAttribute('aria-invalid')==='false'&&group.getAttribute('aria-invalid')==='false'&&![...document.querySelectorAll('.tech-toast')].some(n=>n.dataset.message==='Select a report mode.')&&nrRequireMode();
            mode.value='DAMAGED';nrModeIndicator();const troubleshoot=nrRequireMode();
            return {quiet,blocked,single,dedup,cleared,troubleshoot};
          }finally{type.value=oldType;mode.value=oldMode;$('nrSubject').value=oldSubject;nrModeIndicator();$('nrMessage').textContent=oldMessage;}
        });
        assert.deepEqual(modeValidation,{quiet:true,blocked:true,single:true,dedup:true,cleared:true,troubleshoot:true});
        console.log('PASS: '+name+' mode validation is quiet before action, blocks missing mode and clears a single notification.');
        const compactTools=await page.evaluate(()=>{
          const pg=document.querySelector('[data-page="new-report"]'),shell=document.querySelector('.layout'),daily=$('nrDaily'),tech=$('nrTech'),old=[pg.hidden,shell.inert,daily.hidden,tech.hidden];
          const results=[];
          try{
            pg.hidden=false;shell.inert=false;
            for(const [group,gem,groq,prem,save] of [['nd','ndReportGemini','ndReportGroq','ndPremade','ndSavePremade'],['nt','nrSubjectGemini','nrSubjectGroq','ntPremadeOpen','ntPremadeSave']]){
              daily.hidden=group!=='nd';tech.hidden=group!=='nt';const toolbar=$(group+'ReportTools'),trigger=$(group+'GenerateAI'),buttons=[trigger,$(prem),$(save)],providers=[$(gem),$(groq)],oldHandlers=providers.map(b=>b.onclick);
              let calls=[];
              try{
                providers.forEach((b,i)=>b.onclick=()=>calls.push(i));
                const row=buttons.every(b=>Math.abs(b.getBoundingClientRect().top-buttons[0].getBoundingClientRect().top)<2),fits=buttons.every(b=>b.getBoundingClientRect().right<=toolbar.getBoundingClientRect().right+1),hidden=providers.every(b=>b.getBoundingClientRect().width===0);
                trigger.click();const labels=[...document.querySelectorAll('.action-menu [role="menuitem"]')].map(b=>b.textContent);
                document.querySelectorAll('.action-menu [role="menuitem"]')[0].click();trigger.click();document.querySelectorAll('.action-menu [role="menuitem"]')[1].click();
                const closed=!actionMenu&&trigger.getAttribute('aria-expanded')==='false';
                results.push({row,fits,hidden,labels,calls,closed,saveLabel:$(save).getAttribute('aria-label'),premade:$(prem).textContent});
              }finally{providers.forEach((b,i)=>b.onclick=oldHandlers[i]);closeActionMenu();}
            }return results;
          }finally{[pg.hidden,shell.inert,daily.hidden,tech.hidden]=old;}
        });
        for(const result of compactTools)assert.deepEqual(result,{row:true,fits:true,hidden:true,labels:['Gemini AI','Groq AI'],calls:[0,1],closed:true,saveLabel:'Save Premade',premade:'Premade'});
        console.log('PASS: '+name+' compact Daily and Technical tools, both AI provider callbacks and single-row layout.');
        const confirmDesign=await page.evaluate(async()=>{
          const dialog=$('wordConfirmDialog'),parent=$('taWorkspaceDialog'),origin=$('taWorkspaceBody');
          const old=origin.textContent;
          const results=[];
          parent.showModal();
          try{
            const opts=[['new','Save as new premade?','Save as New','info'],['update','Update premade?','Update Premade','warning'],['danger','Delete report?','Delete','danger'],['ai','Generate with Gemini?','Generate suggestions','info']];
            for(const [variant,title,accept,tone] of opts){
              const pending=techConfirm({title,accept,tone,name:'UPS test',type:'Technical Report · MCIA',message:'Test confirmation',notes:['Safety note','Safety note']});
              const head=dialog.querySelector('.delete-symbol'),body=$('wordConfirmNotes'),button=$('wordConfirmAccept');
              const layout=dialog.getBoundingClientRect(),mobile=matchMedia('(max-width:760px)').matches;
              const style=dialog.dataset.variant===variant&&head.querySelector('svg')&&head.getBoundingClientRect().width<=36&&layout.width<=Math.min(460,innerWidth*.94)+1;
              const safety=body.children.length===1&&body.textContent==='Safety note'&&!body.hidden;
              const red=getComputedStyle(button).backgroundColor==='rgb(180, 35, 24)';
              const cancelFocus=document.activeElement===$('wordConfirmCancel');
              $('wordConfirmClose').click();const cancelled=await pending;
              results.push(Boolean(style&&safety&&red===(variant==='danger')&&cancelFocus&&!cancelled&&parent.open&&!dialog.open&&origin.textContent===old));
            }
            const accepted=techConfirm({title:'Update premade?',message:'Test',accept:'Update Premade',tone:'warning'});
            $('wordConfirmAccept').click();results.push(await accepted);
            const escaped=techConfirm({title:'Delete test?',message:'Test',tone:'danger'});dialog.dispatchEvent(new Event('cancel',{cancelable:true}));results.push(!(await escaped)&&parent.open);
            return results;
          }finally{if(dialog.open)finishWordConfirm(false);if(parent.open)parent.close();}
        });
        assert.deepEqual(confirmDesign,[true,true,true,true,true,true]);
        console.log('PASS: '+name+' four confirmation variants, visible safety notes, X, Escape and confirm preserve parent.');
        const installed=name==='Android installed app';
        assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('ta-android-zoom-lock')),installed);
        if(installed){
          assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('sigCanvas')).touchAction),'none');
          assert.equal(await page.evaluate(()=>getComputedStyle(document.body).touchAction),'pan-x pan-y');
          await page.evaluate(()=>document.getElementById('savedPreview').setAttribute('open',''));
          await page.waitForFunction(()=>!document.documentElement.classList.contains('ta-android-zoom-lock'));
          await page.evaluate(()=>document.getElementById('savedPreview').removeAttribute('open'));
          await page.waitForFunction(()=>document.documentElement.classList.contains('ta-android-zoom-lock'));
          console.log('PASS: Android installed app zoom policy, signature exception and document preview unlock.');
          const excelZoom=await page.evaluate(async()=>{
            const dialog=document.getElementById('savedPreview'),name=document.getElementById('savedPreviewName'),host=document.getElementById('savedPreviewHost'),root=document.documentElement,oldName=name.textContent;
            const stage=document.createElement('div'),table=document.createElement('table'),zoom=document.createElement('select');
            stage.className='excel-preview-grid';zoom.setAttribute('aria-label','Excel preview zoom');for(const v of ['fit','0.5','1','1.5','2'])zoom.add(new Option(v,v));zoom.value='0.5';table.style.zoom='0.5';zoom.onchange=()=>{table.style.zoom=zoom.value;};
            stage.append(table);host.append(zoom,stage);name.textContent='test.xlsx';dialog.showModal();await Promise.resolve();
            const fire=(type,dist)=>{const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(e,'touches',{value:[{clientX:0,clientY:0},{clientX:dist,clientY:0}]});table.dispatchEvent(e);return e.defaultPrevented;};
            try{
              const locked=root.classList.contains('ta-android-zoom-lock'),start=fire('touchstart',100),move=fire('touchmove',200),scaled=table.style.zoom==='1'&&zoom.value==='1';
              dialog.close();await Promise.resolve();
              return {locked,start,move,scaled,closedLocked:root.classList.contains('ta-android-zoom-lock')};
            }finally{if(dialog.open)dialog.close();stage.remove();zoom.remove();name.textContent=oldName;}
          });
          assert.deepEqual(excelZoom,{locked:true,start:true,move:true,scaled:true,closedLocked:true});
          console.log('PASS: Android Excel pinch scales worksheet only and keeps app zoom locked.');
          const layout=await page.evaluate(()=>{
            const root=document.documentElement,main=document.getElementById('main'),shell=document.querySelector('.layout'),pages=[...main.querySelectorAll(':scope > .page')],states=pages.map(p=>p.hidden),oldInert=shell.inert;
            const w=pages.find(p=>p.dataset.page==='workspace');
            try{
              shell.inert=false;pages.forEach(p=>p.hidden=p!==w);
              const result={rootX:getComputedStyle(root).overflowX,rootWidth:root.clientWidth,scrollWidth:root.scrollWidth,mainX:getComputedStyle(main).overflowX,mainY:getComputedStyle(main).overflowY,mainHeight:main.clientHeight,mainScroll:main.scrollHeight,cards:[...w.querySelectorAll('[data-workspace]')].length};
              return result;
            }finally{pages.forEach((p,i)=>p.hidden=states[i]);shell.inert=oldInert;}
          });
          assert.equal(layout.rootX,'hidden');assert.equal(layout.mainX,'hidden');assert.equal(layout.mainY,'auto');
          assert.ok(layout.scrollWidth<=layout.rootWidth+1,'APK root must not overflow horizontally');
          assert.equal(layout.cards,7);assert.ok(layout.mainHeight>0,'Workspace needs a visible viewport');
          assert.ok(layout.mainScroll<=layout.mainHeight+2,'Workspace must not scroll when all cards fit');
          console.log('PASS: APK Workspace fits normal phone viewport without blank scrolling; horizontal root overflow locked.');

        }
        const workspaceSite=await page.evaluate(()=>{
          const oldSites=sites,home=$('filter'),workspace=$('taWorkspaceSite'),oldOptions=[...home.children],oldValue=home.value,oldWorkspaceOptions=[...workspace.children],oldWorkspaceValue=workspace.value;
          try{
            sites=['TEST-A','TEST-B'];home.replaceChildren(new Option('TEST-A','TEST-A'),new Option('TEST-B','TEST-B'));home.value='TEST-B';workspace.replaceChildren(new Option('TEST-A','TEST-A'));workspace.value='TEST-A';
            taSyncWorkspaceSites();
            const retained=workspace.value==='TEST-A',workspaceVisible=getComputedStyle(workspace.closest('.ta-workspace-site')).display!=='none',homeVisible=getComputedStyle(home.closest('.site-switcher')).display!=='none';
            const options=[...workspace.options].filter(o=>o.value).map(o=>o.value),noPlaceholder=workspace.options[0].hidden&&workspace.options[0].textContent==='';
            taSyncWorkspaceSites(true);
            return {retained,workspaceVisible,homeVisible,options,noPlaceholder,followsHome:workspace.value==='TEST-B',labels:[...document.querySelectorAll('label[for="filter"],label[for="taWorkspaceSite"]')].map(l=>l.textContent)};
          }finally{sites=oldSites;home.replaceChildren(...oldOptions);home.value=oldValue;workspace.replaceChildren(...oldWorkspaceOptions);workspace.value=oldWorkspaceValue;taFolderNoticePaint();}
        });
        assert.deepEqual(workspaceSite,{retained:true,workspaceVisible:true,homeVisible:true,options:['TEST-A','TEST-B'],noPlaceholder:true,followsHome:true,labels:['Site','Site']});
        console.log('PASS: '+name+' Home and Workspace site labels and lists retained without Select site placeholder.');
        const pendingLayout=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=$('taWorkspaceBody');
          const rows=[{issue:'UPS defective',location:'T2 EXIT',date:'2026-12-06',recommendation:'Replace UPS',status:'Pending',r:{name:'test-a.docx'}},{issue:'GP60 fault',location:'T1 ENTRY',date:'2026-11-16',recommendation:'Replace GP60',status:'Pending',r:{name:'test-b.docx'}}];
          taWorkspaceOpen('Pending Issues','MCIA');taRenderPendingSplit(host,rows,'MCIA',Array.from({length:3},(_,i)=>({r:{name:'unreadable-'+i+'.pdf'},reason:'No DOCX copy available'})),'test',()=>dlg.open);
          if(host.querySelector('.ta-age-panel,.ta-age-grid'))throw new Error('Pending Issue Aging panel must not be displayed');
          if(!host.textContent.includes('Age since service'))throw new Error('Individual issue age must remain available');
          const list=()=>[...host.querySelectorAll('.ta-p7-item')],visible=el=>getComputedStyle(el).display!=='none';
          const mobile=matchMedia('(max-width:700px)').matches,initial=list().length,stats=[...host.querySelectorAll('.ta-p7-stat strong')].map(x=>x.textContent),initialDetail=visible(host.querySelector('.ta-p7-detail'));
          const overviewDialog=host.querySelector('.ta-p7-overview-popup');$('taWorkspaceTitle').querySelector('button.ta-wc-overview-button').click();if(!overviewDialog.open)throw Error('Overview must open as a popup');const cards=[...host.querySelectorAll('.ta-p7-stat')],labels=cards.map(c=>c.querySelector('small')),values=cards.map(c=>c.querySelector('strong')),spread=els=>Math.max(...els.map(e=>e.getBoundingClientRect().top))-Math.min(...els.map(e=>e.getBoundingClientRect().top));const aligned=spread(labels)<1&&spread(values)<1&&new Set(labels.map(e=>getComputedStyle(e).fontWeight)).size===1;
          overviewDialog.close();list()[1].click();
          const selected=host.querySelector('.ta-p7-hero h3').textContent,rec=!!host.querySelector('.ta-p7-recommendation'),afterDetail=visible(host.querySelector('.ta-p7-detail'));
          const footer=host.querySelector('.ta-p7-commands'),statusEdit=host.querySelector('.ta-p7-status-edit');
          const menuLayout={menuRemoved:!$('taPendingHeaderMenu'),statusEditRemoved:!statusEdit,viewLabel:footer.querySelector('.ta-p7-report-button').textContent,containsNav:!!host.querySelector('.ta-p7-mobile-nav'),buttons:[...footer.querySelectorAll('button')].map(b=>b.textContent)};
          if(mobile)$('taWorkspaceClose').click();
          const backVisible=dlg.open&&visible(host.querySelector('.ta-p7-left'))&&(!mobile||!host.querySelector('.ta-p7-split').classList.contains('ta-p7-mobile-detail'));
          const filter=host.querySelector('.ta-pending-filter select');filter.value='T2 EXIT';filter.dispatchEvent(new Event('change'));
          const filtered=list().length,filteredTitle=host.querySelector('.ta-p7-hero h3').textContent;
          const search=host.querySelector('#taPendingSearch');search.value='no matching item';search.dispatchEvent(new Event('input'));const empty=list().length;
          const title=$('taWorkspaceTitle'),subtitle=$('taWorkspaceSubtitle'),overview=title.querySelector('button.ta-wc-overview-button');
          const header=title.textContent,siteHidden=subtitle.textContent==='',duplicateHeading=!!host.querySelector('.ta-p7-heading');
          overview.click();const reset=list().length;if(!overviewDialog.open)throw Error('Overview popup did not reopen');overviewDialog.close();
          dlg.close();return {mobile,initial,stats,aligned,initialDetail,selected,rec,afterDetail,backVisible,filtered,filteredTitle,empty,header,siteHidden,duplicateHeading,reset,menuLayout};
        });
        assert.deepEqual(pendingLayout.menuLayout,{menuRemoved:true,statusEditRemoved:true,viewLabel:'Edit Word',containsNav:false,buttons:['Edit Word','Create Troubleshoot']});
        const longResolved=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=$('taWorkspaceBody'),rows=Array.from({length:48},(_,i)=>({verified:true,noIssue:false,status:'Resolved',type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-08',equipmentCategory:'GP60',issue:'Resolved reader '+i,location:'T2',r:{name:'resolved-'+i+'.docx'}}));
          taWorkspaceOpen('Pending Issues','MCIA');
          try{
            taRenderPendingSplit(host,[],'MCIA',[],'test',()=>dlg.open,null,rows);
            host.querySelector('[data-pending-status="resolved"]').click();
            const mobile=matchMedia('(max-width:700px)').matches,list=host.querySelector('.ta-p7-list'),scroller=mobile?host:list,last=list.lastElementChild;
            const range=scroller.scrollHeight-scroller.clientHeight,overflow=getComputedStyle(scroller).overflowY;
            scroller.scrollTop=scroller.scrollHeight;
            const moved=scroller.scrollTop>0,bounds=scroller.getBoundingClientRect(),end=last.getBoundingClientRect(),reachable=end.top>=bounds.top-1&&end.bottom<=bounds.bottom+1;
            if(mobile){const before=host.scrollTop;last.click();const opened=host.querySelector('.ta-p7-hero h3').textContent==='Resolved reader 47'&&host.scrollTop===0;$('taWorkspaceClose').click();return {range,overflow,moved,reachable,opened,restored:Math.abs(host.scrollTop-before)<2};}
            return {range,overflow,moved,reachable,opened:true,restored:true};
          }finally{dlg.close();}
        });
        assert.ok(longResolved.range>0);assert.equal(longResolved.overflow,'auto');assert.ok(longResolved.moved&&longResolved.reachable&&longResolved.opened&&longResolved.restored,JSON.stringify(longResolved));
        console.log('PASS: '+name+' 48 resolved reports scroll to the last item and return to the same list position.');
        const createdResolved=await page.evaluate(async()=>{
          const base={type:'TECHNICAL-REPORT',site:'MCIA',date:'2026-12-09',company:'Test',branch:'Test',location:'T2',equipmentCategory:'GP60',status:'Resolved',causes:'Fault',action:'Repaired',remarks:'',recommendation:'',subjectNaming:true,createdFromTemplate:true};
          const rows=[];for(const [id,mode] of [['repair','DAMAGED'],['install','INSTALLATION']]){const q={...base,subject:id,mode},f=await nrBuild(q,{},q,null),name='TR-2026-12-09-MCIA-T2-'+id+'.docx';rows.push({name,site:q.site,category:q.type,path:q.site+'/2026/12/TECHNICAL-REPORT/'+name,modified:1,handle:{id,getFile:async()=>f}});}
          const items=await taAnalyticsScan(rows,'test',()=>true,null,taAnalyticsLogicalRows(rows),taParseIndexedReport);
          return {reports:items.map(x=>[x.r.handle.id,x.mode,x.status,x.verified]).sort((a,b)=>a[0].localeCompare(b[0])),resolved:taResolvedIssueItems(items).map(x=>x.r.handle.id).sort(),analytics:(()=>{const stats=taAnalyticsStats(items,'All','All');return {resolved:stats.resolved,issues:stats.issueTotal,trend:stats.trend.reduce((n,x)=>n+x.count,0),graphTotal:stats.equipment.reduce((n,x)=>n+x[1],0),modes:items.filter(taAnalyticsIssueScope).map(x=>x.mode)};})()};
        });
        assert.deepEqual(createdResolved,{reports:[['install','INSTALLATION','Resolved',true],['repair','DAMAGED','Resolved',true]],resolved:['install','repair'],analytics:{resolved:2,issues:1,trend:1,graphTotal:1,modes:['DAMAGED']}});
        const resolvedHistory=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=$('taWorkspaceBody');
          const base={verified:true,noIssue:false,status:'Resolved',type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-08',equipmentCategory:'GP60',r:{name:'resolved.docx'}};
          const candidates=[{...base,issue:'Reader repaired',location:'T2 EXIT'},{...base,issue:'Daily fault repaired',location:'T1 ENTRY',type:'DAILY-REPORT',mode:''},{...base,issue:'New installation',mode:'INSTALLATION'},{...base,issue:'Pending fault',status:'Pending'},{...base,issue:'Unreadable',verified:false},{...base,issue:'No issue',noIssue:true}];
          const resolved=taResolvedIssueItems(candidates);
          const pending=[{...base,issue:'Pending fault',status:'Pending',location:'T3'}];
          taWorkspaceOpen('Pending Issues','MCIA');
          try{
            taRenderPendingSplit(host,pending,'MCIA',[],'test',()=>dlg.open,null,resolved);
            const list=()=>[...host.querySelectorAll('.ta-p7-item')],tab=key=>host.querySelector('[data-pending-status="'+key+'"]');
            const initial=list().length,labels=[tab('pending').textContent,tab('resolved').textContent];const pendingColors=[getComputedStyle(tab('pending')).backgroundColor,getComputedStyle(tab('pending')).color,getComputedStyle(tab('resolved')).color];
            tab('resolved').click();
            const resolvedColors=[getComputedStyle(tab('resolved')).backgroundColor,getComputedStyle(tab('resolved')).color,getComputedStyle(tab('pending')).color];
            const titles=list().map(x=>x.querySelector('strong').textContent);
            const statuses=list().map(x=>x.querySelector('.ta-pending-v504-status').textContent),modes=list().map(x=>x.querySelector('.ta-p7-resolved-mode')?.textContent);
            const locations=[...host.querySelector('.ta-pending-filter select').options].map(x=>x.value);
            const footer=host.querySelector('.ta-p7-footer').textContent;
            list()[0].click();
            const detail=host.querySelector('.ta-p7-detail'),actions=[...detail.querySelectorAll('.ta-p7-commands button')].map(b=>b.textContent);
            const steps=[...detail.querySelectorAll('[data-progress-state]')].map(x=>x.dataset.progressState);
            const detailText=detail.textContent;
            const headerActions=[...detail.querySelectorAll('.ta-p7-header-actions button')].map(b=>b.getAttribute('aria-label'));
            if(matchMedia('(max-width:700px)').matches)$('taWorkspaceClose').click();
            const search=$('taPendingSearch');search.value='Daily fault';search.dispatchEvent(new Event('input'));const filtered=list().length;search.value='Installation';search.dispatchEvent(new Event('input'));const installationMatches=list().map(x=>x.querySelector('strong').textContent);
            search.value='';search.dispatchEvent(new Event('input'));tab('pending').click();const back=list().map(x=>x.querySelector('strong').textContent);
            return {initial,labels,titles,statuses,modes,installationMatches,locations,footer,actions,steps,pendingColors,resolvedColors,hasOpenAge:detailText.includes('days open'),headerActions,filtered,back};
          }finally{dlg.close();}
        });
        assert.deepEqual(resolvedHistory,{initial:1,labels:['Pending','Resolved'],titles:['Reader repaired','Daily fault repaired','New installation'],statuses:['Resolved','Resolved','Resolved'],modes:['Troubleshoot','Daily Report','Installation'],installationMatches:['New installation'],locations:['','T1 ENTRY','T2 EXIT'],footer:'Showing 3 of 3 resolved issues.',actions:[],steps:['done','done'],pendingColors:['rgb(150, 98, 13)','rgb(255, 255, 255)','rgb(21, 128, 61)'],resolvedColors:['rgb(21, 128, 61)','rgb(255, 255, 255)','rgb(150, 98, 13)'],hasOpenAge:false,headerActions:['View Word','Locate Word'],filtered:1,back:['Pending fault']});
        console.log('PASS: '+name+' resolved issue history, preview and locate only, status filtering, completed progress, and return to pending.');
        const pendingNotice=await page.evaluate(()=>{
          const b=element('button','Pending'),m=element('span',undefined,'ta-pending-new-notice');b.append(m);
          taPendingNoticePaint(b,0);const initial=m.style.display==='none'&&b.textContent==='Pending';
          taPendingNoticePaint(b,2);const added=m.style.display==='inline'&&m.textContent===' (2)'&&b.textContent==='Pending (2)'&&!m.children.length&&b.getAttribute('aria-label')==='Pending — 2 new issues';
          taPendingNoticePaint(b,0);return {initial,added,cleared:m.style.display==='none'&&b.textContent==='Pending'};
        });assert.deepEqual(pendingNotice,{initial:true,added:true,cleared:true});

        const pendingRowNotice=await page.evaluate(()=>{
          const old={taFolderNoticeAccount,taFolderNoticeLoad,taFolderNoticePersist},dlg=$('taWorkspaceDialog'),host=$('taWorkspaceBody');
          const make=(id,status='Pending')=>({verified:true,noIssue:false,status,type:'TECHNICAL-REPORT',mode:'DAMAGED',date:'2026-12-08',issue:id,location:'T2',equipmentCategory:'GP60',r:{name:id+'.docx',handle:{id},modified:1}});
          const a=make('new-a'),b=make('new-b'),existing=make('old'),resolved=make('resolved','Resolved'),key=taFolderNoticeKey('MCIA','pending'),other=taFolderNoticeKey('OTHER','pending'),weekly=taFolderNoticeKey('MCIA','WEEKLY-MONITORING');
          const state={unread:{[key]:['f:new-a','f:resolved'],[other]:['f:new-a']},files:{'f:new-a':{site:'MCIA',modified:1,pending:true},'f:new-b':{site:'MCIA',modified:1,pending:null,notifyPending:true,newPendingCandidate:true},'f:old':{site:'MCIA',modified:1,pending:true},'f:resolved':{site:'MCIA',modified:1,pending:true}}};
          try{
            taFolderNoticeAccount=()=> 'test-owner';taFolderNoticeLoad=()=>state;taFolderNoticePersist=()=>{};
            taFolderNoticeReadPending('MCIA',[a,b,existing,resolved]);
            taWorkspaceOpen('Pending Issues','MCIA');taRenderPendingSplit(host,[a,b,existing],'MCIA',[],'test-owner',()=>dlg.open,null,[resolved]);
            const tab=k=>host.querySelector('[data-pending-status="'+k+'"]'),dots=()=>[...host.querySelectorAll('.ta-p7-item[data-new-content]')].map(n=>n.querySelector('strong').textContent),count=()=>tab('pending').textContent;
            const initial=[count(),dots()];tab('resolved').click();const resolvedDots=dots();tab('pending').click();const retained=[count(),dots()];
            const pick=id=>[...host.querySelectorAll('.ta-p7-item')].find(n=>n.querySelector('strong').textContent===id).click();
            pick('new-a');if(matchMedia('(max-width:700px)').matches)$('taWorkspaceClose').click();const afterOne=[count(),dots()];
            pick('new-b');if(matchMedia('(max-width:700px)').matches)$('taWorkspaceClose').click();const afterBoth=[count(),dots()];
            return {initial,resolvedDots,retained,afterOne,afterBoth,other:state.unread[other],weekly:state.unread[weekly],cleared:!state.unread[key]};
          }finally{if(dlg.open)dlg.close();({taFolderNoticeAccount,taFolderNoticeLoad,taFolderNoticePersist}=old);}
        });
        assert.deepEqual(pendingRowNotice,{initial:['Pending (2)',['new-a','new-b']],resolvedDots:[],retained:['Pending (2)',['new-a','new-b']],afterOne:['Pending (1)',['new-b']],afterBoth:['Pending',[]],other:['f:new-a'],weekly:['p:new-b'],cleared:true});
        console.log('PASS: '+name+' individual pending row dots and unread count acknowledgment.');
        const resolvedNotice=await page.evaluate(()=>{
          const old={taFolderNoticeAccount,taFolderNoticeLoad,taFolderNoticePersist},dlg=$('taWorkspaceDialog'),host=$('taWorkspaceBody'),select=$('taWorkspaceSite'),oldSite=select.value,option=new Option('Notice test site','NOTICE-TEST');
          const site=option.value,make=(id,mode='DAMAGED')=>({verified:true,noIssue:false,status:'Resolved',type:'TECHNICAL-REPORT',mode,date:'2026-12-09',issue:id,location:'T2',equipmentCategory:'GP60',r:{name:id+'.docx',handle:{id},modified:1}});
          const fresh=make('new-resolved'),oldReport=make('old-resolved'),installation=make('install','INSTALLATION'),key=taFolderNoticeKey(site,'resolved'),pendingKey=taFolderNoticeKey(site,'pending');
          const entry=(notifyPending,resolved=null)=>({site,type:'TECHNICAL-REPORT',modified:1,pending:false,resolved,notifyPending});
          const state={unread:{},files:{'f:new-resolved':entry(true),'f:old-resolved':entry(false),'f:install':entry(true)}};
          try{
            select.append(option);select.value=site;taFolderNoticeAccount=()=> 'test-owner';taFolderNoticeLoad=()=>state;taFolderNoticePersist=()=>{};
            taFolderNoticeReadPending(site,[fresh,oldReport,installation]);
            const shortcut=$('taWorkspace').querySelector('[data-workspace="pending"]'),before=shortcut.classList.contains('ta-folder-unread');
            taWorkspaceOpen('Pending Issues',site);taRenderPendingSplit(host,[],site,[],'test-owner',()=>dlg.open,null,taResolvedIssueItems([fresh,oldReport,installation]));
            const tab=k=>host.querySelector('[data-pending-status="'+k+'"]');const initial=[tab('pending').textContent,tab('resolved').textContent,[...(state.unread[key]||[])]];
            tab('resolved').click();const marked=[...host.querySelectorAll('.ta-p7-item[data-new-content]')].map(n=>n.querySelector('strong').textContent);
            host.querySelector('.ta-p7-item[data-new-content]').click();if(matchMedia('(max-width:700px)').matches)$('taWorkspaceClose').click();const remaining=[tab('resolved').textContent,shortcut.classList.contains('ta-folder-unread')];host.querySelector('.ta-p7-item[data-new-content]').click();if(matchMedia('(max-width:700px)').matches)$('taWorkspaceClose').click();
            const cleared=[tab('resolved').textContent,shortcut.classList.contains('ta-folder-unread'),!!state.unread[key],!!state.unread[pendingKey]];
            taFolderNoticeReadPending(site,[fresh,oldReport,installation]);const noRepeat=!state.unread[key];
            return {before,initial,marked,remaining,cleared,noRepeat};
          }finally{if(dlg.open)dlg.close();option.remove();select.value=oldSite;({taFolderNoticeAccount,taFolderNoticeLoad,taFolderNoticePersist}=old);taFolderNoticePaint();}
        });
        assert.deepEqual(resolvedNotice,{before:true,initial:['Pending','Resolved (2)',['f:new-resolved','f:install']],marked:['new-resolved','install'],remaining:['Resolved (1)',true],cleared:['Resolved',false,false,false],noRepeat:true});
        console.log('PASS: '+name+' new resolved count, row dot, workspace indicator and acknowledgment; installation included, baseline records excluded.');

        const pendingTroubleshootData=await page.evaluate(()=>{const q=taPendingTroubleshootData('MCIA',{date:{value:'2026-12-08'},location:{value:'OTHER LOCATION'},subject:{value:' reader fault '},equipmentCategory:{value:'GP60'},status:{value:'Pending'},remarks:{value:'Follow up'}},'T2','GP60');return {type:q.type,mode:q.mode,subject:q.subject,site:q.site,location:q.location,category:q.equipmentCategory,status:q.status,remarks:q.remarks,linked:Object.hasOwn(q,'warrantyLink')};});assert.deepEqual(pendingTroubleshootData,{type:'TECHNICAL-REPORT',mode:'DAMAGED',subject:'READER FAULT',site:'MCIA',location:'T2',category:'GP60',status:'Resolved',remarks:'Follow up',linked:false});
        const pendingAI=await page.evaluate(()=>{const parent=$('taWorkspaceDialog');taWorkspaceOpen('Pending Issues','MCIA');const popup=element('dialog',undefined,'ta-pending-troubleshoot-popup'),trigger=element('button','Generate AI');trigger.type='button';let picked='';const panel=taPendingAiChoices(trigger,[{label:'Gemini AI',run:()=>picked='gemini'},{label:'Groq AI',run:()=>picked='groq'}],()=>true);popup.append(trigger,panel);parent.append(popup);popup.showModal();try{const initial=panel.hidden;trigger.click();const providers=[...panel.querySelectorAll('button')].map(b=>b.textContent),inside=panel.closest('dialog')===popup,visible=!panel.hidden&&getComputedStyle(panel).display!=='none';panel.querySelectorAll('button')[1].click();return {initial,providers,inside,visible,picked,closed:panel.hidden,expanded:trigger.getAttribute('aria-expanded')};}finally{popup.close();popup.remove();parent.close();}});assert.deepEqual(pendingAI,{initial:true,providers:['Gemini AI','Groq AI'],inside:true,visible:true,picked:'groq',closed:true,expanded:'false'});
        if(name!=='Desktop'){
          const pendingScroll=await page.evaluate(()=>{
            const parent=$('taWorkspaceDialog');taWorkspaceOpen('Pending Issues','MCIA');
            const popup=element('dialog',undefined,'ta-wc-details-popup ta-pending-troubleshoot-popup');popup.id='taPendingTroubleshootDialog';
            const head=element('div',undefined,'ta-wc-popup-head'),form=element('form',undefined,'ta-warranty-form ta-warranty-troubleshoot');
            head.append(element('h3','Create Troubleshoot Report'),element('button','×','ta-wc-history-close'));
            for(let i=0;i<20;i++){const section=element('section',undefined,'nr-section ta-wt-section');section.style.minHeight='90px';section.append(element('label','Report field '+i),element('input'));form.append(section);}
            const last=element('button','Create','primary');last.type='button';form.append(last);popup.append(head,form);parent.append(popup);popup.showModal();
            try{const top=head.getBoundingClientRect().top;const overflow=getComputedStyle(form).overflowY;const range=form.scrollHeight-form.clientHeight;form.scrollTop=form.scrollHeight;const b=last.getBoundingClientRect(),f=form.getBoundingClientRect();return {overflow,range,scrolled:form.scrollTop>0,headerFixed:Math.abs(head.getBoundingClientRect().top-top)<1,lastVisible:b.bottom<=f.bottom+1&&b.top>=f.top};}
            finally{popup.close();popup.remove();parent.close();}
          });
          assert.equal(pendingScroll.overflow,'auto');assert.ok(pendingScroll.range>0);assert.equal(pendingScroll.scrolled,true);assert.equal(pendingScroll.headerFixed,true);assert.equal(pendingScroll.lastVisible,true);
          console.log('PASS: '+name+' pending troubleshoot form scrolls to Create with a fixed header.');
        }
        console.log('PASS: '+name+' pending troubleshoot fixed location and modal-local AI provider choices.');
        console.log('PASS: '+name+' standalone pending troubleshoot report naming and data.');
        assert.equal(pendingLayout.initial,2);assert.deepEqual(pendingLayout.stats,['2','2','3']);assert.equal(pendingLayout.aligned,true);
        assert.equal(pendingLayout.initialDetail,!pendingLayout.mobile);assert.equal(pendingLayout.afterDetail,true);
        assert.equal(pendingLayout.selected,'GP60 fault');assert.equal(pendingLayout.rec,false);assert.equal(pendingLayout.backVisible,true);
        assert.equal(pendingLayout.filtered,1);assert.equal(pendingLayout.filteredTitle,'UPS defective');assert.equal(pendingLayout.empty,0);
        assert.equal(pendingLayout.header,'Overview');assert.equal(pendingLayout.siteHidden,true);assert.equal(pendingLayout.duplicateHeading,false);assert.equal(pendingLayout.reset,0);
        const trace=await page.evaluate(()=>{
          const oldOwner=taOwner,owner='trace-smoke',workspace=$('taWorkspaceDialog');
          try{taOwner=()=>owner;const host=taWorkspaceOpen('Pending Issues','MCIA'),items=[{r:{name:'missing.docx.pdf',path:'MCIA/missing.docx.pdf'},reason:'No DOCX copy available',date:'2026-12-07'},{r:{name:'unreadable.docx',path:'MCIA/unreadable.docx'},reason:'Word details could not be read'}];
          taRenderPendingSplit(host,[],'MCIA',items,owner,()=>workspace.open);$('taWorkspaceTitle').querySelector('button.ta-wc-overview-button').click();host.querySelector('button.ta-p7-stat.unread').click();const dialog=$('taUnreadReportsDialog');
          const rows=[...dialog.querySelectorAll('.ta-unread-row')].map(r=>[r.querySelector('strong').title,r.querySelector('.ta-unread-reason').textContent]);const triggers=[...dialog.querySelectorAll('.ta-unread-more')];triggers[0].click();const menu=dialog.querySelector('.ta-unread-menu:not([hidden])'),actions=[...menu.querySelectorAll('button')].map(b=>b.textContent);triggers[1].click();const single=dialog.querySelectorAll('.ta-unread-menu:not([hidden])').length===1;dialog.querySelector('.location-close').click();const returned=workspace.open&&!dialog.open;return {rows,returned,actions,single};}
          finally{const d=$('taUnreadReportsDialog');if(d?.open)d.close();d?.remove();if(workspace.open)workspace.close();taOwner=oldOwner;}
        });
        assert.deepEqual(trace,{rows:[['missing.docx.pdf','No Word copy available'],['unreadable.docx','Word details could not be read']],returned:true,actions:['View report','Locate file','Save as Word','Save as PDF'],single:true});
        console.log('PASS: '+name+' unreadable report trace with filenames and reasons.');
        const locateUnreadable=await page.evaluate(()=>{
          const owner='locate-unreadable-smoke',site='MCIA',workspace=$('taWorkspaceDialog'),oldOwner=taOwner,oldLibrary=library,oldSites=sites,oldPage=showPage,oldSelect=selectLibrarySite,oldOpen=openReportFolder,oldFolder=taDailySearchOpenFolder,oldBlocked=cloudBrowseBlocked;
          const calls=[],r={name:'TR-2026-12-07-MCIA-DAILY-REPORT.pdf',path:'MCIA/2026/12/DAILY-REPORT/TR-2026-12-07-MCIA-DAILY-REPORT.pdf',category:'DAILY-REPORT',site,handle:{id:'locate-pdf'}};
          try{taOwner=()=>owner;library=[r];sites=[site];cloudBrowseBlocked=()=>false;
            showPage=page=>calls.push(['page',page]);selectLibrarySite=s=>calls.push(['site',s]);openReportFolder=type=>calls.push(['type',type]);taDailySearchOpenFolder=(folder,format,target)=>calls.push(['folder',folder.year,folder.month,format,target.path]);
            taWorkspaceOpen('Pending Issues',site);taOpenUnreadReports([{r,date:'2026-12-07',reason:'No DOCX copy available'}],site,owner,()=>workspace.open);const d=$('taUnreadReportsDialog');d.querySelector('.ta-unread-more').click();d.querySelector('[data-action="locate"]').click();return {calls,closed:!workspace.open&&!d.open,preview:$('savedPreview').open};
          }finally{const d=$('taUnreadReportsDialog');if(d?.open)d.close();d?.remove();if(workspace.open)workspace.close();taOwner=oldOwner;library=oldLibrary;sites=oldSites;showPage=oldPage;selectLibrarySite=oldSelect;openReportFolder=oldOpen;taDailySearchOpenFolder=oldFolder;cloudBrowseBlocked=oldBlocked;}
        });
        assert.deepEqual(locateUnreadable,{calls:[['page','saved'],['site','MCIA'],['type','DAILY-REPORT'],['folder','2026','12','PDF','MCIA/2026/12/DAILY-REPORT/TR-2026-12-07-MCIA-DAILY-REPORT.pdf']],closed:true,preview:false});
        console.log('PASS: '+name+' locate unreadable file routes directly to original folder and format.');
        const previewReturn=await page.evaluate(()=>{
          const dialog=$('taWorkspaceDialog'),preview=$('savedPreview');
          const oldLibrary=library,oldOwner=taOwner,oldEdit=editLibraryWord;
          const report={path:'__pending_preview_test__.docx',name:'preview-test.docx',handle:{id:'preview-test',getFile:()=>Promise.reject(new Error('Test fixture'))}};
          try{
            library=[report];taOwner=()=> 'preview-test';
            const host=taWorkspaceOpen('Pending Issues','MCIA');
            taRenderPendingSplit(host,[{issue:'Selected pending report',location:'T2',date:'2026-12-07',recommendation:'Test',status:'Pending',r:report}],'MCIA',[],'preview-test',()=>dialog.open);
            host.querySelector('.ta-p7-item').click();
            const before=host.querySelector('.ta-p7-hero h3').textContent;
            void showSavedPreview(report);
            const bothOpen=dialog.open&&preview.open;
            $('savedPreviewClose').click();
            const retained=dialog.open&&!preview.open&&host.querySelector('.ta-p7-hero h3').textContent===before&&host.querySelector('.ta-p7-split').classList.contains('ta-p7-mobile-detail');
            editLibraryWord=()=>{$('wordEditor').showModal();};host.querySelector('.ta-p7-commands .ta-p7-view').click();const editorOpened=dialog.open&&$('wordEditor').open;$('wordEditor').close();const editorRetained=dialog.open&&host.querySelector('.ta-p7-hero h3').textContent===before;return {bothOpen,retained,editorOpened,editorRetained};
          }finally{if(preview.open)closeSavedPreview();if($('wordEditor').open)$('wordEditor').close();if(dialog.open)dialog.close();library=oldLibrary;taOwner=oldOwner;editLibraryWord=oldEdit;}
        });
        assert.deepEqual(previewReturn,{bothOpen:true,retained:true,editorOpened:true,editorRetained:true});
        console.log('PASS: '+name+' pending report preview closes back to selected issue.');
        const analyticsReturn=await page.evaluate(async()=>{
          const parent=$('taWorkspaceDialog'),preview=$('savedPreview'),oldLibrary=library,oldOwner=taOwner,oldEdit=editLibraryWord;
          const report={path:'__analytics_preview_test__.docx',name:'analytics-preview.docx',handle:{id:'analytics-test',getFile:()=>Promise.reject(new Error('Test fixture'))}};
          try{
            library=[report];taOwner=()=> 'analytics-test';
            const host=taWorkspaceOpen('Equipment Analytics','MCIA');
            const item={r:report,type:'TECHNICAL-REPORT',issue:'UPS defect',location:'T2',date:'2026-12-07',equipment:'UNCLASSIFIED',status:'Pending',verified:false};
            const results=[];
            for(const [review,status] of [[false,''],[true,''],[false,'Pending']]){
              taOpenUnclassifiedTrace([item],'MCIA','2026','12',review,status);
              const trace=$('taUnclassifiedTraceDialog'),search=trace.querySelector('input');
              search.value='UPS';search.dispatchEvent(new Event('input'));
              [...trace.querySelectorAll('button')].find(b=>b.textContent==='View report').click();
              const allOpen=parent.open&&trace.open&&preview.open;
              $('savedPreviewClose').click();
              editLibraryWord=()=>{$('wordEditor').showModal();};[...trace.querySelectorAll('button')].find(b=>b.textContent==='Edit Word').click();const editorOpened=parent.open&&trace.open&&$('wordEditor').open;$('wordEditor').close();results.push(allOpen&&editorOpened&&parent.open&&trace.open&&!preview.open&&search.value==='UPS');
              await new Promise(resolve=>{trace.addEventListener('close',resolve,{once:true});trace.close();});
            }
            return results;
          }finally{if(preview.open)closeSavedPreview();const t=$('taUnclassifiedTraceDialog');if(t?.open)t.close();if($('wordEditor').open)$('wordEditor').close();if(parent.open)parent.close();library=oldLibrary;taOwner=oldOwner;editLibraryWord=oldEdit;}
        });
        assert.deepEqual(analyticsReturn,[true,true,true]);
        console.log('PASS: '+name+' analytics unclassified, review and status previews preserve report trace.');

        const warrantyMetric=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Equipment Analytics','MCIA'),oldWarranty=taWorkspaceWarranty,oldOwner=taOwner,site=$('taWorkspaceSite'),oldSite=site.value,oldOptions=[...site.options].map(o=>o.cloneNode(true)),today=localDate(),shift=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
          const rows=[{id:'active',start:shift(-30),expiry:shift(120)},{id:'soon',start:shift(-30),expiry:shift(2)},{id:'expired',start:shift(-30),expiry:shift(-1)}];let opened='';
          try{site.replaceChildren(new Option('MCIA','MCIA'));site.value='MCIA';taOwner=()=> 'warranty-metric-test';taWorkspaceWarranty=mode=>{opened=mode;};taRenderAnalytics(host,[],'MCIA',rows);const get=()=>host.querySelector('[data-analytics-warranty="available"]');const count=get().querySelector('strong').textContent;const month=$('taAnalyticsMonth');month.value='01';month.dispatchEvent(new Event('change'));const filtered=get().querySelector('strong').textContent;$('taWorkspaceTitle').querySelector('.ta-wc-overview-button').click();get().click();return {count,filtered,opened,unavailable:taAnalyticsAvailableWarrantyCount(null),empty:taAnalyticsAvailableWarrantyCount([]),statusCards:host.querySelector('.ta-analytics-status-grid').children.length};}finally{taWorkspaceWarranty=oldWarranty;taOwner=oldOwner;site.replaceChildren(...oldOptions);site.value=oldSite;if(dlg.open)dlg.close();}
        });
        assert.deepEqual(warrantyMetric,{count:'2',filtered:'2',opened:'all',unavailable:null,empty:0,statusCards:4});
        console.log('PASS: '+name+' available warranty metric counts active and expiring-soon accepted warranties, excludes expired, opens Warranty Center and is independent of report date filters.');
        const compactOverview=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Equipment Analytics','MCIA');
          const mobile=matchMedia('(max-width:760px), (max-height:500px) and (pointer:coarse)').matches;
          if(!mobile){dlg.close();return true;}
          const popup=element('dialog',undefined,'ta-wc-details-popup ta-p7-overview-popup'),head=element('div',undefined,'ta-wc-popup-head'),body=element('div');
          head.append(element('h3','Overview'),element('button','×'));body.style.height='100px';popup.append(head,body);host.append(popup);popup.showModal();
          const r=popup.getBoundingClientRect(),b=body.getBoundingClientRect(),style=getComputedStyle(popup),vh=document.documentElement.clientHeight;
          const compact=r.height<vh-40&&r.bottom-b.bottom>=10&&r.bottom-b.bottom<35&&Math.abs((r.top+r.bottom)/2-vh/2)<4&&parseFloat(style.paddingLeft)>=12&&popup.scrollHeight<=popup.clientHeight+1;
          body.style.height=(vh*2)+'px';const tall=popup.getBoundingClientRect(),scrolls=tall.height<=vh-26&&popup.scrollHeight>popup.clientHeight+20&&getComputedStyle(popup).overflowY==='auto';
          popup.close();dlg.close();return compact&&scrolls;
        });assert.equal(compactOverview,true);
        console.log('PASS: '+name+' overview dialogs fit content, center on mobile and scroll only when needed.');
        const analyticsHeader=await page.evaluate(async()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Equipment Analytics','MCIA');
          taRenderAnalytics(host,[],'MCIA',[]);
          if(host.querySelector('.ta-analytics-note'))throw new Error('Analytics explanatory note must not be displayed');
          const title=$('taWorkspaceTitle'),subtitle=$('taWorkspaceSubtitle'),year=$('taAnalyticsYear'),month=$('taAnalyticsMonth'),toggle=title.querySelector('button.ta-wc-overview-button'),wrap=()=>host.querySelector('#taAnalyticsOverview');
          const initial=!wrap().open&&wrap().getBoundingClientRect().height===0&&toggle.getAttribute('aria-expanded')==='false',graphVisible=[...host.querySelectorAll('.ta-analytics-bars,.ta-analytics-compact-issues')].some(graph=>graph.getBoundingClientRect().width>0);
          month.value='01';month.dispatchEvent(new Event('change'));toggle.click();await new Promise(r=>setTimeout(r,430));
          const opened=wrap().open&&wrap().getBoundingClientRect().height>0&&toggle.getAttribute('aria-expanded')==='true',arrowRemoved=!toggle.querySelector('svg');
          const summary=host.querySelector('.ta-analytics-total'),grid=summary.querySelector('.ta-analytics-breakdown'),cells=[...grid.children],widths=cells.map(c=>c.getBoundingClientRect().width),labels=cells.map(c=>c.querySelector('small'));
          const fullWidth=grid.getBoundingClientRect().width>=summary.clientWidth-34&&Math.max(...widths)-Math.min(...widths)<2&&Math.min(...widths)>60,readable=labels.every(l=>getComputedStyle(l).wordBreak==='normal'&&getComputedStyle(l).overflowWrap==='normal'&&l.scrollWidth<=l.clientWidth+1);
          month.value='02';month.dispatchEvent(new Event('change'));const retained=toggle.getAttribute('aria-expanded')==='true'&&wrap().open;
          wrap().querySelector('[aria-label="Close overview"]').click();await new Promise(r=>setTimeout(r,430));const closed=!wrap().open&&wrap().getBoundingClientRect().height===0&&toggle.getAttribute('aria-expanded')==='false';
          const result={title:title.textContent,subtitle:subtitle.textContent,year:year.value,month:month.value,menu:!$('taAnalyticsMenu').hidden,initial,graphVisible,opened,arrowRemoved,fullWidth,readable,retained,closed,graphStillVisible:[...host.querySelectorAll('.ta-analytics-bars,.ta-analytics-compact-issues')].some(graph=>graph.getBoundingClientRect().width>0)};
          dlg.close();return result;
        });
        assert.deepEqual(analyticsHeader,{title:'Overview',subtitle:'',year:'All',month:'02',menu:true,initial:true,graphVisible:true,opened:true,arrowRemoved:true,fullWidth:true,readable:true,retained:true,closed:true,graphStillVisible:true});
        console.log('PASS: '+name+' analytics overview popup, full-width report labels, retained filters and persistent chart.');
        const categoryReturn=await page.evaluate(()=>{
          const result=[];
          for(const kind of ['Warranty','Equipment Analytics','Add Warranty File']){
            const dialog=$('taWorkspaceDialog'),host=taWorkspaceOpen(kind==='Add Warranty File'?'Warranty':kind,'MCIA'),back=$('taAnalyticsBack');
            const panel=element('section',undefined,kind==='Add Warranty File'?'ta-warranty-recovery':'ta-category-list');let working=true,returns=0;
            panel.taCanReturn=()=>!working;host.append(panel);const goBack=()=>{returns++;panel.remove();back.hidden=true;host.append(element('p','Dashboard'));};if(kind==='Warranty'||kind==='Add Warranty File'){back.hidden=true;panel.taReturn=goBack;}else{back.hidden=false;back.onclick=goBack;}
            $('taWorkspaceClose').click();const protectedDuringSave=dialog.open&&panel.isConnected&&returns===0;
            working=false;$('taWorkspaceClose').click();const returned=dialog.open&&!panel.isConnected&&returns===1;
            result.push(protectedDuringSave&&returned);dialog.close();
          }return result;
        });
        assert.deepEqual(categoryReturn,[true,true,true]);
        const warrantyEditReturn=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Warranty','MCIA');
          $('taAnalyticsBack').hidden=true;
          const form=element('form',undefined,'ta-warranty-form');
          let working=true,returns=0;
          form.taCanReturn=()=>!working;
          form.taReturn=()=>{returns++;form.remove();host.append(element('p','Warranty Management'));};
          host.append(form);
          $('taWorkspaceClose').click();
          const guarded=dlg.open&&form.isConnected&&returns===0;
          working=false;$('taWorkspaceClose').click();
          const returned=dlg.open&&!form.isConnected&&returns===1&&host.textContent.includes('Warranty Management');
          const form2=element('form',undefined,'ta-warranty-form');
          form2.taCanReturn=()=>true;form2.taReturn=()=>{form2.remove();returns++;};host.append(form2);
          const escape=new Event('cancel',{cancelable:true});dlg.dispatchEvent(escape);
          const escaped=escape.defaultPrevented&&dlg.open&&!form2.isConnected&&returns===2;
          dlg.close();return {guarded,returned,escaped};
        });
        assert.deepEqual(warrantyEditReturn,{guarded:true,returned:true,escaped:true});
        console.log('PASS: '+name+' Warranty edit X/Escape return and save guard.');

        const warrantyReport=await page.evaluate(()=>{
          const oldLibrary=library,oldBlocked=cloudBrowseBlocked,oldPreview=showSavedPreview;
          const parent=$('taWorkspaceDialog'),preview=$('savedPreview');
          const report={path:'MCIA/TECHNICAL-REPORT/fixture.docx',name:'fixture.docx',site:'MCIA',category:'TECHNICAL-REPORT',handle:{id:'warranty-test'}};
          const source={fileId:'warranty-test',path:report.path},row={subject:'UPS installation',source};
          try{
            library=[report];cloudBrowseBlocked=()=>false;
            const host=taWorkspaceOpen('Warranty','MCIA'),detail=element('dialog');
            host.append(detail);detail.showModal();
            showSavedPreview=()=>preview.showModal();
            const info=taWarrantyReportInfo(row),opened=taWarrantyViewReport('MCIA',source),bothOpen=parent.open&&detail.open&&preview.open;
            preview.close();const returned=parent.open&&detail.open&&!preview.open;
            return {info,opened,bothOpen,returned,unknown:taWarrantyReportInfo({})};
          }finally{if(preview.open)preview.close();if(parent.open)parent.close();library=oldLibrary;cloudBrowseBlocked=oldBlocked;showSavedPreview=oldPreview;}
        });
        assert.deepEqual(warrantyReport,{info:[['Subject','UPS installation'],['Type of Report','Technical Report']],opened:true,bothOpen:true,returned:true,unknown:[['Subject','—'],['Type of Report','—']]});
        console.log('PASS: '+name+' warranty report metadata and nested report preview.');
        const locateReturn=await page.evaluate(()=>{
          const parent=$('taWorkspaceDialog'),report=$('reportDialog'),old={library,cloudBrowseBlocked,showPage,selectLibrarySite,openReportFolder,taDailySearchOpenFolder,taReportSearchFileFolder};
          const row={site:'MCIA',path:'MCIA/TECHNICAL-REPORT/fixture.docx',name:'fixture.docx',category:'TECHNICAL-REPORT',handle:{id:'history-locate'}};
          const detail=element('dialog');
          try{
            library=[row];cloudBrowseBlocked=()=>false;showPage=()=>{};selectLibrarySite=()=>{};openReportFolder=()=>report.showModal();taDailySearchOpenFolder=()=>{};taReportSearchFileFolder=()=>({});
            taWorkspaceOpen('Warranty','MCIA').append(detail);detail.showModal();
            taWarrantyLocate('MCIA',{fileId:'history-locate',path:row.path},true,detail);
            const located=parent.open&&detail.open&&report.open;
            report.close();return {located,returned:parent.open&&detail.open&&!report.open};
          }finally{if(report.open)report.close();if(detail.open)detail.close();detail.remove();if(parent.open)parent.close();({library,cloudBrowseBlocked,showPage,selectLibrarySite,openReportFolder,taDailySearchOpenFolder,taReportSearchFileFolder}=old);}
        });
        assert.deepEqual(locateReturn,{located:true,returned:true});
        const weeklyDots=await page.evaluate(()=>{
          const s={unread:{}},key=taFolderNoticeKey('MCIA','WEEKLY-MONITORING'),ids=()=>[...(s.unread[key]||[])];
          taFolderNoticeWeeklyPending(s,'MCIA','f:baseline',{pending:null},true);const baseline=ids();
          taFolderNoticeWeeklyPending(s,'MCIA','f:new',{pending:null,newPendingCandidate:true},true);const added=ids();
          taFolderNoticeWeeklyPending(s,'MCIA','f:other',{pending:true},false);const otherRemoved=ids();
          taFolderNoticeWeeklyPending(s,'MCIA','f:new',{pending:true},false);const removed=ids();
          taFolderNoticeWeeklyPending(s,'MCIA','f:changed',{pending:false},true);const changed=ids();
          taFolderNoticeWeeklyPending(s,'MCIA','f:changed',{pending:true},true);return {baseline,added,otherRemoved,removed,changed,unchanged:ids()};
        });
        assert.deepEqual(weeklyDots,{baseline:[],added:['p:new'],otherRemoved:['p:new'],removed:[],changed:['p:changed'],unchanged:['p:changed']});
        const dailyWeeklyDots=await page.evaluate(()=>{
          const s={initialized:false,unread:{}},site='MCIA',key=taFolderNoticeKey(site,'WEEKLY-MONITORING'),other=taFolderNoticeKey('OTHER','WEEKLY-MONITORING'),id='f:week',read=()=>[...(s.unread[key]||[])];
          taFolderNoticeWeeklyDaily(s,site,id,{weeklyDailyRevision:'old'},'first');const baseline=read();s.initialized=true;
          taFolderNoticeWeeklyDaily(s,site,id,{weeklyDailyRevision:null},'first');const added=read();delete s.unread[key];
          taFolderNoticeWeeklyDaily(s,site,id,{weeklyDailyRevision:'first'},'first');const unchanged=read();
          taFolderNoticeWeeklyDaily(s,site,id,{weeklyDailyRevision:'first'},null);const removed=read();
          taFolderNoticeWeeklyDaily(s,site,id,{weeklyDailyRevision:'first'},'second');return {baseline,added,unchanged,removed,second:read(),other:s.unread[other]||[]};
        });
        assert.deepEqual(dailyWeeklyDots,{baseline:[],added:['f:week'],unchanged:[],removed:[],second:['f:week'],other:[]});
        console.log('PASS: '+name+' warranty locate return and addition-only weekly pending indicators.');
        const duplicateCheck=await page.evaluate(()=>{
          const q={type:'TECHNICAL-REPORT',mode:'DAMAGED',site:'MCIA',date:'2026-12-08',location:'T2 Entrance',subject:'GP60 not responding to cards',equipmentCategory:'GP60'};
          const incident={r:{site:'MCIA',name:'pending.docx'},verified:true,noIssue:false,type:'TECHNICAL-REPORT',mode:'DAMAGED',location:'T2 Entrance',issue:'GP60 unable to read cards',date:'2026-12-01',status:'Pending',equipmentCategory:'GP60'};
          const count=(data,list,link)=>taPendingTechnicalDuplicates(data,list,link).length;
          return {related:count(q,[incident]),resolved:count(q,[{...incident,status:'Resolved'}]),location:count(q,[{...incident,location:'T2 Exit'}]),installation:count({...q,mode:'INSTALLATION'},[incident]),category:count(q,[{...incident,equipmentCategory:'UPS'}]),warranty:count(q,[{...incident,warrantyLink:{id:'other',site:'MCIA'}}],{id:'one',site:'MCIA'}),same:count(q,[{...incident,warrantyLink:{id:'one',site:'MCIA'}}],{id:'one',site:'MCIA'}),unrelated:count(q,[{...incident,issue:'GP60 screen cracked'}]),site:count(q,[{...incident,r:{site:'PANGLAO'}}])};
        });assert.deepEqual(duplicateCheck,{related:1,resolved:0,location:0,installation:0,category:0,warranty:0,same:1,unrelated:0,site:0});
        const pendingStatusChoices=await page.evaluate(()=>{const s=taPendingStatusSelect();return {values:[...s.options].map(o=>o.value),selected:s.value};});assert.deepEqual(pendingStatusChoices,{values:['Pending','Resolved'],selected:'Pending'});
        const warrantyOverviewSlide=await page.evaluate(async()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Warranty','MCIA');dlg.dataset.view='warranty';
          const dashboard=element('section',undefined,'ta-warranty-dashboard');dashboard.append(element('h3','Warranty Center'),element('button','Active'));
          const search=element('input');search.value='GP60';let expanded=false;const states=[];
          const {wrapper,overview}=taWarrantyOverviewToggle(dashboard,expanded,open=>{expanded=open;states.push(open);});$('taWorkspaceTitle').append(overview);host.append(wrapper,search);
          const settle=()=>new Promise(r=>setTimeout(r,420));const initial=!wrapper.open&&wrapper.getBoundingClientRect().height===0&&overview.getAttribute('aria-expanded')==='false';
          overview.click();await settle();const opened=wrapper.open&&wrapper.getBoundingClientRect().height>0&&overview.getAttribute('aria-expanded')==='true'&&getComputedStyle(dashboard).opacity==='1';
          const arrowRemoved=!overview.querySelector('.ta-wc-overview-arrow');
          const saved=expanded;wrapper.querySelector('[aria-label="Close overview"]').click();await settle();const closed=!wrapper.open&&wrapper.getBoundingClientRect().height===0&&overview.getAttribute('aria-expanded')==='false';
          const preserved=search.isConnected&&search.value==='GP60';const next=taWarrantyOverviewToggle(element('section','Warranty Center','ta-warranty-dashboard'),saved,()=>{});host.append(next.wrapper);await settle();const rerender=next.wrapper.open&&next.overview.getAttribute('aria-expanded')==='true';next.wrapper.close();
          dlg.close();return {initial,opened,arrowRemoved,closed,preserved,rerender,states};
        });
        assert.deepEqual(warrantyOverviewSlide,{initial:true,opened:true,arrowRemoved:true,closed:true,preserved:true,rerender:true,states:[true,false]});
        console.log('PASS: '+name+' warranty overview popup preserves management controls and expanded state.');
        const sharedLibraries=await page.evaluate(async()=>{
          const map=new Map(),request=fn=>{const r={};queueMicrotask(()=>{try{r.result=fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();}});return r;},store={get:k=>request(()=>map.get(k)),getMeta:k=>request(()=>map.get(k)),put:r=>request(()=>map.set(r.path,r)),index:()=>({getAll:p=>request(()=>[...map.values()].filter(r=>r.parent===p))})};
          const put=(site,name,rows)=>map.set(site+'/'+name,{path:site+'/'+name,parent:site,name,kind:'file',id:site+name,modified:1,blob:new Blob([JSON.stringify(rows)])});
          for(const site of ['MCIA','PANGLAO'])map.set(site,{path:site,parent:'',name:site,kind:'directory',id:site});
          const base={action:'Inspect',causes:'',recommendation:'',status:'',remarks:'',equipmentCategory:'GP60'};
          put('MCIA',NT_PRESET_FILE,[{...base,subject:'GP60 INSTALLATION',mode:'INSTALLATION'}]);put('PANGLAO',NT_PRESET_FILE,[{...base,subject:'GP60 INSTALLATION',mode:'INSTALLATION'},{...base,subject:'GP60 FAULT',mode:'DAMAGED'}]);
          put('MCIA',ndPresetFile,[{...base,id:'same',issue:'Reader fault'}]);put('PANGLAO',ndPresetFile,[{...base,id:'same',issue:'Reader fault',action:'Replace reader'}]);
          put('MCIA',TA_CATEGORY_FILE,[{name:'GP60',keywords:['reader']}]);put('PANGLAO',TA_CATEGORY_FILE,[{name:'GP60',keywords:['card']},{name:'UPS',keywords:[]}]);
          put('MCIA',TA_WARRANTY_CATEGORY_FILE,[{name:'GP60',installation:false}]);put('PANGLAO',TA_WARRANTY_CATEGORY_FILE,[{name:'GP60',installation:true},{name:'UPS',installation:true}]);
          const read=async n=>JSON.parse(await (await taSharedRecord(store,n)).blob.text()),legacy=await read(ndPresetFile),technical=await read(NT_PRESET_FILE),categories=await read(TA_CATEGORY_FILE),rules=(await taWarrantyRulesFromStore(store,'MCIA')).rows;
          await taSharedMaterializeAll(store);const originals=map.has('MCIA/'+ndPresetFile)&&map.has('PANGLAO/'+ndPresetFile),masters=taSharedLibraryNames().every(n=>map.get(n)?.parent==='');
          await taSharedPut(store,ndPresetFile,[]);const noResurrection=(await read(ndPresetFile)).length===0;map.delete('MCIA');for(const k of [...map.keys()])if(k.startsWith('MCIA/'))map.delete(k);
          const survives=(await read(NT_PRESET_FILE)).length===2;return {legacy:legacy.length,uniqueIds:new Set(legacy.map(x=>x.id)).size,conflict:legacy.some(x=>x.issue.includes('PANGLAO')),technical:technical.length,keywords:categories[0].keywords.sort(),rules:rules.map(x=>[x.name,x.installation]),originals,masters,noResurrection,survives};
        });
        assert.deepEqual(sharedLibraries,{legacy:2,uniqueIds:2,conflict:true,technical:2,keywords:['card','reader'],rules:[['GP60',true],['UPS',true]],originals:true,masters:true,noResurrection:true,survives:true});
        console.log('PASS: '+name+' account-wide library migration, conflict retention, root masters and no resurrection.');
        const slideNavigation=await page.evaluate(async()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Equipment Analytics','MCIA');taRenderAnalytics(host,[],'MCIA',[]);
          const get=()=>host.querySelector('.ta-analytics-slideshow'),idx=()=>[...get().querySelectorAll('.ta-analytics-slide')].findIndex(p=>!p.hidden),exclusive=()=>[...get().querySelectorAll('.ta-analytics-slide')].filter(p=>!p.hidden&&!p.inert).length===1;
          const initial=idx();get().querySelector('[aria-label="Next analytics slide"]').click();const next=idx();$('taAnalyticsMonth').value='02';$('taAnalyticsMonth').dispatchEvent(new Event('change'));const retained=idx();
          get().querySelectorAll('.ta-analytics-slide-dot')[2].click();const dot=idx();get().querySelector('[aria-label="Previous analytics slide"]').click();const previous=idx();
          const vp=get().querySelector('.ta-analytics-slide-viewport'),start=new Event('touchstart',{bubbles:true}),end=new Event('touchend',{bubbles:true});Object.defineProperty(start,'touches',{value:[{clientX:220,clientY:100}]});Object.defineProperty(end,'changedTouches',{value:[{clientX:70,clientY:103}]});vp.dispatchEvent(start);vp.dispatchEvent(end);const swipe=idx(),one=exclusive();dlg.close();return {initial,next,retained,dot,previous,swipe,one};
        });assert.deepEqual(slideNavigation,{initial:0,next:1,retained:1,dot:2,previous:1,swipe:2,one:true});
        const compactAnalytics=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Equipment Analytics','MCIA');dlg.dataset.view='analytics';
          taRenderAnalytics(host,[],'MCIA',[]);
          const shell=host.querySelector('.ta-analytics-slideshow'),panel=shell.querySelector('.ta-analytics-slide'),equipment=[['BARRIER ARM',7],['IR SENSOR',6],['GP60',4],['PRINTERHEAD',4],['THERMAL PAPER',4],['KEYBOARD',3],['POWER SUPPLY (12V, 24V)',1]],chart=taAnalyticsCompactIssues(equipment);
          panel.querySelector('.ta-analytics-compact-issues').replaceWith(chart);const leaders=taAnalyticsCompactLeaders(equipment);shell.before(leaders);
          const count=()=>[...chart.querySelectorAll('.ta-analytics-ranked-row')].filter(r=>!r.hidden).length,more=chart.querySelector('.ta-analytics-ranked-more'),initial=count();more.click();const expanded=count();more.click();const collapsed=count();
          const tabs=[...shell.querySelectorAll('.ta-analytics-tab-label')].map(x=>x.textContent),mobile=matchMedia('(max-width:760px), (max-height:500px) and (pointer:coarse)').matches;
          const visibility=(getComputedStyle(chart).display!=='none')===mobile&&(getComputedStyle(panel.querySelector('.ta-analytics-bars')).display!=='none')===!mobile&&(getComputedStyle(leaders).display!=='none')===mobile&&[...shell.querySelectorAll('.ta-analytics-tab-label')].every(x=>(getComputedStyle(x).display!=='none')===mobile);
          const leadersCorrect=leaders.querySelectorAll('strong')[0].textContent==='BARRIER ARM'&&leaders.querySelectorAll('strong')[1].textContent==='IR SENSOR';
          const short=taAnalyticsCompactIssues(equipment.slice(0,5)),shortNoToggle=!short.querySelector('.ta-analytics-ranked-more');
          const fit=!mobile||chart.scrollWidth<=chart.clientWidth+1;dlg.close();return {initial,expanded,collapsed,tabs,visibility,leadersCorrect,shortNoToggle,fit};
        });assert.deepEqual(compactAnalytics,{initial:5,expanded:7,collapsed:5,tabs:['Top issues','Monthly','Recurring'],visibility:true,leadersCorrect:true,shortNoToggle:true,fit:true});
        console.log('PASS: '+name+' compact analytics rankings, expansion, real-data leaders, responsive visibility and tab labels.');
        const warrantyListLimit=await page.evaluate(()=>[0,1,7,8,9,15].map(n=>{const entries=Array.from({length:n},(_,i)=>i),a=taWarrantyListWindow(entries,false),b=taWarrantyListWindow(entries,true);return [n,a.visible.length,a.canExpand,b.visible.length];}));assert.deepEqual(warrantyListLimit,[[0,0,false,0],[1,1,false,1],[7,7,false,7],[8,8,false,8],[9,8,true,9],[15,8,true,15]]);
        const warrantyHistoryPopup=await page.evaluate(async()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Warranty','MCIA');dlg.dataset.view='warranty';const management=element('section',undefined,'ta-wc-management'),card=element('article',undefined,'ta-warranty-card'),row={id:'history-popup-fixture',equipment:'GP60',location:'T2 EXIT'};host.append(management);management.append(card);
          taWarrantyCompactCard(card,row,element('span','Active','ta-warranty-status'),element('button','⋮','ta-warranty-standard-menu'),element('span','Operational'),element('button','Equipment details','ta-wc-card-more'),true,()=>{});
          let viewed=0,located=0,context=false;const {toggle}=taWarrantyCardHistory(card,row,[{date:'2026-12-08',issue:'Reader fault',status:'Resolved'}],false,x=>x,()=>viewed++,(incident,ctx)=>{located++;context=ctx.open&&ctx.matches('.ta-wc-history-popup');});
          const initial=!dlg.querySelector('.ta-wc-history-popup')&&toggle.textContent.trim()==='Troubleshoot History',sideBySide=!!toggle.parentElement.querySelector('.ta-wc-card-more');toggle.click();const popup=dlg.querySelector('.ta-wc-history-popup'),visible=!!popup?.open&&dlg.open&&!card.contains(popup);
          popup.querySelector('.ta-wc-history-view').click();popup.querySelector('.ta-wc-history-locate').click();popup.querySelector('.ta-wc-history-close').click();await new Promise(r=>setTimeout(r,60));const closed=dlg.open&&!popup.open&&!popup.isConnected&&card.isConnected;dlg.close();return {initial,sideBySide,visible,closed,viewed,located,context};
        });assert.deepEqual(warrantyHistoryPopup,{initial:true,sideBySide:true,visible:true,closed:true,viewed:1,located:1,context:true});
        console.log('PASS: '+name+' analytics slideshow, eight-record warranty preview and history popup.');
        const warrantyRemaining=await page.evaluate(()=>{const today='2026-12-09';return ['2027-01-08','2026-12-10','2026-12-09','2026-12-08',''].map(expiry=>taWarrantyRemainingLabel({expiry},today)?.textContent??null);});assert.deepEqual(warrantyRemaining,['30 days left','1 day left','Expires today',null,null]);
        const compactWarranty=await page.evaluate(async()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Warranty','MCIA');dlg.dataset.view='warranty';const management=element('section',undefined,'ta-wc-management');host.append(management);
          const card=element('article',undefined,'ta-warranty-card'),row={id:'compact-test',equipment:'GP60',location:'T2 EMPLOYEE EXIT',expiry:'2099-12-31'};card.dataset.state='active';card.dataset.wcSearch='gp60 t2 employee exit';
          const mark=element('span',undefined,'ta-warranty-status');mark.append(element('i'),element('span','Active'));const menu=element('button','⋮','ta-warranty-standard-menu'),more=element('button','Equipment details','ta-wc-card-more');let detailClicks=0,menuClicks=0,expanded=false;more.onclick=()=>detailClicks++;menu.onclick=()=>menuClicks++;
          const {toggle,wrapper}=taWarrantyCompactCard(card,{...row,claimStatus:'Claim Submitted'},mark,menu,element('span','No linked incident'),more,false,v=>expanded=v);management.append(card);
          const remaining=card.querySelector('.ta-wc-equipment-line .ta-wc-remaining-label'),remainingVisible=!!remaining&&remaining.textContent.endsWith(' days left')&&getComputedStyle(remaining).color==='rgb(21, 128, 61)',claimHidden=!/claim submitted|warranty claim/i.test(card.textContent),collapsed=!wrapper.open&&wrapper.getBoundingClientRect().height===0,compactHeight=card.getBoundingClientRect().height,header=card.querySelector('.ta-wc-card-compact'),fits=header.scrollWidth<=header.clientWidth+1&&mark.getBoundingClientRect().left>=card.querySelector('.ta-wc-card-identity').getBoundingClientRect().right-1;
          const icons=['GP60','MINI PC','UPS','PRINTERHEAD','BARRIER ARM','IR SENSOR','OTHER'].map(x=>taWarrantyEquipmentIcon(x).dataset.kind);
          header.querySelector('.ta-wc-equipment-line strong').click();await new Promise(r=>setTimeout(r,430));const opened=expanded&&!wrapper.inert&&wrapper.getBoundingClientRect().height>0&&card.getBoundingClientRect().height>compactHeight;more.click();menu.click();const menuIndependent=expanded&&!wrapper.inert;
          header.querySelector('.ta-wc-card-location').click();const locationCloses=!expanded&&wrapper.inert;mark.lastElementChild.click();const statusOpens=expanded&&!wrapper.inert;header.click();const blankCloses=!expanded&&wrapper.inert;toggle.click();
          toggle.click();await new Promise(r=>setTimeout(r,430));const closed=!expanded&&wrapper.inert&&wrapper.getBoundingClientRect().height===0;dlg.close();
          return {remainingVisible,claimHidden,unlinkedHidden:!card.textContent.includes('No linked incident')&&!card.querySelector('.ta-wc-card-condition'),collapsed,fits,icons,opened,closed,detailClicks,menuClicks,menuIndependent,locationCloses,statusOpens,blankCloses};
        });
        assert.deepEqual(compactWarranty,{remainingVisible:true,claimHidden:true,unlinkedHidden:true,collapsed:true,fits:true,icons:['reader','computer','power','printer','barrier','sensor','equipment'],opened:true,closed:true,detailClicks:1,menuClicks:1,menuIndependent:true,locationCloses:true,statusOpens:true,blankCloses:true});
        console.log('PASS: '+name+' compact warranty cards, category icons, mobile fit, expandable details and existing action controls.');
        const warrantyStatusFit=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Warranty','MCIA');dlg.dataset.view='warranty';
          const management=element('section',undefined,'ta-wc-management');host.append(management);
          const results=[];
          for(const width of [245,280,310,360]){
            management.style.width=width+'px';management.style.maxWidth='100%';
            const card=element('article',undefined,'ta-warranty-card');management.append(card);
            const mark=element('span',undefined,'ta-warranty-status');mark.dataset.status='troubleshooting';mark.append(element('i'),element('span','Pending'));
            const menu=element('button','⋮','ta-warranty-standard-menu');
            const {toggle}=taWarrantyCompactCard(card,{id:'fit-'+width,equipment:'GP60',location:'T2 EMPLOYEE EXIT',expiry:'2027-12-31'},mark,menu,element('span','Under troubleshooting'),element('button','Equipment details','ta-wc-card-more'),false,()=>{});
            const header=card.querySelector('.ta-wc-card-compact'),identity=card.querySelector('.ta-wc-card-identity'),label=mark.lastElementChild;
            const m=mark.getBoundingClientRect(),l=label.getBoundingClientRect(),t=toggle.getBoundingClientRect(),i=identity.getBoundingClientRect(),c=header.getBoundingClientRect();
            results.push(header.scrollWidth<=header.clientWidth+1&&label.scrollWidth<=label.clientWidth+1&&l.right<=t.left+1&&m.right<=c.right+1&&m.left>=i.right-1&&Math.abs((m.top+m.bottom)/2-(t.top+t.bottom)/2)<=1&&Math.abs((m.top+m.bottom)/2-(c.top+c.bottom)/2)<=1);
            card.remove();
          }dlg.close();return results;
        });assert.deepEqual(warrantyStatusFit,[true,true,true,true]);
        const warrantyTabs=await page.evaluate(()=>{const today='2026-12-08',rows=[{id:'old',expiry:'2026-12-07',start:'2025-12-07'},{id:'today',expiry:today,start:'2025-12-08'},{id:'soon',expiry:'2026-12-20',start:'2025-12-20'},{id:'active',expiry:'2027-12-08',start:today}];const ids=(tab,filter='all',date=today)=>taWarrantyTabRows(rows,tab,date,filter).map(x=>x.id);return {accepted:ids('accepted'),expired:ids('expired'),soon:ids('accepted','soon'),active:ids('accepted','active'),tomorrow:ids('expired','all','2026-12-09'),unchanged:rows.length};});assert.deepEqual(warrantyTabs,{accepted:['today','soon','active'],expired:['old'],soon:['today','soon'],active:['active'],tomorrow:['old','today'],unchanged:4});
        const warrantyCondition=await page.evaluate(()=>{
          const w={id:'one',equipment:'GP60',location:'T2 Entry',start:'2026-01-01',expiry:'2027-01-01',source:{fileId:'installation'}};
          const incident=(status,date,id,extra={})=>({r:{path:'MCIA/'+id,handle:{id},modified:1},verified:true,noIssue:false,type:'TECHNICAL-REPORT',mode:'DAMAGED',date,location:'T2 Entry',issue:'GP60 not responding',equipmentCategory:'GP60',status,...extra});
          const pending=incident('Pending','2026-12-01','pending'),defective=incident('Defective','2026-12-02','defective'),resolved=incident('Resolved','2026-12-03','resolved');
          const get=(rows,items)=>taWarrantyConditionHistory(rows,items,'2026-12-08').get('one');
          const history=get([w],[pending,defective,resolved,incident('Pending','2025-12-31','old'),incident('Pending','2026-12-04','wrong',{location:'T1'}),incident('Pending','2026-12-04','install',{mode:'INSTALLATION'})]);
          return {order:history.map(x=>x.status),condition:taWarrantyCondition(history).condition,pending:taWarrantyCondition(get([w],[pending])).condition,ambiguous:get([w,{...w,id:'two'}],[pending]).length,alert:taSmartAlerts([defective],[w],'2026-12-08').some(x=>x.kind==='warranty'&&x.title.includes('Defective')),resolvedAlert:taSmartAlerts([defective,resolved],[w],'2026-12-08').some(x=>x.kind==='warranty'&&x.title.includes('Defective')),expiry:w.expiry};
        });
        assert.deepEqual(warrantyCondition,{order:['Resolved','Defective','Pending'],condition:'Operational',pending:'Under troubleshooting',ambiguous:0,alert:true,resolvedAlert:false,expiry:'2027-01-01'});

        const warrantyHistoryUI=await page.evaluate(()=>{
          const active={status:'Pending',date:'2026-12-08',issue:'GP60 card reader fault',r:{path:'active.docx',handle:{id:'active'}}},older={status:'Resolved',date:'2026-12-01',issue:'Previous fault',r:{path:'older.docx',handle:{id:'older'}}},calls=[];
          const located=[];const panel=taWarrantyHistoryPanel([active,older],false,x=>x,x=>calls.push(x.r.path),x=>located.push(x.r.path));const items=[...panel.querySelectorAll('.ta-wc-history-item')];const icons=items.every(item=>{const buttons=[...item.querySelectorAll('button')];return buttons.length===2&&buttons.every(b=>!!b.querySelector('svg')&&!b.textContent.trim())&&buttons[0].getAttribute('aria-label').startsWith('View report:')&&buttons[1].getAttribute('aria-label').startsWith('Locate file:');});for(const item of items){item.querySelector('button').click();item.querySelector('.ta-wc-history-locate').click();}
          return {active:taWarrantyActiveTroubleshoot([active,older])===active,cleared:taWarrantyActiveTroubleshoot([{...active,status:'Resolved'},older])===null,latestOnly:taWarrantyActiveTroubleshoot([older,active])===null,block:taWarrantyCreateBlock([active,older]),unblocked:taWarrantyCreateBlock([older]),incomplete:taWarrantyCreateBlock([older],false,true),source:taWarrantyIncidentSource(active),labels:items.map(x=>x.querySelector('.ta-wc-history-status').textContent),calls,located,icons,condition:taWarrantyCondition([{...active,remarks:TA_DEFECTIVE_REMARK}]).condition};
        });
        assert.ok(warrantyHistoryUI.active&&warrantyHistoryUI.cleared&&warrantyHistoryUI.latestOnly);assert.match(warrantyHistoryUI.block,/Resolve the active report/);assert.equal(warrantyHistoryUI.unblocked,'');assert.match(warrantyHistoryUI.incomplete,/could not be fully verified/);assert.equal(warrantyHistoryUI.source.fileId,'active');assert.deepEqual(warrantyHistoryUI.labels,['Active · Pending','Resolved']);assert.deepEqual(warrantyHistoryUI.calls,['active.docx','older.docx']);assert.deepEqual(warrantyHistoryUI.located,['active.docx','older.docx']);assert.equal(warrantyHistoryUI.icons,true);assert.equal(warrantyHistoryUI.condition,'Under troubleshooting');
        console.log('PASS: '+name+' warranty active troubleshooting guard, history timeline and active report routing.');
        const fixedWarrantyDates=await page.evaluate(()=>{
          const warranty={id:'one',start:'2026-04-17',expiry:'2027-04-17',equipment:'GP60'},report={date:'2026-12-08',status:'Pending'},before=taWarrantyHealth(warranty,'2026-12-08');
          const saved={...warranty};taWarrantyVerifyFixedDates(warranty,saved);let rejectStart=false,rejectExpiry=false,rejectMissing=false;
          try{taWarrantyVerifyFixedDates(warranty,{...saved,start:report.date});}catch{rejectStart=true;}
          try{taWarrantyVerifyFixedDates(warranty,{...saved,expiry:'2027-12-08'});}catch{rejectExpiry=true;}
          try{taWarrantyVerifyFixedDates(warranty,null);}catch{rejectMissing=true;}
          const unknown={...warranty,start:''};taWarrantyVerifyFixedDates(unknown,{...unknown});
          return {start:saved.start,expiry:saved.expiry,service:report.date,unchanged:JSON.stringify(before)===JSON.stringify(taWarrantyHealth(saved,'2026-12-08')),rejectStart,rejectExpiry,rejectMissing};
        });
        assert.equal(fixedWarrantyDates.start,'2026-04-17');assert.equal(fixedWarrantyDates.expiry,'2027-04-17');assert.equal(fixedWarrantyDates.service,'2026-12-08');assert.ok(fixedWarrantyDates.unchanged&&fixedWarrantyDates.rejectStart&&fixedWarrantyDates.rejectExpiry&&fixedWarrantyDates.rejectMissing);
        console.log('PASS: '+name+' warranty start and expiry are protected from troubleshooting service dates.');
        const compactMode=await page.evaluate(()=>{
          const dlg=$('wordEditor'),host=$('editorFields'),panel=element('div',undefined,'editor-field edit-mode-panel'),options=element('div',undefined,'ta-mode-options'),label=element('label',undefined,'ta-mode-record'),check=element('input'),copy=element('span','Record mode (optional)'),hint=element('small','Suggested from report layout. No save required.','muted ta-mode-hint');check.type='checkbox';label.append(check,copy);options.append(label,hint);panel.append(options);host.append(panel);
          try{dlg.showModal();const c=check.getBoundingClientRect(),l=copy.getBoundingClientRect(),r=label.getBoundingClientRect();copy.click();return {width:c.width,height:c.height,aligned:Math.abs(c.y+c.height/2-l.y-l.height/2)<2,adjacent:l.x-c.right>=4&&l.x-c.right<=12,within:l.right<=r.right+1,checked:check.checked};}finally{if(dlg.open)dlg.close();panel.remove();}
        });
        assert.deepEqual(compactMode,{width:16,height:16,aligned:true,adjacent:true,within:true,checked:true});
        console.log('PASS: '+name+' compact mode checkbox aligned with its clickable label at desktop and Android viewport.');
        const modeRepair=await page.evaluate(async()=>{
          const q={type:'TECHNICAL-REPORT',mode:'INSTALLATION',date:'2026-12-08',company:'Test',branch:'Test',location:'T2 Entry',equipmentCategory:'GP60',subject:'TEST INSTALLATION',action:'Installed and tested',status:'Resolved',subjectNaming:true};
          const original=await nrBuild(q,{},null,null),zip=await JSZip.loadAsync(await original.arrayBuffer()),xml=xmlDoc(await zip.file('word/document.xml').async('string')),groups=fieldGroups(xml).groups;
          for(const g of groups){g.input=element('input');g.input.value=String(g.original||'').slice((g.prefix||'').length).trim();g.row=element('div');}
          const section=element('section');for(const g of groups)section.append(g.row);
          const state={q:{savedRow:{name:'TR-2026-12-08-MCIA-T2-TEST.docx',site:'MCIA',category:'TECHNICAL-REPORT'}},parts:[{groups,xml,section}],photoURLs:[],original};
          const subject=groups.find(g=>g.field==='Subject').input,location=groups.find(g=>g.field==='Location').input;
          state.naming={values:{subjectNaming:true,subject:subject.value,location:location.value},original:namingData({subjectNaming:true,subject:subject.value,location:location.value}),initialSubject:subject.value,initialLocation:location.value,controls:{subject,location},section:element('section'),preview:element('div')};
          const before=taRecordedTechnicalMode(await readReportNaming(zip),xml),oldPreview=savedNamingPreview,oldFilter=filterEditor,oldCount=updateEditorCount;
          try{savedNamingPreview=()=>{};filterEditor=()=>{};updateEditorCount=()=>{};await attachTechnicalEditor(state,zip);const changed=savedNamingChanged(state),suggested=state.tech.modeSuggested,requires=state.tech.modeNeedsRecording,displayed=state.tech.mode,parsedLegacy=await taParseIndexedReport({handle:{getFile:async()=>original}}),legacyMode=upMode(parsedLegacy.naming?.mode)||upMode(parsedLegacy.fields.Mode)||'',legacyReview=taTechnicalModeReview({type:'TECHNICAL-REPORT',mode:legacyMode,suggestedMode:parsedLegacy.suggestedMode}),legacyWarranty=taWarrantyCategoryTriggers(taWarrantyEvidence(parsedLegacy.fields,parsedLegacy.rawFields,parsedLegacy.naming,parsedLegacy.equipmentCategory,''),{name:'GP60',installation:true});const record=section.querySelector('input[aria-label="Record mode in report"]');record.checked=true;record.dispatchEvent(new Event('change'));const confirmed=savedNamingChanged(state),saved=await withReportNaming(original,state.naming.values),parsed=await taParseIndexedReport({handle:{getFile:async()=>saved}}),mode=upMode(parsed.naming?.mode)||upMode(parsed.fields.Mode);return {before,changed,suggested,requires,displayed,legacyMode,legacyReview,legacyWarranty,confirmed,mode,review:taTechnicalModeReview({type:'TECHNICAL-REPORT',mode}),category:parsed.equipmentCategory};}
          finally{savedNamingPreview=oldPreview;filterEditor=oldFilter;updateEditorCount=oldCount;for(const url of state.photoURLs)URL.revokeObjectURL(url);}
        });
        assert.deepEqual(modeRepair,{before:'',changed:false,suggested:true,requires:false,displayed:'INSTALLATION',legacyMode:'',legacyReview:false,legacyWarranty:null,confirmed:true,mode:'INSTALLATION',review:false,category:'GP60'});
        console.log('PASS: '+name+' legacy suggested mode bypasses review and remains unchanged until optionally recorded, with strict warranty rules.');
        const realWarrantyScan=await page.evaluate(async()=>{
          const base={type:'TECHNICAL-REPORT',mode:'INSTALLATION',site:'MCIA',date:'2026-12-08',company:'Test',branch:'Test',location:'T2 Entry',equipmentCategory:'GP60',subject:'TEST DEVICE',action:'Installed and tested',status:'Resolved',remarks:'',recommendation:'',subjectNaming:true};
          const make=async(id,extra={})=>{const q={...base,...extra},f=await nrBuild(q,{},q,null);return {name:'TR-2026-12-08-MCIA-T2-'+id+'.docx',site:'MCIA',category:'TECHNICAL-REPORT',path:'MCIA/2026/12/TECHNICAL-REPORT/'+id+'.docx',handle:{id,getFile:async()=>f}};};
          const files=await Promise.all([make('a'),make('b'),make('pending',{status:'Pending'}),make('nonwarranty',{equipmentCategory:'OTHER / NON-WARRANTY EQUIPMENT'}),make('trouble',{mode:'DAMAGED',causes:'Fault'})]);
          const result=await taWarrantyScan('MCIA','test',[{name:'GP60',installation:true}],()=>true,()=>{},files,taParseIndexedReport);
          return {ids:result.candidates.map(x=>x.source.fileId).sort(),notResolved:result.notResolved,notEnabled:result.notEnabled,unread:result.unread,incidents:result.incidents.length,sourceDistinct:!taWarrantySourceMatches(result.candidates[0]?.source,result.candidates[1]?.source)};
        });
        assert.deepEqual(realWarrantyScan,{ids:['a','b'],notResolved:1,notEnabled:1,unread:0,incidents:1,sourceDistinct:true});
        console.log('PASS: '+name+' generated Installation DOCX to Warranty scan with identical distinct reports, status and eligibility exclusions.');
        const scopeTrace=await page.evaluate(()=>{
          const oldOwner=taOwner,site='MCIA',d=$('taWorkspaceDialog'),make=(id,mode,suggestedMode,type='TECHNICAL-REPORT',date='2026-12-08')=>({r:{name:id+'.docx',path:site+'/'+id+'.docx',handle:{id}},type,date,mode,suggestedMode,issue:id,location:'T2',status:'Resolved',verified:true});
          const rows=[make('i','INSTALLATION',''),make('t','DAMAGED',''),make('si','','INSTALLATION'),make('st','','DAMAGED'),make('u','',''),make('daily','','','DAILY-REPORT'),make('older','DAMAGED','','TECHNICAL-REPORT','2025-12-08')];
          try{taOwner=()=> 'scope-test';const scope=taTechnicalScopeTrace(rows,'2026','12'),stats=taAnalyticsStats(rows,'2026','12'),host=taWorkspaceOpen('Equipment Analytics',site);taRenderAnalytics(host,rows,site,[]);$('taAnalyticsYear').value='2026';$('taAnalyticsYear').dispatchEvent(new Event('change'));$('taAnalyticsMonth').value='12';$('taAnalyticsMonth').dispatchEvent(new Event('change'));const summary=[...host.querySelectorAll('.ta-analytics-summary-trace')].map(b=>[b.querySelector('small').textContent,b.querySelector('strong').textContent]);return {total:scope.total,included:scope.included,excluded:scope.excluded,groups:Object.values(scope.groups).map(g=>g.length),stats:stats.issueScopeTotal,resolved:stats.resolved,summary,removed:!host.textContent.includes('Total Issues')&&!host.textContent.includes('Technical Report breakdown')&&!host.querySelector('.ta-technical-scope-details'),review:host.textContent.includes('Trace reports needing review'),chart:!!host.querySelector('.ta-analytics-bars'),warranty:!!host.querySelector('[data-analytics-warranty]')};}finally{if(d.open)d.close();taOwner=oldOwner;}
        });
        assert.deepEqual(scopeTrace,{total:5,included:2,excluded:3,groups:[1,1,1,1,1],stats:3,resolved:6,summary:[['Total Reports','6'],['Daily Report','1'],['Technical Report','5']],removed:true,review:true,chart:true,warranty:true});
        console.log('PASS: '+name+' compact analytics removes redundant sections and preserves report totals, issue graph, review and warranty availability.');
        const analyticsSingleRender=await page.evaluate(()=>{
          const oldOwner=taOwner,d=$('taWorkspaceDialog'),site='MCIA';
          const r=(path,name,id,modified=1)=>({path,name,handle:{id},modified,site});const word=r('MCIA/a.docx','a.docx','a'),pdf=r('MCIA/a.pdf','a.pdf','p'),other=r('MCIA/other/a.docx','a.docx','b');
          const logical=taAnalyticsLogicalRows([word,{...word,modified:2},pdf,{...pdf},other]);
          try{taOwner=()=> 'single-render-test';const host=taWorkspaceOpen('Equipment Analytics',site);taRenderAnalytics(host,[],site,[]);taRenderAnalytics(host,[],site,[]);$('taAnalyticsMonth').value='12';$('taAnalyticsMonth').dispatchEvent(new Event('change'));return {reports:logical.length,files:logical.map(g=>g.files.length).sort(),newest:logical.find(g=>g.r.path===word.path).r.modified,summary:host.querySelectorAll('.ta-analytics-metrics').length,installation:host.querySelectorAll('.ta-installation-section').length,filters:host.querySelectorAll('#taAnalyticsMonth').length,scope:host.querySelectorAll('.ta-technical-scope-details').length};}finally{if(d.open)d.close();taOwner=oldOwner;}
        });assert.deepEqual(analyticsSingleRender,{reports:2,files:[1,2],newest:2,summary:1,installation:0,filters:1,scope:0});
        const analyticsRecovery=await page.evaluate(async()=>{
          const normal=await taAnalyticsDeadline(Promise.resolve('ready'),50,'Report');let timedOut=false;try{await taAnalyticsDeadline(new Promise(()=>{}),10,'Report');}catch(e){timedOut=e.message==='Report timed out';}
          const valid=taAnalyticsAvailableWarrantyCount([{expiry:'not a date'},{expiry:localDate()}]);
          return {normal,timedOut,valid};
        });assert.deepEqual(analyticsRecovery,{normal:'ready',timedOut:true,valid:1});
        const combinedResolved=await page.evaluate(()=>{
          const site='MCIA',oldOwner=taOwner,d=$('taWorkspaceDialog'),make=(id,type,mode,status,equipment,date='2026-12-08',suggestedMode='')=>({r:{name:id+'.docx',path:site+'/'+id+'.docx',handle:{id}},type,date,mode,suggestedMode,equipment,equipmentCategory:equipment,issue:id,location:'T2',status,verified:true});
          const rows=[make('install','TECHNICAL-REPORT','INSTALLATION','Resolved','UPS'),make('legacy-install','TECHNICAL-REPORT','','Resolved','UPS','2026-12-08','INSTALLATION'),make('fault','TECHNICAL-REPORT','DAMAGED','Resolved','GP60'),make('daily','DAILY-REPORT','','Resolved','GP60'),make('pending','TECHNICAL-REPORT','INSTALLATION','Pending','UPS'),make('unknown','TECHNICAL-REPORT','','Resolved','UPS'),make('old','TECHNICAL-REPORT','INSTALLATION','Resolved','UPS','2025-12-08'),make('empty','DAILY-REPORT','','No Issue','UPS')];
          const today=localDate(),shift=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),warranties=[{id:'active',expiry:shift(20)},{id:'expired',expiry:shift(-1)}];
          const stats=taAnalyticsStats(rows,'2026','12');
          try{taOwner=()=> 'combined-resolved-test';const host=taWorkspaceOpen('Equipment Analytics',site);taRenderAnalytics(host,rows,site,warranties);$('taAnalyticsYear').value='2026';$('taAnalyticsYear').dispatchEvent(new Event('change'));$('taAnalyticsMonth').value='12';$('taAnalyticsMonth').dispatchEvent(new Event('change'));$('taWorkspaceTitle').querySelector('.ta-wc-overview-button').click();const card=host.querySelector('.ta-analytics-metrics .ta-status-resolved:not([data-analytics-warranty])');card.click();const trace=$('taUnclassifiedTraceDialog');const ids=taAnalyticsStatusReports(rows,'2026','12','Resolved').map(x=>x.r.handle.id).sort();return {resolved:stats.resolved,card:card.querySelector('strong').textContent,ids,issues:stats.issueTotal,chart:stats.equipment,trend:stats.trend[0].count,warranty:host.querySelector('[data-analytics-warranty] strong').textContent,installationPanel:!!host.querySelector('.ta-installation-section'),traced:trace.textContent.includes('install.docx')&&trace.textContent.includes('fault.docx')&&!trace.textContent.includes('pending.docx')&&!trace.textContent.includes('old.docx')};}finally{const trace=$('taUnclassifiedTraceDialog');if(trace?.open)trace.close();trace?.remove();if(d.open)d.close();taOwner=oldOwner;}
        });
        assert.deepEqual(combinedResolved,{resolved:5,card:'5',ids:['daily','fault','install','legacy-install','unknown'],issues:2,chart:[['GP60',2]],trend:2,warranty:'1',installationPanel:false,traced:true});
        console.log('PASS: '+name+' combined resolved counts and trace; issue-only graphs and warranty availability.');
        const reconciledStatus=await page.evaluate(()=>{
          const make=(i,mode,status,type='TECHNICAL-REPORT',date='2026-12-08')=>({r:{name:i+'.docx',path:'MCIA/'+i+'.docx',handle:{id:i}},type,mode,status,date,equipment:'GP60',verified:true});
          const rows=[...Array.from({length:47},(_,i)=>make('r'+i,'DAMAGED','Resolved')),...Array.from({length:8},(_,i)=>make('p'+i,'DAMAGED','Pending')),...Array.from({length:4},(_,i)=>make('n'+i,'','No Issue','DAILY-REPORT')),make('missing-mode','','Resolved'),make('pending-install','INSTALLATION','Pending'),make('prior-year','INSTALLATION','Resolved','TECHNICAL-REPORT','2025-12-08')];
          const stats=taAnalyticsStats(rows,'2026','12'),counts=Object.fromEntries(stats.statuses.map(x=>[x.label,x.count])),sum=stats.statuses.reduce((n,x)=>n+x.count,0),traces=stats.statuses.every(x=>taAnalyticsStatusReports(rows,'2026','12',x.label).length===x.count);
          return {total:stats.total,sum,resolved:counts.Resolved,pending:counts.Pending,noIssue:counts['No Issue'],issues:stats.issueTotal,traces};
        });
        assert.deepEqual(reconciledStatus,{total:61,sum:61,resolved:48,pending:9,noIssue:4,issues:55,traces:true});
        const analyticsFallback=await page.evaluate(async()=>{
          const site='MCIA',base={type:'TECHNICAL-REPORT',site,date:'2026-12-08',company:'Test',branch:'Test',location:'T2',equipmentCategory:'GP60',subject:'GP60 TEST',action:'Checked',causes:'Fault',status:'Resolved',subjectNaming:true};
          const make=async(id,mode,recorded,extra={})=>{const q={...base,mode,...extra},f=await nrBuild(q,{},recorded?q:null,null);return {name:'TR-2026-12-08-MCIA-T2-'+id+'.docx',site,category:'TECHNICAL-REPORT',path:site+'/2026/12/TECHNICAL-REPORT/'+id+'.docx',modified:1,handle:{id,getFile:async()=>f}};};
          const rows=await Promise.all([make('legacy-trouble','DAMAGED',false),make('legacy-install','INSTALLATION',false),make('stored-trouble','DAMAGED',true),make('stored-install','INSTALLATION',true)]);
          const items=await taAnalyticsScan(rows,'test',()=>true,null,taAnalyticsLogicalRows(rows),taParseIndexedReport);
          const stats=taAnalyticsStats(items,'All','All'),trace=taTechnicalScopeTrace(items,'All','All'),status=taAnalyticsStatusReports(items,'All','All','Resolved').map(x=>x.r.handle.id).sort();
          const legacy=items.find(x=>x.r.handle.id==='legacy-trouble'),legacyInstall=items.find(x=>x.r.handle.id==='legacy-install'),installParsed=await taParseIndexedReport(rows[1]);
          const warranty=taWarrantyCategoryTriggers(taWarrantyEvidence(installParsed.fields,installParsed.rawFields,installParsed.naming,installParsed.equipmentCategory,''),{name:'GP60',installation:true});
          const unknown={...legacy,mode:'',suggestedMode:''},recordedWins=taAnalyticsIssueScope({...legacy,mode:'INSTALLATION',suggestedMode:'DAMAGED'}),troubleWins=taAnalyticsIssueScope({...legacy,mode:'DAMAGED',suggestedMode:'INSTALLATION'}),noIssue=taAnalyticsStats([{...legacy,status:'No Issue',noIssue:true}],'All','All');
          return {total:stats.total,issues:stats.issueTotal,scope:stats.issueScopeTotal,status,chart:stats.equipment,trend:stats.trend[0].count,trace:[trace.included,trace.excluded],legacy:[legacy.mode,legacy.suggestedMode],legacyInstall:[legacyInstall.mode,legacyInstall.suggestedMode],warranty,unknownReview:taTechnicalModeReview(unknown),unknownIncluded:taAnalyticsIssueScope(unknown),recordedWins,troubleWins,strictHistory:taTechnicalIssueScope(legacy),noIssue:noIssue.issueTotal};
        });
        assert.deepEqual(analyticsFallback,{total:4,issues:2,scope:2,status:['legacy-install','legacy-trouble','stored-install','stored-trouble'],chart:[['GP60',2]],trend:2,trace:[2,2],legacy:['','DAMAGED'],legacyInstall:['','INSTALLATION'],warranty:null,unknownReview:true,unknownIncluded:false,recordedWins:false,troubleWins:true,strictHistory:false,noIssue:0});
        console.log('PASS: '+name+' real legacy DOCX analytics fallback, recorded mode priority, chart and status consistency, no-issue handling and unchanged warranty eligibility.');
        const modeRules=await page.evaluate(()=>{
          const master=['GP60','PRINTER HEAD','NETWORK'].map(name=>({name,keywords:['alias']})),config=[{name:'GP60',installation:true},{name:'PRINTER HEAD',installation:true},{name:'NETWORK',installation:false},{name:'OLD',installation:true}],rules=taWarrantyMergeMasterCategories(master,config);
          const match=(mode,category,subject)=>rules.filter(r=>taWarrantyCategoryTriggers(taWarrantyEvidence({Subject:subject},null,{mode},category,subject),r)).map(r=>r.name);
          const make=(type,mode,category,status='Resolved')=>({r:{name:category+'.docx'},type,mode,equipment:category,equipmentCategory:category,location:'T2',date:'2026-12-08',status,issue:'Fault',verified:true});
          const items=[make('TECHNICAL-REPORT','INSTALLATION','GP60'),make('TECHNICAL-REPORT','DAMAGED','PRINTER HEAD'),make('TECHNICAL-REPORT','','NETWORK'),make('DAILY-REPORT','','GP60'),make('DAILY-REPORT','','NETWORK','No Issue')],stats=taAnalyticsStats(items,'All','All');
          return {rules:rules.map(x=>[x.name,x.installation]),masterUnchanged:master.every(x=>x.keywords[0]==='alias'),gp60:match('INSTALLATION','GP60','anything'),printer:match('INSTALLATION','PRINTER HEAD','anything'),disabled:match('INSTALLATION','NETWORK','GP60'),trouble:match('DAMAGED','GP60','installation replaced'),legacy:match('','GP60','GP60 installation'),missing:match('INSTALLATION','','GP60'),total:stats.total,issues:stats.issueTotal,counts:stats.equipment,statusTrace:taAnalyticsStatusReports(items,'All','All','Resolved').length,review:items.filter(taTechnicalModeReview).length,history:taEquipmentGroups(items).flatMap(x=>x.reports).map(x=>x.type+':'+x.mode),trend:stats.trend[0].count};
        });
        assert.deepEqual(modeRules.rules,[['GP60',true],['PRINTER HEAD',true],['NETWORK',false]]);assert.ok(modeRules.masterUnchanged);assert.deepEqual(modeRules.gp60,['GP60']);assert.deepEqual(modeRules.printer,['PRINTER HEAD']);for(const k of ['disabled','trouble','legacy','missing'])assert.deepEqual(modeRules[k],[]);assert.equal(modeRules.total,5);assert.equal(modeRules.issues,2);assert.equal(modeRules.statusTrace,4);assert.equal(modeRules.review,1);assert.equal(modeRules.trend,2);assert.ok(!modeRules.history.some(x=>x==='TECHNICAL-REPORT:INSTALLATION'||x==='TECHNICAL-REPORT:'));
        console.log('PASS: '+name+' shared category eligibility, strict Installation warranty, Troubleshoot-only technical issue metrics, and unchanged master categories.');
        assert.equal(await page.locator('#taWarrantyTroubleshoot683').count(),1);
        const growingWarrantyFields=await page.evaluate(()=>{const dlg=$('taWorkspaceDialog'),wasOpen=dlg.open,form=element('div',undefined,'ta-warranty-troubleshoot'),wrap=element('div',undefined,'ta-wt-field'),area=element('textarea');area.rows=1;wrap.append(area);form.append(wrap);dlg.append(form);if(!wasOpen)dlg.showModal();taWarrantyGrowText(area);const empty=area.getBoundingClientRect().height;area.value=Array.from({length:12},(_,i)=>'Action '+i).join('\n');taWarrantyGrowText(area);const filled=area.getBoundingClientRect().height,resize=getComputedStyle(area).resize;area.value='';taWarrantyGrowText(area);const cleared=area.getBoundingClientRect().height;form.remove();if(!wasOpen)dlg.close();return {empty,filled,cleared,resize};});assert.equal(growingWarrantyFields.resize,'none');assert.ok(growingWarrantyFields.filled>growingWarrantyFields.empty+50);assert.equal(growingWarrantyFields.cleared,growingWarrantyFields.empty);
        const warrantyOptions=await page.evaluate(()=>{const dlg=$('taWorkspaceDialog'),wasOpen=dlg.open,{options,signature,alsoPdf}=taWarrantyReportOptions();dlg.append(options);if(!wasOpen)dlg.showModal();const a=signature.getBoundingClientRect(),b=alsoPdf.getBoundingClientRect(),sideBySide=b.left>a.right&&Math.abs(a.top-b.top)<1,within=alsoPdf.parentElement.getBoundingClientRect().right<=options.getBoundingClientRect().right+1,defaults=[signature.checked,alsoPdf.checked];signature.click();alsoPdf.click();const toggled=[signature.checked,alsoPdf.checked];options.remove();if(!wasOpen)dlg.close();return {sideBySide,within,defaults,toggled};});assert.deepEqual(warrantyOptions,{sideBySide:true,within:true,defaults:[true,false],toggled:[false,true]});
        // Exercise the actual picker control, decoded preview, export, and remove in a modal.
        await page.evaluate(()=>{const dlg=$('taWorkspaceDialog'),host=element('div',undefined,'ta-wt-photo-grid');host.id='testWarrantyPhotos';const slot=taWarrantyPhotoSlot('single',()=>dlg.open,()=>{});host.append(slot.label);dlg.append(host);window.testWarrantyPhoto=slot;if(!dlg.open)dlg.showModal();});
        const photoChooser=page.waitForEvent('filechooser');await page.locator('#testWarrantyPhotos button[aria-label="Add single picture"]').click();const chooser=await photoChooser;
        const photoBytes=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=100;c.height=60;c.getContext('2d').fillRect(0,0,100,60);return c.toDataURL('image/png').split(',')[1];});
        await chooser.setFiles({name:'warranty-test.png',mimeType:'image/png',buffer:Buffer.from(photoBytes,'base64')});
        await page.waitForFunction(()=>!!window.testWarrantyPhoto.photo&&!window.testWarrantyPhoto.loading&&!window.testWarrantyPhoto.img.hidden);
        const warrantyPhotoExport=await page.evaluate(async()=>{const slot=window.testWarrantyPhoto,q={type:'TECHNICAL-REPORT',mode:'DAMAGED',site:'MCIA',date:'2026-12-08',company:'Test',branch:'Test',location:'T2 Entry',equipmentCategory:'GP60',subject:'GP60 fault',causes:'Fault',action:'Inspect',status:'Pending',remarks:'Awaiting parts',recommendation:'Monitor',subjectNaming:true};const f=await nrBuild(q,{layout:'single',single:slot.photo},q,null),z=await JSZip.loadAsync(await f.arrayBuffer()),info=nrEvidenceInfo(xmlDoc(await z.file('word/document.xml').async('string')));return {mode:info.mode,pictures:info.cells.reduce((n,c)=>n+c.getElementsByTagNameNS(WORD_NS,'drawing').length,0)};});assert.deepEqual(warrantyPhotoExport,{mode:'single',pictures:1});
        await page.locator('#testWarrantyPhotos button').filter({hasText:'Remove picture'}).click();
        assert.equal(await page.evaluate(()=>window.testWarrantyPhoto.photo===null&&window.testWarrantyPhoto.img.hidden),true);
        await page.evaluate(()=>{window.testWarrantyPhoto.dispose();delete window.testWarrantyPhoto;$('testWarrantyPhotos').remove();$('taWorkspaceDialog').close();});
        const embeddedWarrantyLink=await page.evaluate(async()=>{
          const q={type:'TECHNICAL-REPORT',mode:'DAMAGED',site:'MCIA',date:'2026-12-08',company:'Test',branch:'Test',location:'T2 Entry',equipmentCategory:'GP60',subject:'GP60 fault',causes:'Fault',action:'Inspect',status:'Pending',remarks:'Awaiting parts',recommendation:'Monitor',subjectNaming:true};
          const f=await nrBuild(q,{},q,null),zip=await JSZip.loadAsync(await f.arrayBuffer());await applyReportNamingToZip(zip,{id:'linked',site:'MCIA'},TA_WARRANTY_LINK_PROP);
          const blob=await zip.generateAsync({type:'blob'}),r={site:'MCIA',name:'TR-2026-12-08-MCIA-T2-GP60.docx',handle:{getFile:async()=>blob}},parsed=await taParseIndexedReport(r),incident={r,type:'TECHNICAL-REPORT',verified:true,noIssue:false,date:q.date,location:q.location,issue:q.subject,status:q.status,mode:q.mode,equipmentCategory:q.equipmentCategory,warrantyLink:parsed.warrantyLink};
          const row={id:'linked',equipment:'GP60',location:q.location,start:'2026-01-01'},other={...row,id:'other'};
          const history=taWarrantyConditionHistory([row,other],[incident],'2026-12-08'),foreign=taWarrantyConditionHistory([row],[{...incident,warrantyLink:{id:'linked',site:'PANGLAO'}}],'2026-12-08');
          return {link:parsed.warrantyLink,linked:history.get('linked').length,other:history.get('other').length,foreign:foreign.get('linked').length};
        });
        assert.deepEqual(embeddedWarrantyLink,{link:{id:'linked',site:'MCIA'},linked:1,other:0,foreign:0});
        const installationNotice=await page.evaluate(()=>{
          const dlg=$('taWorkspaceDialog'),host=taWorkspaceOpen('Warranty','MCIA');dlg.dataset.view='warranty';
          const row={id:'test-install-'+Date.now(),newInstallation:true,source:{fileId:'test'},triggers:['Installation']},owner='test-owner',site='test-site';
          const ack=taWarrantyInstallationNotice(owner,site,row),old=taWarrantyInstallationNotice(owner,site,{...row,newInstallation:false}),expired=taWarrantyInstallationNotice(owner,site,row,true),trouble=taWarrantyInstallationNotice(owner,site,{...row,triggers:['Troubleshoot']});
          const menu=taWarrantyActionButton('GP60',()=>false,()=>{},()=>{},()=>true,()=>{},ack);host.append(menu);
          const dot=menu.dataset.newInstallation==='true'&&getComputedStyle(menu,'::after').backgroundColor==='rgb(220, 38, 38)';
          menu.click();const cleared=!menu.dataset.newInstallation&&!taWarrantyInstallationNotice(owner,site,row);closeActionMenu();
          const isolated=!!taWarrantyInstallationNotice('different-owner',site,row)&&!!taWarrantyInstallationNotice(owner,'different-site',row);
          const panel=element('section',undefined,'ta-wc-management'),tabs=element('div',undefined,'ta-wc-header-tabs'),toolbar=element('div',undefined,'ta-wc-toolbar'),list=element('div',undefined,'ta-warranty-list');tabs.style.height='40px';tabs.style.marginBottom=document.documentElement.classList.contains('ta-mobile-installed')?'20px':'0px';toolbar.append(element('input'),element('select'));list.append(toolbar);panel.append(tabs,list);host.append(panel);
          const before=toolbar.getBoundingClientRect().top-tabs.getBoundingClientRect().bottom;taWarrantyCompactFilterGap(tabs,toolbar,null);const after=toolbar.getBoundingClientRect().top-tabs.getBoundingClientRect().bottom,installed=document.documentElement.classList.contains('ta-mobile-installed'),sideBySide=Math.abs(toolbar.children[0].getBoundingClientRect().top-toolbar.children[1].getBoundingClientRect().top)<2&&toolbar.children[1].getBoundingClientRect().left>toolbar.children[0].getBoundingClientRect().left;
          const searchRect=toolbar.children[0].getBoundingClientRect(),statusRect=toolbar.children[1].getBoundingClientRect(),toolbarRect=toolbar.getBoundingClientRect();
          const ratio=searchRect.width/(searchRect.width+statusRect.width);
          const fits=searchRect.left>=toolbarRect.left-1&&statusRect.right<=toolbarRect.right+1&&Math.abs(searchRect.height-statusRect.height)<1.5;
          const mobileLayout=!installed||(ratio>.5&&ratio<=.66&&fits&&toolbar.children[0].placeholder==='Search equipment…');
          dlg.close();return {dot,cleared,isolated,old:!old,expired:!expired,trouble:!trouble,sideBySide,gap:Math.abs(after-(installed?10:Math.max(10,before)))<1.5,mobileLayout};
        });
        assert.ok(Object.values(installationNotice).every(Boolean),JSON.stringify(installationNotice));
        const warrantyMenu=await page.evaluate(()=>{
          const dialog=$('taWorkspaceDialog'),host=taWorkspaceOpen('Warranty','MCIA');dialog.dataset.view='warranty';
          let edit=0,deleted=0,locked=false,canView=true;
          let located=0;const button=taWarrantyActionButton('UPS',()=>locked,()=>edit++,()=>deleted++,()=>canView,()=>located++);host.append(button);
          button.click();
          const menu=dialog.querySelector('.action-menu'),items=[...menu.querySelectorAll('[role="menuitem"]')];
          const labels=items.map(b=>b.textContent),danger=items[2].classList.contains('danger'),icons=items.every(b=>!!b.querySelector('svg path')),shared=button.classList.contains('more-action'),alignment=items.map(b=>getComputedStyle(b).justifyContent),height=items.map(b=>Math.round(b.getBoundingClientRect().height));
          items[0].click();const locateClosed=!dialog.querySelector('.action-menu');
          button.click();dialog.querySelectorAll('.action-menu [role="menuitem"]')[1].click();const editClosed=!dialog.querySelector('.action-menu');
          button.click();dialog.querySelectorAll('.action-menu [role="menuitem"]')[2].click();
          const deleteClosed=!dialog.querySelector('.action-menu');
          button.click();button.click();const toggleClosed=!dialog.querySelector('.action-menu');
          canView=false;button.click();const missingBlocked=dialog.querySelector('.action-menu [role="menuitem"]').disabled;closeActionMenu();
          locked=true;button.click();const blocked=[...dialog.querySelectorAll('.action-menu [role="menuitem"]')].every(b=>b.disabled);closeActionMenu();
          dialog.close();return {labels,danger,icons,shared,alignment,height,edit,deleted,located,locateClosed,missingBlocked,editClosed,deleteClosed,toggleClosed,blocked};
        });
        assert.deepEqual(warrantyMenu.labels,['Locate file','Edit Warranty','Delete']);assert.ok(warrantyMenu.icons&&warrantyMenu.locateClosed&&warrantyMenu.missingBlocked);assert.equal(warrantyMenu.located,1);
        assert.deepEqual(warrantyMenu.alignment,['flex-start','flex-start','flex-start']);
        assert.ok(warrantyMenu.height.every(h=>h>0&&h<=56),'Compact warranty menu rows');
        assert.ok(warrantyMenu.danger&&warrantyMenu.shared&&warrantyMenu.editClosed&&warrantyMenu.deleteClosed&&warrantyMenu.toggleClosed&&warrantyMenu.blocked);
        assert.equal(warrantyMenu.edit,1);assert.equal(warrantyMenu.deleted,1);
        console.log('PASS: '+name+' warranty standard compact action menu and guarded callbacks.');


        console.log('PASS: '+name+' warranty and equipment category X return to dashboard and protect saving.');

        console.log('PASS: '+name+' Pending Issues and Equipment Analytics Overview headers and filter reset.');
        }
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
