'use strict';
const pages={};
const INCIDENTS=[
 {id:'INC-2841',svc:'payments-api',sev:'P1',dur:'18 min',durMin:18,st:'Investigating',started:'Dec 3, 13:06',owner:'Payments on-call',note:'Elevated 5xx errors began after release 2026.12.1.'},
 {id:'INC-2838',svc:'orders-api',sev:'P2',dur:'42 min',durMin:42,st:'Mitigating',started:'Dec 3, 12:42',owner:'Platform on-call',note:'Slow queries on the order history endpoint.'},
 {id:'INC-2833',svc:'catalog-worker',sev:'P3',dur:'1 h 12 m',durMin:72,st:'Monitoring',started:'Dec 3, 12:12',owner:'Platform on-call',note:'Queue backlog is draining.'}
];
const INCIDENT_HISTORY=[
 {id:'INC-2829',svc:'identity-svc',sev:'P2',dur:'2 h 05 m',durMin:125,st:'Resolved',started:'Dec 2, 09:20',owner:'Identity on-call',note:'Login latency after a token cache eviction storm.'},
 {id:'INC-2824',svc:'orders-kafka-prod',sev:'P2',dur:'58 min',durMin:58,st:'Resolved',started:'Dec 1, 22:10',owner:'Platform on-call',note:'Consumer lag after a broker restart.'},
 {id:'INC-2817',svc:'edge-gateway',sev:'P1',dur:'31 min',durMin:31,st:'Resolved',started:'Nov 30, 14:02',owner:'SRE on-call',note:'Certificate on two nodes expired.'},
 {id:'INC-2809',svc:'search-svc',sev:'P3',dur:'4 h 20 m',durMin:260,st:'Resolved',started:'Nov 29, 03:40',owner:'Platform on-call',note:'Index rebuild slowed queries overnight.'},
 {id:'INC-2801',svc:'payments-db-primary',sev:'P1',dur:'47 min',durMin:47,st:'Resolved',started:'Nov 27, 17:15',owner:'Data on-call',note:'Failover to replica after storage latency spike.'},
 {id:'INC-2796',svc:'notification-worker',sev:'P3',dur:'1 h 40 m',durMin:100,st:'Resolved',started:'Nov 26, 10:05',owner:'Platform on-call',note:'Email provider rate limits (429) during a campaign.'},
 {id:'INC-2790',svc:'checkout-web',sev:'P2',dur:'26 min',durMin:26,st:'Resolved',started:'Nov 25, 19:48',owner:'Payments on-call',note:'Static asset cache miss after a deploy.'},
 {id:'INC-2784',svc:'analytics-warehouse',sev:'P3',dur:'3 h 10 m',durMin:190,st:'Resolved',started:'Nov 24, 06:30',owner:'Data on-call',note:'Nightly load overran its window.'},
 {id:'INC-2778',svc:'catalog-api',sev:'P2',dur:'39 min',durMin:39,st:'Resolved',started:'Nov 22, 11:20',owner:'Platform on-call',note:'Cache warm-up after a node restart caused slow responses.'},
 {id:'INC-2771',svc:'session-cache',sev:'P2',dur:'1 h 02 m',durMin:62,st:'Resolved',started:'Nov 21, 15:36',owner:'Identity on-call',note:'Memory pressure and evictions on two cache nodes.'}
];
const ALL_INC=[...INCIDENTS,...INCIDENT_HISTORY];
const SEV_RANK={P1:1,P2:2,P3:3};
const RUN_KIND={SUCCEEDED:'good',PARTIAL:'warn',FAILED:'crit',SKIPPED:'neutral',RUNNING:'info',QUEUED:'neutral',PAUSED:'neutral',TIMED_OUT:'serious',CANCELLED:'neutral',RETRY_WAIT:'serious',DEAD_LETTERED:'crit'};
const RUN_LABEL={SUCCEEDED:'Succeeded',PARTIAL:'Partial',FAILED:'Failed',SKIPPED:'Skipped',RUNNING:'Running',QUEUED:'Queued',PAUSED:'Paused',TIMED_OUT:'Timed out',CANCELLED:'Cancelled',RETRY_WAIT:'Waiting to retry',DEAD_LETTERED:'Dead-lettered'};
const runPill=s=>pill(RUN_KIND[s]||'neutral',RUN_LABEL[s]||s);
const SEV_KIND={High:'serious',Medium:'warn',Low:'neutral',P1:'crit',P2:'serious',P3:'warn'};

/* ---------- shared page helpers ---------- */
function head({crumb,answer,sub,actions}){return `<div class="phead"><div><p class="crumb">${esc(crumb)}</p><h1 id="h1" tabindex="-1">${esc(answer)}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>${actions?`<div class="pacts">${actions}</div>`:''}</div>`}
function scopeBar(extra=''){
  const opt=(v,l,cur)=>`<option value="${esc(v)}" ${String(cur)===String(v)?'selected':''}>${esc(l)}</option>`;
  return `<div class="ctx" role="group" aria-label="Scope and filters">
  <label class="vh" for="sc-bu">Business unit</label><select id="sc-bu" data-input="scope-bu">${opt('All','All business units',S.scope.bu)}${BUS.map(b=>opt(b,b,S.scope.bu)).join('')}</select>
  <label class="vh" for="sc-env">Environment</label><select id="sc-env" data-input="scope-env">${opt('All','All environments',S.scope.env)}${opt('Production','Production',S.scope.env)}${opt('Non-production','Non-production',S.scope.env)}</select>
  <label class="vh" for="sc-rng">Time range</label><select id="sc-rng" data-input="scope-range">${opt(7,'Last 7 days',S.scope.range)}${opt(30,'Last 30 days',S.scope.range)}${opt(90,'Last 90 days',S.scope.range)}</select>
  ${S.filter?`<button class="chip on" data-act="clearf">Filtered: ${esc(S.filter.lab)} ${ico('x',14)}<span class="vh">Clear filter</span></button>`:''}${extra}</div>`;
}
function ledger(items){return `<div class="ledger">${items.map(i=>{const inner=`<div class="l">${esc(i.l)}</div><div class="v">${i.v}</div><div class="n">${i.n||''}</div>${i.viz?`<div class="viz">${i.viz}</div>`:''}${i.trust||''}`;return i.go?`<button class="stat" data-act="go" data-go="${i.go}" ${i.sel?`data-sel="${esc(i.sel)}"`:''} ${i.fl?`data-dim="${i.fl[0]}" data-val="${esc(i.fl[1])}" data-lab="${esc(i.fl[2])}"`:''}>${inner}</button>`:`<div class="stat">${inner}</div>`}).join('')}</div>`}
const exportBtn=(k,label='Export CSV')=>btn(label,{act:'export',id:k,icon:'download',sm:1});
function reasonLines(list){const l=list.filter(x=>x[1]&&!x[1].ok);return l.length?l.map(x=>`<p class="why">${ico('lock',15)}<span><b>${esc(x[0])}:</b> ${esc(x[1].reason)}</span></p>`).join(''):''}

/* ---------- dashboard widgets ---------- */
const needsAttn=()=>SOURCES.filter(s=>s.status!=='ok');

