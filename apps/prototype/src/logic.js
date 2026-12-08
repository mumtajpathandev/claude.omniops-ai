'use strict';
/* ---------- app state ---------- */
const S={page:'dashboard',sel:{},filter:null,scope:{bu:'All',env:'All',range:30},uid:'elena',rail:true,custom:false,tab:{},q:{},staleF:'all',apprF:'me',basis:'actual',obsSrc:'Datadog',graph:{sel:null,edge:null,inferred:true},feed:'all',dirty:false,layout:null,viewId:null,menu:null,_keep:false};
const me=()=>U(S.uid);
const nowMs=()=>Date.now();

/* ---------- permissions (the prototype's stand-in for the server-side policy service) ---------- */
const ok=()=>({ok:true}),no=r=>({ok:false,reason:r});
function can(action,ctx={}){
  if(String(action).startsWith('platform.'))return plt12Can(action,ctx);   /* Operator console actions (DEC-39): decided in pages12.js, never by tenant roles */
  const u=me(),r=RANK[u.role]||0;
  switch(action){
    case 'stale.initiate':case 'stale.protect':return r>=3?ok():no(`Needs L3 or above. You are ${u.role}.`);
    case 'stale.approve':case 'stale.reject':{
      /* A single L5 is allowed. An L5 decides any request; a tenant administrator can decide a request an L5 started (GOV-004). */
      const byL5Request=ctx.c&&(U(ctx.c.initiator).role==='L5');
      if(r<5&&!(hasR(u,'tenant-admin')&&byL5Request))return no(`Only an L5 can decide stale requests, or a tenant administrator for a request an L5 started. You are ${u.role}.`);
      if(ctx.c&&ctx.c.initiator===u.id)return no('You started this request, so someone else must decide it: another L5 or a tenant administrator.');
      return ok();}
    case 'stale.withdraw':return ctx.c&&ctx.c.initiator===u.id?ok():no('Only the person who started the request can withdraw it.');
    case 'stale.unlock':return r>=5?ok():no(`Only an L5 can unlock a protected asset (proposed rule, decision DEC-01). You are ${u.role}.`);
    case 'stale.revoke':return r>=5?ok():no(`Only an L5 can revoke an approval. You are ${u.role}.`);
    case 'pr.approve':
      if(ctx.a&&ctx.a.requestedBy===u.id)return no('You requested this, so someone else must approve it.');
      return u.repo?ok():no(`Pull request approval follows your repository rules, not your L-level. You are not a reviewer for ${ctx.repo||'this repository'}.`);
    case 'dep.approve':
      if(ctx.a&&ctx.a.requestedBy===u.id)return no('You requested this, so someone else must approve it.');
      return u.deploy?ok():no('Deployment approval follows your CI/CD environment rule for prod. You are not a deployment approver.');
    case 'agent.control':return u.agentAdmin?ok():no('Pausing, resuming or running agents needs the agent operations administrator permission.');
    case 'view.share':return r>=3?ok():no(`Sharing a view needs L3 or above. You are ${u.role}.`);
    case 'rec.request':return r>=2?ok():no(`Requesting a pull request needs L2 or above. You are ${u.role}.`);
    case 'data.define':return r>=5?ok():no(`Defining data types needs an administrator (L5). You are ${u.role}.`);
    case 'admin.edit':case 'tenant.config':return hasR(u,'tenant-admin')?ok():no('Changing tenant settings needs the tenant administrator role. A level alone is not enough.');
    case 'tenant.identity':return hasR(u,'tenant-admin')?ok():no('Changing sign-in and directory settings needs the tenant administrator role. A level alone is not enough.');
    case 'roles.grant':{const admin=ctx.role==='tenant-admin'||ctx.role==='tenant-super-admin';
      if(admin)return hasR(u,'tenant-super-admin')?ok():no('Only the tenant super administrator can give or remove administrator roles.');
      return hasR(u,'tenant-admin')?ok():no('Giving a role needs the tenant administrator role.')}
    case 'mcp.submit':return r>=4||hasR(u,'mcp-dashboard-admin')?ok():no(`Registering an MCP needs L4 or above, or the MCP administrator role. You are ${u.role}.`);
    case 'mcp.review':
      if(!hasR(u,'mcp-dashboard-admin'))return no('Reviewing an MCP needs the MCP administrator role.');
      if(ctx.m&&ctx.m.by===u.id)return no('You submitted this MCP, so a different administrator must review it.');
      return ok();
    case 'import.submit':return r>=4||hasR(u,'data-import-admin')?ok():no(`Submitting a bulk upload needs L4 or above, or the data import administrator role. You are ${u.role}.`);
    case 'import.approve':
      if(!(r>=5||hasR(u,'tenant-admin')))return no('Approving a bulk upload needs an L5 or a tenant administrator.');
      if(ctx.i&&ctx.i.by===u.id)return no('You submitted this upload, so someone else must approve it.');
      return ok();
    case 'program.delegate':return r>=4||hasR(u,'tenant-admin')?ok():no(`Handing out cost-saving work or a compliance gap needs L4 or above, or a tenant administrator. You are ${u.role}.`);
    case 'program.confirm':
      if(r<5)return no(`Confirming a verified saving needs an L5. You are ${u.role}.`);
      if(ctx.i&&ctx.i.ownerId===u.id)return no('You own this initiative, so someone else must confirm its saving.');
      return ok();
    case 'team.edit':return r>=4||hasR(u,'tenant-admin')?ok():no(`Changing a team record needs L4 or above, or a tenant administrator. You are ${u.role}.`);
    case 'team.confirm':
      if(ctx.t&&ctx.t.leadId===u.id)return ok();
      return r>=4||hasR(u,'tenant-admin')?ok():no(`Only the team's lead, or someone at L4 or above, or a tenant administrator, can confirm or correct this team. You are ${u.role}.`);
    default:return ok();
  }
}

