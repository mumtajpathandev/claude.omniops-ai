'use strict';
/* Commitment coverage and cost recommendations (MASTER-PRD FUT-006, release 1.1; CMT-001 to CMT-014). All figures are illustrative SAMPLE data.
   The helpers below mirror packages/domain/src/commitments.ts (the tested version). OmniOps never buys, changes or cancels a commitment (SCP-001):
   a person does that in the cloud console. Cost recommendations are their own record, separate from engineering recommendations (ENG-002). */
const CMT7_FAMILIES={compute:'Compute',database:'Database',cache:'Cache',storage:'Storage'};
const CMT7_KIND={reservation:'Reservation','savings-plan':'Savings plan','committed-use':'Committed use'};
const CMT7_PAY={'no-upfront':'No upfront payment','partial-upfront':'Partial upfront','all-upfront':'All upfront'};
const CMT7_UP={'no-upfront':0,'partial-upfront':.5,'all-upfront':1};
const CMT7_REC_KIND={commitment:'Commitment',rightsize:'Rightsizing',idle:'Idle resource','storage-tier':'Storage tiering'};
const CMT7_STATE={proposed:['info','Proposed'],accepted:['good','Accepted'],deferred:['warn','Deferred'],rejected:['neutral','Rejected'],'handed-out':['good','Handed out']};
const CMT7_TEAM={compute:'Platform',database:'Data',cache:'Platform',storage:'Infrastructure'};
const cmt7f=n=>Math.round(n*100)/100,cmt7p=n=>Math.round(n*10)/10,cmt7sum=a=>a.reduce((x,y)=>x+y,0);
/* A deterministic daily history: a steady floor with peaks above it. */
const cmt7series=(floor,peak,n=90,seed=1)=>Array.from({length:n},(_,i)=>{const w=Math.sin(i*1.7+seed)*.5+.5,spike=(i*7+seed)%11===0?1:0;return Math.round(floor+(peak-floor)*(spike?1:w*.55))});
const CMT7_USAGE=[
 {family:'compute',samples:cmt7series(2100,3400,90,1)},
 {family:'database',samples:cmt7series(900,1250,90,3)},
 {family:'cache',samples:cmt7series(300,380,60,5)},
 {family:'storage',samples:cmt7series(520,610,90,2)}
];
/* Existing commitments. monthlyCommit is the on-demand value covered; usedMonthly is the part used. */
D.commitments=[
 {id:'HLD-1',family:'compute',kind:'savings-plan',monthlyCommit:30000,usedMonthly:27600,endDate:inDays(45)},
 {id:'HLD-2',family:'compute',kind:'reservation',monthlyCommit:12000,usedMonthly:12000,endDate:inDays(200)},
 {id:'HLD-3',family:'database',kind:'reservation',monthlyCommit:12000,usedMonthly:7800,endDate:inDays(22)},
 {id:'HLD-4',family:'storage',kind:'committed-use',monthlyCommit:9000,usedMonthly:8700,endDate:inDays(310)}
];
const cmt7steady=s=>{const v=s.filter(x=>Number.isFinite(x)&&x>=0);return v.length?Math.min(...v):0};
const cmt7avg=s=>{const v=s.filter(x=>Number.isFinite(x)&&x>=0);return v.length?cmt7sum(v)/v.length:0};
const cmt7month=u=>cmt7f(cmt7steady(u.samples)*30);
function cmt7coverage(){
  return Object.keys(CMT7_FAMILIES).map(fam=>{
    const u=CMT7_USAGE.find(x=>x.family===fam),cs=D.commitments.filter(c=>c.family===fam),steady=u?cmt7month(u):0,com=cmt7f(cmt7sum(cs.map(c=>c.monthlyCommit))),used=cmt7f(cmt7sum(cs.map(c=>c.usedMonthly)));
    return{family:fam,steady,committed:com,used,cov:steady>0?cmt7p(com/steady*100):null,util:com>0?cmt7p(used/com*100):null,uncovered:cmt7f(Math.max(0,steady-com)),over:com>steady};
  });
}
function cmt7summary(rows){
  const st=cmt7sum(rows.map(r=>r.steady)),co=cmt7sum(rows.map(r=>r.committed)),us=cmt7sum(rows.map(r=>r.used));
  return{steady:st,committed:co,cov:st>0?cmt7p(co/st*100):null,util:co>0?cmt7p(us/co*100):null,uncovered:cmt7sum(rows.map(r=>r.uncovered)),wasted:Math.max(0,co-us)};
}
function cmt7conf(samples){const v=samples.filter(x=>Number.isFinite(x)&&x>=0),a=cmt7avg(v),st=a>0?cmt7steady(v)/a:0;return v.length>=90&&st>=.8?'high':v.length>=30&&st>=.5?'medium':'low'}
function cmt7breakEven(pay,term,disc){if(!(disc>0)||disc>=100)return null;const p=1-disc/100,s=CMT7_UP[pay];return Math.round(s*term*p/(1-(1-s)*p)*10)/10}
/* Returns {ok,rec} like recommend() in the domain package. */
function cmt7recommend(c,fallPct=20){
  const u=CMT7_USAGE.find(x=>x.family===c.family);if(!u)return{ok:false,code:'NO_USAGE'};
  const base=cmt7month(u),already=cmt7sum(D.commitments.filter(e=>e.family===c.family).map(e=>e.monthlyCommit)),room=Math.max(0,base-already);
  if(room<=0)return{ok:false,code:'ALREADY_COVERED'};
  const commit=cmt7f(Math.min(c.monthlyCommit,room)),d=c.discountPct/100,monthly=cmt7f(commit*d),after=base*(1-fallPct/100),stranded=cmt7f(Math.min(commit,Math.max(0,already+commit-after))),net=cmt7f(monthly-stranded);
  const v=u.samples,conf=cmt7conf(v);
  return{ok:true,rec:{commit,sized:commit<c.monthlyCommit,monthly,annual:cmt7f(monthly*12),conf,base,avg:cmt7f(cmt7avg(v)*30),peak:Math.max(...v)*30,n:v.length,already,room,
    be:cmt7breakEven(c.payment,c.termMonths,c.discountPct),risk:net<0?'high':stranded>0?'medium':'low',stranded,net,fall:fallPct,lock:cmt7f(commit*(1-d)*c.termMonths),beUtil:cmt7p((1-d)*100),
    assumptions:[`Steady usage is the lowest of ${v.length} daily samples (${usd(base)} a month), not the average of ${usd(cmt7avg(v)*30)}.`,`The quoted discount of ${c.discountPct}% against on-demand is taken as given. It is not checked against a contract.`,`Usage stays at or above the steady level for the ${c.termMonths}-month term.`,'Sized to the uncovered steady baseline only, so peaks stay on-demand.',`Payment option: ${CMT7_PAY[c.payment].toLowerCase()}. Taxes and credits are not modelled.`]}};
}
/* Generic cost recommendation store (CMT-008): other kinds (rightsize, idle, storage-tier) can be added with the same fields. */
const cmt7mk=(id,cand,why)=>{
  const r=cmt7recommend(cand).rec;
  return{id,kind:'commitment',title:`${CMT7_KIND[cand.kind]}: commit ${usd(r.commit)} a month of ${CMT7_FAMILIES[cand.family].toLowerCase()} for ${cand.termMonths/12} ${cand.termMonths===12?'year':'years'}`,scope:CMT7_FAMILIES[cand.family],why,
    cand,calc:r,evidence:[`Steady ${CMT7_FAMILIES[cand.family].toLowerCase()} usage is ${usd(r.base)} a month, the lowest of ${r.n} days. The average is ${usd(r.avg)}.`,`Existing commitments cover ${usd(r.already)} a month, leaving ${usd(r.room)} uncovered.`],
    assumptions:r.assumptions,confidence:r.conf,estimate:{isEstimate:true,monthly:r.monthly},ownerId:null,status:'proposed',expiresAt:inDays(30),deferredUntil:null,initiativeId:null,log:[{at:TODAYISO,by:'Commitment analysis (read-only)',action:'propose',note:'Proposed from usage history. Advisory only.'}]};
};
D.costRecs=[
 cmt7mk('CRC-001',{family:'compute',kind:'savings-plan',termMonths:12,payment:'no-upfront',monthlyCommit:20000,discountPct:28},'Steady compute is not covered above the commitments you already hold.'),
 cmt7mk('CRC-002',{family:'database',kind:'reservation',termMonths:36,payment:'partial-upfront',monthlyCommit:8000,discountPct:41},'Database usage never fell below this level in 90 days.'),
 cmt7mk('CRC-003',{family:'cache',kind:'reservation',termMonths:12,payment:'all-upfront',monthlyCommit:9000,discountPct:32},'Cache has no commitment at all, and its floor is steady.')
];
const CMT7={fam:null};
const cmt7rec=id=>D.costRecs.find(r=>r.id===id);
const cmt7open=r=>r.status==='proposed'||r.status==='deferred'||r.status==='accepted';
const cmt7exp=r=>TODAYISO>r.expiresAt;
const cmt7days=to=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(TODAYISO+'T00:00:00Z'))/864e5);
function cmt7expiring(){
  return D.commitments.map(c=>({c,d:cmt7days(c.endDate)})).filter(x=>Number.isFinite(x.d)&&x.d<=90).sort((a,b)=>a.d-b.d).map(({c,d})=>{const u=c.monthlyCommit>0?cmt7p(c.usedMonthly/c.monthlyCommit*100):null;return{...c,d,util:u,lapsed:d<0,advice:u!==null&&u<80?'Used below 80%. Check the size before renewing, then renew or let it end in the cloud console.':'Renew as it is, or let it end, in the cloud console. OmniOps does not do it.'}});
}
const cmt7riskPill=r=>pill(r==='low'?'good':r==='medium'?'warn':'crit',`Risk if usage falls: ${r}`);
const cmt7be=r=>r.be===null?'No saving':r.be===0?'From month 1':`${r.be} months`;
function cmt7table(recs){
  return tbl({label:'Cost recommendations',cols:[{h:'What to change'},{h:'Why'},{h:'Estimated saving a month',num:1},{h:'Status'},{h:''}],rows:recs.map(r=>{const c=r.calc,st=CMT7_STATE[r.status];if(r.kind==='licence'||r.kind==='decision')return lic14QueueRow(r,st);return{attrs:`data-act="cmt-open" data-id="${r.id}"`,cells:[
   `<button class="rowlink" tabindex="-1">${esc(r.title)}</button><span class="sub2">${esc(CMT7_REC_KIND[r.kind])} · ${esc(CMT7_PAY[r.cand.payment])}</span>`,
   `<span class="sm">${esc(r.why)}</span>`,
   `<b>${usd(r.estimate.monthly)}</b> ${pill('info','Estimate')}<div class="muted sm">${esc(r.confidence[0].toUpperCase()+r.confidence.slice(1))} confidence · Break-even: ${esc(cmt7be(c))}</div><div style="margin-top:4px">${cmt7riskPill(c.risk)}</div>`,
   pill(st[0],st[1])+(cmt7exp(r)&&cmt7open(r)?' '+pill('crit','Expired'):'')+(r.status==='deferred'?`<div class="muted sm">Back on ${esc(r.deferredUntil)}</div>`:''),
   btn(r.status==='proposed'?'Review':'Open',{act:'cmt-open',id:r.id,sm:1,kind:r.status==='proposed'?'primary':''})]}})});
}
function cmt7log(recs){
  const rows=recs.flatMap(r=>r.log.map(l=>({...l,rid:r.id,t:r.title}))).sort((a,b)=>a.at<b.at?1:a.at>b.at?-1:0);
  return rows.length?`<div class="timeline">${rows.map(l=>`<div class="tl"><div class="t">${esc(l.at)}</div><div class="d"></div><div><b>${esc(l.rid)}</b> ${esc(l.action)} by ${esc(l.by)}. ${esc(l.note)}</div></div>`).join('')}</div>`:'<p class="muted sm">No decisions yet.</p>';
}
pages.commit=()=>{
  const rows=cmt7coverage(),s=cmt7summary(rows),open=D.costRecs.filter(r=>r.kind==='commitment'&&cmt7open(r)&&!cmt7exp(r)),est=cmt7sum(open.map(r=>r.estimate.monthly)),ex=cmt7expiring();
  const covw=r=>r.cov===null?'<span class="muted sm">No steady spend</span>':`<div style="min-width:150px">${meter([{p:r.cov,c:r.over?'var(--serious)':'var(--series)'}],`${CMT7_FAMILIES[r.family]} coverage ${r.cov} percent of steady spend`,100)}</div>`;
  return head({crumb:'Intelligence / Commitment coverage',answer:`Reserved and committed pricing covers ${s.cov}% of steady spend, and ${s.util}% of what you have committed is used. ${open.length} ${plural(open.length,'purchase could','purchases could')} save an estimated ${usd(est)} a month.`,
   sub:'OmniOps shows what is covered and what to consider. It never buys, changes or cancels a commitment: a person does that in the cloud console. Savings here are estimates, never added to realized savings. All figures are SAMPLE data.',
   actions:btn('Open cost program',{act:'go',attrs:'data-go="programs"',sm:1})})
  +ledger([
   {l:'Coverage of steady spend',v:`${s.cov}%`,n:`${usd(s.committed)} committed of ${usd(s.steady)} steady a month`,viz:meter([{p:s.cov,c:'var(--series)'}],`Coverage ${s.cov} percent`,100)},
   {l:'Utilization of commitments',v:`${s.util}%`,n:`${usd(s.wasted)} a month committed but unused`,viz:meter([{p:s.util,c:s.util<80?'var(--serious)':'var(--ok)'}],`Utilization ${s.util} percent`,100)},
   {l:'Uncovered steady spend',v:`${usd(s.uncovered)}<span class="muted" style="font-size:15px;font-weight:500">/mo</span>`,n:'Lowest usage in 90 days, not the average'},
   {l:'Estimated saving a month',v:`${usd(est)}<span class="muted" style="font-size:15px;font-weight:500">/mo</span>`,n:`${pill('info','Estimate')} if every open recommendation is followed. Not realized.`}])
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Coverage by family</h3><p class="q">The line marks 100% of steady spend. Orange means committed above steady use.</p></div></div>${tbl({label:'Coverage by family',cols:[{h:'Family'},{h:'Steady spend a month',num:1},{h:'Committed a month',num:1},{h:'Coverage'},{h:'Utilization',num:1},{h:'Uncovered a month',num:1}],rows:rows.map(r=>({cells:[`<b>${esc(CMT7_FAMILIES[r.family])}</b>`,usd(r.steady),usd(r.committed),`${covw(r)}<div class="muted sm">${r.cov===null?'':r.cov+'%'}</div>`,r.util===null?'—':`<span style="${r.util<80?'color:var(--crit-t);font-weight:600':''}">${r.util}%</span>`,usd(r.uncovered)]}))})}</section>`
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Cost recommendations</h3><p class="q">Advice for a person to act on. Accept, defer or reject each one; nothing is bought by OmniOps. Other kinds, such as rightsizing, will appear in this same queue.</p></div></div>${cmt7table(D.costRecs)}</section>`
  +`<div class="cols even" style="margin-top:22px"><section class="panel"><div class="ph"><div><h3>Commitments ending within 90 days</h3><p class="q">Renew, resize or let end in the cloud console.</p></div></div>${ex.length?tbl({label:'Expiring commitments',cols:[{h:'Commitment'},{h:'Ends'},{h:'Used',num:1},{h:'What to do'}],rows:ex.map(c=>({cells:[`<b>${esc(c.id)}</b><div class="muted sm">${esc(CMT7_FAMILIES[c.family])} · ${esc(CMT7_KIND[c.kind])} · ${usd(c.monthlyCommit)}/mo</div>`,`${esc(c.endDate)}<div>${pill(c.lapsed?'crit':c.d<=30?'warn':'neutral',c.lapsed?'Ended':c.d+' days')}</div>`,c.util===null?'—':c.util+'%',`<span class="sm">${esc(c.advice)}</span>`]}))}):'<p class="muted sm">Nothing ends within 90 days.</p>'}</section>
  <section class="panel"><div class="ph"><div><h3>Decision log</h3><p class="q">Every decision on a cost recommendation, newest first.</p></div></div>${cmt7log(D.costRecs)}</section></div>`;
};
function cmt7body(id){if(['licence','decision'].includes(cmt7rec(id).kind))return lic14RecBody(cmt7rec(id));
  const r=cmt7rec(id),c=r.calc,dlg=can('program.delegate'),lvl=RANK[me().role]>=3,live=cmt7open(r)&&!cmt7exp(r);
  const acts=[];
  if(live&&r.status!=='accepted')acts.push(btn('Accept recommendation',{act:'cmt-accept',id:r.id,kind:'primary',dis:!lvl,why:lvl?'':`Accepting a cost recommendation needs L3 or above. You are ${me().role}.`}),btn('Defer',{act:'cmt-defer',id:r.id}));
  if(live&&r.status==='accepted')acts.push(btn('Create cost-program initiative',{act:'cmt-handout',id:r.id,kind:'primary',dis:!dlg.ok,why:dlg.ok?'':dlg.reason}));
  if(live)acts.push(btn('Reject',{act:'cmt-reject',id:r.id}));
  const banner=r.status==='handed-out'?callout('good',`<b>Handed out.</b> Initiative ${esc(r.initiativeId)} is in the Cost program. Its target is this estimate; a saving counts only after billing confirms it.`)
   :r.status==='accepted'?callout('plain',`<b>Accepted as advice.</b> Nothing has been bought. A person buys it in the cloud console. ${dlg.ok?'You can create a cost-program initiative so the work is tracked.':'Creating an initiative needs L4 or above, or a tenant administrator.'}`)
   :r.status==='rejected'?callout('plain','<b>Rejected.</b> It stays in the log.'):cmt7exp(r)?callout('warn','<b>Expired.</b> Usage has moved since this was made. It needs a fresh analysis before anyone decides.')
   :callout('plain','<b>Advice only.</b> OmniOps never buys a commitment. If you accept it, a person does the purchase in the cloud console.');
  const spread=[['Lowest day (steady)',usd(c.base)],['Average',usd(c.avg)],['Highest day',usd(c.peak)]];
  return banner+`<div class="pacts" style="margin:12px 0">${acts.join('')}</div>`
   +`<h3 style="margin:8px 0 6px">What would change</h3>`+kv([['Purchase',esc(`${CMT7_KIND[r.cand.kind]}, ${r.cand.termMonths} months, ${CMT7_PAY[r.cand.payment].toLowerCase()}`)],['Family',esc(r.scope)],['Commit',`${usd(c.commit)} a month of on-demand value${c.sized?' (cut back to the uncovered steady level)':''}`],['Quoted discount',r.cand.discountPct+'% (not confirmed)'],['Expires',esc(r.expiresAt)],['Owner',r.ownerId?esc(uname(r.ownerId)):'None yet']])
   +`<h3 style="margin:16px 0 6px">Estimated saving ${pill('info','Estimate')}</h3>`+kv([['A month',`<b>${usd(c.monthly)}</b>`],['A year',usd(c.annual)],['Confidence',esc(r.confidence)],['Break-even',esc(cmt7be(c))+' (cash paid falls below on-demand)'],['Locked in over the term',usd(c.lock)],['Pays off while use stays above',c.beUtil+'% of the commitment']])
   +`<p class="muted sm" style="margin:8px 0">An estimate, not cash saved. It is never added to realized savings (PRN-013).</p>`
   +`<h3 style="margin:16px 0 6px">Risk if usage falls ${cmt7riskPill(c.risk)}</h3><p class="sm" style="margin:0 0 6px">If steady usage fell ${c.fall}%, about ${usd(c.stranded)} a month of this commitment would go unused, leaving a net ${c.net<0?'loss':'saving'} of ${usd(Math.abs(c.net))} a month.</p>`
   +`<h3 style="margin:16px 0 6px">Usage evidence</h3>`+kv(spread.concat([['Days of history',String(c.n)],['Already committed',usd(c.already)+' a month'],['Uncovered steady spend',usd(c.room)+' a month']]))
   +`<h3 style="margin:16px 0 6px">Assumptions</h3><ul class="sm" style="margin:0;padding-left:20px;display:grid;gap:4px">${r.assumptions.map(a=>`<li>${esc(a)}</li>`).join('')}</ul>`
   +`<h3 style="margin:16px 0 6px">Decision log</h3>`+cmt7log([r]);
}
const cmt7log1=(r,action,note)=>{r.log.unshift({at:TODAYISO,by:uname(S.uid),action,note});audit(uname(S.uid),'Cost recommendation '+action,r.id,note)};
const cmt7reopen=r=>{closeOverlay();render();drawer('Cost recommendation: '+r.id,()=>cmt7body(r.id))};
const A7={
 'cmt-open':t=>{const r=cmt7rec(t.dataset.id);drawer('Cost recommendation: '+r.id,()=>cmt7body(r.id))},
 'cmt-accept':t=>{const r=cmt7rec(t.dataset.id);if(RANK[me().role]<3){toast(`Accepting a cost recommendation needs L3 or above. You are ${me().role}.`);return}
   if(cmt7exp(r)){toast('This recommendation has expired.');return}
   formDialog({title:'Accept: '+r.title,intro:`<p class="sm muted" style="margin:0 0 14px">This records that you agree with the advice. OmniOps does not buy anything; a person does it in the cloud console. Estimated saving ${usd(r.estimate.monthly)} a month, an estimate only.</p>`,fields:[{id:'n',label:'Note (optional)'}],confirm:'Accept recommendation',
    onSubmit:v=>{r.status='accepted';r.ownerId=r.ownerId||S.uid;r.deferredUntil=null;cmt7log1(r,'accept',v.n||'Accepted as advice. Nothing is bought by OmniOps.');cmt7reopen(r);toast('Accepted. Create a cost-program initiative to track the work.')}})},
 'cmt-defer':t=>{const r=cmt7rec(t.dataset.id);
   formDialog({title:'Defer: '+r.title,intro:'',fields:[{id:'d',label:'Look at it again on',type:'date',val:inDays(30),required:'Choose a date.'},{id:'n',label:'Why (optional)'}],confirm:'Defer',
    onSubmit:v=>{if(v.d<=TODAYISO){toast('Choose a date after today.');return false}r.status='deferred';r.deferredUntil=v.d;cmt7log1(r,'defer',`${v.n||'Deferred'} until ${v.d}.`);cmt7reopen(r);toast('Deferred.')}})},
 'cmt-reject':t=>{const r=cmt7rec(t.dataset.id);
   formDialog({title:'Reject: '+r.title,intro:'',fields:[{id:'w',label:'Reason for rejecting',required:'Say why it is being rejected.'}],confirm:'Reject',kind:'danger',
    onSubmit:v=>{r.status='rejected';r.deferredUntil=null;cmt7log1(r,'reject',v.w);cmt7reopen(r);toast('Rejected. The reason is in the log.')}})},
 'cmt-handout':t=>{const r=cmt7rec(t.dataset.id),p=can('program.delegate');if(!p.ok){toast(p.reason);return}
   if(r.status!=='accepted'){toast('Only an accepted recommendation can be handed out.');return}
   formDialog({title:'Create cost-program initiative',intro:`<p class="sm muted" style="margin:0 0 14px">Adds “${esc(r.title)}” to the Cost program as a proposed initiative with a target of ${usd(r.estimate.monthly)} a month. The target is an estimate; it counts as saved only after an L5 confirms it in billing.</p>`,fields:[{id:'g',label:'Team',type:'select',options:BUS.map(b=>[b,b]),val:CMT7_TEAM[r.cand.family]||'Platform'}],confirm:'Create initiative',
    onSubmit:v=>{const i={id:'ini-'+(D.initiatives.length+1),title:r.title,kind:'commitment',team:v.g,ownerId:null,dueDate:null,targetMonthly:r.estimate.monthly,verifiedMonthly:null,status:'proposed',note:`From cost recommendation ${r.id}. The target is an estimate.`};
      D.initiatives.push(i);iniLog(i,`${uname(S.uid)} created it from cost recommendation ${r.id}.`);r.status='handed-out';r.initiativeId=i.id;cmt7log1(r,'hand-out',`Initiative ${i.id} created.`);cmt7reopen(r);toast('Initiative created. Hand it to an owner in the Cost program.')}})}
};
