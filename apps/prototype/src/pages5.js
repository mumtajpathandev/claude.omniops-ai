'use strict';
/* About, Help and "How OmniOps is doing" (MASTER-PRD fragment: ABT, HLP, USG). Every figure on these screens is illustrative SAMPLE data.
   No AI call and no network access: the help assistant is a keyword matcher over the FAQ below. */
const H5={faq:{q:'',cat:'all',open:{}},chat:{log:[],draft:''},tour:{on:false,i:0},usg:{range:90}};
const H5go=(page,label)=>btn(label||('Open '+(TITLES[page]?TITLES[page].l:page)),{act:'go',attrs:`data-go="${page}"`,sm:1,icon:'ext'});
const H5ul=a=>`<ul style="margin:0;padding-left:20px;display:grid;gap:6px">${a.map(x=>`<li>${x}</li>`).join('')}</ul>`;
const H5tab=(label,cols,rows)=>tbl({label,cols:cols.map(h=>({h})),rows:rows.map(r=>({cells:r.map(c=>c&&typeof c==='object'?c.h:esc(c))}))});
const H5sec=(title,q,body)=>`<section class="panel"><div class="ph"><div><h3>${title}</h3>${q?`<p class="q">${q}</p>`:''}</div></div>${body}</section>`;
const H5raw=h=>({h});

/* ======================================================================= About ======================================================================= */
const ABT_TABS=[['objective','Objective'],['screens','Screens'],['architecture','Architecture'],['specs','Tech specs'],['ai','AI policy'],['security','Security'],['run','Run & test'],['limits','Limits'],['roadmap','Roadmap']];
const ABT_BLURB={
 cxo:'Is money well spent and are the right systems safe? The few numbers an executive needs, with work you can hand out.',
 usage:'How the tool itself is doing over time: assets tracked, incidents covered, fixes and recommendations carried through.',
 dashboard:'Cross-estate health, spend, savings and work waiting for you, as a layout you can rearrange and save.',
 insights:'Trends across reliability, cost, engineering and governance, written as decisions to make.',
 activity:'Agent runs, findings, approvals and digests in one list, limited to what you may see.',
 inventory:'Every asset found, with one tab per asset type, owner, cost, evidence and freshness. Bulk upload starts here.',
 topology:'How assets depend on each other, with evidence and confidence, and what breaks if one fails.',
 health:'Error clusters, likely causes and what changed just before.',
 monitoring:'Incidents, service targets and latency, with a switch between observability sources.',
 finops:'Spend by cloud, team and service against budget, with estimated and verified savings kept apart.',
 'ai-review':'Engineering recommendations from reviewing code and configuration, and the human steps before any pull request.',
 security:'Identity posture, access reviews, audit events and policy status.',
 stale:'Assets that look unused. People decide; nothing is stopped or deleted.',
 programs:'Cost-saving work handed to owners, tracked, and counted only when billing confirms it.',
 tiers:'Which systems meet the standard for their tier, and who is fixing each gap.',
 approvals:'One inbox for every decision that needs a person, with the exact scope and expiry.',
 progress:'How long decisions and follow-ups have waited, and who they wait on.',
 reports:'Scheduled reports and audit-ready exports.',
 agents:'The agents and collectors: what they may do, when they ran, how they failed, and controls to pause or rerun.',
 catalog:'Every type of asset and data OmniOps knows, with fields, source, schedule and retention.',
 mcp:'Which tool servers (MCP) agents may use, who reviewed them and which tools are read-only.',
 imports:'Update many assets from a spreadsheet: check, submit, approve by someone else, apply, undo.',
 integrations:'Connected sources, their freshness and coverage, and what to do when one breaks.',
 platform:'Health of OmniOps itself: queues, runs, lag, retries.',
 admin:'People and roles, schedules, protection rules, email delivery and limits.',
 about:'What OmniOps is, how it is built, what it will and will not do, and what is not built yet.',
 help:'Searchable questions, a guided tour and a small assistant that answers from the FAQ.'
};

function abtObjective(){
 return H5sec('The goal in one sentence','Plain language, taken from section 1 of the Master PRD.',
  `<p style="margin:0 0 10px"><b>OmniOps AI gives leaders and engineers one evidence-backed picture of everything the company runs, and helps them act on it, while people stay in charge of every consequential change.</b></p>
   <p style="margin:0 0 10px">Everything the company runs is called the <b>estate</b>: cloud accounts, Kubernetes clusters (the system that runs containers), databases, queues, code repositories and the tools that watch them. OmniOps keeps that list current, notices when something important changes, looks into it within strict limits, prepares recommendations and tells the right person.</p>
   <p style="margin:0">The outcome we aim for: <i>you should not need to open the dashboard to learn that something important changed.</i></p>`)
 +`<div class="cols even" style="margin-top:22px">`
 +H5sec('Who it is for','Each person sees only what their level and roles allow.',H5ul(['<b>Executive sponsors</b> see spend, savings and which critical systems meet their standard.','<b>Platform engineers and SREs</b> (site reliability engineers) see health, incidents, topology and agents.','<b>FinOps analysts</b> (people who manage cloud cost) see spend, anomalies and savings.','<b>Security and governance</b> staff decide stale requests, review access and read the audit trail.','<b>Service owners and engineering managers</b> own systems, take gaps handed to them and run cost work.','<b>Administrators</b> manage people, roles, email, integrations and schedules.','<b>Auditors</b> read audit events and decision history, and cannot change anything.']))
 +H5sec('What is in and out of scope','OmniOps is a control plane for intelligence and governance. It is not an automation robot.',`<p class="sm" style="margin:0 0 6px"><b>In scope</b></p>${H5ul(['Discovery and inventory with evidence','Health, incidents and topology','Cost intelligence and the cost-reduction program','Stale-asset governance and approvals','Service tiers and standards','AI engineering review, with human-gated code-only pull requests','Agent operations, reports and notifications'])}<p class="sm" style="margin:12px 0 6px"><b>Out of scope</b> (SCP-001 to SCP-005)</p>${H5ul(['Any agent changing, resizing, deleting or decommissioning infrastructure','Merging, deploying or rolling back code (your own pipeline does that)','Replacing your identity, CI/CD, ticketing or monitoring tools','Claiming a compliance certificate before one is independently obtained'])}`)
 +`</div>`
 +H5sec('Ground rules the product never breaks','These are the principles in section 2 of the PRD (PRN-001 to PRN-015).',H5tab('Ground rules',['Rule','What it means'],[
  ['Evidence before conclusions','Every finding shows where it came from, how fresh it is, how much was covered and how sure we are.'],
  ['Unknown is not negative','Missing data is shown as Unknown. It is never treated as proof that something is unused or safe.'],
  ['Humans decide','Agents may not delete, stop, resize, change live settings, merge, deploy or roll back. They recommend.'],
  ['Exact approvals','An approval covers one exact action, target, evidence snapshot and expiry. If any of that changes, it no longer counts.'],
  ['Separation of duties','Nobody approves their own request. This is enforced on the server, not just hidden in the screen.'],
  ['Savings are two different things','A potential saving is an estimate. A realized saving is confirmed in billing. They are never added together.'],
  ['SAMPLE is always visible','Every number in this prototype is invented, and the SAMPLE label stays on screen at every size.']]))
 .replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('How we will know it works','Measures (MET-001 to MET-010). The PRD fixes the definitions now and sets no numeric target yet (DEC-10).',H5tab('Success measures',['Measure','Definition'],[
  ['Discovery completeness','Share of in-scope assets found, against an agreed reference list'],['Ownership coverage','Share of assets with an owner'],['Evidence freshness','Share of assets whose evidence is inside its freshness window'],['Change-to-visibility time','How long a change at the source takes to appear in OmniOps'],['Governance cycle time','Median time from starting a stale request to a decision'],['Unsupported-claim rate','Share of findings that fail the evidence check'],['Gate integrity','Consequential changes without a valid approval. Must always be zero'],['Task success and effort','Whether people finish the ten most common tasks, and how long it takes']])
 ).replace('<section class="panel">','<section class="panel" style="margin-top:22px">');
}

function abtScreens(){
 const rows=NAV.flatMap(([g,items])=>items.map(([id,l])=>[g,H5raw(`<b>${esc(l)}</b>`),ABT_BLURB[id]||'',H5raw(H5go(id,'Open'))]));
 return H5sec(`${rows.length} screens in ${NAV.length} groups`,'Answer first: every screen opens on a sentence that says what matters, then the evidence, then the action.',
  H5tab('Screens and what each one answers',['Group','Screen','What it answers',''],rows)
  +callout('plain','<b>Moving around.</b> Press <kbd>Ctrl</kbd> <kbd>K</kbd> or <kbd>/</kbd> to search any page, asset or action. Use the name at the top right to switch demo person and see how permissions change what you can do. A button that is greyed out always says why.'));
}

function abtArchitecture(){
 return H5sec('One control plane, six planes','Section 14 of the PRD. A plane is a layer with one job. Think of the control plane as the part that decides, and the others as the parts that collect, think, count and show.',
  H5tab('The six planes',['Plane','Job','Examples'],[
   ['Experience','What people see and click','Dashboards, approval inbox, this prototype'],
   ['Control','Who may do what, when, and the record of it','Identity, roles, tenant settings, schedules, approvals, audit'],
   ['Data','Collect and store facts','Connectors and collectors, normalising, the evidence store, the event bus'],
   ['Intelligence','Interpret facts within limits','Bounded agents, retrieval, evaluation, recommendations'],
   ['Analytics','Count and trend','Costs, metrics, trends, the dependency graph'],
   ['Integration and action','Hand work to other systems','A code-only pull request after approval. There is no tool that changes infrastructure']]))
 +H5sec('How a fact becomes a decision','The path is deliberately one way. Collection and reasoning are separate (PRN-004).',
  flow(-1,['A source changes (cloud, code, cluster)','A collector reads it, read-only, only what changed','It is stored as evidence with time and coverage','An agent interprets it and recommends','A person approves the exact change','A code-only pull request is opened','Your pipeline reviews, merges and deploys'])
  +`<p class="sm muted" style="margin:0">Each later step is a separate gate. Approving one step never approves the next (PRN-006).</p>`).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +`<div class="cols even" style="margin-top:22px">`
 +H5sec('Design choices that matter','From ARC-001 to ARC-012.',H5ul(['<b>PostgreSQL is the source of truth</b> for approvals, inventory and audit. Graph and analytics stores never hold the only copy of an approval or a savings ledger.','<b>Many customers on one platform.</b> Every record carries a tenant ID and the database itself enforces it (row-level security: the database refuses rows from another tenant), so isolation does not rest on application code alone.','<b>One catalog of types.</b> Assets and data are defined in one catalog. Built-in and user-defined types use the same mechanism.','<b>Customer-side collectors (BYOC, bring your own cloud).</b> They only call out, never accept inbound connections, and report a heartbeat and version.','<b>Nothing important lives only in memory or Redis.</b> A multi-day approval is stored, not a running task.','<b>Same code for SaaS and self-hosted.</b> Differences are keys, location, upgrades and backup.']))
 +H5sec('What is in this repository','The monorepo layout (PRD Appendix C).',H5tab('Repository layout',['Path','What it holds'],[
   ['packages/domain','Roles and authorization, stale governance, approvals, savings, tiers, cost program'],['packages/catalog','Asset and data types, schema change rules, discovery frequency, freshness, bulk upload planning'],['packages/collector','Incremental collection, retries, rate limits, run facts, a simulator'],['packages/notify','Who is emailed for what, delivery, per-tenant email settings, quiet hours and digests'],['packages/mcp','The MCP repository rules and which tools agents may use'],['apps/api','The development API'],['apps/prototype','This clickable prototype. Not production code'],['db/migrations','The PostgreSQL schema with row-level security'],['docs','The Master PRD, architecture diagram and decision records']]))
 +`</div>`+ARCH5section();
}

