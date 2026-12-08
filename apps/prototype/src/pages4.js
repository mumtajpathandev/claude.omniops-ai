'use strict';
/* Executive scorecard, Cost program and Tier compliance (MASTER-PRD 6A: TIR, PRG, EXE). All data is illustrative SAMPLE data. */
const TODAYISO=new Date().toISOString().slice(0,10);
const inDays=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);
/* Tier is taken from Criticality (DEC-26). */
const TIER_OF={Critical:0,High:1,Medium:2,Low:3};
const TIER_NAME=['Tier 0','Tier 1','Tier 2','Tier 3'];
const TIER_MEANING=['If it is down, the business stops.','Major customer or revenue impact.','An important internal or supporting service.','Low impact.'];
/* The standard per tier (TIR-002): a number is the most days old the proof may be. */
const STANDARD={0:{owner:1,monitoring:1,oncall:1,runbook:90,slo:1,dr:180,restore:90,patching:1,security:365},1:{owner:1,monitoring:1,oncall:1,runbook:180,slo:1,dr:365,restore:180,patching:1},2:{owner:1,monitoring:1,runbook:365,restore:365},3:{owner:1,monitoring:1}};
const CRIT_LABEL={owner:'Has an owner',monitoring:'Monitored',oncall:'Has on-call cover',runbook:'Runbook reviewed in time',slo:'Meets its availability target',dr:'Disaster recovery tested in time and met its recovery time',restore:'Backup restore tested in time',patching:'No critical fixes overdue',security:'Security review in time'};
const CRIT_SHORT={owner:'No owner',monitoring:'Not monitored',oncall:'No on-call',runbook:'Runbook',slo:'Availability',dr:'DR test',restore:'Restore test',patching:'Overdue fixes',security:'Security review'};

/* tier, name, team, owner label, facts: [owner,monitoring,onCall,runbookDays,sloTarget,sloActual,drDays,drMetRto,restoreDays,overdue,securityDays], cost/month, runbook link */
const SYSTEMS=[
 [0,'Payments gateway','Payments','Priya N.',[1,1,1,40,99.99,99.995,120,true,45,0,200],118000],
 [0,'Core ledger','Payments','Marco D.',[1,1,1,200,99.99,99.99,90,true,30,0,100],96000],
 [0,'Identity and sign-in','Identity','Sofia L.',[1,1,1,60,99.99,99.97,400,true,60,1,300],64000],
 [0,'Checkout API','Platform','Aisha K.',[1,1,0,30,99.95,99.96,150,false,50,0,180],88000],
 [0,'Order events (Kafka)','Platform','Tom W.',[1,1,1,85,99.95,99.98,null,null,70,0,250],72000],
 [0,'Customer database','Data','Lena V.',[1,1,1,20,99.99,99.995,100,true,20,0,90],140000],
 [1,'Search service','Platform','Chen W.',[1,1,1,150,99.9,99.93,300,true,120,0,null],54000],
 [1,'Notification service','Platform','Omar R.',[1,1,1,300,99.9,99.95,200,true,100,2,null],31000],
 [1,'Billing jobs','Payments','Ines G.',[1,1,1,100,99.9,99.91,350,true,150,0,null],28000],
 [1,'Analytics warehouse','Analytics','Raj P.',[1,1,0,null,99.5,99.7,null,null,null,null,null],122000],
 [1,'Model serving','ML','Yuki T.',[1,1,1,170,99.9,99.6,380,true,160,0,null],98000],
 [1,'Data pipelines','Data','Lena V.',[1,1,1,60,99.9,99.92,250,true,90,0,null],76000],
 [2,'Internal admin portal','Engineering','Dara M.',[1,1,0,300,null,null,null,null,200,0,null],9000],
 [2,'Reporting service','Analytics','Raj P.',[1,0,0,400,null,null,null,null,null,0,null],14000],
 [2,'Feature store','ML','Yuki T.',[1,1,0,null,null,null,null,null,500,0,null],22000],
 [2,'Build runners','Infrastructure','Hugo B.',[1,1,0,250,null,null,null,null,300,0,null],18000],
 [3,'Sandbox clusters','Engineering','—',[0,1,0,null,null,null,null,null,null,null,null],6000],
 [3,'Demo environment','Platform','Aisha K.',[1,1,0,null,null,null,null,null,null,null,null],3000]
].map((r,i)=>{const f=r[4];return {id:'sys-'+(i+1),tier:r[0],name:r[1],team:r[2],owner:r[3],cost:r[5],runbook:f[3]==null?'':'https://runbooks.example/'+r[1].toLowerCase().replace(/[^a-z0-9]+/g,'-'),
 facts:{ownerAssigned:!!f[0],monitoring:!!f[1],onCall:!!f[2],runbookDays:f[3],sloTarget:f[4],sloActual:f[5],drDays:f[6],drMetRto:f[7],restoreDays:f[8],overdue:f[9],securityDays:f[10]}}});

