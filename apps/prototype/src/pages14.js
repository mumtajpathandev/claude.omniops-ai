'use strict';
/* Licences, and Renew or replace (MASTER-PRD FUT-009; LIC-001 onward in docs/prd/_fragment-licences.md). All figures are illustrative SAMPLE data.
   Advisory only (SCP-001): OmniOps never renews, cancels or buys anything. No invented vendors, market prices, benchmarks or savings percentages (PRN-011):
   every number is from a sample record, from the editable sample rate card, or typed in by the person. Estimates are never added to realized savings (PRN-013).
   Shared lists: D.costRecs (kind 'licence' or 'decision', see pages7.js), D.initiatives (pages4.js), D.serviceRequests (kinds 'renewal', 'poc', 'build'; read by the operator console and commercial screens). */
const LIC14_TENANT={id:'t-acme-demo',name:'SAMPLE - Acme Demo'};
const LIC14_CAT={observability:'Observability',incident:'Incident response',cicd:'Build and delivery',scanning:'Code and dependency scanning',identity:'Identity',secrets:'Secrets',docs:'Documentation',status:'Status page',flags:'Feature flags',registry:'Artifact storage',omniops:'OmniOps'};
const LIC14_KIND={subscription:'Subscription',perpetual:'Perpetual, yearly support',usage:'Usage based'};
const LIC14_T={licence:'Renew a licence',cloud:'Switch cloud provider',ai:'Buy vs build AI',tool:'Replace a tool'};
const LIC14_TDESC={licence:'Pick a licence from the register and compare renewing it, replacing it, or building the capability.',cloud:'Compare staying on your cloud provider with moving to another one, using your own figures.',ai:'Compare using an external AI product with building one inside your organisation.',tool:'Compare keeping any tool, not on the register, with replacing or building it.'};
const LIC14_RSTATE={new:['info','New, waiting for OmniOps sales'],review:['info','In review'],quoted:['warn','Quote sent'],agreed:['good','Agreed in writing'],'in-progress':['info','In progress'],done:['good','Done'],declined:['neutral','Declined'],withdrawn:['neutral','Withdrawn']};
const LIC14_RKIND={renewal:'Renewal or change',poc:'Proof of concept',build:'Build with OmniOps'};
const LIC14_CRIT={std:['Control','Data ownership','Customisation','Lock-in','Security and compliance effort','Maintenance burden'],cloud:['Lock-in','Data residency and compliance effort','Downtime risk','Team skills needed','Control','Maintenance burden']};
/* Default ratings against the baseline (1 better, 0 same, -1 worse). Illustrative judgements, editable in the table. */
const LIC14_RATE={replace:[0,0,0,0,-1,0],build:[1,1,1,1,-1,-1],omni:[1,1,1,1,0,0],migrate:[0,-1,-1,-1,0,0],migrateom:[0,-1,0,0,0,0]};
const LIC14_RISK={
 renew:['Auto-renewal and notice dates can pass unnoticed: check the cancel-by date.','The price can change at renewal: get the quote in writing.','You stay tied to the same product and its roadmap.'],
 replace:['Moving takes effort and may disturb users.','A new supplier needs a security and compliance review.','The quote is typed in by you: confirm it in writing.'],
 build:['Effort may be higher than the band suggests.','Your team owns fixes, upgrades and support.','Few people may understand it (key-person risk).'],
 omni:['OmniOps sells this service and benefits from it: compare independent quotes.','Scope changes can change the price: the range is indicative, not a quote.','Your team still owns it after handover unless you buy a support plan.'],
 stay:['Staying keeps any limit or cost you have today.','Your own commitments and discounts stay in place.'],
 migrate:['Downtime or reduced service during the cut-over.','Data residency and compliance rules must be checked again for the new provider.','Your team needs time to learn the new platform.','Both providers run side by side while you move; that cost is included.','Discounts or commitments held with the current provider may be lost: check your contract.'],
 migrateom:['OmniOps sells this service and benefits from it: compare independent quotes.','The range is indicative, not a quote.','Your team still carries the platform after handover.'],
 buy:['Check where your data goes and how it is used under the contract.','Price and terms are set by the supplier and can change at renewal.','You have less control over how the product behaves and what it does next.'],
 buildai:['Quality and tuning need skilled people for as long as you run it.','Effort and usage-based run cost can exceed the estimate.','Your team owns security, testing and safe-use controls.']
};
D.rateCard=D.rateCard||{currency:'USD',note:'SAMPLE day rates for the prototype. In the product, OmniOps sales sets them. They are not market prices.',sme:1400,uplift:10,internal:700,
 bands:{small:{l:'Small',poc:[8,12],bld:[25,40],hand:[3,5],pw:6,own:2,maint:2,ttv:3},medium:{l:'Medium',poc:[20,30],bld:[60,90],hand:[8,12],pw:16,own:4,maint:5,ttv:6},large:{l:'Large',poc:[40,60],bld:[140,200],hand:[15,25],pw:36,own:8,maint:10,ttv:9}}};
