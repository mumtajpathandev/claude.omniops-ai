'use strict';
/* Identity and directory (IDN-001..IDN-014 in docs/prd/_fragment-identity.md; setup steps in docs/identity.md).
   Per-tenant single sign-on, directory sync and SCIM, as the Admin Control Center tab "Identity and directory".
   Every provider, group, person, token and run here is invented SAMPLE data: nothing connects to a real identity provider.
   Rules mirror the server (apps/api/src/identity/settings.ts): vault references only, secrets refused, tenant-admin only. Names are prefixed ID11. */

const ID11_KINDS={none:'Off',oidc:'OpenID Connect (OIDC)','saml-metadata-later':'SAML (stored for later)'};
const ID11_DIRS={none:'None',scim:'SCIM (the provider pushes changes)','microsoft-graph':'Microsoft Entra ID (Graph)','google-workspace':'Google Workspace',okta:'Okta'};
const ID11_LEVELS=['L1','L2','L3','L4','L5'];
const ID11_REDIRECT='https://app.sample.example/auth/callback';
const ID11={
  s:{provider:'oidc',issuer:'https://login.sample-idp.example/acme/v2.0',clientId:'omniops-acme-sample',secretRef:'vault:identity/acme',domains:['acme.example'],
     dir:{kind:'okta',url:'https://acme.okta.example',ref:'vault:identity/okta',interval:60}},
  map:[{group:'platform-engineering',level:'L3',role:''},{group:'sre-leads',level:'L4',role:'agent-admin'},{group:'security-audit',level:'',role:'auditor'},{group:'omniops-owners',level:'L5',role:'mcp-dashboard-admin'}],
  runs:[{at:'Dec 3, 06:00',status:'succeeded',read:148,added:0,changed:0,left:0,watermark:'Dec 3, 05:00'},{at:'Dec 3, 05:00',status:'succeeded',read:148,added:2,changed:3,left:1,watermark:'Dec 3, 04:00'}],
  leavers:[{name:'Tom Reyes',when:'Dec 3, 05:00',roles:'agent-admin',how:'Missing from the directory'}],
  scim:{has:false,at:null},n:0
};

/* ---------- pure rules: mirror apps/api/src/identity/settings.ts ---------- */
const id11Ref=v=>/^vault:[A-Za-z0-9][A-Za-z0-9_./-]*$/.test(v);
const id11Https=v=>{try{const u=new URL(v);const h=u.hostname.toLowerCase();return u.protocol==='https:'&&!u.username&&h.includes('.')&&!/^[0-9.]+$/.test(h)&&!/(^|\.)(localhost|local|internal|intranet|lan|corp|home)$/.test(h)}catch(x){return false}};
const id11Domain=v=>/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(v);
function id11Check(v){
  if(!ID11_KINDS[v.p])return 'Choose a sign-in method.';
  if(v.p==='oidc'){
    if(!id11Https(v.issuer))return 'The issuer must be a public https address, for example https://login.example.com/acme/v2.0.';
    if(!v.clientId)return 'OpenID Connect needs the client id.';
    if(!id11Ref(v.ref))return 'Enter a vault reference like vault:identity/acme for the client secret. Never paste the secret itself.';
  }
  const doms=v.domains.split(',').map(x=>x.trim().toLowerCase().replace(/^@/,'')).filter(Boolean);
  if(v.p==='oidc'&&!doms.length)return 'Add at least one allowed email domain, so people are matched to this organisation.';
  const bad=doms.find(d=>!id11Domain(d));if(bad)return '“'+bad+'” is not a domain name such as acme.example.';
  if(v.dk==='okta'){if(!id11Https(v.dUrl))return 'Okta needs the organisation address, a public https address such as https://acme.okta.com.';if(!id11Ref(v.dRef))return 'Enter a vault reference like vault:identity/okta for the API token. Never paste the token.'}
  if(v.dk==='microsoft-graph'||v.dk==='google-workspace'){if(!id11Ref(v.dRef))return 'Enter a vault reference such as vault:identity/directory for the credential. Never paste it.'}
  const n=Number(v.interval);if(!Number.isInteger(n)||n<15||n>1440)return 'The sync interval must be a whole number of minutes between 15 and 1440.';
  return null;
}
function id11ParseMap(text){
  const rows=[];
  for(const [i,line] of text.split('\n').entries()){
    if(!line.trim())continue;
    const [g,l,r]=line.split('|').map(x=>(x||'').trim());
    if(!g)return {err:'Line '+(i+1)+' needs a group name.'};
    if(l&&!ID11_LEVELS.includes(l))return {err:'Line '+(i+1)+': the level must be one of '+ID11_LEVELS.join(', ')+' or empty.'};
    if(r&&!ROLE_INFO[r])return {err:'Line '+(i+1)+': “'+r+'” is not a role. Use one of: '+Object.keys(ROLE_INFO).join(', ')+'.'};
    if(r==='tenant-super-admin')return {err:'Line '+(i+1)+': the super administrator is handed over by the current one, never given by a group.'};
    if(!l&&!r)return {err:'Line '+(i+1)+' needs a level, a role or both. Everyone else stays a viewer.'};
    rows.push({group:g,level:l,role:r});
  }
  return {rows};
}
const id11AdminRows=rows=>JSON.stringify(rows.filter(r=>r.role==='tenant-admin').map(r=>r.group.toLowerCase()).sort());

