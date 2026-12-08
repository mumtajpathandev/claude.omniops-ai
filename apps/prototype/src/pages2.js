'use strict';
const short=n=>n.split(' (')[0];
const SRC_KIND={ok:['good','Up to date'],lag:['warn','Behind'],partial:['warn','Partial'],error:['crit','Paused']};
const covBar=(v,st)=>`<span style="display:inline-flex;gap:8px;align-items:center"><span class="cov ${st==='error'?'crit':st==='ok'?'':'warn'}"><i style="width:${v}%"></i></span>${v}%</span>`;
const allSources=()=>[...SOURCES,...D.extraSources];

/* ---------- integrations ---------- */
pages.integrations=()=>{
  const all=allSources(),bad=all.filter(s=>s.status!=='ok'),tab=S.tab.integrations||'connected';
  const avg=Math.round(all.reduce((a,s)=>a+s.cov,0)/all.length);
  const tabs=[['connected','Connected'],['marketplace','Marketplace']].map(([k,l])=>`<button role="tab" aria-selected="${tab===k}" data-act="tab" data-id="integrations:${k}">${l}</button>`).join('');
  let body;
  if(tab==='connected')body=dt('sources',{label:'Connected sources',exportName:'omniops-sources',ph:'Search sources and categories',rows:all,attrs:s=>`data-act="src-open" data-id="${s.id}"`,cols:[
    {k:'name',h:'Source',v:s=>s.name,r:s=>`<button class="rowlink" tabindex="-1">${esc(s.name)}</button>`},{k:'cat',h:'Category',v:s=>s.cat},
    {k:'last',h:'Last collection',v:s=>relMin(s.last),t:s=>s.last},
    {k:'next',h:'Next expected',v:s=>relMin(s.next)==null?null:-relMin(s.next),t:s=>s.next,r:s=>s.status==='lag'?`<span class="urgent">${esc(s.next)}</span>`:esc(s.next)},
    {k:'obs',h:'Source timestamp',v:s=>relMin(s.obs),t:s=>s.obs},
    {k:'cov',h:'Coverage',num:1,v:s=>s.cov,t:s=>s.cov+'%',r:s=>covBar(s.cov,s.status)},
    {k:'status',h:'Status',v:s=>s.status==='ok'?3:s.status==='lag'?2:s.status==='partial'?1:0,t:s=>SRC_KIND[s.status][1],r:s=>pill(...SRC_KIND[s.status])}]});
  else{
    const q=(S.q.market||'').toLowerCase(),list=CATALOG.filter(c=>!q||(c[0]+c[1]).toLowerCase().includes(q));
    const conn=n=>all.some(s=>s.name.toLowerCase().startsWith(n.split(' ')[0].toLowerCase()));
    body=`<div class="pacts" style="margin-bottom:14px"><label class="vh" for="mq">Search integrations</label><input id="mq" type="search" data-input="market" placeholder="Search integrations" value="${esc(S.q.market||'')}" style="width:min(320px,100%)"></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px">${list.map(c=>`<div class="panel" style="padding:14px"><b>${esc(c[0])}</b><div class="muted sm" style="margin-bottom:10px">${esc(c[1])}</div>${conn(c[0])?pill('good','Connected'):btn('Connect',{act:'src-connect',id:c[0]+'|'+c[1],sm:1,icon:'plug'})}</div>`).join('')||'<div class="empty"><b>No integrations match</b>Try a different name or category.</div>'}</div>`;
  }
  return head({crumb:'Platform / Integration marketplace',answer:`${all.length-bad.length} of ${all.length} sources are up to date. ${bad.length?bad.map(s=>short(s.name)).join(', ')+(bad.length>1?' need':' needs')+' attention.':'Nothing needs attention.'}`,sub:'Every source shows when it last collected, when it is next due, the time of the source data itself, and how much it covers. A source that fails is shown as a gap in coverage, never as complete.',actions:exportBtn('sources')})
  +ledger([{l:'Connected sources',v:all.length,n:`${new Set(all.map(s=>s.cat)).size} categories`},{l:'Up to date',v:all.length-bad.length,n:'Collected within the expected window'},{l:'Need attention',v:bad.length,n:'Behind, partial or paused'},{l:'Average coverage',v:avg+'%',n:'Share of expected objects collected'}])
  +`<div class="tabs" role="tablist" aria-label="Integrations">${tabs}</div><section class="panel">${body}</section>`;
};
function srcDrawerBody(id){
  const s=allSources().find(x=>x.id===id),perms=PERMS[s.cat]||PERMS.default,adm=can('admin.edit');
  return `<div class="pacts" style="margin-bottom:12px">${pill(...SRC_KIND[s.status])}<span class="muted sm">${esc(s.cat)}</span></div>
  ${s.note?callout(s.status==='error'?'crit':'warn',esc(s.note)):''}
  ${kv([['Last successful collection',esc(s.last)],['Next expected',esc(s.next)],['Source timestamp',esc(s.obs)],['Coverage',covBar(s.cov,s.status)],['API quota used',s.quota+'%']])}
  <div class="pacts" style="margin-top:14px">${btn('Test connection',{act:'src-test',id,icon:'refresh',sm:1})}${s.status==='error'?btn('Renew access',{act:'src-fix',id,icon:'plug',sm:1,kind:'primary',dis:!adm.ok,why:adm.reason}):''}${s.status==='lag'?btn('Retry now',{act:'src-fix',id,icon:'refresh',sm:1,kind:'primary'}):''}</div>${s.status==='error'?reasonLines([['Renew access',adm]]):''}
  <h3 style="margin:22px 0 4px">Permissions granted, and why</h3><p class="sm muted" style="margin:0 0 6px">OmniOps asks for the narrowest access that works. Read-only unless stated.</p>
  <div class="list">${perms.map(p=>`<div class="li" style="align-items:flex-start"><div><b>${esc(p[0])}</b><div class="muted sm">${esc(p[1])}</div></div>${pill(/Create/.test(p[0])?'warn':'good',/Create/.test(p[0])?'After approval':'Read-only')}</div>`).join('')}</div>
  <h3 style="margin:22px 0 8px">Coverage limits</h3><p class="sm" style="margin:0">${s.status==='ok'?'No known gaps.':esc(s.note)}</p>`;
}

/* ---------- topology ---------- */
function impactedOf(id){
  const set=new Set(),q=[id],edges=TOPO.edges.filter(e=>S.graph.inferred||e.kind!=='inferred');
  while(q.length){const t=q.shift();edges.forEach(e=>{if(e.to===t&&!set.has(e.from)){set.add(e.from);q.push(e.from)}})}
  return set;
}
const KIND_LABEL={runtime:'Runtime evidence',code:'Code reference',inferred:'Inferred'};
pages.topology=()=>{
  const g=S.graph,node=g.sel&&TOPO.nodes.find(n=>n.id===g.sel),imp=node?impactedOf(node.id):new Set();
  const infN=TOPO.edges.filter(e=>e.kind==='inferred').length;
  const answer=node?`${imp.size} ${plural(imp.size,'asset depends','assets depend')} on ${node.name}${imp.size?`, ${[...imp].filter(i=>TOPO.nodes.find(n=>n.id===i).crit).length} of them critical`:''}.`:`${TOPO.nodes.length} assets and ${TOPO.edges.length} relationships are mapped. ${infN} links are inferred and still need confirming.`;
  const edge=g.edge&&TOPO.edges.find(e=>e.id===g.edge);
  const spec={key:'topo',type:'graph',nodes:TOPO.nodes,edges:TOPO.edges,sel:g.sel,selEdge:g.edge,impacted:imp,showInferred:g.inferred,h:470};
  let side;
  if(edge){const a=TOPO.nodes.find(n=>n.id===edge.from),b=TOPO.nodes.find(n=>n.id===edge.to);side=`<section class="panel"><div class="ph"><div><h3>${esc(a.name)} depends on ${esc(b.name)}</h3><p class="q">Relationship evidence</p></div></div>${kv([['Evidence type',pill(edge.kind==='inferred'?'unk':'info',KIND_LABEL[edge.kind])],['Confidence',edge.conf+'%'],['Last observed',esc(edge.seen)],['Source',esc(edge.src)]])}${edge.kind==='inferred'?callout('warn','This link is inferred. It is shown for review and is never treated as authoritative until evidence confirms it.'):''}${btn('Clear selection',{act:'graph-clear',sm:1,kind:'ghost'})}</section>`}
  else if(node){side=`<section class="panel"><div class="ph"><div><h3>${esc(node.name)}</h3><p class="q">${esc(node.sub)}${node.crit?' · Critical':''}</p></div></div><p class="sm" style="margin:0 0 8px">If ${esc(node.name)} fails, these assets are affected:</p>${imp.size?`<div class="list">${[...imp].map(i=>{const n=TOPO.nodes.find(x=>x.id===i);return `<button class="li" data-act="gnode" data-id="${n.id}"><div><b>${esc(n.name)}</b><div class="muted sm">${esc(n.sub)}</div></div>${n.crit?pill('serious','Critical'):''}</button>`}).join('')}</div>`:'<p class="muted sm">Nothing depends on it in the mapped evidence.</p>'}<div class="pacts" style="margin-top:14px">${btn('Open in inventory',{act:'go',id:'inventory',attrs:`data-go="inventory" data-sel="${esc(node.name)}"`,sm:1,icon:'ext'})}${btn('Clear selection',{act:'graph-clear',sm:1,kind:'ghost'})}</div></section>`}
  else side=`<section class="panel"><div class="ph"><div><h3>How to read this</h3></div></div><div class="list"><div class="li"><span>Solid line</span><span class="muted sm">Runtime evidence (traces, metrics)</span></div><div class="li"><span>Dashed line</span><span class="muted sm">Code or configuration reference</span></div><div class="li"><span>Dotted line</span><span class="muted sm">Inferred, needs confirming</span></div><div class="li"><span>Dark dot on a node</span><span class="muted sm">Critical service</span></div></div><p class="sm muted">Arrows point from an asset to what it depends on. Select an asset to see what breaks if it fails. Select a line to see its evidence.</p></section>`;
  return head({crumb:'Operations / Asset topology',answer,sub:'Select an asset to see its blast radius, or a line to see the evidence behind a relationship.',actions:`<label class="chk" style="margin:0"><input type="checkbox" data-input="graph-inf" ${g.inferred?'checked':''}><span>Show inferred links</span></label>`})
  +`<div class="cols" style="margin-top:22px;grid-template-columns:minmax(0,1fr)"><section class="panel"><div class="ph"><div><h3>Dependency map</h3><p class="q">Updated 3 min ago · 92% of expected relationships have evidence</p></div></div>${chart(spec)}</section><div class="sticky">${side}</div></div>`;
};

