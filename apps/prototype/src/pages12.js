'use strict';
/* Operator console (PLT-001 to PLT-030 in docs/prd/_fragment-operator-console.md, DEC-39).
   Two audiences: OmniOps operators use this console; everyone else uses the tenant app. Operators see platform-level facts only
   (registry, plans, quotas, health, identity yes/no, the tenant super administrator's name and email) and never assets, people lists
   or evidence (ARC-010, ARC-013). Every tenant, operator, request and event here is invented SAMPLE data and lives in memory.
   Names are prefixed PLT12 / plt12. The tenant app never links here; the demo user menu is the only way across. */

const PLT12_RANK={'platform-support':1,'platform-admin':2,'platform-super-admin':3};
const PLT12_ROLE={
 'platform-super-admin':{l:'Platform super administrator',s:'Super admin',n:'Exactly one. Does everything a platform administrator does, and also moves a tenant to its own database and starts offboarding.',h:'Exactly 1'},
 'platform-admin':{l:'Platform administrator',s:'Admin',n:'Any number (at least two recommended). Creates tenants, changes plans and quotas, suspends and resumes, and confirms an offboarding as the second person.',h:'Any number'},
 'platform-support':{l:'Platform support',s:'Support',n:'Read-mostly. Sees platform-level facts and can ask a tenant for time-boxed access. Cannot change anything.',h:'Any number'}
};
const PLT12_PLANS={
 starter:{l:'Starter',records:250000,storage:100,calls:6000,runs:4,spend:500,feat:['Shared database','OpenID Connect sign-in','Up to 10 source connections']},
 business:{l:'Business',records:2000000,storage:1000,calls:30000,runs:12,spend:4000,feat:['Shared database','OpenID Connect sign-in and SCIM','Up to 40 source connections','Agent runs']},
 enterprise:{l:'Enterprise',records:10000000,storage:10000,calls:120000,runs:40,spend:25000,feat:['Shared, dedicated or own-cloud database','OpenID Connect sign-in and SCIM','Unlimited source connections','Agent runs','Customer-managed keys (own cloud)']}
};
const PLT12_Q=[
 {k:'records',l:'Records',f:v=>N(v)},
 {k:'storage',l:'Storage',f:v=>N(v)+' GB'},
 {k:'calls',l:'Source calls per hour',f:v=>N(v)},
 {k:'runs',l:'Concurrent runs',f:v=>N(v)},
 {k:'spend',l:'Model spend per month',f:v=>usd(v)}
];
const PLT12_TIER={pooled:'Pooled (shared database)',dedicated:'Dedicated database','own-cloud':'Own cloud (BYOC)'};
const PLT12_RC={'US East (Virginia)':'use1','EU West (Ireland)':'euw1','Asia Pacific (Singapore)':'apse1','US West (Oregon)':'usw2'};
const PLT12_STAT={active:['good','Active'],trial:['info','Trial'],suspended:['warn','Suspended'],deleted:['unk','Deleted']};
const PLT12_HEALTH={healthy:['good','Healthy'],attention:['warn','Needs attention'],degraded:['serious','Degraded'],paused:['unk','Paused (suspended)'],gone:['unk','Deleted']};

const PLT12={mode:'tenant',pid:'priya',sel:null,statusF:'all',auditF:'all',tenants:[],prov:[],sup:[],audit:[],n:0};

/* ---------- registry entry: derived from the tier and region, never from tenant data ---------- */
function plt12Reg(t,bk,rt){
  const rc=PLT12_RC[t.region]||'use1';
  const own=t.tier==='own-cloud',ded=t.tier==='dedicated';
  return {
    db:own?'Customer cluster, reached by a customer-side collector':ded?`dedicated-pg-${t.slug}-01`:`shared-pg-${rc}-01`,
    part:own?'In the customer’s own environment':ded?'Whole database (tenant id is still on every row)':`Rows with tenant_id = ${t.id} (row-level security); analytics partition ${t.id}`,
    bucket:own?'Customer-owned object storage':`omniops-evidence-${rc}/${t.id}/`,
    key:`kms:tenant-key/${t.id}`,bk:bk||'Dec 3, 02:10',rt:rt||'Nov 18, 2026 (passed)'
  };
}
function plt12Mk(o){
  const t=Object.assign({lim:{},status:'active',health:'healthy',idp:{oidc:false,scim:false},move:null,offb:null},o);
  t.reg=plt12Reg(t,o.bk,o.rt);return t;
}
PLT12.tenants=[
 plt12Mk({id:'t-acme-demo',slug:'acme-demo',name:'SAMPLE - Acme Demo',plan:'enterprise',region:'US East (Virginia)',tier:'pooled',created:'Mar 9, 2026',assets:18426,people:148,u:{records:3100000,storage:2300,calls:51000,runs:11,spend:9200},idp:{oidc:true,scim:false},sa:{name:'Elena Rossi',email:'elena.rossi@acme-demo.example'}}),
 plt12Mk({id:'t-bluefin',slug:'bluefin',name:'SAMPLE - Bluefin Logistics',plan:'business',region:'EU West (Ireland)',tier:'pooled',created:'May 20, 2026',assets:52310,people:410,health:'attention',u:{records:1120000,storage:860,calls:21400,runs:9,spend:2950},idp:{oidc:true,scim:true},sa:{name:'Hiro Tanaka',email:'hiro.tanaka@bluefin.example'}}),
 plt12Mk({id:'t-larkspur',slug:'larkspur',name:'SAMPLE - Larkspur Payments',plan:'enterprise',region:'US East (Virginia)',tier:'dedicated',created:'Jun 2, 2026',assets:211480,people:1260,u:{records:5900000,storage:6100,calls:78000,runs:24,spend:15100},idp:{oidc:true,scim:true},sa:{name:'Priscilla Okafor',email:'priscilla.okafor@larkspur.example'},bk:'Dec 3, 01:40',rt:'Dec 1, 2026 (passed)'}),
 plt12Mk({id:'t-meridian',slug:'meridian',name:'SAMPLE - Meridian Health',plan:'enterprise',region:'EU West (Ireland)',tier:'own-cloud',created:'Jul 14, 2026',assets:940200,people:5200,u:{records:8600000,storage:8100,calls:61000,runs:31,spend:19800},idp:{oidc:true,scim:true},sa:{name:'Martin Keller',email:'martin.keller@meridian-health.example'},bk:'Customer-run (reported Dec 2)',rt:'Oct 28, 2026 (passed)'}),
 plt12Mk({id:'t-ember',slug:'ember',name:'SAMPLE - Ember Retail',plan:'business',region:'Asia Pacific (Singapore)',tier:'pooled',created:'Nov 19, 2026',status:'trial',assets:3120,people:22,u:{records:140000,storage:34,calls:3900,runs:2,spend:210},sa:{name:'Tonia Hale',email:'tonia.hale@ember-retail.example'}}),
 plt12Mk({id:'t-tidewater',slug:'tidewater',name:'SAMPLE - Tidewater Freight',plan:'business',region:'US West (Oregon)',tier:'pooled',created:'Feb 3, 2026',status:'suspended',health:'paused',assets:8800,people:95,u:{records:610000,storage:210,calls:0,runs:0,spend:0},idp:{oidc:true,scim:false},sa:{name:'Bryce Walden',email:'bryce.walden@tidewater.example'}}),
 plt12Mk({id:'t-quillfeather',slug:'quillfeather',name:'SAMPLE - Quillfeather Media',plan:'starter',region:'US East (Virginia)',tier:'pooled',created:'Dec 2, 2026',status:'trial',health:'attention',assets:410,people:9,u:{records:218000,storage:41,calls:4100,runs:3,spend:430},sa:{name:'Gavin Birch',email:'gavin.birch@quillfeather.example'}}),
 plt12Mk({id:'t-cobalt',slug:'cobalt',name:'SAMPLE - Cobalt Labs',plan:'business',region:'EU West (Ireland)',tier:'pooled',created:'Aug 25, 2026',health:'degraded',assets:27600,people:175,u:{records:1740000,storage:520,calls:29100,runs:12,spend:3500},idp:{oidc:true,scim:false},sa:{name:'Ruth Adler',email:'ruth.adler@cobalt-labs.example'}})
];
const plt12T=id=>PLT12.tenants.find(t=>t.id===id);
const plt12Lim=(t,k)=>t.lim[k]!=null?t.lim[k]:PLT12_PLANS[t.plan][k];
const plt12Pct=(t,k)=>{const l=plt12Lim(t,k);return l?t.u[k]/l*100:0};
const plt12Over=t=>t.status==='deleted'?[]:PLT12_Q.filter(q=>plt12Pct(t,q.k)>=80);
const plt12On=()=>PLT12.mode==='console';
const plt12Me=()=>PLATFORM_USERS.find(u=>u.id===PLT12.pid)||PLATFORM_USERS[0];
const plt12Rank=()=>PLT12_RANK[plt12Me().role]||0;
const plt12Shown=t=>t?(t.name.startsWith('SAMPLE - ')?t.name:'SAMPLE - '+t.name):'';

/* ---------- platform audit: append-only; nothing here edits or deletes an entry ---------- */
function plt12Log(actor,role,action,tid,note,cat){
  PLT12.audit.unshift({t:stamp(),actor,role,action,tid:tid||'',target:tid?(plt12T(tid)||{name:tid}).name:'Platform',note:note||'',cat:cat||'tenant',cor:cid()});
}
const plt12Audit=(action,tid,note,cat)=>plt12Log(plt12Me().name,plt12Me().role,action,tid,note,cat);
(function seed(){
  const a=(t,actor,role,action,tid,note,cat)=>{PLT12.audit.push({t,actor,role,action,tid:tid||'',target:tid?plt12T(tid).name:'Platform',note,cat:cat||'tenant',cor:cid()})};
  a('Dec 3, 11:42','Marcus Bell','platform-admin','Changed quota','t-cobalt','Model spend limit raised from $3,000 to $4,000 per month. Reason: customer request in ticket 4412.');
  a('Dec 3, 10:20','Hiro Tanaka','tenant super administrator','Approved support access','t-bluefin','Grant SA-0007, 2 hours, run status only.','support');
  a('Dec 3, 09:55','Sam Okoro','platform-support','Asked for support access','t-bluefin','Grant SA-0007: repeated source connection failures. Scope: run status and error messages only. 2 hours.','support');
  a('Dec 2, 16:30','Priya Nair','platform-super-admin','Moved tenant to a dedicated database','t-larkspur','Copied, verified, switched. The old copy was removed after confirmation. Ledgers, approvals and audit hash unchanged.');
  a('Dec 2, 15:05','Marcus Bell','platform-admin','Suspended tenant','t-tidewater','Contract notice sent. Data kept; sign-in refused.');
  a('Dec 2, 11:12','Joanna Wei','platform-admin','Created tenant','t-quillfeather','Plan Starter, pooled, US East. Invitation sent to the first super administrator.');
  a('Dec 1, 14:20','Marcus Bell','platform-admin','Changed plan','t-ember','Trial on the Business plan extended by 14 days.');
  a('Dec 1, 02:30','System','system','Restore test passed','t-larkspur','Restore of the dedicated database checked in a scratch environment.','system');
  a('Nov 30, 17:45','Lena Fischer','platform-support','Ended support access early','t-cobalt','Grant SA-0006 ended by its holder after the question was answered.','support');
  a('Nov 28, 10:10','Priya Nair','platform-super-admin','Signed in (Platform sign-in)','','Platform realm. Separate from every tenant sign-in.','account');
  PLT12.audit.forEach(e=>{e.cor='cor-'+shash(e.t+e.action).slice(0,6)});
})();