const ageCheck=(days,limit,what)=>days==null?['unknown',`No ${what} on record.`]:days<=limit?['pass',`${days} days ago, limit ${limit}.`]:['fail',`${days} days ago, limit ${limit}.`];
function evaluate(s){
  const std=STANDARD[s.tier],f=s.facts,out=[];
  Object.keys(std).forEach(id=>{const lim=std[id];let r;
    if(id==='owner')r=f.ownerAssigned?['pass','An owner is assigned.']:['fail','No owner is assigned.'];
    else if(id==='monitoring')r=f.monitoring?['pass','Monitoring is in place.']:['fail','No monitoring.'];
    else if(id==='oncall')r=f.onCall?['pass','On-call rota exists.']:['fail','No on-call rota.'];
    else if(id==='runbook')r=ageCheck(f.runbookDays,lim,'runbook');
    else if(id==='slo')r=f.sloActual==null||f.sloTarget==null?['unknown','Availability is not measured.']:f.sloActual>=f.sloTarget?['pass',`${f.sloActual}% against a target of ${f.sloTarget}%.`]:['fail',`${f.sloActual}% against a target of ${f.sloTarget}%.`];
    else if(id==='dr'){r=ageCheck(f.drDays,lim,'disaster recovery test');if(r[0]==='pass'&&f.drMetRto===false)r=['fail',`Tested ${f.drDays} days ago but missed the recovery time target.`]}
    else if(id==='restore')r=ageCheck(f.restoreDays,lim,'restore test');
    else if(id==='patching')r=f.overdue==null?['unknown','Not scanned.']:f.overdue===0?['pass','None overdue.']:['fail',`${f.overdue} past the fix deadline.`];
    else r=ageCheck(f.securityDays,lim,'security review');
    out.push({id,label:CRIT_LABEL[id],status:r[0],detail:r[1]})});
  return out;
}
const verdict=s=>{const r=evaluate(s);return r.every(c=>c.status==='pass')?'meets':r.some(c=>c.status==='fail')?'fails':'unproven'};
function tierRollup(list){
  return [0,1,2,3].map(t=>{const m=list.filter(s=>s.tier===t),r={tier:t,systems:m.length,meeting:0,failing:0,unproven:0,gaps:{}};
    m.forEach(s=>{const v=verdict(s);if(v==='meets')r.meeting++;else if(v==='fails')r.failing++;else r.unproven++;evaluate(s).forEach(c=>{if(c.status!=='pass')r.gaps[c.id]=(r.gaps[c.id]||0)+1})});
    r.pct=m.length?Math.round(r.meeting/m.length*1000)/10:0;return r});
}
function runbookCover(list){return [0,1,2,3].map(t=>{const m=list.filter(s=>s.tier===t),lim=STANDARD[t].runbook;return {tier:t,systems:m.length,withRb:m.filter(s=>s.facts.runbookDays!=null).length,inDate:m.filter(s=>s.facts.runbookDays!=null&&(lim==null||s.facts.runbookDays<=lim)).length}})}