/* ---------- inventory ---------- */
const FAMS=[['repo','Git repositories',1240],['k8s','Kubernetes',5240],['compute','Compute',3400],['db','Databases',2310],['storage','Object storage',2020],['jobs','Jobs',1560],['kafka','Kafka',980],['network','Network',760],['cache','Caches',480],['other','Other',436]];
const HEALTH_PILL={healthy:['good','Healthy'],review:['warn','Needs review'],unknown:['unk','Unknown']};
const HL={healthy:'Healthy',review:'Needs review',unknown:'Unknown'},HR={unknown:0,review:1,healthy:2},CR={Critical:4,High:3,Medium:2,Low:1};
const pctF=n=>n==null?'Unknown':n+'%';
/* column builders: v = sort value, t = text for search and export, r = rendered html */
const xc=(k,h,sv,tx,o={})=>Object.assign({k,h,v:a=>sv(a.x||{},a),t:a=>{const x=tx(a.x||{},a);return x==null?'Unknown':String(x)},r:o.r||null},o);
const AC={
 name:{k:'name',h:'Asset',v:a=>a.name,t:a=>a.name+' '+a.type,r:a=>`<button class="rowlink" tabindex="-1">${esc(a.name)}</button><span class="sub2">${esc(a.type)} · ${esc(a.cloud)}</span>`},
 owner:{k:'owner',h:'Owner',v:a=>a.owner},
 bu:{k:'bu',h:'Business unit',v:a=>a.bu},
 env:{k:'env',h:'Environment',v:a=>a.env},
 crit:{k:'crit',h:'Criticality',v:a=>CR[a.crit],t:a=>a.crit,r:a=>esc(a.crit)},
 type:{k:'type',h:'Type',v:a=>a.type},
 health:{k:'health',h:'Health',v:a=>HR[a.health],t:a=>HL[a.health],r:a=>pill(...HEALTH_PILL[a.health])},
 seen:{k:'seen',h:'Last seen',v:a=>relMin(a.fresh),t:a=>a.fresh==='unknown'?'No recent evidence':a.fresh,r:a=>a.fresh==='unknown'?pill('unk','No recent evidence'):esc(a.fresh)},
 cov:{k:'cov',h:'Coverage',num:1,v:a=>a.cov,t:a=>a.cov+'%',r:a=>covBar(a.cov,a.cov<80?'partial':'ok')},
 cost:{k:'cost',h:'Cost per month',num:1,v:a=>a.cost,t:a=>usd(a.cost),r:a=>usd(a.cost)}
};
const ONOFF=v=>v==='On'?pill('good','On'):pill('warn','Off');
const INV={
 all:{spec:[]},
 repo:{spec:[xc('lang','Language',x=>x.lang,x=>x.lang),xc('commit','Last commit',x=>x.cd,x=>x.commit),xc('prs','Open pull requests',x=>x.prs,x=>x.prs,{num:1}),xc('con','Contributors',x=>x.con,x=>x.con,{num:1}),xc('prot','Branch protection',x=>x.prot==='Yes'?1:0,x=>x.prot==='Yes'?'On':'Off',{r:a=>ONOFF(a.x.prot==='Yes'?'On':'Off')})]},
 k8s:{spec:[xc('cluster','Cluster',x=>x.cluster,x=>x.cluster),xc('ns','Namespace',x=>x.ns,x=>x.ns),xc('pods','Pods',x=>x.pods,x=>x.pods,{num:1}),xc('cpu','CPU use',x=>x.cpu,x=>pctF(x.cpu),{num:1})]},
 db:{spec:[xc('engine','Engine',x=>x.engine,x=>x.engine),xc('ver','Version',x=>x.ver,x=>x.ver),xc('gb','Storage',x=>x.gb,x=>x.gb>=1000?(x.gb/1000).toFixed(1)+' TB':x.gb+' GB',{num:1}),xc('role','Role',x=>x.role,x=>x.role),xc('reps','Replicas',x=>x.reps,x=>x.reps,{num:1})]},
 kafka:{spec:[xc('brokers','Brokers',x=>x.brokers,x=>x.brokers,{num:1}),xc('parts','Partitions',x=>x.parts,x=>x.parts,{num:1}),xc('lag','Consumer lag',x=>x.lag,x=>x.lag==null?'Unknown':N(x.lag),{num:1,r:a=>a.x.lag==null?pill('unk','Unknown'):N(a.x.lag)}),xc('ver','Version',x=>x.ver,x=>x.ver)]},
 cache:{spec:[xc('engine','Engine',x=>x.engine,x=>x.engine),xc('nodes','Nodes',x=>x.nodes,x=>x.nodes,{num:1}),xc('mem','Memory used',x=>x.mem,x=>x.mem+'%',{num:1}),xc('hit','Hit rate',x=>x.hit,x=>x.hit+'%',{num:1}),xc('evict','Evictions per minute',x=>x.evict,x=>x.evict,{num:1})]},
 storage:{spec:[xc('tb','Size',x=>x.tb,x=>x.tb+' TB',{num:1}),xc('objs','Objects',x=>x.objs,x=>x.objs>=1000?(x.objs/1000).toFixed(1)+'B':x.objs+'M',{num:1}),xc('ver','Versioning',x=>x.ver==='On'?1:0,x=>x.ver,{r:a=>ONOFF(a.x.ver)}),xc('pub','Public access',x=>x.pub,x=>x.pub),xc('acc','Last access',x=>relMin(x.acc),x=>x.acc)]},
 compute:{spec:[xc('n','Instances',x=>x.n,x=>x.n,{num:1}),xc('itype','Instance type',x=>x.itype,x=>x.itype),xc('cpu','CPU use',x=>x.cpu,x=>pctF(x.cpu),{num:1,r:a=>a.x.cpu==null?pill('unk','Unknown'):a.x.cpu+'%'})]},
 network:{spec:[xc('rps','Traffic',x=>x.rps,x=>x.rps==null?'n/a':N(x.rps)+' req/s',{num:1}),xc('cert','Certificate expires',x=>x.certD,x=>x.certD==null?'n/a':'in '+x.certD+' days',{r:a=>a.x.certD!=null&&a.x.certD<30?`<span class="urgent">in ${a.x.certD} days</span>`:esc(a.x.certD==null?'n/a':'in '+a.x.certD+' days')})]},
 jobs:{spec:[xc('sched','Schedule',x=>x.sched,x=>x.sched),xc('last','Last run',x=>relMin(x.last),x=>x.last),xc('out','Last result',x=>x.out,x=>x.out,{r:a=>pill(a.x.out==='Succeeded'?'good':a.x.out==='Failed'?'crit':'unk',a.x.out)}),xc('avg','Typical duration',x=>durSec(x.avg),x=>x.avg||'n/a')]}
};
pages.inventory=()=>{
  const tab=S.tab.inventory&&INV[S.tab.inventory]?S.tab.inventory:'all';
  const base=ASSETS.filter(a=>inScope(a)&&fOK({health:a.health,bu:a.bu})),cnt=k=>k==='all'?base.length:base.filter(a=>famOf(a.type)===k).length;
  const rows=tab==='all'?base:base.filter(a=>famOf(a.type)===tab);
  const cols=tab==='all'?[AC.name,AC.owner,AC.bu,AC.env,AC.crit,AC.health,AC.seen,AC.cost]:[AC.name,AC.owner,AC.bu,...INV[tab].spec,AC.health,AC.seen,AC.cost];
  const tabs=[['all','All assets'],...FAMS.filter(f=>INV[f[0]]).map(f=>[f[0],f[1]])].map(([k,l])=>`<button role="tab" aria-selected="${tab===k}" data-act="tab" data-id="inventory:${k}">${l}<span class="tcount">${cnt(k)}</span></button>`).join('');
  const tl=(tab==='all'?'All assets':FAMS.find(f=>f[0]===tab)[1]);
  return head({crumb:'Operations / Asset inventory',answer:`${N(ESTATE.total)} assets discovered. ${ESTATE.ownerPct}% have an owner and ${ESTATE.freshPct}% have fresh evidence.`,sub:'Pick a type to see the columns that matter for it. Click a column heading to sort, type in the box under it to filter, or search every column at once.',actions:btn('Define asset type',{act:'at-new',id:'blank',icon:'plus',dis:!can('data.define').ok,why:can('data.define').reason})+exportBtn('inventory')})
  +scopeBar()+ledger([{l:'Discovered',v:N(ESTATE.total),n:'Across 14 sources',trust:trust({fresh:'Updated 2 min ago',cov:94})},{l:'Owner assigned',viz:meter([{p:ESTATE.ownerPct,c:'var(--series)'}],'Owner assigned '+ESTATE.ownerPct+' percent'),v:pc(ESTATE.ownerPct),n:`${N(Math.round(ESTATE.total*(100-ESTATE.ownerPct)/100))} assets have no owner`},{l:'Fresh evidence',viz:meter([{p:ESTATE.freshPct,c:'var(--good)'}],'Fresh evidence '+ESTATE.freshPct+' percent'),v:pc(ESTATE.freshPct),n:'Inside the configured freshness window'},{l:'Protected',v:staleStats().PROTECTED_NOT_STALE,n:'Skipped by stale scans',go:'stale',fl:['state','PROTECTED_NOT_STALE','Protected']}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>Assets by type</h3><p class="q">Select a type to open its tab.</p></div></div>${hbar(FAMS.map(([key,label,value])=>({label,value,key})),{dim:'family'})}</section><section class="panel"><div class="ph"><div><h3>How fresh is the evidence?</h3><p class="q">Hatched means unknown. It is not counted as fresh.</p></div></div>${stackbar([{label:'Fresh',value:16805,color:'var(--good)',key:'fresh'},{label:'Aging',value:940,color:'var(--warn)',key:'aging'},{label:'Stale',value:295,color:'var(--serious)',key:'stale'},{label:'Unknown',value:386,hatch:true,key:'unknown'}])}</section></div>
  <div class="tabs" role="tablist" aria-label="Asset types" style="margin-top:20px">${tabs}</div>
  <section class="panel"><div class="ph"><div><h3>${esc(tl)}</h3><p class="q">${INV[tab].custom?esc(CUSTOM_ATYPES.find(c=>c.key===tab).status==='ok'?'Defined by you. Found in the first full read; later reads fetch only changes.':'First discovery is running. It reads everything.'):'Sample records loaded in this prototype. Totals above cover the whole estate.'}</p></div>${tab==='all'?'':atfBar(tab)}</div>${dt('inv-'+tab,{label:tl,cols,rows,exportName:'omniops-'+tab,attrs:a=>`data-act="asset-open" data-id="${esc(a.id)}"`,ph:'Search '+tl.toLowerCase()+', owners, types'})}</section>`;
};
function assetDrawerBody(id){
  const a=ASSETS.find(x=>x.id===id),sc=STALE.find(c=>c.id===id),node=TOPO.nodes.find(n=>n.name===id);
  const deps=node?TOPO.edges.filter(e=>e.from===node.id).map(e=>TOPO.nodes.find(n=>n.id===e.to).name):[];
  const ev=[['Inventory record',a.cloud+' resource API','Observed '+(a.fresh==='unknown'?'unknown':a.fresh),'Coverage window: last 24 h','Confidence: High',''],['Ownership',a.cloud==='AWS'?'Tags + directory sync':'Labels + directory sync','Observed 1 h ago','Coverage window: current','Confidence: '+(a.owner?'High':'Low'),''],['Cost',a.cloud==='GitHub'?'GitHub Actions usage report':a.cloud+' billing export','Billing through Dec 2','Coverage window: last 30 days','Confidence: High','Amortized cost; shared costs allocated by usage.']];
  return `<div class="pacts" style="margin-bottom:12px">${pill(...HEALTH_PILL[a.health])}${sc?pill(STATE_KIND[sc.state],STATE_LABEL[sc.state]):''}</div>
  ${kv([['Type',esc(a.type)],['Owner',esc(a.owner)],['Environment',esc(a.env)],['Criticality',esc(a.crit)],['Cost',usd(a.cost)+' per month'],['Stable ID',`<span class="hash">ast-${shash(a.id).slice(0,10)}</span>`],['Depends on',deps.length?deps.map(esc).join(', '):'No mapped dependencies']])}
  ${(()=>{const cc=CUSTOM_ATYPES.find(c=>c.label===a.type);if(cc&&!cc.own)return '<h3 style="margin:18px 0 4px">Details</h3>'+kv(cc.attrs.map(([n])=>[n,esc(String(a.x[n]))]));const f=INV[famOf(a.type)];return f&&f.spec.length?'<h3 style="margin:18px 0 4px">Details</h3>'+kv(f.spec.map(c=>[c.h,esc(c.t(a))])):''})()}
  ${(()=>{const c=CUSTOM_ATYPES.find(c=>c.label===a.type);return c?'<h3 style="margin:18px 0 4px">Defined by you</h3>'+kv([['Identified by',esc(c.ident||'Not set')],['Cost mapped by',esc(c.costmap||'Not set')],['Stale governance',c.stale==='Yes'?'Eligible. Candidates need L5 approval like any asset.':'Not eligible']]):''})()}
  ${relatedDataHtml(a)}
  ${sc?`<div class="pacts" style="margin-top:14px">${btn('Open governance record',{act:'go',id:'stale',attrs:`data-go="stale" data-sel="${esc(sc.id)}"`,sm:1,icon:'ext'})}</div>`:''}
  ${node?`<div class="pacts" style="margin-top:8px">${btn('Show in topology',{act:'go',id:'topology',attrs:`data-go="topology" data-sel="${node.id}"`,sm:1,icon:'network'})}</div>`:''}
  <h3 style="margin:22px 0 4px">Where this came from</h3><p class="sm muted" style="margin:0 0 6px">Each fact carries its source, when it was seen, and how far it can be trusted.</p>
  ${ev.map(e=>`<div class="ev"><div>${ico('info',18)}</div><div><b>${esc(e[0])}</b><div class="meta">${esc(e[1])} · ${esc(e[2])}</div><div class="meta">${esc(e[3])} · ${esc(e[4])}</div>${e[5]?`<div class="meta">Limitation: ${esc(e[5])}</div>`:''}</div></div>`).join('')}`;
}

/* ---------- finops ---------- */
const FWD=(()=>{const r=rng(5);return Array.from({length:14},(_,i)=>Math.round(94700*(1+.006*i)+(r()-.5)*1800))})();
pages.finops=()=>{
  const f=BASIS[S.basis],tot=SPEND_TOTAL*f,bud=BUDGET_TOTAL*f,v=(tot-bud)/bud*100,fc=tot*1.025;
  const rows=BUS.filter(b=>inBU(b)&&fOK({bu:b}));
  const act30=SPENDD.slice(-30).map(x=>Math.round(x*f)),fwd=FWD.map(x=>Math.round(x*f));
  const apps=STALE.filter(c=>c.state==='APPROVED_STALE');
  const seg=['actual','amortized','blended','list'].map(k=>`<button data-act="basis" data-id="${k}" aria-pressed="${S.basis===k}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('');
  return head({crumb:'Intelligence / FinOps and cost',answer:`Spend is ${usdK(tot)} over the last 30 days, ${Math.abs(v).toFixed(1)}% ${v<=0?'under':'over'} budget. The forecast for the next 30 days is ${usdK(fc)}.`,sub:`Cost basis: ${S.basis}. Potential savings are estimates; realized savings are verified in billing. They are shown apart so one is never mistaken for the other.`,actions:`<div class="seg" role="group" aria-label="Cost basis">${seg}</div>${exportBtn('ledger','Export ledger')}`})
  +scopeBar()+`<div class="cmt7-link">${callout('plain','<b>Commitment coverage.</b> See how much steady spend reserved and committed pricing covers, and what to consider buying. Advice only.')}${btn('Commitment coverage',{act:'go',attrs:'data-go="commit"',sm:1,icon:'ext'})}</div>`+ledger([{l:'Spend, last 30 days',viz:meter([{p:tot/Math.max(tot,bud)*100,c:'var(--series)'}],'Spend against budget marker',bud/Math.max(tot,bud)*100),v:usdK(tot),n:`${S.basis[0].toUpperCase()+S.basis.slice(1)} cost`,trust:trust({fresh:'Billing through Dec 2',cov:98})},{l:'Forecast, next 30 days',viz:meter([{p:fc/Math.max(fc,bud)*100,c:'var(--series-lt)'}],'Forecast against budget marker',bud/Math.max(fc,bud)*100),v:usdK(fc),n:'Modelled estimate',trust:trust({fresh:'Modelled today',cov:96})},{l:'Potential savings',viz:savingsBar(f,{h:1}),v:`${usdK(potential())}<span class="muted" style="font-size:15px;font-weight:500">/mo</span>`,n:`Estimate · ${apps.length} L5-approved assets`,go:'stale'},{l:'Realized savings',viz:savingsBar(f,{h:1}),v:`${usdK(REALIZED.monthly)}<span class="muted" style="font-size:15px;font-weight:500">/mo</span>`,n:'Verified in billing, imported'}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>Spend and forecast</h3><p class="q">Daily spend. The dashed line is a forecast.</p></div><div class="acts">${tableBtn('fin-trend')}</div></div>${chart({key:'fin-trend',type:'line',title:'Daily spend and forecast',labels:[...dayLabels(30),...futureLabels(14)],series:[{name:'Daily spend',values:[...act30,...fwd],color:'var(--series)',dashFrom:29}],legend:[{name:'Actual',color:'var(--series)'},{name:'Forecast',color:'var(--series)',dashed:true}],fmt:usdK,yw:58,h:230,summary:`Spend averages ${usdK(act30.reduce((a,b)=>a+b,0)/30)} a day and is forecast to reach ${usdK(fwd[13])} a day.`})}</section>
  <section class="panel"><div class="ph"><div><h3>Budget and actual by business unit</h3><p class="q">Select a bar to filter the table below.</p></div><div class="acts">${tableBtn('fin-bu')}</div></div>${chart({key:'fin-bu',type:'vbar',title:'Budget and actual',labels:rows.map(b=>b.slice(0,8)),keys:rows,drill:'bu',series:[{name:'Actual',values:rows.map(b=>Math.round(SPEND[b]*f)),color:'var(--series)'},{name:'Budget',values:rows.map(b=>Math.round(BUDGET[b]*f)),color:'var(--neutral-fill)'}],fmt:usdK,yw:56,h:230,summary:`${rows.filter(b=>SPEND[b]>BUDGET[b]).length} of ${rows.length} business units are over budget.`})}</section></div>
  <section class="panel" style="margin-top:20px"><div class="ph"><div><h3>Potential and realized savings</h3><p class="q">Two different measures drawn against total cost. They are never added together.</p></div></div>${savingsCard(f)}<div style="height:24px"></div><div class="cols even" style="gap:28px"><div><div>${pill('info','Estimate')}</div><p class="sm muted" style="margin:6px 0 10px">Monthly run-rate of assets an L5 approved as stale. Not cash saved. Protected assets are excluded (${usd(protectedCost())}/mo).</p><div class="list">${apps.map(c=>`<button class="li" data-act="go" data-go="stale" data-sel="${c.id}"><div><b>${esc(c.name)}</b><div class="muted sm">${esc(c.bu)} · ${esc(c.savings.conf)} confidence</div></div><b>${usd(c.savings.monthly)}</b></button>`).join('')}</div></div>
  <div><div>${pill('good','Verified')}</div><p class="sm muted" style="margin:6px 0 10px">A confirmed reduction after assets were actually decommissioned through a separate process.</p>${kv([['Verified by',esc(REALIZED.source)],['Measurement window',esc(REALIZED.window)],['Counted when','Decommissioning evidence and a billing reduction both exist']])}${callout('plain','Whether decommissioning runs inside OmniOps or stays an external process is an open decision (DEC-06). Until then, realized savings are imported from billing.')}</div></div></section>
  <div class="cols even" style="margin-top:20px"><section class="panel"><div class="ph"><div><h3>Cost anomalies</h3><p class="q">What changed, and what OmniOps thinks is behind it.</p></div></div>${tbl({label:'Cost anomalies',cols:[{h:'Anomaly'},{h:'Change'},{h:'Status'}],rows:ANOM.filter(a=>inBU(a.bu)).map(a=>({attrs:`data-act="anom-open" data-id="${a.id}"`,cells:[`<button class="rowlink" tabindex="-1">${esc(a.t)}</button><span class="sub2">${esc(a.bu)}</span>`,esc(a.d),pill(a.st==='New'?'warn':'neutral',a.st)]}))})}</section>
  <section class="panel"><div class="ph"><div><h3>Cost by business unit</h3><p class="q">Allocation coverage 96%. The remaining 4% is unallocated.</p></div></div>${tbl({label:'Cost by business unit',cols:[{h:'Business unit'},{h:'Spend',num:true},{h:'Budget',num:true},{h:'Variance',num:true}],rows:rows.map(b=>{const s=SPEND[b]*f,bd=BUDGET[b]*f,x=(s-bd)/bd*100;return{cells:[esc(b),`${usdK(s)}<div class="viz" style="max-width:90px;margin:3px 0 0 auto">${meter([{p:s/Math.max(...BUS.map(q=>SPEND[q]*f))*100,c:x>0?'var(--serious)':'var(--series)'}],'Spend relative to the largest business unit',bd/Math.max(...BUS.map(q=>SPEND[q]*f))*100)}</div>`,usdK(bd),`<span style="${x>0?'color:var(--crit-t);font-weight:600':''}">${x>0?'+':''}${x.toFixed(1)}%</span>`]}})})}</section></div>`;
};

/* ---------- AI engineering review ---------- */
function miniSteps(r){return `<span class="mini-steps" role="img" aria-label="Gate ${r.stage} of 8 reached">${GATES.map((g,i)=>`<i class="${i<r.stage?'d':i===r.stage?'c':''}"></i>`).join('')}</span>`}
function recDetail(r){
  const req=r.pr&&APPROVALS.find(a=>a.id===r.pr),dep=r.dep&&APPROVALS.find(a=>a.id===r.dep);
  const perm=can('rec.request');let action='';
  if(r.advisory)action=`${callout('plain','Advisory only. OmniOps cannot change live configuration. A person makes this change with your existing tools.')}${btn(r.ack?'Acknowledged':'Acknowledge',{act:'rec-ack',id:r.id,icon:'check',sm:1,dis:r.ack,why:'Already acknowledged.'})}`;
  else if(r.stage===2&&req&&req.state==='PENDING')action=`${callout('info',`Waiting for approval of pull request creation (${esc(req.id)}). Nothing is created before then.`)}${btn('Open approval',{act:'go',id:'approvals',attrs:`data-go="approvals" data-sel="${req.id}"`,sm:1,icon:'ext'})}`;
  else if(r.stage===2)action=`${btn('Request pull request approval',{act:'rec-request',id:r.id,kind:'primary',icon:'pr',dis:!perm.ok,why:perm.reason})}${reasonLines([['Request',perm]])}`;
  else if(r.stage===5&&dep&&dep.state==='PENDING')action=`${callout('info','Merged by your reviewers. A separate deployment approval is waiting.')}${btn('Open approval',{act:'go',id:'approvals',attrs:`data-go="approvals" data-sel="${dep.id}"`,sm:1,icon:'ext'})}`;
  else if(r.stage===3)action=callout('info','Approved. OmniOps is creating the code-only pull request.');
  return `<section class="panel" aria-label="${esc(r.title)}"><div class="ph"><div><h3 style="font-size:19px">${esc(r.title)}</h3><p class="q">${esc(r.domain)} · ${esc(r.asset)} · Owner ${esc(r.owner)}</p></div>${pill(SEV_KIND[r.sev],r.sev)}</div>
  ${kv([['Why it matters',esc(r.why)],['Impact',esc(r.impact)],['Proposed change',esc(r.change)],['Test strategy',esc(r.tests)],['Confidence',r.conf+'%'],['Expires',esc(r.expires)]])}
  <div style="margin-top:16px">${action}</div>
  <h3 style="margin:22px 0 10px">Where it is in the process</h3><ol class="gates">${GATES.map((g,i)=>`<li class="gate ${i<r.stage?'done':i===r.stage?'cur':''}"><div class="dot">${i<r.stage?ico('check',14):i+1}</div><div><h4>${esc(g[0])}${i===r.stage?' · next':''}${i===3&&r.prNum?` · #${r.prNum}`:''}</h4><p>${esc(g[1])}</p></div></li>`).join('')}</ol>
  <p class="sm muted">Each gate is a separate decision. Approving one never approves the next.</p></section>`;
}
pages['ai-review']=()=>{
  const open=RECS.filter(r=>r.stage<8),ready=RECS.filter(r=>r.stage===2&&!r.advisory&&!(r.pr&&APPROVALS.find(a=>a.id===r.pr&&a.state==='PENDING'))).length,pend=APPROVALS.filter(a=>a.kind==='pr'&&a.state==='PENDING').length;
  const list=RECS.filter(r=>fOK({sev:r.sev,domain:r.domain}));let sel=RECS.find(r=>r.id===S.sel['ai-review']);if(!sel||!list.includes(sel))sel=list[0];
  const dom={};open.forEach(r=>dom[r.domain]=(dom[r.domain]||0)+1);
  const out=[['Recommended',RECS.filter(r=>r.stage===2).length],['Approved, PR in progress',RECS.filter(r=>r.stage===3||r.stage===4).length],['Merged, awaiting deployment',RECS.filter(r=>r.stage===5||r.stage===6).length],['Deployed, under observation',RECS.filter(r=>r.stage===7).length],['Verified in production',RECS.filter(r=>r.stage===8).length]];
  return head({crumb:'Intelligence / AI engineering review',answer:`${open.length} recommendations are open. ${ready} ${plural(ready,'is','are')} ready for a pull request request and ${pend} ${plural(pend,'pull request waits','pull requests wait')} for approval.`,sub:'AI proposes. People approve each gate: pull request creation, merge, and deployment. OmniOps cannot merge, deploy, or change live infrastructure.',actions:exportBtn('recs')})
  +scopeBar()+ledger([{l:'Open recommendations',v:open.length,n:'Across 8 review domains'},{l:'High severity',v:open.filter(r=>r.sev==='High').length,n:'Need engineering review'},{l:'Waiting for approval',v:pend,n:'Pull request creation',go:'approvals'},{l:'Verified in production',v:RECS.filter(r=>r.stage===8).length,n:'Outcome observed after deployment'}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>Open findings by domain</h3><p class="q">Select a domain to filter the list.</p></div></div>${hbar(Object.entries(dom).sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label,value})),{dim:'domain'})}</section><section class="panel"><div class="ph"><div><h3>From recommendation to outcome</h3><p class="q">How many are at each stage.</p></div></div>${hbar(out.map(([label,value])=>({label,value})),{})}</section></div>
  <div class="cols" style="margin-top:20px"><section class="panel"><div class="ph"><div><h3>Recommendations</h3><p class="q">Select one to review the evidence and next step.</p></div></div>${tbl({label:'Recommendations',sel:sel&&sel.id,cols:[{h:'Recommendation'},{h:'Severity'},{h:'Progress'}],rows:list.map(r=>({id:r.id,attrs:`data-act="sel-rec" data-id="${r.id}"`,cells:[`<button class="rowlink" tabindex="-1">${esc(r.title)}</button><span class="sub2">${esc(r.domain)} · ${esc(r.asset)}</span>`,pill(SEV_KIND[r.sev],r.sev),miniSteps(r)]}))})}</section><div class="sticky">${sel?recDetail(sel):''}</div></div>`;
};

/* ---------- executive insights ---------- */
const wk=Array.from({length:12},(_,i)=>new Date(2026,11,3-7*(11-i)).toLocaleDateString('en-US',{month:'short',day:'numeric'}));
pages.insights=()=>{
  const v=(SPEND_TOTAL-BUDGET_TOTAL)/BUDGET_TOTAL*100,hi=RECS.filter(r=>r.stage<8&&r.sev==='High').length;
  return head({crumb:'Command / Executive insights',answer:`Reliability is on target and spend is ${Math.abs(v).toFixed(1)}% ${v<=0?'under':'over'} budget. ${hi} high-severity findings are open.`,sub:'The few things leadership should know this week, with the evidence one click away.',actions:exportBtn('dashboard','Export summary')})
  +scopeBar()+ledger([{l:'Availability, 30 days',viz:spark([99.93,99.95,99.91,99.94,99.96,99.9,99.92,99.95,99.97,99.93,99.94,99.94],'var(--series)',150,26),v:'99.94%',n:'Target 99.90%',trust:trust({fresh:'Updated 1 min ago',cov:95}),go:'monitoring'},{l:'Cost against budget',viz:meter([{p:SPEND_TOTAL/BUDGET_TOTAL*100,c:'var(--series)'}],'Share of budget used',100),v:`${v<=0?'−':'+'}${Math.abs(v).toFixed(1)}%`,n:`${usdK(SPEND_TOTAL)} of ${usdK(BUDGET_TOTAL)}`,go:'finops'},{l:'High-severity findings',v:hi,n:'Open across engineering and security',go:'ai-review',fl:['sev','High','High severity']},{l:'Verified savings',viz:savingsBar(1,{h:1}),v:`${usdK(REALIZED.monthly)}<span class="muted" style="font-size:15px;font-weight:500">/mo</span>`,n:'Confirmed in billing',go:'finops'}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>Availability against target</h3><p class="q">Weekly availability, last 12 weeks.</p></div>${tableBtn('ins-rel')}</div>${chart({key:'ins-rel',type:'line',title:'Availability',labels:wk,series:[{name:'Availability',values:[99.93,99.95,99.91,99.94,99.96,99.9,99.92,99.95,99.97,99.93,99.94,99.94],color:'var(--series)'}],yMin:99.8,yMax:100,refs:[{y:99.9,label:'Target 99.9%'}],fmt:x=>x.toFixed(2)+'%',yw:56,endLabel:true,h:230,summary:'Availability stayed above the 99.9% target in 11 of 12 weeks.'})}</section>
  <section class="panel"><div class="ph"><div><h3>Spend against budget</h3><p class="q">Monthly, in millions of dollars.</p></div>${tableBtn('ins-spend')}</div>${chart({key:'ins-spend',type:'vbar',title:'Spend and budget',labels:['Jul','Aug','Sep','Oct','Nov','Dec'],series:[{name:'Actual',values:[2.51,2.58,2.66,2.74,2.81,2.84],color:'var(--series)'},{name:'Budget',values:[2.7,2.75,2.8,2.85,2.9,2.94],color:'var(--neutral-fill)'}],fmt:x=>'$'+x.toFixed(2)+'M',yw:56,h:230,summary:'Spend has stayed under budget every month this half.'})}</section></div>
  <section class="panel" style="margin-top:20px"><div class="ph"><div><h3>What changed this week</h3></div></div><div class="list"><button class="li" data-act="go" data-go="approvals"><div><b>${approvals().length} governance decisions are pending</b><div class="muted sm">${mine().length} for ${esc(me().name)}</div></div>${ico('chev',16)}</button><button class="li" data-act="go" data-go="integrations"><div><b>Splunk log collection is paused</b><div class="muted sm">Some stale-asset evidence is unknown until access is renewed.</div></div>${ico('chev',16)}</button><button class="li" data-act="go" data-go="monitoring"><div><b>Payments latency is elevated after release 2026.12.1</b><div class="muted sm">Incident INC-2841 is being investigated.</div></div>${ico('chev',16)}</button></div></section>`;
};

/* ---------- health & log intelligence ---------- */
const CLUSTERS=[
 {id:'c1',t:'Timeouts calling payments-db',svc:'payments-api',sev:'High',n:1284,tr:[2,3,3,5,9,14,20],cause:'Connection pool exhaustion after release 2026.12.1',conf:78,dep:'Release 2026.12.1 at 13:02. Errors began 4 minutes later.',rb:'RB-114 Database connection pool',next:['Compare the pool size in 2026.12.1 with 2026.11.9.','Consider rolling back through your CI/CD. A person must approve and run it.'],ev:['Error rate on payments-api rose from 0.2% to 3.1% after the release (Datadog).','Pool wait time at maximum on 9 of 10 pods (Prometheus).','Log lines would confirm the cause, but log collection is paused. Treated as unknown.']},
 {id:'c2',t:'Slow query on order history',svc:'orders-api',sev:'Medium',n:612,tr:[4,5,5,6,6,7,7],cause:'Per-order line-item queries (N+1)',conf:81,dep:'No recent deploy.',rb:'RB-052 Slow queries',next:['See the open recommendation to replace the per-order lookups.'],ev:['Query count per request grows with order count (traces).','p95 exceeds 1.2 s for customers with over 200 orders.']},
 {id:'c3',t:'Provider rate limits (429)',svc:'notification-worker',sev:'Medium',n:408,tr:[8,7,6,5,5,4,4],cause:'Email provider throttling during a campaign',conf:70,dep:'None.',rb:'RB-077 Provider throttling',next:['Confirm the campaign schedule with Marketing.'],ev:['429 responses cluster between 09:00 and 11:00.']},
 {id:'c4',t:'Cache miss spike',svc:'catalog-api',sev:'Low',n:190,tr:[3,3,4,3,4,3,3],cause:'Cache warm-up after a node restart',conf:64,dep:'Node restart at 10:40.',rb:'RB-031 Cache warm-up',next:['No action needed unless it persists past 30 minutes.'],ev:['Hit rate recovered from 61% to 88% within 25 minutes.']},
 {id:'c5',t:'TLS handshake failures',svc:'edge-gateway',sev:'Medium',n:133,tr:[1,1,2,2,3,3,4],cause:'Possible expired intermediate certificate on 2 of 6 nodes',conf:55,dep:'None.',rb:'RB-090 Certificate rotation',next:['Check certificate expiry on the two affected nodes.'],ev:['Failures come from 2 nodes only.']}
];
pages.health=()=>{
  const n=S.scope.range,sel=CLUSTERS.find(c=>c.id===S.sel.health)||CLUSTERS[0];
  return head({crumb:'Operations / Health and log intelligence',answer:`${CLUSTERS.length} error clusters are open. The largest started after release 2026.12.1.`,sub:'OmniOps groups errors, links them to deploys, and suggests a likely cause with its confidence. It does not claim a fix unless one is independently verified.',actions:exportBtn('clusters')})
  +scopeBar()+ledger([{l:'Open clusters',v:CLUSTERS.length,n:`Across ${new Set(CLUSTERS.map(c=>c.svc)).size} services`},{l:'High severity',v:CLUSTERS.filter(c=>c.sev==='High').length,n:'Need an owner now'},{l:'Median time to resolve',v:'42 min',n:'Last 30 days'},{l:'Log evidence',v:'Unknown',n:'Splunk is paused',trust:trust({fresh:'Last collected 3 h ago',cov:0,state:'crit'}),go:'integrations',sel:'logs'}])
  +`<section class="panel" style="margin-bottom:20px"><div class="ph"><div><h3>Error volume</h3><p class="q">Errors per day, with deploys marked.</p></div>${tableBtn('err-vol')}</div>${chart({key:'err-vol',type:'line',title:'Errors per day',labels:dayLabels(90).slice(-n),series:[{name:'Errors',values:rangeN(ERRV),color:'var(--series)'}],marks:n>=14?[{i:n-9,label:'Release 2026.12.1'}]:[],h:210,fmt:x=>N(Math.round(x)),yw:48,summary:'Errors rose after release 2026.12.1.'})}</section>
  <div class="cols"><section class="panel"><div class="ph"><div><h3>Error clusters</h3><p class="q">Select a cluster for the likely cause and next steps.</p></div></div>${tbl({label:'Error clusters',sel:sel.id,cols:[{h:'Cluster'},{h:'Severity'},{h:'Events',num:true},{h:'Trend'}],rows:CLUSTERS.map(c=>({id:c.id,attrs:`data-act="sel-cluster" data-id="${c.id}"`,cells:[`<button class="rowlink" tabindex="-1">${esc(c.t)}</button><span class="sub2">${esc(c.svc)}</span>`,pill(SEV_KIND[c.sev],c.sev),N(c.n),spark(c.tr,'var(--series)',60,20)]}))})}</section>
  <div class="sticky"><section class="panel"><div class="ph"><div><h3 style="font-size:19px">${esc(sel.t)}</h3><p class="q">${esc(sel.svc)}</p></div>${pill('neutral','No fix applied')}</div><p style="margin:0 0 4px;font-size:15px"><b>Likely cause:</b> ${esc(sel.cause)}</p><p class="sm muted" style="margin:0 0 12px">Confidence ${sel.conf}%. This is a hypothesis, not a confirmed root cause.</p>${kv([['Deploy link',esc(sel.dep)],['Runbook',esc(sel.rb)]])}<h3 style="margin:18px 0 2px">Evidence</h3>${sel.ev.map(e=>`<div class="ev"><div>${/unknown/i.test(e)?pill('unk','Unknown'):pill('info','Evidence')}</div><div>${esc(e)}</div></div>`).join('')}<h3 style="margin:18px 0 6px">Suggested next steps</h3><ul style="margin:0;padding-left:20px">${sel.next.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p class="sm muted">OmniOps recommends. A person decides and acts through your existing tools.</p></section></div></div>`;
};

const INC_COLS=[
 {k:'id',h:'Incident',v:i=>i.id,r:i=>`<button class="rowlink" tabindex="-1">${esc(i.id)}</button>`},
 {k:'svc',h:'Service',v:i=>i.svc},
 {k:'sev',h:'Severity',v:i=>SEV_RANK[i.sev],t:i=>i.sev,r:i=>pill(SEV_KIND[i.sev],i.sev)},
 {k:'st',h:'Status',v:i=>i.st},
 {k:'started',h:'Started',v:i=>i.id.replace('INC-','')*1,t:i=>i.started,r:i=>esc(i.started)},
 {k:'dur',h:'Duration',num:1,v:i=>i.durMin,t:i=>i.dur},
 {k:'owner',h:'Owner',v:i=>i.owner},
 {k:'note',h:'Summary',v:i=>i.note}
];
/* ---------- monitoring ---------- */
const LAT=['payments-api','orders-api','catalog-api'].map((n,i)=>({name:n,values:walk(30+i,24,[300,240,160][i],40,[220,170,110][i],[420,330,230][i])}));
const LAG=walk(41,24,1500,300,900,2400).map((v,i)=>i>=8&&i<=13?null:v);
pages.monitoring=()=>{
  const f=S.obsSrc==='Prometheus'?1.03:1,hrs=Array.from({length:24},(_,i)=>String((new Date().getHours()-23+i+24)%24).padStart(2,'0')+':00');
  const seg=['Datadog','Prometheus'].map(k=>`<button data-act="obs" data-id="${k}" aria-pressed="${S.obsSrc===k}">${k}</button>`).join('');
  return head({crumb:'Operations / Monitoring and incidents',answer:`${INCIDENTS.length} incidents are active. Payments latency is the most urgent.`,sub:`Showing data from ${S.obsSrc}. Gaps in a line mean unknown, never zero.`,actions:`<div class="seg" role="group" aria-label="Observability source">${seg}</div>${exportBtn('incidents')}`})
  +scopeBar()+ledger([{l:'Active incidents',viz:meter([{p:100/3,c:'var(--crit)'},{p:100/3,c:'var(--serious)'},{p:100/3,c:'var(--warn)'}],'One P1, one P2, one P3 incident'),v:INCIDENTS.length,n:'1 P1 · 1 P2 · 1 P3'},{l:'p95 latency',viz:meter([{p:Math.min(100,284*f/350*100),c:'var(--series)'}],'p95 latency against the 350 ms target',100),v:Math.round(284*f)+' ms',n:'Payments, orders and catalog',trust:trust({fresh:'Updated 1 min ago',cov:95})},{l:'Error rate',viz:meter([{p:0.42/0.5*100,c:'var(--good)'}],'Error rate against the 0.50 percent target',100),v:'0.42%',n:'Target under 0.50%'},{l:'Kafka consumer lag',viz:meter([{p:71,c:'var(--warn)'}],'Kafka coverage 71 percent'),v:'Partial',n:'2 of 5 clusters report',trust:trust({fresh:'Updated 7 min ago',cov:71,state:'warn'}),go:'integrations',sel:'kafka'}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>p95 latency by service</h3><p class="q">Milliseconds, last 24 hours.</p></div>${tableBtn('mon-lat')}</div>${chart({key:'mon-lat',type:'line',title:'p95 latency',labels:hrs,series:LAT.map((s,i)=>({name:s.name,values:s.values.map(v=>Math.round(v*f)),color:['var(--series)','var(--series2)','var(--series3)'][i]})),refs:[{y:350,label:'Target 350 ms'}],fmt:x=>Math.round(x)+' ms',yw:58,h:230,summary:'Payments latency is above target. Orders and catalog are within target.'})}</section>
  <section class="panel"><div class="ph"><div><h3>Kafka consumer lag</h3><p class="q">Messages behind, last 24 hours.</p></div>${tableBtn('mon-lag')}</div>${chart({key:'mon-lag',type:'line',title:'Kafka lag',labels:hrs,series:[{name:'Consumer lag',values:LAG,color:'var(--series)'}],fmt:x=>N(Math.round(x)),yw:48,h:230,summary:`Lag is unknown between ${hrs[8]} and ${hrs[13]} because metrics were unavailable for two clusters.`})}</section></div>
  <section class="panel" style="margin-top:20px"><div class="ph"><div><h3>Incidents</h3><p class="q">Active now and resolved in the last 30 days. Sample records.</p></div></div><div class="pacts" style="margin-bottom:12px">${[['active','Active'],['resolved','Resolved'],['all','All']].map(([k,l])=>`<button class="chip" data-act="incf" data-id="${k}" aria-pressed="${(S.incF||'active')===k}">${l}</button>`).join('')}</div>${dt('incidents',{label:'Incidents',exportName:'omniops-incidents',ph:'Search incidents, services, owners',rows:ALL_INC.filter(i=>(S.incF||'active')==='all'||((S.incF||'active')==='active')===(i.st!=='Resolved')),attrs:i=>`data-act="inc-open" data-id="${i.id}"`,cols:INC_COLS})}</section>`;
};

/* ---------- security & governance ---------- */
pages.security=()=>{
  const ex=[['svc-ci-deploy','Jenkins','Broad deploy rights during migration','Dec 14','Platform'],['m.alvarez','Prod database','Break-glass access, ticket SEC-441','Dec 04','Data'],['svc-etl-reader','Data lake','Read access beyond scope','Dec 20','Data'],['contractor-pool','Staging','Shared credential','Dec 11','Engineering'],['j.okafor','Billing','Approver and requester roles','Dec 30','Finance']];
  return head({crumb:'Intelligence / Security and governance',answer:`${ex.length} access exceptions are open, and one expires tomorrow.`,sub:'Identity posture, exceptions and audit evidence in one place. Audit history is append-only and cannot be shortened by ordinary users.',actions:exportBtn('audit','Export audit events')})
  +scopeBar()+ledger([{l:'Access exceptions',v:ex.length,n:'Each has an owner and an expiry'},{l:'Privileged identities',v:48,n:'Across connected systems'},{l:'Policy findings',v:RECS.filter(r=>r.domain==='Security'||r.domain==='Cloud').length+21,n:'Repository and configuration review'},{l:'Audit events, 30 days',v:'8.2K',n:'Append-only'}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>Policy findings by severity</h3></div></div>${hbar([{label:'High',value:7,color:'var(--serious)'},{label:'Medium',value:11,color:'var(--warn)'},{label:'Low',value:5,color:'var(--neutral-fill)'}],{})}</section><section class="panel"><div class="ph"><div><h3>Data protection</h3><p class="q">Current tenant settings (sample).</p></div></div><div class="list"><div class="li"><span>Audit retention</span><b>400 days</b></div><div class="li"><span>Data residency</span><b>EU (Frankfurt)</b></div><div class="li"><span>Model processing region</span><b>EU only</b></div><div class="li"><span>Prompt and output retention</span><b>30 days</b></div><div class="li"><span>Secrets redacted before model use</span>${pill('good','On')}</div></div></section></div>
  <section class="panel" style="margin-top:20px"><div class="ph"><div><h3>Access exceptions</h3></div></div>${tbl({label:'Access exceptions',cols:[{h:'Identity'},{h:'System'},{h:'Reason'},{h:'Expires'},{h:'Owner'}],rows:ex.map(e=>({cells:[`<b>${esc(e[0])}</b>`,esc(e[1]),esc(e[2]),esc(e[3]),esc(e[4])]}))})}</section>
  <section class="panel" style="margin-top:20px"><div class="ph"><div><h3>Recent audit events</h3><p class="q">Includes what you do in this prototype.</p></div></div><div class="timeline">${D.audit.slice(0,6).map(e=>`<div class="tl"><div class="t">${esc(e.t)}</div><div class="d"></div><div><b>${esc(e.action)}</b> · ${esc(e.target)}<div class="muted sm">${esc(e.actor)}${e.note?' · '+esc(e.note):''}</div></div></div>`).join('')}</div></section>`;
};

/* ---------- progress ---------- */
pages.progress=()=>{
  const FU=[['legacy-reporting-job','Decision due today','Elena Rossi'],['PR-0185','Approval expiring soon','Chen Wu'],['archive-worker','Evidence incomplete, needs owner','Data team'],['ml-notebook-shared','No owner assigned','ML team'],['Splunk access token','Renewal overdue','Administrators']];
  return head({crumb:'Governance / Progress and follow-ups',answer:`${approvals().length} requests are open and ${FU.length} follow-ups are due. Most wait on approvers, not on evidence.`,sub:'See where work is stuck and who owns the next step.',actions:exportBtn('approvals')})
  +scopeBar()+ledger([{l:'Requests this period',v:83,n:'Governance and engineering'},{l:'Decided in time',viz:meter([{p:91,c:'var(--good)'}],'Decided in time 91 percent'),v:'91%',n:'Within the target window'},{l:'Follow-ups due',v:FU.length,n:'Reminders scheduled'},{l:'Without an owner',v:8,n:'Need an accountable person'}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>How long open requests have waited</h3></div></div>${hbar([{label:'Under 1 day',value:11},{label:'1 to 3 days',value:7},{label:'3 to 7 days',value:3,color:'var(--warn)'},{label:'Over 7 days',value:1,color:'var(--crit)'}],{})}</section><section class="panel"><div class="ph"><div><h3>Open work by team</h3></div></div>${hbar([{label:'Platform',value:9},{label:'Data',value:7},{label:'Payments',value:5},{label:'Analytics',value:4},{label:'Governance',value:3}],{})}</section></div>
  <section class="panel" style="margin-top:20px"><div class="ph"><div><h3>Follow-ups due</h3></div></div><div class="list">${FU.map(f=>`<div class="li"><div><b>${esc(f[0])}</b><div class="muted sm">${esc(f[1])} · ${esc(f[2])}</div></div>${btn('Send reminder',{act:'remind',id:f[0]+'|'+f[2],sm:1})}</div>`).join('')}</div></section>`;
};

/* ---------- reports ---------- */
pages.reports=()=>{
  const sched=[['Executive digest','Executives','Daily 08:00','Today 08:00','In-app, email'],['Governance and coverage summary','Governance','Weekly, Monday','Mon, Nov 30','In-app'],['Cost and savings ledger','FinOps','Weekly, Monday','Mon, Nov 30','Email (CSV)'],['Engineering review digest','Engineering managers','Daily 09:00','Today 09:00','In-app']];
  const tpl=[['Stale governance decision history','Every decision with actor, time and reason. Append-only.','stale-history'],['Cost and savings ledger','Potential and realized savings, kept separate, with sources.','ledger'],['Audit events','Who did what, when, with correlation IDs.','audit'],['Source freshness and coverage','Last collection, next expected, source time and coverage.','sources']];
  return head({crumb:'Governance / Reports and insights',answer:`${sched.length} reports are scheduled. Four audit-ready exports are available now.`,sub:'Every report uses only data the recipient is allowed to see. Sample files here contain this prototype\'s sample data.'})
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>Audit-ready exports</h3><p class="q">Download as CSV.</p></div></div><div class="list">${tpl.map(t=>`<div class="li" style="align-items:flex-start"><div><b>${esc(t[0])}</b><div class="muted sm">${esc(t[1])}</div></div>${btn('Download',{act:'export',id:t[2],sm:1,icon:'download'})}</div>`).join('')}</div></section>
  <section class="panel"><div class="ph"><div><h3>Scheduled reports</h3></div></div>${tbl({label:'Scheduled reports',cols:[{h:'Report'},{h:'Audience'},{h:'Cadence'},{h:'Last delivered'}],rows:sched.map(s=>({cells:[`<b>${esc(s[0])}</b><span class="sub2">${esc(s[4])}</span>`,esc(s[1]),esc(s[2]),esc(s[3])]}))})}</section></div>`;
};

/* ---------- admin ---------- */
const TICK=`${ico('check',16)}<span class="vh">Yes</span>`,DASH='<span class="muted" aria-hidden="true">—</span><span class="vh">No</span>';
pages.admin=()=>{
  const tab=S.tab.admin||'roles',tabs=[['roles','Roles'],['schedules','Schedules'],['rules','Protection rules'],['notify','Notifications'],['autonomy','Agent limits'],['retention','Retention']].map(([k,l])=>`<button role="tab" aria-selected="${tab===k}" data-act="tab" data-id="admin:${k}">${l}</button>`).join('');
  const adm=can('admin.edit');let body='';
  if(tab==='roles'){const M=[['See records and evidence in scope',1],['Triage across scopes',2],['Start a stale request',3],['Mark Not stale / Protect',3],['Approve or reject a stale request',5],['Unlock a protected asset (proposed)',5],['Revoke a stale approval (proposed)',5]];
    body=`<p class="sm muted" style="margin-top:0">Roles come from your identity provider groups. Pull request, merge and deployment approvals follow your repository and CI/CD rules instead, not these tiers.</p>`+tbl({label:'Role permissions',cards:false,cols:[{h:'What the role can do'},...['L1','L2','L3','L4','L5'].map(h=>({h}))],rows:M.map(m=>({cells:[esc(m[0]),...[1,2,3,4,5].map(r=>r>=m[1]?TICK:DASH)]}))})+callout('warn','L3 and L4 currently have the same permissions, and L1 and L2 differ only in what they can see. Define a real difference or merge the tiers (decision DEC-02).')+callout('plain','An L5 who starts a stale request cannot approve it. A different L5 must. If a tenant has fewer than two eligible L5 approvers, L5-initiated requests are blocked.')}
  if(tab==='schedules')body=tbl({label:'Discovery schedules',cols:[{h:'Agent'},{h:'Cadence'},{h:'If a run fails'},{h:'Blackout windows'},{h:''}],rows:AGENTS.map(a=>({cells:[esc(a.name),esc(a.sched),esc(retryText(a)),'Sat 22:00 to Sun 02:00 (maintenance)',btn('Edit',{act:'sched-edit',id:a.id,sm:1,kind:'ghost'})]}))});
  if(tab==='rules')body=`<p class="sm muted" style="margin-top:0">Assets matching a protection rule are skipped by stale scans.</p><div class="list"><div class="li"><div><b>Tag: dr-standby</b><div class="muted sm">Disaster-recovery standbys</div></div>${pill('good','Active')}</div><div class="li"><div><b>Tag: legal-hold</b><div class="muted sm">Retention required by Legal</div></div>${pill('good','Active')}</div><div class="li"><div><b>Environment: Production, criticality Critical</b><div class="muted sm">Needs L5 sign-off before any stale request</div></div>${pill('good','Active')}</div></div><div style="margin-top:14px">${btn('Add a rule',{act:'admin-edit',icon:'plus',sm:1,dis:!adm.ok,why:adm.reason})}</div>${reasonLines([['Add a rule',adm]])}`;
  if(tab==='notify')body=`<p class="sm muted" style="margin-top:0">Your preferences. Recipients only see what they are allowed to see, and links are checked again when opened.</p><div class="list">${[['inapp','In-app notifications'],['email','Email digest'],['quiet','Quiet hours, 22:00 to 06:00 (reports and digests only)']].map(([k,l])=>`<label class="li" style="cursor:pointer"><span>${l}</span><input type="checkbox" data-input="pref" data-id="${k}" ${PREFS[k]?'checked':''} style="width:18px;height:18px;accent-color:var(--ink)"></label>`).join('')}</div>${DIG9.prefs()}`;
  if(tab==='autonomy')body=`<p class="sm muted" style="margin-top:0">These limits are built into the product. They cannot be turned on by any setting.</p><div class="list">${[['Delete assets'],['Change live infrastructure'],['Resize or scale resources'],['Apply live policy or configuration'],['Merge code'],['Deploy'],['Execute a rollback']].map(x=>`<div class="li"><span>${x[0]}</span>${pill('crit','Never allowed')}</div>`).join('')}<div class="li"><span>Create a code-only pull request</span>${pill('warn','Only after a person approves the exact change')}</div><div class="li"><span>Read connected systems</span>${pill('good','Allowed, read-only')}</div></div>`;
  if(tab==='retention')body=tbl({label:'Retention',cols:[{h:'Data'},{h:'Kept for'},{h:'Who can change it'}],rows:[['Audit events','400 days','Administrators, never shortened by ordinary users'],['Evidence excerpts','180 days','Administrators'],['Agent run logs','90 days','Administrators'],['Model prompts and outputs','30 days','Administrators'],['Raw telemetry','14 days','Administrators']].map(r=>({cells:r.map(esc)}))});
  return head({crumb:'Platform / Admin control center',answer:'Roles, schedules and limits for this workspace.',sub:`You are viewing as ${me().name} (${me().role}). ${adm.ok?'You can change tenant settings.':'Settings are read-only for your role.'}`})+`<div class="tabs" role="tablist" aria-label="Admin">${tabs}</div><section class="panel">${body}</section>`;
};
const PREFS={inapp:true,email:true,quiet:true};

/* ---------- platform operations ---------- */
const QD=walk(51,24,1200,260,700,1900);
pages.platform=()=>{
  const hrs=Array.from({length:24},(_,i)=>String((new Date().getHours()-23+i+24)%24).padStart(2,'0')+':00');
  const failed=RUNS.filter(r=>r.state==='FAILED').length;
  return head({crumb:'Platform / Platform operations',answer:`OmniOps itself is healthy. ${failed} job ${failed===1?'needs':'need'} attention.`,sub:'Health of OmniOps: workers, queues, connector runs and model services.',actions:exportBtn('runs')})
  +ledger([{l:'API availability',v:'99.98%',n:'Last 30 days'},{l:'Queue depth',v:N(Math.round(QD[23])),n:'Across worker queues'},{l:'Connector lag',v:'4.2 min',n:'Median ingestion delay'},{l:'Failed jobs',v:failed,n:'Retry or inspect',go:'agents',sel:'run-48211'}])
  +`<div class="cols even"><section class="panel"><div class="ph"><div><h3>Queue depth</h3><p class="q">Last 24 hours.</p></div>${tableBtn('plat-q')}</div>${chart({key:'plat-q',type:'line',title:'Queue depth',labels:hrs,series:[{name:'Queue depth',values:QD,color:'var(--series)'}],fmt:x=>N(Math.round(x)),yw:48,h:220,summary:'Queue depth stayed below 1,900 and is stable.'})}</section>
  <section class="panel"><div class="ph"><div><h3>Services</h3></div></div><div class="list">${[['API','Healthy',0],['Workflow engine','Healthy',0],['Event bus','Healthy',0],['Model gateway','Healthy',0],['Collectors (customer side)','2 sources behind',1]].map(s=>`<div class="li"><span>${s[0]}</span>${s[2]?pill('warn',s[1]):pill('good',s[1])}</div>`).join('')}</div></section></div>`;
};

/* ---------- activity & notifications ---------- */
pages.activity=()=>{
  const F=S.feed,fl={all:()=>true,me:n=>n.type==='approval',run:n=>n.type==='run'||n.type==='source',finding:n=>n.type==='finding',digest:n=>n.type==='digest'};
  const list=D.notif.filter(fl[F]);
  const chips=[['all','All'],['me','Needs me'],['run','Agent runs'],['finding','Findings'],['digest','Digests']].map(([k,l])=>`<button class="chip" data-act="feedf" data-id="${k}" aria-pressed="${F===k}">${l}</button>`).join('');
  return head({crumb:'Command / Activity and notifications',answer:`${mine().length} ${plural(mine().length,'item needs','items need')} you. Everything else is for information.`,sub:'Agent runs, findings, approvals and digests in one place. Each item opens a record you are allowed to see.'})
  +`<div class="cols" style="margin-top:22px"><section class="panel"><div class="pacts" style="margin-bottom:12px">${chips}</div>${list.length?`<div class="list">${list.map(n=>`<button class="li" data-act="go" data-go="${n.go}" ${n.sel?`data-sel="${esc(n.sel)}"`:''}><div><b>${esc(n.title)}</b>${n.body?`<div class="muted sm">${esc(n.body)}</div>`:''}<div class="muted sm">${esc(n.t)}</div></div>${ico('chev',16)}</button>`).join('')}</div>`:`<div class="empty"><b>Nothing here</b>New items of this kind will appear here.</div>`}</section>
  <section class="panel"><div class="ph"><div><h3>Delivery preferences</h3></div></div><div class="list">${[['inapp','In-app notifications'],['email','Email digest'],['quiet','Quiet hours, 22:00 to 06:00']].map(([k,l])=>`<label class="li" style="cursor:pointer"><span>${l}</span><input type="checkbox" data-input="pref" data-id="${k}" ${PREFS[k]?'checked':''} style="width:18px;height:18px;accent-color:var(--ink)"></label>`).join('')}</div>${DIG9.prefs()}<p class="sm muted">Items are checked against your permissions when sent and again when opened. Duplicate alerts are merged.</p></section></div>`;
};


/* ================= data catalog: user-defined data types ================= */
const DKINDS=['Assets','Events','Logs','Metrics','Records'];
const FTYPES=['Text','Number','Time','Choice','Money','Yes or no'];
const FREQS=['Event-driven where the source supports it','Every 5 minutes','Every 15 minutes','Hourly','Every 6 hours','Daily'];
const DATASETS=[
 {id:'assets',name:'Assets',kind:'Assets',builtin:1,go:'inventory',source:'AWS, Azure, Google Cloud, Kubernetes, GitHub and 9 more',scope:'All connected accounts and clusters',fields:[['name','Text'],['type','Choice'],['owner','Text'],['environment','Choice'],['criticality','Choice'],['cost per month','Money']],freq:'Hourly',full:'Weekly',attempts:3,gap:5,retention:400,access:'Everyone, within their scope',owner:'Platform engineering',records:18426,last:'2 min ago',status:'ok',created:'Built in',
  runs:[{id:'run-48218',mode:'Incremental',since:'run-48210, 1 h ago',at:'4 min ago',n:312},{id:'run-48210',mode:'Full read',since:null,at:'1 h ago',n:18426}]},
 {id:'incidents',name:'Incidents',kind:'Events',builtin:1,go:'monitoring',source:'PagerDuty, Jira',scope:'All services',fields:[['incident','Text'],['service','Text'],['severity','Choice'],['status','Choice'],['started','Time'],['duration','Number']],freq:'Event-driven where the source supports it',full:'Weekly',attempts:3,gap:5,retention:400,access:'Everyone, within their scope',owner:'SRE',records:ALL_INC.length,last:'1 min ago',status:'ok',created:'Built in',
  runs:[{id:'run-48214',mode:'Incremental',since:'previous successful run',at:'1 min ago',n:2}]},
 {id:'costs',name:'Cost lines',kind:'Records',builtin:1,go:'finops',source:'Cloud billing exports',scope:'All billing accounts',fields:[['account','Text'],['service','Text'],['usage date','Time'],['amortized cost','Money'],['tag: owner','Text']],freq:'Daily',full:'Monthly',attempts:3,gap:30,retention:400,access:'FinOps and above',owner:'FinOps',records:2410000,last:'Dec 2, 23:10',status:'ok',created:'Built in',
  runs:[{id:'run-48209',mode:'Incremental',since:'Dec 1, 23:10',at:'Dec 2, 23:20',n:84200}]}
];
const DTPL={
 logs:{name:'Application logs',kind:'Logs',source:'Splunk logs',scope:'Indexes prod-*, warning and error levels only',fields:'timestamp: Time\nservice: Text\nlevel: Choice\nmessage: Text\ntrace id: Text',freq:'Every 5 minutes',retention:'30'},
 metrics:{name:'Service metrics',kind:'Metrics',source:'Prometheus',scope:'Namespaces prod-*',fields:'timestamp: Time\nservice: Text\nmetric: Text\nvalue: Number',freq:'Every 5 minutes',retention:'90'},
 tickets:{name:'Support tickets',kind:'Records',source:'Jira',scope:'Project SUP',fields:'ticket: Text\ncreated: Time\npriority: Choice\nassignee: Text\nopen: Yes or no',freq:'Hourly',retention:'180'},
 blank:{name:'',kind:'Records',source:'',scope:'',fields:'name: Text',freq:'Hourly',retention:'90'}
};
const dsById=id=>DATASETS.find(d=>d.id===id);
const DS_STATUS={ok:['good','Discovering on schedule'],running:['info','Collecting'],new:['neutral','Waiting for first run'],error:['crit','Needs attention']};
const fmtRec=n=>n==null?'None yet':n>=1e6?(n/1e6).toFixed(2)+'M':N(n);
function dsRetryText(d){return `Up to ${d.attempts} attempts, ${d.gap} min between attempts`}
function dsFieldRows(d,n=40){
  const r=rng(shash(d.id).split('').reduce((a,c)=>a+c.charCodeAt(0),0)),pick=a=>a[Math.floor(r()*a.length)];
  const svc=['payments-api','orders-api','catalog-api','identity-svc','edge-gateway'],lv=['info','info','info','warn','error'],msgs=['Request completed','Retrying upstream call','Connection pool near limit','Token refreshed','Slow query detected','Cache miss'];
  const pool=d.link?ASSETS.filter(a=>d.link==='any'||a.type===d.link):[];
  return Array.from({length:n},(_,i)=>{const row={};if(pool.length)row.__asset=pool[Math.floor(r()*pool.length)].id;d.fields.forEach(([f,t])=>{
    row[f]=t==='Time'?`Dec 3, ${String(13-Math.floor(i/8)).padStart(2,'0')}:${String(59-(i*7)%60).padStart(2,'0')}`:t==='Number'?Math.round(r()*900+20):t==='Money'?Math.round(r()*5000)/1:t==='Yes or no'?(r()>.4?'Yes':'No'):t==='Choice'?(/level|severity|priority|status/i.test(f)?pick(lv):pick(['Option A','Option B','Option C'])):/service|account/i.test(f)?pick(svc):/message|note|text/i.test(f)?pick(msgs):/id$/i.test(f)?shash(d.id+i+f).slice(0,10):f+' '+(i+1)});return row});
}
function dsSeries(d){const r=rng(shash(d.id).length*97+d.id.length);return walk(Math.floor(r()*1000),14,Math.max(50,Math.round((d.records||1000)/20)),(d.records||1000)/200,(d.records||1000)/40,(d.records||1000)/12)}

pages.catalog=()=>{
  const tpl=['logs','metrics','tickets','blank'].map(k=>btn(k==='blank'?'Start from scratch':'Start from '+DTPL[k].name.toLowerCase(),{act:'ds-new',id:k,icon:'plus',sm:1})).join('');
  const perm=can('data.define'),n=DATASETS.length,att=DATASETS.filter(d=>d.status==='error'||d.status==='new').length,total=DATASETS.reduce((a,d)=>a+(d.records||0),0);
  return head({crumb:'Platform / Data catalog',answer:`${n} data types are defined. ${att?att+' '+plural(att,'is','are')+' waiting for a first run or need attention.':'All are discovering on schedule.'}`,sub:'Assets and incidents are built in. Define any other kind of data, such as logs, metrics or tickets: where it comes from, how often to discover it, how long to keep it, and who can see it.',actions:btn('Define a data type',{act:'ds-new',id:'blank',kind:'primary',icon:'plus',dis:!perm.ok,why:perm.reason})})
  +ledger([{l:'Data types',v:n,n:`${DATASETS.filter(d=>d.builtin).length} built in, ${DATASETS.filter(d=>!d.builtin).length} defined by you`},{l:'Records collected',v:fmtRec(total),n:'Across all data types'},{l:'On schedule',v:DATASETS.filter(d=>d.status==='ok').length,n:`of ${n} data types`,viz:meter([{p:DATASETS.filter(d=>d.status==='ok').length/n*100,c:'var(--good)'},{p:DATASETS.filter(d=>d.status==='running').length/n*100,c:'var(--series-lt)'}],'Share discovering on schedule')},{l:'Need attention',v:att,n:'Waiting for a first run, or failing'}])
  +`<section class="panel"><div class="ph"><div><h3>Start from a template</h3><p class="q">Templates fill in sensible defaults. You can change everything before saving.</p></div></div><div class="pacts">${tpl}</div>${reasonLines([['Define a data type',perm]])}</section>`
  +`<section class="panel" style="margin-top:20px"><div class="ph"><div><h3>Data types</h3><p class="q">Select one to see its fields, schedule and history.</p></div></div>${dt('catalog',{label:'Data types',exportName:'omniops-data-types',ph:'Search data types, sources, owners',rows:DATASETS,attrs:d=>`data-act="ds-open" data-id="${d.id}"`,cols:[
   {k:'name',h:'Data type',v:d=>d.name,r:d=>`<button class="rowlink" tabindex="-1">${esc(d.name)}</button>${d.builtin?'<span class="sub2">Built in</span>':''}`},
   {k:'kind',h:'Kind',v:d=>d.kind},{k:'source',h:'Source',v:d=>d.source,r:d=>`<span class="clamp" title="${esc(d.source)}">${esc(d.source)}</span>`},{k:'freq',h:'Discovery',v:d=>d.freq},
   {k:'last',h:'Last discovery',v:d=>relMin(d.last),t:d=>d.last||'Not yet'},
   {k:'rec',h:'Records',num:1,v:d=>d.records,t:d=>fmtRec(d.records)},
   {k:'status',h:'Status',v:d=>DS_STATUS[d.status][1],r:d=>pill(...DS_STATUS[d.status])}]})}</section>`;
};
function dsDrawerBody(id){
  const d=dsById(id),ctl=can('agent.control');
  return `<div class="pacts" style="margin-bottom:12px">${pill(...DS_STATUS[d.status])}<span class="muted sm">${esc(d.kind)}${d.builtin?' · Built in':''}</span></div>
  ${d.status==='new'?callout('plain','No data yet. The first run reads everything. Later runs read only what changed since the previous successful run.'):''}
  <div class="pacts" style="margin-bottom:14px">${btn('Open data',{act:'ds-data',id,icon:'ext',sm:1,kind:'primary'})}${btn(d.records==null?'Run first discovery':'Run discovery now',{act:'ds-run',id,icon:'play',sm:1,dis:!ctl.ok||d.status==='running',why:!ctl.ok?ctl.reason:'A run is already in progress.'})}${d.builtin?'':btn('Add to dashboard',{act:'ds-dash',id,icon:'dash',sm:1})}</div>${reasonLines([['Run discovery',ctl]])}
  ${kv([['Source',esc(d.source)],['What is read',esc(d.scope||'Everything the connection allows')],['Discovery frequency',esc(d.freq)],['Full read',esc(d.full==='Never'?'Only the first run and manual full reads':d.full+', to catch removed records')],['If a run fails',esc(dsRetryText(d))],['Keep for',d.retention+' days'],['Who can see it',esc(d.access)],['Describes assets',esc(d.link==='any'?'Any asset':d.link||'Not tied to assets')],['Owner',esc(d.owner)],['Records',fmtRec(d.records)],['Created',esc(d.created)]])}
  <h3 style="margin:22px 0 8px">Fields</h3>${tbl({label:'Fields',cards:false,cols:[{h:'Field'},{h:'Type'}],rows:d.fields.map(f=>({cells:[esc(f[0]),esc(f[1])]}))})}
  <h3 style="margin:22px 0 8px">Discovery history</h3>${d.runs.length?tbl({label:'Discovery history',cards:false,cols:[{h:'When'},{h:'Read'},{h:'Records',num:1}],rows:d.runs.map(r=>({cells:[esc(r.at),esc(r.mode==='Full'||r.mode==='Full read'?'Full read'+(r.first?' (first run)':''):'Changes since '+(r.since||'the previous run')),N(r.n)]}))}):'<p class="muted sm">No runs yet.</p>'}`;
}
pages.dataset=()=>{
  const d=dsById(S.sel.dataset)||DATASETS[0];
  const rows=dsFieldRows(d),ser=dsSeries(d),acol=d.link?[{k:'asset',h:'Asset',v:r=>r.__asset,t:r=>r.__asset,r:r=>`<button class="rowlink" data-act="asset-open" data-id="${esc(r.__asset)}">${esc(r.__asset)}</button>`}]:[],cols0=d.fields.map(([f,t],i)=>({k:'f'+i,h:f[0].toUpperCase()+f.slice(1),num:t==='Number'||t==='Money',v:r=>t==='Number'||t==='Money'?Number(r[f]):r[f],t:r=>t==='Money'?usd(r[f]):String(r[f]),r:r=>t==='Money'?usd(r[f]):/^(info|warn|error)$/.test(String(r[f]))?pill(r[f]==='error'?'crit':r[f]==='warn'?'warn':'neutral',r[f]):esc(String(r[f]))}));
  const nx=d.freq.startsWith('Event')?'as events arrive':'on schedule';
  return head({crumb:'Platform / Data catalog / '+d.name,answer:`${fmtRec(d.records)} ${d.name.toLowerCase()} records. Last discovered ${d.last||'never'} from ${d.source}.`,sub:(d.link?'Each record is tied to the asset it describes. ':'')+'The table shows a sample of records so you can check the fields look right. Discovery settings and history are in the data type details.',actions:btn('Data type details',{act:'ds-open',id:d.id,sm:1,icon:'info'})+(d.builtin?'':btn('Add to dashboard',{act:'ds-dash',id:d.id,sm:1,icon:'dash',kind:'primary'}))})
  +ledger([{l:'Records',v:fmtRec(d.records),n:d.kind},{l:'Last discovery',v:d.last||'Never',n:'Next: '+nx},{l:'Read each time',v:d.records==null?'Everything':'Changes only',n:d.records==null?'The first run is a full read':'Since the previous successful run'},{l:'Kept for',v:d.retention+' days',n:esc(d.access)}])
  +`<section class="panel" style="margin-bottom:20px"><div class="ph"><div><h3>Records per day</h3><p class="q">Last 14 days (sample).</p></div>${tableBtn('ds-'+d.id)}</div>${chart({key:'ds-'+d.id,type:'line',title:d.name+' per day',labels:dayLabels(14),series:[{name:'Records per day',values:ser,color:'var(--series)'}],fmt:x=>N(Math.round(x)),yw:56,h:200,endLabel:true,summary:`${d.name} volume averages ${N(Math.round(ser.reduce((a,b)=>a+b,0)/ser.length))} records a day.`})}</section>`
  +`<section class="panel"><div class="ph"><div><h3>Sample records</h3><p class="q">Sort or filter any column.</p></div></div>${dt('ds-rows-'+d.id,{label:d.name+' records',cols:[...acol,...cols0],rows,exportName:'omniops-'+d.id,ph:'Search records'})}</section>`;
};
function registerDatasetWidget(d){
  const key='ds-'+d.id;
  WCAT[key]=[d.name,`How is ${d.name.toLowerCase()} volume changing?`];
  W[key]=()=>{const ser=dsSeries(d);return{body:chart({key:'w-'+key,type:'line',title:d.name+' per day',labels:dayLabels(14),series:[{name:'Records per day',values:ser,color:'var(--series)'}],fmt:x=>N(Math.round(x)),yw:48,h:150,endLabel:true,summary:`${fmtRec(d.records)} records. Last discovered ${d.last||'never'}.`})+`<div style="margin-top:8px">${btn('Open data',{act:'ds-data',id:d.id,sm:1,kind:'ghost'})}</div>`}};
}


/* ================= user-defined asset types ================= */
const slug=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function parseFields(text){
  const fs=text.split('\n').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(.+?)\s*:\s*(.+)$/);const ty=m&&FTYPES.find(q=>q.toLowerCase()===m[2].trim().toLowerCase());return m&&ty?[m[1].trim(),ty]:null});
  return !fs.length||fs.includes(null)?null:fs;
}
const ATPL={
 redis:{name:'Redis cluster',ident:'Resource type or tag: cache-engine = redis',attrs:'version: Text\nnodes: Number\nmemory used percent: Number\nhit rate percent: Number\nevictions per minute: Number',stale:'Yes',costmap:'Billing tag: service = elasticache'},
 search:{name:'Search cluster',ident:'Resource type: Elasticsearch or OpenSearch domain',attrs:'engine: Text\nnodes: Number\nindex size GB: Number\nstatus: Choice',stale:'Yes',costmap:'Billing resource type: opensearch'},
 queue:{name:'Message queue',ident:'Resource type: SQS, RabbitMQ or similar',attrs:'engine: Text\ndepth: Number\noldest message minutes: Number\ndead-letter queue: Yes or no',stale:'Yes',costmap:'Billing resource type: queue'},
 blank:{name:'',ident:'',attrs:'version: Text',stale:'Yes',costmap:''}
};
function registerAssetType(c){
  if(c.own){
    FAMS.splice(FAMS.length-1,0,[c.key,c.label,0]);
    INV[c.key]={custom:1,spec:c.attrs.map(([n,t])=>{const h=n[0].toUpperCase()+n.slice(1),num=t==='Number'||t==='Money';
      return xc(slug(n),h,x=>num?Number(x[n]):x[n],x=>t==='Money'?usd(x[n]):t==='Yes or no'?x[n]:x[n],{num:num?1:0})})};
  }
}
function sampleAttr(n,t,r,i){
  if(t==='Number')return /percent|rate/i.test(n)?Math.round(r()*80+10):Math.round(r()*400+2);
  if(t==='Money')return Math.round(r()*3000);
  if(t==='Yes or no')return r()>.4?'Yes':'No';
  if(t==='Time')return (1+Math.floor(r()*20))+' days ago';
  if(t==='Choice')return ['green','yellow','green'][Math.floor(r()*3)];
  return /version/i.test(n)?['7.0','7.2','6.2'][Math.floor(r()*3)]:n+' '+(i+1);
}
function discoverAssetType(c){
  const r=rng(shash(c.key).length*31+c.key.length*7),bus=['Payments','Platform','Data','Identity'],n=6+Math.floor(r()*5);
  for(let i=0;i<n;i++){
    const x={};c.attrs.forEach(([a,t])=>x[a]=sampleAttr(a,t,r,i));
    const health=i===n-1?'unknown':i===n-2?'review':'healthy',bu=bus[i%4];
    ASSETS.push({id:`${slug(c.label)}-${bu.toLowerCase()}-${i+1}`,name:`${slug(c.label)}-${bu.toLowerCase()}-${i+1}`,type:c.label,bu,env:'Production',crit:['High','Medium','Critical'][i%3],health,cost:Math.round(300+r()*4200),fresh:health==='unknown'?'unknown':(2+i)+' min ago',cov:health==='unknown'?0:Math.round(80+r()*18),cloud:c.source,owner:bu+' team',x});
  }
  const f=FAMS.find(f=>f[0]===c.fam);if(f)f[2]+=n;
  c.found=n;c.status='ok';
  audit('Collector for '+c.label,'First discovery finished (full read)',c.label,n+' assets found');
  render();toast(`${c.label}: ${n} assets found in the first full read.`);
}
function assetTypeNames(){return [...new Set(ASSETS.map(a=>a.type))].sort()}
function relatedDataHtml(a){
  const rel=DATASETS.filter(d=>d.link&&(d.link==='any'||d.link===a.type));
  if(!rel.length)return '';
  return `<h3 style="margin:18px 0 6px">Related data</h3>`+rel.map(d=>`<div class="pacts" style="margin-bottom:6px">${btn(d.name,{act:'ds-data',id:d.id,sm:1,icon:'ext'})}<span class="muted sm">${esc(d.kind)} from ${esc(d.source)}</span></div>`).join('');
}


/* ================= discovery frequency for asset types ================= */
const AFREQ={'Every minute':1,'Event-driven where the source supports it':0,'Every 5 minutes':5,'Every 15 minutes':15,'Every 30 minutes':30,'Hourly':60,'Every 6 hours':360,'Daily':1440};
const AFREQ_OPTS=Object.keys(AFREQ).map(k=>[k,k]);
const CALL_BUDGET=1500; /* calls per hour this tenant may use per connection (fair share, set by the connector) */
const AREC={
 repo:{rec:'Every 15 minutes',min:5,note:'GitHub allows about 5,000 calls an hour per installation. Use webhooks for pushes and pull requests; the scheduled read only catches what events missed.'},
 k8s:{rec:'Event-driven where the source supports it',min:1,note:'Watch the cluster API for changes (cheap) and re-list every 15 minutes to repair missed events.'},
 compute:{rec:'Every 15 minutes',min:5,note:'Cloud describe calls are throttled per account and region. Prefer change events (for example audit-trail events) and read in pages.'},
 db:{rec:'Hourly',min:15,note:'Database configuration rarely changes. Collect health and metrics separately and more often.'},
 storage:{rec:'Every 6 hours',min:60,note:'Listing large buckets is slow and billed per request. Use the provider inventory report (daily) for counts and sizes.'},
 kafka:{rec:'Every 5 minutes',min:1,note:'Cluster layout changes slowly (hourly is enough); consumer lag is a metric and is read more often.'},
 cache:{rec:'Every 15 minutes',min:5,note:'Node counts and memory settings change rarely. Hit rate and evictions are metrics read from monitoring.'},
 network:{rec:'Hourly',min:15,note:'Certificates and routes change slowly. Check certificate expiry at least daily.'},
 jobs:{rec:'Every 15 minutes',min:5,note:'Read run results as they finish where the scheduler offers events.'},
 other:{rec:'Hourly',min:15,note:'Start hourly. Go faster only when the data changes quickly and the source allows it.'},
 custom:{rec:'Hourly',min:15,note:'Start hourly and read changes only. Go faster only if the data changes quickly and the source rate limit allows it.'}
};
const ATF={};
const arec=f=>AREC[f]||AREC.custom;
const getATF=f=>ATF[f]||(ATF[f]={freq:arec(f).rec,expected:1000,mode:'balanced'});
const FMODES=[['balanced','Balanced (recommended): events where available, adaptive polling'],['realtime','Real time: events first, polling only as a safety net'],['scheduled','Scheduled only: fixed interval, no adaptation']];
const EVENT_FAMS=['repo','k8s','kafka','jobs','compute'];
function effective(f){
  const c=getATF(f),r=arec(f),m=AFREQ[c.freq],util=20+shash(f).split('').reduce((a,ch)=>a+ch.charCodeAt(0),0)%66,ev=EVENT_FAMS.includes(f),fmt=x=>x>=60?(x/60)+' h':x+' min';
  let txt,why=`call budget ${util}% used`;
  if(c.mode==='scheduled')txt=m===0?'Every '+fmt(r.min*3):c.freq;
  else if(c.mode==='realtime')txt=util>85?'Events, combined into 1 minute batches':ev?'Events within seconds, safety poll every hour':'No event feed: every '+fmt(r.min)+' (fastest safe)';
  else{const base=m===0?(ev?'Events within seconds':'Every '+fmt(r.min*3)):c.freq;
    if(util<50)txt=base;else if(util<=80){why+=', so polling backs off one step';txt=m===0&&ev?'Events, combined into 1 minute batches':'Every '+fmt(Math.max(m,r.min)*2)}else{why+=', so reads are slowed and combined';txt=m===0&&ev?'Events, combined into 5 minute batches':'Every '+fmt(Math.max(m,r.min)*4)}}
  return{txt,why,util};
}
function freqCheck(fam,freq,expected){
  const r=arec(fam),m=AFREQ[freq];
  if(m===0)return{ok:true,msg:'Event-driven: changes arrive as they happen. A scheduled reconciliation still runs.'};
  if(m<r.min)return{ok:false,msg:`${freq} is faster than this source can sustain. The fastest safe interval is every ${r.min} minute${r.min>1?'s':''}. ${r.note}`};
  const calls=Math.ceil(expected/100)*60/m;
  if(calls>CALL_BUDGET)return{ok:false,msg:`${freq} for about ${N(expected)} assets needs about ${N(Math.round(calls))} calls an hour. The safe share is ${N(CALL_BUDGET)}. Read less often, or use events.`};
  if(calls>CALL_BUDGET*.5)return{ok:true,msg:`This uses about ${N(Math.round(calls))} of ${N(CALL_BUDGET)} safe calls an hour. Other collectors share the budget, so runs may be delayed.`};
  return{ok:true,msg:''};
}
const EXPECT_OPTS=[['100','About 100'],['1000','About 1,000'],['10000','About 10,000'],['100000','100,000 or more']];
function atfBar(tab){
  const f=getATF(tab),r=arec(tab),pm=can('data.define');
  const e=effective(tab);return `<div class="pacts" style="flex-direction:column;align-items:flex-end;gap:4px"><span class="muted sm">Discovery: ${esc(f.freq)}${f.freq===r.rec?' (recommended)':''} · ${esc((FMODES.find(m=>m[0]===f.mode)||FMODES[0])[1].split(':')[0])}</span><span class="sm">Now: <b>${esc(e.txt)}</b> <span class="muted">(${esc(e.why)})</span></span>${btn('Change',{act:'at-freq',id:tab,sm:1,dis:!pm.ok,why:pm.reason})}</div>`;
}
function runCaptureHtml(r){
  const q=rng(shash(r.id).split('').reduce((a,c)=>a+c.charCodeAt(0),0)),full=r.mode==='Full',fail=r.state==='FAILED';
  const read=fail?0:full?Math.round(16000+q()*4000):Math.round(150+q()*1200),upd=Math.round(read*(full?0:.35)),nw=full?read:Math.round(read*.12),dup=full?0:Math.round(read*.08),del=full?Math.round(q()*40):0,unch=Math.max(0,read-nw-upd-dup);
  const pages=Math.ceil(read/100),calls=fail?3:pages+2,rl=fail?0:q()<.35?1+Math.floor(q()*3):0;
  const row=(a,b)=>[a,b];
  return `<h3 style="margin:22px 0 4px">What this run captured</h3><p class="sm muted" style="margin:0 0 6px">Sample values. Every run stores these so a gap, a duplicate or a slowdown can be explained later.</p>
  ${kv([row('Watermark field','updated_at (source clock, UTC)'),row('Read from',esc(r.since||'Beginning (first run or full read)')),row('Read up to',fail?'Not advanced (the run failed)':'Newest record time seen, '+esc(r.start||'')),row('Overlap window','5 minutes, repeats removed by stable ID'),row('Clock skew observed',fail?'Unknown':'1.2 s between collector and source'),row('Late records re-read',fail?'Unknown':N(Math.round(read*.03)))])}
  ${kv([row('Records read',N(read)),row('New',N(nw)),row('Changed',N(upd)),row('Unchanged',N(unch)),row('Repeats removed',N(dup)),row('Removals detected',full?N(del):'Only found in full reads')])}
  ${kv([row('Pages and API calls',pages+' pages, '+calls+' calls'),row('Rate-limit responses',rl?rl+' (waited '+(rl*12)+' s, then continued)':'None'),row('Data volume',fail?'None':(read*1.8/1000).toFixed(1)+' MB'),row('Schema version','v7'),row('Collector version','2.14.1'),row('Batch check',`<span class="hash">${shash(r.id+'b').slice(0,12)}</span>`)])}`;
}