/* ---------- support access grants (ARC-010): the tenant's own super administrator decides, never an operator ---------- */
const PLT12_SCOPE={
 status:'Run status and error messages only (no records)',
 config:'Tenant settings and connector configuration (secrets hidden)',
 records:'Named records the tenant super administrator points to'
};
PLT12.sup=[
 {id:'SA-0007',tid:'t-bluefin',by:'sam',reason:'Repeated source connection failures after a rate-limit change. Need to read the run status and error messages.',scope:'status',durMin:120,state:'active',at:'Dec 3, 09:55',decided:'Dec 3, 10:20',expiresAt:Date.now()+98*60000},
 {id:'SA-0008',tid:'t-cobalt',by:'lena',reason:'Customer reports collection stuck at the same step for two days. Need the run status.',scope:'status',durMin:60,state:'pending',at:'Dec 3, 11:58'},
 {id:'SA-0009',tid:'t-quillfeather',by:'sam',reason:'Trial onboarding: first collection returned nothing. Need to see the connector configuration, secrets hidden.',scope:'config',durMin:30,state:'pending',at:'Dec 3, 12:20'},
 {id:'SA-0006',tid:'t-cobalt',by:'lena',reason:'Question about a failed run on the GitHub connection.',scope:'status',durMin:60,state:'ended',at:'Nov 30, 16:40',decided:'Nov 30, 16:52',endedAt:'Nov 30, 17:45'},
 {id:'SA-0005',tid:'t-meridian',by:'sam',reason:'Look at the collector heartbeat history.',scope:'status',durMin:120,state:'declined',at:'Nov 27, 09:10',decided:'Nov 27, 09:48'},
 {id:'SA-0004',tid:'t-bluefin',by:'marcus',reason:'Quota change check after a plan upgrade.',scope:'config',durMin:30,state:'expired',at:'Nov 21, 13:05',decided:'Nov 21, 13:20'}
];
const plt12Sup=id=>PLT12.sup.find(g=>g.id===id);
function plt12Tick(){PLT12.sup.forEach(g=>{if(g.state==='active'&&g.expiresAt<=Date.now()){g.state='expired';plt12Log('System','system','Support access expired',g.tid,`Grant ${g.id} reached the end of its time box. Access closed.`,'support')}})}
const plt12Pending=()=>PLT12.sup.filter(g=>g.state==='pending').length;
const plt12SupLabel={active:['good','Active'],pending:['warn','Waiting for the tenant'],declined:['neutral','Declined by the tenant'],expired:['neutral','Expired'],ended:['neutral','Ended early'],withdrawn:['neutral','Withdrawn']};

/* ---------- provisioning records (Create tenant) ---------- */
const PLT12_STEPS=[
 ['registry','Registry entry','The tenant id, plan, region and database tier are recorded in the platform database.'],
 ['partition','Database partition','Pooled: the row-level-security policy and an analytics partition. Dedicated: the database is created. Own cloud: the collector is registered.'],
 ['keys','Encryption keys','A key for this tenant is made in the key service. Only a reference is stored here.'],
 ['invite','Super administrator invited','An invitation goes to the first super administrator. A tenant always has exactly one (ROL-010).'],
 ['defaults','Defaults seeded','Viewer-by-default access, the eight named roles, the four service tiers, notification rules and an empty catalogue.']
];
const plt12Steps=(st,mail)=>PLT12_STEPS.map(([k,l,d],i)=>({k,l,d,s:st[i],note:k==='invite'&&mail?`Sent to ${mail}.`:''}));
PLT12.prov=[
 {id:'PV-0014',tid:'t-ember',started:'Nov 19, 10:02',mail:'tonia.hale@ember-retail.example',steps:plt12Steps(['done','done','done','waiting','done'],'tonia.hale@ember-retail.example')},
 {id:'PV-0015',tid:'t-quillfeather',started:'Dec 2, 11:12',mail:'gavin.birch@quillfeather.example',steps:plt12Steps(['done','done','done','done','done'],'gavin.birch@quillfeather.example')}
];
PLT12.prov[1].steps[3].note='Accepted Dec 2, 11:40.';

/* ---------- permissions ('platform.*' actions, called from can()) ---------- */
function plt12Can(action,ctx={}){
  if(!plt12On()){const u=me();return no(`The Operator console is for OmniOps staff, who use a separate Platform sign-in. You are in the tenant app as ${u.name} (${u.role}). Tenant roles, including tenant administrator and tenant super administrator, never give a platform role.`)}
  const m=plt12Me(),r=plt12Rank(),mine=PLT12_ROLE[m.role].l;
  const need=(min,what)=>r>=PLT12_RANK[min]?ok():no(`${what} needs the ${PLT12_ROLE[min].l} role${min==='platform-admin'?' or above':''}. You are ${mine}.`);
  const t=ctx.t;
  switch(action){
    case 'platform.view':return ok();
    case 'platform.tenant.create':return need('platform-admin','Creating a tenant');
    case 'platform.plan.change':{const p=need('platform-admin','Changing a plan or a quota');if(!p.ok)return p;return t&&t.status==='deleted'?no('This tenant has been deleted.'):ok()}
    case 'platform.tenant.suspend':case 'platform.tenant.resume':{const p=need('platform-admin','Suspending or resuming a tenant');if(!p.ok)return p;
      if(t&&t.status==='deleted')return no('This tenant has been deleted.');
      if(action==='platform.tenant.suspend'&&t&&t.status==='suspended')return no('This tenant is already suspended.');
      if(action==='platform.tenant.resume'&&t&&t.status!=='suspended')return no('This tenant is not suspended.');return ok()}
    case 'platform.tier.move':{const p=need('platform-super-admin','Moving a tenant to a dedicated database');if(!p.ok)return p;
      if(!t)return ok();
      if(t.tier!=='pooled')return no('This tenant is already on a dedicated database or its own cloud.');
      if(t.plan!=='enterprise')return no('A dedicated database is part of the Enterprise plan. Change the plan first.');
      if(t.status==='suspended'||t.status==='deleted')return no('Resume the tenant first. A move needs the tenant to be active or on trial.');
      if(t.move&&t.move.stage<4)return no('A move is already in progress for this tenant.');return ok()}
    case 'platform.offboard.request':{const p=need('platform-super-admin','Offboarding a tenant');if(!p.ok)return p;
      if(t&&t.status==='deleted')return no('This tenant has been deleted.');
      if(t&&t.offb&&t.offb.state==='pending')return no('A request is already waiting for a second person.');
      if(ctx.kind==='delete'&&t&&t.status!=='suspended')return no('Suspend the tenant first. Deleting needs a suspended tenant so nobody is signed in while the key is destroyed.');
      return ok()}
    case 'platform.offboard.approve':{const p=need('platform-admin','Confirming an offboarding as the second person');if(!p.ok)return p;
      if(ctx.o&&ctx.o.by===m.id)return no('You started this request, so a different platform administrator must confirm it (two-person rule).');return ok()}
    case 'platform.support.request':return ok();
    case 'platform.support.end':return r>=2||(ctx.g&&ctx.g.by===m.id)?ok():no('A support engineer can end only a grant they asked for. A platform administrator can end any grant.');
    case 'platform.support.approve':return no('Operators cannot approve support access. Only the tenant’s own super administrator can, so nobody at OmniOps can open a tenant’s data alone (ARC-010).');
    default:return no('This platform action is not recognised.');
  }
}
const plt12Reasons=list=>reasonLines(list);

