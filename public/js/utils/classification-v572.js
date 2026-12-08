'use strict';
/* Extracted verbatim from TechApp v5.71. */
function taCategoryTokens(value){return String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean).map(w=>w.length>4&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>4&&w.endsWith('s')&&!w.endsWith('ss')&&!w.endsWith('us')?w.slice(0,-1):w);}
const TA_CATEGORY_ALIASES={
 'TICKET PRINTER':['printer','printing','printhead','print head','thermal printer'],
 'WAVE SENSOR':['hand sensor','wave detector','hand wave sensor'],
 'BARRIER GATE':['barrier','barrier arm','boom gate','gate arm','boom barrier'],
 'AUTOPAY':['auto pay','automatic payment machine','autopay machine','aps'],
 'NETWORK':['network connection','connectivity','wifi','wi fi','ethernet','fiber','fibre','latency','lan','internet'],
 'TICKET DISPENSER':['ticket dispensing','ticket machine','dispenser'],
 'CASHIER TERMINAL':['cashier','cashier pc','cashier station','cashier computer','pos terminal'],
 'CARD READER':['rfid reader','card scanner','card tap','access card reader','rfid scanner']
};
function taCategoryDistance(a,b){
 if(a===b)return 0;if(Math.abs(a.length-b.length)>2)return 3;let row=Array.from({length:b.length+1},(_,i)=>i),older=null;
 for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++){let n=Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(a[i-1]!==b[j-1]));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])n=Math.min(n,older[j-2]+1);next.push(n);}older=row;row=next;}return row[b.length];
}
function taMatchEquipmentCategory(text,categories){
 const words=taCategoryTokens(text).slice(0,180);if(!words.length)return '';
 const generic=new Set(['terminal','equipment','machine','device','system','issue','problem','error','failure','unit','sensor','gate','reader','card','ticket','pc','dispens']);
 const hits=[];
 for(const row of categories){const name=typeof row==='string'?row:row.name;if(!name)continue;const split=v=>String(v||'').split(/[,，]/).map(x=>x.trim()).filter(Boolean),explicit=[name,...split(name)],nameKeys=new Set(explicit.map(x=>taCategoryTokens(x).join(' '))),known=Object.entries(TA_CATEGORY_ALIASES).filter(([k])=>nameKeys.has(taCategoryTokens(k).join(' '))).flatMap(([,words])=>words);
  const aliases=[...explicit,...(typeof row==='string'?[]:(row.keywords||[]).flatMap(split)),...known];let best=0,exact=false;
  for(const alias of new Set(aliases)){const tokens=taCategoryTokens(alias);if(!tokens.length||tokens.length>8||(tokens.length===1&&generic.has(tokens[0])&&!explicit.includes(alias)))continue;
   for(let i=0;i<=words.length-tokens.length;i++){let distance=0,valid=true;
    for(let j=0;j<tokens.length;j++){const a=tokens[j],b=words[i+j];if(a===b)continue;if(a.length<5||b.length<4||a.length>40||b.length>40||/\d/.test(a+b)||generic.has(a)){valid=false;break;}const d=taCategoryDistance(a,b);if(d>(a.length>=8?2:1)){valid=false;break;}distance+=d;}
    if(!valid||distance>2)continue;const isExact=distance===0,score=(isExact?100:65)+Math.min(tokens.length,4)*5+(explicit.includes(alias)?4:0)-distance*8;
    if(score>best){best=score;exact=isExact;}
   }
  }
  if(best)hits.push({name,best,exact});
 }
 hits.sort((a,b)=>b.best-a.best);if(!hits.length)return '';if(hits.length===1)return hits[0].name;
 if(hits[0].exact&&hits[1].exact)return '';
 return hits[0].best-hits[1].best>=15?hits[0].name:'';
}
function taCategoryKey(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/[-_]+/g,' ').replace(/\s+/g,' ').trim();}
function taCategoryValidate(rows){if(!Array.isArray(rows)||rows.length>100)throw Error('Use up to 100 categories.');const names=new Set();return rows.map(r=>{const name=String(r?.name||'').trim().toUpperCase(),key=taCategoryKey(name);if(!key||name.length>80||key==='unclassified'||names.has(key))throw Error('Enter unique category names (up to 80 characters). Unclassified is reserved.');names.add(key);return {name,keywords:Array.isArray(r.keywords)?r.keywords.filter(k=>typeof k==='string'):[]};});}
const TA_DEFECTIVE_REMARK='Equipment condition previously recorded as Defective.';
function taLegacyDefective(value){return /^defective$/i.test(String(value||'').trim());}
function taNormalizeReportStatus(value){return taLegacyDefective(value)?'Resolved':String(value??'');}
function taDefectiveRemarks(status,remarks){const text=String(remarks??'').trim();return taLegacyDefective(status)&&!text.includes(TA_DEFECTIVE_REMARK)?[text,TA_DEFECTIVE_REMARK].filter(Boolean).join('\n'):text;}
function taPendingStatus(value){return /^(pending|ongoing|monitoring|observation|for replacement|damaged)$/i.test(String(value||'').trim());}
function taDoneStatus(value){return /^(resolved|working)$/i.test(taNormalizeReportStatus(value).trim());}
function taPendingSearchMatch(x,query){const tokens=String(query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);const date=String(x.date||''),formatted=/^\d{4}-\d{2}-\d{2}$/.test(date)?date.slice(5,7)+'/'+date.slice(8,10)+'/'+date.slice(0,4):'';const haystack=[date,formatted,x.location,x.issue,x.status,x.recommendation,x.r?.name].map(v=>String(v||'').toLowerCase()).join(' ');return tokens.every(t=>haystack.includes(t));}
function taAnalyticsMonths(end,count=6){
 const [year,month]=end.split('-').map(Number);
 return Array.from({length:count},(_,i)=>{const d=new Date(Date.UTC(year,month-1-count+1+i,1));return d.toISOString().slice(0,7);});
}
function taAnalyticsNoIssue(status){return /^no\s+issues?[.!]?$/i.test(String(status||'').trim());}
function taAnalyticsMeaningful(value){return String(value??'').replace(/^[\s•●○◦▪▫·*–—-]+$/gu,'').trim();}
function taAnalyticsConfirmedNoIssue(x){return x.noIssue===true||taAnalyticsNoIssue(x.status);}
function taAnalyticsInNoIssueGroup(x){return taAnalyticsConfirmedNoIssue(x)||taAnalyticsStatusKey(x.status)==='no issue';}
const TA_ANALYTICS_STATUS_LABELS=['Resolved','For Replacement','Ongoing','Monitoring','Pending','Working','Observation','Damaged','No Issue'];
function taAnalyticsStatusKey(status){
 const key=taNormalizeReportStatus(status).trim().toLowerCase().replace(/\s+/g,' ');
 return taAnalyticsNoIssue(key)?'no issue':TA_ANALYTICS_STATUS_LABELS.some(label=>label.toLowerCase()===key)?key:'no issue';
}
function taAnalyticsStatusCounts(items){
 const labels=TA_ANALYTICS_STATUS_LABELS,map=new Map(labels.map(x=>[x.toLowerCase(),0]));
 for(const x of items){const key=taAnalyticsStatusKey(x.status);map.set(key,map.get(key)+1);}
 return labels.filter(label=>ND_STATUS_OPTIONS.includes(label)||label==='No Issue'||map.get(label.toLowerCase())>0).map(label=>({label,count:map.get(label.toLowerCase())}));
}
function taAnalyticsMonthLabel(month,short=false){const [y,m]=month.split('-').map(Number);return new Intl.DateTimeFormat('en-US',{month:short?'short':'long',...(short?{}:{year:'numeric'}),timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));}
function taAnalyticsIssueText(f,naming,type){return String(type==='TECHNICAL-REPORT'?(f.Subject||f.Issue||naming?.subject||naming?.equipmentIssue||naming?.equipment||''):(f.Issue||'')).trim();}
function taAnalyticsPeriodMatch(x,year,month){return (year==='All'||x.date?.slice(0,4)===year)&&(month==='All'||x.date?.slice(5,7)===month);}
function taAnalyticsPeriodLabel(year,month){return year==='All'?(month==='All'?'All years':reportMonthName(month)+' · All years'):(month==='All'?'All months '+year:taAnalyticsMonthLabel(year+'-'+month));}
function taWarrantyMatch(value,term){
 const q=taDailySearchNormalize(term),text=taDailySearchNormalize(value);if(!q)return false;
 const aliases={'ups':['ups','uninterruptible power supply','uninterruptible power supplies'],'ir sensor':['ir sensor','ir sensors','infrared sensor','infrared sensors','infra red sensor','infra red sensors'],'gp60':['gp60','gp 60'],'gp 60':['gp60','gp 60']};
 return (aliases[q]||[q]).some(x=>(' '+text+' ').includes(' '+x+' '));
}
function taWarrantyLegacyInstallation(value,heading=false){
 const s=taDailySearchNormalize(value);if(!s)return false;
 if(/\b(?:not installed|not install|no installation|not yet installed|installation pending|pending installation|installation required|required installation|installation failed|failed installation|failed to install|unable to install|to be installed|for installation|for future installation|recommend(?:ed)? (?:to )?install|recommend(?:ed)? installation|need(?:s|ed)? (?:to )?install|plan(?:ned)? (?:to )?install|proposed installation|scheduled installation|reinstall(?:ed|ation)?|uninstall(?:ed|ation)?|existing installation|previously installed|already installed)\b/.test(s))return false;
 return heading?/\b(?:installation|installing|installed|install)\b/.test(s):/\b(?:installed|installation|installing)\b/.test(s);
}
function taWarrantyLegacyReplacement(value,heading=false){
 const s=taDailySearchNormalize(value);if(!s)return false;
 if(/\b(?:not replaced|not replace|not yet replaced|no replacement|replacement pending|pending replacement|replacement required|required replacement|replacement needed|needs replacement|need replacement|replacement failed|failed replacement|failed to replace|unable to replace|to be replaced|for replacement|for future replacement|recommend(?:ed)? (?:to )?replace|recommend(?:ed)? replacement|need(?:s|ed)? (?:to )?replace|plan(?:ned)? (?:to )?replace|proposed replacement|scheduled replacement|previously replaced|already replaced|awaiting replacement|waiting for replacement|will (?:be replaced|replace)|request(?:ed)? (?:a )?replacement|replacement request|replacement part(?:s)?|replacement unit(?:s)? (?:needed|required))\b/.test(s))return false;
 return heading?/\b(?:replacement|replaced|replace|replacing)\b/.test(s):/\b(?:replaced|replacement (?:completed|done|performed|successful)|completed (?:the )?replacement)\b/.test(s);
}
function taWarrantyDays(expiry,today=localDate()){
 return Math.round((Date.parse(expiry+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
}
function taWarrantyHealth(row,today=localDate()){
 const days=taWarrantyDays(row.expiry,today),state=days<0?'expired':days<=30?'soon':'active';
 const duration=row.start?taWarrantyDays(row.expiry,row.start):null;
 const progress=duration>0?Math.max(0,Math.min(100,days/duration*100)):duration===0?(days<0?0:100):null;
 return {days,state,progress};
}