/* ---------- savings card: realized | potential, over total cost ---------- */
function savingsCard(f,compact){
  const tot=SPEND_TOTAL*f,rp=REALIZED.monthly/tot*100,pp=potential()/tot*100,n=STALE.filter(c=>c.state==='APPROVED_STALE').length;
  return `<div class="sv">
  <div class="sv-top">
   <div class="sv-col"><div class="sv-l"><i class="sw real"></i>Realized ${pill('good','Verified')}</div><b class="big">${usdK(REALIZED.monthly)}<small>/mo</small></b><div class="sub">${esc(REALIZED.source)}</div></div>
   <div class="sv-div" aria-hidden="true"></div>
   <div class="sv-col"><div class="sv-l"><i class="sw pot"></i>Potential ${pill('info','Estimate')}</div><b class="big">${usdK(potential())}<small>/mo</small></b><div class="sub">${n} L5-approved stale ${plural(n,'asset')}</div></div>
  </div>
  <div class="sv-rule"></div>
  <div class="sv-total"><span>Total cost, last 30 days</span><b>${usdK(tot)}</b></div>
  ${savingsBar(f)}
  <div class="sv-axis"><span>$0</span><span>${usdK(tot)}</span></div>
  <p class="chart-sum" style="margin:8px 0 0">Drawn to scale: realized is ${rp.toFixed(1)}% and potential is ${pp.toFixed(1)}% of total cost. They are separate measures and are never added together.${rp<2||pp<2?' Thin segments are widened slightly so they stay visible.':''}</p></div>`;
}
const W={
'health-mix':()=>({body:stackbar([{label:'Healthy',value:ESTATE.healthy,color:'var(--good)',key:'healthy'},{label:'Needs review',value:ESTATE.review,color:'var(--warn)',key:'review'},{label:'Unknown',value:ESTATE.unknown,hatch:true,key:'unknown'}],{dim:'health',go:'inventory'})+`<div style="margin-top:12px">${trust({fresh:'Updated 2 min ago',cov:94})}</div><p class="chart-sum">Hatched means unknown: evidence is missing or too old. Unknown is never counted as healthy.</p>`}),
'health-trend':()=>{const n=S.scope.range,v=rangeN(HEALTH),d=(v[n-1]-v[0]).toFixed(1);return{acts:tableBtn('health-trend'),body:chart({key:'health-trend',type:'line',title:'Healthy assets',labels:dayLabels(90).slice(-n),series:[{name:'Healthy assets',values:v,color:'var(--series)'}],yMin:88,yMax:96,fmt:x=>x.toFixed(1)+'%',endLabel:true,marks:n>=14?[{i:n-9,label:'INC-2838'}]:[],h:210,summary:`Estate health is ${v[n-1].toFixed(1)}%, ${d>=0?'up':'down'} ${Math.abs(d)} points over the last ${n} days.`})}},
'spend-bu':()=>{const rows=BUS.filter(inBU).map(b=>({label:b,value:SPEND[b],key:b})).sort((a,b)=>b.value-a.value);return{body:hbar(rows,{fmt:usdK,dim:'bu',go:'finops'})+`<div style="margin-top:10px">${trust({fresh:'Billing through Dec 2',cov:98})}</div>`}},
'spend-trend':()=>{const n=S.scope.range;return{acts:tableBtn('spend-trend'),body:chart({key:'spend-trend',type:'line',title:'Daily spend',labels:dayLabels(90).slice(-n),series:[{name:'Daily spend',values:rangeN(SPENDD),color:'var(--series)'}],fmt:usdK,yw:56,endLabel:true,h:210,summary:`Daily spend is ${usdK(SPENDD[89])} today, on the actual cost basis.`})}},
'savings':()=>({body:savingsCard(BASIS[S.basis])+`<div style="margin-top:10px">${btn('How this is calculated',{act:'go',id:'finops',attrs:'data-go="finops"',sm:1,kind:'ghost'})}</div>`}),
'stale-pipe':()=>{const s=staleStats();return{body:stackbar([{label:'Candidates',value:s.CANDIDATE,color:'var(--series-lt)',key:'CANDIDATE'},{label:'Waiting for L5',value:s.PENDING_L5_APPROVAL,color:'var(--warn)',key:'PENDING_L5_APPROVAL'},{label:'Approved stale',value:s.APPROVED_STALE,color:'var(--ink2)',key:'APPROVED_STALE'},{label:'Protected',value:s.PROTECTED_NOT_STALE,color:'var(--edge)',key:'PROTECTED_NOT_STALE'}],{dim:'state',go:'stale'})+`<p class="chart-sum">A stale label is a governance record. It never stops, changes or deletes an asset.</p>`}},
'approval-age':()=>{const a=approvals(),h=x=>(x.expiresAt-nowMs())/36e5;const b=[['Under 6 hours',a.filter(x=>h(x)<6).length],['6 to 24 hours',a.filter(x=>h(x)>=6&&h(x)<24).length],['1 to 3 days',a.filter(x=>h(x)>=24&&h(x)<72).length],['Over 3 days',a.filter(x=>h(x)>=72).length]];return{body:hbar(b.map(([label,value])=>({label,value,color:label==='Under 6 hours'?'var(--crit)':undefined})),{dim:'time',go:'approvals'})+`<p class="chart-sum">Time left before each request expires. Expired requests need a new request.</p>`}},
'source-fresh':()=>{const rows=[...SOURCES].sort((a,b)=>(a.status==='ok')-(b.status==='ok')).slice(0,6);return{acts:btn('All sources',{act:'go',id:'integrations',attrs:'data-go="integrations"',sm:1,kind:'ghost'}),body:`<div class="list">${rows.map(s=>`<button class="li" data-act="go" data-go="integrations" data-sel="${s.id}"><div><b>${esc(s.name)}</b><div>${trust({fresh:s.status==='ok'?'Updated '+s.last:s.status==='error'?'Paused':s.status==='lag'?'Behind schedule':'Partial data',cov:s.cov,state:s.status==='ok'?'ok':s.status==='error'?'crit':'warn'})}</div></div>${s.status==='ok'?'':pill(s.status==='error'?'crit':'warn',s.status==='error'?'Paused':s.status==='lag'?'Behind':'Partial')}</button>`).join('')}</div>`}},
'agent-health':()=>({body:`<div class="list">${AGENTS.slice(0,6).map(a=>`<button class="li" data-act="go" data-go="agents" data-sel="${a.id}"><div><b>${esc(a.name)}</b><div class="muted sm">Last run ${esc(a.last[1])}</div></div><div style="display:flex;gap:10px;align-items:center">${spark(a.spark,a.ok<93?'var(--warn-fill)':'var(--series)',64,22)}${a.status==='paused'?pill('neutral','Paused'):runPill(a.last[0])}</div></button>`).join('')}</div>`}),
'anomalies':()=>({body:`<div class="list">${ANOM.map(a=>`<button class="li" data-act="go" data-go="finops" data-sel="${a.id}"><div><b>${esc(a.t)}</b><div class="muted sm">${esc(a.d)} · ${esc(a.bu)}</div></div>${pill(a.st==='New'?'warn':'neutral',a.st)}</button>`).join('')}</div>`}),
'findings':()=>{const open=RECS.filter(r=>r.stage<8),by=['High','Medium','Low'].map(s=>({label:s,value:open.filter(r=>r.sev===s).length,color:s==='High'?'var(--serious)':s==='Medium'?'var(--warn)':'var(--neutral-fill)',key:s}));return{body:hbar(by,{dim:'sev',go:'ai-review'})+`<p class="chart-sum">${RECS.filter(r=>r.stage===2).length} recommendations are ready for someone to request a pull request.</p>`}},
'failed-jobs':()=>{const rows=RUNS.filter(r=>['PARTIAL','FAILED','SKIPPED'].includes(r.state)).slice(0,4);return{body:rows.length?`<div class="list">${rows.map(r=>`<button class="li" data-act="go" data-go="agents" data-sel="${r.id}" data-tab="runs"><div><b>${esc(AGENTS.find(a=>a.id===r.agent).name)}</b><div class="muted sm">${esc(r.warn[0]||r.trigger)}</div></div>${runPill(r.state)}</button>`).join('')}</div>`:`<div class="empty"><b>All recent runs succeeded</b>Partial, skipped and failed runs appear here.</div>`}},
'incidents':()=>({body:`<div class="list">${INCIDENTS.map(i=>`<button class="li" data-act="go" data-go="monitoring" data-sel="${i.id}"><div><b>${i.id} · ${esc(i.svc)}</b><div class="muted sm">${esc(i.note)}</div></div><div style="text-align:right">${pill(SEV_KIND[i.sev],i.sev)}<div class="muted sm">${esc(i.dur)}</div></div></button>`).join('')}</div>`}),
'digest':()=>{const m=mine().length,d=needsAttn().length;return{body:`<div class="list"><button class="li" data-act="go" data-go="approvals"><div><b>${m} ${plural(m,'decision needs','decisions need')} you</b><div class="muted sm">${approvals().length} pending overall</div></div>${ico('chev',16)}</button><button class="li" data-act="go" data-go="integrations"><div><b>${d} ${plural(d,'source needs','sources need')} attention</b><div class="muted sm">${needsAttn().map(s=>s.name.split(' (')[0]).join(', ')}</div></div>${ico('chev',16)}</button><button class="li" data-act="go" data-go="finops"><div><b>Spend is ${Math.abs((SPEND_TOTAL-BUDGET_TOTAL)/BUDGET_TOTAL*100).toFixed(1)}% ${SPEND_TOTAL<=BUDGET_TOTAL?'under':'over'} budget</b><div class="muted sm">Forecast ${usdK(SPEND_TOTAL*1.025)} for the next 30 days</div></div>${ico('chev',16)}</button></div>`}}
};
const ANOM=[
 {id:'an1',t:'Cross-region data transfer in Payments',bu:'Payments',d:'+$18.2K over 3 days',why:'A replication job from us-east-1 to eu-west-1 started on Nov 30.',conf:'Medium',st:'New'},
 {id:'an2',t:'Idle GPU hours in ML',bu:'ML',d:'+$11.9K this month',why:'sandbox-gpu-pool has under 1% utilization. A stale request is open for it.',conf:'High',st:'Linked to a stale request'},
 {id:'an3',t:'Object storage growth in Analytics',bu:'Analytics',d:'+14% week over week',why:'Raw exports are not expiring.',conf:'Medium',st:'Acknowledged'}
];
function widgetPanel(id,size,idx,n){
  if(!WCAT[id])return '';const [t,q]=WCAT[id],r=W[id]();
  const tools=S.custom?`<div class="wtools" role="group" aria-label="Arrange ${esc(t)}">${btn('Earlier',{act:'w-move',id:id+'|-1',sm:1,icon:'chevl',dis:idx===0,why:'Already first.'})}${btn('Later',{act:'w-move',id:id+'|1',sm:1,icon:'chev',dis:idx===n-1,why:'Already last.'})}${btn(size==='l'?'Narrower':'Wider',{act:'w-size',id,sm:1,icon:'layout'})}${btn('Remove',{act:'w-remove',id,sm:1,icon:'x'})}</div>`:'';
  return `<div class="w-${size}" data-wid="${id}" ${S.custom?'draggable="true"':''}>${tools}${panel({title:esc(t),q:esc(q),acts:r.acts,body:r.body})}</div>`;
}

