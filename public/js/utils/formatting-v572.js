'use strict';
/* Extracted verbatim from TechApp v5.71. */
function formatSize(n){return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';}
function browserPath(parent,name){if(typeof name!=='string'||!name||name==='.'||name==='..'||/[\/\\\0]/.test(name))throw new TypeError('Invalid library entry name');return parent?parent+'/'+name:name;}
function taDailySearchNormalize(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
function taDailySearchMatches(query,value){return taReportSearchMatches(query,taDailySearchNormalize(value));}
function taReportSearchMatches(query,text){if(!query)return true;return query.includes(' ')||/\d/.test(query)?(' '+text+' ').includes(' '+query+' '):text.includes(query);}
function filenameReportDate(name){
 const m=String(name||'').match(/^(?:TR[-_])?(\d{4}-\d{2}-\d{2})(?=[_. -]|$)/i)||String(name||'').match(/(?:^|[_ ])(\d{4}-\d{2}-\d{2})(?=[_. -]|$)/);
 return m&&validDate(m[1])?m[1]:'';
}
function reportMonthName(m){return new Date(2000,Number(m)-1,1).toLocaleString('en-US',{month:'long'});}
function relativeUpdated(value,now=Date.now()){
 const stamp=Number(value);if(!Number.isFinite(stamp)||stamp<=0)return 'Unknown';
 const seconds=Math.max(0,Math.floor((now-stamp)/1000));
 if(seconds<60)return 'Just now';
 const minutes=Math.floor(seconds/60);if(minutes<60)return minutes+' min'+(minutes===1?'':'s')+' ago';
 const hours=Math.floor(minutes/60);if(hours<24)return hours+' hour'+(hours===1?'':'s')+' ago';
 const days=Math.floor(hours/24);if(days<30)return days+' day'+(days===1?'':'s')+' ago';
 const months=Math.floor(days/30);if(months<12)return months+' month'+(months===1?'':'s')+' ago';
 const years=Math.floor(days/365);if(years<1)return '11 months ago';return years+' year'+(years===1?'':'s')+' ago';
}
function serviceDateISO(raw){
 const original=String(raw||'').trim();const v=typeof upNormalizeServiceDate==='function'?(upNormalizeServiceDate(original)||original):original;let y,m,d;let a=v.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
 if(a){[,y,m,d]=a;}else{a=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);if(!a)return '';[,m,d,y]=a;if(+m>12&&+d<=12)[m,d]=[d,m];}
 y=Number(y);m=Number(m);d=Number(d);if(y<1000||y>9999||m<1||m>12||d<1||d>31)return '';
 const check=new Date(Date.UTC(y,m-1,d));if(check.getUTCFullYear()!==y||check.getUTCMonth()!==m-1||check.getUTCDate()!==d)return '';
 return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function pdfWordEscape(v){return String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function esEscape(value){return String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function esValidImage(v){return typeof v==='string'&&v.length<=400000&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)?v:'';}
function gmailHistoryMatches(value,history){const parts=value.split(','),q=parts.pop().trim().toLowerCase(),used=new Set(parts.map(x=>x.trim().toLowerCase()));return history.filter(v=>!used.has(v.toLowerCase())&&v.toLowerCase().includes(q)).sort((a,b)=>Number(!a.toLowerCase().startsWith(q))-Number(!b.toLowerCase().startsWith(q))).slice(0,8);}
function gmailHistoryInsert(value,address){const parts=value.split(',');parts.pop();return [...parts.map(x=>x.trim()).filter(Boolean),address].join(', ');}
function gaSize(n){return n>=1048576?(n/1048576).toFixed(2)+' MB':Math.ceil(n/1024)+' KB';}
function wmNameDate(r){const m=r.name.match(/^(?:TR[-_])?(\d{4}-\d{2}-\d{2})(?=[_. -]|$)/i);return m&&validDate(m[1])?m[1]:'';}
function wmRangeName(name,base){const n=String(name||'').toLowerCase(),b=base.toLowerCase();return n===b+'.xlsx'||(n.startsWith(b+'_copy-')&&/^\d+\.xlsx$/.test(n.slice(b.length+6)));}
