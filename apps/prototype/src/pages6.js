'use strict';
/* Help pack (PRD fragment docs/prd/_fragment-help-pack.md: HLP-009.., GLS-001.., ACC-042..044, UX-031..034).
   Start-here guides, What's new and Feedback are added to the Help screen by wrapping pages.help (pages5.js stays untouched).
   Glossary and "Why can't I do this?" are new Support screens. All content is SAMPLE and runs in the browser only. */
const HLP6={guide:null,gls:{q:'',cat:'all'},acs:{f:'all'}};
D.feedback=D.feedback||[];
const HLP6go=(page,label,sm=1)=>btn(label||('Open '+(TITLES[page]?TITLES[page].l:page)),{act:'go',attrs:`data-go="${page}"`,sm,icon:'ext'});

/* ============================ Start here guides (HLP-009 to HLP-012) ============================ */
const HLP6_GUIDES=[
 {id:'exec',label:'Executive',who:'You want the answer: is money well spent and are the right systems safe?',steps:[
  ['Read the scorecard sentence','The Executive scorecard opens on one sentence with spend, verified savings and Tier 0 readiness. Every tile opens its detail.','cxo'],
  ['Check spend against budget','FinOps shows spend by team and keeps estimated savings apart from savings confirmed in billing.','finops'],
  ['See which systems meet their standard','Tier compliance shows how many Tier 0 to 3 systems pass their checklist. Unknown counts as not passing.','tiers'],
  ['Follow the cost-saving work','The Cost program lists each initiative, its owner, due date and whether billing has confirmed the saving.','programs'],
  ['Ask how the tool itself is doing','How OmniOps is doing reports incidents covered and recommendations carried through over 30, 90 or 365 days.','usage']]},
 {id:'lead',label:'Team lead / system owner',who:'You own systems and want to know what needs fixing and what is waiting on you.',steps:[
  ['Find your systems','Asset inventory lists everything found, with owner, cost and how complete the evidence is. Search for your team name.','inventory'],
  ['Fix tier gaps','Tier compliance shows which checks your systems fail and who is fixing each gap. A missing proof reads Unknown.','tiers'],
  ['Review assets that look unused','Stale assets proposes unused assets. L3 and above can start a request or mark an asset Not stale / Protect. Nothing is deleted.','stale'],
  ['Work on your initiatives','Cost program shows work handed to you. Mark it delivered with evidence so an approver can verify the saving.','programs'],
  ['See what you are waiting on','Progress shows how long your requests have waited and who is deciding them.','progress']]},
 {id:'appr',label:'Approver (L5 / tenant admin)',who:'You decide requests. You can never decide your own.',steps:[
  ['Open your decision inbox','Approval Centre lists every decision that needs you, with the exact scope, evidence and time left.','approvals'],
  ['Decide stale requests','Stale assets shows the evidence snapshot behind each request. Approving records a label only.','stale'],
  ['Confirm verified savings','In Cost program, an L5 who does not own the initiative confirms the saving against billing.','programs'],
  ['Approve bulk uploads','Bulk uploads shows the preview and checks. Someone else must have submitted the upload.','imports'],
  ['Check why a button is disabled','Why can’t I do this? shows each action with the exact rule that allows or blocks it.','access']]},
 {id:'admin',label:'Administrator',who:'You manage people, sources and the tools agents may use.',steps:[
  ['Give and review roles','Admin control center holds people and roles. Only the super administrator gives administrator roles.','admin'],
  ['Keep sources healthy','Integrations shows which sources are late, partial or paused, with next steps. Renew expired tokens here.','integrations'],
  ['Watch the agents','Agent Operations Center shows runs, schedules and retries. Pausing or rerunning needs the agent operations role.','agents'],
  ['Review tool servers','MCP repository lists the servers agents may call. A different administrator must review each one.','mcp'],
  ['Check platform load','Platform operations shows load, queues and freshness so you can act before users notice.','platform']]}
];
function HLP6guideId(){
 if(HLP6.guide&&HLP6_GUIDES.some(g=>g.id===HLP6.guide))return HLP6.guide;
 const u=me();return hasR(u,'tenant-admin')&&RANK[u.role]<5?'admin':RANK[u.role]>=5?'appr':'lead';
}
function HLP6startHtml(){
 const gid=HLP6guideId(),g=HLP6_GUIDES.find(x=>x.id===gid),sug=!HLP6.guide;
 return `<section class="panel" style="margin-top:22px" aria-labelledby="hlp6-sh"><div class="ph"><div><h3 id="hlp6-sh">Start here: pick your role</h3><p class="q">Five steps for each role, each opening the real screen with sample data.${sug?` Suggested for ${esc(me().name)} (${esc(me().role)}).`:''}</p></div></div>
 <div class="seg" role="group" aria-label="Choose a role guide" style="flex-wrap:wrap">${HLP6_GUIDES.map(x=>`<button data-act="hlp6-guide" data-id="${x.id}" aria-pressed="${x.id===gid}">${esc(x.label)}</button>`).join('')}</div>
 <p class="sm muted" style="margin:12px 0 4px">${esc(g.who)}</p>
 <ol class="hlp6-steps" aria-label="${esc(g.label)} guide, 5 steps">${g.steps.map((s,i)=>`<li><div><b>${i+1}. ${esc(s[0])}</b><div class="sm muted">${esc(s[1])}</div></div>${HLP6go(s[2],'Open '+TITLES[s[2]].l)}</li>`).join('')}</ol></section>`;
}