/* ---------- screen chrome: nav, top bar, user menu, command palette (called from app.js) ---------- */
const PLT12_NAV=[
 ['Tenants',[['plt-tenants','Tenants','server'],['plt-provision','Create and provision','plus']]],
 ['Operations',[['plt-health','Platform health','pulse'],['plt-support','Support access','lock']]],
 ['Governance',[['plt-audit','Platform audit','shield'],['plt-roles','Operators and roles','user']]],
 ['Tenant app',[['plt-app','Open tenant app','ext']]]
];
const PLT12_TITLES=Object.fromEntries(PLT12_NAV.flatMap(g=>g[1]).map(([id,l,i])=>[id,{l,i}]));PLT12_TITLES['plt-tenant']={l:'Tenant detail',i:'server'};
function plt12Nav(){
  const cur=S.page==='plt-tenant'?'plt-tenants':S.page;
  return `<div class="brand"><span class="mark" aria-hidden="true">${ico('shield',16)}</span><span>OmniOps AI<span class="pltbadge sm">Operator console</span></span></div>`
   +PLT12_NAV.map(([g,items])=>`<div class="ngroup" role="group" aria-labelledby="ng-p-${g.replace(/\W/g,'')}"><div class="gt" id="ng-p-${g.replace(/\W/g,'')}">${g}</div>${items.map(([id,l,i])=>`<a class="nlink" href="#${id}" data-act="go" data-go="${id}" ${cur===id?'aria-current="page"':''}>${ico(i,18)}<span>${l}</span>${id==='plt-support'&&plt12Pending()?`<span class="badge">${plt12Pending()}<span class="vh"> waiting for tenants</span></span>`:''}</a>`).join('')}</div>`).join('');
}
function plt12Top(){
  const u=plt12Me(),ini=u.name.split(' ').map(x=>x[0]).join('');
  return `<button class="iconbtn menubtn" data-act="menu" aria-label="Navigation menu" aria-controls="nav" aria-expanded="${$('#nav')?$('#nav').classList.contains('open'):false}">${ico('more',20)}</button>
  <span class="pltbadge">${ico('shield',15)}Operator console</span>
  <button class="cmdbtn" data-act="cmdk" aria-label="Search tenants, pages and actions">${ico('search',16)}<span>Search tenants and pages</span><kbd>Ctrl K</kbd></button><div class="grow"></div>
  <span class="sample" title="All data in this prototype is invented sample data.">${ico('info',14)}<span>SAMPLE <span class="long">data</span></span></span>
  <div style="position:relative"><button class="iconbtn" data-act="theme" aria-haspopup="menu" aria-expanded="${S.menu==='theme'}" aria-label="Colour theme: ${themeLabel()}" title="Colour theme: ${themeLabel()}">${ico('theme',20)}</button>${S.menu==='theme'?themePop():''}</div>
  <div style="position:relative"><button class="who" data-act="who" aria-haspopup="menu" aria-expanded="${S.menu==='who'}" aria-label="${esc(u.name)}, ${esc(PLT12_ROLE[u.role].l)}. Platform sign-in. Switch demo operator"><span class="av" aria-hidden="true">${esc(ini)}</span><span class="nm" style="white-space:nowrap">${esc(u.name)} · ${esc(PLT12_ROLE[u.role].s)}</span>${ico('chevd',14)}</button>${S.menu==='who'?plt12WhoPop():''}</div>`;
}
function plt12WhoPop(){
  const cur=plt12Me();
  return `<div class="pop" role="menu" aria-label="Platform sign-in"><p><b>Platform sign-in</b> (OmniOps staff). A different sign-in from every tenant. Demo only: switch operator to see what each platform role can do.</p>
  ${PLATFORM_USERS.map(u=>`<button class="opt" role="menuitemradio" aria-checked="${u.id===cur.id}" data-act="plt-user" data-id="${u.id}"><span class="av" aria-hidden="true">${esc(u.name.split(' ').map(x=>x[0]).join(''))}</span><span><b style="display:block;font-size:14px">${esc(u.name)}</b><span class="muted sm">${esc(PLT12_ROLE[u.role].l)}</span></span>${u.id===cur.id?ico('check',16):''}</button>`).join('')}
  <hr class="plt-hr"><button class="opt" role="menuitem" data-act="go" data-go="plt-app"><span>${ico('ext',16)}</span><span><b style="display:block;font-size:14px">Open tenant app</b><span class="muted sm">A view of platform-level information only. Operators never sign in as a tenant user.</span></span></button>
  <button class="opt" role="menuitem" data-act="plt-leave"><span>${ico('lock',16)}</span><span><b style="display:block;font-size:14px">Sign out of Platform sign-in</b><span class="muted sm">Demo: returns to the tenant app and its own sign-in.</span></span></button></div>`;
}
/* shown at the end of the tenant demo user menu: the only way across, and only in this prototype */
function plt12Demo(){
  return `<hr class="plt-hr"><p>Demo only. OmniOps staff use a separate sign-in and are not tenant users.</p><button class="opt" role="menuitem" data-act="plt-enter" data-id="priya"><span>${ico('shield',16)}</span><span><b style="display:block;font-size:14px">Platform sign-in</b><span class="muted sm">Open the Operator console as an OmniOps operator.</span></span></button>`;
}
function plt12Cmd(q){
  const hit=s=>!q||s.toLowerCase().includes(q);
  const pg=Object.entries(PLT12_TITLES).filter(([id,t])=>id!=='plt-tenant'&&hit(t.l)).map(([id,t])=>({g:'Console pages',l:t.l,k:'Open',run:()=>go(id)}));
  const tn=PLT12.tenants.filter(t=>hit(t.name+' '+t.id)).slice(0,6).map(t=>({g:'Tenants',l:t.name,k:PLT12_PLANS[t.plan].l,run:()=>{PLT12.sel=t.id;go('plt-tenant')}}));
  const ac=[['Create a tenant','plt-new'],['Ask for support access','plt-sup-new'],['Export tenants as CSV','plt-tenants']].filter(a=>hit(a[0])).map(a=>({g:'Actions',l:a[0],k:'',run:()=>a[1]==='plt-tenants'?go('plt-tenants'):A[a[1]]({dataset:{}})}));
  return [...pg,...tn,...ac];
}
function plt12DocTitle(){
  if(S.page.startsWith('plt-')&&pages[S.page])return plt12On()?`${(PLT12_TITLES[S.page]||{l:'Operator console'}).l} · Operator console · OmniOps AI (sample data)`:'Not available · OmniOps AI (sample data)';
  return plt12On()?'Not available in the Operator console · OmniOps AI (sample data)':null;
}
/* one gate for every screen: tenant users never reach console screens; operators never reach tenant screens */
function plt12Page(){
  const on=plt12On();document.body.classList.toggle('plt-on',on);
  plt12Tick();
  const k=S.page,isP=k.startsWith('plt-')&&!!pages[k];
  if(isP&&!on)return plt12Denied(false);
  if(!isP&&on)return plt12Denied(true);
  return (pages[k]||pages.dashboard)();
}
function plt12Denied(op){
  if(op)return head({crumb:'Operator console',answer:'Tenant screens are not available in the Operator console',sub:'Operators have no standing access to a tenant’s assets, people or evidence (ARC-010). This console shows platform-level facts only. Time-boxed access, when a tenant approves it, opens in a separate support session.'})
    +`<div class="pacts">${btn('Go to Tenants',{act:'go',id:'plt-tenants',kind:'primary',icon:'server'})}${btn('Support access',{act:'go',id:'plt-support',icon:'lock'})}</div>`;
  return head({crumb:'Not available',answer:'This page is not available to your role',sub:'It belongs to a part of OmniOps that your sign-in does not include. Nothing is wrong with your account. If you think you need it, ask your tenant administrator.'})
    +`<div class="pacts">${btn('Go to the dashboard',{act:'go',id:'dashboard',kind:'primary',icon:'dash'})}${btn('Why can’t I do this?',{act:'go',id:'access',icon:'lock'})}</div>`;
}

/* ---------- small shared pieces ---------- */
const plt12StatPill=t=>pill(PLT12_STAT[t.status][0],PLT12_STAT[t.status][1]);
const plt12HealthPill=t=>pill(PLT12_HEALTH[t.health][0],PLT12_HEALTH[t.health][1]);
const plt12Sample=()=>callout('plain','<b>SAMPLE.</b> Every tenant, operator, request and event on this screen is invented. Nothing here connects to a real tenant, database or key service.');
function plt12Dt(id,o){
  /* the tenant app's own export audits into the tenant trail; console tables use their own button and write to the platform audit */
  return dt(id,o).replace(/<button[^>]*data-act="dt-export"[^>]*>[\s\S]*?<\/button>/,btn('Export CSV',{act:'plt-export',id,sm:1,icon:'download'}));
}
function plt12Quota(t,q){
  const u=t.u[q.k],l=plt12Lim(t,q.k),p=l?u/l*100:0,kind=p>=100?'crit':p>=80?'warn':'good';
  return `<div class="pq"><div class="pq-h"><b>${esc(q.l)}</b><span class="v">${esc(q.f(u))} of ${esc(q.f(l))}</span>${pill(kind,p>=100?'At the limit':p>=80?`${Math.round(p)}% used, over 80%`:`${Math.round(p)}% used`)}</div>${meter([{p,c:p>=100?'var(--crit)':p>=80?'var(--warn-fill)':'var(--series)'}],`${q.l}: ${Math.round(p)} percent of the quota is used`)}</div>`;
}
const plt12Open=t=>`<span style="display:inline-block;min-width:150px"><button class="rowlink" data-act="plt-open" data-id="${esc(t.id)}">${esc(t.name)}</button><span class="sub2">${esc(t.id)}</span></span>`;

/* ---------- Tenants ---------- */
pages['plt-tenants']=()=>{
  const T=PLT12.tenants,f=PLT12.statusF,rows=T.filter(t=>f==='all'||t.status===f),c=s=>T.filter(t=>t.status===s).length;
  const over=T.filter(t=>plt12Over(t).length).length,att=T.filter(t=>t.status!=='deleted'&&(t.health==='attention'||t.health==='degraded')).length,pc2=can('platform.tenant.create');
  const chip=(id,l)=>`<button class="chip ${f===id?'on':''}" data-act="plt-statusf" data-id="${id}" aria-pressed="${f===id}">${l}</button>`;
  return head({crumb:'Operator console · Tenants',answer:`${T.length} tenants: ${c('active')} active, ${c('trial')} on trial, ${c('suspended')} suspended. ${over} ${plural(over,'is','are')} over 80% of a quota.`,sub:'Platform-level facts only. Assets, people and evidence belong to each tenant and are not shown here.',
    actions:btn('Create tenant',{act:'plt-new',kind:'primary',icon:'plus',dis:!pc2.ok,why:pc2.reason})})
  +plt12Reasons([['Create tenant',pc2]])
  +ledger([
    {l:'Tenants',v:N(T.length),n:`${N(T.reduce((a,t)=>a+t.assets,0))} assets in total (a count, not a list)`},
    {l:'On a shared database',v:N(T.filter(t=>t.tier==='pooled').length),n:`${T.filter(t=>t.tier!=='pooled').length} on their own database or cloud`},
    {l:'Over 80% of a quota',v:N(over),n:'Slows that tenant’s own runs first. Others are not affected.',go:'plt-health'},
    {l:'Need attention',v:N(att),n:'A connector, quota or sign-in problem that is not suspension.'}
  ])
  +`<section class="panel"><div class="ph"><div><h3>All tenants</h3><p class="q">Select a tenant to see its plan, quotas, database and what you may do.</p></div></div>
  <div class="pacts" role="group" aria-label="Filter by status" style="margin-bottom:12px">${chip('all','All ('+T.length+')')}${chip('active','Active ('+c('active')+')')}${chip('trial','Trial ('+c('trial')+')')}${chip('suspended','Suspended ('+c('suspended')+')')}${c('deleted')?chip('deleted','Deleted ('+c('deleted')+')'):''}</div>
  ${plt12Dt('plt-tenants',{label:'tenants',exportName:'omniops-platform-tenants',rows,size:10,attrs:t=>`data-act="plt-open" data-id="${esc(t.id)}"`,cols:[
    {k:'name',h:'Tenant',v:t=>t.name,r:plt12Open},
    {k:'plan',h:'Plan',v:t=>PLT12_PLANS[t.plan].l},
    {k:'region',h:'Region',v:t=>t.region},
    {k:'tier',h:'Database tier',v:t=>PLT12_TIER[t.tier],r:t=>pill(t.tier==='pooled'?'neutral':'info',PLT12_TIER[t.tier])},
    {k:'status',h:'Status',v:t=>PLT12_STAT[t.status][1],r:plt12StatPill},
    {k:'created',h:'Created',v:t=>t.created,s:t=>Date.parse(t.created.replace(',',''))},
    {k:'assets',h:'Assets',num:1,v:t=>t.assets,r:t=>N(t.assets)},
    {k:'people',h:'People',num:1,v:t=>t.people,r:t=>N(t.people)},
    {k:'health',h:'Health',v:t=>PLT12_HEALTH[t.health][1],r:plt12HealthPill}
  ]})}</section>`+plt12Sample();
};