D.serviceRequests=D.serviceRequests||[];D.decisions=D.decisions||[];
CMT7_REC_KIND.licence='Licence';CMT7_REC_KIND.decision='Decision';
/* ---------- the licence register (SAMPLE) ---------- */
const lic14Days=to=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(TODAYISO+'T00:00:00Z'))/864e5);
const lic14Plus=(iso,d)=>new Date(Date.parse(iso+'T00:00:00Z')+d*864e5).toISOString().slice(0,10);
const lic14Months=(iso,m)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+m);return d.toISOString().slice(0,10)};
const lic14CancelBy=l=>lic14Plus(l.renewalDate,-l.noticeDays);
const lic14HttpsOk=u=>/^https:\/\/[^\s<>"']+$/i.test(String(u||''));
const lic14mk=(id,name,category,vendorType,kind,annual,termMonths,d,autoRenews,noticeDays,bought,used,peak,unit,trend,rise,ownerId,fit,url,ex={})=>{const renewalDate=inDays(d);return{id,name,category,vendorType,kind,annual,termMonths,renewalDate,autoRenews,noticeDays,bought,used,peak,unit,trend,priceRisePct:rise,ownerId,inhouseFit:fit,renewalUrl:url,usageDays:120,status:'active',initiativeId:null,
 history:[{at:lic14Months(renewalDate,-termMonths),msg:`Current term started (sample). ${rise>0?'The price rose '+rise+'% at that renewal.':'No price change recorded.'}`}],...ex}};
D.licences=[
 lic14mk('LIC-001','Observability platform','observability','Third-party product','subscription',148000,12,24,true,30,120,74,81,'seats',-18,9,'chen','partial','https://example.com/renew/observability'),
 lic14mk('LIC-002','Log analytics','observability','Open-core, paid support','usage',96000,12,51,true,30,500,410,470,'GB a day',-4,0,'ben','partial','https://example.com/renew/logs'),
 lic14mk('LIC-003','Application performance monitoring','observability','Third-party product','subscription',54000,12,78,false,30,40,38,39,'seats',6,3,'chen','partial','https://example.com/renew/apm'),
 lic14mk('LIC-004','Incident management','incident','Third-party product','subscription',38400,12,12,true,7,60,33,36,'seats',-2,0,'ben','partial','https://example.com/renew/incidents'),
 lic14mk('LIC-005','On-call paging','incident','Third-party product','subscription',21600,12,140,false,30,45,30,34,'seats',0,4,'ben','good','https://example.com/renew/paging'),
 lic14mk('LIC-006','CI/CD service','cicd','Third-party product','usage',72000,12,63,true,30,900,610,700,'thousand build minutes a month',-12,0,'dara','partial','https://example.com/renew/cicd'),
 lic14mk('LIC-007','Code scanning','scanning','Third-party product','subscription',66000,12,33,true,30,150,148,150,'seats',3,0,'chen','partial','https://example.com/renew/code-scanning'),
 lic14mk('LIC-008','Dependency scanning','scanning','Third-party product','subscription',29000,12,-9,false,30,150,120,126,'seats',0,0,null,'good','https://example.com/renew/dependencies'),
 lic14mk('LIC-009','Identity provider','identity','Third-party product','subscription',112000,12,190,true,90,1400,1310,1330,'seats',1,0,'farid','poor','https://example.com/renew/identity'),
 lic14mk('LIC-010','Secrets manager','secrets','Open-core, paid support','perpetual',18000,12,85,true,30,80,52,60,'seats',0,0,'chen','partial',''),
 lic14mk('LIC-011','Documentation wiki','docs','Third-party product','subscription',31200,12,260,true,30,300,211,230,'seats',2,0,'aisha','partial','http://example.com/renew/wiki'),
 lic14mk('LIC-012','Status page service','status','Third-party product','subscription',4800,12,17,false,14,10,6,6,'seats',0,0,'ben','good','https://example.com/renew/status'),
 lic14mk('LIC-013','Feature flag service','flags','Open-core, paid support','subscription',24000,12,100,true,30,80,40,46,'seats',-6,0,'aisha','good','https://example.com/renew/flags'),
 lic14mk('LIC-014','OmniOps AI subscription','omniops','OmniOps','subscription',84000,12,46,true,30,150,97,104,'users',5,0,'elena','',"",{plan:'Business (SAMPLE plan)',hosting:'Hosted by OmniOps, shared environment (SAMPLE)'})
];
const lic14Lic=id=>D.licences.find(l=>l.id===id);
const lic14Omni=l=>l&&l.vendorType==='OmniOps';
const lic14Third=l=>l&&l.vendorType!=='OmniOps';
const lic14Live=l=>l.status==='active';
function lic14Flag(l){
 const d=lic14Days(l.renewalDate),dc=lic14Days(lic14CancelBy(l));
 if(l.status==='not-renewing')return{k:'ending',kind:'neutral',text:d<0?'Ended, not renewed':`Ends in ${d} ${plural(d,'day')}, not renewing`,d,rank:9};
 if(d<0)return{k:'expired',kind:'crit',text:`Expired ${-d} ${plural(-d,'day')} ago`,d,rank:0};
 if(l.autoRenews&&dc<0)return{k:'late',kind:'crit',text:`Past cancel-by date: renews ${d===0?'today':'in '+d+' '+plural(d,'day')}`,d,rank:1};
 if(d<=30)return{k:'d30',kind:'serious',text:'Due within 30 days',d,rank:2};
 if(d<=60)return{k:'d60',kind:'warn',text:'Due within 60 days',d,rank:3};
 if(d<=90)return{k:'d90',kind:'info',text:'Due within 90 days',d,rank:4};
 return{k:'ok',kind:'neutral',text:'Not due in 90 days',d,rank:8};
}
const lic14Pill=l=>{const f=lic14Flag(l);return pill(f.kind,f.text)};
const lic14Unused=l=>l.bought>0?l.annual*Math.max(0,l.bought-l.used)/l.bought:0;
function lic14Stats(){
 const act=D.licences.filter(lic14Live),inR=n=>act.filter(l=>{const d=lic14Days(l.renewalDate);return d>=0&&d<=n});
 const w90=inR(90);
 return{w30:inR(30).length,w60:inR(60).length,w90:w90.length,val:w90.reduce((s,l)=>s+l.annual,0),expired:act.filter(l=>lic14Flag(l).k==='expired').length,late:act.filter(l=>lic14Flag(l).k==='late').length,
  total:act.reduce((s,l)=>s+l.annual,0),unused:act.reduce((s,l)=>s+lic14Unused(l),0)};
}
const lic14CanAct=l=>{const p=can('program.delegate');if(l.ownerId===S.uid||p.ok)return ok();return no(`Only the owner (${l.ownerId?U(l.ownerId).name:'not assigned yet'}), someone at L4 or above, or a tenant administrator can do this. You are ${me().role}.`)};
const lic14Log=(l,msg,action)=>{l.history.unshift({at:TODAYISO,msg});audit(uname(S.uid),'Licence '+action,l.name,msg)};
const lic14n=v=>{const x=parseFloat(String(v==null?'':v).replace(/,/g,''));return Number.isFinite(x)&&x>=0?x:0};
const lic14Round=(v,s=100)=>Math.round(v/s)*s;
/* ---------- a small form dialog with typed fields and inline errors ---------- */
function lic14Ctl(f){const id='lf-'+f.id,v=f.val==null?'':f.val;
 if(f.type==='select')return `<select id="${id}">${f.options.map(([x,l])=>`<option value="${esc(x)}" ${String(x)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
 if(f.type==='area')return `<textarea id="${id}" rows="${f.rows||3}" ${f.ph?`placeholder="${esc(f.ph)}"`:''}>${esc(v)}</textarea>`;
 return `<input id="${id}" type="${f.type||'text'}" value="${esc(v)}" ${f.type==='number'?'step="any" min="0"':''} autocomplete="off">`}
function lic14Form(o){
 const body=()=>`${o.intro||''}${o.fields.map(f=>`<label class="f" for="lf-${f.id}">${esc(f.label)}${f.hint?`<small>${esc(f.hint)}</small>`:''}${lic14Ctl(f)}<span class="err" id="le-${f.id}" role="alert"></span></label>`).join('')}${o.ack?`<label class="chk"><input type="checkbox" id="lf-ack"><span>${esc(o.ack)}</span></label><span class="err" id="le-ack" role="alert"></span>`:''}`;
 const d=dialog(o.title,body,[{label:'Cancel'},{label:o.confirm,kind:o.kind||'primary',onClick:root=>{
  let good=true,first=null;const vals={};
  o.fields.forEach(f=>{const el=$('#lf-'+f.id,root),v=el.value.trim(),er=$('#le-'+f.id,root);vals[f.id]=v;let m='';
   if(f.req&&!v)m=typeof f.req==='string'?f.req:'Fill this in to continue.';else if(f.check)m=f.check(v)||'';
   er.textContent=m;if(m){good=false;first=first||el}});
  if(o.ack){const a=$('#lf-ack',root);if(!a.checked){$('#le-ack',root).textContent='Tick the box to continue.';good=false;first=first||a}else $('#le-ack',root).textContent=''}
  if(!good){first&&first.focus();return false}
  if(o.onSubmit(vals)===false)return false;
 }}]);
 if(o.onReady)o.onReady(d.el);return d}
const lic14Num=(msg='Enter a number, zero or more.')=>v=>/^\d+(\.\d+)?$/.test(v)?'':msg;
const lic14Future=v=>v>TODAYISO?'':'Choose a date after today.';
/* ---------- suggestions as cost recommendations of kind 'licence' (pages7.js record shape) ---------- */
let lic14RecN=0;
const lic14Conf=l=>l.usageDays>=90&&l.peak<=l.used*1.15?'high':l.usageDays>=30&&l.peak<=l.used*1.5?'medium':'low';
const lic14Recs=l=>D.costRecs.filter(r=>r.kind==='licence'&&(r.licenceId===l.id||(r.licenceIds||[]).includes(l.id)));
function lic14AddRec(key,l,type,title,why,monthly,conf,evidence,assumptions,calc,ids){
 if(D.costRecs.some(x=>x.key===key&&!cmt7exp(x)))return;
 const risk=calc.risk||'low';
 D.costRecs.push({id:'CRC-L'+String(++lic14RecN).padStart(2,'0'),kind:'licence',key,licenceId:l.id,licenceIds:ids||[l.id],type,title,scope:l.name,why,cand:{kind:'licence',type,licenceId:l.id},calc:{...calc,risk,be:null},evidence,assumptions:assumptions.concat(['This is an estimate from the sample licence record. It is not checked against the contract or an invoice.','It is never added to realized savings or to the cost program target (PRN-013).']),
  confidence:conf,estimate:{isEstimate:true,monthly:Math.max(0,Math.round(monthly*100)/100)},ownerId:null,status:'proposed',expiresAt:inDays(45),deferredUntil:null,initiativeId:null,
  log:[{at:TODAYISO,by:'Licence analysis (read-only)',action:'propose',note:'Proposed from the licence record. Advisory only.'}]});
}
function lic14ExpireRecs(l,why){D.costRecs.filter(r=>r.kind==='licence'&&(r.licenceId===l.id||(r.licenceIds||[]).includes(l.id))&&cmt7open(r)&&!cmt7exp(r)).forEach(r=>{r.expiresAt=inDays(-1);r.log.unshift({at:TODAYISO,by:'Licence analysis (read-only)',action:'expire',note:why})})}
function lic14Sync(){
 const act=D.licences.filter(lic14Live);
 act.forEach(l=>{
  const d=lic14Days(l.renewalDate);if(d>180)return;
  const util=l.bought?l.used/l.bought:1,u=l.unit,conf=lic14Conf(l),third=lic14Third(l);let other=false;
  const newSeats=Math.max(1,Math.ceil(l.peak*1.1));
  if(util<.8&&newSeats<l.bought){other=true;const sv=l.annual/l.bought*(l.bought-newSeats);
   lic14AddRec('rightsize:'+l.id,l,'rightsize',`Right-size ${l.name}: renew ${newSeats} ${u} instead of ${l.bought}`,`${l.used} of ${l.bought} ${u} are in use. The highest in ${l.usageDays} days was ${l.peak}.`,sv/12,conf,
    [`${l.used} of ${l.bought} ${u} used (${Math.round(util*100)}%).`,`Peak use in ${l.usageDays} days: ${l.peak} ${u}.`],[`Renew ${newSeats} ${u}: the peak plus 10% headroom.`,`Cost per unit is the current cost a year divided by ${l.bought}, with no discount or price change.`,'The supplier allows the amount to be lowered at renewal. Check the contract.'],{type:'rightsize',annualNow:l.annual,annualAfter:l.annual-sv,risk:conf==='high'?'low':'medium'})}
  if(third&&(l.priceRisePct>=8||(l.trend<=-15&&l.kind==='usage'))){other=true;
   const a=l.priceRisePct>=8?l.annual-l.annual/(1+l.priceRisePct/100):0,b=l.trend<=-15&&l.kind==='usage'?l.annual*(-l.trend/100):0,sv=Math.max(a,b);
   lic14AddRec('renegotiate:'+l.id,l,'renegotiate',`Renegotiate ${l.name} before it renews`,l.priceRisePct>=8?`The price rose ${l.priceRisePct}% at the last renewal.`:`Use fell ${-l.trend}% in 90 days.`,sv/12,a>=b?'medium':'low',
    [l.priceRisePct>=8?`Last renewal raised the price by ${l.priceRisePct}% (sample record).`:`Use changed ${l.trend}% over 90 days (sample record).`,'Compare quotes from other suppliers before you negotiate. OmniOps holds no market prices.'],[a>=b?'Ask to hold the price at last year’s level.':'Ask for a price that follows the lower use.','The supplier agrees. Nothing here says they will.'],{type:'renegotiate',annualNow:l.annual,annualAfter:l.annual-sv,risk:'low'})}
  if(third&&(l.priceRisePct>=8||l.trend<=-15)){
   lic14AddRec('replace:'+l.id,l,'replace',`Compare quotes to replace ${l.name}`,'Price or use has moved. Quotes from other suppliers show whether replacing is worth it.',0,'low',['Replacing is only worth considering with a written quote. Enter it in Renew or replace.'],['No saving is estimated until a quote is entered.'],{type:'replace',annualNow:l.annual,annualAfter:null,risk:'medium'})}
  if(third&&l.inhouseFit==='good'){
   const a=lic14Defaults('licence',l),m=lic14Model('licence',a),sv=(m[0].t3-m[2].t3)/36;
   if(sv>0){other=true;lic14AddRec('build:'+l.id,l,'build',`Consider building ${l.name} in-house`,'The capability looks buildable, and on the default effort figures building costs less over 3 years. Those figures are illustrative.',sv,'low',
    [`Over 3 years renewing costs ${usd(m[0].t3)} and building in-house costs ${usd(m[2].t3)}, on illustrative figures.`,'OmniOps also sells a build service and benefits from it. Compare independent quotes too.'],[`Effort band ${a.band}, ${a.bWeeks} person-weeks, from the sample rate card.`,`Run cost after build: ${usd(m[2].yearly)} a year.`,'Features and support of the bought product are assumed to be matched.'],{type:'build',annualNow:l.annual,annualAfter:m[2].yearly,risk:'high'})}}
  const grp=act.filter(x=>x.category===l.category&&x.category!=='omniops');
  if(grp.length>1&&lic14Days(grp.reduce((a,b)=>a.annual<=b.annual?a:b).renewalDate)<=180&&l.annual===Math.min(...grp.map(x=>x.annual))){other=true;
   const names=grp.map(x=>x.name),cat=LIC14_CAT[l.category];
   lic14AddRec('consolidate:'+l.category,l,'consolidate',`Consolidate overlapping ${cat.toLowerCase()} tools: ${names.join(' and ')}`,`${grp.length} licences sit in the same category (${cat}).`,l.annual/12,'low',
    [`${names.join(', ')} are in the same category in the register.`,'Only the category is compared. What each tool can do has not been compared.'],[`Up to the cost of the cheaper tool, ${l.name} (${usd(l.annual)} a year), is saved if one tool covers both.`,'Moving users and data costs effort that is not counted here.'],{type:'consolidate',annualNow:grp.reduce((s,x)=>s+x.annual,0),annualAfter:null,risk:'medium'},grp.map(x=>x.id))}
  if(!other)lic14AddRec('renew:'+l.id,l,'renew',`Renew ${l.name} as it is`,'Use is steady, the price has not jumped and nothing overlaps it.',0,conf==='low'?'low':'medium',[`${l.used} of ${l.bought} ${u} used.`,'No price rise of 8% or more, no fall in use of 15% or more, and no overlapping tool.'],['No change in cost is expected.','Check the cancel-by date and the renewal quote.'],{type:'renew',annualNow:l.annual,annualAfter:l.annual,risk:'low'});
 });
}
function lic14RecTitleType(r){return r.kind==='decision'?'Decision':'Licence'}
function lic14QueueRow(r,st){
 const m=r.estimate.monthly;
 return{attrs:`data-act="cmt-open" data-id="${r.id}"`,cells:[
  `<button class="rowlink" tabindex="-1">${esc(r.title)}</button><span class="sub2">${esc(lic14RecTitleType(r))} · ${esc(r.scope)}</span>`,
  `<span class="sm">${esc(r.why)}</span>`,
  `${m>0?`<b>${usd(m)}</b> ${pill('info','Estimate')}`:`<b>No saving estimated</b> ${pill('info','Estimate')}`}<div class="muted sm">${esc(r.confidence[0].toUpperCase()+r.confidence.slice(1))} confidence · Expires ${esc(r.expiresAt)}</div>`,
  pill(st[0],st[1])+(cmt7exp(r)&&cmt7open(r)?' '+pill('crit','Expired'):'')+(r.status==='deferred'?`<div class="muted sm">Back on ${esc(r.deferredUntil)}</div>`:''),
  btn(r.status==='proposed'?'Review':'Open',{act:'cmt-open',id:r.id,sm:1,kind:r.status==='proposed'?'primary':''})]};
}
function lic14RecBody(r){
 const c=r.calc,dlg=can('program.delegate'),lvl=RANK[me().role]>=3,live=cmt7open(r)&&!cmt7exp(r),acts=[];
 if(live&&r.status!=='accepted')acts.push(btn('Accept recommendation',{act:'lic14-r-accept',id:r.id,kind:'primary',dis:!lvl,why:lvl?'':`Accepting a cost recommendation needs L3 or above. You are ${me().role}.`}),btn('Defer',{act:'lic14-r-defer',id:r.id}));
 if(live&&r.status==='accepted')acts.push(btn('Create cost-program initiative',{act:'lic14-r-handout',id:r.id,kind:'primary',dis:!dlg.ok,why:dlg.ok?'':dlg.reason}));
 if(live)acts.push(btn('Reject',{act:'lic14-r-reject',id:r.id}));
 if(r.kind==='licence')acts.push(btn('Compare options',{act:'lic14-compare',id:r.licenceId,icon:'ext',sm:1}));
 const banner=r.status==='handed-out'?callout('good',`<b>Handed out.</b> Initiative ${esc(r.initiativeId)} is in the Cost program. A saving counts only after billing confirms it.`)
  :r.status==='accepted'?callout('plain','<b>Accepted as advice.</b> Nothing has been renewed, cancelled or bought. A person does that with the supplier.')
  :r.status==='rejected'?callout('plain','<b>Rejected.</b> It stays in the log.'):cmt7exp(r)?callout('warn','<b>Expired.</b> The licence or the figures have moved. It needs a fresh look before anyone decides.')
  :callout('plain','<b>Advice only.</b> OmniOps never renews, cancels or buys a licence, a product or a cloud service (SCP-001).');
 const kvs=[['Kind',esc(r.kind==='decision'?'Decision (Renew or replace)':'Licence suggestion: '+r.type)],['About',esc(r.scope)],['Expires',esc(r.expiresAt)],['Owner',r.ownerId?esc(uname(r.ownerId)):'None yet']];
 if(c.annualNow!=null)kvs.push(['Cost a year now',usd(c.annualNow)]);if(c.annualAfter!=null)kvs.push(['Cost a year after',usd(c.annualAfter)]);
 return banner+`<div class="pacts" style="margin:12px 0">${acts.join('')}</div><h3 style="margin:8px 0 6px">What would change</h3>`+kv(kvs)
  +`<h3 style="margin:16px 0 6px">Estimated saving ${pill('info','Estimate')}</h3>`+kv([['A month',r.estimate.monthly>0?`<b>${usd(r.estimate.monthly)}</b>`:'No saving estimated'],['A year',usd(r.estimate.monthly*12)],['Confidence',esc(r.confidence)],['Risk',cmt7riskPill(c.risk)]])
  +`<p class="muted sm" style="margin:8px 0">An estimate, not cash saved. It is never added to realized savings (PRN-013). It is not a market price or a benchmark.</p>`
  +`<h3 style="margin:16px 0 6px">Evidence</h3><ul class="sm" style="margin:0;padding-left:20px;display:grid;gap:4px">${r.evidence.map(a=>`<li>${esc(a)}</li>`).join('')}</ul>`
  +`<h3 style="margin:16px 0 6px">Assumptions</h3><ul class="sm" style="margin:0;padding-left:20px;display:grid;gap:4px">${r.assumptions.map(a=>`<li>${esc(a)}</li>`).join('')}</ul>`
  +`<h3 style="margin:16px 0 6px">Decision log</h3>`+cmt7log([r]);
}
/* ---------- the comparison engine (shared by every decision type) ---------- */
function lic14Defaults(t,l){
 const B=D.rateCard.bands,mid=x=>Math.round((x[0]+x[1])/2);
 if(t==='cloud')return{cur:480000,mQuote:480000,mWeeks:24,mComp:4,mXfer:30000,mTtv:9,mDown:4,band:'medium',oWeeks:B.medium.own+6};
 const cur=l?l.annual:(t==='ai'?120000:60000),band=l&&l.annual<40000?'small':'medium',bd=B[band];
 return{cur,bought:l?l.bought:null,seats:l?l.bought:null,chg:0,rQuote:cur,rFees:0,rWeeks:4,rTtv:2,sSetup:10000,sWeeks:3,sTtv:2,band,bWeeks:bd.pw,bHost:t==='ai'?36000:12000,bMaint:bd.maint,bTtv:bd.ttv,oWeeks:bd.own,oSupport:0,oTtv:bd.ttv};
}
const lic14BandSme=(b)=>{const x=D.rateCard.bands[b],r=D.rateCard,k=1+r.uplift/100,ph=[['Proof of concept',x.poc],['Build',x.bld],['Handover',x.hand]];
 return ph.map(([name,d])=>({name,days:d,low:lic14Round(d[0]*r.sme*k),high:lic14Round(d[1]*r.sme*k)}))};
const lic14Phase=b=>{const p=lic14BandSme(b);return{phases:p,low:p.reduce((s,x)=>s+x.low,0),high:p.reduce((s,x)=>s+x.high,0)}};
const lic14Poc=b=>{const p=lic14BandSme(b)[0];return{days:p.days,low:p.low,high:p.high,rate:D.rateCard.sme,uplift:D.rateCard.uplift}};
function lic14Model(t,a){
 const r=D.rateCard,wk=r.internal*5,n=lic14n,own=w=>n(w)*wk,o=[];
 const mk=(k,label,sub,lines,yearly,effort,ttv,risks,range)=>({k,label,sub,lines,oneOff:lines.reduce((x,y)=>x+y[1],0),yearly,effort,ttv,risks,range:range||null});
 const build=(ai)=>{const pr=lic14Phase(a.band),mid=(pr.low+pr.high)/2,run=n(a.bHost)+own(a.bMaint)+n(a.oSupport);
  return[mk('build','Build in-house yourself','Your own team builds and runs it.',[[`Your team: ${n(a.bWeeks)} person-weeks`,own(a.bWeeks)]],n(a.bHost)+own(a.bMaint),n(a.bWeeks),n(a.bTtv),ai?LIC14_RISK.buildai:LIC14_RISK.build),
   mk('omni','Build with OmniOps','OmniOps builds it in three phases and hands it over. A paid service.',[['OmniOps phases, middle of the range',mid],[`Your team's oversight: ${n(a.oWeeks)} person-weeks`,own(a.oWeeks)]],run,n(a.oWeeks),n(a.oTtv),LIC14_RISK.omni,{low:pr.low+own(a.oWeeks),high:pr.high+own(a.oWeeks)})]};
 if(t==='licence'||t==='tool'){
  const f=a.bought?n(a.seats)/a.bought:1;
  o.push(mk('renew',t==='licence'?'Renew':'Keep as it is',a.bought&&n(a.seats)<a.bought?`Renew ${n(a.seats)} of ${a.bought}.`:'Renew with no change in size.',[],n(a.cur)*f*(1+n(a.chg)/100),0,0,LIC14_RISK.renew));
  o.push(mk('replace','Replace with another product','Your typed quote for a different product.',[[`Moving: ${n(a.rWeeks)} person-weeks`,own(a.rWeeks)],['One-off fees',n(a.rFees)]],n(a.rQuote),n(a.rWeeks),n(a.rTtv),LIC14_RISK.replace));
  o.push(...build(false));
 }else if(t==='cloud'){
  o.push(mk('stay','Stay on the current provider','No move.',[],n(a.cur),0,0,LIC14_RISK.stay));
  o.push(mk('migrate','Migrate yourself','Your team moves to the other provider, using your typed run cost.',[[`Moving: ${n(a.mWeeks)} person-weeks`,own(a.mWeeks)],[`Compliance and data residency review: ${n(a.mComp)} person-weeks`,own(a.mComp)],['Data transfer and other one-off costs',n(a.mXfer)]],n(a.mQuote),n(a.mWeeks)+n(a.mComp),n(a.mTtv),LIC14_RISK.migrate));
  const pr=lic14Phase(a.band),mid=(pr.low+pr.high)/2,ex=own(a.oWeeks)+own(a.mComp)+n(a.mXfer);
  o.push(mk('omni','Migrate with OmniOps','OmniOps leads the move in three phases. A paid service.',[['OmniOps phases, middle of the range',mid],[`Your team: ${n(a.oWeeks)} person-weeks`,own(a.oWeeks)],[`Compliance review: ${n(a.mComp)} person-weeks`,own(a.mComp)],['Data transfer and other one-off costs',n(a.mXfer)]],n(a.mQuote),n(a.oWeeks)+n(a.mComp),n(a.mTtv),LIC14_RISK.migrateom,{low:pr.low+ex,high:pr.high+ex}));
 }else{
  o.push(mk('buy','Use an external AI product','Subscription at your typed price.',[[`Set-up: ${n(a.sWeeks)} person-weeks`,own(a.sWeeks)],['One-off set-up fees',n(a.sSetup)]],n(a.cur),n(a.sWeeks),n(a.sTtv),LIC14_RISK.buy));
  o.push(...build(true));
 }
 const base=o[0];
 o.forEach((x,i)=>{x.isBase=i===0;x.cum=m=>i===0?x.yearly/12*m:x.oneOff+base.yearly/12*Math.min(x.ttv,m)+x.yearly/12*Math.max(0,m-x.ttv);x.t1=x.cum(12);x.t3=x.cum(36);
  if(i){x.be=null;for(let m=1;m<=120;m++)if(x.cum(m)<base.cum(m)){x.be=m;break}
   const tv=Math.min(x.ttv,36);x.runMatch=tv<36?(base.yearly*3-x.oneOff-base.yearly/12*tv)*12/(36-tv):null;x.baseMatch=tv<36?(x.oneOff+x.yearly*(36-tv)/12)/(3-tv/12):null;}});
 return o;
}
/* ---------- decision state ---------- */
const R14={type:'licence',licId:'LIC-001',subject:'',a:null,rt:null,showRate:false,decId:null};
const lic14Subject=()=>R14.type==='licence'?(lic14Lic(R14.licId)||{name:'licence'}).name:(R14.subject.trim()||({cloud:'Cloud provider',ai:'AI capability',tool:'Tool'})[R14.type]);
function lic14Reset(){const l=R14.type==='licence'?lic14Lic(R14.licId):null;R14.a=lic14Defaults(R14.type,l);lic14ResetRatings();R14.decId=null}
function lic14ResetRatings(){R14.rt={};['replace','build','omni','migrate','migrateom'].forEach(k=>R14.rt[k]=LIC14_RATE[k].slice())}
const lic14CritList=()=>R14.type==='cloud'?LIC14_CRIT.cloud:LIC14_CRIT.std;
const lic14RateKey=o=>R14.type==='cloud'?(o.k==='omni'?'migrateom':o.k):o.k;
const lic14Edited=()=>{const d=lic14Defaults(R14.type,R14.type==='licence'?lic14Lic(R14.licId):null);return Object.keys(d).filter(k=>String(d[k])!==String(R14.a[k]))};
/* ---------- PAGE: Licences ---------- */
const lic14ReqRows=()=>D.serviceRequests.filter(x=>x&&x.tenant&&x.tenant.id===LIC14_TENANT.id);
function lic14ReqPanel(){
 const rows=lic14ReqRows().slice().reverse(),stt=s=>LIC14_RSTATE[s]||['neutral',String(s)];
 return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Your requests to OmniOps</h3><p class="q">Renewal requests, proof-of-concept requests and build requests you have made. OmniOps sales sees them in its requests queue. Nothing is sent by email or to any outside party.</p></div><div class="acts">${btn('Export CSV',{act:'lic14-export',id:'requests',sm:1,icon:'download'})}</div></div>`
  +(rows.length?tbl({label:'Your requests to OmniOps',cols:[{h:'Request'},{h:'Kind'},{h:'About'},{h:'Indicative range'},{h:'Status'}],rows:rows.map(x=>({cells:[`<b>${esc(x.id)}</b><div class="muted sm">${esc(x.createdAt||'')}</div>`,esc(LIC14_RKIND[x.kind]||x.kind),`${esc(x.subject||x.licence||'')}${x.decisionType?`<div class="muted sm">${esc(LIC14_T[x.decisionType]||x.decisionType)}</div>`:''}`,x.indicative&&x.indicative.low!=null?`${usd(x.indicative.low)} to ${usd(x.indicative.high)} ${pill('info','Indicative')}`:'<span class="muted sm">None</span>',pill(stt(x.status)[0],stt(x.status)[1])]}))}):'<p class="muted sm">You have not made a request yet.</p>')+'</section>';
}
function lic14Cols(){
 const seat=l=>`${N(l.used)} of ${N(l.bought)} ${l.unit}`;
 return[
  {k:'name',h:'Licence',v:l=>l.name,t:l=>l.name,r:l=>`<button class="rowlink" tabindex="-1" data-act="lic14-open" data-id="${l.id}">${esc(l.name)}</button><span class="sub2">${esc(LIC14_CAT[l.category])} · ${esc(l.id)}</span>`},
  {k:'vt',h:'Vendor type',v:l=>l.vendorType,t:l=>l.vendorType},
  {k:'kind',h:'Kind',v:l=>LIC14_KIND[l.kind],t:l=>LIC14_KIND[l.kind]},
  {k:'cost',h:'Cost a year',num:1,v:l=>l.annual,t:l=>l.annual,r:l=>usd(l.annual)},
  {k:'term',h:'Term',v:l=>l.termMonths,t:l=>l.termMonths+' months',r:l=>l.termMonths+' months'},
  {k:'ren',h:'Renewal date',v:l=>l.renewalDate,t:l=>l.renewalDate,r:l=>`${esc(l.renewalDate)}<div class="muted sm">${lic14Days(l.renewalDate)<0?(-lic14Days(l.renewalDate))+' days ago':'in '+lic14Days(l.renewalDate)+' days'}</div>`},
  {k:'cb',h:'Cancel by',v:l=>lic14CancelBy(l),t:l=>lic14CancelBy(l)+' (notice '+l.noticeDays+' days)',r:l=>`${esc(lic14CancelBy(l))}<div class="muted sm">${l.noticeDays} days notice</div>`},
  {k:'auto',h:'Auto-renews',v:l=>l.autoRenews?'Yes':'No',t:l=>l.autoRenews?'Yes':'No'},
  {k:'seats',h:'Used of bought',num:1,v:l=>l.bought?l.used/l.bought:0,t:seat,r:l=>`${esc(seat(l))}<div class="muted sm">${Math.round(l.used/l.bought*100)}% used</div>`},
  {k:'owner',h:'Owner',v:l=>l.ownerId?U(l.ownerId).name:'zzz',t:l=>l.ownerId?U(l.ownerId).name:'Not assigned',r:l=>l.ownerId?esc(U(l.ownerId).name):'<span class="muted">Not assigned</span>'},
  {k:'flag',h:'Status',v:l=>lic14Flag(l).rank,t:l=>lic14Flag(l).text,r:l=>lic14Pill(l)}];
}
pages.licences=()=>{
 lic14Sync();const st=lic14Stats(),omni=lic14Lic('LIC-014'),recs=D.costRecs.filter(r=>r.kind==='licence'),openRecs=recs.filter(r=>cmt7open(r)&&!cmt7exp(r)),est=openRecs.reduce((s,r)=>s+r.estimate.monthly,0);
 const rows=D.licences.slice().sort((a,b)=>lic14Flag(a).rank-lic14Flag(b).rank||lic14Flag(a).d-lic14Flag(b).d);
 const overlaps=Object.keys(LIC14_CAT).map(c=>({c,ls:D.licences.filter(l=>l.category===c&&lic14Live(l)&&c!=='omniops')})).filter(g=>g.ls.length>1);
 const ans=st.w90?`${st.w90} ${plural(st.w90,'licence expires','licences expire')} in the next 90 days, ${usd(st.val)} a year renews.`:'No licences expire in the next 90 days.';
 const od=st.expired+st.late;
 return head({crumb:'Governance / Licences',answer:ans,sub:`${od?`${st.expired} already expired and ${st.late} past the cancel-by date and set to auto-renew. `:''}OmniOps flags dates and suggests options. It never renews, cancels or buys anything: a person does that with the supplier. All entries are SAMPLE data.`,
  actions:btn('Renew or replace',{act:'go',attrs:'data-go="renewreplace"',sm:1,icon:'ext'})})
 +ledger([
  {l:'Due within 30 days',v:String(st.w30),n:'Renewal date in the next 30 days'},{l:'Due within 60 days',v:String(st.w60),n:'Includes the 30-day ones'},{l:'Due within 90 days',v:String(st.w90),n:'Includes the 30 and 60-day ones'},
  {l:'Overdue',v:String(od),n:`${st.expired} expired, ${st.late} past cancel-by`},
  {l:'Renewing in 90 days',v:`${usdK(st.val)}<span class="muted" style="font-size:15px;font-weight:500">/yr</span>`,n:`Of ${usdK(st.total)} a year in all`},
  {l:'Unused seats cost',v:`${usdK(st.unused)}<span class="muted" style="font-size:15px;font-weight:500">/yr</span>`,n:'Bought but not used, at the average price per seat'}])
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Licence register</h3><p class="q">Select a licence to see usage, history and actions. Flags use words and icons as well as colour.</p></div></div>${dt('lic14',{label:'Licences',exportName:'licences',size:10,cols:lic14Cols(),rows,attrs:l=>`data-act="lic14-open" data-id="${l.id}"`})}</section>`
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Your OmniOps subscription</h3><p class="q">The licence for this product. Renewal and changes go through a request, not an outside page.</p></div><div class="acts">${btn('Request renewal or change',{act:'lic14-omni',kind:'primary',sm:1})}${btn('Open details',{act:'lic14-open',id:'LIC-014',sm:1})}</div></div>`
  +kv([['Plan',esc(omni.plan)],['Hosting choice',esc(omni.hosting)],['Renewal date',`${esc(omni.renewalDate)} ${lic14Pill(omni)}`],['Users used of bought',`${omni.used} of ${omni.bought}`]])+meter([{p:omni.used/omni.bought*100,c:'var(--series)'}],`OmniOps users ${omni.used} of ${omni.bought}`,100)+`</section>`
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Suggestions</h3><p class="q">Cost recommendations of kind licence. They are also in the queue on Commitment coverage. Estimates are never added to realized savings or to the cost program target.</p></div><div class="acts">${btn('Export CSV',{act:'lic14-export',id:'recs',sm:1,icon:'download'})}</div></div>`
  +`<p class="sm" style="margin:0 0 10px">${openRecs.length} open ${plural(openRecs.length,'suggestion')}, estimated ${usd(est)} a month ${pill('info','Estimate')}. Not realized. Never summed with verified savings (PRN-013).</p>`+cmt7table(recs)+`</section>`
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Overlapping tools</h3><p class="q">Flagged by category only. What each tool can do has not been compared.</p></div></div>${overlaps.length?tbl({label:'Overlapping tools by category',cols:[{h:'Category'},{h:'Licences'},{h:'Cost a year',num:1}],rows:overlaps.map(g=>({cells:[`<b>${esc(LIC14_CAT[g.c])}</b>`,g.ls.map(l=>esc(l.name)).join(', '),usd(g.ls.reduce((s,l)=>s+l.annual,0))]}))}):'<p class="muted sm">No two active licences share a category.</p>'}</section>`
 +lic14ReqPanel();
};
function lic14Body(id){
 const l=lic14Lic(id),f=lic14Flag(l),omni=lic14Omni(l),act=lic14CanAct(l),dlg=can('program.delegate'),recs=lic14Recs(l),util=l.bought?Math.round(l.used/l.bought*100):0;
 const banner=f.kind==='crit'?callout('crit',`<b>${esc(f.text)}.</b> ${f.k==='late'?`The cancel-by date was ${esc(lic14CancelBy(l))}. If nothing is done it renews${l.autoRenews?' by itself':''}. Ask the supplier whether a late change is possible.`:'Decide whether to renew or let it end, and tell the supplier.'}`)
  :f.kind==='serious'||f.kind==='warn'?callout('warn',`<b>${esc(f.text)}.</b> Cancel by ${esc(lic14CancelBy(l))} (${l.noticeDays} days notice)${l.autoRenews?'. It renews by itself if you do nothing':''}.`)
  :f.k==='ending'?callout('plain',`<b>${esc(f.text)}.</b> The reason is in the history.`):callout('plain',`<b>${esc(f.text)}.</b> Cancel by ${esc(lic14CancelBy(l))}.`);
 let link;
 if(omni)link=btn('Open renewal request',{act:'lic14-omni',kind:'primary'});
 else if(lic14HttpsOk(l.renewalUrl))link=`<a class="btn primary" href="${esc(l.renewalUrl)}" target="_blank" rel="noopener noreferrer" data-lic14-link="${l.id}">${ico('ext',16)}Open renewal page<span class="vh"> (opens in a new tab)</span></a>`;
 else link=btn('Open renewal page',{act:'lic14-none',dis:true,why:l.renewalUrl?'The stored renewal link does not start with https, so it will not be opened. Set a new link first.':'No renewal link is stored. Set one first.',kind:'primary'});
 const setLink=!omni?btn('Set renewal link',{act:'lic14-link-set',id:l.id,sm:1,dis:!act.ok,why:act.ok?'':act.reason}):'';
 const acts=[link,btn('Assign owner',{act:'lic14-owner',id:l.id,dis:!dlg.ok,why:dlg.ok?'':dlg.reason}),btn('Mark renewed',{act:'lic14-renewed',id:l.id,dis:!act.ok,why:act.ok?'':act.reason}),
  btn('Mark as not renewing',{act:'lic14-notrenew',id:l.id,dis:!act.ok||l.status==='not-renewing',why:l.status==='not-renewing'?'Already marked as not renewing.':act.ok?'':act.reason}),
  btn('Add to cost program',{act:'lic14-toprog',id:l.id,dis:!dlg.ok||!!l.initiativeId,why:l.initiativeId?`Already in the cost program as ${l.initiativeId}.`:dlg.ok?'':dlg.reason}),
  omni?'':btn('Renew or replace',{act:'lic14-compare',id:l.id,icon:'ext'}),setLink].join('');
 return banner+`<div class="pacts" style="margin:12px 0">${acts}</div>`
 +(omni?callout('plain','<b>This is your OmniOps subscription.</b> Renewal, seat or plan changes and hosting changes go through a request to OmniOps. OmniOps does not offer to replace itself here.'):'')
 +`<h3 style="margin:8px 0 6px">Details</h3>`+kv([['Vendor type',esc(l.vendorType)],['Kind',esc(LIC14_KIND[l.kind])],['Cost a year',usd(l.annual)],['Term',l.termMonths+' months'],['Renewal date',esc(l.renewalDate)],['Cancel by',`${esc(lic14CancelBy(l))} (${l.noticeDays} days notice)`],['Auto-renews',l.autoRenews?'Yes':'No'],['Owner',l.ownerId?esc(uname(l.ownerId)):'Not assigned'],['Status',lic14Pill(l)]]
  .concat(omni?[['Plan',esc(l.plan)],['Hosting choice',esc(l.hosting)]]:[['Renewal link',lic14HttpsOk(l.renewalUrl)?esc(l.renewalUrl):'<span class="muted">None stored, or not https</span>']]).concat([['In cost program',l.initiativeId?esc(l.initiativeId):'No']]))
 +`<h3 style="margin:16px 0 6px">Usage against what you bought</h3>`+meter([{p:util,c:util<80?'var(--serious)':'var(--series)'}],`${l.used} of ${l.bought} ${l.unit} used`,100)
 +`<p class="sm" style="margin:6px 0 0">${N(l.used)} of ${N(l.bought)} ${esc(l.unit)} used (${util}%). Highest in ${l.usageDays} days: ${N(l.peak)}. Use changed ${l.trend>0?'+':''}${l.trend}% over 90 days. Unused cost about ${usd(lic14Unused(l))} a year. <span class="muted">SAMPLE figures.</span></p>`
 +`<h3 style="margin:16px 0 6px">Suggestions ${pill('info','Estimate')}</h3>`+(recs.length?`<ul class="sm" style="margin:0;padding-left:0;list-style:none;display:grid;gap:8px">${recs.map(r=>`<li><button class="rowlink" data-act="cmt-open" data-id="${r.id}">${esc(r.title)}</button> ${pill(CMT7_STATE[r.status][0],CMT7_STATE[r.status][1])}${cmt7exp(r)&&cmt7open(r)?' '+pill('crit','Expired'):''}<div class="muted sm">${r.estimate.monthly>0?'Estimate '+usd(r.estimate.monthly)+' a month':'No saving estimated'} · ${esc(r.confidence)} confidence · expires ${esc(r.expiresAt)}</div></li>`).join('')}</ul>`:'<p class="muted sm">No suggestions yet. They appear within 180 days of the renewal date.</p>')
 +`<h3 style="margin:16px 0 6px">History</h3><div class="timeline">${l.history.map(h=>`<div class="tl"><div class="t">${esc(h.at)}</div><div class="d"></div><div>${esc(h.msg)}</div></div>`).join('')}</div>`;
}
/* ---------- PAGE: Renew or replace ---------- */
function lic14Field(k,label,unit,hint){const v=R14.a[k],bad=!/^\s*\d+(\.\d+)?\s*$/.test(String(v)),ch=String(lic14Defaults(R14.type,R14.type==='licence'?lic14Lic(R14.licId):null)[k])!==String(v);
 return `<label class="f" for="lic14-f-${k}">${esc(label)}<small>${esc(hint||'')} <span class="${ch?'':'muted'}">${ch?'Your figure.':'Illustrative default.'}</span></small><span class="lic14-ig"><input id="lic14-f-${k}" type="text" inputmode="decimal" data-input="lic14-in" data-k="${k}" value="${esc(v)}" ${bad?'aria-invalid="true" aria-describedby="lic14-e-'+k+'"':''}><span class="muted sm">${esc(unit)}</span></span>${bad?`<span class="err" id="lic14-e-${k}" role="alert">Enter a number, zero or more. It counts as zero until you do.</span>`:''}</label>`}
function lic14Fields(){
 const t=R14.type,a=R14.a,F=lic14Field,bandSel=`<label class="f" for="lic14-f-band">Effort band<small>Sets the starting figures below from the rate card. Changing it resets them.</small><select id="lic14-f-band" data-input="lic14-band">${Object.keys(D.rateCard.bands).map(b=>`<option value="${b}" ${a.band===b?'selected':''}>${esc(D.rateCard.bands[b].l)}</option>`).join('')}</select></label>`;
 const G=(title,body)=>`<div><h4 style="margin:0 0 8px">${esc(title)}</h4>${body}</div>`;
 if(t==='cloud')return[G('Stay',F('cur','Run cost now','$ a year','From your own bills.')),
  G('Move to another provider',F('mQuote','Run cost after the move','$ a year','From your own estimate or quote. Defaults to parity: no saving assumed.')+F('mWeeks','Moving effort','person-weeks','Your team.')+F('mComp','Compliance and data residency review','person-weeks','')+F('mXfer','Data transfer and other one-off costs','$','')+F('mTtv','Time until the move is finished','months','Both providers run, and are paid for, until then.')+F('mDown','Planned downtime','hours','Shown for information. Not costed.')),
  G('Move with OmniOps',bandSel+F('oWeeks','Your team’s time alongside OmniOps','person-weeks','OmniOps fees come from the rate card.'))].join('');
 const own=G('Build with OmniOps',(t==='cloud'?'':bandSel)+F('oWeeks','Your team’s oversight','person-weeks','OmniOps fees come from the rate card.')+F('oSupport','Optional support plan after handover','$ a year','Priced by sales. Zero means none.')+F('oTtv','Time to handover','months',''));
 const mine=G('Build in-house yourself',F('bWeeks','Your team’s build effort','person-weeks','')+F('bHost','Hosting and tools to run it','$ a year','')+F('bMaint','Upkeep','person-weeks a year','')+F('bTtv','Time until it is in use','months',''));
 if(t==='ai')return[G('Use an external AI product',F('cur','Subscription','$ a year','From the supplier quote you hold.')+F('sSetup','One-off set-up fees','$','')+F('sWeeks','Set-up effort','person-weeks','')+F('sTtv','Time until it is in use','months','')),mine,own].join('');
 const lic=R14.type==='licence'?lic14Lic(R14.licId):null;
 const today=G(t==='licence'?'Renew':'Keep as it is',F('cur','Cost now','$ a year',lic?'From the licence record.':'From your own records.')+(a.bought?F('seats','Seats or units to renew','of '+a.bought,'Fewer than bought means right-sized.')+`<div style="margin:-4px 0 10px">${btn('Right-size to peak plus 10%',{act:'lic14-rightsize',sm:1})}</div>`:'')+F('chg','Price change at renewal','%','Type the change in your quote. Zero means none.'));
 return[today,G('Replace with another product',F('rQuote','Quote for the other product','$ a year','From a written quote you hold. Defaults to the current cost: no saving assumed.')+F('rFees','One-off fees','$','')+F('rWeeks','Moving effort','person-weeks','')+F('rTtv','Time until the move is finished','months','')),mine,own].join('');
}
function lic14Rate(){
 const r=D.rateCard,b=r.bands,fld=(path,v,label)=>`<input class="lic14-sm" type="text" inputmode="decimal" aria-label="${esc(label)}" data-input="lic14-rate" data-k="${path}" value="${esc(v)}">`;
 return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Rate card and effort bands</h3><p class="q">${esc(r.note)} Edit them to test. The proposals and ranges below use them.</p></div><div class="acts"><button class="btn sm" data-act="lic14-rate-toggle" aria-expanded="${R14.showRate}">${R14.showRate?'Hide rate card':'Show rate card'}</button></div></div>`
 +(R14.showRate?`<div class="lic14-in">${[['OmniOps SME day rate','sme','$ a day'],['Project management and review uplift','uplift','%'],['Your own team’s day rate','internal','$ a day']].map(([l,k,u])=>`<label class="f"><span>${esc(l)}</span><span class="lic14-ig">${fld(k,r[k],l)}<span class="muted sm">${u}</span></span></label>`).join('')}</div>`
  +tbl({label:'Effort bands',cols:[{h:'Band'},{h:'Proof of concept days'},{h:'Build days'},{h:'Handover days'},{h:'Own build person-weeks',num:1},{h:'Own oversight person-weeks',num:1},{h:'Upkeep person-weeks a year',num:1},{h:'Months to use',num:1}],
   rows:Object.keys(b).map(k=>({cells:[`<b>${esc(b[k].l)}</b>`,...['poc','bld','hand'].map(ph=>fld(k+'|'+ph+'|0',b[k][ph][0],b[k].l+' '+ph+' low')+' to '+fld(k+'|'+ph+'|1',b[k][ph][1],b[k].l+' '+ph+' high')),...['pw','own','maint','ttv'].map(f=>fld(k+'|'+f,b[k][f],b[k].l+' '+f))]}))}):'')+'</section>';
}
function lic14Compare(o){
 const crit=lic14CritList(),m1=Math.min(...o.map(x=>x.t1)),m3=Math.min(...o.map(x=>x.t3)),base=o[0],low=(x,v)=>x.t1===v&&o.some(y=>y.t1!==v);
 const best=(x,k,v)=>x[k]===v&&o.some(y=>y[k]!==v)?` ${pill('good','Lowest total')}`:'';
 const ul=a=>`<ul class="sm lic14-ul">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
 const rows=[
  ['What it is',x=>`<span class="sm">${esc(x.sub)}</span>`],
  ['One-off cost',x=>`<b>${usd(x.oneOff)}</b>${x.range?`<div class="sm">Range ${usd(x.range.low)} to ${usd(x.range.high)} ${pill('info','Indicative')}</div>`:''}${x.lines.length?`<ul class="sm lic14-ul">${x.lines.map(l=>`<li>${esc(l[0])}: ${usd(l[1])}</li>`).join('')}</ul>`:''}`],
  ['Yearly run cost',x=>`<b>${usd(x.yearly)}</b>`],
  ['Total over 1 year',x=>`<b>${usd(x.t1)}</b>${best(x,'t1',m1)}`],
  ['Total over 3 years',x=>`<b>${usd(x.t3)}</b>${best(x,'t3',m3)}${x.isBase?'':`<div class="sm muted">${x.t3<base.t3?usd(base.t3-x.t3)+' less than':usd(x.t3-base.t3)+' more than'} ${esc(base.label.toLowerCase())}</div>`}`],
  ['Effort',x=>`${Math.round(x.effort*10)/10} person-weeks`],
  ['Time to value',x=>x.ttv?`${x.ttv} months`:'Immediate'],
  ['Break-even month',x=>x.isBase?'<span class="muted">Baseline</span>':x.be?`Month ${x.be}`:'Not within 10 years on these inputs'],
  ['Run cost that would match the baseline over 3 years',x=>x.isBase?'<span class="muted">Baseline</span>':x.runMatch==null?'Not applicable':x.runMatch<0?'Cannot match in 3 years, even at no run cost':`${usd(x.runMatch)} a year or less (now ${usd(x.yearly)})`],
  ['Risks',x=>ul(x.risks)]];
 crit.forEach((c,i)=>rows.push([c+' (compared with '+base.label.toLowerCase()+')',x=>{if(x.isBase)return '<span class="muted">Baseline</span>';const k=lic14RateKey(x),v=R14.rt[k][i];return `<select data-input="lic14-rt" data-o="${k}" data-i="${i}" aria-label="${esc(c)}, ${esc(x.label)}, compared with ${esc(base.label)}"><option value="1" ${v===1?'selected':''}>Better</option><option value="0" ${v===0?'selected':''}>Same</option><option value="-1" ${v===-1?'selected':''}>Worse</option></select>`}]));
 return tbl({label:'Options side by side',cols:[{h:'Measure'},...o.map(x=>({h:x.label}))],rows:rows.map(r=>({cells:[`<b>${esc(r[0])}</b>`,...o.map(x=>r[1](x))]}))});
}
function lic14Change(o){
 const base=o[0],wk=D.rateCard.internal*5,L=[];
 o.slice(1).forEach(x=>{
  if(x.runMatch!=null&&x.runMatch>=0)L.push(`${x.label}: its run cost would need to be ${usd(x.runMatch)} a year or less to match ${base.label.toLowerCase()} over 3 years. It is ${usd(x.yearly)} now.`);
  else if(x.runMatch!=null)L.push(`${x.label}: even at no run cost it would not match ${base.label.toLowerCase()} over 3 years, because of its one-off cost.`);
  if(x.baseMatch!=null)L.push(`If ${base.label.toLowerCase()} cost more than ${usd(x.baseMatch)} a year, ${x.label.toLowerCase()} would be cheaper over 3 years. It is ${usd(base.yearly)} now.`);
  if(x.effort>0){const ceil=x.effort+(base.t3-x.t3)/wk;
   if(x.t3<base.t3)L.push(`${x.label}: it stays cheaper over 3 years unless effort grows beyond about ${Math.round(ceil*10)/10} person-weeks (now ${Math.round(x.effort*10)/10}).`);
   else L.push(ceil>0?`${x.label}: effort would need to fall to about ${Math.round(ceil*10)/10} person-weeks (now ${Math.round(x.effort*10)/10}) to be cheaper over 3 years.`:`${x.label}: cutting effort alone would not make it cheaper over 3 years.`)}});
 L.push('A written quote, or a proof of concept result, that replaces an illustrative figure above.','The cancel-by or notice date, if one is close.','What matters to you beyond cost: control, data ownership, compliance, lock-in, and how much your team can carry (see the ratings).','Independent quotes. OmniOps sells the build and proof-of-concept services and benefits from them.');
 return L;
}
const lic14Model1=()=>lic14Model(R14.type,R14.a);
function lic14Decisions(){
 const rows=D.decisions.slice().reverse(),own=id=>id?uname(id):'None';
 return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Saved decisions</h3><p class="q">Comparisons your team has saved, with an owner and a status. Open one to load its figures.</p></div><div class="acts">${btn('Export CSV',{act:'lic14-export',id:'decisions',sm:1,icon:'download'})}</div></div>`
  +(rows.length?tbl({label:'Saved decisions',cols:[{h:'Decision'},{h:'Type'},{h:'Owner'},{h:'Status'},{h:'3-year totals'},{h:''}],rows:rows.map(d=>({cells:[`<b>${esc(d.subject)}</b><div class="muted sm">${esc(d.id)} · saved ${esc(d.createdAt)}${d.recId?' · '+esc(d.recId):''}</div>`,esc(LIC14_T[d.type]),esc(own(d.ownerId)),pill(d.status==='decided'?'good':d.status==='review'?'info':'neutral',({draft:'Draft','review':'Under review',decided:'Decided'})[d.status])+(d.chosen?`<div class="muted sm">Chose: ${esc(d.chosen)}</div>`:''),d.totals.map(x=>`${esc(x[0])}: ${usd(x[1])}`).join('<br>'),btn('Open',{act:'lic14-dec-open',id:d.id,sm:1})+' '+btn('Update status',{act:'lic14-dec-status',id:d.id,sm:1})]}))}):'<p class="muted sm">No saved decisions yet.</p>')+'</section>';
}
pages.renewreplace=()=>{
 lic14Sync();if(!R14.a)lic14Reset();
 const t=R14.type,o=lic14Model1(),base=o[0],best=o.reduce((a,b)=>b.t3<a.t3?b:a),subj=lic14Subject(),lic=t==='licence'?lic14Lic(R14.licId):null;
 const ans=best.isBase?`On these inputs, ${base.label.toLowerCase()} is the cheapest over 3 years for ${subj}, at ${usd(base.t3)}.`:`On these inputs, ${best.label.toLowerCase()} costs ${usd(base.t3-best.t3)} less than ${base.label.toLowerCase()} over 3 years for ${subj}${best.be?`, and breaks even in month ${best.be}`:''}.`;
 const poc=lic14Poc(R14.a.band),pr=lic14Phase(R14.a.band),edited=lic14Edited();
 const pick=t==='licence'?`<label class="f" for="lic14-lic" style="max-width:420px">Licence<select id="lic14-lic" data-input="lic14-lic">${D.licences.filter(lic14Third).map(l=>`<option value="${l.id}" ${l.id===R14.licId?'selected':''}>${esc(l.name)} (${usd(l.annual)} a year)</option>`).join('')}</select></label>`
  +(lic?`<p class="sm muted" style="margin:0 0 6px">Renews ${esc(lic.renewalDate)}, cancel by ${esc(lic14CancelBy(lic))}. ${lic14Pill(lic)} Your OmniOps subscription is not listed: change it with a renewal request.</p>`:''):`<label class="f" for="lic14-subj" style="max-width:420px">What are you deciding about?<input id="lic14-subj" type="text" data-input="lic14-subject" value="${esc(R14.subject)}" placeholder="${esc({cloud:'For example: move the main platform to another cloud provider',ai:'For example: an assistant for support tickets',tool:'Name of the tool'}[t])}" autocomplete="off"></label>`;
 const raise=(()=>{const gain=base.t3-best.t3;if(best.isBase)return{dis:true,why:'Keeping the baseline is cheapest over 3 years on these inputs, so there is no saving to recommend.'};
  if(RANK[me().role]<3)return{dis:true,why:`Raising a cost recommendation needs L3 or above. You are ${me().role}.`};
  const ex=D.costRecs.find(r=>r.key===lic14DecKey()&&!cmt7exp(r));if(ex)return{dis:true,why:`Already raised as ${ex.id}.`};return{dis:false,why:'',gain}})();
 return head({crumb:'Governance / Renew or replace',answer:edited.length?ans:ans.replace(/\.$/,' (illustrative figures, not yours yet).'),sub:`${esc(LIC14_TDESC[t])} Every figure is typed in by you, comes from a sample record, or is an illustrative default from the sample rate card. ${edited.length?`You have changed ${edited.length} ${plural(edited.length,'figure')}.`:'None of the defaults has been changed yet.'} OmniOps only advises: it never renews, buys, builds or moves anything by itself.`,
  actions:btn('Reset to illustrative defaults',{act:'lic14-reset',sm:1})})
 +callout('warn','<b>Disclosure.</b> OmniOps offers the proof-of-concept and build services shown here and benefits from them. Compare independent quotes too. These services are paid, and nothing starts until sales has agreed scope and price with you in writing. No market prices, provider prices or savings percentages are used: the figures are yours or are labelled illustrative.')
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>What are you deciding?</h3></div></div><div class="seg" role="group" aria-label="Decision type" style="margin-bottom:14px">${Object.keys(LIC14_T).map(k=>`<button data-act="lic14-type" data-id="${k}" aria-pressed="${t===k}">${esc(LIC14_T[k])}</button>`).join('')}</div>${pick}</section>`
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Your figures</h3><p class="q">All editable. A figure marked illustrative is a placeholder, not a market price. Replace it with your own.</p></div></div><div class="lic14-in">${lic14Fields()}</div></section>`
 +lic14Rate()
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Options side by side</h3><p class="q">Totals over 1 and 3 years. While a switch is under way the current option keeps running and is paid for. ${pill('info','Illustrative until you enter your own figures')}</p></div><div class="acts">${btn('Export CSV',{act:'lic14-export',id:'compare',sm:1,icon:'download'})}</div></div>${lic14Compare(o)}</section>`
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>What would change your decision</h3></div></div><ul class="sm" style="margin:0;padding-left:20px;display:grid;gap:6px">${lic14Change(o).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`
 +`<div class="cols even" style="margin-top:22px"><section class="panel"><div class="ph"><div><h3>Try it first: paid proof of concept</h3><p class="q">A small working version built by OmniOps experts, so you can compare it with the real thing.</p></div></div>
  <p style="margin:0 0 8px"><b>${usd(poc.low)} to ${usd(poc.high)}</b> ${pill('info','Indicative, not a quote')}</p><p class="sm muted" style="margin:0 0 10px">${poc.days[0]} to ${poc.days[1]} days of an OmniOps expert at ${usd(poc.rate)} a day plus ${poc.uplift}% for review and management, for the ${esc(D.rateCard.bands[R14.a.band].l.toLowerCase())} band. A paid service: nothing starts until sales agrees it with you in writing.</p>${btn('Request a proof of concept',{act:'lic14-poc',kind:'primary'})}</section>
  <section class="panel"><div class="ph"><div><h3>Ask OmniOps to build it</h3><p class="q">OmniOps builds and hands over the solution. The proposal is indicative.</p></div></div>
  <p style="margin:0 0 8px"><b>${usd(pr.low)} to ${usd(pr.high)}</b> ${pill('info','Indicative, not a quote')}</p><p class="sm muted" style="margin:0 0 10px">Three phases: proof of concept, build, handover. Not included: third-party fees, hosting bills, your own staff time, and a support plan unless you buy one.</p>${btn('Ask OmniOps to build it',{act:'lic14-build',kind:'primary'})}</section></div>`
 +`<div class="pacts" style="margin-top:18px">${btn('Save this decision',{act:'lic14-save',icon:'file'})}${btn('Raise as a cost recommendation',{act:'lic14-raise',dis:raise.dis,why:raise.why})}</div>`
 +lic14Decisions()+lic14ReqPanel();
};
const lic14DecKey=()=>'decision:'+R14.type+':'+lic14Subject();
const lic14Totals=o=>o.map(x=>[x.label,Math.round(x.t3)]);
/* ---------- dialogs and actions ---------- */
function lic14Request(kind,p){
 let n=D.serviceRequests.length+1,id;do{id='SRQ-'+String(n++).padStart(3,'0')}while(D.serviceRequests.some(x=>x.id===id));
 const r={id,kind,tenant:{...LIC14_TENANT},status:'new',requestedBy:S.uid,requestedByName:U(S.uid).name,createdAt:TODAYISO,history:[{at:TODAYISO,by:uname(S.uid),note:'Request created.'}],...p};
 D.serviceRequests.push(r);audit(uname(S.uid),'Service request '+kind,r.subject||r.licence||id,`${id}. Not sent outside the product.`);return r;
}
function lic14Lines(arr){return `<ul class="sm" style="margin:6px 0 12px;padding-left:20px;display:grid;gap:3px">${arr.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`}
const lic14Contact=()=>U(S.uid).name;
const lic14Context=()=>({decisionType:R14.type,licenceId:R14.type==='licence'?R14.licId:null,licence:R14.type==='licence'?lic14Subject():null,decisionId:R14.decId,subject:lic14Subject()});
const A14={
 'lic14-open':t=>{const l=lic14Lic(t.dataset.id);drawer('Licence: '+l.name,()=>lic14Body(l.id))},
 'lic14-owner':t=>{const l=lic14Lic(t.dataset.id),p=can('program.delegate');if(!p.ok){toast(p.reason);return}
  lic14Form({title:'Assign owner: '+l.name,intro:'<p class="sm muted" style="margin:0 0 14px">The owner gets the renewal reminders and can mark it renewed or not renewing.</p>',fields:[{id:'o',label:'Owner',type:'select',options:USERS.map(u=>[u.id,`${u.name} (${u.role})`]),val:l.ownerId||S.uid}],confirm:'Assign owner',
   onSubmit:v=>{l.ownerId=v.o;lic14Log(l,`${uname(S.uid)} assigned ${uname(v.o)} as owner.`,'owner assigned');render();toast('Owner assigned.')}})},
 'lic14-renewed':t=>{const l=lic14Lic(t.dataset.id),p=lic14CanAct(l);if(!p.ok){toast(p.reason);return}
  const start=lic14Days(l.renewalDate)<0?TODAYISO:l.renewalDate;
  lic14Form({title:'Mark renewed: '+l.name,intro:'<p class="sm muted" style="margin:0 0 14px">This records that a person has renewed it with the supplier. OmniOps does not renew anything. Open suggestions for this licence close.</p>',
   fields:[{id:'s',label:'New term starts on',type:'date',val:start,req:'Choose a date.'},{id:'m',label:'New term in months',type:'number',val:l.termMonths,req:'Enter the term.',check:v=>+v>=1&&+v<=120&&Number.isInteger(+v)?'':'Enter whole months from 1 to 120.'},{id:'c',label:'New cost a year ($)',type:'number',val:l.annual,req:'Enter the cost.',check:lic14Num()}],confirm:'Mark renewed',
   onSubmit:v=>{const old=l.annual,nc=+v.c,rise=old>0?Math.round((nc-old)/old*1000)/10:0;l.termMonths=+v.m;l.renewalDate=lic14Months(v.s,+v.m);l.annual=nc;l.priceRisePct=Math.max(0,rise);l.status='active';
    lic14ExpireRecs(l,'The licence was renewed.');lic14Log(l,`${uname(S.uid)} marked it renewed from ${v.s} for ${v.m} months at ${usd(nc)} a year (${rise>=0?'+':''}${rise}% against ${usd(old)}). Next renewal ${l.renewalDate}.`,'marked renewed');lic14Sync();render();toast('Marked renewed. The next renewal date is '+l.renewalDate+'.')}})},
 'lic14-notrenew':t=>{const l=lic14Lic(t.dataset.id),p=lic14CanAct(l);if(!p.ok){toast(p.reason);return}
  lic14Form({title:'Mark as not renewing: '+l.name,intro:'<p class="sm muted" style="margin:0 0 14px">This records the decision. It does not cancel anything with the supplier: a person must still give notice by '+esc(lic14CancelBy(l))+'.</p>',fields:[{id:'w',label:'Reason',type:'area',req:'Say why it is not being renewed.'}],confirm:'Mark as not renewing',kind:'danger',
   onSubmit:v=>{l.status='not-renewing';lic14ExpireRecs(l,'The licence was marked as not renewing.');lic14Log(l,`${uname(S.uid)} marked it as not renewing: ${v.w}`,'marked not renewing');render();toast('Marked as not renewing. Tell the supplier by '+lic14CancelBy(l)+'.')}})},
 'lic14-toprog':t=>{const l=lic14Lic(t.dataset.id),p=can('program.delegate');if(!p.ok){toast(p.reason);return}if(l.initiativeId){toast('Already in the cost program as '+l.initiativeId+'.');return}
  const best=lic14Recs(l).filter(r=>cmt7open(r)&&!cmt7exp(r)).reduce((m,r)=>Math.max(m,r.estimate.monthly),0);
  lic14Form({title:'Add to cost program: '+l.name,intro:'<p class="sm muted" style="margin:0 0 14px">Adds a proposed initiative to the Cost program. The target is an estimate. It counts as saved only after an L5 confirms it in billing (PRN-013).</p>',
   fields:[{id:'g',label:'Team',type:'select',options:BUS.map(b=>[b,b]),val:'Engineering'},{id:'a',label:'Target saving a month ($, estimate)',type:'number',val:Math.round(best),req:'Enter an estimate.',check:v=>+v>0?'':'Enter an estimate above zero. Open a suggestion with an estimate first.'}],confirm:'Add to cost program',
   onSubmit:v=>{const i={id:'ini-'+(D.initiatives.length+1),title:'Review licence: '+l.name,kind:'other',team:v.g,ownerId:null,dueDate:null,targetMonthly:+v.a,verifiedMonthly:null,status:'proposed',note:`From licence ${l.id}. The target is an estimate.`};
    D.initiatives.push(i);l.initiativeId=i.id;iniLog(i,`${uname(S.uid)} created it from licence ${l.id}.`);lic14Log(l,`Added to the cost program as ${i.id}.`,'added to cost program');render();toast('Added to the cost program as '+i.id+'. Hand it to an owner there.')}})},
 'lic14-link-set':t=>{const l=lic14Lic(t.dataset.id),p=lic14CanAct(l);if(!p.ok){toast(p.reason);return}
  lic14Form({title:'Set renewal link: '+l.name,intro:'<p class="sm muted" style="margin:0 0 14px">Only https links are stored. The link opens in a new tab and OmniOps sends nothing to it.</p>',fields:[{id:'u',label:'Renewal page address',type:'text',val:l.renewalUrl,req:'Enter an address.',check:v=>lic14HttpsOk(v)?'':'The address must start with https://'}],confirm:'Save link',
   onSubmit:v=>{l.renewalUrl=v.u;lic14Log(l,`${uname(S.uid)} set the renewal link.`,'renewal link set');render();toast('Renewal link saved.')}})},
 'lic14-omni':()=>{const l=lic14Lic('LIC-014');
  lic14Form({title:'Request renewal or change',intro:`${callout('plain','This goes to the OmniOps requests queue inside this product. Nothing is sent by email. OmniOps sales replies in writing.')}${kv([['Plan',esc(l.plan)],['Hosting choice',esc(l.hosting)],['Renewal date',esc(l.renewalDate)],['Users used of bought',`${l.used} of ${l.bought}`]])}<div style="height:12px"></div>`,
   fields:[{id:'c',label:'What do you want?',type:'select',options:[['renew','Renew as it is'],['seats','Change the number of users'],['plan','Change plan'],['hosting','Change hosting choice'],['end','Do not renew']],val:'renew'},{id:'d',label:'Details',type:'area',hint:'For example the number of users you want, or the hosting change.',req:'Say what you need.'},{id:'p',label:'Contact',type:'text',val:lic14Contact(),req:'Enter a contact.'}],confirm:'Submit request',
   onSubmit:v=>{const lab={renew:'Renew as it is',seats:'Change the number of users',plan:'Change plan',hosting:'Change hosting choice',end:'Do not renew'}[v.c];
    const r=lic14Request('renewal',{licenceId:l.id,licence:l.name,subject:l.name,change:v.c,changeLabel:lab,details:v.d,contact:v.p,plan:l.plan,hosting:l.hosting,renewalDate:l.renewalDate,usage:{used:l.used,bought:l.bought},indicative:null});
    lic14Log(l,`${uname(S.uid)} requested: ${lab}. Request ${r.id}.`,'renewal requested');render();toast(`Request ${r.id} submitted. Its status is New.`)}})},
 'lic14-compare':t=>{R14.type='licence';R14.licId=t.dataset.id;lic14Reset();go('renewreplace')},
 'lic14-type':t=>{R14.type=t.dataset.id;if(R14.type==='licence'&&!lic14Third(lic14Lic(R14.licId)))R14.licId='LIC-001';lic14Reset();S._keep=1;render()},
 'lic14-reset':()=>{lic14Reset();R14.subject='';render();toast('Back to the illustrative defaults.')},
 'lic14-rightsize':()=>{const l=lic14Lic(R14.licId);if(l){R14.a.seats=Math.max(1,Math.ceil(l.peak*1.1));S._keep=1;render()}},
 'lic14-rate-toggle':()=>{R14.showRate=!R14.showRate;S._keep=1;render()},
 'lic14-r-accept':t=>{const r=cmt7rec(t.dataset.id);if(RANK[me().role]<3){toast(`Accepting a cost recommendation needs L3 or above. You are ${me().role}.`);return}if(cmt7exp(r)){toast('This recommendation has expired.');return}
  lic14Form({title:'Accept: '+r.title,intro:`<p class="sm muted" style="margin:0 0 14px">This records that you agree with the advice. OmniOps does not renew, cancel, buy or build anything. Estimated saving ${usd(r.estimate.monthly)} a month, an estimate only.</p>`,fields:[{id:'n',label:'Note (optional)',type:'text'}],confirm:'Accept recommendation',
   onSubmit:v=>{r.status='accepted';r.ownerId=r.ownerId||S.uid;r.deferredUntil=null;cmt7log1(r,'accept',v.n||'Accepted as advice. Nothing is changed by OmniOps.');render();toast('Accepted. Create a cost-program initiative to track the work.')}})},
 'lic14-r-defer':t=>{const r=cmt7rec(t.dataset.id);
  lic14Form({title:'Defer: '+r.title,fields:[{id:'d',label:'Look at it again on',type:'date',val:inDays(30),req:'Choose a date.',check:lic14Future},{id:'n',label:'Why (optional)',type:'text'}],confirm:'Defer',
   onSubmit:v=>{r.status='deferred';r.deferredUntil=v.d;cmt7log1(r,'defer',`${v.n||'Deferred'} until ${v.d}.`);render();toast('Deferred.')}})},
 'lic14-r-reject':t=>{const r=cmt7rec(t.dataset.id);
  lic14Form({title:'Reject: '+r.title,fields:[{id:'w',label:'Reason for rejecting',type:'area',req:'Say why it is being rejected.'}],confirm:'Reject',kind:'danger',onSubmit:v=>{r.status='rejected';r.deferredUntil=null;cmt7log1(r,'reject',v.w);render();toast('Rejected. The reason is in the log.')}})},
 'lic14-r-handout':t=>{const r=cmt7rec(t.dataset.id),p=can('program.delegate');if(!p.ok){toast(p.reason);return}if(r.status!=='accepted'){toast('Only an accepted recommendation can be handed out.');return}
  lic14Form({title:'Create cost-program initiative',intro:`<p class="sm muted" style="margin:0 0 14px">Adds “${esc(r.title)}” to the Cost program as a proposed initiative with a target of ${usd(r.estimate.monthly)} a month. The target is an estimate; it counts as saved only after an L5 confirms it in billing.</p>`,fields:[{id:'g',label:'Team',type:'select',options:BUS.map(b=>[b,b]),val:'Engineering'}],confirm:'Create initiative',
   onSubmit:v=>{const i={id:'ini-'+(D.initiatives.length+1),title:r.title,kind:'other',team:v.g,ownerId:null,dueDate:null,targetMonthly:r.estimate.monthly,verifiedMonthly:null,status:'proposed',note:`From cost recommendation ${r.id}. The target is an estimate.`};
    D.initiatives.push(i);iniLog(i,`${uname(S.uid)} created it from cost recommendation ${r.id}.`);r.status='handed-out';r.initiativeId=i.id;cmt7log1(r,'hand-out',`Initiative ${i.id} created.`);const l=lic14Lic(r.licenceId);if(l&&!l.initiativeId)l.initiativeId=i.id;render();toast('Initiative created. Hand it to an owner in the Cost program.')}})},
 'lic14-poc':()=>{
  const c=lic14Context(),what={licence:'an in-house replacement',tool:'an in-house replacement',cloud:'one pilot workload on the other provider',ai:'an in-house AI solution to compare with the bought product'}[R14.type];
  const rng=b=>{const x=lic14Poc(b);return `<b>${usd(x.low)} to ${usd(x.high)}</b> <span class="muted">(${x.days[0]} to ${x.days[1]} days at ${usd(x.rate)} a day, plus ${x.uplift}% for review and management)</span>`};
  lic14Form({title:'Request an in-house proof of concept',intro:`${callout('warn','<b>Paid service.</b> Nothing starts until OmniOps sales has agreed the scope and price with you in writing. The charge below is <b>indicative, not a quote</b>. Nothing is sent outside this product.')}<p class="sm" style="margin:12px 0 4px">A proof of concept of ${esc(what)}. Indicative charge:</p><p id="lic14-poc-range" aria-live="polite" style="margin:0 0 6px">${rng(R14.a.band)}</p><p class="sm muted" style="margin:0 0 14px">Assumptions: sample rate card, effort band times the day range, uplift for review. No third-party fees, hosting or your own staff time. The final scope can move the price.</p>`,
   fields:[{id:'r',label:'What it replaces',type:'text',val:lic14Subject(),req:'Say what it replaces.'},{id:'m',label:'Must-have capabilities',type:'area',req:'List at least one capability.'},{id:'k',label:'Constraints',type:'area',hint:'For example data location, security rules or tools it must work with.'},{id:'b',label:'Effort band',type:'select',options:Object.keys(D.rateCard.bands).map(b=>[b,D.rateCard.bands[b].l]),val:R14.a.band},{id:'d',label:'Target date',type:'date',val:inDays(60),req:'Choose a date.',check:lic14Future},{id:'p',label:'Contact',type:'text',val:lic14Contact(),req:'Enter a contact.'}],
   ack:'I understand this is a paid service, agreed in writing by sales before any work starts, and the charge is indicative.',confirm:'Submit request',
   onReady:el=>{const s=$('#lf-b',el);s&&s.addEventListener('change',()=>{$('#lic14-poc-range',el).innerHTML=rng(s.value)})},
   onSubmit:v=>{const x=lic14Poc(v.b),rec=lic14Request('poc',{...c,subject:v.r,scope:{replaces:v.r,capabilities:v.m,constraints:v.k,targetDate:v.d,contact:v.p},band:v.b,indicative:{low:x.low,high:x.high,days:x.days,rate:x.rate,uplift:x.uplift,currency:'USD',statement:'Indicative, not a quote.',assumptions:['Sample rate card','Effort band times day range','Review uplift','No third-party fees, hosting or customer staff time']},paidService:true,agreedInWriting:false});
    render();toast(`Request ${rec.id} submitted. Its status is New. Sales agrees scope and price in writing before any work.`)}})},
 'lic14-build':()=>{
  const c=lic14Context(),L=b=>{const p=lic14Phase(b),o=lic14Model1(),om=o.find(x=>x.k==='omni');
   return `<table class="lic14-t"><thead><tr><th scope="col">Phase</th><th scope="col">Days</th><th scope="col">Indicative range</th></tr></thead><tbody>${p.phases.map(x=>`<tr><td>${esc(x.name)}</td><td>${x.days[0]} to ${x.days[1]}</td><td>${usd(x.low)} to ${usd(x.high)}</td></tr>`).join('')}<tr><th scope="row">Total</th><td></td><td><b>${usd(p.low)} to ${usd(p.high)}</b></td></tr></tbody></table><p class="sm" style="margin:8px 0">Run cost after handover: <b>${usd(om?om.yearly:0)} a year</b> for hosting, upkeep by your team and any support plan you choose (${usd(lic14n(R14.a.oSupport))} typed so far). Indicative.</p>`};
  lic14Form({title:'Ask OmniOps to build it',intro:`${callout('warn','<b>Paid service.</b> This is an <b>indicative proposal, not a quote</b>. Nothing starts until OmniOps sales has agreed scope and price with you in writing. OmniOps sells this service and benefits from it: compare independent quotes too. Nothing is sent outside this product.')}<h3 style="margin:12px 0 6px">Indicative proposal</h3><div id="lic14-prop">${L(R14.a.band)}</div>
   <h3 style="margin:12px 0 4px">What you would gain</h3>${lic14Lines(['You own the code and the data.','You can customise it to how you work.','It can use your OmniOps data.','No per-seat licence fees.','An optional support plan, priced by sales.'])}<h3 style="margin:0 0 4px">What is not included</h3>${lic14Lines(['Fees for third-party parts or services it relies on.','Cloud and hosting bills.','Your own staff time.','Data migration, training and support after handover, unless scoped or bought.','Taxes. Prices are in US dollars.'])}`,
   fields:[{id:'r',label:'What should be built',type:'text',val:lic14Subject(),req:'Say what should be built.'},{id:'m',label:'Must-have capabilities',type:'area',req:'List at least one capability.'},{id:'k',label:'Constraints',type:'area',hint:'Data location, security rules, tools it must work with.'},{id:'b',label:'Effort band',type:'select',options:Object.keys(D.rateCard.bands).map(b=>[b,D.rateCard.bands[b].l]),val:R14.a.band},{id:'d',label:'Target date',type:'date',val:inDays(120),req:'Choose a date.',check:lic14Future},{id:'p',label:'Contact',type:'text',val:lic14Contact(),req:'Enter a contact.'}],
   ack:'I understand this is a paid service, agreed in writing by sales before any work starts, and the proposal is indicative, not a quote.',confirm:'Submit request',
   onReady:el=>{const s=$('#lf-b',el);s&&s.addEventListener('change',()=>{$('#lic14-prop',el).innerHTML=L(s.value)})},
   onSubmit:v=>{const p=lic14Phase(v.b),rec=lic14Request('build',{...c,subject:v.r,scope:{builds:v.r,capabilities:v.m,constraints:v.k,targetDate:v.d,contact:v.p},band:v.b,phases:p.phases.map(x=>({name:x.name,days:x.days,low:x.low,high:x.high})),indicative:{low:p.low,high:p.high,runCostAfterHandoverYearly:Math.round(lic14Model1().find(x=>x.k==='omni').yearly),currency:'USD',statement:'Indicative, not a quote.',notIncluded:['Third-party fees','Cloud and hosting bills','Customer staff time','Data migration, training and support unless scoped or bought','Taxes']},paidService:true,agreedInWriting:false,salesLead:true});
    render();toast(`Request ${rec.id} submitted. Its status is New. Sales agrees scope and price in writing before any work.`)}})},
 'lic14-save':()=>{const o=lic14Model1(),ex=R14.decId?D.decisions.find(d=>d.id===R14.decId):null;
  lic14Form({title:ex?'Update saved decision':'Save this decision',intro:'<p class="sm muted" style="margin:0 0 14px">Saves the figures, the ratings and the totals so your team can come back to them. It changes nothing outside this product.</p>',
   fields:[{id:'o',label:'Owner',type:'select',options:USERS.map(u=>[u.id,`${u.name} (${u.role})`]),val:ex?ex.ownerId:S.uid},{id:'s',label:'Status',type:'select',options:[['draft','Draft'],['review','Under review'],['decided','Decided']],val:ex?ex.status:'draft'},{id:'c',label:'Option chosen (if decided)',type:'select',options:[['','None yet'],...o.map(x=>[x.label,x.label])],val:ex?ex.chosen:''}],confirm:'Save decision',
   onSubmit:v=>{if(v.s==='decided'&&!v.c){$('#le-c').textContent='Choose the option when the status is Decided.';return false}
    const d=ex||{id:'DCN-'+String(D.decisions.length+1).padStart(3,'0'),createdAt:TODAYISO,log:[]};Object.assign(d,{type:R14.type,subject:lic14Subject(),licenceId:R14.type==='licence'?R14.licId:null,ownerId:v.o,status:v.s,chosen:v.c,inputs:{...R14.a},ratings:JSON.parse(JSON.stringify(R14.rt)),totals:lic14Totals(o)});
    d.log.unshift({at:TODAYISO,msg:`${uname(S.uid)} saved it as ${v.s}.`});if(!ex)D.decisions.push(d);R14.decId=d.id;audit(uname(S.uid),'Decision saved',d.subject,`${d.id}, ${v.s}`);render();toast('Decision '+d.id+' saved.')}})},
 'lic14-dec-open':t=>{const d=D.decisions.find(x=>x.id===t.dataset.id);R14.type=d.type;if(d.licenceId)R14.licId=d.licenceId;R14.subject=d.type==='licence'?'':d.subject;R14.a={...d.inputs};R14.rt=JSON.parse(JSON.stringify(d.ratings));R14.decId=d.id;S._keep=0;render();window.scrollTo(0,0);toast('Loaded '+d.id+'.')},
 'lic14-dec-status':t=>{const d=D.decisions.find(x=>x.id===t.dataset.id);A14['lic14-dec-open'](t);A14['lic14-save']()},
 'lic14-raise':()=>{const o=lic14Model1(),base=o[0],best=o.reduce((a,b)=>b.t3<a.t3?b:a);if(best.isBase){toast('Keeping the baseline is cheapest, so there is nothing to recommend.');return}
  if(RANK[me().role]<3){toast(`Raising a cost recommendation needs L3 or above. You are ${me().role}.`);return}
  const key=lic14DecKey(),ex=D.costRecs.find(r=>r.key===key&&!cmt7exp(r));if(ex){toast('Already raised as '+ex.id+'.');return}
  const gain=base.t3-best.t3,monthly=gain/36,ed=lic14Edited(),subj=lic14Subject(),lic=R14.type==='licence'?lic14Lic(R14.licId):null,kind=R14.type==='licence'?'licence':'decision';
  const rec={id:'CRC-L'+String(++lic14RecN).padStart(2,'0'),kind,key,licenceId:lic?lic.id:null,licenceIds:lic?[lic.id]:[],decisionType:R14.type,decisionId:R14.decId,type:'decision',title:`${LIC14_T[R14.type]}: ${subj}. ${best.label} costs ${usd(gain)} less over 3 years`,scope:subj,why:`On the figures in Renew or replace, ${best.label.toLowerCase()} is cheaper over 3 years than ${base.label.toLowerCase()}.`,
   cand:{kind,type:'decision',licenceId:lic?lic.id:null},calc:{type:'decision',annualNow:base.yearly,annualAfter:best.yearly,risk:best.k==='replace'||best.k==='buy'?'medium':'high',be:best.be},
   evidence:o.map(x=>`${x.label}: ${usd(x.t1)} over 1 year, ${usd(x.t3)} over 3 years.`),assumptions:[`${ed.length?'You changed '+ed.length+' of the default figures.':'All figures are still illustrative defaults.'} Figures are not checked against a quote or contract.`,'Costs over 3 years include running the current option while you switch.','Effort is valued at the sample day rate for your own team.','OmniOps sells the build and proof-of-concept services and benefits from them. Compare independent quotes.','This is an estimate, never added to realized savings or to the cost program target (PRN-013).'],
   confidence:ed.length?'medium':'low',estimate:{isEstimate:true,monthly:Math.round(monthly*100)/100},ownerId:null,status:'proposed',expiresAt:inDays(45),deferredUntil:null,initiativeId:null,log:[{at:TODAYISO,by:uname(S.uid),action:'propose',note:'Raised from Renew or replace. Advisory only.'}]};
  D.costRecs.push(rec);audit(uname(S.uid),'Cost recommendation raised',rec.id,subj);const d=R14.decId&&D.decisions.find(x=>x.id===R14.decId);if(d)d.recId=rec.id;render();toast(`Raised as ${rec.id}. It is in the cost recommendations queue.`)},
 'lic14-export':t=>{const k=t.dataset.id,note=['Note','SAMPLE data. Invented for the prototype. Estimates are illustrative.'];let rows,name;
  if(k==='recs'){name='licence-suggestions';rows=[['Id','Suggestion','About','Status','Estimated saving a month USD (estimate)','Confidence','Expires'],...D.costRecs.filter(r=>r.kind==='licence').map(r=>[r.id,r.title,r.scope,CMT7_STATE[r.status][1],r.estimate.monthly,r.confidence,r.expiresAt])]}
  else if(k==='requests'){name='omniops-requests';rows=[['Id','Kind','About','Status','Indicative low USD','Indicative high USD','Created'],...lic14ReqRows().map(x=>[x.id,LIC14_RKIND[x.kind]||x.kind,x.subject||x.licence||'',(LIC14_RSTATE[x.status]||[0,x.status])[1],x.indicative?x.indicative.low:'',x.indicative?x.indicative.high:'',x.createdAt])]}
  else if(k==='decisions'){name='saved-decisions';rows=[['Id','Subject','Type','Owner','Status','Chosen','Totals over 3 years USD'],...D.decisions.map(d=>[d.id,d.subject,LIC14_T[d.type],d.ownerId?U(d.ownerId).name:'',d.status,d.chosen||'',d.totals.map(x=>x[0]+': '+x[1]).join('; ')])]}
  else{name='renew-or-replace-comparison';const o=lic14Model1();rows=[['Measure',...o.map(x=>x.label)],['One-off cost USD',...o.map(x=>Math.round(x.oneOff))],['Yearly run cost USD',...o.map(x=>Math.round(x.yearly))],['Total over 1 year USD',...o.map(x=>Math.round(x.t1))],['Total over 3 years USD',...o.map(x=>Math.round(x.t3))],['Effort person-weeks',...o.map(x=>x.effort)],['Time to value months',...o.map(x=>x.ttv)],['Break-even month',...o.map(x=>x.isBase?'Baseline':x.be||'Not within 10 years')]]}
  download(name+'.csv',csv([note,...rows]));audit(uname(S.uid),'Exported CSV',name,'Sample data');toast('Downloaded '+name+'.csv')}
};
/* typed inputs on Renew or replace */
document.addEventListener('input',e=>{const t=e.target,k=t.dataset&&t.dataset.input;if(!k||k.indexOf('lic14-')!==0)return;
 if(k==='lic14-in')R14.a[t.dataset.k]=t.value;
 else if(k==='lic14-subject')R14.subject=t.value;
 else if(k==='lic14-rate'){const p=t.dataset.k.split('|'),r=D.rateCard,v=lic14n(t.value);if(p.length===1)r[p[0]]=v;else if(p.length===2)r.bands[p[0]][p[1]]=v;else r.bands[p[0]][p[1]][+p[2]]=v}
 else return;S._keep=1;render()});
document.addEventListener('change',e=>{const t=e.target,k=t.dataset&&t.dataset.input;if(!k||k.indexOf('lic14-')!==0)return;
 if(k==='lic14-lic'){R14.licId=t.value;lic14Reset()}
 else if(k==='lic14-band'){const b=D.rateCard.bands[t.value],a=R14.a;a.band=t.value;a.bWeeks=b.pw;a.bMaint=b.maint;a.bTtv=b.ttv;a.oWeeks=R14.type==='cloud'?b.own+6:b.own;a.oTtv=b.ttv}
 else if(k==='lic14-rt'){R14.rt[t.dataset.o][+t.dataset.i]=+t.value}
 else return;S._keep=1;render()});
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[data-lic14-link]');if(!a)return;const l=lic14Lic(a.dataset.lic14Link);if(l)lic14Log(l,`${uname(S.uid)} opened the stored renewal page in a new tab.`,'renewal page opened')});
lic14Sync();
