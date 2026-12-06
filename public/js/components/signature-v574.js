'use strict';
/* TechApp: report feature declarations, preserved verbatim. State initialization remains in core. */
function sigShow(){const p=$('sigPreview');if(p.src&&p.getAttribute('src'))URL.revokeObjectURL(p.src);p.removeAttribute('src');p.hidden=!sigCurrent;$('sigEmpty').hidden=!!sigCurrent;if(sigCurrent)p.src=URL.createObjectURL(sigCurrent.blob);$('sigInclude').disabled=sigBusy||!sigCurrent;$('sigRemember').disabled=sigBusy||!sigCurrent;$('sigRemove').disabled=sigBusy||!sigCurrent;$('sigFile').disabled=sigBusy;$('sigDraw').disabled=sigBusy;}

function sigMsg(s){$('sigError').textContent=s;if(s)$('nrMobileSigToggle').setAttribute('aria-expanded','true');}

async function sigImage(file){if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>10*1024*1024)throw Error('Choose a PNG, JPG or WebP image under 10 MB.');const u=URL.createObjectURL(file);try{const img=new Image();img.src=u;await img.decode();if(img.naturalWidth*img.naturalHeight>50000000)throw Error('Image is too large.');const scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(!blob)throw Error('Could not read signature.');return {blob,width:c.width,height:c.height};}finally{URL.revokeObjectURL(u);}}

async function sigPersist(){if(!root)throw Error('Browser library is unavailable.');if($('sigRemember').checked&&sigCurrent){const h=await root.getFileHandle(SIG_FILE,{create:true}),w=await h.createWritable();try{await w.write(sigCurrent.blob);await w.close();}catch(e){await w.abort().catch(()=>{});throw e;}}else{try{await root.removeEntry(SIG_FILE);}catch(e){if(e.name!=='NotFoundError')throw e;}}}

async function sigLoad(){const token=++sigLoadToken;sigBusy=true;sigCurrent=null;$('sigFile').value='';$('sigRemember').checked=$('sigInclude').checked=false;sigMsg('');sigShow();try{const f=await (await root.getFileHandle(SIG_FILE)).getFile(),image=await sigImage(f);if(token!==sigLoadToken)return;sigCurrent=image;$('sigRemember').checked=$('sigInclude').checked=true;}catch(e){if(token===sigLoadToken&&e.name!=='NotFoundError')sigMsg('Could not load remembered signature: '+e.message);}finally{if(token===sigLoadToken){sigBusy=false;sigShow();}}}

function sigDrawStroke(stroke){const pts=stroke.points;if(!pts.length)return;sigCtx.strokeStyle=sigCtx.fillStyle=stroke.ink;sigCtx.lineWidth=stroke.width;sigCtx.lineCap=sigCtx.lineJoin='round';sigCtx.beginPath();if(pts.length===1){sigCtx.arc(pts[0].x,pts[0].y,stroke.width/2,0,Math.PI*2);sigCtx.fill();return;}sigCtx.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)sigCtx.lineTo(pts[i].x,pts[i].y);sigCtx.stroke();}

function sigPadRender(){sigCtx.clearRect(0,0,sigPad.width,sigPad.height);for(const stroke of sigStrokes)sigDrawStroke(stroke);$('sigUndo').disabled=sigMaking||sigPointer!==null||!sigStrokes.length;$('sigClear').disabled=sigMaking||sigPointer!==null||!sigStrokes.length;$('sigUse').disabled=sigMaking||sigPointer!==null||!sigStrokes.length;}

function sigPadPoint(e){const r=sigPad.getBoundingClientRect();return {x:Math.max(0,Math.min(sigPad.width,(e.clientX-r.left)*sigPad.width/r.width)),y:Math.max(0,Math.min(sigPad.height,(e.clientY-r.top)*sigPad.height/r.height))};}

function sigPadEnd(e){if(sigPointer!==e.pointerId)return;if(e.type==='pointerup')sigStrokes[sigStrokes.length-1].points.push(sigPadPoint(e));sigPointer=null;sigPadRender();}

function sigMakerClose(){if(!sigMaking)$('sigMaker').close();}

async function sigPadImage(){const w=sigPad.width,h=sigPad.height,data=sigCtx.getImageData(0,0,w,h).data;let l=w,t=h,r=-1,b=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}if(r<l)throw Error('Draw your signature first.');const pad=12;l=Math.max(0,l-pad);t=Math.max(0,t-pad);r=Math.min(w-1,r+pad);b=Math.min(h-1,b+pad);const c=document.createElement('canvas');c.width=r-l+1;c.height=b-t+1;c.getContext('2d').drawImage(sigPad,l,t,c.width,c.height,0,0,c.width,c.height);const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)throw Error('Could not create signature.');return {blob,width:c.width,height:c.height};}