/* ---------- Tenant detail ---------- */
pages['plt-tenant']=()=>{
  const t=plt12T(PLT12.sel);
  if(!t)return head({crumb:'Operator console · Tenants',answer:'Choose a tenant to see its detail'})+`<div class="pacts">${btn('Go to Tenants',{act:'go',id:'plt-tenants',kind:'primary',icon:'server'})}</div>`;
  const P=PLT12_PLANS[t.plan],gone=t.status==='deleted';
  const pPlan=can('platform.plan.change',{t}),pSus=can(t.status==='suspended'?'platform.tenant.resume':'platform.tenant.suspend',{t}),pMove=can('platform.tier.move',{t}),
        pOffE=can('platform.offboard.request',{t,kind:'export'}),pOffD=can('platform.offboard.request',{t,kind:'delete'}),pSup=can('platform.support.request');
  const over=plt12Over(t);
  const ans=gone?`${t.name} has been deleted. Its key was destroyed.`:`${t.name} is ${PLT12_STAT[t.status][1].toLowerCase()}, on the ${P.l} plan, ${t.tier==='pooled'?'on a shared database':t.tier==='dedicated'?'on its own database':'in its own cloud'}${over.length?`, and ${over.length} ${plural(over.length,'quota is','quotas are')} over 80%`:''}.`;
  const rg=t.reg,evs=PLT12.audit.filter(e=>e.tid===t.id).slice(0,6);
  const sa=t.sa;
  const quotas=gone?'<p class="muted">No usage. The tenant’s data is unreadable.</p>':`<div>${PLT12_Q.map(q=>plt12Quota(t,q)).join('')}</div>`;
  const mv=t.move&&t.move.stage<4?plt12MovePanel(t):'';
  const of=t.offb?plt12OffbPanel(t):'';
  return head({crumb:'Operator console · Tenants · '+t.name,answer:ans,sub:'Platform-level facts only. Assets, people, evidence and approvals are the tenant’s and are not shown here (ARC-010).',
    actions:btn('Back to tenants',{act:'go',id:'plt-tenants',icon:'chev'})})
  +`<div class="pacts" style="margin:6px 0 14px">${plt12StatPill(t)}${plt12HealthPill(t)}${pill(t.tier==='pooled'?'neutral':'info',PLT12_TIER[t.tier])}<span class="muted sm">Tenant id <code>${esc(t.id)}</code> · created ${esc(t.created)}</span></div>`
  +mv+of
  +`<div class="cols">
  <div class="stack">
   ${panel({title:'Plan and entitlements',q:'What this tenant is allowed to use.',body:kv([['Plan',esc(P.l)],['Entitlements','<ul class="plt-ul">'+P.feat.map(x=>`<li>${esc(x)}</li>`).join('')+'</ul>'],['Region',esc(t.region)],['Counts (not lists)',`${N(t.assets)} assets, ${N(t.people)} people`]])})}
   ${panel({title:'Quotas and usage',q:'Usage against each quota. Over 80% is flagged. At 100% only this tenant’s own runs slow down (ARC-009).',body:quotas})}
   ${panel({title:'Database and where it lives',q:'The registry entry in the platform database. Key material is never shown, only its reference.',body:kv([['Isolation tier',pill(t.tier==='pooled'?'neutral':'info',PLT12_TIER[t.tier])],['Database target',`<code>${esc(rg.db)}</code>`],['Partition or location',esc(rg.part)],['Evidence bucket',`<code>${esc(rg.bucket)}</code>`],['Region',esc(t.region)],['Encryption key reference',gone?'<code>destroyed</code>':`<code>${esc(rg.key)}</code>`],['Last backup',esc(rg.bk)],['Last restore test',esc(rg.rt)]])})}
  </div>
  <div class="stack">
   ${panel({title:'What you can do',q:'A button that is greyed out says why, and the reason is printed beside it.',body:`<div class="pacts">
     ${btn('Change plan or quotas',{act:'plt-plan',id:t.id,icon:'sliders',dis:!pPlan.ok,why:pPlan.reason})}
     ${btn(t.status==='suspended'?'Resume tenant':'Suspend tenant',{act:t.status==='suspended'?'plt-resume':'plt-susp',id:t.id,icon:t.status==='suspended'?'play':'lock',dis:!pSus.ok,why:pSus.reason})}
     ${btn('Move to a dedicated database',{act:'plt-move',id:t.id,icon:'server',dis:!pMove.ok,why:pMove.reason})}
     ${btn('Ask for support access',{act:'plt-sup-new',id:t.id,icon:'lock',dis:!pSup.ok||gone,why:gone?'This tenant has been deleted.':pSup.reason})}
     ${btn('Export tenant data',{act:'plt-offb',id:t.id,attrs:'data-kind="export"',icon:'download',dis:!pOffE.ok,why:pOffE.reason})}
     ${btn('Delete tenant',{act:'plt-offb',id:t.id,attrs:'data-kind="delete"',kind:'danger',icon:'xc',dis:!pOffD.ok,why:pOffD.reason})}</div>
     ${plt12Reasons([['Change plan or quotas',pPlan],[t.status==='suspended'?'Resume':'Suspend',pSus],['Move to a dedicated database',pMove],['Export tenant data',pOffE],['Delete tenant',pOffD]])}
     <p class="sm muted" style="margin:12px 0 0">Exporting and deleting need the platform super administrator and a second person. Every action is written to the platform audit with your name and a reason.</p>`})}
   ${panel({title:'Sign-in setup',q:'Yes or no only. The settings themselves belong to the tenant.',body:kv([['OpenID Connect',t.idp.oidc?pill('good','Configured'):pill('neutral','Not configured')],['SCIM',t.idp.scim?pill('good','Configured'):pill('neutral','Not configured')]])})}
   ${panel({title:'Tenant super administrator',q:'The one person who approves support access for this tenant.',body:kv([['Name',esc(sa.name)],['Email',`<a href="mailto:${esc(sa.email)}">${esc(sa.email)}</a>`],['Can approve','Support access, and hands the role over (ROL-010)']])})}
  </div></div>
  <section class="panel" style="margin-top:20px"><div class="ph"><div><h3>Recent platform audit events for this tenant</h3><p class="q">The latest six. The full list is in Platform audit.</p></div><div class="acts">${btn('Open Platform audit',{act:'go',id:'plt-audit',sm:1,icon:'ext'})}</div></div>
  ${evs.length?tbl({label:'Recent platform audit events for '+t.name,cols:[{h:'Time'},{h:'Who'},{h:'Action'},{h:'Note'}],rows:evs.map(e=>({cells:[esc(e.t),`${esc(e.actor)}<span class="sub2">${esc(e.role)}</span>`,esc(e.action),esc(e.note)]}))}):'<p class="muted">No platform events for this tenant yet.</p>'}</section>`+plt12Sample();
};
function plt12MovePanel(t){
  const m=t.move,p=can('platform.tier.move',{t:Object.assign({},t,{move:null,tier:'pooled'})});
  const steps=[['Copy this tenant’s partition to the new dedicated database','Done (sample): 100% copied'],['Verify the copy','Done (sample): counts and checksums match; approvals, ledgers and the audit hash are unchanged'],['Switch the registry entry to the new database','Writes pause for a short window, then the registry points at the new copy'],['Remove the old copy','Only after you confirm. Nothing is deleted before then']];
  const nextOk=plt12Rank()>=3;void p;
  return `<section class="panel" style="margin-bottom:20px"><div class="ph"><div><h3>Move to a dedicated database: step ${Math.min(m.stage+1,4)} of 4</h3><p class="q">Started by ${esc(m.by)} on ${esc(m.at)}. The source is kept until you confirm the last step.</p></div></div>
  <ol class="plt-steps">${steps.map(([a,b],i)=>`<li>${i<m.stage?pill('good','Done'):i===m.stage?pill('info','Next'):pill('neutral','Not yet')}<div><b>${esc(a)}</b><div class="muted sm">${esc(i<2&&m.stage>=2?b:i<m.stage&&i>=2?'Done':b)}</div></div></li>`).join('')}</ol>
  <div class="pacts" style="margin-top:12px">${m.stage===2?btn('Switch the registry entry',{act:'plt-move-next',id:t.id,kind:'primary',icon:'check',dis:!nextOk,why:'Only the platform super administrator can continue a move.'}):''}${m.stage===3?btn('Confirm and remove the old copy',{act:'plt-move-next',id:t.id,kind:'danger',icon:'check',dis:!nextOk,why:'Only the platform super administrator can continue a move.'}):''}${m.stage<3?btn('Cancel the move',{act:'plt-move-cancel',id:t.id,dis:!nextOk,why:'Only the platform super administrator can cancel a move.'}):''}</div>
  ${nextOk?'':'<p class="why">'+ico('lock',15)+'<span>Only the platform super administrator can continue or cancel a move.</span></p>'}</section>`;
}
function plt12OffbPanel(t){
  const o=t.offb,del=o.kind==='delete',p=can('platform.offboard.approve',{o});
  if(o.state==='pending')return `<section class="panel" style="margin-bottom:20px"><div class="ph"><div><h3>${del?'Delete':'Export'} request waiting for a second person</h3><p class="q">Started by ${esc(o.byName)} on ${esc(o.at)}. A different platform administrator must confirm it.</p></div>${pill('warn','Needs a second person')}</div>
   ${kv([['What',(del?'Delete the tenant (crypto-erase)':'Export every record, file and audit entry')],['Reason',esc(o.reason)]])}
   <div class="pacts" style="margin-top:12px">${btn('Confirm as the second person',{act:'plt-offb-ok',id:t.id,kind:del?'danger':'primary',icon:'check',dis:!p.ok,why:p.reason})}${btn('Cancel request',{act:'plt-offb-cancel',id:t.id,dis:plt12Rank()<2,why:'Only a platform administrator or above can cancel the request.'})}</div>${plt12Reasons([['Confirm',p]])}</section>`;
  if(o.state==='done'&&!del)return `<section class="panel" style="margin-bottom:20px"><div class="ph"><div><h3>Export prepared</h3><p class="q">Confirmed by ${esc(o.okBy)} on ${esc(o.okAt)}.</p></div>${pill('good','Done')}</div><p class="sm" style="margin:0">The tenant super administrator, ${esc(t.sa.name)}, is emailed a time-limited download link. Operators never download or open the tenant’s data.</p></section>`;
  return '';
}

/* ---------- Provisioning ---------- */
pages['plt-provision']=()=>{
  const P=PLT12.prov,wait=P.filter(p=>p.steps.some(s=>s.s==='waiting')).length,pc2=can('platform.tenant.create');
  const kind={done:['good','Done'],running:['info','Running'],waiting:['warn','Waiting for the tenant'],queued:['neutral','Queued']};
  return head({crumb:'Operator console · Tenants · Create and provision',answer:P.length?`${P.length} recent ${plural(P.length,'tenant was','tenants were')} provisioned. ${wait?`${wait} ${plural(wait,'is','are')} waiting for a super administrator to accept the invitation.`:'All are complete.'}`:'No tenants have been provisioned yet.',
    sub:'Creating a tenant makes a registry entry, a partition and keys, invites one super administrator and seeds the defaults. Nothing of the tenant’s own data is created or seen.',
    actions:btn('Create tenant',{act:'plt-new',kind:'primary',icon:'plus',dis:!pc2.ok,why:pc2.reason})})
  +plt12Reasons([['Create tenant',pc2]])
  +P.map(p=>{const t=plt12T(p.tid),done=p.steps.filter(s=>s.s==='done').length,w=p.steps.some(s=>s.s==='waiting');
    return `<section class="panel" style="margin-bottom:18px"><div class="ph"><div><h3>${esc(t?t.name:p.tid)}</h3><p class="q">${esc(p.id)} · started ${esc(p.started)} · ${done} of ${p.steps.length} steps done</p></div><div class="acts">${btn('Open tenant',{act:'plt-open',id:p.tid,sm:1,icon:'ext'})}</div></div>
    ${meter([{p:done/p.steps.length*100,c:'var(--series)'}],`${done} of ${p.steps.length} provisioning steps are done`)}
    <ol class="plt-steps" style="margin-top:12px">${p.steps.map(s=>`<li>${pill(...kind[s.s])}<div><b>${esc(s.l)}</b><div class="muted sm">${esc(s.d)}${s.note?' '+esc(s.note):''}</div></div></li>`).join('')}</ol>
    ${w?`<div class="pacts" style="margin-top:12px">${btn('Resend invitation',{act:'plt-prov-resend',id:p.id,sm:1,dis:!pc2.ok,why:pc2.reason})}</div>
    <div class="callout plain">${ico('info',18)}<div><b>Demo only.</b> The invited person accepts in the tenant app, not here. <button class="btn sm" data-act="plt-prov-accept" data-id="${esc(p.id)}">Simulate: they accepted</button></div></div>`:''}</section>`}).join('')
  +plt12Sample();
};

