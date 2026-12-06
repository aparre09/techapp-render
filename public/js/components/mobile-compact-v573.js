
(function(){
 const phone=/(Android|iPhone|iPod|iPad)/i.test(navigator.userAgent)||navigator.userAgentData?.mobile===true||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const app=matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||/^android-app:\/\/com\.techapp\.launcher(?:\/|$)/i.test(document.referrer);
 if(phone&&app){
  document.documentElement.classList.add('ta-mobile-installed');
  const back=document.getElementById('reportBack');
  back.title='Back';back.setAttribute('aria-label','Back');
  document.getElementById('reportCloseBottom').before(back);
  back.innerHTML='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7M5 12h14"/></svg><span>Back</span>';
 }
})();
function taMobileWritingInside(input,button,wrap){
 if(!input.closest('[data-page="new-report"],#wordEditor'))return;
 const field=document.createElement('div');
 field.className='ta-mobile-writing-box';
 input.before(field);field.append(input,button);
 const text=button.querySelector('span');if(text)text.textContent='Fix';
 // Keep the same button, event handlers, input identity, labels and AI confirmation flow.
}