/* ---- ARCH5: data architecture (platform, per tenant, isolation tiers, built vs planned). Facts from MASTER-PRD ARC-003/007/008/009/011, DEC-11/13/16, NFR-007/009, SEC-002/004 and db/migrations/0001_init.sql. ---- */
const ARCH5css=`<style>.a5-sv{overflow-x:auto;max-width:100%;border:1px solid var(--line);border-radius:8px;background:var(--panel)}.a5-sv svg{display:block;height:auto;width:100%}.a5b{fill:var(--panel);stroke:var(--line2);stroke-width:1.2}.a5h{fill:var(--accent-bg);stroke:var(--accent);stroke-width:1.2}.a5g{fill:var(--good-bg);stroke:var(--good-t);stroke-width:1.2}.a5w{fill:var(--warn-bg);stroke:var(--warn-t);stroke-width:1.2}.a5s{fill:var(--serious-bg);stroke:var(--serious-t);stroke-width:1.2}.a5c{fill:var(--crit-bg);stroke:var(--crit-t);stroke-width:1.2}.a5t{fill:var(--ink);font:600 13px "Instrument Sans",system-ui,sans-serif}.a5m{fill:var(--ink2);font:12px "Instrument Sans",system-ui,sans-serif}.a5l{stroke:var(--ink2);stroke-width:1.5;fill:none}.a5a{fill:var(--ink2)}.a5-st{font-weight:650;white-space:nowrap}</style>`;
function ARCH5box(x,y,w,h,cls,title,lines){
 return `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/><text class="a5t" x="${x+10}" y="${y+20}">${esc(title)}</text>`+(lines||[]).map((l,i)=>`<text class="a5m" x="${x+10}" y="${y+38+i*16}">${esc(l)}</text>`).join('');
}
function ARCH5svg(W,H,title,desc,body,id){
 return `<div class="a5-sv" role="group" tabindex="0" aria-label="${esc(title)} (scrolls sideways on a narrow screen)"><svg viewBox="0 0 ${W} ${H}" style="min-width:${W}px" role="img" aria-labelledby="${id}t ${id}d"><title id="${id}t">${esc(title)}</title><desc id="${id}d">${esc(desc)}</desc><defs><marker id="${id}m" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path class="a5a" d="M0,0 L10,5 L0,10 z"/></marker></defs>${body}</svg></div>`;
}
function ARCH5platform(){
 const it=[['Tenants registry','customers and isolation tier'],['Identity mappings','sign-in to tenant and person'],['Roles','who holds which role'],['Catalog definitions','asset and data types (ARC-008)'],['Schedules','when each collection runs'],['Billing and entitlements','plan, quotas, features'],['Platform audit','platform and support actions'],['Connector registry','connectors and BYOC collectors']];
 let b=`<rect class="a5h" x="10" y="10" width="440" height="372" rx="12"/><text class="a5t" x="26" y="36">Platform level: shared control-plane database</text><text class="a5m" x="26" y="54">One database for the whole product. Holds no customer evidence.</text>`;
 it.forEach((r,i)=>{b+=ARCH5box(26+(i%2)*208,68+Math.floor(i/2)*76,198,66,'a5b',r[0],[r[1]])});
 b+=`<line class="a5l" x1="450" y1="196" x2="508" y2="196" marker-end="url(#a5pm)"/><text class="a5m" x="456" y="182">tenant ID</text><text class="a5m" x="456" y="216">lookup</text>`;
 b+=`<rect class="a5g" x="510" y="10" width="360" height="372" rx="12"/><text class="a5t" x="526" y="36">Per-tenant level: each customer's own data</text><text class="a5m" x="526" y="54">Every record and object carries its tenant ID.</text>`;
 ['A','B','C'].forEach((t,i)=>{b+=ARCH5box(526,68+i*92,328,80,'a5b','Tenant '+t,['Assets, approvals, ledgers, uploads, runs,','people, saved views. Tag: tenant_id = '+t])});
 b+=`<text class="a5m" x="526" y="352">The database refuses a row whose tenant is not the</text><text class="a5m" x="526" y="368">one set for the session (row-level security).</text>`;
 return ARCH5svg(880,392,'Platform level versus per-tenant level','The shared control-plane database holds the tenants registry, identity mappings, roles, catalog definitions, schedules, billing and entitlements, platform audit and the connector registry. Each tenant owns its own data, tagged with its tenant ID.',b,'a5p');
}
function ARCH5tenant(){
 const cols=[['PostgreSQL','Relational, RLS on tenant_id','a5h',['Assets and evidence index','Governance and approvals','Savings ledgers','Audit index','Uploads (run records)','Notifications and prefs','Saved views','Run history, watermarks','Teams and people']],['Columnar store','Tenant-prefixed partitions','a5w',['Logs','Metrics','Costs','Trends','','Candidate: ClickHouse']],['Graph store','Tenant-tagged nodes','a5s',['Relationships between','assets, teams, services','and dependencies','','Candidate: Neo4j']],['Object storage','Tenant-prefixed keys','a5g',['Evidence files','Raw payloads','Uploaded files as received','Evidence bundles','','Own key per tenant']],['Redis','Tenant-prefixed keys','a5c',['Caches','Queues','','Never the only durable','store (ARC-005)']]];
 let b=`<rect class="a5b" x="10" y="10" width="900" height="44" rx="8"/><text class="a5t" x="22" y="30">One tenant's data, placed by kind of data (DEC-16)</text><text class="a5m" x="22" y="46">Every store tags its data with the tenant ID. Approvals and ledgers are never held only outside PostgreSQL (ARC-003).</text>`;
 cols.forEach((c,i)=>{const x=10+i*182;b+=`<line class="a5l" x1="${x+85}" y1="54" x2="${x+85}" y2="74" marker-end="url(#a5tm)"/>`+ARCH5box(x,76,172,244,c[2],c[0],[c[1]].concat([''],c[3]))});
 b+=`<rect class="a5b" x="10" y="332" width="900" height="40" rx="8"/><text class="a5t" x="22" y="356">The catalog (ARC-008) is the one metadata layer over all five: what each type is, where it is stored, how long it is kept.</text>`;
 return ARCH5svg(920,384,'What one tenant owns and where each kind lives','Relational PostgreSQL with row-level security holds assets, approvals, ledgers, audit index, uploads, notifications, saved views, run history and people. The columnar store holds logs, metrics, costs and trends. The graph store holds relationships. Object storage holds evidence files and raw payloads. Redis holds caches and queues only. A catalog is the metadata layer over all of them.',b,'a5t');
}
function ARCH5tiers(){
 const t=[['1. Shared schema with RLS','Default','a5h',['Same tables for all tenants','Database filters by tenant_id','(row-level security)','Per-tenant encryption key','Quotas and fair queuing']],['2. Dedicated database','Optional, for stronger isolation','a5w',['A database of its own','Same schema and catalog','Per-tenant encryption key','Quotas still apply','Scope still open (ARCH-2)']],['3. Dedicated cluster or BYOC','Strictest option','a5s',['Own cluster, or run in the','customer\'s infrastructure','Collectors call out only','Customer-managed keys in','self-hosted and BYOC (SEC-002)']]];
 let b='';
 t.forEach((c,i)=>{const x=10+i*300;b+=ARCH5box(x,10,290,150,c[2],c[0],[c[1],''].concat(c[3]))+(i<2?`<line class="a5l" x1="${x+291}" y1="85" x2="${x+299}" y2="85" marker-end="url(#a5im)"/>`:'')});
 b+=`<text class="a5m" x="10" y="184">Stronger isolation to the right, at higher cost and effort. Every tier uses the same code (ACC-013).</text>`;
 [['Per-tenant keys and crypto-erase','Delete the key and the data is','unreadable; the audit hash is kept (DEC-13)'],['Backup and restore order (NFR-009)','1 Approvals, audit, ledgers','2 Evidence, then 3 analytics,','rebuilt or replayed'],['Noisy-neighbour quotas (ARC-009)','Records, storage, source calls,','concurrent runs, agent runs and','model spend, per tenant']].forEach((c,i)=>{b+=ARCH5box(10+i*300,198,290,88,'a5b',c[0],c.slice(1))});
 return ARCH5svg(910,300,'Isolation tiers','Three isolation tiers: shared schema with row-level security by default, a dedicated database, and a dedicated cluster or bring-your-own-cloud. Below, per-tenant encryption keys with crypto-erase, the restore order of approvals first, and per-tenant quotas.',b,'a5i');
}
function ARCH5section(){
 const st=s=>H5raw(`<span class="a5-st">${s}</span>`);
 const pl=H5tab('What lives where, platform versus tenant',['Level','What it holds','Where'],[
  ['Platform (shared control plane)','Tenants registry, identity mappings, roles, catalog definitions, schedules, billing and entitlements, platform audit, connector registry','One PostgreSQL control-plane database'],
  ['Tenant','Assets and evidence, governance and approvals, savings ledgers, uploads and evidence bundles, notifications and preferences, saved views, run history and watermarks, teams and people','PostgreSQL, columnar, graph and object storage by kind (DEC-16)']]);
 const tiers=H5tab('What changes per isolation tier',['','Shared schema with RLS (default)','Dedicated database','Dedicated cluster or BYOC'],[
  ['Where data sits','Same tables as other tenants','Its own database','Its own cluster, or the customer\'s infrastructure'],
  ['What keeps tenants apart','Row-level security on tenant_id, tenant-prefixed keys and partitions','Database boundary, plus the same tenant tagging','Infrastructure boundary'],
  ['Encryption keys','Per tenant','Per tenant','Per tenant; customer-managed in self-hosted and BYOC'],
  ['Noisy neighbour','Quotas, rate budgets and fair queuing (ARC-009)','Quotas still apply to shared services','Isolated capacity; collectors pull, no inbound connection'],
  ['Backup and restore','Ledgers and approvals first, then evidence, then analytics (NFR-009)','Same order, per database','Same order; customer-run in BYOC (profile-specific RPO and RTO, NFR-007)']]);
 const built=H5tab('What is built today versus planned',['Piece','Today','Status'],[
  ['Development API store','SQLite (node:sqlite) with ten tables, each keyed on tenant_id; every query filters on the tenant. Not for production',st('Built, dev only')],
  ['PostgreSQL schema with RLS','Four tables (types, runs, stale, audit) with forced row-level security on app.tenant_id; audit is append-only. Applied to a real PostgreSQL 16 in CI, with one check that a tenant sees only its own rows. The app does not connect to it yet',st('Built, not used by the app')],
  ['Other six dev tables in PostgreSQL','Notifications, tenant config, role grants, MCP entries, uploads and managed values exist only in SQLite',st('Planned')],
  ['Tenant context per request in PostgreSQL','The data layer setting app.tenant_id for every request',st('Planned')],
  ['Collected records','Held in memory by the collector simulator, not stored',st('Planned: columnar and object storage')],
  ['Control-plane tables','Tenants registry, identity mappings, billing and the rest are not in the migration',st('Planned')],
  ['Graph, columnar, object store, Redis','Candidates only (ARC-004); none is wired in',st('Planned')],
  ['Per-tenant keys and crypto-erase','Decided (DEC-13), not built',st('Planned')],
  ['Dedicated database and cluster tiers','Options in the PRD; detailed scope open',st('Planned')],
  ['Quotas, fair queuing, restore order, tenant export and delete','Specified (ARC-009, NFR-009, ARC-011), not built',st('Planned')]]);
 return `${ARCH5css}`
 +H5sec('Data architecture: the platform and each tenant','Where OmniOps keeps data. One shared platform database runs the product; each customer (tenant) owns its own data, tagged and fenced off from every other tenant. Sources: ARC-003, ARC-007, ARC-008, DEC-11, DEC-16.',
  `<h4 style="margin:0 0 8px">1. Platform level versus tenant level</h4>`+ARCH5platform()+`<div style="margin-top:12px">${pl}</div>`).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('What each tenant owns, and where it lives','Each kind of data goes in the store that suits it (DEC-16). Text labels carry the meaning; colour only groups.',ARCH5tenant()).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('How a request is kept inside its tenant','Planned production path. Today the development API reads the tenant from a header and filters every query by it.',
  flow(-1,['Person signs in','Tenant ID comes from their identity, never from the request','Policy service checks role and tenant membership','Data layer sets the tenant context (SET LOCAL app.tenant_id)','Row-level security returns only that tenant\'s rows'])
  +`<p class="sm muted" style="margin:0">If any step is skipped, the database still returns nothing, because the context is empty. Isolation tests try cross-tenant reads and writes through every API, queue, cache, export and agent tool (ARC-011).</p>`).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('Isolation tiers, keys, backup and quotas','Shared schema with row-level security is the default. A dedicated database or cluster is an option; BYOC is the strictest (DEC-11).',ARCH5tiers()+`<div style="margin-top:12px">${tiers}</div><p class="sm muted" style="margin:10px 0 0">Crypto-erase: each tenant has its own key, so deleting the key makes its stored data unreadable while the audit hash stays (DEC-13). A tenant can be exported and deleted completely, backups included on schedule (ARC-011). After a restore, pending approvals whose evidence cannot be proven are invalidated (NFR-009).</p>`).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('What is built today versus planned','Honest status, taken from the repository.',built).replace('<section class="panel">','<section class="panel" style="margin-top:22px">');
}