/* ---------- Platform health ---------- */
const PLT12_SVC=[
 ['API gateway','good','OK','p95 210 ms, 0.02% errors'],['Scheduler (fair queuing)','good','OK','No tenant waiting more than its share'],['Collector workers','warn','Needs attention','Pool at 82% of capacity; two nodes being added'],
 ['Model gateway','good','OK','Spend within budget for every tenant but one'],['Event bus','good','OK','Lag under 5 seconds'],['Sign-in and identity mapping','good','OK','All realms answering'],['Notification delivery','warn','Needs attention','Email provider is rate limiting; messages retry with backoff'],['Control-plane database','good','OK','Replication lag 0.4 s']
];
const PLT12_QUEUES=[['Collection','38 s','good','Within the 2 minute target'],['Agent runs','2 min 10 s','warn','Above the 2 minute target; two tenants at their concurrent-run limit'],['Approvals and notifications','4 s','good','Within target'],['Exports and offboarding','0 s','good','Nothing waiting']];
const PLT12_FAIL=[['t-bluefin',14,212,'Source rate limit reached','GitHub'],['t-cobalt',23,190,'Expired access token','Splunk'],['t-quillfeather',3,12,'No permission to read a resource','AWS'],['t-meridian',2,96,'Collector silent for 9 minutes','Customer-side collector'],['t-acme-demo',2,301,'Source rate limit reached','GitHub']];
const PLT12_DB=[
 ['Pooled','shared-pg-use1-01','good','OK',4,'62% of connections','0.4 s','Dec 3, 02:10','Nov 20 (passed)'],
 ['Pooled','shared-pg-euw1-01','warn','Needs attention',3,'81% of connections','1.9 s','Dec 3, 02:10','Nov 20 (passed)'],
 ['Pooled','shared-pg-usw2-01','good','OK',1,'12% of connections','0.2 s','Dec 3, 02:15','Nov 20 (passed)'],
 ['Pooled','shared-pg-apse1-01','good','OK',1,'9% of connections','0.3 s','Dec 3, 02:12','Nov 20 (passed)'],
 ['Dedicated','dedicated-pg-larkspur-01','good','OK',1,'34% of connections','0.3 s','Dec 3, 01:40','Dec 1 (passed)'],
 ['Own cloud','Customer cluster (Meridian Health)','good','OK',1,'Reported by the customer-side collector','n/a','Customer-run','Oct 28 (passed)']
];
pages['plt-health']=()=>{
  const T=PLT12.tenants,noisy=[];T.forEach(t=>plt12Over(t).forEach(q=>noisy.push({t,q,p:plt12Pct(t,q.k)})));noisy.sort((a,b)=>b.p-a.p);
  const sv=PLT12_SVC.filter(s=>s[1]!=='good').length,nt=new Set(noisy.map(x=>x.t.id)).size;
  return head({crumb:'Operator console · Platform health',answer:`${sv} of ${PLT12_SVC.length} services need attention, and ${nt} ${plural(nt,'tenant is','tenants are')} over 80% of a quota.`,sub:'Health of the shared platform and of each database tier. Connector failures are counts and reasons only; no tenant records are read.'})
  +ledger([{l:'Services needing attention',v:N(sv),n:'Of '+PLT12_SVC.length},{l:'Longest queue lag',v:'2 min 10 s',n:'Agent runs'},{l:'Connector failures, 24 h',v:N(PLT12_FAIL.reduce((a,x)=>a+x[1],0)),n:'Across '+PLT12_FAIL.length+' tenants'},{l:'Tenants over 80% of a quota',v:N(nt),n:'Listed below with what happens next'}])
  +panel({title:'Service health',q:'Is each shared service answering as it should?',body:tbl({label:'Service health',cols:[{h:'Service'},{h:'Status'},{h:'Detail'}],rows:PLT12_SVC.map(s=>({cells:[`<b>${esc(s[0])}</b>`,pill(s[1],s[2]),esc(s[3])]}))})})
  +`<div style="height:20px"></div>`+panel({title:'Queue lag',q:'How long does work wait before it starts?',body:tbl({label:'Queue lag',cols:[{h:'Queue'},{h:'Wait'},{h:'Status'}],rows:PLT12_QUEUES.map(s=>({cells:[`<b>${esc(s[0])}</b>`,esc(s[1]),`${pill(s[2],s[2]==='good'?'OK':'Needs attention')} <span class="sub2">${esc(s[3])}</span>`]}))})})
  +`<div style="height:20px"></div>`+panel({title:'Connector run failures by tenant (last 24 hours)',q:'Which tenants have runs that failed, and the most common reason. Reasons come from the run status, never from tenant records.',body:tbl({label:'Connector run failures by tenant',cols:[{h:'Tenant'},{h:'Failed runs',num:1},{h:'All runs',num:1},{h:'Most common reason'},{h:'Connector'},{h:''}],rows:PLT12_FAIL.map(f=>({cells:[`<b>${esc(plt12T(f[0]).name)}</b>`,N(f[1]),N(f[2]),esc(f[3]),esc(f[4]),btn('Open tenant',{act:'plt-open',id:f[0],sm:1})]}))})})
  +`<div style="height:20px"></div>`+panel({title:'Noisy-neighbour watch: tenants over 80% of a quota',q:'Each tenant has quotas so one tenant cannot slow the others. Over 80% is a warning; at 100% that tenant’s own work queues (ARC-009).',body:noisy.length?tbl({label:'Tenants over 80% of a quota',cols:[{h:'Tenant'},{h:'Quota'},{h:'Used'},{h:'Level'},{h:'What happens next'},{h:''}],rows:noisy.map(x=>({cells:[`<b>${esc(x.t.name)}</b><span class="sub2">${esc(PLT12_PLANS[x.t.plan].l)} plan</span>`,esc(x.q.l),`${esc(x.q.f(x.t.u[x.q.k]))} of ${esc(x.q.f(plt12Lim(x.t,x.q.k)))}`,`<div style="min-width:110px">${meter([{p:x.p,c:x.p>=100?'var(--crit)':'var(--warn-fill)'}],`${x.q.l}: ${Math.round(x.p)} percent used`)}</div><span class="sub2">${Math.round(x.p)}%</span>`,x.p>=100?'Its own runs queue until usage drops or the limit is raised.':'Warn the tenant; consider a higher plan.',btn('Open tenant',{act:'plt-open',id:x.t.id,sm:1})]}))}):'<p class="muted">No tenant is over 80% of a quota.</p>'})
  +`<div style="height:20px"></div>`+panel({title:'Database status by tier',q:'One row per database. Tiers are pooled, dedicated and own cloud (ARC-018).',body:tbl({label:'Database status by tier',cols:[{h:'Tier'},{h:'Database'},{h:'Status'},{h:'Tenants',num:1},{h:'Load'},{h:'Replication lag'},{h:'Last backup'},{h:'Last restore test'}],rows:PLT12_DB.map(d=>({cells:[esc(d[0]),`<code>${esc(d[1])}</code>`,pill(d[2],d[3]),N(d[4]),esc(d[5]),esc(d[6]),esc(d[7]),esc(d[8])]}))})})
  +plt12Sample();
};

/* ---------- Support access ---------- */
pages['plt-support']=()=>{
  plt12Tick();
  const S2=PLT12.sup,act=S2.filter(g=>g.state==='active'),pen=S2.filter(g=>g.state==='pending'),his=S2.filter(g=>!['active','pending'].includes(g.state)),pr=can('platform.support.request');
  const who=g=>PLATFORM_USERS.find(u=>u.id===g.by),tn=g=>plt12T(g.tid);
  const sub2=g=>`<span class="sub2">${esc(PLT12_SCOPE[g.scope])}</span>`;
  return head({crumb:'Operator console · Support access',answer:`${pen.length} ${plural(pen.length,'request is','requests are')} waiting for a tenant, ${act.length} ${plural(act.length,'grant is','grants are')} active.`,
    sub:'Support staff ask; the tenant’s own super administrator decides. Nobody at OmniOps can approve their own request.',
    actions:btn('Ask for support access',{act:'plt-sup-new',kind:'primary',icon:'lock',dis:!pr.ok,why:pr.reason})})
  +plt12Reasons([['Ask for support access',pr]])
  +callout('plain','<b>This page manages grants only.</b> What a grant lets you look at opens in a separate, scoped support session, never in this console. Every request, decision and end is written to Platform audit. A grant lasts at most 4 hours and cannot be renewed without a new approval.','lock')
  +panel({title:'Active grants',q:'Open now. Each closes by itself when the time runs out.',body:act.length?tbl({label:'Active support grants',cols:[{h:'Grant'},{h:'Tenant'},{h:'Held by'},{h:'Time left'},{h:'Approved by'},{h:''}],rows:act.map(g=>{const p=can('platform.support.end',{g});return {cells:[`<b>${esc(g.id)}</b>${sub2(g)}`,esc(tn(g).name),`${esc(who(g).name)}<span class="sub2">${esc(PLT12_ROLE[who(g).role].l)}</span>`,`<b data-exp="${g.expiresAt}">${esc(fmtLeft(g.expiresAt))}</b><span class="sub2">of ${g.durMin>=60?g.durMin/60+' h':g.durMin+' min'}</span>`,`${esc(tn(g).sa.name)}<span class="sub2">Tenant super administrator, ${esc(g.decided)}</span>`,btn('End access now',{act:'plt-sup-end',id:g.id,sm:1,dis:!p.ok,why:p.reason})]}})}):'<p class="muted">No active grants.</p>'})
  +`<div style="height:20px"></div>`+panel({title:'Waiting for the tenant',q:'Pending until the tenant’s super administrator approves. Unanswered requests close after 24 hours.',body:pen.length?tbl({label:'Pending support requests',cols:[{h:'Request'},{h:'Tenant'},{h:'Asked by'},{h:'Why, and for how long'},{h:'Who must approve'},{h:''}],rows:pen.map(g=>{const p=can('platform.support.end',{g});return {cells:[`<b>${esc(g.id)}</b><span class="sub2">${esc(g.at)}</span>`,esc(tn(g).name),`${esc(who(g).name)}<span class="sub2">${esc(PLT12_ROLE[who(g).role].l)}</span>`,`${esc(g.reason)}${sub2(g)}<span class="sub2">${g.durMin>=60?g.durMin/60+' h':g.durMin+' min'}</span>`,`<b>${esc(tn(g).sa.name)}</b><span class="sub2">Tenant super administrator, ${esc(tn(g).name)}. Not an operator.</span>`,`<div class="pacts">${btn('Withdraw',{act:'plt-sup-withdraw',id:g.id,sm:1,dis:!p.ok,why:p.reason})}<span class="demo-act"><button class="btn sm" data-act="plt-sup-demo" data-id="${esc(g.id)}" data-d="approve" aria-label="Demo only: act as the tenant super administrator and approve ${esc(g.id)}">Demo: tenant approves</button><button class="btn sm" data-act="plt-sup-demo" data-id="${esc(g.id)}" data-d="decline" aria-label="Demo only: act as the tenant super administrator and decline ${esc(g.id)}">Demo: tenant declines</button></span></div>`]}})})+`<p class="sm muted" style="margin:10px 0 0">The two Demo buttons stand in for the tenant’s own super administrator, who decides in the tenant app. They exist only in this prototype. In the product no operator has an Approve button: ${esc(can('platform.support.approve').reason)}</p>`:'<p class="muted">Nothing is waiting.</p>'})
  +`<div style="height:20px"></div>`+panel({title:'History',q:'Decided, ended and expired grants, newest first.',body:his.length?tbl({label:'Support access history',cols:[{h:'Grant'},{h:'Tenant'},{h:'Held by'},{h:'Outcome'},{h:'When'}],rows:his.map(g=>({cells:[`<b>${esc(g.id)}</b>${sub2(g)}`,esc(tn(g).name),esc(who(g).name),pill(plt12SupLabel[g.state][0],plt12SupLabel[g.state][1]),esc(g.endedAt||g.decided||g.at)]}))}):'<p class="muted">No history yet.</p>'})
  +plt12Sample();
};

