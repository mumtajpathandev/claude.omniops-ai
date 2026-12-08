'use strict';
/* ---------- navigation ---------- */
const NAV=[
 ['Command',[['cxo','Executive scorecard','insights'],['usage','How OmniOps is doing','trend'],['trends','Trends and team views','trend'],['dashboard','Master dashboard','dash'],['insights','Executive insights','insights'],['activity','Activity','bell']]],
 ['Operations',[['inventory','Asset inventory','box'],['topology','Asset topology','network'],['health','Health and logs','pulse'],['monitoring','Monitoring','monitor']]],
 ['Intelligence',[['finops','FinOps and cost','coins'],['commit','Commitment coverage','coins'],['ai-review','AI engineering review','spark'],['security','Security and governance','shield']]],
 ['Governance',[['stale','Stale assets','clock'],['programs','Cost program','coins'],['tiers','Tier compliance','shield'],['ownership','Ownership and tagging','user'],['approvals','Approval Centre','checkc'],['progress','Progress','trend'],['reports','Reports','file'],['licences','Licences','clock'],['renewreplace','Renew or replace','layers']]],
 ['People',[['people','People directory','user'],['teams','Teams','layers'],['teamhealth','Team data health','checkc']]],
 ['Platform',[['agents','Agent Operations Center','bot'],['catalog','Data catalog','layers'],['mcp','MCP repository','plug'],['imports','Bulk uploads','file'],['integrations','Integrations','plug'],['platform','Platform operations','server'],['admin','Admin control center','gear'],['supportaccess','Support access','lock']]],
 ['Support',[['about','About','info'],['glossary','Glossary','file'],['access','Why can\u2019t I do this?','lock'],['help','Help','q']]]
];
const TITLES=Object.fromEntries(NAV.flatMap(g=>g[1]).map(([id,l,i])=>[id,{l,i}]));TITLES.dataset={l:'Data set',i:'box'};

function navBadge(id){
  if(id==='approvals'){const n=mine().length;return n?`<span class="badge">${n}<span class="vh"> need you</span></span>`:''}
  if(id==='programs'){const n=D.initiatives.filter(i=>i.status==='delivered'&&can('program.confirm',{i}).ok).length;return n?`<span class="badge">${n}<span class="vh"> to confirm</span></span>`:''}
  if(id==='imports'){const n=D.imports.filter(i=>i.state==='PENDING'&&can('import.approve',{i}).ok).length;return n?`<span class="badge">${n}<span class="vh"> need you</span></span>`:''}
  if(id==='integrations'){const n=allSources().filter(s=>s.status!=='ok').length;return n?`<span class="badge soft">${n}<span class="vh"> need attention</span></span>`:''}
  return '';
}
function navHtml(){
  if(plt12On())return plt12Nav();   /* Operator console has its own navigation (DEC-39) */
  return `<div class="brand"><span class="mark" aria-hidden="true">${ico('layers',16)}</span>OmniOps AI</div>`+NAV.map(([g,items])=>`<div class="ngroup" role="group" aria-labelledby="ng-${g}"><div class="gt" id="ng-${g}">${g}</div>${items.map(([id,l,i])=>`<a class="nlink" href="#${id}" data-act="go" data-go="${id}" ${S.page===id?'aria-current="page"':''}>${ico(i,18)}<span>${l}</span>${navBadge(id)}</a>`).join('')}</div>`).join('');
}
function topHtml(){
  if(plt12On())return plt12Top();
  const u=me(),n=mine().length;
  return `<button class="iconbtn menubtn" data-act="menu" aria-label="Navigation menu" aria-controls="nav" aria-expanded="${$('#nav')?$('#nav').classList.contains('open'):false}">${ico('more',20)}</button>
  <button class="cmdbtn" data-act="cmdk" aria-label="Search or jump to anything">${ico('search',16)}<span>Search assets, pages and actions</span><kbd>Ctrl K</kbd></button><div class="grow"></div>
  <span class="sample" title="All data in this prototype is invented sample data.">${ico('info',14)}<span>SAMPLE <span class="long">data</span></span></span>
  <button class="iconbtn fbbtn" data-act="fb-open" aria-label="Report a problem or suggest a change" title="Report a problem or suggest a change">${ico('alert',20)}</button>
  <div style="position:relative"><button class="iconbtn" data-act="theme" aria-haspopup="menu" aria-expanded="${S.menu==='theme'}" aria-label="Colour theme: ${themeLabel()}" title="Colour theme: ${themeLabel()}">${ico('theme',20)}</button>${S.menu==='theme'?themePop():''}</div>
  <button class="iconbtn" data-act="rail" aria-label="Decisions for you${n?`, ${n} waiting`:''}" aria-pressed="${S.rail}">${ico('checkc',20)}${n?`<span class="badge">${n}</span>`:''}</button>
  <div style="position:relative"><button class="who" data-act="who" aria-haspopup="menu" aria-expanded="${S.menu==='who'}" aria-label="${esc(u.name)}, ${esc(u.role)}. Switch demo user"><span class="av" aria-hidden="true">${esc(u.name.split(' ').map(x=>x[0]).join(''))}</span><span class="nm">${esc(u.name)} · ${esc(u.role)}</span>${ico('chevd',14)}</button>${S.menu==='who'?whoPop():''}</div>`;
}
function whoPop(){
  return `<div class="pop" role="menu" aria-label="Switch demo user"><p>Demo only. Switch person to see how permissions change what you can do.</p>${USERS.map(u=>`<button class="opt" role="menuitemradio" aria-checked="${u.id===S.uid}" data-act="user" data-id="${u.id}"><span class="av" aria-hidden="true">${esc(u.name.split(' ').map(x=>x[0]).join(''))}</span><span><b style="display:block;font-size:14px">${esc(u.name)} · ${u.role}</b><span class="muted sm">${esc(u.title)}</span></span>${u.id===S.uid?ico('check',16):''}</button>`).join('')}${plt12Demo()}</div>`;
}
function railHtml(){
  const m=mine(),w=waitingOn(),c=a=>`<button class="rcard" data-act="go" data-go="approvals" data-sel="${esc(a.id.replace(/^STALE:/,''))}" data-appr="${esc(a.id)}"><b>${esc(a.title)}</b><span>${esc(actionTypeLabel(a))} · ${urgent(a)?'<span class="urgent">'+esc(fmtLeft(a.expiresAt))+' left</span>':esc(fmtLeft(a.expiresAt))+' left'}</span></button>`;
  return `<div class="in"><div style="display:flex;justify-content:space-between;align-items:center"><h2>Needs you</h2><button class="iconbtn" data-act="rail" aria-label="Close panel">${ico('x')}</button></div><p class="sm muted" style="margin:4px 0 0">Viewing as ${esc(me().name)} (${me().role}).</p>
  <h3>Decide now · ${m.length}</h3>${m.length?m.slice(0,6).map(c).join(''):'<p class="sm muted">Nothing is waiting for you.</p>'}
  <h3>Waiting on others · ${w.length}</h3>${w.length?w.map(c).join(''):'<p class="sm muted">None of your requests are waiting.</p>'}
  <div style="margin-top:14px">${btn('Open Approval Centre',{act:'go',attrs:'data-go="approvals"',sm:1,icon:'ext'})}</div></div>`;
}