function abtSpecs(){
 return H5sec('The real stack, in plain terms','What is actually in the repository today. The PRD lists other candidates (Neo4j, ClickHouse, Temporal) that are not chosen and not used.',
  H5tab('Technology',['Area','Choice','In plain words'],[
   ['Language and runtime','TypeScript on Node 22 (22.18 or newer)','Node runs the TypeScript files directly, so there is nothing to compile before running (DEC-21).'],
   ['Web server','Built-in node:http','No web framework. The API is a small server using what Node ships with.'],
   ['Database today','node:sqlite','A single SQLite file, for development. Definitions, runs, stale records and audit are stored there.'],
   ['Database target','PostgreSQL with row-level security','The schema is written in db/migrations and applied in the build pipeline. The API does not use it yet.'],
   ['Workspace','pnpm workspaces','One repository, many packages (packages/* and apps/*). Run everything with one command.'],
   ['Packages','domain, catalog, collector, notify, mcp','Each holds one slice of tested business logic. Authorization lives only in domain.'],
   ['API','Versioned under /v1, health check at /v1/health','Development login is a request header. Production uses single sign-on, which is not built yet.'],
   ['Email','Resend, a webhook relay, or the test outbox','Resend sends over HTTPS with the key held as a vault reference. SMTP and Amazon SES are accepted as settings but cannot send yet; their messages are recorded as failed, not dropped.'],
   ['Hosting','Railway for the API, GitHub Pages for the prototype','Railway builds the Dockerfile, mounts a volume at /data for the database file and checks /v1/health. Production hosting is decided with the first customer (DEC-24).'],
   ['Prototype','Plain JavaScript, one HTML file','Built by node build.cjs from apps/prototype/src into index.html. Sample data in memory. No network calls from these screens.'],
   ['Tests','node:test, about 155 tests','A coverage gate fails the build below 99% of lines, 98% of branches and 99% of functions.'],
   ['Checks on every push','pnpm run ci','Checks requirement IDs, types, tests with coverage, and that code cites only requirements that exist.']]))
 +`<div class="cols even" style="margin-top:22px">`
 +H5sec('Targets we assume (to validate)','DEC-10. These are assumptions to confirm with design partners, not promises.',H5tab('Reference targets',['Measure','Assumed value'],[['Large tenant size','100,000 to 1,000,000 assets'],['Dashboard response (p95, the slowest 5% excluded)','Under 2 seconds'],['Search (p95)','Under 1 second'],['Event to finding','Under 5 minutes'],['Inventory freshness, priority families','15 minutes'],['Data you can lose after a failure (RPO)','15 minutes'],['Time to recover (RTO)','4 hours'],['Keep evidence / audit / logs','400 days / 7 years / 30 days']]))
 +H5sec('Quality targets','Section 16 of the PRD.',H5ul(['<b>Accessibility:</b> WCAG 2.2 AA, keyboard operation, text alternatives for charts, status never by colour alone.','<b>Legibility:</b> body text at least 12px, primary data at least 13px.','<b>Responsive:</b> desktop first, usable on a phone; tables become cards.','<b>Reliability:</b> durable schedules, checkpoint recovery, no duplicates, replay.','<b>Observability:</b> structured logs, correlation IDs, queue lag, per-connector freshness.']))
 +`</div>`;
}

function abtAI(){
 return H5sec('AI proposes. People decide.','This is the whole policy in one line. Sections 2, 10 and 11 of the PRD set the detail (PRN-005, SAF-001 to SAF-008, SEC-003).',
  `<p style="margin:0">An AI agent in OmniOps can read, explain and recommend. It can never change anything that is live. The only outward action available to it is opening a <b>code-only pull request</b> (a proposed change to code that people review), and only after a person has approved that exact change.</p>`)
 +`<div class="cols even" style="margin-top:22px">`
 +H5sec('Agents may','',H5ul(['Read connected sources with read-only access','Turn facts into findings that carry their evidence','Recommend stale candidates (a person decides)','Prepare recommendations with rationale, impact and test plan','Open a code-only pull request after an eligible person approves the exact change set','Use only approved MCP tools, and only the ones marked read']))
 +H5sec('Agents may never','Not even with a setting or an override. This is built in, not configured.',H5ul(['Delete, stop, resize, quarantine, reconfigure or decommission anything','Apply a live policy or live configuration','Merge code','Deploy','Roll back','Approve anything, including their own work']))
 +`</div>`
 +H5sec('Separate gates for code','Each is a different event, usually a different person, and none is implied by an earlier one (PRN-006, ENG-003 to ENG-007).',
   flow(-1,['Recommendation','A person approves a pull request','Repository review and merge (your rules)','Deployment approval (your rules)','Your CI/CD deploys','OmniOps watches health afterwards'])).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('How data and models are handled','',H5tab('Handling',['Topic','Rule'],[
   ['Secrets and personal data','Redacted before any model sees them. Secrets come from a vault and never appear in prompts, logs or screens.'],
   ['Text from logs, tickets and files','Treated as data, never as instructions. Retrieved text cannot widen what an agent may do (a defence against prompt injection).'],
   ['Which model','A model gateway that works with any provider, with an approved list, processed in the customer region. A customer-hosted model is possible for self-hosted and BYOC.'],
   ['Training','Customer data is never used to train models (DEC-09).'],
   ['If no model is reachable','Everything that is not AI keeps working.'],
   ['Agent identity','Each run uses its own narrow service identity. It does not inherit the permissions of the person viewing it.'],
   ['Records of AI decisions','Model, version, prompt template, tools used, evidence retrieved and evaluation result are kept for material decisions.'],
   ['Output checks','Output must match a schema; invalid output is rejected; retries are limited.'],
   ['Kill switches','Per tenant, per agent and per tool.'],
   ['Claims','Nothing is called autonomous unless its allowed actions, approvals, audit and recovery are documented and tested (PRN-014).']])).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +callout('warn','<b>About this prototype.</b> It makes no AI call and uses no network. Findings, confidence figures and the Help assistant are scripted sample content. The Help assistant only matches your words against the FAQ.');
}

function abtSecurity(){
 return H5sec('Five levels, eight named roles','Everyone is a viewer by default. A level decides what you may do to governance records. A named role opens one extra area and never raises your level (ROL-012, ROL-014, DEC-20).',
  H5tab('Levels',['Level','Can','Cannot'],[
   ['L1','Read within their scope','Start, protect or approve anything'],['L2','Read, request evidence, request a pull request','Start, protect or approve stale requests'],['L3','Start a stale request, mark Not stale / Protect (own scope)','Approve'],['L4','The same across business units; hand out cost work and gaps; submit bulk uploads; change schedules','Approve stale requests'],['L5','Approve or reject stale requests and bulk uploads, unlock, revoke, confirm verified savings, define types','Approve their own request, or confirm their own initiative']]))
 +H5sec('Named roles','Hold any number. Administrator roles are given by the super administrator; the rest by a tenant administrator.',H5tab('Named roles',['Role','Holders per tenant','Opens','Includes'],[
   ['tenant-super-admin','Exactly 1','Gives and removes administrators; hands the role over','tenant-admin'],['tenant-admin','Any (at least 2 recommended)','Tenant settings, email delivery, working roles; decides an L5 stale request','mcp-dashboard-admin, data-import-admin'],['mcp-dashboard-admin','Any','Reviews, blocks and restores MCP servers',''],['data-import-admin','Any','Submits bulk uploads',''],['agent-admin','Any','Pauses, resumes and reruns agents',''],['auditor','Any','Read-only audit and decision history',''],['repo-reviewer','Any','Approves pull requests under the repository rule',''],['deploy-approver','Any','Approves deployments under the CI/CD rule','']])).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +`<div class="cols even" style="margin-top:22px">`
 +H5sec('Controls','Sections 3 and 11 of the PRD.',H5ul(['<b>Separation of duties</b> on every workflow: stale requests, bulk uploads, MCP review, verified savings.','<b>Server-side decisions.</b> Hiding a button is never the control; the policy service on the server decides.','<b>Tenant isolation</b> in identity, data, queues, caches, files, exports and agent tools, tested continuously.','<b>Append-only audit</b> with a correlation ID, for roles, approvals, settings, exports and email delivery.','<b>Secrets in a vault.</b> Settings hold only a reference such as vault:mail/resend. A field that looks like a secret is refused.','<b>Least privilege.</b> Connectors ask for the narrowest read-only access and explain why.']))
 +H5sec('People, keys and retention','',H5ul(['People come from the organisation directory (single sign-on, SCIM, Entra ID, Google Workspace or Okta). Someone who leaves loses access at the next sync.','Encryption in transit and at rest; customer-managed keys for self-hosted and BYOC.','Evidence is never edited; corrections add a new observation. Removal uses a crypto-erase that keeps the audit proof.','Assumed retention (to validate): evidence 400 days, audit 7 years, logs 30 days.','Support staff have no standing access to tenant data.','No compliance certificate is claimed (SCP-005). The controls are designed to support customer audits.']))
 +`</div>`;
}

