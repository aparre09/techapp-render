'use strict';
/* Extracted verbatim from TechApp v5.71. */
function upParseLines(lines){
 const values={},found=new Set(),duplicates=new Set(),locationValues=[];let active='';
 const labels=[['date',/^(?:date\s+of\s+service|report\s+date|date)\s*(?:[:：=–—-]\s*|$)(.*)$/i],['daily',/^daily tasks?(?:\s*[:：]\s*(.*)|\s*)$/i],['location',/^(?:site\s+location(?:\s+name)?|location(?:\s+name|\s+of\s+(?:service|incident))?)(?:\s*[:：=–—-]\s*(.*)|\s*)$/i],['subject',/^subject\s*[:：]\s*(.*)$/i],['mode',/^mode\s*[:：]\s*(.*)$/i],['issue',/^issue(?:\/s|s)?(?:\s*[:：]\s*(.*)|\s*)$/i],['causes',/^causes?(?:\s*[:：]\s*(.*)|\s*)$/i],['action',/^action taken(?:\s*[:：]\s*(.*)|\s*)$/i],['status',/^status(?:\s*[:：]\s*(.*)|\s*)$/i],['remarks',/^remarks?(?:\s*[:：]\s*(.*)|\s*)$/i],['recommendation',/^recommendations?(?:\s*[:：]\s*(.*)|\s*)$/i],['company',/^company\s*[:：]\s*(.*)$/i],['branch',/^branch\s*[:：]\s*(.*)$/i]];
 for(const raw of lines){const line=String(raw).trim();if(!line)continue;if(/^(?:prepared\s+by|noted\s+by|approved\s+by|signature)(?:\s*[:：]|\s*$)/i.test(line))break;
 if(/^(?:BARRIER OPERATION REPORT|TECHNICAL REPORT|DAILY REPORT|please see the attached pictures|attached pictures|before|after)$/i.test(line)||/^(?:equipment|report type|page|reference)\s*[:：]/i.test(line)){active='';continue;}
 let matched=false;for(const [key,re] of labels){const m=line.match(re);if(!m)continue;matched=true;if(key==='location'&&m[1]?.trim())locationValues.push(m[1].trim());if(found.has(key)){if(key==='location'&&m[1]&&upLocationTokens(values[key]).sort().join(' ')===upLocationTokens(m[1]).sort().join(' ')){active='';break;}duplicates.add(key);active='';break;}found.add(key);values[key]=(m[1]||'').trim();active=key;break;}if(matched)continue;
 if(active){if(['date','location','subject','status','company','branch','mode'].includes(active)&&values[active]){active='';continue;}values[active]+=(values[active]?'\n':'')+line;}
 }
 // PDF text extraction may split labels and values or omit the colon.
 const serviceDates=[];
 for(let i=0;i<lines.length;i++){
  const line=String(lines[i]).normalize('NFKC').trim();
  const m=line.match(/^date\s+of\s+service\b\s*[:：=–—-]?\s*(.*)$/i);
  if(!m)continue;
  const raw=m[1].trim()||String(lines[i+1]||'').trim();
  const date=upNormalizeServiceDate(raw);
  if(date)serviceDates.push(date);
 }
 const distinct=[...new Set(serviceDates)];
 if(distinct.length===1){values.date=distinct[0];found.add('date');duplicates.delete('date');}
 else if(distinct.length>1){duplicates.add('date');}
 else if(values.date){const normalized=upNormalizeServiceDate(values.date);if(normalized)values.date=normalized;}
 // PDF text layers sometimes omit punctuation or split a label across lines.
 const pdfLocations=[];
 for(let i=0;i<lines.length;i++){
  const line=String(lines[i]).normalize('NFKC').trim();
  const match=line.match(/^(?:site\s+location(?:\s+name)?|location(?:\s+name|\s+of\s+(?:service|incident))?)\b\s*[:：=–—-]?\s*(.*)$/i);
  if(!match)continue;
  const candidate=(match[1].trim()||String(lines[i+1]||'').trim()).split(/\s+(?=(?:subject|date of service|issue|action taken|status|remarks|recommendation|company|branch)\s*[:：])/i)[0].trim();
  if(candidate&&!labels.some(([,re])=>re.test(candidate)))pdfLocations.push(candidate);
 }
 const distinctLocations=[...new Map(pdfLocations.map(v=>[upLocationKey(upLocationTokens(v)),v])).values()];
 if(distinctLocations.length===1){values.location=distinctLocations[0];found.add('location');duplicates.delete('location');}
 else if(distinctLocations.length>1){duplicates.add('location');locationValues.push(...distinctLocations);}
 if(values.location)locationValues.unshift(values.location);
 for(const key of duplicates){delete values[key];found.delete(key);}
 return {values,found:[...found],duplicates:[...duplicates],locationValues:[...new Set(locationValues)]};
}
function upCompactDate(name){const matches=[...String(name).matchAll(/(?:^|[-_ ])(\d{4})(\d{2})(\d{2})(?=[_. -]|$)/g)].map(m=>m[1]+'-'+m[2]+'-'+m[3]).filter(validDate);return new Set(matches).size===1?matches[0]:'';}
function upMode(value){const v=String(value||'').trim().toUpperCase();return v==='INSTALLATION'?'INSTALLATION':['TROUBLESHOOT','TROUBLESHOOTING','DAMAGED'].includes(v)?'DAMAGED':'';}
function upLocationTokens(value){
 return String(value||'').normalize('NFKC').toUpperCase()
 .replace(/\b(?:TERMINAL+|TERM|T)[\s._#-]*(?:NO\.?\s*)?(\d+)\b/g,' T$1 ')
 .replace(/\b(?:CAR[\s._-]*PARK(?:ING)?|PARKING|CARPARK)\b/g,' CARPARK ')
 .replace(/\bAUTO[\s._-]*PAY\b/g,' AUTOPAY ')
 .replace(/\b(?:EMPLOYEES?|EMP|STAFF|PERSONNEL)\b/g,'EMPLOYEE')
 .replace(/\b(?:RENT[\s._-]*(?:A[\s._-]*)?CAR|RENTAL[\s._-]*CAR|RAC)\b/g,' RENT A CAR ')
 .replace(/\b(?:ENTRANCE|ENTRY|ENTR|INBOUND)\b/g,'ENTRY')
 .replace(/\bOUTBOUND\b/g,'EXIT')
 .replace(/\b(?:NUMBER|NO)\.?\s*(?=\d)/g,' ')
 .replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/).filter(Boolean).filter(t=>!['LOCATION','LOC','AT','IN','THE','OF','NEAR','AREA','SIDE'].includes(t));
}
function upLocationPhrase(a,b){return a.length>0&&b.length>=a.length&&b.some((_,i)=>a.every((t,j)=>b[i+j]===t));}
function upLocationOptions(registered){return [...new Set(registered.filter(Boolean))].map(value=>({value,words:upLocationTokens(value)})).filter(x=>x.words.length);}
function upLocationKey(words){return [...words].sort().join(' ');}
function upLocationResult(items){
 // Equivalent registered aliases identify the same location; retain the first registered spelling.
 const unique=[...new Map(items.map(x=>[upLocationKey(x.words),x])).values()];
 return {value:unique.length===1?items[0].value:'',matches:unique.length===1?[items[0].value]:unique.map(x=>x.value)};
}
function upLocationCompatible(words,other){
 const tokens=(a,re)=>a.filter(t=>re.test(t));
 const conflict=(a,b)=>a.length&&b.length&&!a.some(t=>b.includes(t));
 const facility=/^(CARPARK|TAXI|EMPLOYEE|MOTOR|AUTOPAY|CASHIER|RENT)$/;
 return !conflict(tokens(words,/^T\d+$/),tokens(other,/^T\d+$/))&&!conflict(tokens(words,/^\d+$/),tokens(other,/^\d+$/))&&!conflict(tokens(words,/^(ENTRY|EXIT)$/),tokens(other,/^(ENTRY|EXIT)$/))&&!conflict(tokens(words,facility),tokens(other,facility));
}
function upLocationMention(candidate,words){
 if(upLocationPhrase(candidate,words))return candidate.length*10+2;
 // Word order can differ, but all identifying tokens must occur in a short local window.
 if(candidate.length<2)return 0;
 const size=candidate.length+2;
 for(let i=0;i<words.length;i++){const window=words.slice(i,i+size);if(candidate.every(t=>window.includes(t)))return candidate.length*10;}
 return 0;
}
function upMatchLocation(raw,registered,allowPartial=true){
 const words=upLocationTokens(raw),options=upLocationOptions(registered);
 if(!words.length)return {value:'',matches:[]};
 const literal=options.filter(x=>String(x.value).trim().toUpperCase()===String(raw).trim().toUpperCase());if(literal.length)return upLocationResult(literal);
 const exact=options.filter(x=>x.words.join(' ')===words.join(' '));if(exact.length)return upLocationResult(exact);
 const reordered=options.filter(x=>upLocationKey(x.words)===upLocationKey(words));if(reordered.length)return upLocationResult(reordered);
 const compatible=options.filter(x=>!allowPartial||upLocationCompatible(words,x.words));
 const full=compatible.filter(x=>upLocationMention(x.words,words)>0);
 const best=full.filter(x=>!full.some(y=>y!==x&&y.words.length>x.words.length&&x.words.every(t=>y.words.includes(t))));
 if(best.length)return upLocationResult(best);
 if(!allowPartial)return {value:'',matches:[]};
 const generic=new Set(['PARKING','CAR','PARK','TERMINAL','GATE','LANE','ZONE','LEVEL','FLOOR']);
 const significant=words.filter(t=>!generic.has(t)&&!/^(?:T)?\d+$/.test(t));
 const identifiers=words.filter(t=>/^(?:T)?\d+$/.test(t));
 const partial=compatible.filter(x=>(significant.length||identifiers.length)&&significant.every(t=>x.words.includes(t))&&identifiers.every(t=>x.words.includes(t)));
 if(!partial.length)return {value:'',matches:[]};
 const score=x=>words.filter(t=>x.words.includes(t)).reduce((n,t)=>n+(/^T\d+$/.test(t)?8:/^\d+$/.test(t)?6:/^(ENTRY|EXIT)$/.test(t)?5:generic.has(t)?1:3),0);
 const top=Math.max(...partial.map(score));return upLocationResult(partial.filter(x=>score(x)===top));
}
function upLocationResolution(raw,locations,context=[]){
 const initial=upMatchLocation(raw,locations);
 if(initial.value)return initial;
 const rawWords=upLocationTokens(raw);
 const pool=initial.matches.length?initial.matches:locations.filter(v=>upLocationCompatible(rawWords,upLocationTokens(v)));
 // Prefer subject/filename evidence, then other report fields. Do not guess when a field mentions several distinct places.
 for(const value of context.filter(Boolean)){
  const all=upMatchLocation(value,locations,false);
  const hits=all.matches.filter(v=>pool.includes(v));
  if(hits.length===1&&all.matches.length===1)return {value:hits[0],matches:hits};
 }
 return initial;
}
function upSiteMatchKey(value){
 return String(value||'').normalize('NFKC').toUpperCase().replace(/\bINTERNATION\b/g,'INTERNATIONAL').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

function upNormalizeServiceDate(raw){
 const v=String(raw||'').normalize('NFKC').trim().replace(/\s+/g,' ');
 let y,m,d,a;
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
 if(a=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)){[,y,m,d]=a;}
 else if(a=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)){[,m,d,y]=a;if(+m>12&&+d<=12)[m,d]=[d,m];}
 else if(a=v.match(/^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i)){m=months.indexOf(a[1].slice(0,3).toLowerCase())+1;d=a[2];y=a[3];}
 else if(a=v.match(/^(\d{1,2})\s+([a-z]+)\.?,?\s+(\d{4})$/i)){d=a[1];m=months.indexOf(a[2].slice(0,3).toLowerCase())+1;y=a[3];}
 else return '';
 const dt=new Date(Date.UTC(+y,+m-1,+d));
 if(dt.getUTCFullYear()!==+y||dt.getUTCMonth()!==+m-1||dt.getUTCDate()!==+d)return '';
 return String(m).padStart(2,'0')+'/'+String(d).padStart(2,'0')+'/'+y;
}