/* ---------- dashboard ---------- */
pages.dashboard=()=>{
  if(!S.layout)selectView(VIEWS.def);
  const m=mine(),exp=m.filter(a=>a.expiresAt-nowMs()<24*36e5).length,down=needsAttn(),hp=ESTATE.healthy/ESTATE.total*100;
  const answer=`${m.length?`${m.length} ${plural(m.length,'decision needs','decisions need')} you${exp?`, ${exp} ${exp===1?'expires':'expire'} today`:''}.`:'Nothing needs your decision right now.'} The estate is ${pc(hp)} healthy.`;
  const sub=`Evidence is ${ESTATE.freshPct}% fresh across ${SOURCES.length} sources. ${down.length?`${down.length} need attention: ${down.map(s=>s.name.split(' (')[0]).join(', ')}. `:''}<a href="#integrations" data-act="go" data-go="integrations">See source freshness</a>`;
  const std=Object.entries(STD).map(([k,v])=>`<option value="std:${k}" ${S.viewId==='std:'+k?'selected':''}>${esc(v.name)}</option>`).join('');
  const cust=VIEWS.custom.map(v=>`<option value="${v.id}" ${S.viewId===v.id?'selected':''}>${esc(v.name)}${VIEWS.def===v.id?' (default)':''}</option>`).join('');
  const missing=Object.keys(WCAT).filter(id=>!S.layout.some(x=>x.id===id));
  const L=S.layout.filter(x=>WCAT[x.id]);
  return head({crumb:'Command / Master dashboard',answer,sub,actions:exportBtn('dashboard','Export summary')})
  +scopeBar()
  +ledger([
    {l:'Assets discovered',viz:meter([{p:ESTATE.ownerPct,c:'var(--series)'}],'Owner assigned '+ESTATE.ownerPct+' percent'),v:N(ESTATE.total),n:`${ESTATE.ownerPct}% have an owner`,trust:trust({fresh:'Updated 2 min ago',cov:94}),go:'inventory'},
    {l:'Healthy',viz:meter([{p:ESTATE.healthy/ESTATE.total*100,c:'var(--good)'},{p:ESTATE.review/ESTATE.total*100,c:'var(--warn)'},{p:ESTATE.unknown/ESTATE.total*100,h:1}],'Healthy, needs review and unknown shares'),v:pc(hp),n:`${N(ESTATE.healthy)} of ${N(ESTATE.total)} assets`,trust:trust({fresh:'Updated 2 min ago',cov:96}),go:'inventory',fl:['health','healthy','Healthy']},
    {l:'Potential savings',viz:savingsBar(BASIS[S.basis],{h:1}),v:`${usdK(potential())}<span class="muted" style="font-size:15px;font-weight:500">/mo</span>`,n:`Estimate · realized so far: ${usdK(REALIZED.monthly)}/mo verified`,trust:trust({fresh:'Billing through Dec 2',cov:98}),go:'finops'},
    {l:'Decisions pending',viz:meter([{p:approvals().length?mine().length/approvals().length*100:0,c:'var(--ink)'}],'Share of pending decisions that are yours'),v:approvals().length,n:`${m.length} for you`,trust:trust({fresh:'Updated just now'}),go:'approvals'}
  ])
  +`<div class="locked">${ico('lock',18)}<div><b>Required by your organization.</b> A stale label never changes an asset. Agents cannot delete, change infrastructure, merge, deploy or roll back. Every consequential change needs a person's approval.</div></div>`
  +`<div class="ctx" style="justify-content:space-between;margin:4px 0 14px"><div class="pacts"><label class="vh" for="viewsel">Dashboard view</label><select id="viewsel" data-input="view"><optgroup label="Standard views">${std}</optgroup>${cust?`<optgroup label="My views">${cust}</optgroup>`:''}</select>${S.dirty?pill('warn','Unsaved changes'):''}</div>
  <div class="pacts">${S.custom?`${btn('Save view',{act:'v-save',icon:'check',sm:1,kind:'primary'})}${btn('Set as default',{act:'v-default',icon:'star',sm:1,dis:S.viewId===VIEWS.def,why:'This view is already your default.'})}${btn('Duplicate',{act:'v-dup',icon:'copy',sm:1})}${(()=>{const p=can('view.share');return btn('Share',{act:'v-share',icon:'share',sm:1,dis:!p.ok,why:p.reason})})()}${btn('Reset to standard',{act:'v-reset',icon:'undo',sm:1})}${btn('Done',{act:'v-done',sm:1,kind:'ghost'})}`:btn('Customize',{act:'v-custom',icon:'sliders',sm:1})}</div></div>`
  +(S.custom&&missing.length?`<div class="panel" style="margin-bottom:16px"><div class="ph"><div><h3>Add a widget</h3><p class="q">Each widget keeps your permissions and data scope.</p></div></div><div class="pacts">${missing.map(id=>btn(WCAT[id][0],{act:'w-add',id,icon:'plus',sm:1})).join('')}</div></div>`:'')
  +`<div class="wgrid" id="wgrid">${L.map((x,i)=>widgetPanel(x.id,x.size,i,L.length)).join('')}</div>`
  +(S.custom?`<p class="muted sm" style="margin-top:14px">Drag a widget, or use Earlier and Later, to rearrange. Changes stay on this device until you save the view.</p>`:'');
};