function abtRun(){
 const code=t=>`<pre class="h5-code" tabindex="0" aria-label="Commands">${esc(t)}</pre>`;
 return H5sec('Run it in two minutes','Needs Node 22.18 or newer. There is nothing to install: Node runs the TypeScript directly.',
  code('pnpm run ci            # requirement IDs, types, tests with coverage, traceability\npnpm test              # tests only\npnpm test:coverage     # tests with the coverage gate\npnpm api               # development API on port 8080\npnpm sample            # load demo data (pnpm sample false removes it)\npnpm prototype:build   # rebuild apps/prototype/index.html')
  +`<p class="sm muted" style="margin:0 0 6px">Try the API with a development principal. These logins are for development only.</p>`
  +code("curl -H 'x-principal: elena' localhost:8080/v1/types")
  +`<p class="sm muted" style="margin:0">Development people in tenant acme: aisha (L1), ben (L2), chen (L3), dara (L4), elena and farid (L5), gita (agent admin), omar (auditor). Tenant globex: zoe.</p>`)
 +H5sec('Try these in the prototype','Open this file in a browser. Everything is sample data. Switch person with the name at the top right.',
  H5tab('Scenarios to try',['Scenario','Do this','Expect'],[
   ['Separation of duties','Switch to Dara, open Bulk uploads, submit one, then open it','Approve is disabled and says someone else must decide'],
   ['Unknown is not a pass','Open Tier compliance and look at Reporting service','A missing proof reads Unknown and the system is Unproven'],
   ['Own saving','Switch to the owner of a delivered initiative in Cost program','Confirm the saving is disabled with a reason'],
   ['Single L5','Open Approval Centre as Elena for an L5 request','Another L5 or a tenant administrator is named as the decider'],
   ['Level, not role','Switch to Chen (L3, data-import-admin)','Chen can open Bulk uploads but cannot approve'],
   ['Evidence','Open an applied bulk upload','Original file, check value, preview, step log and decision']]))
 .replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +`<div class="pacts" style="margin-top:16px">${H5go('imports')}${H5go('tiers')}${H5go('programs')}${H5go('approvals')}${btn('Start the demo tour',{act:'tour-start',kind:'primary',sm:1,icon:'play'})}</div>`;
}

function abtLimits(){
 return callout('warn','<b>Answer first:</b> OmniOps today is tested business logic, a development API and this clickable prototype. It is not a product you can deploy to a company yet.')
 +`<div class="cols even">`
 +H5sec('Not built yet','PRD Appendix N, 7 December 2026.',H5tab('Not built',['Area','State'],[
   ['Web application','Only this prototype exists'],['Real connectors','Collection runs against a simulator'],['Single sign-on and directory sync','The hook exists; the sync does not'],['SMTP and Amazon SES sending','Resend, webhook relay and test outbox work'],['Scheduled daily digest run','The digest operation exists; nothing runs it on a timer'],['Collected records and watermarks in the database','Held in memory'],['API on PostgreSQL','SQLite today; the schema is not used yet'],['Agents, FinOps ingestion','Not started; the screens show sample data'],['Reading .xlsx in the prototype','The API reads it'],['Real usage figures for How OmniOps is doing','Sample series only; no telemetry is collected']]))
 +H5sec('Open flags and decisions','Things the PRD itself marks as open or to confirm.',H5tab('Open flags',['Item','Status'],[
   ['DEC-28 first external framework (SOC 2, ISO 27001...)','Open until FUT-013 is scheduled'],['DEC-18 may a spreadsheet override a discovered value?','Default no; to confirm'],['DEC-19 tenant settings need the administrator role, not L4/L5','Provisional; to confirm'],['DEC-10 scale, SLOs, retention, RPO, RTO','Assumptions to validate with design partners'],['DEV-6 requirements marked NEW','Need sign-off (DOC-005)'],['QA-1 measurable pass thresholds','Partly done; per-criterion table to write'],['QA-5 manual keyboard and screen reader pass','Open; checked by script only'],['OPS-2 per-source read caps and auto-pause','Partly addressed'],['Tenant-defined roles from a menu','Not built on purpose; a fixed list is easier to audit']]))
 +`</div>`
 +H5sec('Prototype-only limits','These describe the prototype, not the product (DOC-007).',H5ul(['All data is invented SAMPLE data held in memory; it resets when you reload.','There is no dark mode, and fonts load from Google Fonts (they fall back offline).','Nothing here calls an AI model or the network. The Help assistant is a keyword matcher.','Tier standards are shown but cannot be edited here (TIR-008 is specified, not built in the prototype).','Review findings still open: tall filter rows in tables (UX-R4), a long dialog to define a data type (UX-R6), no persisted state (UX-R8), a long navigation (UX-R9).'])).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('Never planned','Section 1.2 of the PRD.',H5ul(['Autonomous changes to infrastructure or live policy','Executing merge, deployment, rollback or decommissioning','A compliance certification claim before it is independently obtained'])).replace('<section class="panel">','<section class="panel" style="margin-top:22px">');
}

const ABT_FUT=[['FUT-001','Reliability','Incidents by tier, time to recover, SLO breaches, error budget burned by Tier 0 systems'],['FUT-002','Disaster recovery readiness','When each Tier 0 and 1 system last passed a recovery test, as its own view'],['FUT-003','Security and patch posture','Open critical vulnerabilities by tier and those past their fix deadline'],['FUT-004','End of life and tech debt','Systems on unsupported versions, with dates'],['FUT-005','Unit economics','Cost per customer, transaction or team, against budget and forecast'],['FUT-006','Commitment coverage','How much of the bill is covered by reserved pricing, and what is wasted'],['FUT-007','Ownership and tagging','How much spend has no owner'],['FUT-008','AI and model spend','Cost of model and AI services'],['FUT-009','Vendor and contract renewals','Upcoming dates and overlapping tools'],['FUT-010','Change health','Deployment frequency, lead time, failure rate, recovery time (DORA measures)'],['FUT-011','Risk register and board pack','Top risks with owners and a one-click monthly board pack'],['FUT-012','Trends and team views over time','Month-on-month trends and team views of who is helping and who is stuck'],['FUT-013','External frameworks','Map controls of a named framework to criteria, failing controls by system and owner']];
function abtRoadmap(){
 const ph=[['1','Domain model and authorization','Built and tested (packages/domain)'],['2','Connector framework, inventory, evidence, freshness','Engine built against a simulator; real connectors not started'],['3','Governance and approval engine, audit','Built and tested; API covers it'],['4','Job and agent runtime, Agent Operations Center, notifications','Notifications built; agent runtime not started'],['5','Analytics and FinOps, savings ledgers','Ledgers built; cost ingestion not started'],['6','AI engineering review with human-gated pull requests','Prototype screens only'],['7','Dashboard customization and role-aware defaults','Prototype only (saved in the browser)'],['8','SaaS and BYOC packaging, hardening, recovery testing','Not started; Railway files exist for the development API']];
 return H5sec('Release plan','Section 18 of the PRD, with where each phase stands today (Appendix N).',
   H5tab('Phases',['Phase','What','Where it stands'],ph))
 +H5sec('Release 1 and release 2','Decisions DEC-14, DEC-07 and DEC-27.',H5ul(['<b>Release 1:</b> the first three phases, read-only dashboards, built-in types on the catalog model, user-defined asset types, and the cost-reduction program, tier compliance with runbooks and the executive scorecard (section 6A).','<b>Release 2:</b> user-defined data types such as logs, log sources (Splunk and similar), cost lines beyond cloud billing.','<b>Connectors in release 1:</b> AWS, Azure, GCP, Kubernetes, GitHub and GitLab, Prometheus and Datadog, Kafka, Jira and PagerDuty, CI/CD.','<b>Later:</b> the thirteen future items below. Each becomes requirements with IDs when it is scheduled.'])).replace('<section class="panel">','<section class="panel" style="margin-top:22px">')
 +H5sec('Future items FUT-001 to FUT-013','Recorded on 8 December 2026 from the product owner\'s review of what executives need. None is in release 1.',H5tab('Future items',['ID','Item','What it adds'],ABT_FUT)).replace('<section class="panel">','<section class="panel" style="margin-top:22px">');
}

const ABT_BODY={objective:abtObjective,screens:abtScreens,architecture:abtArchitecture,specs:abtSpecs,ai:abtAI,security:abtSecurity,run:abtRun,limits:abtLimits,roadmap:abtRoadmap};
pages.about=()=>{
 const tab=ABT_BODY[S.tab.about]?S.tab.about:'objective';
 const tabs=ABT_TABS.map(([k,l])=>`<button role="tab" id="abt-tab-${k}" aria-selected="${tab===k}" aria-controls="abt-panel" tabindex="${tab===k?0:-1}" data-act="abt-tab" data-id="${k}">${esc(l)}</button>`).join('');
 return head({crumb:'Support / About',answer:'OmniOps AI helps people see and govern the whole estate, and AI never acts without a person.',sub:'What it is for, how it is built, what it will not do and what is not built yet. Sourced from the Master PRD and the repository. Prototype figures are SAMPLE data.',actions:btn('Start the demo tour',{act:'tour-start',icon:'play',sm:1})})
  +`<div class="tabs" role="tablist" aria-label="About OmniOps" data-tabs="about">${tabs}</div><div role="tabpanel" id="abt-panel" aria-labelledby="abt-tab-${tab}" tabindex="0">${ABT_BODY[tab]()}</div>`;
};