/* Infer report mode from labeled report text, never from the filename alone. */
function upDetectMode(values={},stored='',duplicates=[]){
 const explicit=upMode(stored)||(!duplicates.includes('mode')?upMode(values.mode):'');
 if(explicit)return {mode:explicit,basis:'Mode recorded in the uploaded document.'};
 if(duplicates.includes('mode'))return {mode:'',basis:'Conflicting mode fields. Select the correct mode manually.'};
 const clauses=value=>String(value||'').normalize('NFKC').toLowerCase().split(/[\n;.!?]+/).map(x=>x.trim()).filter(Boolean);
 const planned=/\b(?:not yet|not been|not installed|not replaced|never|unable to|failed to|could not|cannot|did not|was not|were not|is not|are not|pending|awaiting|scheduled|planned|proposed|recommend(?:ed|ation)?|request(?:ed)?|required|requires?|need(?:s|ed)? to|to be|will|shall|should|would|must|for (?:installation|replacement))\b/i;
 const completed=/\b(?:installed|replaced|commissioned|installation (?:was |is |has been )?(?:completed|successful)|replacement (?:was |is |has been )?(?:completed|successful)|completed (?:the )?(?:installation|replacement)|newly installed)\b/i;
 const diagnostic=/\b(?:troubleshoot(?:ing|ed)?|diagnos(?:ed|is|tic)|investigat(?:ed|ion)|repaired|rectified|restored|reset|rebooted|resolved|adjusted|cleaned|reconnected|loose|faulty|defective|malfunction(?:ing)?|damaged|failure|failed|offline|unresponsive|not (?:responding|working|printing|scanning|detecting|operating|functioning)|no (?:power|response|connection)|intermittent|error|jammed|stuck)\b/i;
 const replacementPlanned=/\b(?:install(?:ation|ed|ing)?|replac(?:e|ement|ed|ing)|commission(?:ing|ed)?)\b/i;
 const fields=['action','remarks','subject','causes','recommendation'];
 const safe=key=>duplicates.includes(key)?[]:clauses(values[key]);
 for(const key of ['action','remarks']){
  if(safe(key).some(x=>completed.test(x)&&!planned.test(x)))return {mode:'INSTALLATION',basis:(key==='action'?'Action Taken':'Remarks')+': completed installation or replacement detected.'};
 }
 if(safe('subject').some(x=>completed.test(x)&&!planned.test(x)))return {mode:'INSTALLATION',basis:'Subject describes a completed installation or replacement.'};
 for(const key of ['action','causes','subject','remarks']){
  if(safe(key).some(x=>diagnostic.test(x)||planned.test(x)&&replacementPlanned.test(x)))return {mode:'DAMAGED',basis:({action:'Action Taken',causes:'Causes',subject:'Subject',remarks:'Remarks'})[key]+': troubleshooting or incomplete replacement detected.'};
 }
 if(safe('recommendation').some(x=>replacementPlanned.test(x))&&safe('causes').some(x=>!/^[-–—\s]*$|^(?:n\/?a|none|nil|not applicable|unknown)$/i.test(x)))return {mode:'DAMAGED',basis:'Causes and replacement recommendation detected; no completed installation found.'};
 if(safe('subject').some(x=>/\b(?:installation|commissioning|replacement)\b/i.test(x)&&!planned.test(x))&&safe('action').some(x=>/\b(?:tested|configured|verified|activated|operational)\b/i.test(x)&&!planned.test(x)))return {mode:'INSTALLATION',basis:'Installation subject and completed verification action detected.'};
 return {mode:'',basis:fields.some(k=>safe(k).length)?'Mode could not be confidently determined. Select it manually.':'No readable report details for mode detection. Select it manually.'};
}