/* ---------- display ---------- */
const id11Perm=()=>can('tenant.identity');
const id11Access=r=>[r.level?'Level '+r.level:'',r.role?(ROLE_INFO[r.role]?ROLE_INFO[r.role][0]:r.role):''].filter(Boolean).join(' and ');
const id11Dir=()=>ID11.s.dir.kind;
function id11SignIn(){
  const s=ID11.s,p=id11Perm(),saml=s.provider==='saml-metadata-later';
  const state=s.provider==='oidc'?pill('good','Can sign in'):saml?pill('warn','Cannot sign in yet'):pill('neutral','Off');
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Identity and directory</h3><p class="q">Where this organisation's people come from and how they sign in. Everyone found is a viewer by default: level L1, no roles, read access.</p></div><div class="acts">${btn('Test connection',{act:'id11-test',sm:1,icon:'check'})}${btn('Edit',{act:'id11-edit',sm:1,dis:!p.ok,why:p.ok?'':p.reason})}</div></div>`
   +callout('plain','<b>SAMPLE.</b> Every provider, group, person, token and run on this tab is invented. Nothing here connects to a real identity provider. Secrets are never stored: only references to the vault.')
   +kv([['Sign-in',state+' '+esc(ID11_KINDS[s.provider])],
        ...(s.provider==='oidc'?[['Issuer',esc(s.issuer)],['Client id',esc(s.clientId)],['Client secret',`Vault reference <code>${esc(s.secretRef)}</code>. The secret itself is never stored here.`],['Register this return address',`<code>${esc(ID11_REDIRECT)}</code>`]]:[]),
        ...(saml?[['Note','SAML metadata is stored for later. Nobody can sign in with SAML yet, so use OpenID Connect today.']]:[]),
        ['Allowed email domains',s.domains.length?s.domains.map(d=>`<code>${esc(d)}</code>`).join(' '):'<span class="muted">None</span>'],
        ['Everyone else','Viewer (L1, no roles). This default is fixed.']])
   +`</section>`;
}
function id11Map(){
  const p=id11Perm();
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Groups to access</h3><p class="q">A person gets the highest level any of their groups gives and every role any of their groups gives. A group never takes back a role a tenant administrator gave by hand.</p></div>${btn('Edit table',{act:'id11-map',sm:1,dis:!p.ok,why:p.ok?'':p.reason})}</div>`
   +tbl({label:'Group to access mapping',cols:[{h:'Directory group'},{h:'Level'},{h:'Named role'},{h:'Result'}],rows:ID11.map.map(r=>({cells:[`<code>${esc(r.group)}</code>`,r.level?esc(r.level):'<span class="muted">—</span>',r.role?esc(ROLE_INFO[r.role][0]):'<span class="muted">—</span>',esc(id11Access(r))]}))})
   +`<p class="sm muted" style="margin:12px 0 0">Giving the tenant administrator role through a group needs the super administrator, because administrator roles are handed out by them. The super administrator role is never given by a group.</p></section>`;
}
function id11Sync(){
  const k=id11Dir(),pull=!['none','scim'].includes(k),p=id11Perm(),last=ID11.runs[0];
  const why=!p.ok?p.reason:!pull?(k==='scim'?'SCIM is pushed by your identity provider. There is nothing to pull.':'No directory source is set up. Choose one in Edit.'):'';
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Directory sync</h3><p class="q">Source: ${esc(ID11_DIRS[k])}${pull?`, every ${ID11.s.dir.interval} minutes`:''}. Someone missing from the directory loses access at the next sync, their roles are removed, and the audit trail keeps them.</p></div>${btn('Run sync now',{act:'id11-sync',sm:1,icon:'refresh',dis:!!why,why})}</div>`
   +(last?kv([['Last run',esc(last.at)+' '+pill(last.status==='succeeded'?'good':'warn',last.status==='succeeded'?'Succeeded':'Held')],['Directory known good since',esc(last.watermark)],['Counts',`${last.read} read, ${last.added} added, ${last.changed} changed, ${last.left} left`]]):'<p class="muted sm">No run yet.</p>')
   +`<h3 style="margin:18px 0 8px">People who left</h3>`
   +(ID11.leavers.length?tbl({label:'People who left',cols:[{h:'Person'},{h:'When'},{h:'Roles removed'},{h:'How'}],rows:ID11.leavers.map(l=>({cells:[`<b>${esc(l.name)}</b>`,esc(l.when),esc(l.roles||'None'),esc(l.how)]}))}):'<p class="muted sm">Nobody has left since the last run.</p>')
   +`<p class="sm muted" style="margin:12px 0 0">Safety brake: if a run would remove more than 25% of the people it brought in, nothing is changed until an administrator confirms. A failed read changes nothing and never counts as everyone leaving. Tenant administrators are emailed about leavers and failed runs.</p></section>`;
}
function id11Scim(){
  const k=id11Dir(),p=id11Perm(),on=k==='scim',sc=ID11.scim;
  const why=!p.ok?p.reason:!on?'Choose SCIM as the directory source and save before creating a token.':'';
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>SCIM connection</h3><p class="q">Your identity provider pushes people and groups to <code>/scim/v2</code> with a bearer token for this organisation only. Only the token's hash is stored, so it is shown once.</p></div>${btn(sc.has?'Rotate token':'Create token',{act:'id11-rotate',sm:1,dis:!!why,why})}</div>`
   +kv([['SCIM',on?pill('good','On'):pill('neutral','Off')],['Token',sc.has?`A token exists, created ${esc(sc.at)}. It cannot be shown again. Rotating makes the old one stop working at once.`:'<span class="muted">None yet</span>'],['What it can do','Create, replace, deactivate and delete people (delete deactivates, never erases); manage groups; list with filter userName eq.']])
   +`</section>`;
}
const id11Panel=()=>id11SignIn()+id11Map()+id11Sync()+id11Scim();

