'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('public/js/workspace/warranty-v573.js','utf8');new vm.Script(source);
const start=source.indexOf('function taWarrantyCompactCard('),end=source.indexOf('const TA_WARRANTY_PREVIEW_LIMIT',start);
const element=(tag,text,cls)=>({tag,text,cls,children:[],dataset:{},attrs:{},classList:{add(){}},append(...els){this.children.push(...els)},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]}});
const c=vm.createContext({element,taWarrantyRemainingLabel:()=>null,taAnalyticsSvg:()=>element('svg'),taWarrantyEquipmentIcon:()=>element('icon')});vm.runInContext(source.slice(start,end),c);
for(const status of ['Operational','Under troubleshooting','No linked incident','Checking equipment condition…']){
 const card=element('article'),line=element('span',status),more=element('button','Equipment details'),menu=element('button'),mark=element('span');let toggled=false;
 const {toggle,wrapper}=c.taWarrantyCompactCard(card,{id:'x',equipment:'GP60',location:'T2 ENTRY'},mark,menu,line,more,false,v=>toggled=v);
 const identity=card.children[0].children[1],location=identity.children[1],condition=identity.children[2];
 assert.equal(location.cls,'ta-wc-card-location');assert.equal(condition.cls,'ta-wc-card-condition');assert.equal(condition.children[1],line);assert(wrapper.inert);assert.equal(wrapper.children[0].children[0].children[0],more);
 toggle.onclick();assert(toggled&&!wrapper.inert);assert.equal(identity.children[2],condition);
}
console.log('PASS: equipment condition is below location, visible when collapsed; existing details and condition values retained.');