/* ---------- stale governance ---------- */
function covSummary(c){const done=Object.values(c.coverage).filter(v=>v==='COMPLETE').length,con=c.ev.filter(e=>e[1]==='contradicts').length;return `${c.conf}% confidence. ${done} of ${COVTYPES.length} evidence types have complete coverage${con?`, and ${con} ${plural(con,'item contradicts','items contradict')} the stale case`:''}.`}
function staleSummary(c){
  const ini=c.initiator&&U(c.initiator);
  if(c.state==='PENDING_L5_APPROVAL')return `${uname(c.initiator)} started this request. It waits for ${ini.role==='L5'?`an L5 other than ${ini.name}`:'an L5 decision'}. It expires in ${fmtLeft(NOW0+c.expiresH*36e5)}.`;
  if(c.state==='CANDIDATE')return c.rejected?'A previous request was rejected. Starting another uses a new evidence snapshot.':'The Stale Evidence Assessment agent recommended this asset. Nobody has started a request.';
  if(c.state==='APPROVED_STALE')return 'Approved as stale. This is a governance label: the asset itself is unchanged.';
  return `Protected: ${c.protect}. Excluded from stale scans and savings until an L5 unlocks it.`;
}
function staleActionList(c){
  const P=(a)=>can(a,{c});
  return {CANDIDATE:[['initiate','Start stale request','primary',P('stale.initiate')],['protect','Mark Not stale / Protect','',P('stale.protect')]],
   UNASSESSED:[['initiate','Start stale request','primary',P('stale.initiate')],['protect','Mark Not stale / Protect','',P('stale.protect')]],
   PENDING_L5_APPROVAL:[['approve','Approve','primary',P('stale.approve')],['reject','Reject','',P('stale.reject')],['withdraw','Withdraw request','',P('stale.withdraw')]],
   APPROVED_STALE:[['revoke','Revoke approval','',P('stale.revoke')],['protect','Mark Not stale / Protect','',P('stale.protect')]],
   PROTECTED_NOT_STALE:[['unlock','Unlock protection','',P('stale.unlock')]]}[c.state]||[];
}
function staleDetail(c,compact){
  const acts=staleActionList(c),icon=e=>e==='supports'?pill('info','Supports stale'):e==='contradicts'?pill('warn','Contradicts'):pill('unk','Unknown');
  const hist=[...c.history].reverse();
  return `<section class="panel" aria-label="Details for ${esc(c.name)}">
  <div class="ph"><div><h3 style="font-size:19px">${esc(c.name)}</h3><p class="q">${esc(c.type)} · ${esc(c.bu)} · ${esc(c.env)} · ${esc(c.owner)}</p></div><div style="text-align:right">${pill(STATE_KIND[c.state],STATE_LABEL[c.state])}<div class="sm muted" style="margin-top:4px">${usd(c.cost)} per month</div></div></div>
  <p style="margin:0 0 6px;font-size:15px">${esc(staleSummary(c))}</p>
  ${c.reason?`<p class="sm muted" style="margin:0">Reason given: “${esc(c.reason)}”</p>`:''}
  ${compact?'':`<h3 style="margin:20px 0 4px">Confidence and coverage</h3><p class="sm muted" style="margin:0 0 8px">${esc(covSummary(c))}</p><div class="list">${COVTYPES.map(t=>`<div class="li" style="padding:7px 0"><span>${esc(t)}</span>${pill(COV_KIND[c.coverage[t]],COV_LABEL[c.coverage[t]])}</div>`).join('')}</div>`}
  <h3 style="margin:20px 0 2px">Evidence</h3>
  <div>${c.ev.map(e=>`<div class="ev"><div>${icon(e[1])}</div><div><b>${esc(e[0])}</b><p>${esc(e[2])}</p><div class="meta">${esc(e[3])} · observed ${esc(e[4])}</div></div></div>`).join('')}</div>
  ${c.state==='APPROVED_STALE'&&c.savings?`<h3 style="margin:20px 0 8px">Savings estimate</h3>${kv([['Potential savings',`<b>${usd(c.savings.monthly)}</b> per month ${pill('info','Estimate')}`],['Period',esc(c.savings.period)],['Rate source',esc(c.savings.rate)],['Currency',esc(c.savings.currency)],['Assumptions',esc(c.savings.assumptions)],['Confidence',esc(c.savings.conf)]])}<p class="sm muted">Not cash saved. Realized savings need separate decommissioning and a billing-verified reduction.</p>`:`<h3 style="margin:20px 0 6px">Savings estimate</h3><p class="sm muted" style="margin:0">${c.state==='PROTECTED_NOT_STALE'?'None. Protected assets are excluded from potential savings.':'None yet. Savings are only estimated after an L5 approves a stale classification.'}</p>`}
  <h3 style="margin:20px 0 8px">What you can do</h3>
  <div class="pacts">${acts.map(a=>btn(a[1],{act:'s-'+a[0],id:c.id,kind:a[2],dis:!a[3].ok,why:a[3].reason})).join('')}</div>
  ${reasonLines(acts.map(a=>[a[1],a[3]]))}
  <p class="sm muted" style="margin:10px 0 0">None of these actions stops, resizes, quarantines, deletes or decommissions the asset.</p>
  ${compact?'':`<h3 style="margin:20px 0 10px">Decision history</h3><div class="timeline">${hist.map(h=>`<div class="tl"><div class="t">${esc(h[0])}</div><div class="d"></div><div><b>${esc(h[2])}</b> by ${esc(h[1])}${h[3]?`<div class="muted sm">${esc(h[3])}</div>`:''}</div></div>`).join('')||'<p class="muted sm">No decisions yet.</p>'}</div><p class="sm muted">History is append-only. Earlier decisions are never edited.</p>`}
  </section>`;
}
pages.stale=()=>{
  const st=staleStats(),fmap={all:null,cand:'CANDIDATE',pend:'PENDING_L5_APPROVAL',appr:'APPROVED_STALE',prot:'PROTECTED_NOT_STALE'};
  let base=STALE.filter(c=>inScope(c)&&fOK({bu:c.bu,state:c.state,cov:c.cov}));
  let rows=S.staleF==='all'?base:base.filter(c=>c.state===fmap[S.staleF]);
  let sel=STALE.find(c=>c.id===S.sel.stale);if(!sel||!rows.includes(sel))sel=rows[0]||null;
  const cnt=k=>k==='all'?base.length:base.filter(c=>c.state===fmap[k]).length;
  const chips=[['all','All'],['cand','Candidates'],['pend','Waiting for L5'],['appr','Approved stale'],['prot','Protected']].map(([k,l])=>`<button class="chip" data-act="stalef" data-id="${k}" aria-pressed="${S.staleF===k}">${l} ${cnt(k)}</button>`).join('');
  return head({crumb:'Governance / Stale asset management',answer:`${st.PENDING_L5_APPROVAL} ${plural(st.PENDING_L5_APPROVAL,'request is','requests are')} waiting for an L5, and ${st.CANDIDATE} ${plural(st.CANDIDATE,'asset is a candidate','assets are candidates')}. Nothing here changes an asset.`,sub:'Stale classification is a governance decision and a savings estimate. The underlying resources are never touched.',actions:exportBtn('stale')})
  +scopeBar()
  +ledger([
    {l:'Waiting for L5',v:st.PENDING_L5_APPROVAL,n:'A different L5 must decide if an L5 started it',go:'approvals'},
    {l:'Approved stale',v:st.APPROVED_STALE,n:'Eligible for a savings estimate'},
    {l:'Protected',v:st.PROTECTED_NOT_STALE,n:`${usd(protectedCost())}/mo excluded from savings`},
    {l:'Potential savings',viz:savingsBar(BASIS[S.basis],{h:1}),v:`${usdK(potential())}<span class="muted" style="font-size:15px;font-weight:500">/mo</span>`,n:'Estimate from approved assets only. Not cash saved.'}
  ])
  +`<div class="cols"><div class="stack"><section class="panel"><div class="ph"><div><h3>Decision queue</h3><p class="q">Select an asset to see its evidence and what you can do.</p></div></div><div class="pacts" style="margin-bottom:12px">${chips}</div>${tbl({label:'Stale decision queue',sel:sel&&sel.id,cols:[{h:'Asset'},{h:'State'},{h:'Evidence'},{h:'Cost per month',num:true}],rows:rows.map(c=>({id:c.id,attrs:`data-act="sel-stale" data-id="${c.id}"`,cells:[`<button class="rowlink" tabindex="-1">${esc(c.name)}</button><span class="sub2">${esc(c.type)} · ${esc(c.bu)}</span>`,pill(STATE_KIND[c.state],STATE_LABEL[c.state]),`${pill(COV_KIND[c.cov],COV_LABEL[c.cov]+' coverage')}<span class="sub2">${c.conf}% confidence</span>`,usd(c.cost)]}))})}</section></div>
  <div class="sticky">${sel?staleDetail(sel):`<div class="panel empty"><b>No asset selected</b>Choose an asset from the queue.</div>`}</div></div>`;
};