/* ============================ What's new (HLP-013) ============================ */
const HLP6_NEWS=[
 ['5.0-draft.10','8 Dec 2026','Role start guides, glossary, access explainer, feedback','Help now starts with a five-step guide for your role. New Glossary screen with 58 plain-language terms. New "Why can’t I do this?" screen shows every action, the rule and who can do it. You can report a problem or suggest a change from the top bar or Help.',[['glossary','Glossary'],['access','Why can’t I do this?']]],
 ['5.0-draft.9','8 Dec 2026','Support group','About with nine tabs, Help with searchable FAQ, demo tour and assistant, and the How OmniOps is doing scorecard.',[['about','About'],['usage','How OmniOps is doing']]],
 ['5.0-draft.8','8 Dec 2026','Tiers and the cost program','Service tiers and standards, runbooks, the cost-reduction program and the Executive scorecard.',[['tiers','Tier compliance'],['programs','Cost program'],['cxo','Executive scorecard']]],
 ['5.0-draft.7','7 Dec 2026','Viewers by default, bulk uploads','Everyone starts as a viewer. Bulk uploads workspace with approval flow and evidence. Quiet hours and digests for email.',[['imports','Bulk uploads'],['admin','Admin control center']]]
];
function HLP6newsHtml(){
 return H5sec('What’s new','Release notes for the last four drafts of the Master PRD and prototype. Sample release notes.',`<ul class="hlp6-news">${HLP6_NEWS.map(n=>`<li><div class="hd"><b>${esc(n[0])}</b><span class="muted sm">${esc(n[1])} · ${esc(n[2])}</span></div><p>${esc(n[3])}</p><div class="pacts">${n[4].map(([p,l])=>HLP6go(p,'Open '+l)).join('')}</div></li>`).join('')}</ul>`);
}

/* ============================ Feedback (HLP-014, HLP-015, UX-032) ============================ */
const HLP6_FBT=[['problem','Report a problem'],['suggest','Suggest a change'],['question','Ask a question']];
function HLP6feedbackHtml(){
 const L=D.feedback.slice(0,6);
 return H5sec('Report a problem or suggest a change','Tell the team what went wrong or what would help. In this prototype the note is kept in your browser session only and is not sent anywhere.',
  `<div style="margin-bottom:12px">${btn('Report a problem or suggest a change',{act:'fb-open',kind:'primary',sm:1,icon:'alert'})}</div>`
  +(L.length?`<h4 class="usg-h">Submitted in this session (${D.feedback.length})</h4><ul class="hlp6-fb" aria-label="Submitted feedback">${L.map(f=>`<li><div class="hd"><b>${esc(f.typeLabel)}</b><span class="muted sm">${esc(f.t)} · ${esc(f.by)} · on ${esc(f.screen)}</span></div><p>${esc(f.text)}</p></li>`).join('')}</ul>`:'<p class="sm muted" style="margin:0">Nothing submitted yet.</p>'));
}
function HLP6openFeedback(){
 const cur=(TITLES[S.page]||{l:S.page}).l;
 formDialog({title:'Report a problem or suggest a change',intro:'<p class="sm muted" style="margin:0 0 14px">Prototype only: this is saved in your browser session and recorded in the audit log. Do not enter secrets or personal data.</p>',
  fields:[{id:'type',label:'What is this?',type:'select',options:HLP6_FBT.map(t=>[t[0],t[1]]),val:'problem'},
   {id:'screen',label:'Screen',type:'text',val:cur,hint:'Filled in from the screen you were on. Change it if the note is about another screen.',required:'Name the screen.'},
   {id:'text',label:'What happened, or what would you change?',rows:5,ph:'For example: I could not find who approves a bulk upload.',required:'Write a few words so the team can act on it.'}],
  confirm:'Send feedback',onSubmit:v=>{
   const tl=(HLP6_FBT.find(t=>t[0]===v.type)||[,'Feedback'])[1];
   const f={id:'fb-'+(D.feedback.length+1),type:v.type,typeLabel:tl,screen:v.screen,text:v.text.slice(0,1000),by:uname(S.uid),t:stamp()};
   D.feedback.unshift(f);audit(uname(S.uid),'Submitted feedback',f.id,tl+' on '+f.screen);
   render();toast('Thank you. Your note was saved (sample, nothing was sent).');}});
}

