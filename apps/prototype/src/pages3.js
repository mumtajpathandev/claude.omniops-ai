'use strict';
/* ================= MCP repository, roles, email settings, bulk upload (PRD MCP-001..010, ROL-012/013, NTF-004..011, DAT-029..037) ================= */

/* ---------- MCP repository ---------- */
const MCPS=[
 {id:'m1',name:'inventory-reader',origin:'org-built',status:'approved',version:'2.1.0',owner:'Platform team',by:'dara',desc:'Reads the asset inventory for agents and engineers.',transport:'http',addr:'https://mcp.acme.example/inventory',repo:'https://github.com/acme/inventory-mcp',data:['inventory'],auth:'vault:mcp/inventory',tools:[['list_assets','read'],['get_asset','read'],['search_assets','read']]},
 {id:'m2',name:'cost-explorer',origin:'org-built',status:'approved',version:'1.4.2',owner:'FinOps',by:'dara',desc:'Cost by service, team and tag.',transport:'http',addr:'https://mcp.acme.example/cost',repo:'https://github.com/acme/cost-mcp',data:['cost'],auth:'vault:mcp/cost',tools:[['get_costs','read'],['get_forecast','read'],['tag_asset','write']]},
 {id:'m3',name:'github',origin:'third-party',status:'approved',version:'0.9.0',owner:'Engineering',by:'ben',desc:'Repositories, pull requests and code search.',transport:'http',addr:'https://api.githubcopilot.example/mcp',data:['source code'],auth:'vault:mcp/github',tools:[['search_code','read'],['get_pull_request','read'],['create_pull_request','write']]},
 {id:'m4',name:'runbook-search',origin:'org-built',status:'pending-review',version:'0.3.0',owner:'SRE',by:'dara',desc:'Finds runbooks for an incident.',transport:'stdio',addr:'npx runbook-mcp --index prod',repo:'https://github.com/acme/runbook-mcp',data:['runbooks'],tools:[['find_runbook','read']]},
 {id:'m5',name:'terraform-state',origin:'third-party',status:'blocked',version:'0.2.1',owner:'Platform team',by:'ben',desc:'Reads Terraform state.',transport:'stdio',addr:'npx terraform-state-mcp',data:['infrastructure state'],tools:[['read_state','read'],['apply_plan','write']],reason:'Can apply plans. Blocked until a read-only build exists.'}
];
const MCP_STATUS={'approved':['good','Approved'],'pending-review':['warn','In review'],'draft':['neutral','Draft'],'rejected':['crit','Rejected'],'deprecated':['neutral','Deprecated'],'blocked':['crit','Blocked']};
const mcpReviewer=()=>can('mcp.review').ok||hasR(me(),'mcp-dashboard-admin');
const mcpVisible=()=>MCPS.filter(m=>mcpReviewer()||m.status==='approved');
const mcpById=id=>MCPS.find(m=>m.id===id);
const agentTools=m=>m.status==='approved'?m.tools.filter(t=>t[1]==='read'):[];

pages.mcp=()=>{
  const F=S.tab.mcp||'all',vis=mcpVisible();
  const rows=vis.filter(m=>F==='all'||(F==='org'&&m.origin==='org-built')||(F==='third'&&m.origin==='third-party')||(F==='review'&&m.status==='pending-review'));
  const chips=[['all','All'],['org','Built by us'],['third','Third-party'],['review','In review']].map(([k,l])=>`<button class="chip" data-act="mcp-filter" data-id="${k}" aria-pressed="${F===k}">${l}</button>`).join('');
  const reg=can('mcp.submit');
  const appr=vis.filter(m=>m.status==='approved').length,rev=vis.filter(m=>m.status==='pending-review').length;
  return head({crumb:'Platform / MCP repository',answer:`${appr} ${plural(appr,'MCP server is','MCP servers are')} approved for use.`,sub:`The MCP servers your organisation allows, including the ones it built itself. Agents can use only approved servers, and only their read tools. You are viewing as ${esc(me().name)} (${me().role}).${mcpReviewer()?'':' You see approved servers only.'}`,
    actions:btn('Register an MCP',{act:'mcp-register',icon:'plug',kind:'primary',dis:!reg.ok,why:reg.ok?'':reg.reason})})
  +ledger([{l:'Approved',v:appr,n:'Available to people and agents'},{l:'Built by us',v:vis.filter(m=>m.origin==='org-built').length,n:'Your own MCP servers'},{l:'In review',v:rev,n:rev?'Waiting for an MCP administrator':'Nothing waiting'},{l:'Write tools never given to agents',v:vis.reduce((a,m)=>a+m.tools.filter(t=>t[1]==='write').length,0),n:'Listed so people can see them'}])
  +`<section class="panel" style="margin-top:22px"><div class="pacts" style="margin-bottom:12px">${chips}</div>`+dt('mcp',{label:'MCP servers',rows,exportName:'mcp-servers',cols:[
    {k:'name',h:'Name',v:m=>m.name,r:m=>`<b>${esc(m.name)}</b><div class="muted sm">${esc(m.desc)}</div>`},
    {k:'origin',h:'Origin',v:m=>m.origin==='org-built'?'Built by us':'Third-party'},
    {k:'status',h:'Status',v:m=>MCP_STATUS[m.status][1],r:m=>pill(MCP_STATUS[m.status][0],MCP_STATUS[m.status][1])},
    {k:'version',h:'Version',v:m=>m.version},{k:'owner',h:'Owner',v:m=>m.owner},
    {k:'tools',h:'Tools',v:m=>`${m.tools.filter(t=>t[1]==='read').length} read, ${m.tools.filter(t=>t[1]==='write').length} write`},
    {k:'open',h:'',v:()=>'',r:m=>btn('Open',{act:'mcp-open',id:m.id,sm:1})}]})+`</section>`;
};