/* ---------- heading levels: pages mix h3/h4 without h2; give assistive tech a gap-free outline ---------- */
function normHeadings(root,start){
  const hs=$$('h1,h2,h3,h4,h5,h6',root);if(!hs.length)return;
  const lv=[...new Set(hs.map(h=>+h.tagName[1]))].sort((a,b)=>a-b),map=Object.fromEntries(lv.map((l,i)=>[l,start+i]));
  hs.forEach(h=>{const n=+h.tagName[1],e=map[n];if(e!==n)h.setAttribute('aria-level',e);else h.removeAttribute('aria-level')});
}
/* ---------- repeated row actions ("Open", "Review", "Confirm" x10): add the row's name so each button is unique to a screen reader ---------- */
function nameRowActions(root){
  const rows=$$('tbody tr, .li, .rcard',root),cnt={};
  const btns=rows.flatMap(r=>$$('button:not([aria-label]),a[href]:not([aria-label])',r).map(b=>[b,r]));
  btns.forEach(([b])=>{const t=b.textContent.trim().replace(/\s+/g,' ');if(t)cnt[t]=(cnt[t]||0)+1});
  btns.forEach(([b,r])=>{
    const t=b.textContent.trim().replace(/\s+/g,' ');if(!t||cnt[t]<2||b.closest('th'))return;
    const lead=r.matches('tr')?(r.querySelector('td:first-child .rowlink')||r.querySelector('td:first-child b')||r.querySelector('td:first-child')||r):(r.querySelector('.rowlink,b,strong')||r.firstElementChild||r);
    let c=(lead.cloneNode(true));c.querySelectorAll('svg,.vh,button').forEach(x=>x.remove());c=c.textContent.trim().replace(/\s+/g,' ').slice(0,60);
    if(c&&c!==t)b.setAttribute('aria-label',t+': '+c);
  });
}
/* ---------- render ---------- */
let lastFocus=null;
function render(){
  const active=document.activeElement,fid=active&&active.id,fsel=active&&active.dataset&&active.dataset.input;
  const st=active&&active.selectionStart;
  const scrollY=window.scrollY;
  chartReset();
  const keep=S._keep;S._keep=false;
  $('#nav').innerHTML=navHtml();
  $('#top').innerHTML=topHtml();
  const rail=$('#rail'),rl=S.rail&&!plt12On();rail.className='rail'+(rl?' open':'');rail.innerHTML=rl?railHtml():'';   /* no tenant decisions in the Operator console */
  $('#main-in').innerHTML=plt12Page();normHeadings($('#main-in'),1);nameRowActions($('#main-in'));
  document.title=plt12DocTitle()||`${(TITLES[S.page]||{l:'OmniOps AI'}).l} · OmniOps AI (sample data)`;
  drawCharts();refreshOverlays();
  if(fid&&$('#'+fid)){const e=$('#'+fid);e.focus();if(st!=null&&e.setSelectionRange)try{e.setSelectionRange(st,st)}catch(x){}}
  else if(fsel&&$(`[data-input="${fsel}"]`)&&active.tagName!=='BODY'){const e=$(`[data-input="${fsel}"]`);e.focus&&e.focus()}
  if(keep)window.scrollTo(0,scrollY);
}
function go(page,o={}){
  if(!pages[page])return;
  const changed=page!==S.page;
  if(o.filter!==undefined)S.filter=o.filter;else if(changed)S.filter=null;
  if(o.sel!=null)applySel(page,o.sel);
  S.page=page;S.menu=null;
  if(changed||o.sel!=null){
    while(OV.length)closeOverlay();
    try{if(location.hash!=='#'+page)history.pushState(null,'','#'+page)}catch(x){/* sandboxed frame: routing still works in memory */}
    S.nav=true;render();window.scrollTo(0,0);const h=$('#h1');h&&h.focus({preventScroll:true});
  }else render();
  document.body.classList.remove('navopen');$('#nav').classList.remove('open');
  if(o.after)o.after();
}
function applySel(page,sel){
  if(page==='stale')S.sel.stale=sel,S.staleF='all';
  else if(page==='approvals'){S.sel.approvals=sel.startsWith('STALE:')?sel:(approvals().find(a=>a.id==='STALE:'+sel)?'STALE:'+sel:sel);S.apprF='all'}
  else if(page==='ai-review')S.sel['ai-review']=sel;
  else if(page==='inventory'){S.tab.inventory='all';dtState('inv-all').q=sel||'';dtState('inv-all').page=0}
  else if(page==='dataset')S.sel.dataset=sel
  else if(page==='topology'){S.graph.sel=sel;S.graph.edge=null}

  else if(page==='integrations')setTimeout(()=>{if(allSources().some(s=>s.id===sel))drawer('Source details',()=>srcDrawerBody(sel))},30);
  else if(page==='agents'){if(sel.startsWith('run-'))setTimeout(()=>drawer('Run '+sel,()=>runDrawerBody(sel)),30)}
}
window.addEventListener('popstate',()=>{let p='';try{p=location.hash.slice(1)}catch(x){}if(pages[p]&&p!==S.page){S.page=p;S.filter=null;while(OV.length)closeOverlay();render()}});

