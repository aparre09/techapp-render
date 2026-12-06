(function(){
const selector="[data-page=\"new-report\"] textarea, #wordEditor textarea, #ndPresetDialog textarea, #importPanel #queue textarea[data-upload-key]", seen=new WeakSet(), widths=new WeakMap(), pending=new Set();
const descriptor=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');
let frame=0;
function fit(el){
 if(!el.isConnected||!el.getClientRects().length||!el.clientWidth)return;
 const c=getComputedStyle(el), n=k=>parseFloat(c[k])||0;
 const border=n('borderTopWidth')+n('borderBottomWidth');
 const min=Math.ceil((n('lineHeight')||n('fontSize')*1.2)+n('paddingTop')+n('paddingBottom')+border);
 el.style.height='0px';
 el.style.height=(el.value.length?Math.max(min,Math.ceil(el.scrollHeight+border)):min)+'px';
}
function queue(el){pending.add(el);if(!frame)frame=requestAnimationFrame(()=>{frame=0;const batch=[...pending];pending.clear();batch.forEach(fit);});}
const ro=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{for(const e of entries){const el=e.target,w=el.clientWidth;if(widths.get(el)!==w){widths.set(el,w);if(w)queue(el);}}}):null;
function setup(el){
 if(seen.has(el)){if(ro)ro.observe(el);queue(el);return;}
 seen.add(el);el.rows=1;
 el.addEventListener('input',()=>queue(el));el.addEventListener('change',()=>queue(el));
 if(descriptor&&descriptor.get&&descriptor.set&&!Object.prototype.hasOwnProperty.call(el,'value'))Object.defineProperty(el,'value',{configurable:true,enumerable:descriptor.enumerable,get(){return descriptor.get.call(this);},set(v){descriptor.set.call(this,v);queue(this);}});
 if(ro)ro.observe(el);queue(el);
}
function scan(root){if(root.nodeType===1&&root.matches(selector))setup(root);if(root.querySelectorAll)root.querySelectorAll(selector).forEach(setup);}
scan(document);
new MutationObserver(records=>{for(const r of records){if(r.type==='childList'){r.addedNodes.forEach(scan);if(ro)r.removedNodes.forEach(node=>{if(node.nodeType!==1)return;for(const el of (node.matches('textarea')?[node]:node.querySelectorAll('textarea')))if(!el.isConnected){ro.unobserve(el);widths.delete(el);}});}else scan(r.target);}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open']});
document.addEventListener('reset',()=>requestAnimationFrame(()=>scan(document)),true);
window.addEventListener('resize',()=>scan(document),{passive:true});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>scan(document));
})();