function mcpBody(id){
  const m=mcpById(id);if(!m)return '';
  const rv=can('mcp.review',{m}),blocked=m.tools.filter(t=>t[1]==='write');
  const acts=[];
  if(m.status==='pending-review'){acts.push(btn('Approve',{act:'mcp-do',id:m.id,attrs:'data-op="approve"',kind:'primary',dis:!rv.ok,why:rv.ok?'':rv.reason}),btn('Reject',{act:'mcp-do',id:m.id,attrs:'data-op="reject"',dis:!rv.ok}))}
  if(m.status==='approved')acts.push(btn('Copy setting',{act:'mcp-config',id:m.id}),btn('Deprecate',{act:'mcp-do',id:m.id,attrs:'data-op="deprecate"',dis:!rv.ok,why:rv.ok?'':rv.reason}));
  if(m.status!=='blocked'&&m.status!=='draft')acts.push(btn('Block',{act:'mcp-do',id:m.id,attrs:'data-op="block"',dis:!rv.ok,why:rv.ok?'':rv.reason}));
  if(m.status==='blocked'||m.status==='deprecated')acts.push(btn('Send back to review',{act:'mcp-do',id:m.id,attrs:'data-op="restore"',dis:!rv.ok,why:rv.ok?'':rv.reason}));
  return `<p class="sm muted" style="margin-top:0">${esc(m.desc)}</p>`
   +kv([['Status',pill(MCP_STATUS[m.status][0],MCP_STATUS[m.status][1])+(m.reason?` <span class="muted sm">${esc(m.reason)}</span>`:'')],['Origin',m.origin==='org-built'?'Built by your organisation':'Third-party'],['Version',esc(m.version)],['Owner',esc(m.owner)],['Submitted by',esc(uname(m.by))],
     ['Connects with',m.transport==='http'?'Remote server: '+esc(m.addr):'Local command: <code>'+esc(m.addr)+'</code>'],...(m.repo?[['Repository',esc(m.repo)]]:[]),['Data it can reach',esc(m.data.join(', '))],['Credential',m.auth?`Vault reference <code>${esc(m.auth)}</code>. The credential itself is never stored here.`:'None']])
   +`<h3 style="margin:18px 0 8px">Tools</h3><div class="list">${m.tools.map(t=>`<div class="li"><div><b>${esc(t[0])}</b></div>${t[1]==='read'?pill('good',m.status==='approved'?'Read. Agents can use it':'Read'):pill('warn','Write. Never given to agents')}</div>`).join('')}</div>`
   +(blocked.length?`<p class="sm muted" style="margin-top:10px">${ico('lock',15)} Write tools can change things, so agents never get them. People can still use them under their own permissions.</p>`:'')
   +(acts.length?`<div class="pacts" style="margin-top:18px">${acts.join('')}</div>`:'');
}

