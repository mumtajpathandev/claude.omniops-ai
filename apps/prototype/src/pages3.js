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
   +`<p class="sm muted" style="margin:12px 0 0">${hasR(me_,'tenant-super-admin')?'You are the super administrator. There is always exactly one; you can hand the role to another person.':'There is always exactly one tenant super administrator. Only they give or remove administrator roles.'}</p>`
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

/* ---------- bulk upload ---------- */
D.imports=[];
const IMPORT_COLS=['Name','Owner','Criticality','Environment'];
const IMPORT_SAMPLE='Name,Owner,Criticality,Environment\npayments-api,Payments platform team,Critical,Production\nsearch-svc,Search team,High,Production\nbilling-cron,Finance engineering,Medium,Staging\nnotification-worker,Platform team,Urgent,Production\n';
function csvRows(t){const out=[];let r=[],c='',q=false;t=t.replace(/^﻿/,'');for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'&&t[i+1]==='"'){c+='"';i++}else if(ch==='"')q=false;else c+=ch}else if(ch==='"')q=true;else if(ch===','){r.push(c);c=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(c);c='';out.push(r);r=[]}else c+=ch}if(c!==''||r.length){r.push(c);out.push(r)}return out.filter(x=>x.some(y=>y.trim()))}
function planImport(text){
  const tb=csvRows(text);if(!tb.length)return {err:'The file is empty. Download the template and fill it in.'};
  const hd=tb[0].map(h=>h.trim()),bad=[];
  hd.forEach(h=>{if(!IMPORT_COLS.some(c=>c.toLowerCase()===h.toLowerCase()))bad.push(`Column “${h}” ${['Type','Cost','Health','BU'].includes(h)?'comes from the source and cannot be changed by an upload':'is not a field you can upload'}.`)});
  if(!hd.some(h=>h.toLowerCase()==='name'))bad.push('The identity column “Name” is missing.');
  if(bad.length)return {err:bad.join(' ')};
  const idx=n=>hd.findIndex(h=>h.toLowerCase()===n.toLowerCase()),seen=new Set(),rows=[];
  tb.slice(1).forEach((cells,i)=>{
    const g=n=>{const k=idx(n);return k<0?'':(cells[k]||'').trim()},key=g('Name'),res={row:i+2,key,action:'unchanged',changes:[],errors:[]};
    if(!key)res.errors.push('Name: The identity value is empty.');else if(seen.has(key))res.errors.push(`Name: “${key}” appears more than once in this file.`);seen.add(key);
    const cur=ASSETS.find(a=>a.name===key);
    [['Owner',a=>a&&a.owner,null],['Criticality',a=>a&&a.crit,['Critical','High','Medium','Low']],['Environment',a=>a&&a.env,['Production','Staging','Development']]].forEach(([f,get,ch])=>{
      let v=g(f);if(v==='')return;
      if(ch){const hit=ch.find(c=>c.toLowerCase()===v.toLowerCase());if(!hit){res.errors.push(`${f}: “${v}” is not one of: ${ch.join(', ')}.`);return}v=hit}
      const before=get(cur)||'';if(v!==before)res.changes.push({f,before,after:v});
    });
    res.action=res.errors.length?'rejected':!cur?'create':res.changes.length?'update':'unchanged';rows.push(res);
  });
  const n={create:0,update:0,unchanged:0,rejected:0};rows.forEach(r=>n[r.action]++);
  return {rows,n};
}
function importDialog(text){
  const t=text==null?IMPORT_SAMPLE:text;const pl=planImport(t);
  dialog('Bulk upload from Excel or CSV',()=>`<p class="sm muted" style="margin:0 0 12px">Upload changes the fields people own (owner, criticality, environment). Fields that come from the source cannot be changed here. Nothing changes until an L5 or a tenant administrator approves the upload. In this prototype, paste CSV text; the product also reads .xlsx files.</p>
   <div class="pacts" style="margin-bottom:10px">${btn('Download template',{act:'import-template',sm:1,icon:'download'})}</div>
   <label class="f" for="imp-t">Rows (first row is the header)<textarea id="imp-t" rows="6" spellcheck="false">${esc(t)}</textarea></label>
   <div id="imp-prev" aria-live="polite">${importPreview(pl)}</div>`,
   [{label:'Cancel'},{label:'Check file',onClick:root=>{const v=$('#imp-t',root).value;closeOverlay();setTimeout(()=>importDialog(v),0);return false}},
    {label:'Submit for approval',kind:'primary',onClick:root=>{const v=$('#imp-t',root).value,p=planImport(v);const g=can('import.submit');
      if(!g.ok){toast(g.reason);return false}
      if(p.err||p.n.create+p.n.update===0){toast(p.err||'There is nothing to change in this file.');return false}
      if(p.n.rejected){toast('Some rows are rejected. Fix them first, or remove them from the file.');return false}
      D.imports.unshift({id:'up-'+(D.imports.length+1),file:'assets-upload.csv',by:S.uid,rows:p.rows,n:p.n,state:'PENDING',at:stamp()});
      audit(uname(S.uid),'Submitted bulk upload','assets-upload.csv',`${p.n.create} to create, ${p.n.update} to update`);render();toast('Submitted. An L5 or a tenant administrator must approve it; nothing has changed yet.')}}]);
}
function importPreview(p){
  if(p.err)return callout('crit',esc(p.err));
  const rej=p.rows.filter(r=>r.action==='rejected');
  return `<div class="ledger" style="margin:8px 0">${[['Create',p.n.create],['Update',p.n.update],['No change',p.n.unchanged],['Rejected',p.n.rejected]].map(([l,v])=>`<div class="stat"><div class="l">${l}</div><div class="v">${v}</div></div>`).join('')}</div>`
   +p.rows.filter(r=>r.action==='update'||r.action==='create').map(r=>`<div class="li"><div><b>${esc(r.key)}</b> ${pill(r.action==='create'?'info':'good',r.action==='create'?'New, manually registered':'Update')}<div class="muted sm">${r.changes.map(c=>`${esc(c.f)}: ${esc(c.before||'empty')} → ${esc(c.after)}`).join('; ')}</div></div></div>`).join('')
   +(rej.length?`<h3 style="margin:12px 0 6px">Rejected rows</h3>`+rej.map(r=>`<div class="li"><div><b>Row ${r.row}${r.key?': '+esc(r.key):''}</b><div class="muted sm">${r.errors.map(esc).join(' ')}</div></div></div>`).join(''):'');
}
function applyImport(i){
  i.rows.forEach(r=>{
    if(r.action==='create'){ASSETS.push({id:r.key,name:r.key,type:'Manually registered',bu:'Unassigned',env:(r.changes.find(c=>c.f==='Environment')||{}).after||'Production',crit:(r.changes.find(c=>c.f==='Criticality')||{}).after||'Medium',health:'unknown',cost:0,fresh:'Not seen in source yet',cov:0,cloud:'—',owner:(r.changes.find(c=>c.f==='Owner')||{}).after||'Unassigned'})}
    if(r.action==='update'){const a=ASSETS.find(x=>x.name===r.key);r.changes.forEach(c=>{if(c.f==='Owner')a.owner=c.after;if(c.f==='Criticality')a.crit=c.after;if(c.f==='Environment')a.env=c.after})}
  });
}
function uploadsPanel(){
  if(!D.imports.length)return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Bulk uploads</h3><p class="q">Change owners, criticality and environment for many assets at once. An L5 or a tenant administrator approves each upload before anything changes.</p></div>${btn('Upload from Excel or CSV',{act:'import-open',sm:1,icon:'file'})}</div></section>`;
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Bulk uploads</h3><p class="q">Nothing changes until an upload is approved by someone other than the person who submitted it.</p></div>${btn('Upload from Excel or CSV',{act:'import-open',sm:1,icon:'file'})}</div>`
   +tbl({label:'Bulk uploads',cols:[{h:'File'},{h:'Submitted by'},{h:'Changes'},{h:'State'},{h:''}],rows:D.imports.map(i=>{const a=can('import.approve',{i});return {cells:[esc(i.file),esc(uname(i.by)),`${i.n.create} new, ${i.n.update} updated`,i.state==='PENDING'?pill('warn','Waiting for approval'):i.state==='APPROVED'?pill('good','Applied'):pill('neutral','Rejected'),i.state==='PENDING'?btn('Approve',{act:'import-do',id:i.id,attrs:'data-op="approve"',sm:1,kind:'primary',dis:!a.ok,why:a.ok?'':a.reason})+' '+btn('Reject',{act:'import-do',id:i.id,attrs:'data-op="reject"',sm:1,dis:!a.ok}):'']}})})+`</section>`;
}
const _inv=pages.inventory;
pages.inventory=()=>_inv()+uploadsPanel();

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
 'import-open':()=>{const p=can('import.submit');if(!p.ok){toast(p.reason);return}importDialog()},
 'import-template':()=>{download('asset-upload-template.csv',IMPORT_COLS.join(',')+'\n');toast('Template downloaded.')},
 'import-do':t=>{const i=D.imports.find(x=>x.id===t.dataset.id),op=t.dataset.op,p=can('import.approve',{i});if(!p.ok){toast(p.reason);return}
   if(op==='approve'){applyImport(i);i.state='APPROVED'}else i.state='REJECTED';audit(uname(S.uid),'Upload '+op,i.file,'');render();toast(op==='approve'?'Applied. The upload changed '+(i.n.create+i.n.update)+' assets and L3 and above are emailed.':'Rejected. Nothing changed.')}
};