/* ======================================================================== Help ======================================================================== */
const HLP_CATS={roles:'Roles and access',approvals:'Approvals',upload:'Bulk upload',tiers:'Tiers and standards',cost:'Cost program',notify:'Notifications',evidence:'Evidence and trust',other:'AI and the product'};
/* id, category, question, answer, search keywords, PRD ids, pages to open */
const HLP_FAQ=[
 ['lvl','roles','What are the levels L1 to L5?','Every person has exactly one level. L1 reads within their scope. L2 adds broader triage and can request evidence or a pull request. L3 can start a stale request and mark an asset Not stale / Protect. L4 does the same across business units, hands out cost work, submits bulk uploads and manages schedules. L5 can approve or reject stale requests and bulk uploads, unlock protected assets and confirm verified savings.','level l1 l2 l3 l4 l5 permission rank who can','ROL-001, DEC-02, Appendix F',[['admin']]],
 ['named','roles','What are named roles and how do they differ from levels?','A level is one of L1 to L5 and everyone has one. A named role opens one extra area and never raises your level. The eight are tenant-super-admin, tenant-admin, mcp-dashboard-admin, data-import-admin, agent-admin, auditor, repo-reviewer and deploy-approver. You can hold several.','role named roles admin auditor agent mcp import reviewer deploy','ROL-012, ROL-013',[['admin']]],
 ['inc','roles','Which roles include other roles?','tenant-super-admin includes tenant-admin. tenant-admin includes mcp-dashboard-admin and data-import-admin. Nothing else includes anything, so agent operations, audit and the repository and deployment rules stay separate from administration on purpose.','include included inclusion super admin tenant admin','ROL-013, Appendix H',[['admin']]],
 ['viewer','roles','Do I need to be added to read the product?','No. Everyone the organisation directory vouches for is a viewer the first time they appear: level L1, no named roles, read-only within their scope. Anyone the directory does not know has no access.','viewer default access read first sign in directory sso','ROL-014, ROL-015',[]],
 ['super','roles','How many super administrators can a tenant have?','Exactly one, always. The role cannot be removed, only handed to another member of the same tenant. The previous holder becomes an ordinary tenant administrator in the same step. Tenant administrators can be any number, and at least two is recommended.','super administrator tenant admin transfer one only','ROL-009, ROL-010',[['admin']]],
 ['grey','roles','Why is a button greyed out?','A disabled button always says why: it needs a higher level or a role, or you started the request yourself. Click it to see the reason. Hiding or disabling a control is never the real protection: the server checks every action again.','disabled greyed grey why cannot button blocked reason','ROL-008, USE-002',[]],
 ['switch','roles','How do I see what another person sees?','Use the name at the top right to switch demo person. The page, the buttons and the notes about what you may do change with the level and roles. This switcher exists only in the prototype.','switch user person demo viewing as who am i','UX-021',[]],
 ['whatappr','approvals','What needs an approval?','A stale classification, a bulk upload, an MCP entry, a pull request, a deployment record, and confirming a verified saving. Each shows its exact scope, evidence, expiry and who may decide, in the Approval Centre.','approval approve decision inbox what needs require','UX-011',[['approvals']]],
 ['whoappr','approvals','Who can approve a stale request?','An L5 who is not the person who started it. If an L5 started it, another L5 or a tenant administrator decides. A tenant administrator who is not an L5 cannot decide a request started by an L3 or L4. If nobody else qualifies the request is blocked with an explanation and an alert.','who approve stale request l5 decide single l5 tenant administrator','GOV-002 to GOV-004, Appendix H',[['approvals'],['stale']]],
 ['self','approvals','Can I approve my own request?','No, never, at any level or with any role. The server refuses it, not just the screen. This applies to stale requests, bulk uploads, MCP review and verified savings.','self approval own request approve myself separation duties','GOV-003',[['approvals']]],
 ['stalemeans','approvals','What does approving a stale asset do to the asset?','Nothing. Approval is a governance record only: the asset gets the Stale label and becomes eligible for a potential-savings estimate. OmniOps never stops, resizes, quarantines, deletes or decommissions it.','stale approve asset what happens delete stop decommission','PRN-007, GOV-002',[['stale']]],
 ['expire','approvals','What happens if nobody decides in time?','The request expires, the asset goes back to candidate, and the person who started it is told. The time left is shown on every request.','expire expiry expired time left deadline nobody decides','GOV-009',[['approvals']]],
 ['exact','approvals','What does an exact approval mean?','An approval covers one exact action, target, parameters, evidence snapshot and expiry, fixed by a hash. If any of those change, the approval no longer counts and a new one is needed.','exact approval hash payload snapshot bound change invalid','PRN-008, API-003',[]],
 ['inval','approvals','Why does it say evidence changed, review needed?','The evidence an approval was based on has changed: a rerun altered a value, a removal was found, or a field changed meaning. Pending items are cancelled and decided ones are marked for review. A repeat that changes nothing invalidates nothing.','evidence changed invalidated review needed rerun','DAT-022',[['approvals']]],
 ['merge','approvals','Can OmniOps merge or deploy code?','No. After a person approves the exact change, OmniOps can open a code-only pull request. Review and merge follow your repository rules and deployment follows your CI/CD rules. OmniOps only records their status.','merge deploy pull request pr code rollback','PRN-005, ENG-004, ENG-005',[['ai-review']]],
 ['bulk','upload','How do I update many assets at once?','Open Bulk uploads. Download the template, fill it in, upload it and check the preview, submit it, wait for someone else to approve it, and it is applied. You can undo it afterwards.','bulk upload many assets spreadsheet excel csv update template','UX-024, DAT-029',[['imports']]],
 ['cols','upload','Which columns can a bulk upload change?','Managed fields only: the ones people own, such as owner, environment, criticality, cost centre, tags and notes. A column for a field discovered from the source is refused with a reason, so a spreadsheet never overwrites what the source says.','columns fields managed discovered owner criticality environment tags refuse','DAT-030, DEC-18',[['imports']]],
 ['blank','upload','What do a blank cell and [clear] do?','A blank cell leaves the value unchanged. The text [clear] empties a managed field, except a required one. A repeated key is rejected on the repeated rows.','blank empty clear cell unchanged key duplicate','DAT-031, Appendix K',[['imports']]],
 ['submit','upload','Who can submit and who can approve an upload?','L4, L5 or anyone with the data-import-admin role can submit. An L5 or a tenant administrator who is not the submitter approves it. Sensitive fields can be submitted by an L5 only.','submit approve upload who data import admin l4 l5 sensitive','DAT-034',[['imports']]],
 ['undo','upload','Can I undo a bulk upload?','Yes. Each asset returns to its earlier values. An asset changed again since then is skipped and listed. Uploading the same file twice changes nothing the second time.','undo revert rollback upload twice duplicate batch','DAT-035',[['imports']]],
 ['size','upload','How big can an upload be, and which files work?','Up to 10,000 rows and 10 MB, Excel (.xlsx) or CSV, one asset type per file. The API reads both; this prototype works with pasted rows and sample data.','size limit rows mb xlsx csv file big large','DAT-029, Appendix K',[['imports']]],
 ['preview','upload','What does the preview show?','Counts of rows to create, update, leave unchanged and reject; before and after values for each change; and for each rejected row its number, column and a plain reason. Rejected rows download as a file you can fix and upload again. Nothing is written until the upload is approved.','preview rejected rows check validate before after create update','DAT-032',[['imports']]],
 ['tier','tiers','What is a tier?','A grade from Tier 0 to Tier 3 for how much the business depends on a system. Tier 0: if it is down, the business stops. Tier 1: major customer or revenue impact. Tier 2: an important internal or supporting service. Tier 3: low impact. The tier is taken from the asset criticality (Critical, High, Medium, Low).','tier tier 0 tier 1 tier 2 tier 3 criticality grade critical','TIR-001, DEC-26',[['tiers']]],
 ['t0','tiers','What must a Tier 0 system show?','An owner, monitoring, on-call cover, a runbook reviewed in the last 90 days, its availability target met, a disaster recovery test in the last 180 days that met its recovery time, a backup restore test in the last 90 days, no overdue critical fixes and a security review in the last 365 days.','tier 0 standard checklist requirements meet runbook disaster recovery restore security','TIR-002',[['tiers']]],
 ['unproven','tiers','Why is a system Unproven?','A criterion has no evidence. Unknown is never a pass, so the system cannot count as meeting its standard until the proof exists. A recovery test that was recent but missed its recovery time fails.','unproven unknown missing proof fail pass standard','TIR-003, PRN-002',[['tiers']]],
 ['gap','tiers','How do I hand a compliance gap to someone?','Open Tier compliance, choose Review on a system, and select Hand to owner beside a failing or unknown criterion. Pick an owner and a due date. It needs L4 or above, or a tenant administrator. The owner is emailed and the scorecard shows who is fixing it and by when.','gap hand owner assign fix due date compliance review','TIR-006',[['tiers']]],
 ['stdchange','tiers','Can the standard for a tier be changed?','The PRD lets a tenant administrator change a tier limits after seeing how many systems would pass or fail, with the change audited and old scorecards keeping their old standard. The prototype shows the standard but cannot edit it.','change edit standard limit configure days tier','TIR-008',[['tiers']]],
 ['runbook','tiers','What is a runbook and what does OmniOps keep?','A runbook is written steps for operating and recovering a system. OmniOps keeps the link and the last review date, not the runbook itself, and shows how many systems have one and how many are reviewed in time.','runbook link review coverage steps recovery','TIR-007',[['tiers']]],
 ['init','cost','What is an initiative and how do I hand one out?','An initiative is a piece of cost-saving work with a target monthly saving, an owner, a due date and a status. In Cost program select Hand out, choose an owner and a due date. It needs L4 or above, or a tenant administrator, and the owner is emailed.','initiative cost saving program hand out assign owner target','PRG-001, PRG-002',[['programs']]],
 ['verify','cost','What counts as a verified saving?','Only a saving confirmed against billing. An L5 who is not the owner names the billing report and enters the measured monthly saving. The owner can never confirm their own saving.','verified saving realized confirm billing l5 owner measured','PRG-004, FIN-003',[['programs']]],
 ['potential','cost','Why are target and verified savings never added to potential savings?','They answer different questions. Potential is an estimate for approved stale assets. Target is what an initiative promises. Verified is what billing confirmed. Adding them would count the same money twice.','potential estimate target verified added sum realized double','PRN-013, PRG-005',[['finops'],['programs']]],
 ['overdue','cost','When is an initiative overdue?','When it is past its due date and not yet verified. Cancelled work is left out of the target and is never overdue.','overdue late due date cancelled','PRG-003',[['programs']]],
 ['teams','cost','Does the team view rank people?','No. It states facts: target, verified saving, open and overdue work. It never ranks people.','team ranking leaderboard people rank','PRG-008',[['programs']]],
 ['emailasset','notify','Who is emailed when an asset changes?','Every member of the same tenant at L3 or above who may see that asset. People in other tenants never are. The message says what happened, who did it, when, on which asset and why, with a link.','email asset change who notified l3 stale protected upload applied','NTF-005, Appendix I',[['activity']]],
 ['emailoff','notify','Can I switch emails off?','Approval emails and tenant-settings emails cannot be switched off. For asset changes you can choose in-app only, set quiet hours or take a daily digest. These apply to asset-change email only.','switch off email quiet hours digest in-app preference opt out','NTF-004, NTF-012',[['admin']]],
 ['emailfail','notify','What if the email service is down?','The action still succeeds. The delivery is recorded as failed with the error, shown to administrators and retried. A repeated event never sends twice.','email failed down error retry provider outage','NTF-008',[['integrations']]],
 ['provider','notify','Which email service does OmniOps use?','Resend is the first real provider, sent over HTTPS with the key kept as a vault reference. A webhook relay and a test outbox also work. SMTP and Amazon SES can be saved as settings but cannot send yet.','email provider resend smtp ses relay outbox vault','NTF-011, DEC-23',[['admin']]],
 ['evid','evidence','What is evidence and why does everything have it?','Evidence records where a fact came from, when it was observed and collected, how fresh it is, how much was covered, how sure we are and what limits it has. A finding without evidence is not shown as a finding.','evidence provenance source freshness coverage confidence proof','PRN-001, EVD-001',[]],
 ['unknown','evidence','What does Unknown mean?','Data is missing or incomplete. It is shown as Unknown (hatched in charts), never as healthy, unused or safe. Missing logs do not prove an asset is safe to retire.','unknown hatched missing gap unused safe coverage','PRN-002, USE-012',[]],
 ['conf','evidence','What do confidence and coverage mean?','Coverage is how much of the source we could read: complete, partial or unknown. Confidence is how sure OmniOps is of a conclusion, and it accounts for coverage and freshness. Both sit beside the number they qualify.','confidence coverage partial complete sure certainty','EVD-003, USE-004',[['integrations']]],
 ['uploadev','evidence','What is kept as evidence for a bulk upload?','For every run, even a refused one: the original file byte for byte, its SHA-256 check value, who submitted it and the options, the preview, the rejected rows, a step-by-step log, the decision and reason, the before and after values and the audit events. It can be downloaded as one bundle.','upload evidence file hash sha log bundle audit before after','DAT-038, ACC-034',[['imports']]],
 ['sample','evidence','Why does the page say SAMPLE?','Everything in this prototype is invented. The SAMPLE label stays on screen at every size so nobody mistakes it for real figures.','sample fake demo invented data label real','PRN-011, PRN-012',[]],
 ['mcp','other','What is the MCP repository?','A list of the MCP servers (tool servers that AI agents can call) the organisation allows. Each is reviewed by a different MCP administrator. Agents get only the read tools of approved entries, and never write tools.','mcp repository tool server agents approved read write','MCP-001 to MCP-010',[['mcp']]],
 ['agentdo','other','What can AI agents do and not do?','They can read, explain and recommend, and open a code-only pull request after a person approves the exact change. They can never delete, stop, resize, reconfigure, apply live policy, merge, deploy or roll back anything.','agent ai do not allowed never autonomous delete safe limit','PRN-005, SAF-005',[['agents']]],
 ['noai','other','Does this prototype call an AI model?','No. It uses no network and calls no model. Findings and confidence figures are sample content, and the Help assistant only matches your words against this FAQ.','ai model call llm network prototype real chatgpt claude','PRN-014',[['about']]],
 ['search','other','How do I find a page or an asset quickly?','Press Ctrl K (or Cmd K) or the slash key to open search. It jumps to any page, asset or action. Tables also have a search box and a filter for every column.','search find jump shortcut keyboard ctrl command palette','USE-006',[]],
 ['usage','other','What is How OmniOps is doing?','A report on the tool itself over time: assets added, updated and deleted; incidents covered by a runbook or automation; and how many recommendations were given, approved by a person and implemented. Figures are sample data. The definitions are on the page.','usage how doing scorecard report tool itself metrics over time','USG-001 to USG-009',[['usage']]],
 ['tour','other','Is there a guided tour?','Yes. Start the demo tour from this page or from About. A small card walks through ten screens and moves you between them. Use Next, Back and Close, or the arrow keys and Escape.','tour guide demo walkthrough tutorial start','HLP-004',[]]
].map(r=>({id:r[0],cat:r[1],q:r[2],a:r[3],kw:r[4],src:r[5],go:r[6]}));
const HLP_SAMPLES=['Who can approve a bulk upload?','What must a Tier 0 system show?','Why did I not get an email?'];
const HLP_STOP=new Set('a an the is are was were be been do does did can could should would will i me my we you your it its to of in on for and or but with what how why when who which where this that there if as at by from about into so than then tell please get got have has had not no need want'.split(' '));
const hlpStem=w=>{w=w.toLowerCase().replace(/[^a-z0-9]/g,'');return w.length>4?w.replace(/(ing|ed|es|s|e)$/,''):w};
const hlpToks=t=>String(t).split(/\s+/).map(hlpStem).filter(Boolean);
const HLP_IDX=HLP_FAQ.map(f=>({f,kw:new Set(hlpToks(f.kw)),q:new Set(hlpToks(f.q)),a:new Set(hlpToks(f.a))}));
function hlpAnswer(text){
 const toks=[...new Set(String(text).split(/\s+/).filter(w=>!HLP_STOP.has(w.toLowerCase().replace(/[^a-z0-9]/g,''))).map(hlpStem).filter(Boolean))];
 if(!toks.length)return null;
 const scored=HLP_IDX.map(e=>{let s=0,hit=0;toks.forEach(t=>{let h=0;if(e.kw.has(t))h+=3;if(e.q.has(t))h+=2;if(e.a.has(t))h+=1;if(h){hit++;s+=h}});return {f:e.f,s:s+(hit/toks.length)*3,hit}}).filter(x=>x.s>=3).sort((a,b)=>b.s-a.s);
 return scored.length?scored:null;
}
function hlpReply(text){
 const r=hlpAnswer(text);
 if(!r)return {from:'b',none:true,text:'I do not have an answer to that in the FAQ or the PRD summary I work from. Try the search box above, or ask again with a key word such as approval, tier, bulk upload, email, evidence or cost program.'};
 const best=r[0].f;
 return {from:'b',text:best.a,src:best.src,links:best.go,faq:best.id,related:r.slice(1,3).map(x=>x.f.id)};
}
function hlpMsgHtml(m){
 if(m.from==='u')return `<div class="msg u"><span class="vh">You asked: </span>${esc(m.text)}</div>`;
 const f=id=>HLP_FAQ.find(x=>x.id===id);
 return `<div class="msg b"><span class="vh">Assistant: </span>${m.none?'':`<b style="display:block;margin-bottom:4px">${esc(f(m.faq).q)}</b>`}<p style="margin:0">${esc(m.text)}</p>`
  +(m.src?`<p class="sm muted" style="margin:6px 0 0">Source: FAQ entry, PRD ${esc(m.src)}. Not an AI answer.</p>`:'')
  +((m.links&&m.links.length)||m.faq?`<div class="pacts" style="margin-top:8px">${(m.links||[]).map(([p])=>H5go(p)).join('')}${m.faq?btn('Show in the FAQ',{act:'hlp-faq',id:m.faq,sm:1,kind:'ghost'}):''}</div>`:'')
  +((m.related||[]).length?`<p class="sm muted" style="margin:8px 0 4px">You may also want:</p><div class="pacts">${m.related.map(id=>btn(f(id).q,{act:'hlp-ask',id:'q:'+id,sm:1,kind:'ghost'})).join('')}</div>`:'')
  +(m.none?`<div class="pacts" style="margin-top:8px">${HLP_SAMPLES.map((q,i)=>btn(q,{act:'hlp-ask',id:'s:'+i,sm:1,kind:'ghost'})).join('')}</div>`:'')+`</div>`;
}
function hlpMatches(){
 const toks=H5.faq.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return HLP_FAQ.filter(f=>(H5.faq.cat==='all'||f.cat===H5.faq.cat)&&toks.every(t=>(f.q+' '+f.a+' '+f.kw+' '+HLP_CATS[f.cat]).toLowerCase().includes(t)));
}
function hlpFaqHtml(){
 const list=hlpMatches(),n=HLP_FAQ.length,q=H5.faq.q;
 const cats=[['all','All']].concat(Object.entries(HLP_CATS)).map(([k,l])=>`<button data-act="hlp-cat" data-id="${k}" aria-pressed="${H5.faq.cat===k}">${esc(l)}</button>`).join('');
 return `<section class="panel"><div class="ph"><div><h3>Frequently asked questions</h3><p class="q">${n} questions. Type to filter; select a question to read the answer.</p></div></div>
  <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 10px"><label class="vh" for="hlp-q">Search the FAQ</label><input id="hlp-q" type="search" data-input="hlp-q" placeholder="Search, for example approve, tier or email" value="${esc(q)}" autocomplete="off" style="width:min(380px,100%)">${q||H5.faq.cat!=='all'?btn('Clear',{act:'hlp-clear-faq',sm:1,kind:'ghost'}):''}<span class="muted sm" role="status" aria-live="polite">${list.length===n?`${n} questions`:`${list.length} of ${n} questions`}</span></div>
  <div class="seg" role="group" aria-label="Filter by topic" style="margin:0 0 8px;flex-wrap:wrap">${cats}</div>
  ${list.length?list.map(f=>{const open=!!H5.faq.open[f.id];return `<div class="faq"><button id="faq-b-${f.id}" aria-expanded="${open}" ${open?`aria-controls="faq-a-${f.id}"`:''} data-act="hlp-toggle" data-id="${f.id}"><span>${esc(f.q)}<span class="muted sm" style="display:block;font-weight:500">${esc(HLP_CATS[f.cat])}</span></span>${ico(open?'chevd':'chev',16)}</button>${open?`<div class="ans" id="faq-a-${f.id}" role="region" aria-labelledby="faq-b-${f.id}"><p style="margin:0 0 8px">${esc(f.a)}</p><p class="sm muted" style="margin:0 0 8px">PRD: ${esc(f.src)}</p>${f.go.length?`<div class="pacts">${f.go.map(([p])=>H5go(p)).join('')}</div>`:''}</div>`:''}</div>`}).join(''):`<div class="empty"><b>No question matches “${esc(q)}”</b>Clear the search, pick another topic, or ask the assistant.</div>`}</section>`;
}
function hlpChatHtml(){
 const log=H5.chat.log;
 return `<section class="panel"><div class="ph"><div><h3>Help assistant (sample, answers from the FAQ and the PRD, no AI call)</h3><p class="q">It matches your words against the questions on this page. Nothing leaves your browser.</p></div>${log.length?btn('Clear',{act:'hlp-clear-chat',sm:1,kind:'ghost'}):''}</div>
  <div id="hlp-log" class="h5-log" role="log" aria-live="polite" aria-label="Conversation with the help assistant">${log.length?log.map(hlpMsgHtml).join(''):`<div class="msg b">Ask a question in your own words, for example “who can approve a bulk upload”. I will find the closest answer in the FAQ and link to the screen. If I do not know, I will say so.</div>`}</div>
  <form data-h5form="chat" class="h5-form" autocomplete="off"><label class="vh" for="hlp-chat">Ask the help assistant</label><input id="hlp-chat" type="text" placeholder="Ask a question" value="${esc(H5.chat.draft)}" maxlength="300"><button class="btn primary" type="submit">Ask</button></form>
  <div class="pacts" style="margin-top:10px"><span class="muted sm">Try:</span>${HLP_SAMPLES.map((q,i)=>btn(q,{act:'hlp-ask',id:'s:'+i,sm:1,kind:'ghost'})).join('')}</div></section>`;
}
pages.help=()=>{
 return head({crumb:'Support / Help',answer:`Find an answer in ${HLP_FAQ.length} questions, take the ${H5TOUR.length}-step tour, or ask the assistant.`,sub:'Plain-language answers about roles, approvals, bulk upload, tiers, the cost program, notifications and evidence. The assistant works from the same FAQ.',actions:btn('Start the demo tour',{act:'tour-start',kind:'primary',icon:'play'})})
  +`<div class="cols" style="margin-top:22px">${hlpFaqHtml()}<div class="stack">${hlpChatHtml()}<section class="panel"><div class="ph"><div><h3>Demo tour</h3><p class="q">${H5TOUR.length} steps through the main screens with sample data.</p></div></div><ol style="margin:0 0 12px;padding-left:20px;display:grid;gap:3px;font-size:14px">${H5TOUR.map(s=>`<li>${esc(s.t)}</li>`).join('')}</ol>${btn('Start the demo tour',{act:'tour-start',kind:'primary',sm:1,icon:'play'})}</section></div></div>`;
};