/* ---------- roles ---------- */
function rolesPanel(){
  const me_=me();
  const chips=u=>(u.roles&&u.roles.length?u.roles.map(r=>`<span class="pill neutral" title="${esc(ROLE_INFO[r][1])}">${esc(ROLE_INFO[r][0])}</span>`).join(' '):'<span class="muted sm">None</span>');
  const implied=u=>[...rolesOf(u)].filter(r=>!(u.roles||[]).includes(r));
  const g=can('roles.grant',{role:'auditor'});
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>People and roles</h3><p class="q">Each person has one level and any number of roles. A role opens only its own functions and never raises the level. A tenant administrator includes the MCP and data import roles.</p></div></div>`
   +tbl({label:'People and roles',cols:[{h:'Person'},{h:'Level'},{h:'Roles'},{h:'Also included'},{h:''}],rows:USERS.map(u=>({cells:[`<b>${esc(u.name)}</b><div class="muted sm">${esc(u.title)}</div>`,u.role,chips(u),implied(u).length?`<span class="muted sm">${implied(u).map(r=>esc(ROLE_INFO[r][0])).join(', ')}</span>`:'<span class="muted sm">—</span>',btn('Change roles',{act:'role-edit',id:u.id,sm:1,dis:!g.ok,why:g.ok?'':g.reason})]}))})
   +`<p class="sm muted" style="margin:12px 0 0">Everyone in the organisation's directory is a viewer by default: level L1, no roles, read access. Roles are given on top of that.</p><p class="sm muted" style="margin:8px 0 0">${hasR(me_,'tenant-super-admin')?'You are the super administrator. There is always exactly one; you can hand the role to another person.':'There is always exactly one tenant super administrator. Only they give or remove administrator roles.'}</p>`
   +(hasR(me_,'tenant-super-admin')?`<div class="pacts" style="margin-top:10px">${btn('Hand over super administrator',{act:'role-transfer',sm:1})}</div>`:'')
   +`</section>`;
}
function mailPanel(){
  const t=can('tenant.config'),M=D.mail||(D.mail={provider:'outbox',from:'ops@acme.example',ref:''});
  const P={outbox:'Test outbox (nothing leaves OmniOps)',smtp:'SMTP server',ses:'Cloud email service',webhook:'Webhook relay'};
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Email delivery</h3><p class="q">Email is the default way people are told about things. Approval emails cannot be switched off.</p></div>${btn('Edit',{act:'mail-edit',sm:1,dis:!t.ok,why:t.ok?'':t.reason})}</div>`
   +kv([['Provider',esc(P[M.provider])],['Sender',esc(M.from)],['Credential',M.ref?`Vault reference <code>${esc(M.ref)}</code>`:'None needed']])
   +`<h3 style="margin:18px 0 8px">Who is emailed</h3><div class="list">${[['An asset changes','Everyone at L3 and above in this tenant'],['An approval is needed','The person who started it and every eligible approver'],['An approval is decided','The person who started it and the person who decided'],['Tenant settings or administrators change','All tenant administrators and the super administrator'],['An MCP is submitted or decided','The submitter and the MCP administrators']].map(([a,b])=>`<div class="li"><div><b>${a}</b><div class="muted sm">${b}</div></div></div>`).join('')}</div></section>`;
}

const _admin=pages.admin;
pages.admin=()=>{
  const tab=S.tab.admin||'roles',h=_admin();
  return h+(tab==='roles'?rolesPanel():tab==='notify'?mailPanel():'');
};

/* ---------- bulk upload: wizard, approval flow, evidence ---------- */
D.imports=[];
const IMPORT_COLS=['Name','Owner','Criticality','Environment'];
const IMPORT_SAMPLE='Name,Owner,Criticality,Environment\npayments-api,Payments platform team,Critical,Production\nsearch-svc,Search team,High,Production\nbilling-cron,Finance engineering,Medium,Staging\nnotification-worker,Platform team,Urgent,Production\n';
const IMP_STATE={PENDING:['warn','Waiting for approval'],APPROVED:['good','Applied'],REJECTED:['neutral','Rejected'],UNDONE:['neutral','Undone'],REFUSED:['crit','Refused at submission']};
const IMP={step:1,text:null,fileName:'assets-upload.csv',mode:'stop',allow:true};
function csvRows(t){const out=[];let r=[],c='',q=false;t=t.replace(/^﻿/,'');for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'&&t[i+1]==='"'){c+='"';i++}else if(ch==='"')q=false;else c+=ch}else if(ch==='"')q=true;else if(ch===','){r.push(c);c=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(c);c='';out.push(r);r=[]}else c+=ch}if(c!==''||r.length){r.push(c);out.push(r)}return out.filter(x=>x.some(y=>y.trim()))}
function planImport(text,o){
  o=o||{mode:'stop',allow:true};
  const tb=csvRows(text);if(!tb.length)return {err:'The file is empty. Download the template and fill it in.'};
  const hd=tb[0].map(h=>h.trim()),bad=[];
  hd.forEach(h=>{if(!IMPORT_COLS.some(c=>c.toLowerCase()===h.toLowerCase()))bad.push(`Column “${h}” ${['Type','Cost','Health','BU'].includes(h)?'comes from the source and cannot be changed by an upload':'is not a field you can upload'}.`)});
  if(!hd.some(h=>h.toLowerCase()==='name'))bad.push('The identity column “Name” is missing.');
  if(bad.length)return {err:bad.join(' ')};
  const idx=n=>hd.findIndex(h=>h.toLowerCase()===n.toLowerCase()),seen=new Set(),rows=[];
  tb.slice(1).forEach((cells,i)=>{
    const g=n=>{const k=idx(n);return k<0?'':(cells[k]||'').trim()},key=g('Name'),res={row:i+2,key,action:'unchanged',changes:[],errors:[],cells};
    if(!key)res.errors.push('Name: The identity value is empty.');else if(seen.has(key))res.errors.push(`Name: “${key}” appears more than once in this file.`);seen.add(key);
    const cur=ASSETS.find(a=>a.name===key);
    if(key&&!cur&&!o.allow)res.errors.push(`Name: “${key}” does not exist and creating new assets is turned off.`);
    [['Owner',a=>a&&a.owner,null],['Criticality',a=>a&&a.crit,['Critical','High','Medium','Low']],['Environment',a=>a&&a.env,['Production','Staging','Development']]].forEach(([f,get,ch])=>{
      let v=g(f);if(v==='')return;
      if(v==='[clear]'){if(f==='Owner')res.errors.push('Owner: A required field cannot be cleared.');return}
      if(ch){const hit=ch.find(c=>c.toLowerCase()===v.toLowerCase());if(!hit){res.errors.push(`${f}: “${v}” is not one of: ${ch.join(', ')}.`);return}v=hit}
      const before=get(cur)||'';if(v!==before)res.changes.push({f,before,after:v});
    });
    res.action=res.errors.length?'rejected':!cur?'create':res.changes.length?'update':'unchanged';if(res.action==='rejected')res.changes=[];rows.push(res);
  });
  const n={create:0,update:0,unchanged:0,rejected:0};rows.forEach(r=>n[r.action]++);
  return {rows,n,head:tb[0],canApply:o.mode==='valid'||n.rejected===0};
}
const rejectFile=(p)=>csv([[...p.head,'Reason'],...p.rows.filter(r=>r.action==='rejected').map(r=>[...r.cells,r.errors.join(' ')])]);
function importPreview(p){
  if(p.err)return callout('crit',esc(p.err));
  const rej=p.rows.filter(r=>r.action==='rejected');
  return `<div class="ledger" style="margin:8px 0">${[['Create',p.n.create],['Update',p.n.update],['No change',p.n.unchanged],['Rejected',p.n.rejected]].map(([l,v])=>`<div class="stat"><div class="l">${l}</div><div class="v">${v}</div></div>`).join('')}</div>`
   +p.rows.filter(r=>r.action==='update'||r.action==='create').map(r=>`<div class="li"><div><b>${esc(r.key)}</b> ${pill(r.action==='create'?'info':'good',r.action==='create'?'New, manually registered':'Update')}<div class="muted sm">${r.changes.map(c=>`${esc(c.f)}: ${esc(c.before||'empty')} → ${esc(c.after)}`).join('; ')}</div></div></div>`).join('')
   +(rej.length?`<h3 style="margin:12px 0 6px">Rejected rows</h3>`+rej.map(r=>`<div class="li"><div><b>Row ${r.row}${r.key?': '+esc(r.key):''}</b><div class="muted sm">${r.errors.map(esc).join(' ')}</div></div></div>`).join('')+`<div class="pacts" style="margin-top:8px">${btn('Download the rejected rows',{act:'import-reject-file',sm:1,icon:'download'})}</div>`:'');
}
const flow=(cur,labels)=>`<ol class="flow" aria-label="Progress">${labels.map((l,i)=>`<li ${i===cur?'aria-current="step"':''} class="${i<cur?'done':i===cur?'now':''}"><span>${i<cur?'✓':i+1}</span>${esc(l)}</li>`).join('')}</ol>`;
function importWizard(){
  const o={mode:IMP.mode,allow:IMP.allow};
  if(IMP.step===1){
    dialog('Bulk upload: choose the file',()=>flow(0,['Choose file','Check preview','Submit for approval'])+`<p class="sm muted" style="margin:0 0 12px">You can change owner, criticality and environment for many assets at once. Fields that come from the source cannot be changed here. <b>Nothing changes until an L5 or a tenant administrator, who is not you, approves it.</b></p>
     <div class="pacts" style="margin-bottom:10px">${btn('Download template',{act:'import-template',sm:1,icon:'download'})}</div>
     <label class="f" for="imp-f">Choose a CSV file<small>The product also reads Excel (.xlsx) files. This prototype reads CSV and pasted text.</small><input type="file" id="imp-f" accept=".csv,.txt,text/csv"></label>
     <label class="f" for="imp-t">Or paste rows (first row is the header)<textarea id="imp-t" rows="6" spellcheck="false">${esc(IMP.text==null?IMPORT_SAMPLE:IMP.text)}</textarea></label>`,
     [{label:'Cancel'},{label:'Check file',kind:'primary',onClick:root=>{const v=$('#imp-t',root).value;if(!v.trim()){toast('Choose a file or paste some rows first.');return false}IMP.text=v;IMP.step=2;closeOverlay();setTimeout(importWizard,0);return false}}]);
    setTimeout(()=>{const f=$('#imp-f');if(f)f.onchange=()=>{const file=f.files[0];if(!file)return;IMP.fileName=file.name;const r=new FileReader();r.onload=()=>{$('#imp-t').value=String(r.result)};r.readAsText(file)}},0);
    return;
  }
  const pl=planImport(IMP.text,o);
  dialog('Bulk upload: check the preview',()=>flow(1,['Choose file','Check preview','Submit for approval'])
    +`<fieldset class="f" style="border:0;padding:0;margin:0 0 8px"><legend class="sm"><b>If some rows are rejected</b></legend>
      <label class="chk"><input type="radio" name="imp-m" value="stop" ${IMP.mode==='stop'?'checked':''}><span>Stop: submit nothing until every row is valid (recommended)</span></label>
      <label class="chk"><input type="radio" name="imp-m" value="valid" ${IMP.mode==='valid'?'checked':''}><span>Apply only the valid rows and report the rest</span></label>
      <label class="chk"><input type="checkbox" id="imp-c" ${IMP.allow?'checked':''}><span>Allow new assets to be created from rows that do not match an existing asset</span></label></fieldset>
     <div id="imp-prev" aria-live="polite">${importPreview(pl)}</div>`,
    [{label:'Back',onClick:()=>{closeOverlay();IMP.step=1;setTimeout(importWizard,0);return false}},
     {label:'Update preview',onClick:root=>{IMP.mode=($('input[name=imp-m]:checked',root)||{value:'stop'}).value;IMP.allow=$('#imp-c',root).checked;closeOverlay();setTimeout(importWizard,0);return false}},
     {label:'Submit for approval',kind:'primary',onClick:root=>{
       IMP.mode=($('input[name=imp-m]:checked',root)||{value:'stop'}).value;IMP.allow=$('#imp-c',root).checked;
       const g=can('import.submit');if(!g.ok){toast(g.reason);return false}
       submitImport();return true}}]);
}
const sha=async t=>{try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){let h=5381;for(const c of t)h=(h*33^c.charCodeAt(0))>>>0;return 'check-'+h.toString(16)}};
async function submitImport(){
  const o={mode:IMP.mode,allow:IMP.allow},text=IMP.text,pl=planImport(text,o),hash=await sha(text);
  const log=[{at:stamp(),level:'info',step:'received',msg:`${IMP.fileName}, ${text.length} characters, ${pl.rows?pl.rows.length:0} data rows, by ${uname(S.uid)}.`},
    {at:stamp(),level:'info',step:'options',msg:`${o.mode==='valid'?'Apply the valid rows':'Stop if any row is rejected'}; creating new assets ${o.allow?'allowed':'turned off'}.`}];
  const rec={id:'up-'+(D.imports.length+1),file:IMP.fileName,by:S.uid,text,hash,log,mode:o.mode,allow:o.allow,at:stamp(),rows:pl.rows||[],n:pl.n||{create:0,update:0,unchanged:0,rejected:0},head:pl.head,state:'PENDING'};
  const refuse=m=>{log.push({at:stamp(),level:'error',step:'refused',msg:m});rec.state='REFUSED';rec.reason=m;D.imports.unshift(rec);audit(uname(S.uid),'Refused bulk upload',rec.file,m);toast(m);S.page='imports';render()};
  if(pl.err)return refuse(pl.err);
  log.push({at:stamp(),level:pl.n.rejected?'warning':'info',step:'validated',msg:`${pl.n.create} to create, ${pl.n.update} to update, ${pl.n.unchanged} unchanged, ${pl.n.rejected} rejected.`});
  if(!pl.canApply)return refuse(`${pl.n.rejected} row(s) were rejected. Fix them, or choose to apply only the valid rows.`);
  if(pl.n.create+pl.n.update===0)return refuse('Every row already matches. Nothing to submit.');
  log.push({at:stamp(),level:'info',step:'submitted',msg:'Waiting for an L5 or tenant administrator other than the submitter to review the preview.'});
  D.imports.unshift(rec);IMP.step=1;IMP.text=null;
  audit(uname(S.uid),'Submitted bulk upload',rec.file,`${pl.n.create} to create, ${pl.n.update} to update`);
  S.page='imports';render();toast('Submitted. Nothing has changed yet: an L5 or a tenant administrator must approve it. Approvers are emailed.');
}
function applyImport(i){
  i.undo=[];
  i.rows.forEach(r=>{
    if(r.action==='create'){const a={id:r.key,name:r.key,type:'Manually registered',bu:'Unassigned',env:(r.changes.find(c=>c.f==='Environment')||{}).after||'Production',crit:(r.changes.find(c=>c.f==='Criticality')||{}).after||'Medium',health:'unknown',cost:0,fresh:'Not seen in source yet',cov:0,cloud:'—',owner:(r.changes.find(c=>c.f==='Owner')||{}).after||'Unassigned'};ASSETS.push(a);i.undo.push({key:r.key,created:true,after:{owner:a.owner,crit:a.crit,env:a.env}})}
    if(r.action==='update'){const a=ASSETS.find(x=>x.name===r.key),before={owner:a.owner,crit:a.crit,env:a.env};r.changes.forEach(c=>{if(c.f==='Owner')a.owner=c.after;if(c.f==='Criticality')a.crit=c.after;if(c.f==='Environment')a.env=c.after});i.undo.push({key:r.key,before,after:{owner:a.owner,crit:a.crit,env:a.env}})}
  });
}
function undoImport(i){
  const skipped=[];
  i.undo.forEach(u=>{const k=ASSETS.findIndex(x=>x.name===u.key),a=ASSETS[k];if(!a||a.owner!==u.after.owner||a.crit!==u.after.crit||a.env!==u.after.env){skipped.push(u.key);return}
    if(u.created)ASSETS.splice(k,1);else{a.owner=u.before.owner;a.crit=u.before.crit;a.env=u.before.env}});
  return skipped;
}
const impLog=(i,level,step,msg)=>i.log.push({at:stamp(),level,step,msg});
function importFlowStep(i){return i.state==='PENDING'?2:i.state==='REFUSED'?0:3}
function importBody(id){
  const i=D.imports.find(x=>x.id===id),a=can('import.approve',{i}),pend=i.state==='PENDING';
  const lv={info:'ok',warning:'warn',error:'bad'};
  return flow(importFlowStep(i),['Submitted','Review preview','Decision','Applied or undone']).replace(/aria-current="step"/,'aria-current="step"')
   +(pend?callout('warn',`<b>Waiting for approval.</b> Nothing has changed yet. ${a.ok?'You can approve or reject it.':esc(a.reason)}`):i.state==='APPROVED'?callout('good','<b>Applied.</b> L3 and above were emailed. You can undo it while the assets are unchanged.'):i.state==='REFUSED'?callout('crit',`<b>Refused.</b> ${esc(i.reason)} Nothing was submitted, and this record is kept as evidence.`):callout('plain',`<b>${IMP_STATE[i.state][1]}.</b>${i.reason?' '+esc(i.reason):''}${i.skipped&&i.skipped.length?' Skipped because they changed again: '+esc(i.skipped.join(', '))+'.':''}`))
   +`<div class="pacts" style="margin:12px 0">${pend?btn('Approve and apply',{act:'import-do',id:i.id,attrs:'data-op="approve"',kind:'primary',dis:!a.ok,why:a.ok?'':a.reason})+btn('Reject',{act:'import-do',id:i.id,attrs:'data-op="reject"',dis:!a.ok,why:a.ok?'':a.reason}):''}${i.state==='APPROVED'?btn('Undo this upload',{act:'import-do',id:i.id,attrs:'data-op="undo"',dis:!a.ok&&!can('import.approve').ok,why:can('import.approve').ok?'':'Undo needs an L5 or a tenant administrator.'}):''}</div>`
   +kv([['File',esc(i.file)],['Submitted by',esc(uname(i.by))+' · '+esc(i.at)],['Decided by',i.decided?esc(i.decided):'Not yet'],['If rows are rejected',i.mode==='valid'?'Apply the valid rows':'Stop'],['New assets',i.allow?'Allowed':'Turned off']])
   +`<h3 style="margin:18px 0 6px">Preview that was reviewed</h3>`+importPreview({rows:i.rows,n:i.n})
   +`<h3 style="margin:18px 0 6px">Evidence</h3><p class="sm muted" style="margin:0 0 8px">Every input and every step of this run is kept: the file exactly as received, its check value, the preview, the log and the audit events.</p>`
   +kv([['Check value (SHA-256)',`<code style="word-break:break-all">${esc(i.hash)}</code>`],['Original file',btn('Download '+i.file,{act:'import-file',id:i.id,sm:1,icon:'download'})],['Rejected rows',i.n.rejected?btn('Download rejected rows',{act:'import-reject-file',id:i.id,sm:1,icon:'download'}):'None']])
   +`<h3 style="margin:14px 0 6px">Run log</h3><div class="timeline">${i.log.map(l=>`<div class="tl ${lv[l.level]||''}"><div class="t">${esc(l.at)}</div><div class="d"></div><div><b>${esc(l.step)}</b><div class="muted sm">${esc(l.msg)}</div></div></div>`).join('')}</div>`
   +`<div class="pacts" style="margin-top:10px">${btn('Download evidence bundle',{act:'import-evidence',id:i.id,sm:1,icon:'download'})}</div>`;
}
pages.imports=()=>{
  const waiting=D.imports.filter(i=>i.state==='PENDING'),me_=me(),sub=can('import.submit');
  const mine=waiting.filter(i=>can('import.approve',{i}).ok);
  return head({crumb:'Governance / Bulk uploads',answer:waiting.length?`${waiting.length} bulk upload${waiting.length>1?'s':''} ${waiting.length>1?'are':'is'} waiting for approval${mine.length?`, ${mine.length} for you to decide`:''}.`:'No bulk uploads are waiting.',sub:'Change owner, criticality and environment for many assets at once. Every upload is checked, previewed, approved by someone other than the submitter, and kept as evidence.',
    actions:btn('New bulk upload',{act:'import-open',kind:'primary',icon:'file',dis:!sub.ok,why:sub.ok?'':sub.reason})})
   +`<section class="panel"><h3>How it works</h3>${flow(-1,['Download the template and fill it in','Upload and check the preview','Submit for approval','An L5 or tenant administrator approves','Applied, with undo'])}<p class="sm muted" style="margin:6px 0 0">Only L4, L5 and data import administrators can submit. Only fields people own can be changed. Everyone at L3 and above is emailed when an upload is applied.</p></section>`
   +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Uploads</h3><p class="q">Select an upload to see the preview, the decision and the evidence.</p></div></div>`
   +(D.imports.length?tbl({label:'Bulk uploads',cols:[{h:'File'},{h:'Submitted by'},{h:'When'},{h:'Changes'},{h:'State'},{h:''}],rows:D.imports.map(i=>({cells:[esc(i.file),esc(uname(i.by)),esc(i.at),`${i.n.create} new, ${i.n.update} updated${i.n.rejected?', '+i.n.rejected+' rejected':''}`,pill(...IMP_STATE[i.state]),btn(i.state==='PENDING'?'Review':'Open',{act:'import-open-one',id:i.id,sm:1,kind:i.state==='PENDING'&&can('import.approve',{i}).ok?'primary':''})]}))}):`<p class="muted sm" style="margin:8px 0 0">No uploads yet. ${sub.ok?'Choose “New bulk upload” to start.':esc(sub.reason)}</p>`)+`</section>`;
};