/* ---------- Platform audit ---------- */
pages['plt-audit']=()=>{
  const f=PLT12.auditF,E=PLT12.audit,rows=E.filter(e=>f==='all'||e.cat===f),cnt=c=>E.filter(e=>e.cat===c).length;
  const chip=(id,l)=>`<button class="chip ${f===id?'on':''}" data-act="plt-auditf" data-id="${id}" aria-pressed="${f===id}">${l}</button>`;
  return head({crumb:'Operator console · Platform audit',answer:`${E.length} operator actions recorded. The latest was “${E[0].action}” by ${E[0].actor}.`,sub:'Append-only: an entry cannot be edited or deleted here. Tenant decisions about support access appear too, so the whole story is in one place.'})
  +`<section class="panel"><div class="ph"><div><h3>Operator actions</h3><p class="q">Search any column, filter by kind, and export what you see.</p></div></div>
  <div class="pacts" role="group" aria-label="Filter by kind" style="margin-bottom:12px">${chip('all','All ('+E.length+')')}${chip('tenant','Tenant changes ('+cnt('tenant')+')')}${chip('support','Support access ('+cnt('support')+')')}${chip('account','Sign-in and exports ('+cnt('account')+')')}${chip('system','System ('+cnt('system')+')')}</div>
  ${plt12Dt('plt-audit',{label:'platform audit',exportName:'omniops-platform-audit',rows,size:10,cols:[
   {k:'t',h:'Time',v:e=>e.t},{k:'actor',h:'Who',v:e=>e.actor,r:e=>`<b>${esc(e.actor)}</b>`},{k:'role',h:'Platform role',v:e=>e.role},{k:'action',h:'Action',v:e=>e.action},{k:'target',h:'Tenant',v:e=>e.target},{k:'note',h:'Note',v:e=>e.note},{k:'cor',h:'Correlation id',v:e=>e.cor,r:e=>`<code>${esc(e.cor)}</code>`}
  ]})}</section>`+plt12Sample();
};

/* ---------- Operators and roles ---------- */
const PLT12_MATRIX=[
 ['See tenants, plans, usage, health, the registry entry and Platform audit','platform.view',1,'Platform-level facts only'],
 ['Export a console table as CSV','platform.view',1,'Written to Platform audit'],
 ['Ask a tenant for time-boxed support access','platform.support.request',1,'The tenant’s own super administrator must approve'],
 ['End a support grant early','platform.support.end',1,'Support: only a grant they asked for. Admins: any grant'],
 ['Create a tenant','platform.tenant.create',2,'Creates the registry entry, partition and keys'],
 ['Change a plan or a quota','platform.plan.change',2,'Reason recorded; a limit cannot go below current use'],
 ['Suspend or resume a tenant','platform.tenant.suspend',2,'Data kept; sign-in refused while suspended'],
 ['Confirm an offboarding as the second person','platform.offboard.approve',2,'Never the person who started it'],
 ['Move a tenant to a dedicated database','platform.tier.move',3,'Copy, verify, switch; the source stays until confirmed'],
 ['Start offboarding: export or delete a tenant','platform.offboard.request',3,'Needs a second person; delete is a crypto-erase'],
 ['Approve support access','platform.support.approve',99,'Nobody in the console. Only the tenant’s own super administrator'],
 ['See assets, people, evidence, approvals or ledgers of a tenant','-',99,'No platform role. Only a tenant-approved, time-boxed, scoped support session']
];
pages['plt-roles']=()=>{
  const cnt=r=>PLATFORM_USERS.filter(u=>u.role===r).length;
  const yn=(need,r)=>need>3?pill('crit','No'):PLT12_RANK[r]>=need?pill('good','Yes'):pill('neutral','No');
  return head({crumb:'Operator console · Operators and roles',answer:`OmniOps has ${PLATFORM_USERS.length} operators: ${cnt('platform-super-admin')} super administrator, ${cnt('platform-admin')} administrators and ${cnt('platform-support')} support engineers.`,sub:'Platform roles are separate from tenant roles. A tenant never grants one, and a platform role never opens a tenant’s data.'})
  +`<div class="cols even"><div class="stack">${panel({title:'The three platform roles',q:'Counts are fixed by the product, not by a tenant.',body:`<div class="list">${Object.keys(PLT12_ROLE).map(r=>`<div class="li" style="align-items:flex-start"><div><b>${esc(PLT12_ROLE[r].l)}</b><div class="muted sm">${esc(PLT12_ROLE[r].n)}</div></div><div style="text-align:right;white-space:nowrap">${pill(r==='platform-super-admin'&&cnt(r)!==1?'crit':'neutral',cnt(r)+' now')}<div class="muted sm">${esc(PLT12_ROLE[r].h)}</div></div></div>`).join('')}</div>`})}
  ${panel({title:'Who the operators are',q:'People who operate OmniOps itself. They sign in through Platform sign-in.',body:tbl({label:'Operators',cols:[{h:'Name'},{h:'Platform role'},{h:'Title'}],rows:PLATFORM_USERS.map(u=>({cells:[`<b>${esc(u.name)}</b>`,esc(PLT12_ROLE[u.role].l),esc(u.title)]}))})})}</div>
  <div class="stack">${panel({title:'What operators can and cannot see',q:'ARC-010: no standing access to tenant data.',body:`<div class="plt-two"><div><b>Can see</b><ul class="plt-ul"><li>Tenant name, id, plan, region, status</li><li>Database tier and the registry entry (key reference only)</li><li>Counts of assets and people, never the lists</li><li>Quota use and platform health</li><li>Whether sign-in and SCIM are set up (yes or no)</li><li>The tenant super administrator’s name and email</li><li>Platform audit</li></ul></div><div><b>Cannot see</b><ul class="plt-ul"><li>Assets, evidence, uploads or run records</li><li>People, teams or their roles</li><li>Approvals, ledgers or the tenant’s audit trail</li><li>Secrets, tokens or key material</li><li>Anything else in the tenant app, unless the tenant approves a time-boxed, scoped support session</li></ul></div></div>`})}
  ${panel({title:'Separate sign-in realm',body:'<p style="margin:0">Operators use <b>Platform sign-in</b>, a realm of its own with its own address and sessions. A tenant’s single sign-on cannot open it, and the tenant app never links to it. In this prototype the demo user menu is the only bridge.</p>'})}</div></div>`
  +`<section class="panel" style="margin-top:20px"><div class="ph"><div><h3>What each platform role may do</h3><p class="q">The same rules the buttons use. Your current role is ${esc(PLT12_ROLE[plt12Me().role].l)}.</p></div></div>${tbl({label:'Platform actions by platform role',cols:[{h:'Action'},{h:'Super administrator'},{h:'Administrator'},{h:'Support'},{h:'Condition'}],rows:PLT12_MATRIX.map(m=>({cells:[esc(m[0]),yn(m[2],'platform-super-admin'),yn(m[2],'platform-admin'),yn(m[2],'platform-support'),esc(m[3])]}))})}</section>`+plt12Sample();
};

/* ---------- Open tenant app (platform-level view) ---------- */
pages['plt-app']=()=>{
  const T=PLT12.tenants.filter(t=>t.status!=='deleted'),by=k=>Object.keys(PLT12_PLANS).map(p=>T.filter(t=>t[k]===p).length);
  return head({crumb:'Operator console · Tenant app',answer:'Operators do not sign in to the tenant app. This is the platform-level view of it.',sub:'You see the product as a platform: releases, plans and who is on them. To see a tenant’s own screens you need a tenant-approved support session, and even then you never act as one of its users.'})
  +`<div class="cols even"><div class="stack">${panel({title:'Release and plans',body:kv([['Release','1.1 (prototype)'],['Tenants',N(T.length)],['Starter',N(by('plan')[0])],['Business',N(by('plan')[1])],['Enterprise',N(by('plan')[2])]])})}
  ${panel({title:'What each plan includes',body:`<div class="list">${Object.values(PLT12_PLANS).map(p=>`<div class="li" style="align-items:flex-start"><div><b>${esc(p.l)}</b><div class="muted sm">${p.feat.map(esc).join(' · ')}</div><div class="muted sm">${N(p.records)} records · ${N(p.storage)} GB · ${N(p.calls)} source calls per hour · ${p.runs} concurrent runs · ${usd(p.spend)} model spend per month</div></div></div>`).join('')}</div>`})}</div>
  <div class="stack">${panel({title:'Why there is no tenant view here',body:'<p style="margin:0 0 10px">The tenant app shows assets, people, evidence and decisions. Those belong to the tenant. An operator who could open them would be an operator with standing access, which OmniOps does not allow (ARC-010).</p><p style="margin:0">If a tenant’s super administrator approves a support request, a separate support session opens for the time box and scope they chose, and everything done in it is audited.</p>'})}
  <div class="pacts">${btn('Ask for support access',{act:'plt-sup-new',icon:'lock'})}${btn('Sign out of Platform sign-in (demo)',{act:'plt-leave',icon:'ext'})}</div></div></div>`+plt12Sample();
};