/* ---------- cost-reduction program (PRG) ---------- */
const INI_STATE={proposed:['neutral','Proposed'],assigned:['info','Assigned'],'in-progress':['info','In progress'],delivered:['warn','Delivered, awaiting billing check'],verified:['good','Verified'],cancelled:['neutral','Cancelled']};
const INI_KIND={stale:'Stale assets',rightsize:'Rightsizing',commitment:'Commitments',other:'Other'};
D.initiatives=[
 {id:'ini-1',title:'Decommission approved stale Kafka clusters',kind:'stale',team:'Platform',ownerId:'chen',dueDate:inDays(-12),targetMonthly:9200,verifiedMonthly:8700,status:'verified',billingSource:'Cloud billing export, November'},
 {id:'ini-2',title:'Rightsize analytics warehouse nodes',kind:'rightsize',team:'Analytics',ownerId:'dara',dueDate:inDays(-5),targetMonthly:18000,verifiedMonthly:null,status:'in-progress'},
 {id:'ini-3',title:'Move batch jobs to committed-use pricing',kind:'commitment',team:'Data',ownerId:'chen',dueDate:inDays(20),targetMonthly:24000,verifiedMonthly:null,status:'in-progress'},
 {id:'ini-4',title:'Shut down idle ML training clusters',kind:'stale',team:'ML',ownerId:'ben',dueDate:inDays(10),targetMonthly:15500,verifiedMonthly:null,status:'delivered'},
 {id:'ini-5',title:'Delete unattached storage volumes',kind:'stale',team:'Infrastructure',ownerId:'aisha',dueDate:inDays(-30),targetMonthly:4100,verifiedMonthly:4300,status:'verified',billingSource:'Cloud billing export, October'},
 {id:'ini-6',title:'Right-size payment gateway replicas',kind:'rightsize',team:'Payments',ownerId:null,dueDate:null,targetMonthly:12000,verifiedMonthly:null,status:'proposed'},
 {id:'ini-7',title:'Consolidate duplicate observability tools',kind:'other',team:'Engineering',ownerId:null,dueDate:null,targetMonthly:7000,verifiedMonthly:null,status:'proposed'},
 {id:'ini-8',title:'Scale down non-production at night',kind:'rightsize',team:'Platform',ownerId:'chen',dueDate:inDays(35),targetMonthly:11000,verifiedMonthly:null,status:'assigned'},
 {id:'ini-9',title:'Retire old log archive',kind:'other',team:'Identity',ownerId:null,dueDate:null,targetMonthly:3000,verifiedMonthly:null,status:'cancelled'}
];
const INI_NEXT={proposed:['assigned','cancelled'],assigned:['in-progress','proposed','cancelled'],'in-progress':['delivered','cancelled'],delivered:['verified','in-progress'],verified:[],cancelled:['proposed']};
const iniLate=i=>i.status!=='verified'&&i.status!=='cancelled'&&i.dueDate&&i.dueDate<TODAYISO;
function programRoll(){
  const live=D.initiatives.filter(i=>i.status!=='cancelled'),sum=(a,f)=>a.reduce((x,i)=>x+f(i),0),vf=i=>i.status==='verified'?(i.verifiedMonthly||0):0;
  const teams=[...new Set(live.map(i=>i.team))].sort();
  return {target:sum(live,i=>i.targetMonthly),verified:sum(live,vf),inFlight:live.filter(i=>['assigned','in-progress','delivered'].includes(i.status)).length,open:live.filter(i=>i.status==='proposed').length,overdue:live.filter(iniLate).length,
    byTeam:teams.map(t=>{const m=live.filter(i=>i.team===t);return {team:t,n:m.length,target:sum(m,i=>i.targetMonthly),verified:sum(m,vf),overdue:m.filter(iniLate).length}})};
}
D.fixes=[];   /* compliance gaps handed to an owner (TIR-006) */
const fixOf=(sid,cid)=>D.fixes.find(f=>f.sys===sid&&f.crit===cid);
const TS={tier:'all',team:'all',crit:'all'};

/* ---------- Tier compliance ---------- */
function tierSegs(){return `<div class="seg" role="group" aria-label="Filter by tier">${[['all','All tiers'],['0','Tier 0'],['1','Tier 1'],['2','Tier 2'],['3','Tier 3']].map(([v,l])=>`<button data-act="tier-filter" data-id="${v}" aria-pressed="${TS.tier===v}">${l}</button>`).join('')}</div>`}
function meetBar(r){return meter([{p:r.systems?r.meeting/r.systems*100:0,c:'var(--ok)'},{p:r.systems?r.unproven/r.systems*100:0,h:1},{p:r.systems?r.failing/r.systems*100:0,c:'var(--bad)'}],`${TIER_NAME[r.tier]}: ${r.meeting} meet the standard, ${r.unproven} unproven, ${r.failing} fail`)}
function topGap(r){const g=Object.entries(r.gaps).sort((a,b)=>b[1]-a[1])[0];return g?`${CRIT_SHORT[g[0]]} (${g[1]})`:'None'}
function standardText(t){return Object.entries(STANDARD[t]).map(([id,l])=>l===1?CRIT_LABEL[id]:`${CRIT_LABEL[id]} (${l} days)`).join('; ')}
function sysRows(list){return list.map(s=>{const v=verdict(s),ev=evaluate(s),bad=ev.filter(c=>c.status!=='pass');
  return {cells:[`<b>${esc(s.name)}</b>`,pill(s.tier===0?'crit':s.tier===1?'warn':'neutral',TIER_NAME[s.tier]),esc(s.team),esc(s.owner),v==='meets'?pill('good','Meets standard'):v==='fails'?pill('crit','Fails'):pill('warn','Unproven'),bad.length?esc(bad.map(c=>CRIT_SHORT[c.id]).join(', ')):'None',usdK(s.cost),btn(v==='meets'?'Open':'Review',{act:'sys-open',id:s.id,sm:1})]}})}