/* ---------- actions ---------- */
const A3={
 'mcp-filter':t=>{S.tab.mcp=t.dataset.id;render()},
 'mcp-open':t=>drawer('MCP server: '+mcpById(t.dataset.id).name,()=>mcpBody(t.dataset.id)),
 'mcp-config':t=>{const m=mcpById(t.dataset.id);const cfg={mcpServers:{[m.name]:m.transport==='http'?Object.assign({type:'http',url:m.addr},m.auth?{headers:{Authorization:'Bearer ${'+m.auth+'}'}}:{}):Object.assign({command:m.addr.split(' ')[0],args:m.addr.split(' ').slice(1)},m.auth?{env:{MCP_CREDENTIAL:'${'+m.auth+'}'}}:{})}};
   dialog('Setting for '+m.name,()=>`<p class="sm muted" style="margin:0 0 10px">Paste this into your MCP client. It holds a vault placeholder, never the credential.</p><pre class="code" style="white-space:pre-wrap;overflow:auto">${esc(JSON.stringify(cfg,null,2))}</pre>`,[{label:'Close',kind:'primary'}])},
 'mcp-do':t=>{const m=mcpById(t.dataset.id),op=t.dataset.op;
   const need=op==='approve'||op==='reject'?can('mcp.review',{m}):can('mcp.review');if(!need.ok){toast(need.reason);return}
   const done=(st,reason)=>{m.status=st;if(reason)m.reason=reason;audit(uname(S.uid),'MCP '+op,m.name,reason||'');closeOverlay();render();toast('Done. '+m.name+' is now '+MCP_STATUS[st][1].toLowerCase()+'.')};
   if(op==='approve'){done('approved');return}
   if(op==='deprecate'){done('deprecated');return}
   if(op==='restore'){m.by=S.uid;done('pending-review');return}
   formDialog({title:(op==='reject'?'Reject ':'Block ')+m.name,intro:`<p class="sm muted" style="margin:0 0 14px">${op==='block'?'Agents lose access at once.':'The submitter sees your reason.'}</p>`,fields:[{id:'r',label:'Reason',type:'textarea',required:'Say why.'}],confirm:op==='reject'?'Reject':'Block',kind:'danger',onSubmit:v=>{done(op==='reject'?'rejected':'blocked',v.r)}})},
 'mcp-register':()=>{const p=can('mcp.submit');if(!p.ok){toast(p.reason);return}
   formDialog({title:'Register an MCP server',intro:`<p class="sm muted" style="margin:0 0 14px">It goes to an MCP administrator for review. Credentials are kept in the vault: enter only a reference such as <code>vault:mcp/name</code>.</p>`,fields:[
     {id:'n',label:'Name',type:'text',ph:'cost-explorer',required:'Enter a name.'},{id:'o',label:'Origin',type:'select',options:[['org-built','Built by our organisation'],['third-party','Third-party']]},
     {id:'a',label:'Address or command',hint:'An https address, or the command that starts a local server',type:'text',required:'Enter an address or command.'},{id:'v',label:'Version',type:'text',val:'1.0.0'},{id:'w',label:'Owner',type:'text',required:'Every MCP needs an owner.'},
     {id:'t',label:'Tools',hint:'One per line: name: read or name: write',type:'textarea',ph:'get_costs: read\ntag_asset: write',rows:3,required:'List at least one tool.'},{id:'c',label:'Credential reference (optional)',type:'text',ph:'vault:mcp/name'}],confirm:'Submit for review',
     onSubmit:v=>{
       if(!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(v.n)){toast('Name must be lowercase letters, digits or dashes, for example cost-explorer.');return false}
       if(MCPS.some(m=>m.name===v.n)){toast('An MCP named '+v.n+' is already registered.');return false}
       if(v.c&&!/^vault:\S+$/.test(v.c)){toast('The credential must be a vault reference like vault:mcp/name. Never paste a secret.');return false}
       const http=/^https:\/\//.test(v.a);if(/^http:\/\//.test(v.a)){toast('A remote MCP needs an https address.');return false}
       const tools=[];for(const l of v.t.split('\n').map(x=>x.trim()).filter(Boolean)){const m=l.match(/^(.+?)\s*:\s*(read|write)$/i);if(!m){toast('Each tool must look like “name: read” or “name: write”.');return false}tools.push([m[1].trim(),m[2].toLowerCase()])}
       MCPS.unshift({id:'m'+(MCPS.length+1),name:v.n,origin:v.o,status:'pending-review',version:v.v||'1.0.0',owner:v.w,by:S.uid,desc:'Registered in this prototype.',transport:http?'http':'stdio',addr:v.a,data:[],auth:v.c||'',tools});
       audit(uname(S.uid),'MCP submit',v.n,v.o);render();toast('Submitted for review. Agents cannot use it until it is approved.')}})},
 'role-edit':t=>{const u=U(t.dataset.id);
   formDialog({title:'Roles for '+u.name,intro:`<p class="sm muted" style="margin:0 0 14px">${esc(u.name)} is ${u.role}. Roles never change the level. Current roles: ${(u.roles||[]).map(r=>ROLE_INFO[r][0]).join(', ')||'none'}.</p>`,fields:[
     {id:'a',label:'Action',type:'select',options:[['give','Give a role'],['remove','Remove a role']]},{id:'r',label:'Role',type:'select',options:Object.keys(ROLE_INFO).filter(r=>r!=='tenant-super-admin').map(r=>[r,ROLE_INFO[r][0]])}],confirm:'Save',
     onSubmit:v=>{const g=can('roles.grant',{role:v.r});if(!g.ok){toast(g.reason);return false}
       u.roles=u.roles||[];if(v.a==='give'){if(!u.roles.includes(v.r))u.roles.push(v.r)}else{if(!u.roles.includes(v.r)){toast(u.name+' does not hold that role directly.');return false}u.roles=u.roles.filter(x=>x!==v.r)}
       audit(uname(S.uid),v.a==='give'?'Gave role':'Removed role',u.name,ROLE_INFO[v.r][0]);render();toast('Saved. The tenant administrators are emailed about this change.')}})},
 'role-transfer':()=>{
   formDialog({title:'Hand over super administrator',intro:`<p class="sm muted" style="margin:0 0 14px">There is always exactly one. You become an ordinary tenant administrator in the same step.</p>`,fields:[{id:'u',label:'New super administrator',type:'select',options:USERS.filter(u=>u.id!==S.uid).map(u=>[u.id,u.name])}],confirm:'Hand over',kind:'danger',
     onSubmit:v=>{const me_=me(),to=U(v.u);me_.roles=(me_.roles||[]).filter(r=>r!=='tenant-super-admin');if(!me_.roles.includes('tenant-admin'))me_.roles.push('tenant-admin');to.roles=(to.roles||[]).filter(r=>r!=='tenant-admin');to.roles.push('tenant-super-admin');audit(uname(S.uid),'Transferred super administrator',to.name,'');render();toast(to.name+' is now the super administrator.')}})},
 'mail-edit':()=>{const p=can('tenant.config');if(!p.ok){toast(p.reason);return}const M=D.mail||(D.mail={provider:'outbox',from:'ops@acme.example',ref:''});
   formDialog({title:'Email delivery',intro:`<p class="sm muted" style="margin:0 0 14px">Keep the credential in the vault and enter only its reference.</p>`,fields:[{id:'p',label:'Provider',type:'select',val:M.provider,options:[['outbox','Test outbox'],['smtp','SMTP server'],['ses','Cloud email service'],['webhook','Webhook relay']]},{id:'f',label:'Sender address',type:'text',val:M.from,required:'Enter a sender address.'},{id:'r',label:'Credential reference',type:'text',val:M.ref,ph:'vault:mail/acme'}],confirm:'Save',
     onSubmit:v=>{if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.f)){toast('The sender must be an email address.');return false}if(v.r&&!/^vault:\S+$/.test(v.r)){toast('Enter a vault reference like vault:mail/acme, never a password.');return false}
       D.mail={provider:v.p,from:v.f,ref:v.r};audit(uname(S.uid),'Changed email delivery','Notifications',v.p+' from '+v.f);render();toast('Saved. All tenant administrators are emailed about this change.')}})},
 'import-open':()=>{const p=can('import.submit');if(!p.ok){toast(p.reason);return}IMP.step=1;importWizard()},
 'import-template':()=>{download('asset-upload-template.csv',IMPORT_COLS.join(',')+'\n');toast('Template downloaded.')},
 'import-open-one':t=>drawer('Bulk upload: '+D.imports.find(x=>x.id===t.dataset.id).file,()=>importBody(t.dataset.id)),
 'import-file':t=>{const i=D.imports.find(x=>x.id===t.dataset.id);download(i.file,i.text,'text/csv')},
 'import-reject-file':t=>{const i=t.dataset.id?D.imports.find(x=>x.id===t.dataset.id):null,p=i?{head:i.head,rows:i.rows}:planImport(IMP.text,{mode:IMP.mode,allow:IMP.allow});download('rejected-rows.csv',rejectFile(p))},
 'import-evidence':t=>{const i=D.imports.find(x=>x.id===t.dataset.id);download(i.id+'-evidence.csv',csv([['Field','Value'],['Upload',i.id],['File',i.file],['SHA-256',i.hash],['Submitted by',uname(i.by)],['State',i.state],['Decided by',i.decided||''],['Reason',i.reason||''],...i.log.map(l=>['Log '+l.at+' '+l.level+' '+l.step,l.msg]),...i.rows.map(r=>['Row '+r.row+' '+r.key,r.action+(r.changes.length?': '+r.changes.map(c=>c.f+' '+c.before+' -> '+c.after).join('; '):'')+(r.errors.length?' '+r.errors.join(' '):'')]),['Original file','--- begin ---'],...csvRows(i.text).map((r,k)=>['Line '+(k+1),r.join(',')])]));toast('Evidence bundle downloaded.')},
 'import-do':t=>{const i=D.imports.find(x=>x.id===t.dataset.id),op=t.dataset.op,p=can('import.approve',{i});if(!p.ok){toast(p.reason);return}
   if(op==='approve'){
     const fresh=planImport(i.text,{mode:i.mode,allow:i.allow});
     if(JSON.stringify(fresh.rows.map(r=>[r.key,r.action,r.changes]))!==JSON.stringify(i.rows.map(r=>[r.key,r.action,r.changes]))){i.rows=fresh.rows;i.n=fresh.n;impLog(i,'warning','preview-rebuilt','The assets changed after submission, so the preview was rebuilt. Review it and approve again.');closeOverlay();render();toast('The assets changed since this was submitted. The preview was rebuilt; review it and approve again.');return}
     applyImport(i);i.state='APPROVED';i.decided=uname(S.uid)+' · '+stamp();impLog(i,'info','approved',uname(S.uid)+' approved the previewed upload.');impLog(i,'info','applied',i.undo.length+' asset(s) changed; before and after values kept for undo.');
     audit(uname(S.uid),'Upload approved',i.file,'');closeOverlay();render();toast('Applied. '+i.undo.length+' assets changed. The submitter and everyone at L3 and above are emailed.');return}
   if(op==='undo'){const sk=undoImport(i);i.state='UNDONE';i.skipped=sk;i.decided=uname(S.uid)+' · '+stamp();impLog(i,sk.length?'warning':'info','undone',uname(S.uid)+' undid the upload: '+(i.undo.length-sk.length)+' restored, '+sk.length+' skipped because they changed again.');audit(uname(S.uid),'Upload undone',i.file,'');closeOverlay();render();toast('Undone.'+(sk.length?' '+sk.length+' asset(s) changed again and were left alone.':''));return}
   formDialog({title:'Reject this upload',intro:'<p class="sm muted" style="margin:0 0 14px">Nothing changes. The submitter sees your reason.</p>',fields:[{id:'r',label:'Reason',type:'textarea',required:'Say why.'}],confirm:'Reject',kind:'danger',onSubmit:v=>{i.state='REJECTED';i.reason=v.r;i.decided=uname(S.uid)+' · '+stamp();impLog(i,'warning','rejected',uname(S.uid)+' rejected the upload: '+v.r);audit(uname(S.uid),'Upload rejected',i.file,v.r);closeOverlay();render();toast('Rejected. Nothing changed.')}})}
};