/* ---------- the tab ---------- */
const _admin11=pages.admin;
pages.admin=()=>{
  const h=_admin11(),tab=S.tab.admin||'roles';
  const tb=`<button role="tab" aria-selected="${tab==='identity'}" data-act="tab" data-id="admin:identity">Identity and directory</button>`;
  let out=h.replace(/(<div class="tabs" role="tablist" aria-label="Admin">[\s\S]*?)(<\/div>)/,(m,a,b)=>a+tb+b);
  if(tab==='identity')out=out.replace('<section class="panel"></section>','')+id11Panel();
  return out;
};

/* ---------- actions ---------- */
const id11Log=(a,note)=>audit(uname(S.uid),a,'Identity and directory',note);
function id11Edit(){
  const p=id11Perm();if(!p.ok){toast(p.reason);return}
  const s=ID11.s,d=s.dir;
  formDialog({title:'Identity and directory settings',intro:`<p class="sm muted" style="margin:0 0 14px">Keep every credential in the vault and enter only its reference. A secret typed here is refused.</p>`,
   fields:[
    {id:'p',label:'Sign-in method',type:'select',val:s.provider,options:Object.entries(ID11_KINDS)},
    {id:'issuer',label:'Issuer address',type:'text',val:s.issuer,ph:'https://login.example.com/acme/v2.0'},
    {id:'clientId',label:'Client id',type:'text',val:s.clientId},
    {id:'ref',label:'Client secret reference',type:'text',val:s.secretRef,ph:'vault:identity/acme'},
    {id:'domains',label:'Allowed email domains',hint:'Separate with commas. A domain can belong to one organisation only.',type:'text',val:s.domains.join(', ')},
    {id:'dk',label:'Directory source',type:'select',val:d.kind,options:Object.entries(ID11_DIRS)},
    {id:'dUrl',label:'Okta organisation address',type:'text',val:d.url||'',ph:'https://acme.okta.com'},
    {id:'dRef',label:'Directory credential reference',type:'text',val:d.ref||'',ph:'vault:identity/directory'},
    {id:'interval',label:'Sync interval (minutes)',type:'text',val:String(d.interval)}],
   confirm:'Save',
   onSubmit:v=>{
    const q=can('tenant.identity');if(!q.ok){toast(q.reason);return false}
    const e=id11Check({p:v.p,issuer:v.issuer,clientId:v.clientId,ref:v.ref,domains:v.domains,dk:v.dk,dUrl:v.dUrl,dRef:v.dRef,interval:v.interval});
    if(e){toast(e);return false}
    ID11.s={provider:v.p,issuer:v.issuer,clientId:v.clientId,secretRef:v.ref,domains:v.domains.split(',').map(x=>x.trim().toLowerCase().replace(/^@/,'')).filter(Boolean),dir:{kind:v.dk,url:v.dUrl,ref:v.dRef,interval:Number(v.interval)}};
    if(v.dk!=='scim')ID11.scim={has:false,at:null};
    id11Log('Changed sign-in and directory settings',ID11_KINDS[v.p]+'; directory '+ID11_DIRS[v.dk]);
    render();toast('Saved. All tenant administrators are emailed about this change.');
   }});
}
function id11EditMap(){
  const p=id11Perm();if(!p.ok){toast(p.reason);return}
  formDialog({title:'Groups to access',intro:`<p class="sm muted" style="margin:0 0 14px">One group per line: <code>group | level | role</code>. Leave the level or the role empty if the group does not give one. People in no listed group stay viewers.</p>`,
   fields:[{id:'t',label:'Mapping',type:'area',rows:8,val:ID11.map.map(r=>[r.group,r.level,r.role].join(' | ')).join('\n')}],confirm:'Save table',
   onSubmit:v=>{
    const q=can('tenant.identity');if(!q.ok){toast(q.reason);return false}
    const r=id11ParseMap(v.t);if(r.err){toast(r.err);return false}
    if(id11AdminRows(r.rows)!==id11AdminRows(ID11.map)){const g=can('roles.grant',{role:'tenant-admin'});if(!g.ok){toast(g.reason);return false}}
    ID11.map=r.rows;id11Log('Changed group to access table',r.rows.length+' rows');render();toast('Saved. Everyone is re-checked against the new table. All tenant administrators are emailed.');
   }});
}
function id11Test(){
  const s=ID11.s,d=s.dir,rows=[];
  const add=(n,ok,m)=>rows.push({n,ok,m});
  if(s.provider==='none')add('Sign-in',true,'Single sign-on is off, so there is nothing to check.');
  if(s.provider==='saml-metadata-later')add('Sign-in',false,'Cannot sign in yet. SAML metadata is stored for later; use OpenID Connect today.');
  if(s.provider==='oidc'){
    const good=id11Https(s.issuer);
    add('Discovery document',good,good?'Found, and it names the same issuer.':'The issuer is not a public https address, so it was not called.');
    add('Signing keys (JWKS)',good,good?'2 usable RS256 or ES256 keys published.':'Not checked.');
    add('PKCE',good,good?'S256 is available.':'Not checked.');
    add('Client secret',id11Ref(s.secretRef),id11Ref(s.secretRef)?s.secretRef+' resolves in the vault.':'The client secret reference is missing or is not a vault reference.');
    add('Return address',true,'Register '+ID11_REDIRECT+' with the identity provider.');
  }
  if(d.kind==='scim')add('SCIM token',ID11.scim.has,ID11.scim.has?'A token exists. Its hash is stored; rotate it to see a new one.':'No token yet. Create one with Create token.');
  if(['okta','microsoft-graph','google-workspace'].includes(d.kind))add('Directory connection',id11Ref(d.ref),id11Ref(d.ref)?'Signed in and read the first page of people.':'The credential reference is missing or is not a vault reference.');
  dialog('Test connection',()=>`<p class="sm muted" style="margin:0 0 12px"><b>SAMPLE results.</b> A real test calls your identity provider's discovery document, key set and directory, and says in plain words what failed.</p><div class="list">${rows.map(r=>`<div class="li"><div><b>${esc(r.n)}</b><div class="muted sm">${esc(r.m)}</div></div>${r.ok?pill('good','OK'):pill('crit','Failed')}</div>`).join('')}</div>`,[{label:'Close',kind:'primary'}]);
}
function id11Run(){
  const k=id11Dir();
  if(!['okta','microsoft-graph','google-workspace'].includes(k)){toast('There is nothing to pull from this source.');return}
  const p=id11Perm();if(!p.ok){toast(p.reason);return}
  const prev=ID11.runs[0];ID11.n++;
  /* the first run after opening changes things; every later run on the same data changes nothing (idempotent) */
  const first=ID11.n===1,run={at:stamp(),status:'succeeded',read:149,added:first?1:0,changed:first?2:0,left:first?1:0,watermark:prev.at};
  ID11.runs.unshift(run);
  if(first)ID11.leavers.unshift({name:'Maya Okafor',when:run.at,roles:'None',how:'Switched off in the directory'});
  id11Log('Ran directory sync',`${run.read} read, ${run.added} added, ${run.changed} changed, ${run.left} left (sample)`);
  render();toast(first?'Sync finished. One person left; their access was removed and tenant administrators were emailed.':'Sync finished. Nothing changed.');
}
function id11Rotate(){
  const p=id11Perm();if(!p.ok){toast(p.reason);return}
  if(id11Dir()!=='scim'){toast('Choose SCIM as the directory source and save before creating a token.');return}
  dialog(ID11.scim.has?'Rotate the SCIM token?':'Create a SCIM token?',()=>`<p>${ID11.scim.has?'The current token stops working at once, so update your identity provider with the new one straight away.':'Your identity provider uses this token to push people and groups.'} The new token is shown once and cannot be shown again.</p>`,
   [{label:'Cancel'},{label:ID11.scim.has?'Rotate token':'Create token',kind:'primary',onClick:()=>{
     const q=can('tenant.identity');if(!q.ok){toast(q.reason);return false}
     const tok='scim_sample_'+Math.random().toString(36).slice(2,10)+Math.random().toString(36).slice(2,10);
     ID11.scim={has:true,at:stamp()};id11Log('Rotated SCIM token','The previous token stopped working (sample)');
     setTimeout(()=>{dialog('Your new SCIM token',()=>`<p class="sm muted" style="margin:0 0 10px"><b>SAMPLE token.</b> Copy it now. Only its hash is kept, so it cannot be shown again.</p><p><code style="word-break:break-all;user-select:all">${esc(tok)}</code></p>`,[{label:'I have copied it',kind:'primary'}]);render()},0);
   }}]);
}
const A11={
  'id11-edit':id11Edit,'id11-map':id11EditMap,'id11-test':id11Test,'id11-sync':id11Run,'id11-rotate':id11Rotate,
};