/* ---------- derived state ---------- */
function staleStats(){const s={CANDIDATE:0,PENDING_L5_APPROVAL:0,APPROVED_STALE:0,PROTECTED_NOT_STALE:0};STALE.forEach(c=>{if(s[c.state]!=null)s[c.state]++});return s}
const potential=()=>STALE.filter(c=>c.state==='APPROVED_STALE'&&c.savings).reduce((a,c)=>a+c.savings.monthly,0);
const protectedCost=()=>STALE.filter(c=>c.state==='PROTECTED_NOT_STALE').reduce((a,c)=>a+c.cost,0);
function approvals(){
  const out=[];
  STALE.filter(c=>c.state==='PENDING_L5_APPROVAL').forEach(c=>out.push({id:'STALE:'+c.id,kind:'stale',title:'Stale classification: '+c.name,c,expiresAt:NOW0+c.expiresH*36e5,state:'PENDING',requestedBy:c.initiator}));
  APPROVALS.filter(a=>a.state==='PENDING').forEach(a=>out.push(a));
  return out.sort((a,b)=>a.expiresAt-b.expiresAt);
}
function eligible(a){return a.kind==='stale'?can('stale.approve',{c:a.c}):a.kind==='pr'?can('pr.approve',{repo:a.repo,a}):can('dep.approve',{a})}
const mine=()=>approvals().filter(a=>eligible(a).ok);
const waitingOn=()=>approvals().filter(a=>!eligible(a).ok&&a.requestedBy===S.uid);
function fmtLeft(ms){
  const d=ms-nowMs();if(d<=0)return 'Expired';
  const h=Math.floor(d/36e5),m=Math.floor(d%36e5/6e4);
  return h>=48?`${Math.floor(h/24)} days`:h>=1?`${h} h ${String(m).padStart(2,'0')} m`:`${m} min`;
}
const urgent=a=>a.expiresAt-nowMs()<6*36e5;
const snap=c=>`v${c.history.length+2}`;
const snapHash=c=>shash(c.id+c.conf+c.ev.length+c.state).slice(0,12);
function actionTypeLabel(a){return a.kind==='stale'?'Stale classification':a.kind==='pr'?'Create code PR':'Deployment approval record'}
const inEnv=e=>S.scope.env==='All'||(S.scope.env==='Production'?e==='Production':e!=='Production');
const inBU=b=>S.scope.bu==='All'||S.scope.bu===b;
const inScope=r=>inBU(r.bu)&&inEnv(r.env||'Production');
function fOK(dims){const f=S.filter;if(!f)return true;return dims[f.dim]===undefined||String(dims[f.dim])===String(f.val)}
function rangeN(arr){return arr.slice(-S.scope.range)}
const HEALTH=walk(7,90,91.4,.8,89.6,94.2,.01);HEALTH[89]=92.2;
const SPENDD=walk(11,90,93000,3600,86500,101500);SPENDD[89]=94700;
const ERRV=walk(21,90,420,110,160,900);
function futureLabels(n){return Array.from({length:n},(_,i)=>new Date(2026,11,4+i).toLocaleDateString('en-US',{month:'short',day:'numeric'}))}

