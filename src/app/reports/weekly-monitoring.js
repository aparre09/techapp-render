const WM_PENDING_VERSION=1,WM_PENDING_LIVE_VERSION=2,WM_DAILY_READER_VERSION=4;
// Store edits against the exact source row, never blindly against a row number that may shift.
function wmRememberExcelEdits(week,changes){
 const sheets=week.excelEdits||(week.excelEdits={}),groups=new Map();
 for(const c of changes.values()){
  const width=c.sheet==='Weekly Monitoring'?7:c.sheet==='Pending Issues'?5:0;
  if(!width||!Array.isArray(c.rowValues)||c.rowValues.length!==width||c.col<0||c.col>=width||!Number.isInteger(c.row)||c.row<7)continue;
  const key=c.sheet+'\n'+c.row;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c);
 }
 for(const list of groups.values()){
  const first=list[0],arr=sheets[first.sheet]||(sheets[first.sheet]=[]),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const matches=arr.filter(x=>same(x.after,first.rowValues)&&x.after.some(v=>v!=='')),existing=matches.length===1?matches[0]:matches.find(x=>x.row===first.row);
  const before=existing?existing.before.slice():first.rowValues.slice(),after=first.rowValues.slice();
  for(const c of list)after[c.col]=c.value;
  if(existing)arr.splice(arr.indexOf(existing),1);
  if(!same(before,after))arr.push({row:first.row,before,after});
 }
}
function wmApplyExcelRowEdits(rows,edits,sheet){
 const nonempty=r=>r.some(v=>v!=='');const patches=edits?.[sheet];if(!Array.isArray(patches)||!patches.length)return rows.filter(nonempty);
 const indexed=new Map();rows.forEach((r,i)=>{const key=JSON.stringify(r);if(!indexed.has(key))indexed.set(key,[]);indexed.get(key).push(i);});
 const result=rows.slice(),claimed=new Set();
 for(const patch of patches){
  const indices=indexed.get(JSON.stringify(patch.before));
  if(indices?.length!==1||claimed.has(indices[0])||!Array.isArray(patch.after)||patch.after.length!==rows[indices[0]].length)continue;
  const i=indices[0];claimed.add(i);result[i]=patch.after.slice();
 }
 return result.filter(nonempty);
}
async function wmPendingSnapshot(store,site,records){
 const owner=taOwner(),valid=()=>owner&&owner===taOwner();if(!valid())throw Error('Account changed while reading Pending Issues.');
 const source=records||await idbResult(store.getAll()),rows=[];
 for(const r of source){const parts=String(r.path||'').split('/');if(r.kind!=='file'||parts.length!==5||parts[0]!==site||!['Word','PDF'].includes(fileFormat(r.name))||r.pending||taDeletePathPending(r.path))continue;
  const row={path:r.path,name:r.name,site,year:parts[1],month:parts[2],category:parts[3],modified:r.modified,handle:{id:r.id,cloudId:r.cloudId,getFile:async()=>{const current=r.blob instanceof Blob?r:await idbResult(store.get(r.path));if(!current?.blob)throw Error('Report contents unavailable.');return new File([current.blob],r.name,{lastModified:r.modified,type:current.blob.type});}},staged:r.blob instanceof Blob};
  if(['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType(row)))rows.push(row);
 }
 const logical=taAnalyticsLogicalRows(rows);
 const read=async(r,account)=>{
  if(!r.staged)return taReadAnalyticsReport(r,account);
  const data=await taParseIndexedReport(r),{fields,naming}=data;
  if(!taAnalyticsNoIssue(fields.Status)&&!Object.hasOwn(fields,'Issue')&&!Object.hasOwn(fields,'Subject')&&!naming?.subject&&!naming?.equipmentIssue)throw Error('No issue or subject field recognized.');
  return data;
 };
 const items=await taAnalyticsScan(rows,owner,valid,null,logical,read);
 if(!valid()||items.length!==logical.length)throw Error('Pending Issues scan did not complete.');
 return {rows:taPendingItems(items).map(x=>({date:x.date,location:x.location,details:x.issue,remarks:x.remarks,status:'Pending'})),unreadable:items.filter(x=>['Word details could not be read','No DOCX copy available'].includes(x.reason)).length,asOf:localDate()};
}
async function wmAttachPendingSheet(zip,data){
 const prolog='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const esc=v=>String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
 const cell=(ref,value,style=4)=>String(value??'')===''?'<c r="'+ref+'" s="'+style+'"/>':'<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+esc(value)+'</t></is></c>';
 const snapshot=data.pendingSnapshot||{rows:[],unreadable:0,asOf:localDate()},entries=snapshot.rows,cols=['A','B','C','D','E'],widths=[14,28,52,48,16],end=Math.max(7,entries.length+6);
 const workbook=zip.file('xl/workbook.xml'),rels=zip.file('xl/_rels/workbook.xml.rels'),types=zip.file('[Content_Types].xml');
 if(!workbook||!rels||!types||!zip.file('xl/styles.xml'))throw Error('Weekly workbook structure unavailable.');
 const w=await workbook.async('string'),r=await rels.async('string'),t=await types.async('string');
 if(zip.file('xl/worksheets/sheet2.xml')||/<sheet\b[^>]*name="Pending Issues"/i.test(w))throw Error('Existing additional worksheets were preserved.');
 if(!w.includes('<sheet name="Weekly Monitoring" sheetId="1" r:id="rId1"/>')||!w.includes('</sheets>')||r.includes('Id="rId3"')||!r.includes('</Relationships>')||!t.includes('</Types>'))throw Error('Unrecognized Weekly Monitoring workbook. Existing file preserved.');
 const pendingValues=wmApplyExcelRowEdits(entries.map(e=>[validDate(e.date)?e.date.slice(5)+'-'+e.date.slice(0,4):'',e.location,e.details,e.remarks,e.status].map(v=>String(v??''))),data.excelEdits,'Pending Issues');
 const body=pendingValues.length?pendingValues.map((values,i)=>{const n=i+7,height=Math.min(409,Math.max(18,15*Math.max(...values.map((v,j)=>String(v??'').split(/\r?\n/).reduce((total,line)=>total+Math.max(1,Math.ceil(line.length/Math.max(10,widths[j]-4))),0)))+3));return '<row r="'+n+'" ht="'+height+'" customHeight="1">'+values.map((v,j)=>cell(cols[j]+n,v,j===0?5:6)).join('')+'</row>';}).join(''):'<row r="7">'+cell('A7',entries.length?'No pending issues shown in this worksheet.':snapshot.unreadable?'No verified pending issues found. Review unreadable reports.':'No pending issues.',4)+'</row>';
 const note=snapshot.unreadable?snapshot.unreadable+' report(s) could not be read; pending list may be incomplete.':'';
 zip.file('xl/worksheets/sheet2.xml',prolog+'<worksheet xmlns="'+ss+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:E'+end+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>'+widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('')+'</cols><sheetData><row r="1">'+cell('A1','COMPANY NAME: '+(data.company||''),1)+'</row><row r="2">'+cell('A2','BRANCH: '+(data.branch||data.site||''),1)+'</row><row r="3">'+cell('A3','Outstanding as of '+snapshot.asOf+' · '+entries.length+' pending issue(s)',4)+'</row><row r="4" ht="21" customHeight="1">'+cell('A4','PENDING ISSUES',2)+'</row><row r="5">'+cell('A5',note,4)+'</row><row r="6">'+['DATE','LOCATION','DETAILS','REMARKS','STATUS'].map((h,i)=>cell(cols[i]+'6',h,3)).join('')+'</row>'+body+'</sheetData><autoFilter ref="A6:E'+end+'"/><mergeCells count="5"><mergeCell ref="A1:E1"/><mergeCell ref="A2:E2"/><mergeCell ref="A3:E3"/><mergeCell ref="A4:E4"/><mergeCell ref="A5:E5"/></mergeCells><pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>');
 zip.file('xl/workbook.xml',w.replace('</sheets>','<sheet name="Pending Issues" sheetId="2" r:id="rId3"/></sheets>'));
 zip.file('xl/_rels/workbook.xml.rels',r.replace('</Relationships>','<Relationship Id="rId3" Type="'+rel+'/worksheet" Target="worksheets/sheet2.xml"/></Relationships>'));
 zip.file('[Content_Types].xml',t.replace('</Types>','<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'));
}
async function wmBuildWorkbook(data){
 const MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 if(!validDate(data.date))throw Error('Select a valid monitoring date.');
 const esc=v=>String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
 const prolog='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 const cell=(ref,value,style=4)=>String(value??'')===''?'<c r="'+ref+'" s="'+style+'"/>':'<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+esc(value)+'</t></is></c>';
 const headings=['DATE','LOCATION','CONCERN','DETAILS','FINDINGS','STATUS','RECOMMENDATION'], entries=Array.isArray(data.entries)?data.entries:(wmHasEntry(data)?[data]:[]), cols=['A','B','C','D','E','F','G'], widths=[9.85546875,30,25.7109375,39.5703125,30.140625,20.42578125,46.28515625];
 const rowHeight=values=>Math.min(409,Math.max(15,15*Math.max(...values.map((v,i)=>String(v??'').split(/\r?\n/).reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/Math.max(10,widths[i]-4))),0)))+3));
 const zip=new JSZip();
 zip.file('[Content_Types].xml',prolog+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
 zip.file('_rels/.rels',prolog+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file('xl/workbook.xml',prolog+'<workbook xmlns="'+ss+'" xmlns:r="'+rel+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Weekly Monitoring" sheetId="1" r:id="rId1"/></sheets></workbook>');
 zip.file('xl/_rels/workbook.xml.rels',prolog+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>');
 zip.file('xl/styles.xml',prolog+'<styleSheet xmlns="'+ss+'"><fonts count="4"><font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF000000"/><name val="Calibri"/></font><font><sz val="9"/><color rgb="FF000000"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="3" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 const rowCount=Math.max(25,entries.length),mainValues=wmApplyExcelRowEdits(entries.map(e=>[validDate(e.date)?e.date.slice(5)+'-'+e.date.slice(0,4):'',e.location,e.concern,wmDetailsSentence(e),e.finding,e.remarks,e.recommendation].map(v=>String(v??''))),data.excelEdits,'Weekly Monitoring'),bodyRows=Array.from({length:rowCount},(_,i)=>{const n=i+7,values=mainValues[i];if(!values)return '<row r="'+n+'">'+cols.map((c,j)=>'<c r="'+c+n+'" s="'+(j===0?5:j===1?6:0)+'"/>').join('')+'</row>';return '<row r="'+n+'" ht="'+rowHeight(values)+'" customHeight="1">'+values.map((v,j)=>cell(cols[j]+n,v,j===0?5:j===1?6:4)).join('')+'</row>';}).join('');
 zip.file('xl/worksheets/sheet1.xml',prolog+'<worksheet xmlns="'+ss+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:G'+(rowCount+6)+'"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultColWidth="8.7109375" defaultRowHeight="15"/><cols>'+widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join('')+'</cols><sheetData><row r="1">'+cell('A1','COMPANY NAME: '+(data.company||''),1)+'</row><row r="2">'+cell('A2','BRANCH: '+(data.branch||''),1)+'</row><row r="4" ht="21" customHeight="1">'+cell('A4','MONITORING REPORT',2)+'</row><row r="6">'+headings.map((h,i)=>cell(cols[i]+'6',h,3)).join('')+'</row>'+bodyRows+'</sheetData><mergeCells count="1"><mergeCell ref="A4:G4"/></mergeCells><pageMargins left="0.6993055556" right="0.6993055556" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>');
 await wmAttachPendingSheet(zip,data);
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:MIME});
 return new File([blob],reportBase(data)+'.xlsx',{type:MIME});
}

const WM_LEDGER='.fileorg-weekly-links.json';
/* Utility extracted: wmShift */
/* Utility extracted: wmWeekStart */
// Summarize only linked Daily Report action lists. Source text stays unchanged.
function wmSummarizeActions(value){
 const raw=String(value??'').trim();if(!raw)return '';
 const past={restart:'restarted',reboot:'rebooted',reset:'reset',disconnect:'disconnected',reconnect:'reconnected',unplug:'unplugged',plug:'plugged',check:'checked',inspect:'inspected',verify:'verified',test:'tested',clean:'cleaned',remove:'removed',replace:'replaced',install:'installed',reinstall:'reinstalled',tighten:'tightened',loosen:'loosened',adjust:'adjusted',repair:'repaired',fix:'fixed',secure:'secured',monitor:'monitored',observe:'observed',record:'recorded',report:'reported',notify:'notified',inform:'informed',coordinate:'coordinated',assist:'assisted',update:'updated',configure:'configured',enable:'enabled',disable:'disabled',clear:'cleared',open:'opened',close:'closed',turn:'turned',switch:'switched',power:'powered',perform:'performed',conduct:'conducted',run:'ran',send:'sent',set:'set',move:'moved',return:'returned',restore:'restored',identify:'identified',isolate:'isolated',investigate:'investigated',troubleshoot:'troubleshot',confirm:'confirmed',find:'found',take:'took',bring:'brought',make:'made',use:'used',ensure:'ensured',attempt:'attempted',try:'tried',connect:'connected',reattach:'reattached',attach:'attached',retrieve:'retrieved',request:'requested',escalate:'escalated',follow:'followed',review:'reviewed',compare:'compared',measure:'measured',document:'documented'};
 const pastSet=new Set(Object.values(past)),firstUpper=v=>v.charAt(0).toUpperCase()+v.slice(1);
 const objectText=v=>{
  let x=v.trim().replace(/^PC(?=$|[\s,.])/i,'the PC').replace(/^USB (connector|cable|port)(s?)(?=$|[\s,.])/i,(_,word,plural)=>'the USB '+word.toLowerCase()+plural).replace(/\bof (?:the )?mouse and keyboard\b/gi,'of the mouse and keyboard').replace(/\bof (?:the )?keyboard and mouse\b/gi,'of the keyboard and mouse');
  x=x.replace(/^(network connection|connection|router|printer head|printer cover|barrier arm|IR sensor|ticket printer|ticket dispenser|mini PC)(?=$|[\s,.])/i,m=>'the '+m.replace(/^ir\b/i,'IR').replace(/^mini pc$/i,'mini PC'));
  return x;
 };
 const lines=raw.split(/\r\n?|\n/).map(v=>v.trim().replace(/^(?:[-•*]\s+|\d+[.)]\s+)/,'')).filter(Boolean);
 const actions=lines.map(line=>{
  // Questions, conditional instructions, and unrecognized prose are not rewritten as completed actions.
  if(/[?!]$/.test(line)||/\b(?:if needed|if necessary|when possible|as needed|to be done|pending|not yet)\b/i.test(line))return {text:line,known:false};
  const clean=line.replace(/\.+$/,'').trim(),m=/^([A-Za-z]+)(?:\s+([\s\S]+))?$/.exec(clean);
  if(!m)return {text:line,known:false};
  const key=m[1].toLowerCase(),verb=Object.hasOwn(past,key)?past[key]:pastSet.has(key)?key:null;if(/\bif\b/i.test(m[2]||'')&&!['check','checked','verify','verified','confirm','confirmed','observe','observed','test','tested','inspect','inspected','find','found','determine','determined'].includes(key))return {text:line,known:false};
  if(!verb)return {text:line,known:false};
  const rest=objectText(m[2]||'');return {text:verb+(rest?' '+rest:''),verb,rest,known:true};
 });
 // Only combine adjacent disconnect/reconnect (or unplug/plug back in) when the explicit object matches.
 const compact=[];
 for(let i=0;i<actions.length;i++){
  const a=actions[i],b=actions[i+1],norm=v=>v.toLowerCase().replace(/\s+/g,' ').trim();
  if(a.known&&b?.known&&a.verb==='disconnected'&&b.verb==='reconnected'&&a.rest&&norm(a.rest)===norm(b.rest)){compact.push({text:'disconnected and reconnected '+a.rest,known:true});i++;}else compact.push(a);
 }
 const output=[],group=[];
 const flush=()=>{if(!group.length)return;const sentence=group.length===1?group[0]:group.length===2?group.join(group[1].startsWith('disconnected and reconnected ')?', then ':' and '):group.slice(0,-1).join(', ')+', and '+group.at(-1);output.push(firstUpper(sentence)+'.');group.length=0;};
 for(const a of compact){if(a.known)group.push(a.text);else{flush();output.push(firstUpper(a.text)+(/[.!?]$/.test(a.text)?'':'.'));}}flush();
 return output.join(' ');
}
function wmNeedsActionSummary(ledger,monday){return Object.values(ledger.sources).some(x=>x.entry&&wmWeekStart(x.entry.date)===monday&&wmSummarizeActions(x.entry.finding)!==String(x.entry.finding??'').trim());}
// Generated Details are derived from source text; explicit Remarks always take precedence.
function wmDetailIssue(value){
 const raw=String(value??'').trim();if(!raw)return '';
 const text=raw.split(/\r?\n/).map(v=>v.trim().replace(/^(?:[-•*]\s+|\d+[.)]\s+)/,'')).filter(Boolean).join('; ').replace(/\s+/g,' ').replace(/\.+$/,'');
 if(!text)return '';
 const lowerFirst=v=>/^[A-Z]{2}(?:[A-Z0-9]|\b)/.test(v)?v:v.charAt(0).toLowerCase()+v.slice(1);
 const cap=v=>v.charAt(0).toUpperCase()+v.slice(1);
 // Convert familiar equipment-state fragments into grammatical, reported observations.
 const match=/^((?:the )?(?:mouse and keyboard|keyboard and mouse|ticket printer|printer|ticket dispenser|barrier arm|IR sensor|wave sensor|PC|mini PC|autopay(?: \d+)?|network connection|router|mouse|keyboard|camera|terminal|card reader))\s+(?:(?:is|are|was|were)\s+)?(not\s+(?:working|responding|functioning|opening|closing|dispensing|printing|detecting|reading|connecting|loading)(?:\b[\s\S]*)?|unable to\b[\s\S]+|unresponsive|offline|disconnected|damaged|defective|loose|stuck|blurry|intermittent)$/i.exec(text);
 if(match){const device=match[1].replace(/^the\s+/i,''),plural=/\band\b/i.test(device),subject=device.toLowerCase().replace(/\b(?:pc|ir|usb)\b/g,v=>v.toUpperCase());return 'The '+subject+(plural?' were':' was')+' reported as '+lowerFirst(match[2])+'.';}
 if(/^(?:intermittent|unstable|slow|high|low|poor|blurry|damaged|loose|missing|faulty|defective|faded|broken|blocked|stuck)\s+[^;!?]+$/i.test(text)&&!/\b(?:is|are|was|were|has|have|had|caused|observed|detected|reported|found|occurred|noticed|remains)\b/i.test(text)){
  const phrase=lowerFirst(text);if(/^intermittent network connection$/i.test(text))return 'Intermittent network connectivity was reported.';return 'The reported concern involved '+phrase+'.';
 }
 if(/^(?:no|unable to|failed to|cannot|could not)\b/i.test(text))return 'The reported concern was '+JSON.stringify(lowerFirst(text))+'.';
 if(/\b(?:was|were|is|are|has|have|had|failed|occurred|stopped|appeared|showed|displayed|experienced|reported|detected|observed|found)\b/i.test(text)&&!/[;!?]/.test(text))return cap(text)+'.';
 // Unknown fragments remain verbatim rather than inferring a fault, cause, or outcome.
 return 'The reported concern was '+JSON.stringify(text)+'.';
}
function wmDetailResponse(value){
 const raw=String(value??'').trim();if(!raw)return '';
 const gerunds={restarted:'restarting',rebooted:'rebooting',reset:'resetting',disconnected:'disconnecting',reconnected:'reconnecting',unplugged:'unplugging',plugged:'plugging',checked:'checking',inspected:'inspecting',verified:'verifying',tested:'testing',cleaned:'cleaning',removed:'removing',replaced:'replacing',installed:'installing',reinstalled:'reinstalling',tightened:'tightening',loosened:'loosening',adjusted:'adjusting',repaired:'repairing',fixed:'fixing',secured:'securing',monitored:'monitoring',observed:'observing',recorded:'recording',reported:'reporting',notified:'notifying',informed:'informing',coordinated:'coordinating',assisted:'assisting',updated:'updating',configured:'configuring',enabled:'enabling',disabled:'disabling',cleared:'clearing',opened:'opening',closed:'closing',turned:'turning',switched:'switching',powered:'powering',performed:'performing',conducted:'conducting',ran:'running',sent:'sending',set:'setting',moved:'moving',returned:'returning',restored:'restoring',identified:'identifying',isolated:'isolating',investigated:'investigating',troubleshot:'troubleshooting',confirmed:'confirming',found:'finding',took:'taking',brought:'bringing',made:'making',used:'using',ensured:'ensuring',attempted:'attempting',tried:'trying',connected:'connecting',reattached:'reattaching',attached:'attaching',retrieved:'retrieving',requested:'requesting',escalated:'escalating',followed:'following',reviewed:'reviewing',compared:'comparing',measured:'measuring',documented:'documenting'};
 const lines=raw.split(/\r?\n/).map(v=>v.trim().replace(/^(?:[-•*]\s+|\d+[.)]\s+)/,'')).filter(Boolean),actions=[],other=[];
 for(const line of lines){
  if(/[?!]$/.test(line)||/\b(?:if|when possible|as needed|to be done|pending|not yet|should|must|will|would|could|might|need to)\b/i.test(line)){other.push(line);continue;}
  const normalized=wmSummarizeActions(line),m=/^([a-z]+)\s+(.+)$/i.exec(normalized.replace(/\.+$/,''));
  // Leave multi-sentence or coordinated prose intact instead of incorrectly inflecting only its first verb.
  if(!m||!Object.hasOwn(gerunds,m[1].toLowerCase())||/[.!?]\s+[A-Z]/.test(m[2])||/\b(?:and|then)\s+(?:restart(?:ed)?|check(?:ed)?|test(?:ed)?|disconnect(?:ed)?|reconnect(?:ed)?|clean(?:ed)?|replace(?:d)?|inspect(?:ed)?|verify|verified|install(?:ed)?)\b/i.test(m[2])){other.push(line);continue;}
  actions.push({verb:m[1].toLowerCase(),object:m[2],text:gerunds[m[1].toLowerCase()]+' '+m[2]});
 }
 // Preserve original wording and order for mixed or unfamiliar descriptions.
 if(other.length){const text=raw.replace(/\r?\n+/g,'; ').trim().replace(/\.+$/,'');const observed=/^(.+?)\s+(detected|observed|found|identified|reported)$/i.exec(text);if(observed&&!/[;!?]/.test(text)){const subject=observed[1];return subject.charAt(0).toUpperCase()+subject.slice(1)+' was '+observed[2].toLowerCase()+'.';}return 'The report also records: '+text+(/[!?]$/.test(text)?'':'.');}
 const combined=[];for(let i=0;i<actions.length;i++){const x=actions[i],y=actions[i+1];if(x.verb==='disconnected'&&y?.verb==='reconnected'&&x.object.toLowerCase()===y.object.toLowerCase()){combined.push('disconnecting and reconnecting '+x.object);i++;}else combined.push(x.text);}
 if(!combined.length)return '';
 const joined=combined.length===1?combined[0]:combined.length===2?combined.join(combined[1].startsWith('disconnecting and reconnecting ')?', then ':' and '):combined.slice(0,-1).join(', ')+', and '+combined.at(-1);
 return 'The documented response included '+joined+'.';
}
function wmDetailsSentence(e){
 const existing=String(e.details??'').trim();if(existing)return String(e.details);
 const issue=String(e.concern??'').trim(),finding=String(e.rawFinding??e.finding??'').trim();
 const observation=wmDetailIssue(issue),response=finding&&finding.toLowerCase()!==issue.toLowerCase()?wmDetailResponse(finding):'';
 return [observation,response].filter(Boolean).join(' ');
}
function wmNeedsDetails(ledger,monday){return wmNeedsActionSummary(ledger,monday)||wmRows(ledger,monday).some(e=>!String(e.details??'').trim()&&!!wmDetailsSentence(e));}
const WM_DETAILS_VERSION=3;
function wmHasEntry(e){return e.emptyDailyReport!==true&&['location','concern','details','finding','remarks','recommendation'].some(k=>String(e[k]??'').trim());}
function wmEntry(e){return Object.fromEntries(['date','location','concern','details','finding','remarks','recommendation'].map(k=>[k,String(e[k]??'').trim()]));}
function wmDaily(r){const p=r.path.split('/');return r.kind==='file'&&p.length===5&&/\.docx$/i.test(r.name)&&savedReportType({category:p[3],name:r.name})==='DAILY-REPORT';}
/* Utility extracted: wmNameDate */
async function wmReadDaily(store,r){
 const full=r.blob instanceof Blob?r:await idbResult(store.get(r.path));if(!full?.blob)throw Error('Daily Report contents unavailable: '+r.name);
 const zip=await JSZip.loadAsync(await full.blob.arrayBuffer()),part=zip.file('word/document.xml');if(!part)return null;
 const raw=await part.async('string');if(raw.length>16000000||/<!DOCTYPE/i.test(raw))return null;
 const xml=xmlDoc(raw),body=xml.getElementsByTagNameNS(WORD_NS,'body')[0];if(!body)return null;
 // Report reading also accepts recognizable fields when optional sections prevent strict template editing.
 const values=taAnalyticsExtractFields([...body.getElementsByTagNameNS(WORD_NS,'p')].map(nrWordText));
 try{for(const g of fieldGroups(xml).groups)if(g.field){const value=String(g.original||'').slice((g.prefix||'').length).trim();if(value||!Object.hasOwn(values,g.field))values[g.field]=value;}}catch{}
 const date=serviceDateISO(values['Date of Service']);if(!date)return null;
 // The explicit Empty Report document tag is authoritative for Weekly Monitoring.
 // Retain the service date internally for reconciliation, but omit the entire row from Weekly Monitoring.
 if(await taReadDailyNoIssue(zip))return {...wmEntry({date}),emptyDailyReport:true};
 if(!Object.hasOwn(values,'Issue')&&!Object.hasOwn(values,'Daily Task'))return null;
 return wmEntry({date,location:values.Location,concern:values.Issue,details:taDefectiveRemarks(values.Status,values.Remarks),finding:values['Action Taken'],remarks:taNormalizeReportStatus(values.Status),recommendation:values.Recommendation});
}
async function wmReadLedger(store,site){
 const record=await idbResult(store.get(site+'/'+WM_LEDGER));
 if(!record)return {record:null,data:{version:1,sources:{},weeks:{}}};
 const data=JSON.parse(await record.blob.text());if(data.version!==1||!data.sources||!data.weeks||Array.isArray(data.sources)||Array.isArray(data.weeks))throw Error('Weekly link data is invalid; existing files were preserved.');
 return {record,data};
}
function wmWeek(ledger,monday){return ledger.weeks[monday]||(ledger.weeks[monday]={manual:[],file:null});}
function wmRows(ledger,monday,draft){
 const automatic=Object.values(ledger.sources).filter(x=>x.entry&&wmWeekStart(x.entry.date)===monday&&wmHasEntry(x.entry)).map(x=>({...x.entry,rawFinding:x.entry.finding,finding:wmSummarizeActions(x.entry.finding)}));
 const manual=[...(ledger.weeks[monday]?.manual||[])];if(draft&&wmHasEntry(draft)){const e=wmEntry(draft);if(!manual.some(x=>JSON.stringify(x)===JSON.stringify(e)))manual.push(e);}
 return automatic.concat(manual).sort((a,b)=>a.date.localeCompare(b.date));
}
async function wmRefreshSources(store,site,ledger,week,records,skipIds=new Set()){
 const skipped=[];const candidates=records.filter(r=>wmDaily(r)&&r.path.split('/')[0]===site&&!skipIds.has(r.id)&&(wmWeekStart(wmNameDate(r))===week||wmWeekStart(ledger.sources[r.id]?.entry?.date||'')===week));
 const affected=new Set();for(let i=0;i<candidates.length;i+=3){const batch=candidates.slice(i,i+3);const parsed=await Promise.all(batch.map(async r=>{const old=ledger.sources[r.id];if(old&&old.modified===r.modified&&old.readerVersion===WM_DAILY_READER_VERSION)return {r,unchanged:true};try{return {r,entry:await wmReadDaily(store,r)};}catch(e){return {r,error:e};}}));for(const item of parsed){if(item.unchanged)continue;const {r,entry,error}=item,old=ledger.sources[r.id];if(error||!entry){skipped.push(r.name);if(old)throw Error('Could not refresh linked Daily Report: '+r.name);continue;}if(old?.entry)affected.add(wmWeekStart(old.entry.date));ledger.sources[r.id]={modified:r.modified,entry,readerVersion:WM_DAILY_READER_VERSION};affected.add(wmWeekStart(entry.date));}}
 return {skipped,affected};
}
async function wmSaveLedger(store,site,record,data){const name=WM_LEDGER,path=site+'/'+name,blob=new Blob([JSON.stringify(data)],{type:'application/json'}),next={path,parent:site,name,kind:'file',id:record?.id||browserEntryId(),modified:Math.max(Date.now(),(record?.modified||0)+1),blob};await idbResult(record?store.put(next):store.add(next));}