/* ---------- actions ---------- */
function plt12Done(msg){render();toast(msg)}
const plt12Slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const A12={
 'plt-enter':t=>{const u=PLATFORM_USERS.find(x=>x.id===t.dataset.id)||PLATFORM_USERS[0];PLT12.pid=u.id;PLT12.mode='console';PLT12.sel=PLT12.sel||null;S.menu=null;while(OV.length)closeOverlay();
   plt12Audit('Signed in (Platform sign-in)','','Platform realm. Separate from every tenant sign-in.','account');
   try{history.pushState(null,'','#plt-tenants')}catch(x){}S.page='plt-tenants';S.filter=null;render();window.scrollTo(0,0);toast(`Platform sign-in: ${u.name}, ${PLT12_ROLE[u.role].l}. You are in the Operator console.`);const h=$('#h1');h&&h.focus({preventScroll:true})},
 'plt-user':t=>{const u=PLATFORM_USERS.find(x=>x.id===t.dataset.id);if(!u)return;PLT12.pid=u.id;S.menu=null;plt12Audit('Demo: switched operator','','Now '+u.name,'account');render();toast(`Now viewing as ${u.name} (${PLT12_ROLE[u.role].l}).`);const b=$('.who');b&&b.focus()},
 'plt-leave':()=>{S.menu=null;while(OV.length)closeOverlay();plt12Audit('Signed out (Platform sign-in)','','Returned to the tenant app’s own sign-in.','account');PLT12.mode='tenant';try{history.pushState(null,'','#dashboard')}catch(x){}S.page='dashboard';render();window.scrollTo(0,0);toast(`Signed out of Platform sign-in. You are in the tenant app as ${me().name} (${me().role}).`)},
 'plt-open':t=>{PLT12.sel=t.dataset.id;go('plt-tenant')},
 'plt-statusf':t=>{PLT12.statusF=t.dataset.id;dtState('plt-tenants').page=0;S._keep=1;render()},
 'plt-auditf':t=>{PLT12.auditF=t.dataset.id;dtState('plt-audit').page=0;S._keep=1;render()},
 'plt-export':t=>{const x=DTX[t.dataset.id];if(!x)return;const p=can('platform.view');if(!p.ok){toast(p.reason);return}
   download(x.name+'.csv',csv([x.cols.map(c=>c.h),...x.rows.map(r=>x.cols.map(c=>dtT(c,r)))]));plt12Audit('Exported CSV',null,`${x.name}, ${x.rows.length} rows, as filtered. Platform-level facts only.`,'account');toast('Downloaded '+x.name+'.csv ('+x.rows.length+' rows).')},
 'plt-new':()=>{
   const p=can('platform.tenant.create');if(!p.ok){toast(p.reason);return}
   formDialog({title:'Create a tenant',intro:'<p class="sm muted" style="margin:0 0 14px">This makes the registry entry, the database partition and keys, invites one super administrator and seeds the defaults. You never see the tenant’s data. In this prototype “SAMPLE - ” is added to the name.</p>',fields:[
    {id:'name',label:'Tenant name',type:'text',required:'Give the tenant a name.',ph:'For example, Willow Insurance'},
    {id:'slug',label:'Short name for addresses (slug)',type:'text',hint:'Lower-case letters, numbers and hyphens, 3 to 30 characters.',required:'Enter a short name.',ph:'willow-insurance'},
    {id:'region',label:'Region',type:'select',options:Object.keys(PLT12_RC).map(r=>[r,r]),val:'US East (Virginia)',hint:'Where the tenant’s data is stored and processed.'},
    {id:'plan',label:'Plan',type:'select',options:Object.entries(PLT12_PLANS).map(([k,v])=>[k,v.l]),val:'business'},
    {id:'tier',label:'Database tier',type:'select',options:Object.entries(PLT12_TIER).map(([k,v])=>[k,v]),val:'pooled',hint:'Dedicated and own cloud are Enterprise only.'},
    {id:'mail',label:'First tenant super administrator (email)',type:'text',required:'Enter an email address.',ph:'name@company.example',hint:'Exactly one per tenant. They receive the invitation.'}
   ],confirm:'Create tenant',onSubmit:v=>{
    const q=can('platform.tenant.create');if(!q.ok){toast(q.reason);return false}
    const slug=plt12Slug(v.slug);
    if(slug.length<3||slug.length>30){toast('The short name needs 3 to 30 letters, numbers or hyphens.');return false}
    if(PLT12.tenants.some(t=>t.slug===slug)){toast('That short name is taken. Choose another.');return false}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.mail)){toast('Enter a full email address, such as name@company.example.');return false}
    if(v.tier!=='pooled'&&v.plan!=='enterprise'){toast('A dedicated database or own cloud is part of the Enterprise plan. Choose Enterprise or the pooled tier.');return false}
    const name=plt12Shown({name:v.name.trim()}),t=plt12Mk({id:'t-'+slug,slug,name,plan:v.plan,region:v.region,tier:v.tier,created:'Dec 3, 2026',status:'trial',health:'healthy',assets:0,people:0,u:{records:0,storage:0,calls:0,runs:0,spend:0},sa:{name:v.mail.split('@')[0].replace(/[._]/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),email:v.mail},bk:'Not yet',rt:'Not yet'});
    PLT12.tenants.push(t);PLT12.n++;
    const pv={id:'PV-'+String(16+PLT12.prov.length).padStart(4,'0'),tid:t.id,started:stamp(),mail:v.mail,steps:plt12Steps(['queued','queued','queued','queued','queued'],v.mail)};PLT12.prov.unshift(pv);
    plt12Audit('Created tenant',t.id,`Plan ${PLT12_PLANS[v.plan].l}, ${PLT12_TIER[v.tier]}, ${v.region}. Invitation to ${v.mail}.`);
    go('plt-provision');toast(`Provisioning ${t.name}. Watch the steps below.`);
    let i=0;const step=()=>{if(i>=5){plt12Audit('Provisioning finished',t.id,'Waiting for the super administrator to accept the invitation.');render();toast(`${t.name} is provisioned. It is waiting for ${v.mail} to accept the invitation.`);return}
      pv.steps[i].s='running';render();setTimeout(()=>{pv.steps[i].s=i===3?'waiting':'done';if(i===0)t.reg.bk='Not yet';i++;render();setTimeout(step,260)},420)};
    setTimeout(step,300);
   }});
 },
 'plt-prov-accept':t=>{const pv=PLT12.prov.find(p=>p.id===t.dataset.id);if(!pv)return;const s=pv.steps.find(x=>x.k==='invite');s.s='done';s.note='Accepted '+stamp()+' (simulated).';plt12Log(plt12T(pv.tid).sa.name,'tenant super administrator','Accepted the invitation (simulated)',pv.tid,'The tenant now has its one super administrator.','tenant');plt12Done('Simulated: the invitation was accepted in the tenant app.')},
 'plt-prov-resend':t=>{const pv=PLT12.prov.find(p=>p.id===t.dataset.id);const p=can('platform.tenant.create');if(!p.ok){toast(p.reason);return}plt12Audit('Resent invitation',pv.tid,'To '+pv.mail);toast('Invitation sent again to '+pv.mail+'.')},
 'plt-plan':t=>{
   const tn=plt12T(t.dataset.id),p=can('platform.plan.change',{t:tn});if(!p.ok){toast(p.reason);return}
   formDialog({title:'Change plan or quotas for '+tn.name,intro:`<p class="sm muted" style="margin:0 0 14px">A new plan changes the default limits straight away. You can also set one limit by hand. A limit cannot go below what the tenant uses now. The tenant’s administrators are told.</p>${kv([['Now',`${esc(PLT12_PLANS[tn.plan].l)} plan`]])}<div style="height:12px"></div>`,fields:[
    {id:'plan',label:'Plan',type:'select',options:Object.entries(PLT12_PLANS).map(([k,v])=>[k,v.l]),val:tn.plan},
    {id:'q',label:'Set one limit by hand (optional)',type:'select',options:[['','Keep the plan’s limits'],...PLT12_Q.map(q=>[q.k,q.l])],val:''},
    {id:'val',label:'New value for that limit',type:'text',ph:'For example, 2500000',hint:'Records, GB, calls per hour, runs, or US dollars per month.'},
    {id:'why',label:'Reason',required:'Enter a reason. It goes into Platform audit.',ph:'For example: customer request in ticket 4412.'}
   ],confirm:'Save',onSubmit:v=>{
    const q=can('platform.plan.change',{t:tn});if(!q.ok){toast(q.reason);return false}
    const old=tn.plan;let lim={};
    if(v.plan!==old&&v.plan!=='enterprise'&&tn.tier!=='pooled'){toast('A tenant on its own database or cloud must stay on the Enterprise plan.');return false}
    if(v.q){const n=Number(String(v.val).replace(/[, ]/g,''));if(!isFinite(n)||n<=0){toast('Enter the new limit as a number greater than zero.');return false}
      if(n<tn.u[v.q]){toast(`A limit cannot be lower than current use (${PLT12_Q.find(x=>x.k===v.q).f(tn.u[v.q])}).`);return false}lim={[v.q]:n}}
    const chk=PLT12_Q.find(x=>!v.q&&tn.lim[x.k]==null&&tn.u[x.k]>PLT12_PLANS[v.plan][x.k]);
    if(chk&&!v.q){toast(`${chk.l} use is above the ${PLT12_PLANS[v.plan].l} plan’s limit. Pick a larger plan or set that limit by hand.`);return false}
    tn.plan=v.plan;Object.assign(tn.lim,lim);
    plt12Audit('Changed plan or quota',tn.id,`${old!==v.plan?`Plan ${PLT12_PLANS[old].l} to ${PLT12_PLANS[v.plan].l}. `:''}${v.q?`${PLT12_Q.find(x=>x.k===v.q).l} limit set to ${PLT12_Q.find(x=>x.k===v.q).f(lim[v.q])}. `:''}Reason: ${v.why}`);
    plt12Done('Saved. Tenant administrators will see the new limits.');
   }});
 },
 'plt-susp':t=>{
   const tn=plt12T(t.dataset.id),p=can('platform.tenant.suspend',{t:tn});if(!p.ok){toast(p.reason);return}
   formDialog({title:'Suspend '+tn.name+'?',intro:`<div class="plt-two" style="margin-bottom:14px"><div><b>What suspension does</b><ul class="plt-ul"><li>Refuses every sign-in with a plain message.</li><li>Pauses scheduled collection, agent runs and notifications.</li><li>Approvals waiting in the tenant keep their expiry time, so some may expire.</li></ul></div><div><b>What it does not do</b><ul class="plt-ul"><li>Delete or change any data. Records, files, approvals and audit are kept.</li><li>Remove people, roles or keys.</li><li>Stop backups.</li></ul></div></div><p class="sm muted" style="margin:0 0 14px">You can resume at any time. Collection then continues from the last good run with no gap.</p>`,
    fields:[{id:'why',label:'Reason',required:'Enter a reason. It goes into Platform audit.',ph:'For example: contract notice after 60 days unpaid.'}],ack:'I understand the tenant’s people will be refused at sign-in and their data stays untouched.',confirm:'Suspend tenant',kind:'danger',onSubmit:v=>{
     const q=can('platform.tenant.suspend',{t:tn});if(!q.ok){toast(q.reason);return false}
     tn.status='suspended';tn.health='paused';plt12Audit('Suspended tenant',tn.id,'Data kept; sign-in refused. Reason: '+v.why);plt12Done(tn.name+' is suspended. Its data is untouched.');}});
 },
 'plt-resume':t=>{
   const tn=plt12T(t.dataset.id),p=can('platform.tenant.resume',{t:tn});if(!p.ok){toast(p.reason);return}
   formDialog({title:'Resume '+tn.name+'?',intro:'<p class="sm muted" style="margin:0 0 14px">Sign-in works again for everyone with access. Collection and agent runs restart from the last good run, with no gap and no duplicate.</p>',fields:[{id:'why',label:'Reason',required:'Enter a reason. It goes into Platform audit.',ph:'For example: invoice paid.'}],confirm:'Resume tenant',kind:'primary',onSubmit:v=>{
    const q=can('platform.tenant.resume',{t:tn});if(!q.ok){toast(q.reason);return false}
    tn.status=tn.created.startsWith('Dec')||tn.id==='t-ember'?'trial':'active';tn.health='healthy';plt12Audit('Resumed tenant',tn.id,'Reason: '+v.why);plt12Done(tn.name+' is active again.');}});
 },
 'plt-move':t=>{
   const tn=plt12T(t.dataset.id),p=can('platform.tier.move',{t:tn});if(!p.ok){toast(p.reason);return}
   formDialog({title:'Move '+tn.name+' to a dedicated database',intro:`<p class="sm muted" style="margin:0 0 10px">This is the plan. Nothing is deleted until you confirm the last step.</p><ol class="plt-ul" style="margin:0 0 14px"><li><b>Copy</b> the tenant’s partition to a new dedicated database in ${esc(tn.region)}.</li><li><b>Verify</b> that counts and checksums match, and that approvals, ledgers and the audit hash are unchanged.</li><li><b>Switch</b> the registry entry to the new database. Writes pause for a short window.</li><li><b>Keep the old copy</b> until you confirm. Only then is it removed.</li></ol>`,
    fields:[{id:'win',label:'When',type:'select',options:[['Tonight, outside the tenant’s busiest hours','Tonight, outside the tenant’s busiest hours'],['At the weekend','At the weekend']],val:'Tonight, outside the tenant’s busiest hours'},{id:'why',label:'Reason',required:'Enter a reason. It goes into Platform audit.',ph:'For example: customer contract needs its own database.'}],ack:'I understand the old copy is kept until I confirm the last step.',confirm:'Start the move',onSubmit:v=>{
     const q=can('platform.tier.move',{t:tn});if(!q.ok){toast(q.reason);return false}
     tn.move={stage:2,by:plt12Me().name,at:stamp(),why:v.why};plt12Audit('Started move to a dedicated database',tn.id,`${v.win}. Copied and verified (sample). Reason: ${v.why}`);plt12Done('Copied and verified. The registry still points at the old database until you switch it.');}});
 },
 'plt-move-next':t=>{
   const tn=plt12T(t.dataset.id),p=can('platform.tier.move',{t:Object.assign({},tn,{move:null,tier:'pooled'})});if(!p.ok){toast(p.reason);return}
   if(!tn.move)return;
   if(tn.move.stage===2){dialog('Switch the registry entry?',()=>`<p>${esc(tn.name)} will use its own database from now on. Writes pause for a short window. The old copy stays until you confirm the last step.</p>`,[{label:'Not yet'},{label:'Switch now',kind:'primary',onClick:()=>{tn.move.stage=3;tn.tier='dedicated';tn.reg=plt12Reg(tn,'Not yet (first backup tonight)','Not yet');plt12Audit('Switched registry entry to the dedicated database',tn.id,'The old copy is kept until confirmed.');plt12Done('Switched. The tenant now uses its dedicated database.')}}])}
   else if(tn.move.stage===3){dialog('Remove the old copy?',()=>`<p>The old shared-database copy of ${esc(tn.name)} is removed. This is the step that deletes data from the shared database, and it cannot be undone. The tenant’s data now lives in its dedicated database.</p>`,[{label:'Keep the old copy'},{label:'Remove the old copy',kind:'danger',onClick:()=>{tn.move.stage=4;plt12Audit('Confirmed and removed the old copy',tn.id,'Move to a dedicated database finished. Ledgers, approvals and audit hash unchanged.');plt12Done('The move is finished. The old copy is removed.')}}])}
 },
 'plt-move-cancel':t=>{const tn=plt12T(t.dataset.id);const p=can('platform.tier.move',{t:Object.assign({},tn,{move:null,tier:'pooled'})});if(!p.ok){toast(p.reason);return}tn.move=null;plt12Audit('Cancelled move to a dedicated database',tn.id,'The new copy was discarded. Nothing changed for the tenant.');plt12Done('Move cancelled. Nothing changed for the tenant.')},
 'plt-offb':t=>{
   const tn=plt12T(t.dataset.id),kind=t.dataset.kind||'export',del=kind==='delete',p=can('platform.offboard.request',{t:tn,kind});if(!p.ok){toast(p.reason);return}
   const words=del?`<p style="margin:0 0 10px"><b>Deleting is a crypto-erase.</b> The tenant’s encryption key is destroyed, so everything stored for the tenant becomes unreadable in every store at once. Backups are removed on the retention schedule. A deletion record and the audit hash stay in Platform audit, so integrity can still be shown (DEC-13). <b>This cannot be undone.</b></p>`:`<p style="margin:0 0 10px"><b>Export</b> prepares every record, file and audit entry of the tenant. The tenant’s super administrator gets a time-limited download link. Operators never open or download the data.</p>`;
   formDialog({title:(del?'Delete ':'Export data of ')+tn.name,intro:`${words}<p class="sm muted" style="margin:0 0 14px">This needs two people. After you submit, a different platform administrator must confirm it.</p>`,fields:[{id:'why',label:'Reason',required:'Enter a reason. It goes into Platform audit.',ph:del?'For example: contract ended on Dec 1; customer asked for deletion.':'For example: customer asked for a full export.'},...(del?[{id:'conf',label:`Type the tenant id (${tn.id}) to confirm`,type:'text',required:'Type the tenant id to confirm.',ph:tn.id}]:[])],ack:del?'I understand deleting destroys the tenant’s key and cannot be undone.':'I understand the export goes to the tenant, not to me.',confirm:del?'Ask a second person to confirm deletion':'Ask a second person to confirm export',kind:del?'danger':'primary',onSubmit:v=>{
     const q=can('platform.offboard.request',{t:tn,kind});if(!q.ok){toast(q.reason);return false}
     if(del&&v.conf!==tn.id){toast('The id does not match. Type '+tn.id+' exactly.');return false}
     tn.offb={kind,state:'pending',by:plt12Me().id,byName:plt12Me().name,at:stamp(),reason:v.why};plt12Audit(del?'Asked to delete tenant':'Asked to export tenant data',tn.id,'Waiting for a second person. Reason: '+v.why);plt12Done('Request recorded. A different platform administrator must now confirm it.');}});
 },
 'plt-offb-ok':t=>{
   const tn=plt12T(t.dataset.id),o=tn.offb;if(!o||o.state!=='pending')return;const p=can('platform.offboard.approve',{o});if(!p.ok){toast(p.reason);return}
   const del=o.kind==='delete';
   dialog(del?'Confirm deletion of '+tn.name+'?':'Confirm the export for '+tn.name+'?',()=>`<p>${del?'The tenant’s encryption key will be destroyed and its data becomes unreadable. A deletion record stays in Platform audit.':'An export is prepared for the tenant’s super administrator.'} Started by ${esc(o.byName)}. Reason: ${esc(o.reason)}</p>`,[{label:'Not now'},{label:del?'Confirm deletion':'Confirm export',kind:del?'danger':'primary',onClick:()=>{
     const q=can('platform.offboard.approve',{o});if(!q.ok){toast(q.reason);return false}
     o.state='done';o.okBy=plt12Me().name;o.okAt=stamp();
     if(del){tn.status='deleted';tn.health='gone';tn.assets=0;tn.people=0;tn.u={records:0,storage:0,calls:0,runs:0,spend:0};tn.reg.key='destroyed';tn.reg.bk='Removed on schedule';plt12Audit('Deleted tenant (crypto-erase)',tn.id,`Key destroyed. Deletion record and audit hash kept. Started by ${o.byName}, confirmed by ${o.okBy}.`)}
     else plt12Audit('Prepared tenant export',tn.id,`Link sent to the tenant super administrator. Started by ${o.byName}, confirmed by ${o.okBy}.`);
     plt12Done(del?tn.name+' is deleted. Its key is destroyed.':'Export prepared. The tenant super administrator was emailed a link.')}}]);
 },
 'plt-offb-cancel':t=>{const tn=plt12T(t.dataset.id);if(plt12Rank()<2){toast('Only a platform administrator or above can cancel the request.');return}tn.offb=null;plt12Audit('Cancelled offboarding request',tn.id,'Nothing changed.');plt12Done('Request cancelled. Nothing changed.')},
 'plt-sup-new':t=>{
   const p=can('platform.support.request');if(!p.ok){toast(p.reason);return}
   const pre=t&&t.dataset&&t.dataset.id&&plt12T(t.dataset.id)?t.dataset.id:'';
   formDialog({title:'Ask for support access',intro:'<p class="sm muted" style="margin:0 0 14px">This does not open anything. It asks the tenant’s own super administrator, who decides in the tenant app. You cannot approve it yourself. Access lasts at most 4 hours.</p>',fields:[
    {id:'tid',label:'Tenant',type:'select',options:PLT12.tenants.filter(x=>x.status!=='deleted').map(x=>[x.id,x.name]),val:pre||PLT12.tenants[0].id},
    {id:'scope',label:'What you need to look at',type:'select',options:Object.entries(PLT12_SCOPE),val:'status',hint:'The narrowest scope that answers your question.'},
    {id:'dur',label:'How long',type:'select',options:[['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours (the longest allowed)']],val:'60'},
    {id:'why',label:'Why do you need access?',required:'Enter a reason. The tenant’s super administrator reads it.',rows:3,ph:'For example: the tenant reports collection stuck for two days; I need the run status.'}
   ],confirm:'Send request',onSubmit:v=>{
    const q=can('platform.support.request');if(!q.ok){toast(q.reason);return false}
    const tn=plt12T(v.tid),dur=+v.dur;if(!tn||!(dur>0&&dur<=240)){toast('Choose a time of 4 hours or less.');return false}
    const g={id:'SA-'+String(10+PLT12.sup.length).padStart(4,'0'),tid:tn.id,by:plt12Me().id,reason:v.why,scope:v.scope,durMin:dur,state:'pending',at:stamp()};
    PLT12.sup.unshift(g);plt12Audit('Asked for support access',tn.id,`Grant ${g.id}: ${v.why} Scope: ${PLT12_SCOPE[v.scope]}. ${dur} minutes.`,'support');
    go('plt-support');toast(`Request sent to ${tn.sa.name}, the tenant super administrator of ${tn.name}. Nothing opens until they approve.`);}});
 },
 'plt-sup-withdraw':t=>{const g=plt12Sup(t.dataset.id),p=can('platform.support.end',{g});if(!p.ok){toast(p.reason);return}g.state='withdrawn';g.decided=stamp();plt12Audit('Withdrew support request',g.tid,`Grant ${g.id} withdrawn before the tenant decided.`,'support');plt12Done('Request withdrawn.')},
 'plt-sup-end':t=>{const g=plt12Sup(t.dataset.id),p=can('platform.support.end',{g});if(!p.ok){toast(p.reason);return}
   dialog('End access now?',()=>`<p>Grant ${esc(g.id)} closes straight away. To look again you need a new approval.</p>`,[{label:'Keep it open'},{label:'End access now',kind:'primary',onClick:()=>{g.state='ended';g.endedAt=stamp();plt12Audit('Ended support access early',g.tid,`Grant ${g.id} ended by ${plt12Me().name}.`,'support');plt12Done('Access ended.')}}])},
 'plt-sup-demo':t=>{const g=plt12Sup(t.dataset.id);if(!g||g.state!=='pending')return;const tn=plt12T(g.tid),yes=t.dataset.d==='approve';
   g.decided=stamp();if(yes){g.state='active';g.expiresAt=Date.now()+g.durMin*60000}else g.state='declined';
   plt12Log(tn.sa.name,'tenant super administrator',yes?'Approved support access (simulated)':'Declined support access (simulated)',g.tid,`Grant ${g.id}. ${yes?g.durMin+' minutes, '+PLT12_SCOPE[g.scope]+'.':''}`,'support');
   plt12Done(yes?`Simulated: ${tn.sa.name} approved ${g.id}. The time box has started.`:`Simulated: ${tn.sa.name} declined ${g.id}.`)}
};
setInterval(()=>{try{$$('[data-exp]').forEach(e=>{e.textContent=fmtLeft(+e.dataset.exp)})}catch(x){}},20000);