/* ---------- governance transitions (all call the "policy service" first) ---------- */
function transition(c,type,note){
  const actor=me(),who=uname(actor.id),t=stamp();
  const rec=(what,n)=>{c.history.push([t,who,what,n||'']);audit(who,what,c.name,n)};
  switch(type){
    case 'initiate':c.state='PENDING_L5_APPROVAL';c.initiator=actor.id;c.expiresH=72;c.reason=note;rec('Started stale request',note);break;
    case 'protect':c.state='PROTECTED_NOT_STALE';c.protect=note;c.savings=null;rec('Marked Not stale / Protect',note);break;
    case 'approve':c.state='APPROVED_STALE';c.savings={monthly:c.cost,period:'Monthly run-rate',rate:'Cloud billing export, amortized, Nov 2026',currency:'USD',assumptions:'Full resource cost avoided. Attached storage kept 30 days.',conf:c.conf>=90?'High':'Medium'};rec('Approved',note||'Evidence snapshot reviewed.');D.decided.unshift({id:c.id,title:'Stale classification: '+c.name,decision:'Approved',by:who,t,note:note||''});break;
    case 'reject':c.state='CANDIDATE';c.rejected=true;rec('Rejected',note);D.decided.unshift({id:c.id,title:'Stale classification: '+c.name,decision:'Rejected',by:who,t,note});break;
    case 'withdraw':c.state='CANDIDATE';rec('Withdrew request','');break;
    case 'unlock':c.state='CANDIDATE';c.protect=null;rec('Unlocked protection',note);break;
    case 'revoke':c.state='CANDIDATE';c.savings=null;rec('Revoked approval',note);break;
  }
}
function resolveApproval(a,decision,note){
  const who=uname(S.uid),t=stamp();
  a.state=decision==='Approved'?'APPROVED':'REJECTED';
  D.decided.unshift({id:a.id,title:a.title,decision,by:who,t,note:note||''});
  audit(who,decision+' '+actionTypeLabel(a),a.id,note);
  const r=RECS.find(x=>x.id===a.rec);
  if(decision==='Approved'&&a.kind==='pr'&&r){
    r.stage=3;
    setTimeout(()=>{r.stage=4;r.prNum=412+Math.floor(Math.random()*40);audit('AI Engineering Review v2.3.0','Created code-only pull request',`${a.repo}#${r.prNum}`,'After approval '+a.id);D.notif.unshift({id:'n'+Date.now(),type:'run',t:'just now',title:`Code-only pull request opened: ${a.repo}#${r.prNum}`,body:'It contains only the approved change set. Review and merge stay with your repository rules.',go:'ai-review',sel:r.id});toast(`Pull request #${r.prNum} opened in ${a.repo}. It contains only the approved change.`);render()},1600);
  }
  if(decision==='Approved'&&a.kind==='dep'&&r){r.stage=6}
  if(decision==='Rejected'&&a.kind==='pr'&&r){r.pr=null}
}

/* ---------- dashboard widgets + views ---------- */
const WCAT={
 'health-mix':['Estate health','How much of the estate is healthy, needs review or is unknown?'],
 'health-trend':['Health over time','Is estate health improving?'],
 'spend-bu':['Spend by business unit','Where is cloud spend concentrated?'],
 'spend-trend':['Daily spend','How is spend changing?'],
 'savings':['Savings: potential and realized','What is estimated, and what is verified?'],
 'stale-pipe':['Stale governance','Where are assets in the decision process?'],
 'approval-age':['Approvals by time left','Which decisions expire soonest?'],
 'source-fresh':['Source freshness','Is the evidence current?'],
 'agent-health':['Agent health','Are the agents running as expected?'],
 'anomalies':['Cost anomalies','What changed in spend?'],
 'findings':['Findings awaiting review','What should engineering look at?'],
 'failed-jobs':['Runs needing attention','Which runs were partial, skipped or failed?'],
 'incidents':['Active incidents','What is happening in production?'],
 'digest':['Today\'s digest','What changed since yesterday?']
};
const STD={
 executive:{name:'Executive',w:[['health-mix','m'],['health-trend','m'],['spend-bu','m'],['savings','m'],['agent-health','m'],['source-fresh','m']]},
 operations:{name:'Operations',w:[['health-trend','m'],['incidents','m'],['source-fresh','m'],['agent-health','m'],['failed-jobs','m'],['health-mix','m']]},
 engineering:{name:'Engineering',w:[['findings','m'],['failed-jobs','m'],['agent-health','m'],['source-fresh','m'],['approval-age','m'],['health-trend','m']]},
 finops:{name:'FinOps',w:[['spend-bu','m'],['savings','m'],['anomalies','m'],['spend-trend','m'],['stale-pipe','m'],['digest','m']]},
 governance:{name:'Governance',w:[['stale-pipe','m'],['approval-age','m'],['savings','m'],['source-fresh','m'],['agent-health','m'],['digest','m']]}
};
function loadViews(){const v=store.get('omniops.views.v1',null);return v&&v.v===1?v:{v:1,custom:[],def:'std:executive'}}
let VIEWS=loadViews();
function viewById(id){
  if(id&&id.startsWith('std:')){const s=STD[id.slice(4)];return s?{id,name:s.name+' (standard)',std:true,w:s.w.map(([i,z])=>({id:i,size:z}))}:null}
  return VIEWS.custom.find(v=>v.id===id)||null;
}
function selectView(id){const v=viewById(id)||viewById('std:executive');S.viewId=v.id;S.layout=v.w.map(x=>({...x}));S.dirty=false}
function saveViews(){store.set('omniops.views.v1',VIEWS)}
const SIZES=['s','m','l'];