/* ---------- CSV exports ---------- */
const EXPORTS={
 dashboard:['omniops-summary',()=>[['Metric','Value'],['Assets discovered',ESTATE.total],['Healthy',ESTATE.healthy],['Needs review',ESTATE.review],['Unknown',ESTATE.unknown],['Potential savings per month (estimate)',potential()],['Realized savings per month (verified)',REALIZED.monthly],['Decisions pending',approvals().length],['Note','Sample data']]],
 sources:['omniops-sources',()=>[['Source','Category','Last collection','Next expected','Source timestamp','Coverage %','Status'],...allSources().map(s=>[s.name,s.cat,s.last,s.next,s.obs,s.cov,s.status])]],
 inventory:['omniops-inventory',()=>[['Asset','Type','Business unit','Environment','Criticality','Health','Monthly cost USD','Evidence coverage %'],...ASSETS.filter(inScope).map(a=>[a.name,a.type,a.bu,a.env,a.crit,a.health,a.cost,a.cov])]],
 ledger:['omniops-savings-ledger',()=>[['Asset','Business unit','Measure','Monthly USD','Basis','Confidence'],...STALE.filter(c=>c.state==='APPROVED_STALE').map(c=>[c.name,c.bu,'Potential (estimate)',c.savings.monthly,c.savings.rate,c.savings.conf]),['Verified in billing','All','Realized (verified)',REALIZED.monthly,REALIZED.source,'Verified']]],
 recs:['omniops-recommendations',()=>[['Id','Title','Domain','Asset','Severity','Gate reached','Confidence %'],...RECS.map(r=>[r.id,r.title,r.domain,r.asset,r.sev,GATES[Math.min(r.stage,GATES.length-1)][0],r.conf])]],
 clusters:['omniops-error-clusters',()=>[['Cluster','Service','Severity','Events','Likely cause','Confidence %'],...CLUSTERS.map(c=>[c.t,c.svc,c.sev,c.n,c.cause,c.conf])]],
 incidents:['omniops-incidents',()=>[['Incident','Service','Severity','Duration','Status','Started','Owner','Summary'],...ALL_INC.map(i=>[i.id,i.svc,i.sev,i.dur,i.st,i.started,i.owner,i.note])]],
 audit:['omniops-audit-events',()=>[['Time','Actor','Action','Target','Note','Correlation ID'],...D.audit.map(e=>[e.t,e.actor,e.action,e.target,e.note,e.cor])]],
 approvals:['omniops-approvals',()=>[['Id','Request','Type','Requested by','Time left'],...approvals().map(a=>[a.id,a.title,actionTypeLabel(a),uname(a.requestedBy),fmtLeft(a.expiresAt)])]],
 runs:['omniops-agent-runs',()=>[['Run','Agent','State','Trigger','Started','Duration','Correlation ID'],...RUNS.map(r=>[r.id,agentOf(r.agent).name,r.state,r.trigger,r.start,r.dur,r.cor])]],
 'stale-history':['omniops-stale-decisions',()=>[['Asset','State','Time','Actor','Action','Note'],...STALE.flatMap(c=>c.history.map(h=>[c.name,STATE_LABEL[c.state],h[0],h[1],h[2],h[3]]))]]
};
function doExport(k){const e=EXPORTS[k];if(!e){toast('Nothing to export here.');return}
  download(e[0]+'.csv',csv(e[1]()));audit(uname(S.uid),'Exported CSV',e[0],'Sample data');toast('Downloaded '+e[0]+'.csv')}

/* ---------- command palette ---------- */
function openCmdk(){
  if($('.cmdk'))return;
  const prev=document.activeElement,scrim=document.createElement('div');scrim.className='scrim';
  const el=document.createElement('div');el.className='cmdk';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Search and jump');
  el.innerHTML=`<input id="cmdq" role="combobox" aria-label="${plt12On()?'Search tenants, pages and actions':'Search assets, pages and actions'}" aria-expanded="true" aria-controls="cmdl" aria-autocomplete="list" placeholder="${plt12On()?'Search tenants, pages and actions':'Search assets, pages and actions'}" autocomplete="off"><ul id="cmdl" role="listbox" aria-label="Results"></ul><div id="cmdn" class="vh" role="status" aria-live="polite"></div><footer><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></footer>`;
  document.body.append(scrim,el);
  let items=[],idx=0;
  const close=()=>{el.remove();scrim.remove();document.removeEventListener('keydown',kd,true);prev&&document.contains(prev)&&prev.focus()};
  const build=q=>{
    q=q.toLowerCase().trim();const hit=s=>!q||s.toLowerCase().includes(q);
    if(plt12On()){items=plt12Cmd(q);idx=0;paint();return}   /* operators search console pages and tenant names only, never assets */
    const pg=Object.entries(TITLES).filter(([id,t])=>hit(t.l)).map(([id,t])=>({g:'Workspaces',l:t.l,k:'Open',run:()=>go(id)}));
    const as=q?ASSETS.filter(a=>hit(a.name+' '+a.type+' '+a.owner)).slice(0,6).map(a=>({g:'Assets',l:a.name,k:a.type,run:()=>{go('inventory',{sel:''});drawer(a.name,()=>assetDrawerBody(a.id))}})):[];
    const st=q?STALE.filter(c=>hit(c.name)).slice(0,3).map(c=>({g:'Stale records',l:c.name,k:STATE_LABEL[c.state],run:()=>go('stale',{sel:c.id})})):[];
    const ac=[['Review my pending approvals','approvals'],['Export audit events','export:audit'],['Show sources that need attention','integrations']].filter(a=>hit(a[0])).map(a=>({g:'Actions',l:a[0],k:'',run:()=>a[1].startsWith('export:')?doExport(a[1].slice(7)):go(a[1])}));
    items=[...pg,...as,...st,...ac];idx=0;paint();
  };
  const paint=()=>{
    let g='';$('#cmdl').innerHTML=items.length?items.map((it,i)=>{const h=it.g!==g?`<li class="grp" role="presentation">${it.g}</li>`:'';g=it.g;return h+`<li role="option" id="co${i}" data-i="${i}" aria-selected="${i===idx}">${esc(it.l)}<span class="k">${esc(it.k)}</span></li>`}).join(''):'<li class="grp" role="presentation">No matches. Try an asset name or a page.</li>';
    $('#cmdn').textContent=items.length?items.length+' '+plural(items.length,'result')+'. Use the arrow keys to move.':'No matches.';
    const a=$('#co'+idx);a&&(a.scrollIntoView({block:'nearest'}),$('#cmdq').setAttribute('aria-activedescendant','co'+idx));
  };
  const pick=i=>{const it=items[i];if(!it)return;close();it.run()};
  function kd(e){
    if(!$('.cmdk'))return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
    else if(e.key==='ArrowDown'){e.preventDefault();idx=Math.min(items.length-1,idx+1);paint()}
    else if(e.key==='ArrowUp'){e.preventDefault();idx=Math.max(0,idx-1);paint()}
    else if(e.key==='Enter'){e.preventDefault();pick(idx)}
    else if(e.key==='Tab'){e.preventDefault()}
  }
  document.addEventListener('keydown',kd,true);
  scrim.onclick=close;$('#cmdl').onclick=e=>{const li=e.target.closest('[data-i]');li&&pick(+li.dataset.i)};
  $('#cmdq').oninput=e=>build(e.target.value);build('');$('#cmdq').focus();
}

/* ---------- dashboard view helpers ---------- */
function markDirty(){S.dirty=true}
function newViewId(){return 'v'+Date.now().toString(36)}
function currentView(){return viewById(S.viewId)}
function ensureCustom(){const v=currentView();if(v&&v.std){/* editing a standard view works on a copy until saved */}}
function saveCurrent(name){
  let v=VIEWS.custom.find(x=>x.id===S.viewId);
  if(!v){v={id:newViewId(),name:name||'My view',w:[]};VIEWS.custom.push(v)}
  v.w=S.layout.map(x=>({...x}));S.viewId=v.id;S.dirty=false;saveViews();audit(uname(S.uid),'Saved dashboard view',v.name,'');return v;
}