/* ============================ Help screen: wrap, do not rewrite ============================ */
(function(){
 const base=pages.help;
 pages.help=()=>{
  let h=base();
  h=h.replace('Start the demo tour</button></div></div>','Start the demo tour</button>'+btn('Report a problem',{act:'fb-open',icon:'alert'})+'</div></div>');
  const mark='<div class="cols" style="margin-top:22px">',i=h.indexOf(mark);
  const mid=HLP6startHtml();
  h=i>=0?h.slice(0,i)+mid+h.slice(i):h+mid;
  return h+`<div class="cols even" style="margin-top:22px">${HLP6newsHtml()}${HLP6feedbackHtml()}</div>`;
 };
})();

/* ============================ Glossary (GLS-001 to GLS-006) ============================ */
const GLS6_CATS={people:'People and access',rel:'Reliability and recovery',cost:'Cost and savings',gov:'Governance and evidence',tech:'Platform and technology',eng:'Engineering'};
/* term, plain definition, category, screen where it appears, label of that screen use */
const GLS6=[
 ['SLI (service level indicator)','A number that measures how a service is doing, such as the share of requests that succeed or the time a page takes to load.','rel','monitoring'],
 ['SLO (service level objective)','The target your team sets for an SLI, for example 99.9% of requests succeed each month. It is an internal goal.','rel','monitoring'],
 ['SLA (service level agreement)','A promise to a customer about service, often with a penalty if missed. An SLA is usually looser than the SLO behind it.','rel','monitoring'],
 ['Error budget','How much failure the SLO allows. A 99.9% target leaves 0.1% of the month. Spending it fast is a signal to slow down changes.','rel','monitoring'],
 ['RTO (recovery time objective)','The longest a system may be down before it must be back. A Tier 0 system with a one-hour RTO must be restorable within an hour.','rel','tiers'],
 ['RPO (recovery point objective)','How much recent data you can afford to lose, measured in time. An RPO of 15 minutes means backups are never older than 15 minutes.','rel','tiers'],
 ['Runbook','Written steps to handle a known problem, so anyone on call can follow them. OmniOps counts an incident as covered when a runbook or automation matches it.','rel','usage'],
 ['Disaster recovery test','A rehearsal of restoring a system from backup. A test that took longer than the RTO fails the check.','rel','tiers'],
 ['Tier 0','The most critical systems: an outage stops the business or loses money fast. They have the strictest checklist.','rel','tiers'],
 ['Tier 1','Important systems that customers notice quickly. A strong checklist, slightly looser than Tier 0.','rel','tiers'],
 ['Tier 2','Supporting systems where a short outage is tolerable. A basic checklist.','rel','tiers'],
 ['Tier 3','Low-impact or internal systems. A minimal checklist.','rel','tiers'],
 ['Production readiness','Whether a system meets every check for its tier (owner, runbook, monitoring, backups, recovery test). A missing proof counts as not ready.','gov','tiers'],
 ['Incident','A reported disruption, taken from your incident tool such as PagerDuty. OmniOps does not create incidents on its own.','rel','monitoring'],
 ['MTTR (mean time to restore)','The average time from an incident starting to service being back. Lower is better.','rel','monitoring'],
 ['p95 latency','The time within which 95 of every 100 requests finish. It shows what slower users feel, which an average hides.','rel','monitoring'],
 ['Potential savings','An estimate of what you could save per month if approved stale assets were retired. It is not cash saved.','cost','finops'],
 ['Realized savings','Savings confirmed in the billing data after the work was done, and verified by an L5 who does not own it. Only these count toward the target.','cost','programs'],
 ['Commitment coverage','The share of eligible spend covered by discounted commitments such as reserved instances or savings plans. Low coverage can mean overpaying.','cost','finops'],
 ['Amortized cost','A cost view that spreads upfront payments across the months they cover, so a yearly purchase does not spike one month.','cost','finops'],
 ['Blended cost','A cost view that averages the rates of on-demand and discounted use across an account.','cost','finops'],
 ['List price','The public price before any discount. Shown only to compare with what you pay.','cost','finops'],
 ['Budget variance','The gap between spend and budget. Negative means under budget.','cost','finops'],
 ['Cost program','The tracked list of cost-saving work, each item with an owner, a due date and a verification step.','cost','programs'],
 ['Initiative','One piece of cost-saving work in the Cost program, handed to an owner.','cost','programs'],
 ['Stale asset','An asset that looks unused. It is a governance label decided by people. OmniOps never stops or deletes it.','gov','stale'],
 ['Not stale / Protect','A decision that an asset must stay, such as a disaster recovery standby. Only an L5 can unlock it.','gov','stale'],
 ['Evidence','The recorded facts behind a number or decision, with their source and time. Without evidence a value shows as Unknown.','gov','stale'],
 ['Evidence snapshot','The evidence frozen at the moment a request was made, with a check value, so an approver decides on exactly what was shown.','gov','approvals'],
 ['Evidence coverage','How much of the evidence OmniOps expects was actually collected. Low coverage lowers confidence.','gov','inventory'],
 ['Freshness','How recent the data is. Old data is shown as old, not hidden.','gov','integrations'],
 ['Confidence','How sure OmniOps is about a finding, as a percentage, based on how much evidence agrees.','gov','ai-review'],
 ['Unknown','A value OmniOps could not read. It is shown as Unknown, never as zero, and counts as not meeting a standard.','gov','tiers'],
 ['Separation of duties','The person who starts a request can never decide it. Someone else must approve.','gov','approvals'],
 ['Approval Centre','The one inbox for every decision that needs a person, with scope, evidence and expiry.','gov','approvals'],
 ['Audit event','A permanent record of who did what and when, with a correlation ID. Read-only.','gov','security'],
 ['Correlation ID','A short code that ties together every record of one action, so support can follow it end to end.','gov','activity'],
 ['Levels L1 to L5','Each person has one level. L1 views. L2 also requests. L3 starts stale requests. L4 works across business units. L5 approves.','people','admin'],
 ['Named role','An extra permission for one job, such as MCP administrator or auditor. A role never raises your level.','people','admin'],
 ['Tenant','One customer organisation’s separate space in OmniOps. Data never crosses tenants.','people','admin'],
 ['Tenant administrator','Changes tenant settings and gives working roles. Cannot give administrator roles.','people','admin'],
 ['Super administrator','Exactly one per tenant. The only person who gives or removes administrator roles.','people','admin'],
 ['Business unit','A part of the organisation, such as Payments or Data, used to group assets, cost and access.','people','inventory'],
 ['Owner','The person or team accountable for an asset or system. Assets without an owner are a governance gap.','people','inventory'],
 ['Collector','A read-only agent that reads one source such as AWS or GitHub on a schedule.','tech','integrations'],
 ['Discovery','Finding assets. The first run reads everything. Later runs read only what changed since the watermark.','tech','integrations'],
 ['Watermark','A bookmark of how far a source has been read. A failed run does not move it, so nothing is skipped.','tech','agents'],
 ['Reconciliation','A periodic full read that catches missed events and deletions. One missing scan never means deleted.','tech','agents'],
 ['MCP (Model Context Protocol)','A standard way for AI agents to call tools. OmniOps lists approved MCP servers and gives agents only read tools.','tech','mcp'],
 ['BYOC (bring your own collector)','Running a collector inside your own network so credentials and raw data stay with you.','tech','integrations'],
 ['RLS (row-level security)','A database rule that returns only the rows a person is allowed to see, so one tenant never reads another’s data.','tech','about'],
 ['Bulk upload','Updating many assets from an Excel or CSV file. It is checked, previewed, approved by someone else and can be undone.','tech','imports'],
 ['Data type','A kind of record OmniOps keeps, such as an asset or an incident. Administrators can define new ones.','tech','catalog'],
 ['DORA metrics','Four measures of delivery: how often you deploy, how long a change takes, how often changes fail, and how fast you recover.','eng','insights'],
 ['Recommendation','A suggestion from reviewing code or configuration. A person must approve before any pull request.','eng','ai-review'],
 ['Pull request','A proposed code change that people review. OmniOps opens one only after approval and never merges it.','eng','ai-review'],
 ['Agent','An automated worker that reads data and writes findings. Agents cannot approve, stop or delete anything.','eng','agents'],
 ['SAMPLE data','Invented data used throughout this prototype. No figure on screen is real.','tech','about']
];
function GLSmatch(){
 const g=HLP6.gls,ws=g.q.toLowerCase().split(/\s+/).filter(Boolean);
 return GLS6.map((t,i)=>({t,i})).filter(({t})=>(g.cat==='all'||t[2]===g.cat)&&ws.every(w=>(t[0]+' '+t[1]+' '+GLS6_CATS[t[2]]).toLowerCase().includes(w))).sort((a,b)=>a.t[0].localeCompare(b.t[0]));
}
pages.glossary=()=>{
 const g=HLP6.gls,m=GLSmatch();
 const cats=[['all','All']].concat(Object.entries(GLS6_CATS));
 return head({crumb:'Support / Glossary',answer:`${GLS6.length} terms in plain language. Search, or open the screen where a term appears.`,sub:'Every term in OmniOps explained without jargon. Examples use sample data.'})
 +`<section class="panel" style="margin-top:22px"><div class="h5-form" role="search"><label class="vh" for="gls-q">Search the glossary</label><input id="gls-q" type="search" placeholder="Search terms, for example RTO" value="${esc(g.q)}" maxlength="80" autocomplete="off">${g.q||g.cat!=='all'?btn('Clear',{act:'gls-clear',kind:'ghost'}):''}</div>
 <div class="pacts" role="group" aria-label="Filter by topic" style="margin-top:10px">${cats.map(([k,l])=>`<button class="btn sm ${g.cat===k?'primary':'ghost'}" data-act="gls-cat" data-id="${k}" aria-pressed="${g.cat===k}">${esc(l)}</button>`).join('')}</div>
 <p class="sm muted" role="status" aria-live="polite" style="margin:10px 0">${m.length} of ${GLS6.length} ${plural(m.length,'term')} shown.</p>
 ${m.length?`<dl class="gls6">${m.map(({t})=>`<div class="gls6-i"><dt>${esc(t[0])} <span class="muted sm">${esc(GLS6_CATS[t[2]])}</span></dt><dd>${esc(t[1])}<div style="margin-top:6px">${HLP6go(t[3],'Where it appears: '+TITLES[t[3]].l)}</div></dd></div>`).join('')}</dl>`:`<div class="empty"><b>No term matches “${esc(g.q)}”</b>Check the spelling, try one word, or use Clear. You can also ask the help assistant.<div style="margin-top:8px">${HLP6go('help','Open Help')}</div></div>`}</section>`;
};

