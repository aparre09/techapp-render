async function geminiRequest(body,provider='gemini'){
 assertCloud();if(!signedIn||legacyConflict)throw Error('Reconnect Google before generating suggestions.');
 if(!dbSession||dbExpiry-Date.now()<30000)await openDatabase();
 const owner=account,access=token,rootId=folder;
 const endpoint=DATABASE_ENDPOINT.replace(/techapp-library$/,provider==='groq'?'techapp-groq':'techapp-suggestions');
 const call=async()=>{const r=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',headers:{Authorization:'Bearer '+dbSession,apikey:DATABASE_PUBLIC_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(100000)});let data;try{data=await r.json();}catch{data={};}if(!r.ok){const e=Error(data.error||'AI request unavailable.');e.status=r.status;throw e;}return data;};
 let result;try{result=await call();}catch(e){if(e.name==='TimeoutError'||e.name==='AbortError')throw Error((provider==='groq'?'Groq':'Gemini')+' request timed out. Try again or choose the other provider.');if(e.status!==401)throw e;if(owner!==account||access!==token||rootId!==folder)throw Error('Google account changed.');await openDatabase();result=await call();}
 if(owner!==account||access!==token||rootId!==folder)throw Error('Google account changed.');
 return result;
}
window.techMatchUploadLocation=async (location,candidates)=>{
 if(typeof location!=='string'||!location.trim()||location.length>200||!Array.isArray(candidates)||!candidates.length||candidates.length>25||candidates.some(v=>typeof v!=='string'||!v.trim()||v.length>80))throw Error('Invalid location input.');
 const result=await geminiRequest({action:'match-location',issue:location,candidates},'gemini');
 if(result.source!=='Gemini'||typeof result.location!=='string'||(result.location&&!candidates.includes(result.location)))throw Error('Invalid AI location match.');
 return result.location;
};
window.techGeneratePresetSuggestions=async (issue,provider='gemini')=>{const result=await geminiRequest({action:'generate',issue},provider);if(result.source!==(provider==='groq'?'Groq':'Gemini')||!['action','remarks','recommendation'].every(k=>typeof result[k]==='string'&&result[k].trim()))throw Error('Invalid AI response.');return result;};
window.techCorrectGrammar=async (value,provider='groq')=>{
 if(!['gemini','groq'].includes(provider)||typeof value!=='string'||!value.trim()||value.trim().length>1000)throw Error('Enter 1–1,000 characters to check grammar.');
 const result=await geminiRequest({action:'grammar',issue:value.trim()},provider);
 if(result.source!==(provider==='groq'?'Groq':'Gemini')||typeof result.corrected!=='string'||!result.corrected.trim()||result.corrected.length>2000)throw Error('Invalid grammar correction.');
 return result.corrected.trim();
};
window.techGenerateTechnicalSubject=async (context,provider='gemini')=>{
 if(!['gemini','groq'].includes(provider)||typeof context!=='string'||!context.trim()||context.length>1000)throw Error('Enter valid technical report details.');
 const result=await geminiRequest({action:'technical-subject',issue:context},provider);
 if(result.source!==(provider==='groq'?'Groq':'Gemini')||typeof result.subject!=='string'||!result.subject.trim()||result.subject.length>120||/[\r\n]/.test(result.subject))throw Error('Invalid technical subject response.');
 return result.subject.trim();
};
window.techGeminiKey=async(action,apiKey,provider='gemini')=>{if(!['key-status','key-save','key-remove'].includes(action))throw Error('Unsupported key action.');const data=await geminiRequest({action,...(action==='key-save'?{apiKey}:{})},provider);if(typeof data.configured!=='boolean'||typeof data.personal!=='boolean')throw Error('Key setup response could not be verified.');return data;};
window.techAIUsage=async()=>{const d=await geminiRequest({action:'usage'});const keys=['limit','used','remaining','gemini','groq','unclassified'];if(!d||!keys.every(k=>Number.isSafeInteger(d[k])&&d[k]>=0)||d.limit<=0||d.used+d.remaining!==d.limit||d.gemini+d.groq+d.unclassified!==d.used||typeof d.reset_at!=='string'||!Number.isFinite(Date.parse(d.reset_at)))throw Error('AI usage response could not be verified.');return d;};