/* ------- demo tour: a floating card that moves between real screens ------- */
const H5TOUR=[
 {page:'cxo',t:'Start with the answer',x:'The Executive scorecard opens on one sentence: spend against budget, verified savings and how many Tier 0 systems meet their standard. Every tile opens its detail.'},
 {page:'inventory',t:'Everything OmniOps found',x:'The Asset inventory has a tab for each type of asset. Each asset shows its owner, cost and how fresh and complete its evidence is. Search or filter any column.'},
 {page:'stale',t:'Stale review is a decision, not an action',x:'Assets that look unused are proposed here. Approving one only records a governance label. Nothing is stopped, resized or deleted.'},
 {page:'approvals',t:'One inbox for decisions',x:'Every decision that needs a person lands here with its exact scope, evidence and expiry. Switch person at the top right: nobody can approve their own request.'},
 {page:'imports',t:'Bulk uploads with approval and evidence',x:'Update many assets from a spreadsheet. It is checked, previewed, approved by someone else, applied, and can be undone. The original file and the log are kept.'},
 {page:'tiers',t:'Tiers and standards',x:'Each system has a tier from 0 to 3 and a checklist for it. A missing proof reads Unknown and counts as not meeting the standard. Hand a gap to an owner from here.'},
 {page:'programs',t:'Cost program',x:'Cost-saving work is handed to owners and tracked. A saving counts only after an L5, who is not the owner, confirms it against billing.'},
 {page:'mcp',t:'Which tools agents may use',x:'The MCP repository lists the tool servers agents may call. A different administrator reviews each one, and agents only ever get the read tools.'},
 {page:'usage',t:'How OmniOps is doing',x:'A report on the tool itself over 30, 90 or 365 days: assets tracked, incidents covered, and how many recommendations were approved and implemented.'},
 {page:'help',t:'Ask when you are stuck',x:'Search the FAQ or ask the assistant. It answers from the FAQ, links to the right screen and says so when it does not know. That is the end of the tour.'}
];
function H5tourPaint(){
 let el=$('#h5tour');
 if(!H5.tour.on){el&&el.remove();return}
 const i=H5.tour.i,s=H5TOUR[i],n=H5TOUR.length;
 if(!el){el=document.createElement('div');el.id='h5tour';document.body.appendChild(el)}
 el.className='tour';el.setAttribute('role','dialog');el.setAttribute('aria-modal','false');el.setAttribute('aria-labelledby','h5t-t');el.setAttribute('aria-describedby','h5t-x');
 el.innerHTML=`<p class="sm muted" style="margin:0 0 6px">Demo tour, step ${i+1} of ${n} · SAMPLE data</p>${meter([{p:(i+1)/n*100,c:'var(--series)'}],`Step ${i+1} of ${n}`)}<h2 id="h5t-t">${esc(s.t)}</h2><p id="h5t-x">${esc(s.x)}</p><div class="pacts"><button class="btn sm" data-act="tour-back" ${i===0?'aria-disabled="true" data-why="This is the first step."':''}>Back</button><button class="btn sm primary" id="h5t-next" data-act="tour-next">${i===n-1?'Finish':'Next'}</button><button class="btn sm ghost" data-act="tour-close">Close tour</button></div>`;
}
function H5tourGo(i){
 H5.tour.i=i;
 go(H5TOUR[i].page,{after:()=>{H5tourPaint();const b=$('#h5t-next');b&&b.focus()}});
}
function H5tourClose(){H5.tour.on=false;H5tourPaint();const m=$('#h1');m&&m.focus({preventScroll:true})}