/* ============================ Why can't I do this? (ACC-042 to ACC-044, UX-033) ============================ */
const ACS6_ROWS=[
 {a:'stale.initiate',l:'Start a stale request',rule:'L3 or above'},
 {a:'stale.protect',l:'Mark an asset Not stale / Protect',rule:'L3 or above'},
 {a:'stale.approve',l:'Approve a stale request',rule:'An L5, or a tenant administrator for a request an L5 started; never your own',ctx:()=>[{c:{initiator:'aisha'}},{c:{initiator:'elena'}}],cond:'Only requests that an L5 started.'},
 {a:'stale.reject',l:'Reject a stale request',rule:'Same as approving',ctx:()=>[{c:{initiator:'aisha'}},{c:{initiator:'elena'}}],cond:'Only requests that an L5 started.'},
 {a:'stale.withdraw',l:'Withdraw a stale request',rule:'Only the person who started it',ctx:()=>[{c:{initiator:S.uid}},{c:{initiator:'someone-else'}}],cond:'Only requests you started yourself.'},
 {a:'stale.unlock',l:'Unlock a protected asset',rule:'An L5'},
 {a:'stale.revoke',l:'Revoke an approval',rule:'An L5'},
 {a:'pr.approve',l:'Approve a pull request',rule:'Repository reviewer under your repository rules; never your own request',ctx:()=>[{a:{requestedBy:'someone-else'},repo:'payments-api'}]},
 {a:'dep.approve',l:'Approve a deployment',rule:'Deployment approver under your CI/CD rule; never your own request',ctx:()=>[{a:{requestedBy:'someone-else'}}]},
 {a:'agent.control',l:'Pause, resume or rerun an agent',rule:'Agent operations administrator'},
 {a:'view.share',l:'Share a saved view',rule:'L3 or above'},
 {a:'rec.request',l:'Request a pull request from a recommendation',rule:'L2 or above'},
 {a:'data.define',l:'Define a data or asset type',rule:'L5'},
 {a:'admin.edit',l:'Edit administration rules and schedules',rule:'Tenant administrator'},
 {a:'tenant.config',l:'Change tenant settings (email delivery)',rule:'Tenant administrator'},
 {a:'roles.grant',l:'Give or remove a role',rule:'Tenant administrator for working roles; super administrator for administrator roles',ctx:()=>[{role:'auditor'},{role:'tenant-admin'}],cond:'Working roles only, not administrator roles.'},
 {a:'mcp.submit',l:'Register an MCP server',rule:'L4 or above, or MCP administrator'},
 {a:'mcp.review',l:'Review an MCP server',rule:'MCP administrator who did not submit it',ctx:()=>[{m:{by:'someone-else'}}]},
 {a:'import.submit',l:'Submit a bulk upload',rule:'L4 or above, or data import administrator'},
 {a:'import.approve',l:'Approve a bulk upload',rule:'An L5 or tenant administrator who did not submit it',ctx:()=>[{i:{by:'someone-else'}}]},
 {a:'program.delegate',l:'Hand out cost-saving work or a compliance gap',rule:'L4 or above, or tenant administrator'},
 {a:'program.confirm',l:'Confirm a verified saving',rule:'An L5 who does not own the initiative',ctx:()=>[{i:{ownerId:'someone-else'}}]}
];
const ACS6_SELF=/^You (started|requested|own|submitted)/;
/* Same can() the buttons use, evaluated for any demo user by switching S.uid for the length of the call. */
function ACS6eval(row,uid){
 const keep=S.uid;S.uid=uid;
 try{
  const rs=(row.ctx?row.ctx():[{}]).map(c=>can(row.a,c));
  const pass=r=>r.ok||ACS6_SELF.test(r.reason);
  if(rs.every(pass))return {s:'yes',reason:''};
  const hit=rs.find(r=>r.ok);
  if(hit)return {s:'cond',reason:row.cond||''};
  return {s:'no',reason:rs[0].reason};
 }finally{S.uid=keep}
}
function ACS6rolesOf(u){
 const own=new Set(u.roles||[]),all=rolesOf(u),out=[];
 all.forEach(r=>out.push({r,implied:!own.has(r)}));
 if(u.repo)out.push({r:'repo-reviewer',implied:false});if(u.deploy)out.push({r:'deploy-approver',implied:false});if(u.agentAdmin)out.push({r:'agent-admin',implied:false});
 return out;
}
pages.access=()=>{
 const u=me(),f=HLP6.acs.f,rows=ACS6_ROWS.map(r=>({r,e:ACS6eval(r,u.id)}));
 const nYes=rows.filter(x=>x.e.s==='yes').length,nCond=rows.filter(x=>x.e.s==='cond').length,nNo=rows.filter(x=>x.e.s==='no').length;
 const shown=rows.filter(x=>f==='all'||(f==='yes'&&x.e.s!=='no')||(f==='no'&&x.e.s==='no'));
 const roles=ACS6rolesOf(u);
 const who=r=>{const a=USERS.map(v=>({v,e:ACS6eval(r,v.id)})).filter(x=>x.e.s!=='no');return a.length?a.map(x=>esc(x.v.name)+(x.e.s==='cond'?' (some cases)':'')).join(', '):'Nobody in this sample'};
 const pill_={yes:pill('good','Allowed'),cond:pill('warn','Sometimes'),no:pill('crit','Not allowed')};
 return head({crumb:'Support / Why can’t I do this?',answer:`${u.name} is ${u.role} and can do ${nYes} of ${ACS6_ROWS.length} actions${nCond?`, ${nCond} only in some cases`:''}.`,sub:'Each row uses the same permission check as the buttons across OmniOps. When something is blocked, the reason below is the one you would be shown.'})
 +`<div class="cols even" style="margin-top:22px">${H5sec('Who you are signed in as (demo)','Your level and named roles decide what you can do. A role never raises your level.',kv([['Person',esc(u.name)+' · '+esc(u.title)],['Level',pill('info',u.role)+` <span class="muted sm">L${RANK[u.role]} of 5</span>`],['Named roles',roles.length?`<ul style="margin:0;padding-left:18px">${roles.map(x=>`<li><b>${esc(ROLE_INFO[x.r]?ROLE_INFO[x.r][0]:x.r)}</b>${x.implied?' <span class="muted sm">(included in a higher role)</span>':''}</li>`).join('')}</ul>`:'None. Everyone starts as a viewer (L1, no roles).']]))
 +H5sec('Try another person','Demo only. Switching changes every row below.',`<p class="sm" style="margin:0 0 10px">Use the person menu at the top right, or pick someone here. In a real tenant your level and roles come from your organisation’s directory and a tenant administrator.</p><div class="seg" role="group" aria-label="Switch demo user" style="flex-wrap:wrap">${USERS.map(v=>`<button data-act="user" data-id="${v.id}" aria-pressed="${v.id===u.id}">${esc(v.name.split(' ')[0])} · ${esc(v.role)}</button>`).join('')}</div><p class="sm muted" style="margin:10px 0 0">Need more access? Ask a tenant administrator. They give roles; only the super administrator gives administrator roles.</p>`)}</div>`
 +`<section class="panel" style="margin-top:22px"><div class="ph" style="flex-wrap:wrap"><div><h3>What you can and cannot do</h3><p class="q">${nYes} allowed, ${nCond} sometimes, ${nNo} not allowed.</p></div><div class="seg" role="group" aria-label="Filter actions">${[['all','All'],['yes','Allowed'],['no','Not allowed']].map(([k,l])=>`<button data-act="acs-f" data-id="${k}" aria-pressed="${f===k}">${l}</button>`).join('')}</div></div>
 ${tbl({label:'Actions and whether you may do them',cols:[{h:'Action'},{h:'Result'},{h:'Reason'},{h:'Rule'},{h:'Who can in this sample'}],rows:shown.map(({r,e})=>({cells:[`<b>${esc(r.l)}</b>`,pill_[e.s],e.s==='yes'?'You meet the rule.':esc(e.reason),esc(r.rule),who(r)]}))})}</section>`;
};

/* ============================ actions ============================ */
const A6={
 'hlp6-guide':t=>{HLP6.guide=t.dataset.id;S._keep=1;render();const b=$(`[data-act="hlp6-guide"][data-id="${t.dataset.id}"]`);b&&b.focus()},
 'fb-open':()=>HLP6openFeedback(),
 'gls-cat':t=>{HLP6.gls.cat=t.dataset.id;S._keep=1;render();const b=$(`[data-act="gls-cat"][data-id="${t.dataset.id}"]`);b&&b.focus()},
 'gls-clear':()=>{HLP6.gls.q='';HLP6.gls.cat='all';S._keep=1;render();const i=$('#gls-q');i&&i.focus()},
 'acs-f':t=>{HLP6.acs.f=t.dataset.id;S._keep=1;render();const b=$(`[data-act="acs-f"][data-id="${t.dataset.id}"]`);b&&b.focus()}
};
document.addEventListener('input',e=>{const t=e.target;if(t&&t.id==='gls-q'){HLP6.gls.q=t.value;S._keep=1;render()}});
ABT_BLURB.glossary='Plain-language meaning of every term used in OmniOps, with the screen where it appears.';
ABT_BLURB.access='Shows what the signed-in person can and cannot do, with the exact reason and who can do it.';