pages.tiers=()=>{
  const all=SYSTEMS,roll=tierRollup(all),cov=runbookCover(all);
  let list=all.filter(s=>(TS.tier==='all'||String(s.tier)===TS.tier)&&(TS.team==='all'||s.team===TS.team)&&(TS.crit==='all'||evaluate(s).some(c=>c.id===TS.crit&&c.status!=='pass')));
  const t0=roll[0],t1=roll[1],teams=[...new Set(all.map(s=>s.team))].sort();
  return head({crumb:'Governance / Tier compliance',answer:`${t0.meeting} of ${t0.systems} Tier 0 systems and ${t1.meeting} of ${t1.systems} Tier 1 systems meet their standard.`,sub:'Tier 0 is the most critical: if it is down, the business stops. Each tier has its own checklist. A missing proof counts as unknown, never as a pass.',actions:btn('Export CSV',{act:'tier-export',icon:'download'})})
  +`<section class="panel"><div class="ph"><div><h3>Compliance by tier</h3><p class="q">Green meets the standard, hatched is unproven, red fails. Select a tier to see its systems.</p></div></div>`
  +tbl({label:'Compliance by tier',cols:[{h:'Tier'},{h:'What it means'},{h:'Systems',num:1},{h:'Meeting the standard'},{h:'Largest gap'},{h:''}],rows:roll.map(r=>({cells:[`<b>${TIER_NAME[r.tier]}</b>`,esc(TIER_MEANING[r.tier]),String(r.systems),`<div style="display:flex;gap:10px;align-items:center;min-width:200px"><div style="flex:1">${meetBar(r)}</div><b>${r.meeting}/${r.systems}</b> <span class="muted sm">${r.pct}%</span></div>`,esc(topGap(r)),btn('Show systems',{act:'tier-filter',id:String(r.tier),sm:1})]}))})+`</section>`
  +`<div class="cols even" style="margin-top:22px"><section class="panel"><div class="ph"><div><h3>The standard for each tier</h3><p class="q">What a system must show. Limits are the most days old a proof may be.</p></div></div>${[0,1,2,3].map(t=>`<div class="li" style="align-items:flex-start"><div><b>${TIER_NAME[t]}</b><div class="muted sm">${esc(standardText(t))}</div></div></div>`).join('')}</section>
  <section class="panel"><div class="ph"><div><h3>Runbooks</h3><p class="q">Systems with a runbook, and how many were reviewed in time.</p></div></div>${tbl({label:'Runbook coverage',cols:[{h:'Tier'},{h:'Systems',num:1},{h:'Have a runbook',num:1},{h:'Reviewed in time',num:1}],rows:cov.map(c=>({cells:[`<b>${TIER_NAME[c.tier]}</b>`,String(c.systems),`${c.withRb} (${c.systems?Math.round(c.withRb/c.systems*100):0}%)`,`${c.inDate} (${c.systems?Math.round(c.inDate/c.systems*100):0}%)`]}))})}</section></div>`
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Systems</h3><p class="q">${list.length} of ${all.length} systems. Select Review to see the scorecard and hand a gap to someone.</p></div></div>
   <div class="filters" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 12px">${tierSegs()}
   <label class="sm">Team <select data-input="tier-team" aria-label="Team"><option value="all">All teams</option>${teams.map(t=>`<option ${TS.team===t?'selected':''}>${esc(t)}</option>`).join('')}</select></label>
   <label class="sm">Gap <select data-input="tier-crit" aria-label="Gap"><option value="all">Any</option>${Object.keys(CRIT_LABEL).map(c=>`<option value="${c}" ${TS.crit===c?'selected':''}>${esc(CRIT_SHORT[c])}</option>`).join('')}</select></label></div>`
   +tbl({label:'Systems and their tier compliance',cols:[{h:'System'},{h:'Tier'},{h:'Team'},{h:'Owner'},{h:'Standard'},{h:'Gaps'},{h:'Cost a month',num:1},{h:''}],rows:sysRows(list)})+`</section>`;
};
function sysBody(id){
  const s=SYSTEMS.find(x=>x.id===id),ev=evaluate(s),v=verdict(s),dlg=can('program.delegate');
  return callout(v==='meets'?'good':v==='fails'?'crit':'warn',`<b>${v==='meets'?'Meets the standard.':v==='fails'?'Does not meet the standard.':'Unproven.'}</b> ${esc(TIER_NAME[s.tier])}: ${esc(TIER_MEANING[s.tier])} ${v==='unproven'?'Some proof is missing, so it cannot be counted as meeting the standard.':''}`)
   +kv([['Team',esc(s.team)],['Owner',esc(s.owner)],['Cost a month',usdK(s.cost)],['Runbook',s.runbook?`<a href="${esc(s.runbook)}" target="_blank" rel="noopener">Open runbook</a> <span class="muted sm">reviewed ${s.facts.runbookDays} days ago</span>`:pill('warn','No runbook')]])
   +`<h3 style="margin:16px 0 6px">Checklist for ${TIER_NAME[s.tier]}</h3>`
   +ev.map(c=>{const fx=fixOf(s.id,c.id);return `<div class="li" style="align-items:flex-start"><div><b>${esc(c.label)}</b><div class="muted sm">${esc(c.detail)}</div>${fx?`<div class="sm" style="margin-top:4px">Fix: ${esc(uname(fx.owner))}, due ${esc(fx.due)}</div>`:''}</div><div style="display:flex;gap:8px;align-items:center">${pill(c.status==='pass'?'good':c.status==='fail'?'crit':'warn',c.status==='pass'?'Pass':c.status==='fail'?'Fail':'Unknown')}${c.status!=='pass'?btn(fx?'Reassign':'Hand to owner',{act:'fix-open',id:s.id,attrs:`data-crit="${c.id}"`,sm:1,dis:!dlg.ok,why:dlg.ok?'':dlg.reason}):''}</div></div>`}).join('');
}

/* ---------- Cost program ---------- */
function iniRows(list){return list.map(i=>({cells:[`<b>${esc(i.title)}</b><div class="muted sm">${esc(INI_KIND[i.kind])}</div>`,esc(i.team),i.ownerId?esc(uname(i.ownerId)):'<span class="muted">Not handed out</span>',i.dueDate?`${esc(i.dueDate)}${iniLate(i)?' '+pill('crit','Overdue'):''}`:'—',pill(...INI_STATE[i.status]),usdK(i.targetMonthly),i.status==='verified'?usdK(i.verifiedMonthly):'—',btn(i.status==='proposed'?'Hand out':'Open',{act:'ini-open',id:i.id,sm:1,kind:i.status==='proposed'&&can('program.delegate').ok?'primary':''})]}))}
pages.programs=()=>{
  const r=programRoll(),sub=D.initiatives,dlg=can('program.delegate'),pctv=r.target?Math.round(r.verified/r.target*100):0;
  return head({crumb:'Governance / Cost program',answer:`${usdK(r.verified)} a month is verified as saved against a target of ${usdK(r.target)}. ${r.overdue?`${r.overdue} initiative${r.overdue>1?'s are':' is'} overdue.`:'Nothing is overdue.'}`,sub:'Hand out cost-saving work, track it, and count a saving only when billing confirms it. Verified savings are never added to potential savings.',actions:btn('New initiative',{act:'ini-new',kind:'primary',icon:'coins',dis:!dlg.ok,why:dlg.ok?'':dlg.reason})})
  +ledger([{l:'Verified saving a month',v:usdK(r.verified),n:`${pctv}% of the target`,viz:meter([{p:pctv,c:'var(--ok)'}],'Verified against target')},{l:'Target a month',v:usdK(r.target),n:'Promised, cancelled work excluded'},{l:'In flight',v:String(r.inFlight),n:`${r.open} still waiting for an owner`},{l:'Overdue',v:String(r.overdue),n:r.overdue?'Past the due date, not verified':'None'}])
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Initiatives</h3><p class="q">Select one to hand it out, update progress or confirm the saving.</p></div></div>${tbl({label:'Cost-reduction initiatives',cols:[{h:'Initiative'},{h:'Team'},{h:'Owner'},{h:'Due'},{h:'Status'},{h:'Target a month',num:1},{h:'Verified a month',num:1},{h:''}],rows:iniRows(sub)})}</section>`
  +teamPanel(r);
};
function teamPanel(r){
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Teams</h3><p class="q">Who is delivering and who needs help. Facts only: this never ranks people.</p></div></div>${tbl({label:'Cost program by team',cols:[{h:'Team'},{h:'Initiatives',num:1},{h:'Target a month',num:1},{h:'Verified a month',num:1},{h:'Progress'},{h:'Overdue',num:1}],rows:r.byTeam.map(t=>({cells:[`<b>${esc(t.team)}</b>`,String(t.n),usdK(t.target),usdK(t.verified),`<div style="min-width:140px">${meter([{p:t.target?t.verified/t.target*100:0,c:'var(--ok)'}],`${t.team}: ${usdK(t.verified)} verified of ${usdK(t.target)}`)}</div>`,t.overdue?pill('crit',String(t.overdue)):'0']}))})}</section>`;
}
function iniBody(id){
  const i=D.initiatives.find(x=>x.id===id),dlg=can('program.delegate'),cf=can('program.confirm',{i}),mineWork=i.ownerId===S.uid||dlg.ok;
  const mv=(to,label,kind)=>btn(label,{act:'ini-move',id:i.id,attrs:`data-to="${to}"`,kind,dis:!mineWork,why:mineWork?'':'Only the owner, or someone at L4 or above, can update progress.',sm:0});
  const acts=[];
  if(i.status==='proposed'||i.status==='assigned')acts.push(btn(i.status==='proposed'?'Hand out':'Reassign',{act:'ini-delegate',id:i.id,kind:'primary',dis:!dlg.ok,why:dlg.ok?'':dlg.reason}));
  if(i.status==='assigned')acts.push(mv('in-progress','Start work'));
  if(i.status==='in-progress')acts.push(mv('delivered','Mark delivered','primary'));
  if(i.status==='delivered')acts.push(btn('Confirm the saving',{act:'ini-verify',id:i.id,kind:'primary',dis:!cf.ok,why:cf.ok?'':cf.reason}),mv('in-progress','Send back to in progress'));
  if(!['verified','cancelled'].includes(i.status))acts.push(mv('cancelled','Cancel'));
  if(i.status==='cancelled')acts.push(mv('proposed','Reopen'));
  return callout(i.status==='verified'?'good':i.status==='delivered'?'warn':'plain',`<b>${esc(INI_STATE[i.status][1])}.</b> ${{proposed:'It has no owner yet.',assigned:'Waiting for the owner to start.','in-progress':'The owner is working on it.',delivered:'The work is done. A saving counts only after an L5, who is not the owner, confirms it against billing.',verified:'Confirmed against billing.',cancelled:'This will not be done.'}[i.status]}`)
   +`<div class="pacts" style="margin:12px 0">${acts.join('')}</div>`
   +kv([['Kind',esc(INI_KIND[i.kind])],['Team',esc(i.team)],['Owner',i.ownerId?esc(uname(i.ownerId)):'Not handed out'],['Due',i.dueDate?esc(i.dueDate)+(iniLate(i)?' (overdue)':''):'—'],['Target a month',usdK(i.targetMonthly)],['Verified a month',i.status==='verified'?usdK(i.verifiedMonthly):'Not yet'],['Billing source',i.billingSource?esc(i.billingSource):'—']])
   +`<h3 style="margin:16px 0 6px">History</h3>`+((i.history||[]).length?`<div class="timeline">${i.history.map(h=>`<div class="tl"><div class="t">${esc(h.at)}</div><div class="d"></div><div>${esc(h.msg)}</div></div>`).join('')}</div>`:'<p class="muted sm">No changes yet.</p>');
}
const iniLog=(i,msg)=>{(i.history=i.history||[]).unshift({at:stamp(),msg});audit(uname(S.uid),'Cost initiative',i.title,msg)};
const ownerOpts=()=>USERS.map(u=>[u.id,`${u.name} (${u.role})`]);

/* ---------- Executive scorecard ---------- */
pages.cxo=()=>{
  const roll=tierRollup(SYSTEMS),r=programRoll(),cov=runbookCover(SYSTEMS),t0=roll[0],t1=roll[1],bu=(SPEND_TOTAL-BUDGET_TOTAL)/BUDGET_TOTAL*100;
  const rb01=cov[0].inDate+cov[1].inDate,rbn=cov[0].systems+cov[1].systems;
  const worst=SYSTEMS.filter(s=>s.tier<=1&&verdict(s)!=='meets').sort((a,b)=>a.tier-b.tier||evaluate(b).filter(c=>c.status==='fail').length-evaluate(a).filter(c=>c.status==='fail').length).slice(0,6);
  const dlg=can('program.delegate');
  return head({crumb:'Command / Executive scorecard',answer:`Spend is ${Math.abs(bu).toFixed(1)}% ${bu<=0?'under':'over'} budget, ${usdK(r.verified)} a month is verified as saved, and ${t0.meeting} of ${t0.systems} Tier 0 systems meet their standard.`,sub:'The few numbers that say whether money is well spent and the right systems are safe. Select any figure to see what is behind it, and hand work out from here.',actions:btn('Export CSV',{act:'cxo-export',icon:'download'})+btn('Export board pack',{act:'brd9-export',icon:'download'})})
  +ledger([
   {l:'Spend against budget',v:usdK(SPEND_TOTAL),n:`${bu<=0?'Under':'Over'} budget by ${Math.abs(bu).toFixed(1)}%`,viz:meter([{p:SPEND_TOTAL/Math.max(SPEND_TOTAL,BUDGET_TOTAL)*100,c:'var(--series)'}],'Spend against budget',BUDGET_TOTAL/Math.max(SPEND_TOTAL,BUDGET_TOTAL)*100),go:'finops'},
   {l:'Verified saving a month',v:usdK(r.verified),n:`Target ${usdK(r.target)}`,viz:meter([{p:r.target?r.verified/r.target*100:0,c:'var(--ok)'}],'Verified against target'),go:'programs'},
   {l:'Tier 0 meeting standard',v:`${t0.meeting}/${t0.systems}`,n:`${t0.failing} fail, ${t0.unproven} unproven`,viz:meetBar(t0),go:'tiers'},
   {l:'Tier 1 meeting standard',v:`${t1.meeting}/${t1.systems}`,n:`${t1.failing} fail, ${t1.unproven} unproven`,viz:meetBar(t1),go:'tiers'},
   {l:'Initiatives overdue',v:String(r.overdue),n:`${r.inFlight} in flight, ${r.open} without an owner`,go:'programs'},
   {l:'Runbooks in date, Tier 0 and 1',v:`${rb01}/${rbn}`,n:`${rbn?Math.round(rb01/rbn*100):0}% reviewed in time`,go:'tiers'}])
  +`<div class="cols even" style="margin-top:22px"><section class="panel"><div class="ph"><div><h3>Compliance by tier</h3><p class="q">Select a tier to see its systems.</p></div></div>${tbl({label:'Compliance by tier',cols:[{h:'Tier'},{h:'Meeting the standard'},{h:'Largest gap'}],rows:roll.map(x=>({cells:[`<b>${TIER_NAME[x.tier]}</b>`,`<div style="display:flex;gap:10px;align-items:center;min-width:180px"><div style="flex:1">${meetBar(x)}</div><b>${x.meeting}/${x.systems}</b></div>`,esc(topGap(x))]}))})}</section>
  <section class="panel"><div class="ph"><div><h3>Systems that need attention</h3><p class="q">Tier 0 and Tier 1 systems not meeting the standard.</p></div></div>${worst.length?tbl({label:'Tier 0 and 1 systems needing attention',cols:[{h:'System'},{h:'Tier'},{h:'Gaps'},{h:''}],rows:worst.map(s=>({cells:[`<b>${esc(s.name)}</b><div class="muted sm">${esc(s.team)}</div>`,TIER_NAME[s.tier],esc(evaluate(s).filter(c=>c.status!=='pass').map(c=>CRIT_SHORT[c.id]).join(', ')),btn('Review',{act:'sys-open',id:s.id,sm:1})]}))}):'<p class="muted sm">Every Tier 0 and Tier 1 system meets its standard.</p>'}</section></div>`
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Cost program by team</h3><p class="q">${dlg.ok?`${r.open} initiative${r.open===1?'':'s'} still need an owner. Open the Cost program to hand them out.`:'Facts only: this never ranks people.'}</p></div><div class="acts">${btn('Open cost program',{act:'go',attrs:'data-go="programs"',sm:1})}</div></div>${tbl({label:'Cost program by team',cols:[{h:'Team'},{h:'Target a month',num:1},{h:'Verified a month',num:1},{h:'Progress'},{h:'Overdue',num:1}],rows:r.byTeam.map(t=>({cells:[`<b>${esc(t.team)}</b>`,usdK(t.target),usdK(t.verified),`<div style="min-width:140px">${meter([{p:t.target?t.verified/t.target*100:0,c:'var(--ok)'}],`${t.team}: ${usdK(t.verified)} verified of ${usdK(t.target)}`)}</div>`,t.overdue?pill('crit',String(t.overdue)):'0']}))})}</section>`;
};