/* ================================================================ How OmniOps is doing ================================================================ */
const USG_DAYS=730,USG_KEYS=['added','updated','deleted','total','detected','covered','missed','created','approved','pr','merged','files','given','approvedAll','implemented'];
let USG_CACHE=null;
/* Sample daily series, seeded so it is the same every time. Counts follow the definitions in PRD USG-002 to USG-008. */
function usgDays(){
 if(USG_CACHE)return USG_CACHE;
 const r=rng(20261208),g=()=>{let s=0;for(let i=0;i<12;i++)s+=r();return s-6};
 const pois=l=>{if(l>30)return Math.max(0,Math.round(l+Math.sqrt(l)*g()));const L=Math.exp(-l);let k=0,p=1;do{k++;p*=r()}while(p>L);return k-1};
 const bin=(n,p)=>{if(n>40)return Math.max(0,Math.min(n,Math.round(n*p+Math.sqrt(n*p*(1-p))*g())));let k=0;for(let i=0;i<n;i++)if(r()<p)k++;return k};
 const end=new Date();end.setHours(0,0,0,0);const out=[];
 for(let d=0;d<USG_DAYS;d++){
  const dt=new Date(end.getTime()-(USG_DAYS-1-d)*864e5),wd=dt.getDay(),w=wd===0||wd===6?.55:1,t=d/(USG_DAYS-1),x={dt};
  x.added=pois((8+8*t)*w);x.updated=pois((170+90*t)*w);x.deleted=pois(4.4*(1+.25*Math.sin(d/17))*(.7+.3*w));
  x.total=pois(2.4-.8*t);x.detected=bin(x.total,.78+.14*t);x.missed=x.total-x.detected;x.covered=bin(x.detected,.45+.38*t);
  x.files=pois((330+190*t)*w);x.given=pois((3+2.4*t)*w);
  x.created=bin(x.given,.6);x.approved=bin(x.created,.5+.15*t);x.pr=bin(x.approved,.94);x.merged=bin(x.pr,.66+.14*t);
  const advApproved=bin(x.given-x.created,.5);x.approvedAll=x.approved+advApproved;x.implemented=x.merged+bin(advApproved,.55);
  out.push(x);
 }
 return USG_CACHE=out;
}
const usgFm=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
function usgSum(from,to){const o={};USG_KEYS.forEach(k=>o[k]=0);const D_=usgDays();for(let i=from;i<to;i++)USG_KEYS.forEach(k=>o[k]+=D_[i][k]);return o}
function usgTotals(range,back=0){return usgSum(USG_DAYS-back-range,USG_DAYS-back)}
function usgBuckets(range){
 const n={30:6,90:9,365:12}[range],lo=USG_DAYS-range,D_=usgDays();
 return Array.from({length:n},(_,b)=>{const a=lo+Math.floor(b*range/n),z=lo+Math.floor((b+1)*range/n),s=usgSum(a,z);s.from=D_[a].dt;s.to=D_[z-1].dt;s.lab=range===365?s.to.toLocaleDateString('en-US',{month:'short'}):usgFm(s.to);s.rng=usgFm(s.from)+' to '+usgFm(s.to);return s});
}
const usgPct=(a,b)=>b?Math.round(a/b*100):0;
const usgPts=(cur,prev,range)=>{const d=cur-prev;return d===0?`unchanged on the previous ${range} days`:`${d>0?'up':'down'} ${Math.abs(d)} point${Math.abs(d)===1?'':'s'} on the previous ${range} days`};
function usgSummary(bk,key,name){const v=bk.map(b=>b[key]),lo=Math.min(...v),hi=Math.max(...v);return `${name} per period: lowest ${N(lo)}, highest ${N(hi)}, latest ${N(v[v.length-1])}, across ${bk.length} periods.`}
function usgLine(bk,key,name,color){return chart({key:'usg-c-'+key,type:'line',title:name,summary:usgSummary(bk,key,name),labels:bk.map(b=>b.lab),series:[{name,values:bk.map(b=>b[key]),color}],area:true,endLabel:true,legend:false,h:170,yMin:0,fmt:N,tick:v=>N(Math.round(v))})}
function usgFunnel(rows){return hbar(rows.map((r,i)=>({label:r[0],value:r[1],text:`${N(r[1])}${i?` (${usgPct(r[1],rows[i-1][1])}%)`:''}`})),{max:Math.max(rows[0][1],1)})}
function usgTable(label,cols,bk,fn){return tbl({label,cols:cols.map(h=>({h,num:h!=='Period'})),rows:bk.map(b=>({cells:[esc(b.rng),...fn(b).map(v=>N(v))]}))})}
function usgSection(key,title,q,visual,table,extra=''){
 return `<section class="panel" style="margin-top:22px"><div class="ph" style="flex-wrap:wrap"><div><h3>${title}</h3><p class="q">${q}</p></div><div class="acts" style="display:flex;gap:8px;flex-wrap:wrap">${tableBtn(key)}${btn('Export CSV',{act:'usg-export',id:key,sm:1,icon:'download'})}</div></div>${TV[key]?table:visual}${extra}</section>`;
}
pages.usage=()=>{
 const range=H5.usg.range,bk=usgBuckets(range),T=usgTotals(range),P=usgTotals(range,range);
 const cov=usgPct(T.covered,T.total),covP=usgPct(P.covered,P.total),imp=usgPct(T.implemented,T.approvedAll),impP=usgPct(P.implemented,P.approvedAll);
 const seg=`<div class="seg" role="group" aria-label="Time range">${[30,90,365].map(d=>`<button data-act="usg-range" data-id="${d}" aria-pressed="${range===d}">${d} days</button>`).join('')}</div>`;
 const notCov=T.detected-T.covered;
 const incRows=bk.map(b=>{const nc=b.detected-b.covered;return `<div class="usg-row" role="listitem"><span class="nm">${esc(b.lab)}</span>${meter([{p:usgPct(b.covered,b.total),c:'var(--ok)'},{p:usgPct(nc,b.total),c:'var(--series)'},{p:usgPct(b.missed,b.total),c:'var(--bad)'}],`${b.rng}: ${b.covered} covered, ${nc} detected without a runbook, ${b.missed} missed, of ${b.total} incidents`)}<span class="val"><b>${usgPct(b.covered,b.total)}%</b> <span class="muted sm">${b.covered} of ${b.total}</span></span></div>`}).join('');
 const sw_=c=>`<i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c}"></i>`;
 const incVisual=`<div class="leg" style="margin:0 0 10px"><span>${sw_('var(--ok)')}Covered by a runbook or automation <b>${N(T.covered)}</b></span><span>${sw_('var(--series)')}Detected, no runbook or automation <b>${N(notCov)}</b></span><span>${sw_('var(--bad)')}Missed <b>${N(T.missed)}</b></span></div><div class="usg-rows" role="list" aria-label="Incident coverage by period">${incRows}</div><p class="chart-sum">Each bar is one period and shows its share of incidents. Left to right: covered, detected only, missed. Counts are in the table view.</p>`;
 const fixes=[['Created',T.created],['Approved',T.approved],['PRs opened',T.pr],['Merged',T.merged]];
 const revs=[['Given',T.given],['Approved',T.approvedAll],['Implemented',T.implemented]];
 return head({crumb:'Command / How OmniOps is doing',answer:`In the last ${range} days OmniOps covered ${cov}% of ${N(T.total)} incidents with a runbook or automation, and ${imp}% of the recommendations people approved were implemented.`,sub:'A report on the tool itself: what it tracked, what it caught, and what people did with its suggestions. SAMPLE data: real usage is not collected yet.',actions:btn('Export CSV',{act:'usg-export',id:'all',icon:'download'})})
  +`<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:18px"><span class="sm muted" id="usg-rl">Time range</span>${seg}<span class="muted sm">Compared with the ${range} days before.</span></div>`
  +ledger([
   {l:'Net new assets',v:`${T.added-T.deleted>=0?'+':''}${N(T.added-T.deleted)}`,n:`${N(T.added)} added, ${N(T.deleted)} deleted, ${N(T.updated)} updated`},
   {l:'Incidents covered',v:`${cov}%`,n:`${N(T.covered)} of ${N(T.total)}, ${N(T.missed)} missed. ${usgPts(cov,covP,range)}`,viz:meter([{p:cov,c:'var(--ok)'},{p:usgPct(notCov,T.total),c:'var(--series)'},{p:usgPct(T.missed,T.total),c:'var(--bad)'}],`${cov}% of incidents covered`)},
   {l:'Automated fixes merged',v:N(T.merged),n:`of ${N(T.created)} proposed; ${N(T.approved)} approved by a person`,viz:meter([{p:usgPct(T.merged,T.created),c:'var(--ok)'}],`${T.merged} of ${T.created} proposed fixes merged`)},
   {l:'Implementation rate',v:`${imp}%`,n:`${N(T.implemented)} of ${N(T.approvedAll)} approved. ${usgPts(imp,impP,range)}`,viz:meter([{p:imp,c:'var(--ok)'}],`${imp}% of approved recommendations implemented`)}])
  +usgSection('usg-assets','Assets tracked','Assets added, updated and deleted in each period. Each chart has its own scale because the counts differ a lot.',
    `<div class="h5-grid3"><div><h4 class="usg-h">Added: <b>${N(T.added)}</b></h4>${usgLine(bk,'added','Assets added','var(--series)')}</div><div><h4 class="usg-h">Updated: <b>${N(T.updated)}</b></h4>${usgLine(bk,'updated','Assets updated','var(--ok)')}</div><div><h4 class="usg-h">Deleted: <b>${N(T.deleted)}</b></h4>${usgLine(bk,'deleted','Assets deleted','var(--bad)')}</div></div>`,
    usgTable('Assets added, updated and deleted by period',['Period','Added','Updated','Deleted','Net new'],bk,b=>[b.added,b.updated,b.deleted,b.added-b.deleted]))
  +usgSection('usg-incidents','Incidents covered','Of the incidents reported by your incident tool, how many OmniOps detected, and how many of those a runbook or automation covered.',incVisual,
    usgTable('Incident coverage by period',['Period','Incidents','Detected','Covered','Missed'],bk,b=>[b.total,b.detected,b.covered,b.missed]))
  +usgSection('usg-fixes','Automated fixes','How far suggested code fixes got. A person approves before any pull request, and merging follows your own repository rules.',
    `<div class="cols even"><div><h4 class="usg-h">Funnel for the last ${range} days</h4><p class="sm muted" style="margin:-4px 0 8px">Created, approved by a person, pull requests opened after approval, merged. Brackets show the share of the step before.</p>${usgFunnel(fixes)}<p class="chart-sum">Merged is ${usgPct(T.merged,T.created)}% of created and ${usgPct(T.merged,T.approved)}% of approved.</p></div><div><h4 class="usg-h">Merged per period: <b>${N(T.merged)}</b></h4>${usgLine(bk,'merged','Fixes merged','var(--ok)')}</div></div>`,
    usgTable('Automated fixes by period',['Period','Created','Approved','Pull requests','Merged'],bk,b=>[b.created,b.approved,b.pr,b.merged]))
  +usgSection('usg-reviews','Files reviewed and recommendations','Files OmniOps reviewed, the recommendations it gave, and how many a person approved and the team implemented.',
    `<div class="cols even"><div><h4 class="usg-h">Given, approved, implemented</h4><p class="sm muted" style="margin:-4px 0 8px">Brackets show the share of the step before.</p>${usgFunnel(revs)}${callout('plain',`<b>Implementation rate ${imp}%.</b> ${N(T.implemented)} of ${N(T.approvedAll)} approved recommendations were implemented. Approval rate: ${usgPct(T.approvedAll,T.given)}% of the ${N(T.given)} given.`)}</div><div><h4 class="usg-h">Files reviewed: <b>${N(T.files)}</b></h4>${usgLine(bk,'files','Files reviewed','var(--series)')}</div></div>`,
    usgTable('Files reviewed and recommendations by period',['Period','Files reviewed','Given','Approved','Implemented'],bk,b=>[b.files,b.given,b.approvedAll,b.implemented]))
  +H5sec('What each number means','Definitions (PRD USG-002 to USG-008). They are the same on every screen and in the export.',H5ul([
   '<b>Asset added</b>: an asset seen for the first time, by discovery or by an approved bulk upload. <b>Updated</b>: an existing asset whose recorded value changed. A run that finds no change counts nothing. <b>Deleted</b>: an asset confirmed removed by a full read, never one that was merely missing from one scan.',
   '<b>Incident</b>: one reported in your incident tool. <b>Detected</b>: OmniOps raised or linked it. <b>Covered</b>: detected, and a runbook or automation matched it. <b>Missed</b>: reported by the tool but not detected in time. Covered is a share of all incidents.',
   '<b>Recommendation created</b> (automated fix): a code-fix recommendation. <b>Approved</b>: a person approved it. <b>Pull request created</b>: opened after approval, never before. <b>Merged</b>: merged by people under your repository rules.',
   '<b>Recommendation given</b>: published to a person, advisory or code. <b>Implemented after approval</b>: approved first, then merged, or marked done with evidence. <b>Implementation rate</b> = implemented ÷ approved.']))
  .replace('<section class="panel">','<section class="panel" style="margin-top:22px">');
};
function usgCsv(key){
 const range=H5.usg.range,bk=usgBuckets(range),head_=['Period','Period start','Period end'];
 const sets={'usg-assets':[['Added','added'],['Updated','updated'],['Deleted','deleted']],'usg-incidents':[['Incidents','total'],['Detected','detected'],['Covered by runbook or automation','covered'],['Missed','missed']],'usg-fixes':[['Recommendations created','created'],['Approved by a person','approved'],['Pull requests created after approval','pr'],['Merged','merged']],'usg-reviews':[['Files reviewed','files'],['Recommendations given','given'],['Approved by a person','approvedAll'],['Implemented after approval','implemented']]};
 const cols=key==='all'?Object.values(sets).flat():sets[key];
 return csv([['SAMPLE data. Last '+range+' days.'],[...head_,...cols.map(c=>c[0])],...bk.map(b=>[b.rng,b.from.toISOString().slice(0,10),b.to.toISOString().slice(0,10),...cols.map(c=>b[c[1]])])]);
}

