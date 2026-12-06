
{
 for(const [id,label] of Object.entries({ndReportGemini:'Gemini AI',ndReportGroq:'Groq AI',nrSubjectGemini:'Gemini AI',nrSubjectGroq:'Groq AI'})){
  const b=document.getElementById(id);if(b){b.setAttribute('aria-label',b.textContent.trim());b.textContent=label;}
 }
}