/* ---------- actions ---------- */
const A4={
 'tier-filter':t=>{TS.tier=t.dataset.id;if(S.page!=='tiers')go('tiers');else render()},
 'sys-open':t=>drawer('System: '+SYSTEMS.find(x=>x.id===t.dataset.id).name,()=>sysBody(t.dataset.id)),
 'fix-open':t=>{const s=SYSTEMS.find(x=>x.id===t.dataset.id),cid=t.dataset.crit,p=can('program.delegate');if(!p.ok){toast(p.reason);return}
   formDialog({title:`Hand “${CRIT_LABEL[cid]}” to an owner`,intro:`<p class="sm muted" style="margin:0 0 14px">${esc(s.name)} (${TIER_NAME[s.tier]}). The owner is emailed and it appears in Progress.</p>`,fields:[{id:'o',label:'Owner',type:'select',options:ownerOpts(),required:true},{id:'d',label:'Due date',type:'date',val:inDays(14),required:'Choose a due date.'}],confirm:'Hand over',
    onSubmit:v=>{D.fixes=D.fixes.filter(f=>!(f.sys===s.id&&f.crit===cid));D.fixes.push({sys:s.id,crit:cid,owner:v.o,due:v.d});audit(uname(S.uid),'Compliance gap handed out',s.name,`${CRIT_LABEL[cid]}: ${uname(v.o)}, due ${v.d}`);closeOverlay();drawer('System: '+s.name,()=>sysBody(s.id));toast(`Handed to ${U(v.o).name}. They are emailed.`)}})},
 'tier-export':()=>{download('tier-compliance.csv',csv([['System','Tier','Team','Owner','Standard','Gaps','Cost a month'],...SYSTEMS.map(s=>[s.name,TIER_NAME[s.tier],s.team,s.owner,verdict(s),evaluate(s).filter(c=>c.status!=='pass').map(c=>CRIT_SHORT[c.id]+' ('+c.status+')').join('; '),s.cost])]));toast('Exported.')},
 'cxo-export':()=>{const r=programRoll(),roll=tierRollup(SYSTEMS);download('executive-scorecard.csv',csv([['Measure','Value'],['Spend, last 30 days',SPEND_TOTAL],['Budget',BUDGET_TOTAL],['Verified saving a month',r.verified],['Program target a month',r.target],['Initiatives overdue',r.overdue],...roll.map(x=>[TIER_NAME[x.tier]+' meeting standard',`${x.meeting} of ${x.systems}`])]));toast('Exported.')},
 'ini-open':t=>drawer('Initiative: '+D.initiatives.find(x=>x.id===t.dataset.id).title,()=>iniBody(t.dataset.id)),
 'ini-delegate':t=>{const i=D.initiatives.find(x=>x.id===t.dataset.id),p=can('program.delegate');if(!p.ok){toast(p.reason);return}
   formDialog({title:'Hand out: '+i.title,intro:`<p class="sm muted" style="margin:0 0 14px">Target ${usdK(i.targetMonthly)} a month. The owner is emailed.</p>`,fields:[{id:'o',label:'Owner',type:'select',options:ownerOpts(),val:i.ownerId||'',required:true},{id:'d',label:'Due date',type:'date',val:i.dueDate||inDays(30),required:'Choose a due date.'}],confirm:'Hand out',
    onSubmit:v=>{i.ownerId=v.o;i.dueDate=v.d;i.status='assigned';iniLog(i,`${uname(S.uid)} handed it to ${uname(v.o)}, due ${v.d}.`);closeOverlay();render();drawer('Initiative: '+i.title,()=>iniBody(i.id));toast(`Handed to ${U(v.o).name}. They are emailed.`)}})},
 'ini-move':t=>{const i=D.initiatives.find(x=>x.id===t.dataset.id),to=t.dataset.to;
   if(!(i.ownerId===S.uid||can('program.delegate').ok)){toast('Only the owner, or someone at L4 or above, can update progress.');return}
   if(!INI_NEXT[i.status].includes(to)){toast(`An initiative that is ${i.status} cannot move to ${to}.`);return}
   if(to==='in-progress'||to==='delivered'||to==='proposed'){i.status=to;if(to==='proposed'){i.ownerId=null;i.dueDate=null}iniLog(i,`${uname(S.uid)} moved it to ${INI_STATE[to][1].toLowerCase()}.`);closeOverlay();render();drawer('Initiative: '+i.title,()=>iniBody(i.id));return}
   formDialog({title:'Cancel: '+i.title,intro:'',fields:[{id:'r',label:'Reason',required:true}],confirm:'Cancel initiative',kind:'danger',onSubmit:v=>{i.status='cancelled';iniLog(i,`${uname(S.uid)} cancelled it: ${v.r}`);closeOverlay();render();toast('Cancelled.')}})},
 'ini-verify':t=>{const i=D.initiatives.find(x=>x.id===t.dataset.id),p=can('program.confirm',{i});if(!p.ok){toast(p.reason);return}
   formDialog({title:'Confirm the saving: '+i.title,intro:`<p class="sm muted" style="margin:0 0 14px">Look at the billing data and enter what the monthly bill actually fell by. This counts as realized only once you confirm it. Owner: ${esc(uname(i.ownerId))}.</p>`,fields:[{id:'s',label:'Billing report that shows the reduction',hint:'For example: Cloud billing export, November',required:'Name the billing report.'},{id:'m',label:'Measured saving a month (USD)',hint:'Target was '+i.targetMonthly,required:'Enter the measured amount.'}],confirm:'Confirm saving',
    onSubmit:v=>{const m=Number(v.m);if(!Number.isFinite(m)||m<0){toast('Enter the measured monthly saving, zero or more.');return false}
      i.status='verified';i.verifiedMonthly=m;i.billingSource=v.s;iniLog(i,`${uname(S.uid)} confirmed ${usdK(m)} a month against ${v.s}.`);closeOverlay();render();toast('Confirmed. The owner is emailed.')}})},
 'ini-new':()=>{const p=can('program.delegate');if(!p.ok){toast(p.reason);return}
   formDialog({title:'New initiative',intro:'',fields:[{id:'t',label:'What will be done',required:'Describe the work.'},{id:'k',label:'Kind',type:'select',options:Object.entries(INI_KIND)},{id:'g',label:'Team',type:'select',options:BUS.map(b=>[b,b])},{id:'a',label:'Target saving a month (USD)',required:'Enter a target.'}],confirm:'Add initiative',
    onSubmit:v=>{const a=Number(v.a);if(!Number.isFinite(a)||a<=0){toast('Enter a target above zero.');return false}
      const i={id:'ini-'+(D.initiatives.length+1),title:v.t,kind:v.k,team:v.g,ownerId:null,dueDate:null,targetMonthly:a,verifiedMonthly:null,status:'proposed'};D.initiatives.push(i);iniLog(i,`${uname(S.uid)} proposed it.`);render();toast('Added. Hand it to an owner next.')}})}
};