/* ===================================================================== actions ===================================================================== */
function H5ask(text){
 text=String(text||'').trim();
 if(!text){toast('Type a question first.');return}
 H5.chat.log.push({from:'u',text});H5.chat.log.push(hlpReply(text));H5.chat.draft='';
 if(H5.chat.log.length>40)H5.chat.log=H5.chat.log.slice(-40);
 S._keep=1;render();const l=$('#hlp-log');if(l)l.scrollTop=l.scrollHeight;const i=$('#hlp-chat');i&&i.focus();
}
const A5={
 'abt-tab':t=>{S.tab.about=t.dataset.id;S._keep=1;render()},
 'hlp-toggle':t=>{const id=t.dataset.id;H5.faq.open[id]=!H5.faq.open[id];S._keep=1;render()},
 'hlp-cat':t=>{H5.faq.cat=t.dataset.id;S._keep=1;render()},
 'hlp-clear-faq':()=>{H5.faq.q='';H5.faq.cat='all';S._keep=1;render();const i=$('#hlp-q');i&&i.focus()},
 'hlp-clear-chat':()=>{H5.chat.log=[];S._keep=1;render()},
 'hlp-ask':t=>{const [k,v]=t.dataset.id.split(':');H5ask(k==='s'?HLP_SAMPLES[+v]:HLP_FAQ.find(f=>f.id===v).q)},
 'hlp-faq':t=>{const id=t.dataset.id;H5.faq.q='';H5.faq.cat='all';H5.faq.open[id]=true;S._keep=1;render();const b=$('#faq-b-'+id);if(b){b.scrollIntoView({block:'center'});b.focus()}},
 'tour-start':()=>{H5.tour.on=true;H5tourGo(0)},
 'tour-next':()=>{if(H5.tour.i>=H5TOUR.length-1){H5tourClose();toast('Tour finished. Open Help any time to take it again.');return}H5tourGo(H5.tour.i+1)},
 'tour-back':()=>{if(H5.tour.i>0)H5tourGo(H5.tour.i-1)},
 'tour-close':()=>H5tourClose(),
 'usg-range':t=>{H5.usg.range=+t.dataset.id;S._keep=1;render();const b=$(`[data-act="usg-range"][data-id="${H5.usg.range}"]`);b&&b.focus()},
 'usg-export':t=>{const k=t.dataset.id;download('omniops-scorecard-'+(k==='all'?'all':k.replace('usg-',''))+'.csv',usgCsv(k));audit(uname(S.uid),'Exported CSV','omniops-scorecard','Sample data, '+H5.usg.range+' days');toast('Exported (sample data).')}
};
document.addEventListener('input',e=>{const t=e.target;if(t&&t.id==='hlp-q'){H5.faq.q=t.value;S._keep=1;render()}else if(t&&t.id==='hlp-chat')H5.chat.draft=t.value});
document.addEventListener('submit',e=>{const f=e.target.closest&&e.target.closest('[data-h5form="chat"]');if(!f)return;e.preventDefault();H5ask($('#hlp-chat').value)});
document.addEventListener('keydown',e=>{
 const tb=e.target.closest&&e.target.closest('[data-tabs="about"] [role="tab"]');
 if(tb&&['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
  e.preventDefault();const ks=ABT_TABS.map(x=>x[0]);let i=ks.indexOf(tb.dataset.id);
  i=e.key==='Home'?0:e.key==='End'?ks.length-1:(i+(e.key==='ArrowRight'?1:-1)+ks.length)%ks.length;
  S.tab.about=ks[i];S._keep=1;render();const n=$('#abt-tab-'+ks[i]);n&&n.focus();return;
 }
 if(H5.tour.on){
  if(e.key==='Escape'&&!OV.length&&!$('.cmdk')&&!S.menu){H5tourClose();return}
  if(e.target.closest&&e.target.closest('#h5tour')){
   if(e.key==='ArrowRight'){e.preventDefault();A5['tour-next']()}
   else if(e.key==='ArrowLeft'){e.preventDefault();A5['tour-back']()}
  }
 }
});
