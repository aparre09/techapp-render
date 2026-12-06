'use strict';
/* Extracted verbatim from TechApp v5.71. */
function upParseLines(lines){
 const values={},found=new Set(),duplicates=new Set(),locationValues=[];let active='';
 const labels=[['date',/^(?:date of service|report date|date)\s*[:：]\s*(.*)$/i],['daily',/^daily tasks?(?:\s*[:：]\s*(.*)|\s*)$/i],['location',/^(?:site\s+location(?:\s+name)?|location(?:\s+name|\s+of\s+(?:service|incident))?)(?:\s*[:：=–—-]\s*(.*)|\s*)$/i],['subject',/^subject\s*[:：]\s*(.*)$/i],['mode',/^mode\s*[:：]\s*(.*)$/i],['issue',/^issue(?:\/s|s)?(?:\s*[:：]\s*(.*)|\s*)$/i],['causes',/^causes?(?:\s*[:：]\s*(.*)|\s*)$/i],['action',/^action taken(?:\s*[:：]\s*(.*)|\s*)$/i],['status',/^status(?:\s*[:：]\s*(.*)|\s*)$/i],['remarks',/^remarks?(?:\s*[:：]\s*(.*)|\s*)$/i],['recommendation',/^recommendations?(?:\s*[:：]\s*(.*)|\s*)$/i],['company',/^company\s*[:：]\s*(.*)$/i],['branch',/^branch\s*[:：]\s*(.*)$/i]];
 for(const raw of lines){const line=String(raw).trim();if(!line)continue;if(/^(?:prepared\s+by|noted\s+by|approved\s+by|signature)(?:\s*[:：]|\s*$)/i.test(line))break;
 if(/^(?:BARRIER OPERATION REPORT|TECHNICAL REPORT|DAILY REPORT|please see the attached pictures|attached pictures|before|after)$/i.test(line)||/^(?:equipment|report type|page|reference)\s*[:：]/i.test(line)){active='';continue;}
 let matched=false;for(const [key,re] of labels){const m=line.match(re);if(!m)continue;matched=true;if(key==='location'&&m[1]?.trim())locationValues.push(m[1].trim());if(found.has(key)){if(key==='location'&&m[1]&&upLocationTokens(values[key]).sort().join(' ')===upLocationTokens(m[1]).sort().join(' ')){active='';break;}duplicates.add(key);active='';break;}found.add(key);values[key]=(m[1]||'').trim();active=key;break;}if(matched)continue;
 if(active){if(['date','location','subject','status','company','branch','mode'].includes(active)&&values[active]){active='';continue;}values[active]+=(values[active]?'\n':'')+line;}
 }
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