/* ---------- actions ---------- */
const A={
 go:t=>{const d=t.dataset;go(d.go||d.id,{sel:d.sel!=null&&d.sel!==''?d.sel:null,filter:d.dim?{dim:d.dim,val:d.val,lab:d.lab}:undefined})},
 drill:t=>{const d=t.dataset;if(d.dim==='family'){S.tab.inventory=d.val;S.filter=null;S._keep=1;render();return}const f={dim:d.dim,val:d.val,lab:d.lab};if(d.go)go(d.go,{filter:f});else{S.filter=f;render()}},
 'dt-sort':t=>{const st=dtState(t.dataset.id),k=t.dataset.k;if(!st.sort||st.sort.k!==k)st.sort={k,dir:'asc'};else if(st.sort.dir==='asc')st.sort.dir='desc';else st.sort=null;st.page=0;S._keep=1;render()},
 'dt-dir':t=>{const st=dtState(t.dataset.id);if(st.sort){st.sort.dir=st.sort.dir==='asc'?'desc':'asc';S._keep=1;render()}},
 'dt-clear':t=>{const st=dtState(t.dataset.id);st.q='';st.cq={};st.page=0;S._keep=1;render()},
 'dt-page':t=>{const st=dtState(t.dataset.id);st.page=Math.max(0,st.page+(+t.dataset.d));S._keep=1;render()},
 'dt-export':t=>{const x=DTX[t.dataset.id];if(!x)return;download(x.name+'.csv',csv([x.cols.map(c=>c.h),...x.rows.map(r=>x.cols.map(c=>dtT(c,r)))]));audit(uname(S.uid),'Exported CSV',x.name,x.rows.length+' rows, as filtered');toast('Downloaded '+x.name+'.csv ('+x.rows.length+' rows).')},
 incf:t=>{S.incF=t.dataset.id;S._keep=1;render()},
 clearf:()=>{S.filter=null;render()},
 'sel-stale':t=>{S.sel.stale=t.dataset.id;S._keep=1;render()},
 'sel-appr':t=>{S.sel.approvals=t.dataset.id;S._keep=1;render()},
 'sel-rec':t=>{S.sel['ai-review']=t.dataset.id;S._keep=1;render()},
 'sel-cluster':t=>{S.sel.health=t.dataset.id;S._keep=1;render()},
 stalef:t=>{S.staleF=t.dataset.id;render()},
 apprf:t=>{S.apprF=t.dataset.id;render()},
 feedf:t=>{S.feed=t.dataset.id;render()},
 tab:t=>{const [p,k]=t.dataset.id.split(':');S.tab[p]=k;render()},
 basis:t=>{S.basis=t.dataset.id;S._keep=1;render()},
 obs:t=>{S.obsSrc=t.dataset.id;S._keep=1;render()},
 ctable:t=>{const k=t.dataset.id;TV[k]=!TV[k];S._keep=1;render()},
 export:t=>doExport(t.dataset.id),
 menu:()=>{const o=$('#nav').classList.toggle('open');document.body.classList.toggle('navopen',o);const b=$('.menubtn');b&&b.setAttribute('aria-expanded',o);if(o){const f=$('#nav .nlink[aria-current=page]')||$('#nav .nlink');f&&f.focus()}},
 cmdk:()=>openCmdk(),
 rail:()=>{S.rail=!S.rail;render()},
 who:()=>{S.menu=S.menu==='who'?null:'who';render();if(S.menu){const f=$('.pop .opt[aria-checked="true"]');f&&f.focus()}},
 user:t=>{S.uid=t.dataset.id;S.menu=null;audit('Demo','Switched demo user',uname(S.uid),'');render();toast(`Now viewing as ${me().name} (${me().role}).`);const b=$('.who');b&&b.focus()},
 closeov:()=>closeOverlay(),
 /* governance */
 's-initiate':t=>staleAct('initiate',t.dataset.id),'s-protect':t=>staleAct('protect',t.dataset.id),'s-approve':t=>staleAct('approve',t.dataset.id),'s-reject':t=>staleAct('reject',t.dataset.id),
 's-withdraw':t=>staleAct('withdraw',t.dataset.id),'s-unlock':t=>staleAct('unlock',t.dataset.id),'s-revoke':t=>staleAct('revoke',t.dataset.id),
 'a-approve':t=>apprAct('approve',t.dataset.id),'a-reject':t=>apprAct('reject',t.dataset.id),'a-defer':t=>apprAct('defer',t.dataset.id),'a-evid':t=>apprAct('evid',t.dataset.id),'a-assign':t=>apprAct('assign',t.dataset.id),
 /* agents */
 'ag-open':t=>drawer('Agent details',()=>agentDrawerBody(t.dataset.id)),
 'run-open':t=>drawer('Run '+t.dataset.id,()=>runDrawerBody(t.dataset.id)),
 'ag-run':t=>{const p=can('agent.control');if(!p.ok){toast(p.reason);return}runNow(t.dataset.id);render();toast('Run queued. It will appear in Runs.')},
 'ag-pause':t=>{const p=can('agent.control');if(!p.ok){toast(p.reason);return}const a=agentOf(t.dataset.id);a.status=a.status==='paused'?'active':'paused';audit(uname(S.uid),a.status==='paused'?'Paused agent':'Resumed agent',a.name,'');render();toast(a.status==='paused'?`${a.name} paused. Scheduled runs are skipped.`:`${a.name} resumed.`)},
 'ag-rerun':t=>{const p=can('agent.control');if(!p.ok){toast(p.reason);return}const a=agentOf(t.dataset.id);
   formDialog({title:'Re-run '+a.name,intro:'<p class="sm muted" style="margin:0 0 14px">Use this when collected data does not match the source. The run is read-only, is recorded with your reason, and cannot delete anything. Repeated reads are de-duplicated.</p>',fields:[{id:'m',label:'What should it read?',type:'select',options:[['inc','Changes since the last successful run (retry)'],['from','Changes since a time I choose'],['full','Everything (full read)']]},{id:'from',label:'If you chose a time: re-read from (for example, Dec 6 18:00)',hint:'Only used for “Changes since a time I choose”.'},{id:'why',label:'Why are you re-running? (kept in the audit record)',required:'Describe the discrepancy so the next person understands.'}],confirm:'Start re-run',onSubmit:v=>{if(v.m==='from'&&!v.from){toast('Enter the time to re-read from.');return false}runNow(a.id,{mode:v.m,from:v.from,reason:v.why});render();toast(v.m==='full'?'Full read queued. It may take longer and use more of the source API quota.':'Re-run queued. It appears in Runs.')}})},
 'run-export':t=>{const r=RUNS.find(x=>x.id===t.dataset.id),a=agentOf(r.agent);download(r.id+'-audit.csv',csv([['Field','Value'],['Run',r.id],['Agent',a.name+' v'+a.v],['State',r.state],['Trigger',r.trigger],['Correlation ID',r.cor],['Tool calls',r.calls],['Tokens',r.tokens],...r.steps.map(s=>['Step: '+s[0],s[1]])]));toast('Audit record downloaded.')},
 'sched-edit':t=>{const p=can('admin.edit');if(!p.ok){toast(p.reason);return}const a=agentOf(t.dataset.id);formDialog({title:'Schedule and retries for '+a.name,intro:'<p class="sm muted" style="margin:0 0 14px">If a run fails, it is retried as set here. After the last attempt the job stops until its next scheduled run, which resumes from the last successful run. Access problems such as an expired token are not retried until someone renews access.</p>',fields:[{id:'c',label:'Cadence',type:'select',options:[['Every 15 minutes','Every 15 minutes'],['Hourly','Hourly'],['Every 6 hours','Every 6 hours'],['Daily 02:00','Daily 02:00'],['Weekly','Weekly']],val:a.sched},{id:'m',label:'Attempts after a failure (including the first)',type:'select',options:[1,2,3,4,5,6].map(x=>[String(x),String(x)]),val:String(a.retry.max)},{id:'g',label:'Wait between attempts (minutes)',type:'select',options:[1,2,5,10,15,30].map(x=>[String(x),String(x)]),val:String(a.retry.gap)},{id:'b',label:'Wait pattern',type:'select',options:[['Fixed','Same wait every time'],['Exponential','Doubling each time']],val:a.retry.backoff}],confirm:'Save',onSubmit:v=>{a.sched=v.c;a.retry={max:+v.m,gap:+v.g,backoff:v.b};audit(uname(S.uid),'Changed schedule and retry policy',a.name,v.c+'; '+retryText(a));render();toast('Saved. '+retryText(a)+'.')}})},
 logf:t=>{S.logLvl=t.dataset.id;render()},
 'run-logs':t=>{const r=RUNS.find(x=>x.id===t.dataset.id);const L=r.logs||(r.logs=mkLogs(r));download(r.id+'-logs.txt',L.filter(l=>!l.note).map(l=>`${l.t} ${l.lv} ${l.m}`).join('\n'),'text/plain');audit(uname(S.uid),'Downloaded run logs',r.id,'');toast('Logs downloaded.')},
 'admin-edit':()=>{const p=can('admin.edit');toast(p.ok?'Rule editor is not part of this prototype.':p.reason)},
 /* sources */

 'at-new':t=>{if(t.closest('[role=dialog],dialog,.dlg'))closeOverlay();const p=can('data.define');if(!p.ok){toast(p.reason);return}const tp=ATPL[t.dataset.id]||ATPL.blank,srcs=allSources();
   const tpls=[['redis','Redis cluster'],['search','Search cluster'],['queue','Message queue'],['blank','Blank']];
   formDialog({title:'Define an asset type',intro:'<p class="sm muted" style="margin:0 0 10px">Teach OmniOps a new kind of asset, such as a Redis cluster. It gets its own tab with the columns you choose, and takes part in health, cost, topology and stale review like any asset.</p><div class="pacts" style="margin-bottom:12px">'+tpls.map(([k,l])=>btn(k==='blank'?'Blank':'Start from '+l.toLowerCase(),{act:'at-new',id:k,sm:1})).join('')+'</div>',fields:[
    {id:'name',label:'Name of the asset type',type:'text',val:tp.name,required:'Give the asset type a name.',ph:'For example, Redis cluster'},
    {id:'src',label:'Where it is discovered',type:'select',options:srcs.map(s=>[s.name,s.name+' ('+s.cat+')']),val:srcs[0].name},
    {id:'ident',label:'How to recognise one',type:'text',val:tp.ident,ph:'Resource type, tag or label',hint:'The collector uses this to pick matching resources.'},
    {id:'attrs',label:'Details to show, one per line as “name: type”',hint:'Types: '+FTYPES.join(', '),val:tp.attrs,rows:5,required:'Add at least one detail.'},
    {id:'costmap',label:'How to find its cost',type:'text',val:tp.costmap,ph:'Billing tag or resource type'},
    {id:'show',label:'Where it appears in the inventory',type:'select',options:[['own','Its own tab'],...FAMS.filter(f=>INV[f[0]]&&!INV[f[0]].custom&&f[0]!=='other').map(f=>[f[0],'Inside the '+f[1]+' tab'])],val:'own'},
    {id:'freq',label:'How often to discover it',type:'select',options:AFREQ_OPTS,val:AREC.custom.rec,hint:'Recommended: '+AREC.custom.rec+'. '+AREC.custom.note},
    {id:'expected',label:'How many do you expect?',type:'select',options:EXPECT_OPTS,val:'1000',hint:'Used to estimate how many source calls an hour this needs.'},
    {id:'stale',label:'Can it be reviewed as stale?',type:'select',options:[['Yes','Yes, with L5 approval'],['No','No, never stale']],val:tp.stale}
   ],confirm:'Define asset type',onSubmit:v=>{
    const key='x-'+slug(v.name);
    if(!slug(v.name)||CUSTOM_ATYPES.some(c=>c.label.toLowerCase()===v.name.toLowerCase())||assetTypeNames().some(n=>n.toLowerCase()===v.name.toLowerCase())){toast('An asset type with this name already exists. Choose another name.');return false}
    const at=parseFields(v.attrs);if(!at){toast('Each detail must look like “name: type”. Types: '+FTYPES.join(', ')+'.');return false}
    const fc=freqCheck(v.show==='own'?'custom':v.show,v.freq,+v.expected);if(!fc.ok){toast(fc.msg);return false}
    const own=v.show==='own',c={key,label:v.name,fam:own?key:v.show,own,source:v.src,ident:v.ident,costmap:v.costmap,attrs:at,stale:v.stale,status:'running'};
    CUSTOM_ATYPES.push(c);registerAssetType(c);ATF[c.fam]=ATF[c.fam]&&!own?ATF[c.fam]:{freq:v.freq,expected:+v.expected};audit(uname(S.uid),'Defined asset type',c.label,c.source+'; '+(own?'own tab':'inside '+v.show));
    if(own)S.tab.inventory=key;go('inventory');toast(c.label+' defined. The first discovery is reading everything now.'+(fc.msg?' '+fc.msg:''));setTimeout(()=>discoverAssetType(c),1200);
   }})},
 'at-freq':t=>{const p=can('data.define');if(!p.ok){toast(p.reason);return}const k=t.dataset.id,cur=getATF(k),r=arec(k);
   formDialog({title:'Discovery settings',intro:`<p class="sm muted" style="margin:0 0 12px">Recommended: <b>${esc(r.rec)}</b>. Fastest safe: every ${r.min} minute${r.min>1?'s':''}. ${esc(r.note)}</p>`,fields:[
    {id:'freq',label:'How often to discover it',type:'select',options:AFREQ_OPTS,val:cur.freq},
    {id:'mode',label:'Freshness mode',type:'select',options:FMODES,val:cur.mode||'balanced',hint:'Balanced keeps data fresh while staying inside the source limits and the platform’s resource budget. It slows down when the source or platform is busy and speeds up again when load drops.'},
    {id:'expected',label:'How many do you expect?',type:'select',options:EXPECT_OPTS,val:String(cur.expected)}],confirm:'Save settings',onSubmit:v=>{
    const fc=freqCheck(AREC[k]?k:'custom',v.freq,+v.expected);if(!fc.ok){toast(fc.msg);return false}
    ATF[k]={freq:v.freq,expected:+v.expected,mode:v.mode};audit(uname(S.uid),'Changed discovery settings',k,cur.freq+' ('+(cur.mode||'balanced')+') to '+v.freq+' ('+v.mode+')');render();toast('Discovery set to '+v.freq.toLowerCase()+'. '+(fc.msg||'The next run uses the new schedule.'))}})},
 'ds-open':t=>drawer('Data type',()=>dsDrawerBody(t.dataset.id)),
 'ds-data':t=>{const d=dsById(t.dataset.id);closeOverlay();d.go?go(d.go):go('dataset',{sel:d.id})},
 'ds-run':t=>{const p=can('agent.control');if(!p.ok){toast(p.reason);return}runDataset(t.dataset.id)},
 'ds-dash':t=>{const d=dsById(t.dataset.id);registerDatasetWidget(d);if(!S.layout.some(x=>x.id==='ds-'+d.id)){S.layout.push({id:'ds-'+d.id,size:'m'});S.dirty=true}S.custom=true;closeOverlay();go('dashboard');toast(d.name+' added to your dashboard. Save the view to keep it.')},
 'ds-new':t=>{const p=can('data.define');if(!p.ok){toast(p.reason);return}const tp=DTPL[t.dataset.id]||DTPL.blank,srcs=allSources();
   formDialog({title:'Define a data type',intro:'<p class="sm muted" style="margin:0 0 14px">OmniOps reads this data from a connected source. Collection is read-only. The first run reads everything; later runs read only what changed.</p>',fields:[
    {id:'name',label:'Name',type:'text',val:tp.name,required:'Give the data type a name.',ph:'For example, Application logs'},
    {id:'kind',label:'Kind of data',type:'select',options:DKINDS.map(x=>[x,x]),val:tp.kind},
    {id:'src',label:'Where it comes from',type:'select',options:[...srcs.map(s=>[s.name,s.name+' ('+s.cat+')']),['__later','A source I will connect later']],val:tp.source},
    {id:'scope',label:'What to read',type:'text',val:tp.scope,ph:'For example, indexes prod-*, errors only',hint:'Narrower is cheaper and safer.'},
    {id:'fields',label:'Fields, one per line as “name: type”',hint:'Types: '+FTYPES.join(', '),val:tp.fields,rows:5,required:'Add at least one field.'},
    {id:'link',label:'Which assets does it describe?',type:'select',options:[['','Nothing in particular'],['any','Any asset'],...assetTypeNames().map(x=>[x,x])],val:'',hint:'Linked data shows up on each asset and can be searched by asset.'},
    {id:'freq',label:'How often to discover it',type:'select',options:FREQS.map(x=>[x,x]),val:tp.freq},
    {id:'full',label:'Full read to catch removed records',type:'select',options:[['Weekly','Weekly'],['Monthly','Monthly'],['Never','Only the first run and manual reads']],val:'Weekly'},
    {id:'att',label:'Attempts after a failure',type:'select',options:[1,2,3,4,5,6].map(x=>[String(x),String(x)]),val:'3'},
    {id:'gap',label:'Wait between attempts (minutes)',type:'select',options:[1,2,5,10,15,30].map(x=>[String(x),String(x)]),val:'5'},
    {id:'ret',label:'Keep for (days)',type:'select',options:[14,30,90,180,400].map(x=>[String(x),String(x)]),val:tp.retention},
    {id:'acc',label:'Who can see it',type:'select',options:[['Everyone, within their scope','Everyone, within their scope'],['Engineering and above','Engineering and above'],['Administrators only','Administrators only']],val:'Everyone, within their scope'}
   ],confirm:'Define data type',onSubmit:v=>{
    const id=v.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    if(!id||DATASETS.some(x=>x.id===id||x.name.toLowerCase()===v.name.toLowerCase())){toast('A data type with this name already exists. Choose another name.');return false}
    const fs=parseFields(v.fields);
    if(!fs){toast('Each field must look like “name: type”. Types: '+FTYPES.join(', ')+'.');return false}
    const later=v.src==='__later';
    const d={id,name:v.name,kind:v.kind,source:later?'Not connected yet':v.src,scope:v.scope,fields:fs,freq:v.freq,link:v.link,full:v.full,attempts:+v.att,gap:+v.gap,retention:+v.ret,access:v.acc,owner:me().name,records:null,last:null,status:'new',created:'Just now by '+me().name,runs:[]};
    DATASETS.push(d);audit(uname(S.uid),'Defined data type',d.name,d.source+'; '+d.freq);render();toast(d.name+' defined.'+(later?' Connect its source in Integrations, then run it.':' The first run is reading everything now.'));
    if(!later)setTimeout(()=>runDataset(d.id),700);
   }})},
 'src-open':t=>drawer('Source details',()=>srcDrawerBody(t.dataset.id)),
 'src-test':t=>{toast('Testing connection…');setTimeout(()=>{const s=allSources().find(x=>x.id===t.dataset.id);toast(s.status==='error'?'Test failed: the access token is expired.':'Connection works. Read access confirmed.')},700)},
 'src-fix':t=>{const s=allSources().find(x=>x.id===t.dataset.id);if(s.status==='error'){const p=can('admin.edit');if(!p.ok){toast(p.reason);return}}
   s.status='ok';s.last='just now';s.next='in 58 min';s.obs='just now';s.cov=Math.max(s.cov,88);s.note='';audit(uname(S.uid),s.status==='ok'?'Renewed or retried source':'',s.name,'');render();toast(`${s.name} is collecting again.`)},
 'src-connect':t=>{const [name,cat]=t.dataset.id.split('|');formDialog({title:'Connect '+name,intro:`<p class="sm muted" style="margin:0 0 12px">OmniOps will ask for the narrowest read-only access. You approve it in ${esc(name)}.</p>${kv([['Category',esc(cat)],['Access requested','Read-only inventory and health']])}<div style="height:12px"></div>`,fields:[],ack:'I am allowed to authorize this connection for my organization.',confirm:'Connect',onSubmit:()=>{D.extraSources.push({id:'x'+Date.now(),name,cat,last:'just now',next:'in 58 min',obs:'just now',cov:40,status:'partial',note:'First collection is running. Coverage grows as discovery completes.',quota:3});audit(uname(S.uid),'Connected source',name,'');S.tab.integrations='connected';render();toast(name+' connected. First collection is running.')}})},
 'asset-open':t=>drawer(t.dataset.id,()=>assetDrawerBody(t.dataset.id)),
 'anom-open':t=>{const a=ANOM.find(x=>x.id===t.dataset.id);drawer(a.t,()=>`<div class="pacts" style="margin-bottom:12px">${pill(a.st==='New'?'warn':'neutral',a.st)}</div>${kv([['Change',esc(a.d)],['Business unit',esc(a.bu)],['Likely cause',esc(a.why)],['Confidence',esc(a.conf)]])}<p class="sm muted">A likely cause is a hypothesis, not a confirmed finding.</p>`)},
 'inc-open':t=>{const i=ALL_INC.find(x=>x.id===t.dataset.id);drawer(i.id+' · '+i.svc,()=>`<div class="pacts" style="margin-bottom:12px">${pill(SEV_KIND[i.sev],i.sev)}<span class="muted sm">${esc(i.st)} · ${esc(i.dur)}</span></div><p>${esc(i.note)}</p>${i.svc==='payments-api'?callout('plain','Related: error cluster "Timeouts calling payments-db" started 4 minutes after release 2026.12.1.')+btn('Open error cluster',{act:'go',attrs:'data-go="health"',sm:1,icon:'ext'}):''}<p class="sm muted">Incident records come from PagerDuty. OmniOps does not change them.</p>`)},
 /* topology */
 gnode:t=>{S.graph.sel=S.graph.sel===t.dataset.id?null:t.dataset.id;S.graph.edge=null;S._keep=1;render()},
 gedge:t=>{S.graph.edge=S.graph.edge===t.dataset.id?null:t.dataset.id;S.graph.sel=null;S._keep=1;render()},
 'graph-clear':()=>{S.graph.sel=null;S.graph.edge=null;S._keep=1;render()},
 /* AI review */
 'rec-request':t=>{const r=RECS.find(x=>x.id===t.dataset.id),p=can('rec.request');if(!p.ok){toast(p.reason);return}
   formDialog({title:'Request pull request approval',intro:`<p class="sm muted" style="margin:0 0 14px">This asks an approver to allow a <b>code-only</b> pull request for “${esc(r.title)}”. Nothing is created until they approve the exact change.</p>`,fields:[{id:'why',label:'Note for the approver (optional)'}],confirm:'Send request',onSubmit:v=>{
     const id='PR-'+String(190+APPROVALS.length).padStart(4,'0');
     APPROVALS.push({id,kind:'pr',title:'Create code pull request: '+r.title,repo:r.repo||'platform/'+r.asset,files:r.files||['config/'+r.asset+'.yaml'],rec:r.id,state:'PENDING',requestedBy:S.uid,expiresAt:NOW0+72*36e5,evidence:r.why,payload:shash(id+r.id).slice(0,12)});r.pr=id;audit(uname(S.uid),'Requested PR approval',r.title,id);render();toast('Request sent. It appears in the Approval Centre.')}})},
 'rec-ack':t=>{const r=RECS.find(x=>x.id===t.dataset.id);r.ack=true;audit(uname(S.uid),'Acknowledged advisory',r.title,'');render();toast('Acknowledged.')},
 remind:t=>{const [w,who]=t.dataset.id.split('|');audit(uname(S.uid),'Sent reminder',w,'To '+who);toast('Reminder sent to '+who+'.')},
 /* dashboard views */
 'v-custom':()=>{S.custom=true;render()},
 'v-done':()=>{if(S.dirty&&!confirmLeave())return;S.custom=false;render()},
 'v-save':()=>{const v=currentView();if(v&&v.std){formDialog({title:'Save as a new view',fields:[{id:'n',label:'View name',required:'Give the view a name.'}],confirm:'Save view',onSubmit:x=>{saveCurrent(x.n);render();toast('View saved.')}})}else{saveCurrent();render();toast('View saved.')}},
 'v-default':()=>{if(S.dirty||currentView().std){/* standard views can be defaults too */}VIEWS.def=S.viewId;saveViews();render();toast('This view is now your default.')},
 'v-dup':()=>{const v=currentView(),c={id:newViewId(),name:(v.name.replace(' (standard)','')+' copy'),w:S.layout.map(x=>({...x}))};VIEWS.custom.push(c);saveViews();S.viewId=c.id;S.dirty=false;render();toast('Duplicated as “'+c.name+'”.')},
 'v-share':()=>{const p=can('view.share');if(!p.ok){toast(p.reason);return}formDialog({title:'Share this view',intro:'<p class="sm muted" style="margin:0 0 14px">People see the layout only. Each widget still shows only the data they are allowed to see.</p>',fields:[{id:'w',label:'Share with',type:'select',options:[['Platform team','Platform team'],['Governance','Governance'],['Everyone in my organization','Everyone in my organization']]}],confirm:'Share view',onSubmit:v=>{audit(uname(S.uid),'Shared dashboard view',currentView().name,v.w);toast('Shared with '+v.w+'.')}})},
 'v-reset':()=>{selectView(VIEWS.def&&viewById(VIEWS.def)?'std:executive':'std:executive');render();toast('Reset to the Executive view.')},
 'w-add':t=>{S.layout.push({id:t.dataset.id,size:'m'});markDirty();render()},
 'w-move':t=>{const [id,d]=t.dataset.id.split('|'),i=S.layout.findIndex(x=>x.id===id),j=i+(+d);if(j<0||j>=S.layout.length)return;[S.layout[i],S.layout[j]]=[S.layout[j],S.layout[i]];markDirty();S._keep=1;render();const b=$(`[data-wid="${id}"] [data-id="${id}|${d}"]`);b&&b.focus()},
 'w-size':t=>{const x=S.layout.find(q=>q.id===t.dataset.id);x.size=SIZES[(SIZES.indexOf(x.size)+1)%SIZES.length];markDirty();S._keep=1;render()},
 'w-remove':t=>{const id=t.dataset.id,i=S.layout.findIndex(x=>x.id===id),it=S.layout[i];S.layout.splice(i,1);markDirty();render();toast((WCAT[id][0])+' removed.',()=>{S.layout.splice(i,0,it);render()})}
};
function confirmLeave(){return true}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const dis=e.target.closest('[aria-disabled="true"]');
  if(dis){e.preventDefault();e.stopPropagation();const w=dis.dataset.why;if(w)toast(w);return}
  if(document.body.classList.contains('navopen')&&!e.target.closest('#nav,.menubtn'))A.menu();
  if(S.menu&&!e.target.closest('.pop')&&!e.target.closest('[data-act="who"],[data-act="theme"]')){S.menu=null;render()}
  const t=e.target.closest('[data-act]');if(!t)return;
  if(t.matches('a'))e.preventDefault();
  const f=A[t.dataset.act];if(f){if(t.matches('.scrim'))return f(t);f(t)}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' '){
    const r=e.target.closest&&e.target.closest('tr[data-act]');
    if(r&&e.target===r){e.preventDefault();const f=A[r.dataset.act];f&&f(r)}
    const g=e.target.closest&&e.target.closest('g[data-act]');
    if(g&&e.target===g){e.preventDefault();const f=A[g.dataset.act];f&&f(g)}
  }
  if(e.key==='Escape'&&document.body.classList.contains('navopen')&&!OV.length&&!$('.cmdk')){e.preventDefault();A.menu();const b=$('.menubtn');b&&b.focus();return}
  if(e.key==='Escape'){if(S.menu){const sel=S.menu==='theme'?'[data-act="theme"]':'.who';S.menu=null;render();const b=$(sel);b&&b.focus();return}if(OV.length&&!$('.cmdk')){closeOverlay();return}}
  const typing=/INPUT|TEXTAREA|SELECT/.test((e.target.tagName||''));
  if((e.key==='k'&&(e.ctrlKey||e.metaKey))||(e.key==='/'&&!typing&&!e.ctrlKey&&!e.metaKey)){e.preventDefault();openCmdk()}
});
document.addEventListener('change',e=>{
  const t=e.target,k=t.dataset&&t.dataset.input;if(!k)return;
  if(k==='scope-bu')S.scope.bu=t.value;
  else if(k==='scope-env')S.scope.env=t.value;
  else if(k==='scope-range')S.scope.range=+t.value;
  else if(k==='view'){selectView(t.value)}
  else if(k==='dt-size'){const st=dtState(t.dataset.id);st.size=+t.value;st.page=0}
  else if(k==='dt-msort'){const st=dtState(t.dataset.id);st.sort=t.value?{k:t.value,dir:(st.sort&&st.sort.dir)||'asc'}:null;st.page=0}
  else if(k==='tier-team'){TS.team=t.value}
  else if(k==='tier-crit'){TS.crit=t.value}
  else if(k==='graph-inf'){S.graph.inferred=t.checked;S.graph.edge=null}
  else if(k==='pref'){PREFS[t.dataset.id]=t.checked;toast('Preference saved.');return}
  else return;
  S._keep=1;render();
});
document.addEventListener('input',e=>{
  const t=e.target,k=t.dataset&&t.dataset.input;
  if(k==='dt-q'){const st=dtState(t.dataset.id);st.q=t.value;st.page=0;S._keep=1;render()}
  else if(k==='dt-col'){const st=dtState(t.dataset.id);st.cq[t.dataset.k]=t.value;st.page=0;S._keep=1;render()}
  else if(k==='market'){S.q.market=t.value;render()}
});
let rz;window.addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(drawCharts,120)});