/* Utility extracted: wmRangeName */
async function wmTrustedFile(store,parent,week){
 if(!week?.file)return null;const prior=await idbResult(store.getMeta(parent+'/'+week.file.name));
 return prior?.kind==='file'&&prior.id===week.file.id&&prior.modified===week.file.modified?prior:null;
}
async function wmTargetName(store,parent,base,current){
 if(current&&wmRangeName(current.name,base))return current.name;
 const occupied=new Set((await idbResult(store.index('parent').getAll(parent))).filter(r=>r.path!==current?.path).map(r=>r.name.toLowerCase()));
 let name=base+'.xlsx',i=2;while(occupied.has(name.toLowerCase()))name=base+'_COPY-'+i+++'.xlsx';return name;
}
async function wmWriteNamedWeek(store,parent,week,current,name,blob,newDaily=false){
 // A new Daily Report advances the notice revision; other workbook writes preserve it.
 const weeklyDailyRevision=newDaily?browserEntryId():current?.weeklyDailyRevision;
 const next={path:parent+'/'+name,parent,name,kind:'file',id:current?.id||browserEntryId(),modified:Math.max(Date.now(),(current?.modified||0)+1),blob,...(weeklyDailyRevision?{weeklyDailyRevision}:{})};
 if(current&&current.path===next.path)await idbResult(store.put(next));else{await idbResult(store.add(next));if(current)await idbResult(store.delete(current.path));}
 week.file={name,id:next.id,modified:next.modified};delete week.recoveryState;return name;
}
// Upgrade only unchanged, ledger-linked workbooks. Never touch independently uploaded workbooks.
// Recover from the saved ledger into a new workbook only; never overwrite an unverified file.
async function wmRecoverUnverifiedWeek(store,site,ledger,monday,pendingSnapshot){
 if(!wmRows(ledger,monday).length)return null;
 const week=wmWeek(ledger,monday),prior=week.file;week.file=null;try{return await wmSaveWeek(store,site,ledger,monday,pendingSnapshot);}catch(e){week.file=prior;throw e;}
}
// Search all Weekly Monitoring folders of this site for legacy links, including moved workbooks.
function wmRecoveryMatch(records,parent,week,base){
 const site=parent.split('/')[0],files=records.filter(r=>{const p=String(r.path||'').split('/');return r.kind==='file'&&p.length===5&&p[0]===site&&/^(weeklymonitoring|weeklymonitoringreport|weeklymonitoringreports)$/i.test(p[3].replace(/[^a-z0-9]/gi,''))&&/\.xlsx$/i.test(r.name);});
 const oldId=week.file?.id,oldName=String(week.file?.name||'').toLowerCase();
 for(const matches of [files.filter(r=>oldId&&r.id===oldId),files.filter(r=>oldName&&r.name.toLowerCase()===oldName),files.filter(r=>wmRangeName(r.name,base))]){
  if(matches.length)return {source:matches.length===1?matches[0]:null,kind:matches.length===1?'matched':'ambiguous',reason:matches.length===1?'':'Multiple matching workbooks; originals preserved'};
 }
 return {source:null,kind:'missing',reason:'No matching workbook found in this site'};
}
async function wmRecoverySource(store,parent,week,base){
 return wmRecoveryMatch(await idbResult(store.getAll()),parent,week,base).source;
}
const wmReviewNotices=new Map();
// Retain the original reference, but treat a link with neither a workbook nor recoverable rows
// as inactive. Recheck on later opens; ambiguous matches and unreadable source data remain warnings.
function wmInactiveReference(week,match,rows,refresh){
 if(match.kind!=='missing'||match.source||rows.length||refresh.skipped.length)return false;
 if(week.recoveryState==='inactive-missing')return false;
 week.recoveryState='inactive-missing';return true;
}
// Append the worksheet without altering any existing sheet bytes or existing styles.
async function wmUpgradeLegacyWorkbook(blob,data,refreshPending=false){
 const zip=await JSZip.loadAsync(await blob.arrayBuffer()),ss='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pkg='http://schemas.openxmlformats.org/package/2006/relationships',ct='http://schemas.openxmlformats.org/package/2006/content-types';
 const paths=['xl/workbook.xml','xl/_rels/workbook.xml.rels','[Content_Types].xml'];
 const docs=await Promise.all(paths.map(async path=>{const file=zip.file(path);if(!file)throw Error('Missing workbook structure');const raw=await file.async('string');if(/<!DOCTYPE/i.test(raw))throw Error('Unsupported workbook XML');const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid workbook XML');return doc;}));
 const [w,r,t]=docs,sheets=w.getElementsByTagNameNS(ss,'sheets')[0],nodes=sheets?[...sheets.getElementsByTagNameNS(ss,'sheet')]:[],links=[...r.getElementsByTagNameNS(pkg,'Relationship')];
 if(w.documentElement.namespaceURI!==ss||r.documentElement.namespaceURI!==pkg||t.documentElement.namespaceURI!==ct||!nodes.length)throw Error('Unsupported workbook structure');
 const sheetPath=s=>{const link=links.find(e=>e.getAttribute('Id')===s.getAttributeNS(rel,'id')&&e.getAttribute('Type')===rel+'/worksheet'&&e.getAttribute('TargetMode')!=='External');const target=link?.getAttribute('Target')||'',path=target.startsWith('/xl/')?target.slice(1):'xl/'+target;return /^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(path)&&zip.file(path)?path:null;};
 if(!nodes.some(sheetPath))throw Error('No readable worksheet');
 const existing=nodes.filter(s=>s.getAttribute('name').trim().toLowerCase()==='pending issues');
 if(existing.length){if(existing.length!==1||!sheetPath(existing[0]))throw Error('Pending Issues worksheet could not be verified');if(!refreshPending)return {blob,existing:true};}
 const template=await wmBuildWorkbook({...data,entries:[]}),generated=await JSZip.loadAsync(await template.arrayBuffer()),pending=await generated.file('xl/worksheets/sheet2.xml').async('string');
 const styles=zip.file('xl/styles.xml'),sameStyles=styles&&await styles.async('string')===await generated.file('xl/styles.xml').async('string');
 if(existing.length){
  const path=sheetPath(existing[0]),next=sameStyles?pending:pending.replace(/(<c\b[^>]*?)\s+s="\d+"/g,'$1');
  if(await zip.file(path).async('string')===next)return {blob,existing:true,changed:false};
  zip.file(path,next);return {blob:await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),existing:true,changed:true};
 }
 let n=1;while(zip.file('xl/worksheets/sheet'+n+'.xml')||links.some(e=>['worksheets/sheet'+n+'.xml','/xl/worksheets/sheet'+n+'.xml'].includes(e.getAttribute('Target')))||[...t.getElementsByTagNameNS(ct,'Override')].some(e=>e.getAttribute('PartName')==='/xl/worksheets/sheet'+n+'.xml'))n++;
 let id=1;while(links.some(e=>e.getAttribute('Id')==='rId'+id))id++;
 const sheetId=Math.max(0,...nodes.map(e=>Number(e.getAttribute('sheetId'))||0))+1,part='worksheets/sheet'+n+'.xml',rid='rId'+id;
 const sheet=w.createElementNS(ss,'sheet');sheet.setAttribute('name','Pending Issues');sheet.setAttribute('sheetId',String(sheetId));sheet.setAttributeNS(rel,'r:id',rid);sheets.appendChild(sheet);
 const relationship=r.createElementNS(pkg,'Relationship');relationship.setAttribute('Id',rid);relationship.setAttribute('Type',rel+'/worksheet');relationship.setAttribute('Target',part);r.documentElement.appendChild(relationship);
 const override=t.createElementNS(ct,'Override');override.setAttribute('PartName','/xl/'+part);override.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml');t.documentElement.appendChild(override);
 const serializer=new XMLSerializer();[w,r,t].forEach((doc,i)=>zip.file(paths[i],serializer.serializeToString(doc)));
 zip.file('xl/'+part,sameStyles?pending:pending.replace(/(<c\b[^>]*?)\s+s="\d+"/g,'$1'));
 return {blob:await zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),existing:false};
}
async function wmLegacyRecoveryCurrent(store,parent,week){
 const x=week.legacyRecovery;if(x?.version!==WM_PENDING_VERSION)return false;
 const a=await idbResult(store.getMeta(x.source.path||parent+'/'+x.source.name)),b=await idbResult(store.getMeta(x.output.path||parent+'/'+x.output.name));
 return a?.kind==='file'&&a.id===x.source.id&&a.modified===x.source.modified&&b?.kind==='file'&&b.id===x.output.id&&b.modified===x.output.modified;
}
async function wmRecoverLegacyWorkbook(store,site,ledger,monday,parent,source,pendingSnapshot){
 const week=wmWeek(ledger,monday),full=await idbResult(store.get(source.path));if(!(full?.blob instanceof Blob))throw Error('Original workbook unavailable');
 const result=await wmUpgradeLegacyWorkbook(full.blob,{...profileFor(site),site,date:monday,type:'WEEKLY-MONITORING',pendingSnapshot});let output=source;
 if(!result.existing){const base=reportBase({site,date:monday,type:'WEEKLY-MONITORING'}),folder=source.parent,name=await wmTargetName(store,folder,base,null);output={path:folder+'/'+name,parent:folder,name,kind:'file',id:browserEntryId(),modified:Date.now(),blob:result.blob};await idbResult(store.add(output));}
 const ref=r=>({path:r.path,name:r.name,id:r.id,modified:r.modified});week.legacyRecovery={source:ref(source),output:ref(output),version:WM_PENDING_VERSION};delete week.recoveryState;return result.existing?'already':'copied';
}
// Update only managed weekly workbooks; retain the main worksheet and all other ZIP entries.
function wmPendingRelevant(r){
 const p=String(r.path||'').split('/');
 return r.kind==='file'&&p.length===5&&/\.(docx|pdf)$/i.test(r.name)&&['DAILY-REPORT','TECHNICAL-REPORT'].includes(savedReportType({category:p[3],name:r.name}));
}
async function wmSyncPendingWorkbooks(store,site,ledger,snapshot=null,skip=new Set()){
 let updated=0;const failed=[],seen=new Set();
 for(const [m,w] of Object.entries(ledger.weeks)){
  if(!validDate(m)||!w?.file||skip.has(m))continue;
  const q={...profileFor(site),site,date:m,type:'WEEKLY-MONITORING'},parent=pathFor(q).join('/');
  try{
   let current=await wmTrustedFile(store,parent,w),recovery=null;
   if(!current&&await wmLegacyRecoveryCurrent(store,parent,w)){
    recovery=w.legacyRecovery;current=await idbResult(store.getMeta(recovery.output.path||parent+'/'+recovery.output.name));
   }
   if(!current||seen.has(current.path))continue;
   seen.add(current.path);snapshot??=await wmPendingSnapshot(store,site);
   const full=await idbResult(store.get(current.path));if(!(full?.blob instanceof Blob))throw Error('Workbook contents unavailable');
   const result=await wmUpgradeLegacyWorkbook(full.blob,{...q,pendingSnapshot:snapshot,excelEdits:w.excelEdits},true);
   if(result.existing&&!result.changed)continue;
   if(!recovery){await wmWriteNamedWeek(store,parent,w,current,current.name,result.blob);w.pendingSheetVersion=WM_PENDING_VERSION;}
   else{
    const sourcePath=recovery.source.path||parent+'/'+recovery.source.name;
    let output;
    if(sourcePath===current.path&&!recovery.editedInPlace){const folder=current.parent,name=await wmTargetName(store,folder,reportBase(q),null);output={path:folder+'/'+name,parent:folder,name,kind:'file',id:browserEntryId(),modified:Date.now(),blob:result.blob};await idbResult(store.add(output));}
    else{output={path:current.path,parent:current.parent,name:current.name,kind:'file',id:current.id,modified:Math.max(Date.now(),current.modified+1),blob:result.blob};await idbResult(store.put(output));}
    recovery.output={path:output.path,name:output.name,id:output.id,modified:output.modified};if(recovery.editedInPlace&&sourcePath===output.path)recovery.source={...recovery.output};
   }
   updated++;
  }catch(e){failed.push(m+': '+e.message);}
 }
 return {updated,failed};
}
// Create the current site's current-week workbook even without Daily Reports.
async function wmEnsurePendingWeek(store,site,ledger,snapshot){
 const monday=wmWeekStart(snapshot?.asOf||localDate());if(!monday||!snapshot?.rows?.length)return null;
 const week=ledger.weeks[monday];if(week?.file||week?.legacyRecovery)return null;
 return await wmSaveWeek(store,site,ledger,monday,snapshot);
}
function wmEmptyWeekNeedsWorkbook(ledger,entry){const monday=wmWeekStart(entry?.date||'');return entry?.emptyDailyReport===true&&!!monday&&!ledger.weeks[monday]?.file&&!ledger.weeks[monday]?.legacyRecovery;}
function wmDailyNeedsReconcile(r,ledger){
 const old=ledger.sources[r.id];return !old||old.modified!==r.modified||old.readerVersion!==WM_DAILY_READER_VERSION||wmEmptyWeekNeedsWorkbook(ledger,old.entry);
}
async function wmReconcileDailyReports(store,site,ledger,records){
 const candidates=records.filter(r=>wmDaily(r)&&r.path.split('/')[0]===site&&wmDailyNeedsReconcile(r,ledger)),affected=new Set(),skipped=[];let changed=0;
 for(let i=0;i<candidates.length;i+=3){
  const results=await Promise.all(candidates.slice(i,i+3).map(async r=>{try{return {r,entry:await wmReadDaily(store,r)};}catch{return {r,entry:null};}}));
  for(const {r,entry} of results){if(!entry){skipped.push(r.name);continue;}const old=ledger.sources[r.id];ledger.sources[r.id]={modified:r.modified,entry,readerVersion:WM_DAILY_READER_VERSION};changed++;const hadDateOnlyRow=old?.readerVersion===3&&old.entry?.emptyDailyReport===true;if(hadDateOnlyRow||JSON.stringify(old?.entry)!==JSON.stringify(entry)){if(old?.entry&&(hadDateOnlyRow||wmHasEntry(old.entry)||old.entry.emptyDailyReport===true))affected.add(wmWeekStart(old.entry.date));if(wmHasEntry(entry)||entry.emptyDailyReport===true)affected.add(wmWeekStart(entry.date));}else if(wmEmptyWeekNeedsWorkbook(ledger,entry))affected.add(wmWeekStart(entry.date));}
 }
 return {affected,skipped,changed};
}
async function wmMigrateSiteNames(site){
 if(busy||nrWorking||!root||!sites.includes(site))return;
 const snapshot=window.techCloudSnapshot(),daily=snapshot.rows.filter(r=>wmDaily(r)&&r.path.split('/')[0]===site);if(!daily.length&&!snapshot.rows.some(r=>r.path===site+'/'+WM_LEDGER||(wmPendingRelevant(r)&&r.path.split('/')[0]===site)))return;
 setBusy(true);try{
  const {data:initial}=await browserTransaction('readonly',store=>wmReadLedger(store,site));
  const pending=Object.entries(initial.weeks).filter(([m,w])=>validDate(m)&&w?.file&&(!wmRangeName(w.file.name,reportBase({site,date:m,type:'WEEKLY-MONITORING'}))||(w.detailsVersion!==WM_DETAILS_VERSION&&wmNeedsDetails(initial,m))||w.pendingSheetVersion!==WM_PENDING_VERSION));
  if(!pending.length&&initial.pendingLiveVersion===WM_PENDING_LIVE_VERSION&&initial.pendingCheckedWeek===wmWeekStart(localDate())&&!daily.some(r=>wmDailyNeedsReconcile(r,initial)))return;
  const result=await browserTransaction('readwrite',async store=>{
   const {record,data}=await wmReadLedger(store,site);let renamed=0,generated=0,upgraded=0,recovered=0,legacyCopies=0,already=0,referenceChanges=0;const skipped=[];let pendingSnapshot=null,records=await idbResult(store.getAll());
   const repaired=await wmReconcileDailyReports(store,site,data,records);referenceChanges+=repaired.changed;
   for(const m of repaired.affected){if(!m)continue;pendingSnapshot??=await wmPendingSnapshot(store,site,records);await wmSaveWeek(store,site,data,m,pendingSnapshot);generated++;}
   if(repaired.skipped.length)skipped.push(repaired.skipped.length+' Daily Report(s) could not be read');
   for(const [m,w] of Object.entries(data.weeks)){
    if(!validDate(m)||!w?.file)continue;const q={site,date:m,type:'WEEKLY-MONITORING'},base=reportBase(q),rename=!wmRangeName(w.file.name,base),generate=w.detailsVersion!==WM_DETAILS_VERSION&&wmNeedsDetails(data,m);const upgrade=w.pendingSheetVersion!==WM_PENDING_VERSION;if(!rename&&!generate&&!upgrade)continue;
    const parent=pathFor(q).join('/'),current=await wmTrustedFile(store,parent,w);
    if(!current){
     if(await wmLegacyRecoveryCurrent(store,parent,w))continue;
     records??=await idbResult(store.getAll());const match=wmRecoveryMatch(records,parent,w,base),source=match.source;let reason=match.reason;
     if(source){try{pendingSnapshot??=await wmPendingSnapshot(store,site);const outcome=await wmRecoverLegacyWorkbook(store,site,data,m,parent,source,pendingSnapshot);if(outcome==='already')already++;else legacyCopies++;continue;}catch(e){reason=e.message;}}
     try{records??=await idbResult(store.getAll());const staged=JSON.parse(JSON.stringify(data));const refreshed=await wmRefreshSources(store,site,staged,m,records);const rows=wmRows(staged,m);if(match.kind==='missing'&&!rows.length&&!refreshed.skipped.length){if(wmInactiveReference(w,match,rows,refreshed))referenceChanges++;continue;}if(w.recoveryState){delete w.recoveryState;referenceChanges++;}if(!source&&!rows.length)reason+='; '+(refreshed.skipped.length?'some Daily Reports could not be read':'no saved report rows to rebuild');if(rows.length){pendingSnapshot??=await wmPendingSnapshot(store,site);if(await wmRecoverUnverifiedWeek(store,site,staged,m,pendingSnapshot)){data.sources=staged.sources;data.weeks[m]=staged.weeks[m];recovered++;continue;}}}catch(e){reason=e.message;}
     skipped.push(m+': '+reason);continue;
    }
    if(w.recoveryState){delete w.recoveryState;referenceChanges++;}
    let blob;if(generate){pendingSnapshot??=await wmPendingSnapshot(store,site);blob=await wmBuildWorkbook({...profileFor(site),...q,entries:wmRows(data,m),pendingSnapshot,excelEdits:w.excelEdits});}else{const full=await idbResult(store.get(current.path));if(!(full?.blob instanceof Blob))throw Error('Linked workbook could not be read: '+current.name);blob=full.blob;if(upgrade){pendingSnapshot??=await wmPendingSnapshot(store,site);try{const result=await wmUpgradeLegacyWorkbook(blob,{...profileFor(site),...q,pendingSnapshot,excelEdits:w.excelEdits});if(result.existing){w.pendingSheetVersion=WM_PENDING_VERSION;already++;if(!rename)continue;}else blob=result.blob;}catch(e){skipped.push(m+': '+e.message);continue;}}}
    const name=await wmTargetName(store,parent,base,current);await wmWriteNamedWeek(store,parent,w,current,name,blob);if(rename)renamed++;if(generate){w.detailsVersion=WM_DETAILS_VERSION;generated++;}if(generate||upgrade){w.pendingSheetVersion=WM_PENDING_VERSION;upgraded++;}
   }
   let liveUpdated=0;
   if(data.pendingLiveVersion!==WM_PENDING_LIVE_VERSION||data.pendingCheckedWeek!==wmWeekStart(localDate())){
    pendingSnapshot??=await wmPendingSnapshot(store,site,records);
    if(await wmEnsurePendingWeek(store,site,data,pendingSnapshot)){liveUpdated++;referenceChanges++;}
    data.pendingCheckedWeek=wmWeekStart(pendingSnapshot.asOf);referenceChanges++;
    const synced=await wmSyncPendingWorkbooks(store,site,data,pendingSnapshot);liveUpdated+=synced.updated;skipped.push(...synced.failed);
    if(!synced.failed.length){data.pendingLiveVersion=WM_PENDING_LIVE_VERSION;referenceChanges++;}
   }
   if(renamed||generated||upgraded||recovered||legacyCopies||already||referenceChanges||liveUpdated)await wmSaveLedger(store,site,record,data);return {renamed,generated,upgraded,recovered,legacyCopies,already,skipped,liveUpdated};
  });
  const updated=result.renamed||result.generated||result.upgraded||result.recovered||result.legacyCopies||result.already||result.liveUpdated;
  if(updated)await refreshLibrary();
  const reviewKey=JSON.stringify([taOwner(),site]),review=JSON.stringify(result.skipped),newReview=result.skipped.length&&wmReviewNotices.get(reviewKey)!==review;
  if(result.skipped.length)wmReviewNotices.set(reviewKey,review);else wmReviewNotices.delete(reviewKey);
  if(updated||newReview)notice((result.generated?'Daily Reports synchronized into '+result.generated+' weekly workbook(s). ':'')+(result.liveUpdated?'Pending Issues synchronized in '+result.liveUpdated+' weekly workbook(s). ':'')+(updated?'Weekly Monitoring: '+(result.legacyCopies+result.recovered)+' recovery copies, '+result.upgraded+' upgraded, '+result.already+' already had Pending Issues, '+result.renamed+' renamed. ':'Weekly Monitoring: no files changed. ')+(result.skipped.length?'Review needed: '+result.skipped.join('; ')+'. Unverified links and original files preserved.':'Originals with unverified links preserved.'),result.skipped.length?'warning':'ok');
 }catch(e){notice('Weekly Monitoring update could not be confirmed: '+e.message,'error');}
 finally{setBusy(false);}
}

async function wmSaveWeek(store,site,ledger,monday,pendingSnapshot=null,newDaily=false){
 if(!validDate(monday))return null;const week=wmWeek(ledger,monday),profile=profileFor(site),data={...profile,site,date:monday,type:'WEEKLY-MONITORING',entries:wmRows(ledger,monday),pendingSnapshot:pendingSnapshot||await wmPendingSnapshot(store,site),excelEdits:week.excelEdits};
 const parts=pathFor(data);let parent='';for(const name of parts){const path=browserPath(parent,name),current=await idbResult(store.getMeta(path));if(!current)await idbResult(store.add({path,parent,name,kind:'directory',id:browserEntryId(),modified:Date.now()}));else if(current.kind!=='directory')throw Error('Weekly report folder conflicts with a file.');parent=path;}
 const current=await wmTrustedFile(store,parent,week),name=await wmTargetName(store,parent,reportBase(data),current),blob=await wmBuildWorkbook(data);
 const savedName=await wmWriteNamedWeek(store,parent,week,current,name,blob,newDaily);week.detailsVersion=WM_DETAILS_VERSION;week.pendingSheetVersion=WM_PENDING_VERSION;return savedName;
}
// Remove only the verified, ledger-linked generated Excel workbook, never a manual or unverified original.
function wmDailyFile(r){const p=String(r.path||'').split('/');return r.kind==='file'&&p.length===5&&/\.(docx|pdf)$/i.test(r.name)&&savedReportType({category:p[3],name:r.name})==='DAILY-REPORT';}
function wmWeekHasDailyFiles(site,monday,ledger,records){
 return records.some(r=>{
  if(!wmDailyFile(r)||r.path.split('/')[0]!==site)return false;
  const linked=ledger.sources[r.id]?.entry?.date,dated=wmNameDate(r),week=wmWeekStart(linked||dated);
  // Unknown dates prevent automatic removal rather than risk deleting a populated week.
  return !week||week===monday;
 });
}
async function wmRemoveEmptyLinkedWeek(store,site,ledger,monday,records){
 const week=ledger.weeks[monday];
 if(!week?.file||week.manualCreated||week.manual?.length||week.legacyRecovery||wmRows(ledger,monday).length||wmWeekHasDailyFiles(site,monday,ledger,records))return false;
 const parent=pathFor({site,date:monday,type:'WEEKLY-MONITORING'}).join('/'),current=await wmTrustedFile(store,parent,week);
 if(!current||!/\.xlsx$/i.test(current.name))return false;
 // Cloud deletion removes the library reference, not the underlying Drive document.
 await idbResult(store.delete(current.path));delete ledger.weeks[monday];return true;
}
// Same cloud transaction as Daily Report edits/creates/deletes. No cross-account or global data.
window.techWeeklyOnWrite=async(store,changed,removed)=>{
 const incoming=changed.filter(wmDaily),deleted=removed.filter(wmDaily),relevant=changed.concat(removed).filter(wmPendingRelevant);if(!relevant.length&&!incoming.length&&!deleted.length)return;
 const sitesTouched=new Set(relevant.concat(incoming,deleted).map(r=>r.path.split('/')[0]));
 for(const site of sitesTouched){
  if((await idbResult(store.getMeta(site)))?.kind!=='directory')continue;
  const {record,data}=await wmReadLedger(store,site),affected=new Set(),handled=new Set(),deletionWeeks=new Set(),newDailyWeeks=new Set();let dirty=false;
  for(const r of deleted.filter(r=>r.path.split('/')[0]===site)){const old=data.sources[r.id];if(old){const week=wmWeekStart(old.entry.date);if(week){affected.add(week);deletionWeeks.add(week);}delete data.sources[r.id];dirty=true;}}
  for(const r of incoming.filter(r=>r.path.split('/')[0]===site)){const old=data.sources[r.id];if(old?.modified===r.modified&&old.readerVersion===WM_DAILY_READER_VERSION&&!wmEmptyWeekNeedsWorkbook(data,old.entry))continue;const entry=await wmReadDaily(store,r).catch(e=>{if(old)throw e;return null;});if(!entry){if(old)throw Error('Could not read linked Daily Report: '+r.name);console.warn('Weekly integration skipped unsupported Daily Report',r.name);continue;}handled.add(r.id);if(old?.entry)affected.add(wmWeekStart(old.entry.date));data.sources[r.id]={modified:r.modified,entry,readerVersion:WM_DAILY_READER_VERSION};if(wmHasEntry(entry)||entry.emptyDailyReport===true||old){const week=wmWeekStart(entry.date);affected.add(week);if(!old&&week)newDailyWeeks.add(week);}dirty=true;}
  const records=await idbResult(store.getAll());
  for(const r of removed.filter(r=>wmDailyFile(r)&&r.path.split('/')[0]===site)){const week=wmWeekStart(wmNameDate(r));if(week&&data.weeks[week]?.autoDeleteWhenEmpty){deletionWeeks.add(week);affected.add(week);}}

  for(const week of [...affected]){if(!week)continue;const result=await wmRefreshSources(store,site,data,week,records,handled);for(const w of result.affected)affected.add(w);if(result.skipped.length)console.warn('Weekly integration skipped unsupported reports',result.skipped.length);}
  const pendingSnapshot=await wmPendingSnapshot(store,site,records),pendingMonday=wmWeekStart(pendingSnapshot.asOf);
  for(const week of affected)if(week){
   const linked=data.weeks[week];
   if(deletionWeeks.has(week)&&!(week===pendingMonday&&pendingSnapshot.rows.length)&&linked&&!linked.manualCreated&&!linked.manual?.length&&!linked.legacyRecovery&&!wmRows(data,week).length){
    if(await wmRemoveEmptyLinkedWeek(store,site,data,week,records)){dirty=true;continue;}
    if(!wmWeekHasDailyFiles(site,week,data,records)){delete linked.autoDeleteWhenEmpty;dirty=true;continue;}
    linked.autoDeleteWhenEmpty=true;dirty=true;
   }else if(linked?.autoDeleteWhenEmpty&&wmRows(data,week).length){delete linked.autoDeleteWhenEmpty;dirty=true;}
   await wmSaveWeek(store,site,data,week,pendingSnapshot,newDailyWeeks.has(week));
  }
  if(await wmEnsurePendingWeek(store,site,data,pendingSnapshot))dirty=true;
  if(data.pendingCheckedWeek!==pendingMonday){data.pendingCheckedWeek=pendingMonday;dirty=true;}
  const synced=await wmSyncPendingWorkbooks(store,site,data,pendingSnapshot,affected);
  const versionChanged=data.pendingLiveVersion!==WM_PENDING_LIVE_VERSION;
  if(synced.failed.length){delete data.pendingLiveVersion;console.warn('Weekly Pending Issues refresh needs retry',synced.failed);}else data.pendingLiveVersion=WM_PENDING_LIVE_VERSION;
  if(dirty||synced.updated||versionChanged||synced.failed.length)await wmSaveLedger(store,site,record,data);
 }
};
async function wmManualSave(){
 if(nrFormBlocked())return;const draft=nrData(),monday=wmWeekStart(draft.date);if(!sites.includes(draft.site)||!monday){nrMessage('Select a registered site and valid date.',true);return;}if(nrSaveInProgress()){nrRequestDeferredSubmit('weekly');return;}window.taDraftFlush?.(true);
 const owner=taOwner(),token=nrToken,submitted=taCommandFormSnapshot(),baseline=taCommandFormBaseline;let committed=false;nrBackgroundSave=true;nrWorking=true;setBusy(true);try{
  taCommandBaseline();reportFilter='';resetReportFilters();showPage('saved');selectLibrarySite(draft.site);buttons();await new Promise(resolve=>setTimeout(resolve,0));
  const result=await browserTransaction('readwrite',async store=>{if((await idbResult(store.getMeta(draft.site)))?.kind!=='directory')throw Error('Site not found.');const {record,data}=await wmReadLedger(store,draft.site),records=await idbResult(store.getAll());const parent=pathFor(draft).join('/'),base=reportBase(draft),existing=records.filter(r=>r.parent===parent&&r.kind==='file'&&fileFormat(r.name)==='Excel'&&(stem(r.name).toLowerCase()===base.toLowerCase()||stem(r.name).toLowerCase().startsWith(base.toLowerCase()+'_copy-')));if(existing.length&&!await nrConfirmExisting(base,existing.map(r=>r.name),true))throw nrDuplicateCancelled();const refresh=await wmRefreshSources(store,draft.site,data,monday,records),week=wmWeek(data,monday);week.manualCreated=true;delete week.autoDeleteWhenEmpty;if(wmHasEntry(draft)){const e=wmEntry(draft);if(!week.manual.some(x=>JSON.stringify(x)===JSON.stringify(e)))week.manual.push(e);}const pendingSnapshot=await wmPendingSnapshot(store,draft.site,records);const name=await wmSaveWeek(store,draft.site,data,monday,pendingSnapshot);for(const w of refresh.affected)if(w&&w!==monday)await wmSaveWeek(store,draft.site,data,w,pendingSnapshot);await wmSaveLedger(store,draft.site,record,data);return {name,skipped:refresh.skipped.length};});committed=true;
  await refreshLibrary();notice('Saved '+result.name+(result.skipped?' · '+result.skipped+' unsupported Daily Report(s) skipped.':' · Daily Report entries synchronized.'),result.skipped?'error':'ok');
 }catch(e){if(!committed&&owner===taOwner()&&token===nrToken&&submitted===taCommandFormSnapshot()){taCommandFormBaseline=baseline;if(!document.querySelector('[data-page="saved"]').hidden)showPage('new-report');}if(!e.reportCancelled)notice((committed?'Weekly report saved; library refresh failed: ':'Weekly update not confirmed: ')+e.message,'error');}finally{nrBackgroundSave=false;nrWorking=false;setBusy(false);}
}
