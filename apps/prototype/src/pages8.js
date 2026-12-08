'use strict';
/* Release 1.1: Ownership and tagging (OWN-001..012, FUT-007) and Trends and team views over time (TRD-001..010, FUT-012).
   Every figure on these screens is illustrative SAMPLE data. History is seeded and deterministic; the latest month is live from the
   same functions the other screens use (tierRollup, runbookCover, programRoll, SPEND, BUDGET, ASSETS, SYSTEMS). */

/* ---------- pure helpers: mirror packages/domain/src/ownership.ts (tested there) ---------- */
const OWN8_TAGS=['owner','team','environment','costCentre','tier'];
const OWN8_TAG_L={owner:'Owner',team:'Team',environment:'Environment',costCentre:'Cost centre',tier:'Tier'};
const OWN8_NONE=['','-','—','unassigned','unknown','none','n/a'];
const own8Has=o=>o!=null&&!OWN8_NONE.includes(String(o).trim().toLowerCase());
const own8Pct=(p,t)=>t<=0?null:Math.round(Math.min(Math.max(p,0),t)/t*1000)/10;
const own8Missing=tags=>OWN8_TAGS.filter(t=>t==='owner'?!own8Has(tags[t]):!String(tags[t]==null?'':tags[t]).trim());
const trd8Delta=(cur,prev)=>{const abs=Math.round((cur-prev)*1000)/1000;return {abs,pct:prev===0?null:Math.round(abs/Math.abs(prev)*1000)/10,dir:abs>0?'up':abs<0?'down':'flat'}};
const trd8Judge=(d,good,tol=0)=>Math.abs(d)<=tol?'unchanged':((d>0)===(good==='up')?'better':'worse');
const trd8Hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
const trd8Rng=seed=>{let a=trd8Hash(seed);return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};

/* ============================================================ Ownership and tagging ============================================================ */
const OWN8={f:{tier:'all',team:'all',tag:'all'},
 /* tags that are absent on the resource at the source (sample). Cost centre is also absent for about a quarter of the rest. */
 miss:{'bastion-hosts':['team'],'vpn-gateway':['team'],'ml-notebook-shared':['team','costCentre'],'ml-datasets':['environment'],'customer-uploads':['environment','costCentre'],'reports-archive':['tier']},
 unowned:['search-svc','ci-runner','dr-replica-west','vpn-gateway','ml-notebook-shared','archive-worker','legacy-reporting-job','reports-archive','clickstream-kafka','customer-uploads','bastion-hosts','reporting-db-replica-2','ml-datasets','acme/design-system','acme/reporting-jobs','internal-lb-orders'],
 fix:{}};   /* key -> {team, costCentre} added when an owner is assigned */