/* ---------- data type runs ---------- */
function runDataset(id){
  const d=dsById(id);if(!d||d.status==='running')return;
  if(d.source==='Not connected yet'){toast('Connect a source first. Open Integrations.');return}
  const first=d.records==null,prev=d.runs[0];
  d.status='running';audit(uname(S.uid)||'System',first?'Started first discovery (full read)':'Started discovery (incremental)',d.name,'');render();
  setTimeout(()=>{const n=first?Math.round(20000+Math.random()*60000):Math.round(60+Math.random()*900);
    d.records=(d.records||0)+n;d.last='just now';d.status='ok';
    d.runs.unshift({id:'run-'+(48300+DATASETS.length*7+d.runs.length),mode:first?'Full':'Incremental',first,since:first?null:(prev?prev.at+' (previous successful run)':'previous run'),at:'just now',n});
    audit('Collector for '+d.name,first?'First discovery finished (full read)':'Discovery finished (incremental)',d.name,N(n)+' records');
    render();toast(`${d.name}: ${N(n)} records ${first?'read in full':'read since the previous run'}.`)},1500);
}
/* ---------- theme: System / Light / Dark (release 1.1) ---------- */
IC.theme='<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>';
const THEMES=[['system','System','Follows your device setting'],['light','Light','Always light'],['dark','Dark','Always dark']];
function themePref(){const v=store.get('omniops.theme','system');return v==='light'||v==='dark'?v:'system'}
function themeLabel(){return THEMES.find(t=>t[0]===themePref())[1]}
function applyTheme(v){const r=document.documentElement;if(v==='light'||v==='dark')r.setAttribute('data-theme',v);else r.removeAttribute('data-theme')}
function themePop(){
  const cur=themePref();
  return `<div class="pop themepop" role="menu" aria-label="Colour theme">${THEMES.map(([k,l,d])=>`<button class="opt" role="menuitemradio" aria-checked="${k===cur}" data-act="theme-set" data-id="${k}"><span><b style="display:block;font-size:14px">${l}</b><span class="muted sm">${d}</span></span>${k===cur?ico('check',16):''}</button>`).join('')}</div>`;
}
A.theme=()=>{S.menu=S.menu==='theme'?null:'theme';render();if(S.menu){const f=$('.themepop .opt[aria-checked="true"]');f&&f.focus()}};
A['theme-set']=t=>{const v=t.dataset.id;store.set('omniops.theme',v);applyTheme(v);S.menu=null;render();toast('Colour theme: '+themeLabel()+'.');const b=$('[data-act="theme"]');b&&b.focus()};
/* arrow-key movement inside the two small menus (menu pattern) */
document.addEventListener('keydown',e=>{
  const pop=e.target.closest&&e.target.closest('.pop[role=menu]');if(!pop)return;
  const items=$$('[role^=menuitem]',pop),i=items.indexOf(document.activeElement);if(i<0)return;
  let j=null;if(e.key==='ArrowDown')j=(i+1)%items.length;else if(e.key==='ArrowUp')j=(i-1+items.length)%items.length;else if(e.key==='Home')j=0;else if(e.key==='End')j=items.length-1;
  if(j!=null){e.preventDefault();items[j].focus()}
});
applyTheme(themePref());
/* printing always uses the light tokens (paper), then the chosen theme comes back */
window.addEventListener('beforeprint',()=>applyTheme('light'));
window.addEventListener('afterprint',()=>applyTheme(themePref()));
/* ---------- boot ---------- */
function seed(){
  const a=(actor,action,target,note,t)=>D.audit.push({t,actor,action,target,note,cor:cid()});
  a('Dara Mensah','Started stale request','legacy-reporting-job','No invocations in 41 days','Dec 3, 08:41');
  a('Stale Evidence Assessment v3.1.0','Published stale candidates','13 assets','Read-only run','Dec 3, 06:00');
  a('Elena Rossi','Approved','sandbox-gpu-pool','Evidence snapshot reviewed.','Dec 2, 16:20');
  a('Chen Wu','Marked Not stale / Protect','dr-replica-west','Disaster-recovery standby','Dec 2, 11:05');
  a('System','Source paused','Splunk logs','Access token expired','Dec 3, 05:12');
}
function boot(){
  Object.assign(A,A3,A4,A5,A6,A7,A8,A9,A10,A11,A12,A13,A14,A15);
  $('#app').innerHTML=`<a class="skip" href="#main-in" data-act="skipmain">Skip to content</a><div class="shell"><nav id="nav" class="nav" aria-label="Primary"></nav><div class="main"><header id="top" class="top"></header><main id="main" class="page"><div id="main-in"></div></main></div><aside id="rail" class="rail" aria-label="Decisions for you"></aside></div>`;
  toast('');$('#toast').innerHTML='';
  seed();selectView(VIEWS.def);
  let h='';try{h=location.hash.slice(1)}catch(x){}if(pages[h])S.page=h;
  S.rail=innerWidth>=1680;
  render();
}
A.skipmain=()=>{const m=$('#h1');m&&m.focus()};
boot();