/* governance dialogs (shared by Stale and Approval pages) */
function formDialog(o){
  const body=()=>`${o.intro||''}${(o.fields||[]).map(f=>`<label class="f" for="fd-${f.id}">${esc(f.label)}${f.hint?`<small>${esc(f.hint)}</small>`:''}${f.type==='select'?`<select id="fd-${f.id}">${f.options.map(([v,l])=>`<option value="${esc(v)}" ${f.val!=null&&String(f.val)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select>`:f.type==='text'?`<input type="text" id="fd-${f.id}" value="${esc(f.val||'')}" ${f.ph?`placeholder="${esc(f.ph)}"`:''} autocomplete="off">`:`<textarea id="fd-${f.id}" rows="${f.rows||3}" ${f.ph?`placeholder="${esc(f.ph)}"`:''}>${esc(f.val||'')}</textarea>`}<span class="err" id="er-${f.id}" role="alert"></span></label>`).join('')}${o.ack?`<label class="chk"><input type="checkbox" id="fd-ack"><span>${esc(o.ack)}</span></label><span class="err" id="er-ack" role="alert"></span>`:''}`;
  dialog(o.title,body,[{label:'Cancel'},{label:o.confirm,kind:o.kind||'primary',onClick:root=>{
    let good=true,first=null;const vals={};
    (o.fields||[]).forEach(f=>{const el=$('#fd-'+f.id,root),v=el.value.trim();vals[f.id]=v;const er=$('#er-'+f.id,root);if(f.required&&!v){er.textContent=typeof f.required==='string'?f.required:'Enter a reason to continue.';good=false;first=first||el}else er.textContent=''});
    if(o.ack){const a=$('#fd-ack',root);if(!a.checked){$('#er-ack',root).textContent='Confirm to continue.';good=false;first=first||a}else $('#er-ack',root).textContent=''}
    if(!good){first&&first.focus();return false}
    if(o.onSubmit(vals)===false)return false;
  }}]);
}
function staleAct(type,id){
  const c=STALE.find(x=>x.id===id);if(!c)return;
  const permMap={initiate:'stale.initiate',protect:'stale.protect',approve:'stale.approve',reject:'stale.reject',withdraw:'stale.withdraw',unlock:'stale.unlock',revoke:'stale.revoke'};
  const p=can(permMap[type],{c});if(!p.ok){toast(p.reason);return}   /* re-checked at the moment of action, like the server would */
  const never=`<p class="sm muted" style="margin:0 0 14px">This records a governance decision only. It will not stop, resize, quarantine, delete or decommission <b>${esc(c.name)}</b>.</p>`;
  const gap=c.cov!=='COMPLETE';
  const done=(msg)=>{render();toast(msg)};
  if(type==='initiate')return formDialog({title:`Start a stale request for ${c.name}`,intro:`${never}${c.rejected?callout('plain','An earlier request was rejected. This request uses a new evidence snapshot.'):''}${kv([['Evidence snapshot',`<span class="hash">${snap(c)} · ${snapHash(c)}</span>`],['Coverage',pill(COV_KIND[c.cov],COV_LABEL[c.cov])],['Confidence',c.conf+'%']])}<div style="height:14px"></div>`,fields:[{id:'why',label:'Why is this asset stale?',hint:'The approver sees this reason with the evidence.',required:true,ph:'For example: no traffic for 60 days and the owning team confirmed it is retired.'}],ack:gap?`Coverage is ${COV_LABEL[c.cov].toLowerCase()}. I understand the approver will see this gap, and that missing evidence is unknown, not proof of inactivity.`:null,confirm:'Submit for L5 decision',onSubmit:v=>{transition(c,'initiate',v.why);S.sel.stale=c.id;done(`Request started. It now waits for ${me().role==='L5'?'a different L5':'an L5'}.`)}});
  if(type==='protect')return formDialog({title:`Mark ${c.name} Not stale / Protect`,intro:`<p class="sm muted" style="margin:0 0 14px">The asset stays visible in inventory. It leaves stale candidates and potential savings, and automated stale scans skip it until an L5 unlocks it.</p>`,fields:[{id:'why',label:'Justification',hint:'Required. It is recorded with your name and the time.',required:true,ph:'For example: disaster-recovery standby, low traffic is expected.'}],confirm:'Protect asset',onSubmit:v=>{transition(c,'protect',v.why);done(`${c.name} is protected and removed from savings.`)}});
  if(type==='approve')return formDialog({title:`Approve ${c.name} as stale`,intro:`${never}${kv([['Started by',esc(uname(c.initiator))],['Evidence snapshot',`<span class="hash">${snap(c)} · ${snapHash(c)}</span>`],['Coverage',pill(COV_KIND[c.cov],COV_LABEL[c.cov])],['Separation check',pill('good','Passed: you did not start this request')],['Savings estimate',`${usd(c.cost)} per month after approval`]])}${gap?callout('warn','Coverage is '+COV_LABEL[c.cov].toLowerCase()+'. Review the unknown evidence before you approve.'):''}<div style="height:12px"></div>`,fields:[{id:'why',label:'Note for the record (optional)'}],ack:gap?'I have reviewed the coverage gap and still approve.':null,confirm:'Approve as stale',onSubmit:v=>{transition(c,'approve',v.why);done(`${c.name} approved as stale. Savings estimate: ${usd(c.cost)} per month.`)}});
  if(type==='reject')return formDialog({title:`Reject the request for ${c.name}`,intro:never,fields:[{id:'why',label:'Reason for rejecting',required:'Enter a reason so the initiator knows what to fix.'}],confirm:'Reject request',kind:'danger',onSubmit:v=>{transition(c,'reject',v.why);done('Request rejected. The asset returns to candidates.')}});
  if(type==='withdraw')return dialog('Withdraw this request?',()=>`<p>The request for <b>${esc(c.name)}</b> returns to candidates. You can start a new one later.</p>`,[{label:'Keep request'},{label:'Withdraw request',kind:'primary',onClick:()=>{transition(c,'withdraw','');done('Request withdrawn.')}}]);
  if(type==='unlock')return formDialog({title:`Unlock ${c.name}`,intro:'<p class="sm muted" style="margin:0 0 14px">The asset becomes a candidate again and re-enters automated stale scans. A new evidence snapshot and a new decision are required.</p>',fields:[{id:'why',label:'Why unlock?',required:true}],confirm:'Unlock protection',onSubmit:v=>{transition(c,'unlock',v.why);done(`${c.name} unlocked and returned to candidates.`)}});
  if(type==='revoke')return formDialog({title:`Revoke approval for ${c.name}`,intro:'<p class="sm muted" style="margin:0 0 14px">The stale label is removed and the savings estimate is withdrawn. The earlier decision stays in the history.</p>',fields:[{id:'why',label:'Why revoke?',required:true}],confirm:'Revoke approval',kind:'danger',onSubmit:v=>{transition(c,'revoke',v.why);done('Approval revoked. Savings estimate withdrawn.')}});
}

/* ---------- approval centre ---------- */
function checkRow(ok,label,detail){return `<div class="li" style="align-items:flex-start"><div><b>${esc(label)}</b>${detail?`<div class="muted sm">${detail}</div>`:''}</div>${pill(ok?'good':'crit',ok?'Passed':'Not met')}</div>`}
function apprDetail(a){
  const el=eligible(a),left=fmtLeft(a.expiresAt);let exact,checks;
  if(a.kind==='stale'){const c=a.c;
    exact=kv([['Action','Mark as Approved stale. A governance record only.'],['Asset',`${esc(c.name)} <span class="muted">(${esc(c.type)}, ${esc(c.bu)})</span>`],['Started by',esc(uname(c.initiator))],['Reason',esc(c.reason)],['Evidence snapshot',`<span class="hash">${snap(c)} · ${snapHash(c)}</span>`],['Coverage',pill(COV_KIND[c.cov],COV_LABEL[c.cov])+` <span class="muted sm">${c.conf}% confidence</span>`],['If approved',`Savings estimate of ${usd(c.cost)} per month`],['Never included','Stopping, resizing, quarantining, deleting or decommissioning anything']]);
    checks=[[c.initiator!==S.uid,'Separation of duties',c.initiator===S.uid?'You started this request.':`Started by ${esc(U(c.initiator).name)}, not you.`],[RANK[me().role]>=5,'Approver role','An L5 is required. You are '+me().role+'.'],[true,'Evidence snapshot is current',`${snap(c)} matches the latest evidence.`],[true,'Request unchanged since it was made','Payload hash matches.']];
  }else if(a.kind==='pr'){
    exact=kv([['Action','Create a code-only pull request. It cannot merge or deploy.'],['Repository',`<span class="hash">${esc(a.repo)}</span>`],['Branch',`<span class="hash">${esc(a.branch)}</span> from main`],['Files',a.files.map(f=>`<span class="hash">${esc(f)}</span>`).join(' ')],['Change size',esc(a.diff)],['Tests',esc(a.tests)],['Evidence snapshot',`<span class="hash">${a.evidence} · ${shash(a.id+a.evidence).slice(0,12)}</span>`],['Payload hash',`<span class="hash">${shash(a.id+a.files.join()+a.diff)}</span>`],['Never included','Merge, deployment, or any live change']]);
    checks=[[a.requestedBy!==S.uid,'Separation of duties',a.requestedBy===S.uid?'You requested this.':`Requested by ${esc(U(a.requestedBy).name)}.`],[el.ok||(a.requestedBy===S.uid),'Approver policy',esc(a.policy)],[true,'Evidence snapshot is current',a.evidence+' matches the latest evidence.'],[true,'Change set unchanged','If the diff changes materially, this approval is void.']];
  }else{
    exact=kv([['Action','Record a human deployment approval for this release.'],['Release',`payments-api <span class="hash">2026.12.2</span>`],['Repository',`<span class="hash">${esc(a.repo)}</span> · ${esc(a.branch)}`],['Artifact digest',`<span class="hash">sha256:${shash(a.id+'artifact')}${shash('x'+a.id)}</span>`],['Tests',esc(a.tests)],['Evidence snapshot',`<span class="hash">${a.evidence} · ${shash(a.id+a.evidence).slice(0,12)}</span>`],['What this is','OmniOps records your approval. Your CI/CD protection rules still decide whether the deployment runs.'],['Never included','Running the deployment or a rollback']]);
    checks=[[a.requestedBy!==S.uid,'Separation of duties',a.requestedBy===S.uid?'You requested this.':`Requested by ${esc(U(a.requestedBy).name)}.`],[el.ok||(a.requestedBy===S.uid),'Approver policy',esc(a.policy)],[true,'Release artifact matches','Digest matches the merged change.'],[true,'Request unchanged since it was made','Payload hash matches.']];
  }
  const who=a.kind==='stale'?`Started by ${uname(a.c.initiator)}`:`Requested by ${uname(a.requestedBy)}`;
  const asg=a.assignee?`<span class="chip on">Assigned to ${esc(U(a.assignee).name)}</span>`:'';
  return `<section class="panel" aria-label="Details for ${esc(a.title)}"><div class="ph"><div><h3 style="font-size:19px">${esc(a.title)}</h3><p class="q">${esc(a.id.replace('STALE:','Request for '))} · ${esc(who)}</p></div><div style="text-align:right">${urgent(a)?pill('crit','Expires in '+left):pill('neutral','Expires in '+left)}</div></div>
  <div class="pacts" style="margin:-4px 0 12px">${pill('info',actionTypeLabel(a))}${a.needsEvidence?pill('warn','More evidence requested'):''}${asg}</div>
  <h3 style="margin:8px 0 10px">Exactly what you are approving</h3>${exact}
  <h3 style="margin:20px 0 4px">Checks</h3><div class="list">${checks.map(c=>checkRow(c[0],c[1],c[2])).join('')}</div>
  <h3 style="margin:20px 0 8px">Your decision</h3>
  <div class="pacts">${btn('Approve',{act:'a-approve',id:a.id,kind:'primary',icon:'check',dis:!el.ok,why:el.reason})}${btn('Reject',{act:'a-reject',id:a.id,dis:!(a.kind==='stale'?can('stale.reject',{c:a.c}).ok:el.ok),why:el.reason})}${btn('Defer',{act:'a-defer',id:a.id,icon:'clock'})}${btn('Request more evidence',{act:'a-evid',id:a.id})}${btn('Assign',{act:'a-assign',id:a.id,icon:'user'})}</div>
  ${reasonLines([['Approve',el]])}<p class="sm muted" style="margin:10px 0 0">An approval is valid only for exactly what is shown here, until it expires. A later gate is never implied by this one.</p></section>`;
}
function apprAct(type,id){
  const a=approvals().find(x=>x.id===id)||[...APPROVALS].find(x=>x.id===id);if(!a)return;
  const el=eligible(a);
  if(type==='defer')return formDialog({title:'Defer this decision',intro:'<p class="sm muted" style="margin:0 0 14px">Deferring only moves the reminder. It does not extend the expiry.</p>',fields:[{id:'when',label:'Remind me in',type:'select',options:[['4 hours','4 hours'],['1 day','1 day'],['3 days','3 days']]}],confirm:'Defer',onSubmit:v=>{audit(uname(S.uid),'Deferred decision',a.id,'Reminder in '+v.when);render();toast('Deferred. We will remind you in '+v.when+'.')}});
  if(type==='evid')return formDialog({title:'Request more evidence',intro:'<p class="sm muted" style="margin:0 0 14px">The request stays open. The initiator and the assessment agent are notified.</p>',fields:[{id:'what',label:'What do you need to see?',required:'Say what is missing so it can be gathered.'}],confirm:'Send request',onSubmit:v=>{a.needsEvidence=true;if(a.c)a.c.history.push([stamp(),uname(S.uid),'Requested more evidence',v.what]);audit(uname(S.uid),'Requested more evidence',a.id,v.what);render();toast('Evidence requested.')}});
  if(type==='assign')return formDialog({title:'Assign this decision',intro:'<p class="sm muted" style="margin:0 0 14px">Assigning does not change who is allowed to approve. The approver policy still applies.</p>',fields:[{id:'who',label:'Assign to',type:'select',options:USERS.map(u=>[u.id,`${u.name} (${u.role}) · ${u.title}`])}],confirm:'Assign',onSubmit:v=>{a.assignee=v.who;audit(uname(S.uid),'Assigned decision',a.id,'To '+uname(v.who));render();toast('Assigned to '+U(v.who).name+'.')}});
  if(!el.ok){toast(el.reason);return}
  if(a.kind==='stale')return staleAct(type==='approve'?'approve':'reject',a.c.id);
  if(type==='approve'){
    const what=a.kind==='pr'?`<p>This lets OmniOps create a <b>code-only</b> pull request in <b>${esc(a.repo)}</b> with exactly these files: ${a.files.map(f=>`<span class="hash">${esc(f)}</span>`).join(' ')}. It will not merge or deploy, and the approval ends if the change set changes or when it expires in ${fmtLeft(a.expiresAt)}.</p>`:`<p>This records your deployment approval for <b>payments-api 2026.12.2</b>. Your CI/CD protection rules still decide whether the deployment runs. OmniOps cannot deploy or roll back.</p>`;
    return formDialog({title:a.kind==='pr'?'Approve pull request creation':'Record deployment approval',intro:what,fields:[{id:'why',label:'Note for the record (optional)'}],confirm:a.kind==='pr'?'Approve and create pull request':'Record approval',onSubmit:v=>{resolveApproval(a,'Approved',v.why);render();toast(a.kind==='pr'?'Approved. OmniOps is creating the pull request.':'Deployment approval recorded.')}});
  }
  return formDialog({title:'Reject this request',intro:'<p class="sm muted" style="margin:0 0 14px">Nothing is created or changed.</p>',fields:[{id:'why',label:'Reason for rejecting',required:'Enter a reason so the requester knows what to fix.'}],confirm:'Reject',kind:'danger',onSubmit:v=>{resolveApproval(a,'Rejected',v.why);render();toast('Request rejected.')}});
}
pages.approvals=()=>{
  const all=approvals(),m=mine(),w=waitingOn(),F=S.apprF;
  const list=F==='me'?m:F==='wait'?w:F==='all'?all:null;
  let sel=list&&list.find(a=>a.id===S.sel.approvals);if(list&&!sel)sel=list[0]||null;
  const chips=[['me',`Needs me ${m.length}`],['wait',`Waiting on others ${w.length}`],['all',`All pending ${all.length}`],['done',`Decided ${D.decided.length}`]].map(([k,l])=>`<button class="chip" data-act="apprf" data-id="${k}" aria-pressed="${F===k}">${l}</button>`).join('');
  const exp=m.filter(urgent).length;
  const left=F==='done'?(D.decided.length?`<div class="list">${D.decided.map(d=>`<div class="li"><div><b>${esc(d.title)}</b><div class="muted sm">${esc(d.by)} · ${esc(d.t)}${d.note?' · '+esc(d.note):''}</div></div>${pill(d.decision==='Approved'?'good':'crit',d.decision)}</div>`).join('')}</div>`:`<div class="empty"><b>No decisions yet</b>Approved and rejected requests appear here.</div>`)
   :tbl({label:'Approval inbox',sel:sel&&sel.id,cols:[{h:'Request'},{h:'Type'},{h:'Time left'}],rows:list.map(a=>({id:a.id,attrs:`data-act="sel-appr" data-id="${esc(a.id)}"`,cells:[`<button class="rowlink" tabindex="-1">${esc(a.title)}</button><span class="sub2">${a.kind==='stale'?'Started by '+esc(uname(a.requestedBy)):'Requested by '+esc(uname(a.requestedBy))}</span>`,esc(actionTypeLabel(a)),urgent(a)?`<span class="urgent">${esc(fmtLeft(a.expiresAt))}</span>`:esc(fmtLeft(a.expiresAt))]}))});
  const empty=F==='me'&&!m.length?`<div class="empty"><b>You are all caught up</b>Nothing is waiting for your decision. ${w.length?`${w.length} of your requests are waiting on others.`:''}</div>`:'';
  return head({crumb:'Governance / Approval Centre',answer:m.length?`${m.length} ${plural(m.length,'approval needs','approvals need')} you${exp?`, ${exp} ${exp===1?'expires':'expire'} within 6 hours`:''}.`:'Nothing is waiting for your approval.',sub:'Every request shows exactly what you approve, the evidence behind it, and when it expires. Who may approve comes from your role and, for code, from your repository and CI/CD rules.',actions:exportBtn('approvals')})
  +`<div class="cols" style="margin-top:22px"><section class="panel"><div class="ph"><div><h3>Inbox</h3><p class="q">Soonest to expire first.</p></div></div><div class="pacts" style="margin-bottom:12px">${chips}</div>${empty||left}</section><div class="sticky">${F==='done'?'':sel?apprDetail(sel):`<div class="panel empty"><b>Nothing selected</b>Choose a request to review it.</div>`}</div></div>`;
};

/* ---------- agent operations center ---------- */
const agentOf=id=>AGENTS.find(a=>a.id===id);
function agentStatusPill(a){return a.status==='paused'?pill('neutral','Paused'):a.status==='degraded'?pill('warn','Degraded'):pill('good','Active')}

/* ---------- run logs and attempts ---------- */
function retryText(a){const r=a.retry;return `Up to ${r.max} attempts, ${r.gap} min between attempts${r.backoff==='Exponential'?' (doubling each time)':''}`}
function mkLogs(r){
  const a=agentOf(r.agent),L=[];let t=0;const f=x=>'+'+String(Math.floor(x/60)).padStart(2,'0')+':'+String(Math.floor(x%60)).padStart(2,'0');
  const add=(lv,m,step)=>{L.push({t:f(t),lv,m,step:step||''});t+=2+Math.floor((m.length*7)%9)};
  add('INFO',`Run ${r.id} started. Trigger: ${r.trigger}. Correlation ID ${r.cor}.`);
  if(r.mode)add('INFO',r.mode==='Full'?'Collection mode: full read. No watermark used.':`Collection mode: incremental. Reading changes since ${r.since||'the last successful run'}.`);
  (r.steps||[]).forEach(s=>{const lv=s[3]==='bad'?'ERROR':s[3]==='warn'?'WARN':'INFO';add(lv,s[0]+': '+s[1],s[0])});
  if(r.attempts&&r.attempts.length>1){r.attempts.forEach((x,i)=>{add('ERROR',`Attempt ${x.n} of ${a.retry.max} failed: ${x.res.replace('Failed: ','')}`);if(x.wait)add('WARN',`Waiting ${x.wait} before attempt ${x.n+1}.`)});add('ERROR',`Retries exhausted after ${r.attempts.length} attempts. Watermark not advanced. Next scheduled run resumes from the last successful run.`)}
  else if(r.state==='FAILED')add('ERROR','Run failed. Watermark not advanced.');
  if(r.state==='PARTIAL')add('WARN','Run finished with some sources unavailable. Their watermarks were not advanced.');
  if(r.state==='SKIPPED')add('WARN',(r.warn&&r.warn[0])||'Run skipped.');
  if(r.state==='SUCCEEDED')add('INFO','Run succeeded. Watermark advanced to the newest timestamp read.');
  L.push({t:'',lv:'INFO',m:'Secrets and personal data are redacted before logs are stored.',step:'',note:true});
  return L;
}
function runLogsHtml(r){
  const logs=r.logs||(r.logs=mkLogs(r)),F=S.logLvl||'all';
  const vis=logs.filter(l=>F==='all'||(F==='warn'&&l.lv!=='INFO')||(F==='err'&&l.lv==='ERROR'));
  const chips=[['all','All'],['warn','Warnings and errors'],['err','Errors']].map(([k,l])=>`<button class="chip" data-act="logf" data-id="${k}" aria-pressed="${F===k}">${l}</button>`).join('');
  const LV={INFO:'var(--muted)',WARN:'var(--warn-t)',ERROR:'var(--crit-t)'};
  return `<h3 style="margin:22px 0 8px">Logs</h3><div class="pacts" style="margin-bottom:8px">${chips}${btn('Download logs',{act:'run-logs',id:r.id,icon:'download',sm:1})}</div>
  <div role="log" aria-label="Run logs" tabindex="0" style="background:var(--hover);border:1px solid var(--line,var(--line));border-radius:8px;padding:10px 12px;max-height:280px;overflow:auto;font:13px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace">${vis.length?vis.map(l=>l.note?`<div class="muted" style="font-family:inherit;margin-top:6px">${esc(l.m)}</div>`:`<div style="display:grid;grid-template-columns:52px 54px 1fr;gap:8px"><span class="muted">${esc(l.t)}</span><b style="color:${LV[l.lv]}">${l.lv}</b><span style="overflow-wrap:anywhere">${esc(l.m)}</span></div>`).join(''):'<span class="muted">No lines at this level.</span>'}</div>`;
}
function attemptsHtml(r){
  const a=agentOf(r.agent),at=r.attempts||[{n:1,at:r.start,res:r.state==='SUCCEEDED'?'Succeeded':r.state==='PARTIAL'?'Partial':r.state==='SKIPPED'?'Skipped':'In progress',wait:null}];
  const resume=r.mode&&r.state!=='QUEUED'?(r.state==='SUCCEEDED'?'Watermark advanced. The next run starts from here.':'Watermark not advanced. The next scheduled run, even tomorrow, starts from the last successful run'+(r.lastGood?': '+r.lastGood:'')+'.'):'';
  return `<h3 style="margin:22px 0 8px">Attempts and retry policy</h3>${r.state==='FAILED'?callout('crit',`All ${at.length} attempts failed. ${a.retry.max-at.length>0?'More attempts are scheduled.':'No more automatic retries. The next scheduled run will try again from the last successful run.'}`):''}
  ${kv([['Policy',esc(retryText(a))]].concat(resume?[['Next run resumes from',esc(resume)]]:[]))}
  ${tbl({label:'Attempts',cards:false,cols:[{h:'Attempt'},{h:'When'},{h:'Result'},{h:'Wait before next'}],rows:at.map(x=>({cells:[x.n+' of '+a.retry.max,esc(x.at),esc(x.res),esc(x.wait||'—')]}))})}`;
}
function runNow(aid,o={}){
  const a=agentOf(aid),id='run-'+(48221+RUNS.length),r={id,agent:aid,state:'QUEUED',trigger:(o.reason?'Manual rerun: ':'Manual: ')+(o.reason||me().name),start:'just now',dur:'—',steps:[],tokens:0,cost:0,calls:0,retries:0,warn:[],cor:cid()};
  if(o.mode){r.mode=o.mode==='full'?'Full':'Incremental';r.since=o.mode==='full'?null:(o.mode==='from'?o.from:'Watermark of the last successful run');
    r.modeNote=o.mode==='full'?'Full read requested by '+me().name+' to resolve a discrepancy. Nothing is deleted; assets not seen are marked missing.':o.mode==='from'?'Re-reads changes from the chosen time. Duplicates are removed by stable ID and version.':'Retries from the watermark of the last successful run.';r.manualReason=o.reason}
  RUNS.unshift(r);audit(uname(S.uid),o.mode?'Manual rerun ('+(o.mode==='full'?'full read':'incremental')+')':'Started run now',a.name,id+(o.reason?' · '+o.reason:''));
  setTimeout(()=>{r.state='RUNNING';r.steps=[['Authorize','Policy ALLOW · service identity svc-'+aid,'0.1 s','ok'],['Collect evidence',a.sources.join(', '),'','run']];render()},900);
  setTimeout(()=>{r.state='SUCCEEDED';r.dur='1 m 48 s';r.tokens=9400;r.cost=.18;r.calls=17;r.steps=[['Authorize','Policy ALLOW · service identity svc-'+aid,'0.1 s','ok'],['Collect evidence',a.sources.join(', '),'1 m 02 s','ok'],['Reason over evidence','Schema-constrained output, evidence references checked','38 s','ok'],['Validate output','Tenant scope and evidence references valid','0.4 s','ok'],['Publish findings','Written as recommendations only','0.2 s','ok']];a.last=['SUCCEEDED','just now','1 m 48 s'];render()},3200);
}
function agentDrawerBody(id){
  const a=agentOf(id),ctl=can('agent.control'),paused=a.status==='paused';
  return `<div class="pacts" style="margin-bottom:10px">${agentStatusPill(a)}${runPill(a.last[0])}<span class="muted sm">Version ${esc(a.v)}</span></div><p style="margin:0 0 14px">${esc(a.purpose)}</p>
  <div class="pacts">${btn('Run now',{act:'ag-run',id,icon:'play',kind:'primary',dis:!ctl.ok||paused,why:!ctl.ok?ctl.reason:'Resume the agent first.'})}${btn('Re-run to fix a discrepancy',{act:'ag-rerun',id,icon:'refresh',dis:!ctl.ok||paused,why:!ctl.ok?ctl.reason:'Resume the agent first.'})}${btn(paused?'Resume':'Pause',{act:'ag-pause',id,icon:paused?'play':'pause',dis:!ctl.ok,why:ctl.reason})}</div>${reasonLines([['Controls',ctl]])}
  <h3 style="margin:22px 0 10px">Overview</h3>${kv([['Owner',esc(a.owner)],['Scope',esc(a.scope)],['Data sources',a.sources.map(esc).join(', ')],['Triggers',esc(a.triggers)],['Schedule',esc(a.sched)],['Retry policy',esc(retryText(a))],['Last run',`${esc(a.last[1])} · ${esc(a.last[2])}`],['Next run',esc(a.status==='paused'?'Paused':a.next)],['Success, last 7 days',a.ok+'%'],['Identity',`<span class="hash">svc-${esc(a.id)}</span> A service identity. It does not inherit your permissions.`]])}
  ${a.limit?callout('warn',`<b>Current limitation.</b> ${esc(a.limit)}`):''}
  <h3 style="margin:22px 0 8px">Permitted tools</h3><div class="pacts">${a.tools.map(t=>`<span class="chip">${ico('lock',14)}${esc(t)}</span>`).join('')}</div><p class="sm muted">Read-only by default. Tools marked “after approval” work only with a person's approval of the exact change.</p>
  <h3 style="margin:22px 0 8px">Recent runs</h3><div class="list">${RUNS.filter(r=>r.agent===id).slice(0,4).map(r=>`<button class="li" data-act="run-open" data-id="${r.id}"><div><b>${esc(r.id)}</b><div class="muted sm">${esc(r.trigger)} · ${esc(r.start)}</div></div>${runPill(r.state)}</button>`).join('')||'<p class="muted sm">No runs yet.</p>'}</div>
  <h3 style="margin:22px 0 8px">Configuration history</h3><div class="list">${a.hist.map(h=>`<div class="li"><span class="sm">${esc(h)}</span></div>`).join('')}</div>`;
}
function runDrawerBody(id){
  const r=RUNS.find(x=>x.id===id),a=agentOf(r.agent);
  const kind={ok:'ok',warn:'warn',bad:'bad',run:''};
  return `<div class="pacts" style="margin-bottom:12px">${runPill(r.state)}<span class="muted sm">${esc(a.name)} v${esc(a.v)}</span></div>
  ${r.warn.map(w=>callout(r.state==='FAILED'?'crit':'warn',esc(w))).join('')}
  ${r.state==='PARTIAL'?callout('plain','Partial means some evidence was unavailable. Coverage is shown as unknown for it. The run is never reported as complete.'):''}
  ${kv([['Trigger',esc(r.trigger)],['Started',esc(r.start)],['Duration',esc(r.dur)],['Scope',esc(a.scope)],['Service identity',`<span class="hash">svc-${esc(a.id)}</span>`],['Correlation ID',`<span class="hash">${esc(r.cor)}</span>`],['Retries',r.retries]])}
  ${r.mode?`<div class="pacts" style="margin:0 0 10px">${btn('Re-run this collection',{act:'ag-rerun',id:r.agent,icon:'refresh',sm:1})}</div>`:''}${r.mode?kv([['Collection',r.mode==='Full'?'Full read':'Incremental'],['Reads changes since',esc(r.since||'All records (first run or reconciliation)')],['Why',esc(r.modeNote)]].concat(r.manualReason?[['Reason for rerun',esc(r.manualReason)]]:[])):''}
  ${r.mode?runCaptureHtml(r):''}
  ${attemptsHtml(r)}
  <h3 style="margin:22px 0 10px">Steps</h3><div class="timeline">${r.steps.length?r.steps.map(s=>`<div class="tl ${kind[s[3]]||''}"><div class="t">${esc(s[2]||'')}</div><div class="d"></div><div><b>${esc(s[0])}</b><div class="muted sm">${esc(s[1])}</div></div></div>`).join(''):'<p class="muted sm">Waiting in the queue.</p>'}</div>
  ${runLogsHtml(r)}
  <h3 style="margin:22px 0 8px">Usage</h3>${kv([['Tool calls',r.calls],['Model tokens',N(r.tokens)],['Cost','$'+r.cost.toFixed(2)]])}
  <h3 style="margin:22px 0 8px">Policy decisions</h3><div class="list"><div class="li sm"><span>Read access to ${esc(a.sources[0])}</span>${pill('good','Allowed')}</div><div class="li sm"><span>Create, change or delete resources</span>${pill('neutral','Not requested')}</div><div class="li sm"><span>Expand own scope</span>${pill('crit','Denied by design')}</div></div>
  <h3 style="margin:22px 0 8px">Evidence and outputs</h3><p class="sm muted" style="margin:0 0 8px">References only. Prompts, secrets and protected data are not shown here.</p><div class="pacts"><span class="hash">ev:${shash(r.id+'1').slice(0,10)}</span><span class="hash">ev:${shash(r.id+'2').slice(0,10)}</span><span class="hash">out:${shash(r.id+'o').slice(0,10)}</span></div>
  <div style="margin-top:18px">${btn('Export audit record',{act:'run-export',id,icon:'download',sm:1})}</div>`;
}
pages.agents=()=>{
  const tab=S.tab.agents||'agents',bad=AGENTS.filter(a=>a.status==='degraded'||['PARTIAL','FAILED','TIMED_OUT'].includes(a.last[0]));
  const answer=bad.length?`${AGENTS.length-bad.length} of ${AGENTS.length} agents are running normally. ${bad.length} ${plural(bad.length,'needs','need')} attention: ${bad.map(a=>a.name).join(' and ')}.`:`All ${AGENTS.length} agents are running normally.`;
  const cnt=s=>RUNS.filter(r=>r.state===s).length,cost=RUNS.reduce((a,r)=>a+r.cost,0);
  const tabs=[['agents','Agents'],['runs','Runs'],['schedules','Schedules'],['audit','Audit trail']].map(([k,l])=>`<button role="tab" aria-selected="${tab===k}" data-act="tab" data-id="agents:${k}">${l}</button>`).join('');
  let body='';
  if(tab==='agents')body=tbl({label:'Agents',cols:[{h:'Agent'},{h:'Status'},{h:'Last run'},{h:'Next run'},{h:'Success, 7 days'},{h:'Version'}],rows:AGENTS.map(a=>({attrs:`data-act="ag-open" data-id="${a.id}"`,cells:[`<button class="rowlink" tabindex="-1">${esc(a.name)}</button><span class="sub2">${esc(a.owner)}</span>`,agentStatusPill(a),`${runPill(a.last[0])}<span class="sub2">${esc(a.last[1])}</span>`,esc(a.status==='paused'?'Paused':a.next),`<span style="display:inline-flex;gap:8px;align-items:center">${spark(a.spark,a.ok<93?'var(--warn-fill)':'var(--series)',60,20)}${a.ok}%</span>`,esc(a.v)]}))});
  if(tab==='runs')body=dt('runs',{label:'Recent runs',exportName:'omniops-agent-runs',ph:'Search runs, agents, triggers',rows:RUNS,attrs:r=>`data-act="run-open" data-id="${r.id}"`,cols:[
    {k:'id',h:'Run',v:r=>r.id,r:r=>`<button class="rowlink" tabindex="-1">${esc(r.id)}</button>`},{k:'agent',h:'Agent',v:r=>agentOf(r.agent).name},
    {k:'state',h:'State',v:r=>RUN_LABEL[r.state],r:r=>runPill(r.state)},
    {k:'trigger',h:'Trigger',v:r=>r.trigger,t:r=>r.trigger+(r.mode?' '+(r.mode==='Full'?'Full read':'Incremental'):''),r:r=>esc(r.trigger)+(r.mode?`<span class="sub2">${r.mode==='Full'?'Full read':'Incremental'}</span>`:'')},
    {k:'start',h:'Started',v:r=>relMin(r.start),t:r=>r.start},{k:'dur',h:'Duration',num:1,v:r=>durSec(r.dur),t:r=>r.dur}]});
  if(tab==='schedules')body=`<p class="sm muted" style="margin-top:0">Schedules are starting defaults. Freshness is measured from the source and shown separately, so a schedule is never a promise. All times are in your time zone (IST).</p>`+tbl({label:'Schedules',cols:[{h:'Agent'},{h:'Cadence'},{h:'Triggers'},{h:'Quiet hours'},{h:'Concurrency'},{h:''}],rows:AGENTS.map(a=>({cells:[esc(a.name),esc(a.sched),esc(a.triggers),'22:00 to 06:00 (reports only)','1 run at a time',btn('Edit',{act:'sched-edit',id:a.id,sm:1,kind:'ghost'})]}))});
  if(tab==='audit')body=`<div class="timeline">${D.audit.slice(0,30).map(e=>`<div class="tl"><div class="t">${esc(e.t)}</div><div class="d"></div><div><b>${esc(e.action)}</b> · ${esc(e.target)}<div class="muted sm">${esc(e.actor)}${e.note?' · '+esc(e.note):''} · <span class="hash">${esc(e.cor)}</span></div></div></div>`).join('')}</div>`;
  return head({crumb:'Platform / Agent Operations Center',answer,sub:'See what each agent is allowed to do, what it did last, and what it needs. Agents only recommend. Anything consequential waits for a person.',actions:exportBtn('runs')})
  +ledger([{l:'Runs shown',viz:meter([{p:cnt('SUCCEEDED')/RUNS.length*100,c:'var(--good)'},{p:(cnt('PARTIAL')+cnt('SKIPPED'))/RUNS.length*100,c:'var(--warn)'},{p:cnt('FAILED')/RUNS.length*100,c:'var(--crit)'}],'Succeeded, partial or skipped, and failed runs'),v:RUNS.length,n:`${cnt('SUCCEEDED')} succeeded`},{l:'Partial or skipped',v:cnt('PARTIAL')+cnt('SKIPPED'),n:'Coverage gaps are never hidden'},{l:'Failed',v:cnt('FAILED'),n:'Needs an administrator'},{l:'Model and tool cost',v:'$'+cost.toFixed(2),n:'For the runs shown'}])
  +`<div class="tabs" role="tablist" aria-label="Agent operations">${tabs}</div><section class="panel">${body}</section>`;
};