(function(){const set=new Set(OWN8.unowned);ASSETS.forEach(a=>{if(set.has(a.name))a.owner='Unassigned'})})();
const own8CcOf=(key)=>'CC-'+(1000+trd8Hash('cc'+key)%90);
function own8Items(){
 const asset=a=>{const k='a:'+a.id,m=OWN8.miss[a.name]||[],fx=OWN8.fix[k]||{},tier=TIER_OF[a.crit]!=null?TIER_OF[a.crit]:null;
  const noCc=m.includes('costCentre')||(!m.length&&trd8Hash('q'+a.name)%4===0);
  const team=fx.team||(m.includes('team')||!a.bu||a.bu==='Unassigned'?'':a.bu);
  return {key:k,kind:'Asset',ref:a,name:a.name,type:a.type,team,env:a.env,tier,owner:a.owner,cost:a.cost,
   tags:{owner:a.owner,team,environment:m.includes('environment')?'':a.env,costCentre:fx.costCentre||(noCc?'':own8CcOf(k)),tier:tier==null||m.includes('tier')?'':TIER_NAME[tier]}}};
 const sys=s=>{const k='s:'+s.id,fx=OWN8.fix[k]||{},own=s.facts.ownerAssigned?s.owner:'';
  return {key:k,kind:'System',ref:s,name:s.name,type:'Tiered system',team:s.team,env:'Production',tier:s.tier,owner:own,cost:s.cost,
   tags:{owner:own,team:s.team,environment:'Production',costCentre:fx.costCentre||(trd8Hash('q'+s.name)%3===0?'':own8CcOf(k)),tier:TIER_NAME[s.tier]}}};
 return {assets:ASSETS.map(asset),systems:SYSTEMS.map(sys)};
}
function own8Stats(){
 const {assets,systems}=own8Items(),n=assets.length,owned=assets.filter(i=>own8Has(i.owner)).length;
 const full=assets.filter(i=>!own8Missing(i.tags).length).length,byTag=Object.fromEntries(OWN8_TAGS.map(t=>[t,assets.filter(i=>own8Missing(i.tags).includes(t)).length]));
 const unA=assets.filter(i=>!own8Has(i.owner)),unS=systems.filter(i=>!own8Has(i.owner));
 const amtA=unA.reduce((a,i)=>a+i.cost,0),totA=assets.reduce((a,i)=>a+i.cost,0),amtS=unS.reduce((a,i)=>a+i.cost,0);
 const orphA=unA.filter(i=>i.tier!=null&&i.tier<=1),orphS=unS.filter(i=>i.tier<=1);
 return {assets,systems,n,owned,pct:own8Pct(owned,n),full,tagPct:own8Pct(full,n),byTag,unA,unS,amtA,totA,amtS,spendPct:own8Pct(amtA,totA),orphA,orphS,orph:orphA.length+orphS.length};
}
const own8TierL=t=>t==null?'Untiered':TIER_NAME[t];
function own8Rows(st){
 return [...st.assets,...st.systems].filter(i=>{const m=own8Missing(i.tags);if(!m.length)return false;const f=OWN8.f;
  return (f.tier==='all'||(f.tier==='none'?i.tier==null:String(i.tier)===f.tier))&&(f.team==='all'||i.team===f.team||(f.team==='none'&&!i.team))&&(f.tag==='all'||m.includes(f.tag))}).sort((a,b)=>(own8Has(a.owner)-own8Has(b.owner))||((a.tier==null?9:a.tier)-(b.tier==null?9:b.tier))||b.cost-a.cost);
}
function own8Cols(){
 const dlg=can('program.delegate');
 return [
  {k:'name',h:'Item',v:i=>i.name,r:i=>`<b>${esc(i.name)}</b><div class="muted sm">${esc(i.kind)} · ${esc(i.type)}</div>`},
  {k:'tier',h:'Tier',v:i=>own8TierL(i.tier),r:i=>pill(i.tier===0?'crit':i.tier===1?'warn':'neutral',own8TierL(i.tier))},
  {k:'team',h:'Team',v:i=>i.team||'No team'},
  {k:'owner',h:'Owner',v:i=>own8Has(i.owner)?i.owner:'No owner',r:i=>own8Has(i.owner)?esc(i.owner):'<span class="urgent">No owner</span>'},
  {k:'miss',h:'Missing tags',v:i=>own8Missing(i.tags).map(t=>OWN8_TAG_L[t]).join(', '),r:i=>own8Missing(i.tags).map(t=>`<span class="own8-miss">${esc(OWN8_TAG_L[t])}</span>`).join(' ')},
  {k:'cost',h:'Cost a month',num:1,v:i=>i.cost,r:i=>usdK(i.cost)},
  {k:'act',h:'Action',v:i=>own8Has(i.owner)?'Review':'Assign owner',r:i=>`<div style="display:flex;gap:6px;flex-wrap:wrap">${own8Has(i.owner)?'':btn('Assign owner',{act:'own8-assign',id:i.key,sm:1,kind:dlg.ok?'primary':'',dis:!dlg.ok,why:dlg.ok?'':dlg.reason})}${btn('Missing tags',{act:'own8-open',id:i.key,sm:1})}</div>`}
 ];
}
function own8Select(id,label,val,opts){return `<label class="sm own8-f">${esc(label)} <select data-input="${id}" aria-label="${esc(label)}">${opts.map(([v,l])=>`<option value="${esc(v)}" ${String(val)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`}
pages.ownership=()=>{
 const st=own8Stats(),rows=own8Rows(st),dlg=can('program.delegate'),teams=[...new Set([...st.assets,...st.systems].map(i=>i.team).filter(Boolean))].sort();
 const answer=st.n?`${st.pct}% of ${N(st.n)} assets have an owner. ${usdK(st.amtA)} a month of spend has none.`:'No assets are listed yet, so ownership cannot be measured.';
 const orphNames=[...st.orphA,...st.orphS].slice(0,3).map(i=>i.name).join(', ');
 return head({crumb:'Governance / Ownership and tagging',answer,sub:`Spend nobody owns cannot be reduced, secured or retired by anyone. Every asset needs an owner and five tags: owner, team, environment, cost centre and tier. A blank or placeholder owner counts as no owner. SAMPLE data: the real estate figure comes with discovery.`,actions:btn('Export CSV',{act:'own8-export',icon:'download'})})
 +ledger([
  {l:'Ownership coverage',v:`${st.pct==null?'—':st.pct+'%'}`,n:`${N(st.owned)} of ${N(st.n)} assets have an owner`,viz:meter([{p:st.pct||0,c:'var(--ok)'}],`${st.pct} percent of assets have an owner`)},
  {l:'Required-tag coverage',v:`${st.tagPct==null?'—':st.tagPct+'%'}`,n:`${N(st.full)} of ${N(st.n)} carry all five tags. Most often missing: ${OWN8_TAG_L[OWN8_TAGS.slice().sort((a,b)=>st.byTag[b]-st.byTag[a])[0]]} (${Math.max(...Object.values(st.byTag))})`,viz:meter([{p:st.tagPct||0,c:'var(--series)'}],`${st.tagPct} percent of assets carry every required tag`)},
  {l:'Unowned spend a month',v:usdK(st.amtA),n:`${st.spendPct==null?'—':st.spendPct+'%'} of asset spend, ${st.unA.length} assets${st.unS.length?`. Plus ${usdK(st.amtS)} on ${st.unS.length} unowned system${st.unS.length>1?'s':''}`:''}`,viz:meter([{p:st.spendPct||0,c:'var(--bad)'}],`${st.spendPct} percent of asset spend has no owner`)},
  {l:'Orphaned Tier 0 and Tier 1',v:String(st.orph),n:st.orph?`No owner: ${esc(orphNames)}${st.orph>3?' and more':''}`:'Every Tier 0 and Tier 1 item has an owner'}])
 +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Assets and systems to fix</h3><p class="q">${rows.length} of them lack an owner or a required tag. Assign an owner here and the tier checklist updates at once. ${dlg.ok?'':esc(dlg.reason)}</p></div></div>
  <div class="filters" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 12px">
  ${own8Select('own8-tier','Tier',OWN8.f.tier,[['all','All tiers'],['0','Tier 0'],['1','Tier 1'],['2','Tier 2'],['3','Tier 3'],['none','Untiered']])}
  ${own8Select('own8-team','Team',OWN8.f.team,[['all','All teams'],...teams.map(t=>[t,t]),['none','No team']])}
  ${own8Select('own8-tag','Missing tag',OWN8.f.tag,[['all','Any'],...OWN8_TAGS.map(t=>[t,OWN8_TAG_L[t]])])}
  </div>
  ${rows.length?dt('own8',{label:'Assets and systems without an owner or a required tag',exportName:'ownership-and-tagging',size:10,cols:own8Cols(),rows}):`<div class="empty"><b>Nothing to fix here</b>Every item matching these filters has an owner and all five tags. Clear a filter to see more.</div>`}
  </section>`
 +`<div class="cols even" style="margin-top:22px"><section class="panel"><div class="ph"><div><h3>Fixing many at once</h3><p class="q">One by one is slow for a large estate.</p></div></div>${callout('plain','<b>Bulk fix.</b> Put the owner, team and cost centre for many assets in a spreadsheet and upload it. A second person approves it before anything changes, and you can undo it.')}<div class="pacts" style="margin-top:12px">${btn('Open Bulk uploads',{act:'go',attrs:'data-go="imports"',icon:'ext',kind:'primary'})}</div></section>
  <section class="panel"><div class="ph"><div><h3>What these numbers mean</h3><p class="q">Ownership coverage is success measure MET-002.</p></div></div><ul class="own8-defs"><li><b>Has an owner</b>: a named person or team. Blank, Unassigned, Unknown and a dash do not count.</li><li><b>Required tags</b>: owner, team, environment, cost centre, tier. An asset is complete only with all five.</li><li><b>Unowned spend</b>: the monthly cost of assets with no owner, as a share of all asset spend. Tiered systems are counted separately because their cost already includes their assets.</li><li><b>Orphaned</b>: Tier 0 or Tier 1 with no owner. They fail the owner criterion on the Tier compliance screen.</li></ul></section></div>`;
};
function own8Body(key){
 const it=[...own8Items().assets,...own8Items().systems].find(i=>i.key===key),m=own8Missing(it.tags),dlg=can('program.delegate'),un=!own8Has(it.owner);
 return callout(un&&it.tier!=null&&it.tier<=1?'crit':m.length?'warn':'good',m.length?`<b>${m.length} required tag${m.length>1?'s are':' is'} missing:</b> ${esc(m.map(t=>OWN8_TAG_L[t]).join(', '))}.${un&&it.tier!=null&&it.tier<=1?' This is a '+esc(TIER_NAME[it.tier])+' item with no owner, so it fails its tier standard.':''}`:'<b>All five required tags are present.</b>')
  +kv([['Kind',esc(it.kind+' · '+it.type)],['Tier',esc(own8TierL(it.tier))],['Team',it.team?esc(it.team):'No team'],['Owner',own8Has(it.owner)?esc(it.owner):'No owner'],['Cost a month',usdK(it.cost)]])
  +`<h3 style="margin:16px 0 6px">Required tags</h3>`+OWN8_TAGS.map(t=>{const miss=m.includes(t);return `<div class="li" style="align-items:flex-start"><div><b>${esc(OWN8_TAG_L[t])}</b><div class="muted sm">${miss?'Missing. Nothing to show here until it is set.':esc(it.tags[t])}</div></div>${pill(miss?'crit':'good',miss?'Missing':'Present')}</div>`}).join('')
  +`<div class="pacts" style="margin:14px 0">${un?btn('Assign owner',{act:'own8-assign',id:key,kind:'primary',dis:!dlg.ok,why:dlg.ok?'':dlg.reason}):''}${it.kind==='System'?btn('Open tier checklist',{act:'sys-open',id:it.ref.id}):''}${btn('Open Bulk uploads',{act:'go',attrs:'data-go="imports"',icon:'ext'})}</div>`
  +(dlg.ok?'':`<p class="why">${ico('lock',15)}<span>${esc(dlg.reason)}</span></p>`);
}
function own8Csv(){
 const st=own8Stats(),rows=own8Rows(st);
 return csv([['SAMPLE data. Assets and systems without an owner or a required tag.'],['Kind','Name','Type','Tier','Team','Owner','Missing tags','Cost a month'],...rows.map(i=>[i.kind,i.name,i.type,own8TierL(i.tier),i.team||'',own8Has(i.owner)?i.owner:'',own8Missing(i.tags).map(t=>OWN8_TAG_L[t]).join('; '),i.cost])]);
}

/* ============================================================ Trends and team views ============================================================ */
const TRD8={months:12};
const TRD8_N=12;
function trd8Short(){const e=new Date();return Array.from({length:TRD8_N},(_,i)=>new Date(e.getFullYear(),e.getMonth()-(TRD8_N-1-i),1).toLocaleDateString('en-US',{month:'short'}))}
function trd8Labels(){const e=new Date();return Array.from({length:TRD8_N},(_,i)=>{const d=new Date(e.getFullYear(),e.getMonth()-(TRD8_N-1-i),1);return d.toLocaleDateString('en-US',{month:'short',year:'2-digit'})})}
/* history drifts from `start` to the live value `now`, with seeded wobble; the last point is always the live value */
function trd8Gen(name,start,now,amp,{min=-Infinity,max=Infinity,curve=1,dp=1}={}){
 const r=trd8Rng(name),f=10**dp;
 return Array.from({length:TRD8_N},(_,i)=>{if(i===TRD8_N-1)return now;const t=i/(TRD8_N-1),v=start+(now-start)*Math.pow(t,curve)+(r()-.5)*2*amp;return Math.round(Math.min(max,Math.max(min,v))*f)/f});
}
function trd8Data(){
 const roll=tierRollup(SYSTEMS),cov=runbookCover(SYSTEMS),pr=programRoll(),os=own8Stats();
 const rbN=cov[0].systems+cov[1].systems,rb=rbN?Math.round((cov[0].inDate+cov[1].inDate)/rbN*1000)/10:0;
 const own=os.pct==null?0:os.pct;
 return {
  spend:trd8Gen('spend',SPEND_TOTAL*.86,SPEND_TOTAL,SPEND_TOTAL*.018,{dp:0,min:0}),
  budget:trd8Gen('budget',BUDGET_TOTAL*.95,BUDGET_TOTAL,BUDGET_TOTAL*.004,{dp:0,min:0}),
  saving:trd8Gen('saving',0,pr.verified,pr.verified*.06,{dp:0,min:0,curve:2.2}),
  t0:trd8Gen('t0',Math.max(0,roll[0].pct-24),roll[0].pct,3,{min:0,max:100}),
  t1:trd8Gen('t1',Math.max(0,roll[1].pct-20),roll[1].pct,3,{min:0,max:100}),
  own:trd8Gen('own',Math.max(0,own-13),own,1.4,{min:0,max:100}),
  rb:trd8Gen('rb',Math.max(0,rb-22),rb,3,{min:0,max:100})
 };
}
const trd8Pct=v=>v.toFixed(1)+'%';
const TRD8_M=[
 {key:'spend',title:'Total spend',unit:'money',good:'down',tol:1,fmt:usdK,note:'Spend over the month, all teams.'},
 {key:'saving',title:'Verified saving a month',unit:'money',good:'up',tol:0,fmt:usdK,note:'Only savings confirmed in billing count.'},
 {key:'t0',title:'Tier 0 compliance',unit:'pct',good:'up',tol:.5,fmt:trd8Pct,note:'Share of Tier 0 systems meeting their standard.'},
 {key:'t1',title:'Tier 1 compliance',unit:'pct',good:'up',tol:.5,fmt:trd8Pct,note:'Share of Tier 1 systems meeting their standard.'},
 {key:'own',title:'Ownership coverage',unit:'pct',good:'up',tol:.5,fmt:trd8Pct,note:'Share of assets with an owner (MET-002).'},
 {key:'rb',title:'Runbooks in date',unit:'pct',good:'up',tol:.5,fmt:trd8Pct,note:'Tier 0 and Tier 1 systems with a runbook reviewed in time.'}
];
/* words for a change, never colour or an arrow alone */
function trd8Change(cur,prev,m){
 const d=trd8Delta(cur,prev),tolVal=m.unit==='money'?(d.pct==null?0:d.pct):d.abs,j=trd8Judge(tolVal,m.good,m.tol);
 const arrow=d.dir==='up'?'▲':d.dir==='down'?'▼':'■';
 const size=m.unit==='money'?(d.pct==null?usdK(Math.abs(d.abs)):Math.abs(d.pct)+'%'):Math.abs(d.abs)+' point'+(Math.abs(d.abs)===1?'':'s');
 const zero=d.dir==='flat'||(m.unit==='money'&&d.pct!=null&&Math.abs(d.pct)<.05);
 const words=zero?'No change':`${d.dir==='up'?'Up':'Down'} ${size}${j==='unchanged'?', within normal movement':', '+j}`;
 return {arrow,words,cls:j==='better'?'good':j==='worse'?'bad':'flat',d,j};
}
function trd8Chart(key,data,labels,m,extra={}){
 const v=data[key].slice(-TRD8.months),lab=labels.slice(-TRD8.months),lo=Math.min(...v),hi=Math.max(...v);
 return chart(Object.assign({key:'trd8-'+key,type:'line',title:m.title,summary:`${m.title}, last ${TRD8.months} months (sample): lowest ${m.fmt(lo)}, highest ${m.fmt(hi)}, this month ${m.fmt(v[v.length-1])}.`,labels:lab,series:[{name:m.title,values:v,color:'var(--series)'}],legend:false,endLabel:true,h:170,fmt:m.fmt,tick:m.unit==='money'?m.fmt:(x=>Math.round(x)+'%')},extra));
}
function trd8TeamRows(){
 const pr=programRoll(),sys=SYSTEMS;
 return BUS.slice().sort((a,b)=>a.localeCompare(b)).map(t=>{
  const r=trd8Rng('team-'+t),g1=r(),g2=r(),g3=r(),g4=r();
  const spend=SPEND[t],spendP=Math.round(spend/(1+(g1*.12-.04)));
  const ts=pr.byTeam.find(x=>x.team===t)||{verified:0,overdue:0},sv=ts.verified,svP=sv?Math.round(sv*(.45+.5*g2)):0;
  const m=sys.filter(s=>s.tier<=3&&s.team===t),meet=m.filter(s=>verdict(s)==='meets').length,pc=m.length?Math.round(meet/m.length*1000)/10:null;
  const pcP=pc==null?null:Math.min(100,Math.max(0,Math.round(pc-(g3*20-8))));
  const od=ts.overdue,odP=Math.max(0,od+Math.round(g4*3)-1);
  return {team:t,spend,spendP,sv,svP,pc,pcP,n:m.length,od,odP};
 });
}
function trd8Cell(main,sub,c){return `<b>${main}</b><div class="muted sm">${sub}</div><div class="sm trd8-chg ${c.cls}"><span aria-hidden="true">${c.arrow}</span> ${esc(c.words)}</div>`}
pages.trends=()=>{
 const data=trd8Data(),labels=trd8Labels(),short=trd8Short(),n=TRD8.months,L=data.t0.length,sl=k=>data[k].slice(-n);
 const cur=k=>data[k][L-1],prev=k=>data[k][L-2];
 const answer=`Over the last ${n} months Tier 0 compliance went from ${sl('t0')[0]}% to ${cur('t0')}%, ownership coverage from ${sl('own')[0]}% to ${cur('own')}%, and verified saving from ${usdK(sl('saving')[0])} to ${usdK(cur('saving'))} a month.`;
 const seg=`<div class="seg" role="group" aria-label="Time range in months">${[3,6,12].map(m=>`<button data-act="trd8-range" data-id="${m}" aria-pressed="${n===m}">${m} months</button>`).join('')}</div>`;
 const tiles=['spend','saving','t0','t1','own','rb'].map(k=>{const m=TRD8_M.find(x=>x.key===k),c=trd8Change(cur(k),prev(k),m);
  return {l:m.title,v:m.fmt(cur(k)),n:`Last month ${m.fmt(prev(k))}. <span class="trd8-chg ${c.cls}"><span aria-hidden="true">${c.arrow}</span> ${esc(c.words)}</span>`,viz:k==='spend'?meter([{p:cur('spend')/Math.max(cur('spend'),cur('budget'))*100,c:'var(--series)'}],`Spend ${usdK(cur('spend'))} against budget ${usdK(cur('budget'))}`,cur('budget')/Math.max(cur('spend'),cur('budget'))*100):undefined}});
 const spendChart=()=>{const b=data.budget.slice(-n),s=sl('spend'),lab=short.slice(-n);
  return chart({key:'trd8-spend',type:'line',title:'Total spend and budget',summary:`Total spend against budget, last ${n} months (sample): spend this month ${usdK(cur('spend'))}, budget ${usdK(cur('budget'))}.`,labels:lab,series:[{name:'Spend',values:s,color:'var(--series)'},{name:'Budget',values:b,color:'var(--muted)'}],legend:[{name:'Spend',color:'var(--series)'},{name:'Budget',color:'var(--muted)'}],endLabel:false,h:170,fmt:usdK,tick:usdK})};
 const card=(key,title,qs,body,head_)=>`<section class="panel trd8-card"><div class="ph"><div><h3>${title}</h3><p class="q">${qs}</p></div><div class="acts">${tableBtn('trd8-'+key)}</div></div>${head_?`<h4 class="usg-h">${head_}</h4>`:''}${body}</section>`;
 const mt=k=>TRD8_M.find(x=>x.key===k);
 const small=`<div class="trd8-grid">
  ${card('spend','Total spend against budget','One scale: both lines are dollars a month.',spendChart(),`This month: spend <b>${usdK(cur('spend'))}</b>, budget <b>${usdK(cur('budget'))}</b>`)}
  ${['saving','t0','t1','own','rb'].map(k=>card(k,mt(k).title,mt(k).note,trd8Chart(k,data,short,mt(k),k==='saving'?{yMin:0}:{}),`This month: <b>${mt(k).fmt(cur(k))}</b>`)).join('')}</div>`;
 const tr=trd8TeamRows();
 const teamTbl=tbl({label:'Teams, this month compared with last month',cols:[{h:'Team'},{h:'Spend a month'},{h:'Verified saving a month'},{h:'Systems meeting standard'},{h:'Overdue initiatives'}],rows:tr.map(x=>{
  const cs=trd8Change(x.spend,x.spendP,mt('spend')),cv=trd8Change(x.sv,x.svP,mt('saving')),co=trd8Change(x.od,x.odP,{unit:'count',good:'down',tol:0});
  co.words=co.d.dir==='flat'?'No change':`${co.d.dir==='up'?'Up':'Down'} ${Math.abs(co.d.abs)}, ${co.j}`;
  const cc=x.pc==null?null:trd8Change(x.pc,x.pcP,mt('t0'));
  return {cells:[`<b>${esc(x.team)}</b>`,trd8Cell(usdK(x.spend),'Last month '+usdK(x.spendP),cs),trd8Cell(usdK(x.sv),'Last month '+usdK(x.svP),cv),cc?trd8Cell(trd8Pct(x.pc),`Last month ${trd8Pct(x.pcP)} (${x.n} systems)`,cc):'<span class="muted">No tiered systems</span>',trd8Cell(String(x.od),'Last month '+x.odP,co)]}})});
 const mrows=labels.map((l,i)=>({l,i})).slice(-n).map(({l,i})=>({cells:[esc(l),usdK(data.spend[i]),usdK(data.budget[i]),usdK(data.saving[i]),trd8Pct(data.t0[i]),trd8Pct(data.t1[i]),trd8Pct(data.own[i]),trd8Pct(data.rb[i])]}));
 return head({crumb:'Command / Trends and team views',answer,sub:'Month on month, so a slow slide shows before it becomes a problem. SAMPLE data: history is invented and fixed; the latest month is live and matches the other screens. Each chart has its own scale.',actions:btn('Export CSV',{act:'trd8-export',icon:'download'})})
 +`<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:18px"><span class="sm muted">Time range</span>${seg}<span class="muted sm">The last point is this month so far, compared with last month in the tiles.</span></div>`
 +ledger(tiles)
 +`<div style="height:22px"></div>`+small
 +`<section class="panel" style="margin-top:22px"><div class="ph" style="flex-wrap:wrap"><div><h3>Teams: this month and last month</h3><p class="q">Facts about teams, never about individuals. Teams are listed alphabetically: this is not a ranking and not a leaderboard. An arrow always comes with words.</p></div><div class="acts">${btn('Export CSV',{act:'trd8-export',id:'team',sm:1,icon:'download'})}</div></div>${teamTbl}</section>`
 +`<section class="panel" style="margin-top:22px"><div class="ph" style="flex-wrap:wrap"><div><h3>All measures by month</h3><p class="q">The same numbers as the charts, last ${n} months.</p></div><div class="acts">${btn('Export CSV',{act:'trd8-export',sm:1,icon:'download'})}</div></div>${tbl({label:'All measures by month',cols:['Month','Spend','Budget','Verified saving a month','Tier 0 compliance','Tier 1 compliance','Ownership coverage','Runbooks in date'].map((h,i)=>({h,num:i>0})),rows:mrows})}</section>`;
};
function trd8Csv(kind){
 const data=trd8Data(),labels=trd8Labels(),n=TRD8.months;
 if(kind==='team')return csv([['SAMPLE data. Team facts, this month and last month. Not a ranking.'],['Team','Spend this month','Spend last month','Verified saving this month','Verified saving last month','Systems meeting standard % this month','Last month','Overdue initiatives this month','Last month'],...trd8TeamRows().map(x=>[x.team,x.spend,x.spendP,x.sv,x.svP,x.pc==null?'':x.pc,x.pcP==null?'':x.pcP,x.od,x.odP])]);
 return csv([[`SAMPLE data. Last ${n} months. The final month is this month so far.`],['Month','Spend','Budget','Verified saving a month','Tier 0 compliance %','Tier 1 compliance %','Ownership coverage %','Runbooks in date %'],...labels.map((l,i)=>[l,data.spend[i],data.budget[i],data.saving[i],data.t0[i],data.t1[i],data.own[i],data.rb[i]]).slice(-n)]);
}

/* ============================================================ actions ============================================================ */
const A8={
 'own8-open':t=>{const k=t.dataset.id,it=[...own8Items().assets,...own8Items().systems].find(i=>i.key===k);if(!it)return;drawer('Tags: '+it.name,()=>own8Body(k))},
 'own8-assign':t=>{
  const k=t.dataset.id,it=[...own8Items().assets,...own8Items().systems].find(i=>i.key===k),p=can('program.delegate');
  if(!it)return;if(!p.ok){toast(p.reason);return}
  const m=own8Missing(it.tags),fields=[{id:'o',label:'Owner',type:'select',options:ownerOpts(),required:true}];
  if(m.includes('team'))fields.push({id:'t',label:'Team',type:'select',options:BUS.map(b=>[b,b]),hint:'The team tag is also missing, so set it now.'});
  if(m.includes('costCentre'))fields.push({id:'c',label:'Cost centre',type:'text',ph:'CC-1042',hint:'Optional. Leave blank to fix it later.'});
  formDialog({title:'Assign an owner: '+it.name,intro:`<p class="sm muted" style="margin:0 0 14px">${esc(it.kind)} · ${esc(own8TierL(it.tier))}. The owner is emailed. ${it.kind==='System'?'The tier checklist will show an owner.':'The inventory shows the new owner.'}</p>`,fields,confirm:'Assign owner',
   onSubmit:v=>{
    const who=U(v.o).name,fx=OWN8.fix[k]||(OWN8.fix[k]={});
    if(v.t)fx.team=v.t;if(v.c)fx.costCentre=v.c;
    if(it.kind==='System'){it.ref.owner=who;it.ref.facts.ownerAssigned=true}else it.ref.owner=who;
    audit(uname(S.uid),'Owner assigned',it.name,`${who}${v.t?', team '+v.t:''}${v.c?', cost centre '+v.c:''}. Was: no owner. ${own8TierL(it.tier)}.`);
    closeOverlay();render();toast(`${who} now owns ${it.name}.${it.kind==='System'?' Its tier checklist now passes the owner criterion.':''}`)}});
 },
 'own8-export':()=>{download('ownership-and-tagging.csv',own8Csv());audit(uname(S.uid),'Exported CSV','ownership-and-tagging','Sample data');toast('Exported (sample data).')},
 'trd8-range':t=>{TRD8.months=+t.dataset.id;S._keep=1;render();const b=$(`[data-act="trd8-range"][data-id="${TRD8.months}"]`);b&&b.focus()},
 'trd8-export':t=>{const k=t.dataset.id==='team'?'team':'all';download(k==='team'?'team-facts-this-month.csv':`trends-${TRD8.months}-months.csv`,trd8Csv(k));audit(uname(S.uid),'Exported CSV','trends','Sample data'+(k==='team'?', team view':', '+TRD8.months+' months'));toast('Exported (sample data).')}
};
document.addEventListener('change',e=>{
 const t=e.target,k=t&&t.dataset&&t.dataset.input;if(!k||k.indexOf('own8-')!==0)return;
 if(k==='own8-tier')OWN8.f.tier=t.value;else if(k==='own8-team')OWN8.f.team=t.value;else if(k==='own8-tag')OWN8.f.tag=t.value;else return;
 const dt_=DT.own8;if(dt_)dt_.page=0;S._keep=1;render();
});
