'use strict';
let HATN=0;
/* ---------- utilities ---------- */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=v=>Number(v).toLocaleString('en-US');
const usd=v=>'$'+Math.round(v).toLocaleString('en-US');
const usdK=v=>Math.abs(v)>=1e6?'$'+(v/1e6).toFixed(2)+'M':Math.abs(v)>=1e4?'$'+(v/1e3).toFixed(1)+'K':usd(v);
const pc=(v,d=1)=>Number(v).toFixed(d)+'%';
const plural=(n,a,b)=>n===1?a:(b||a+'s');
const mem={};
const store={
  get(k,d){try{const v=localStorage.getItem(k);if(v!=null)return JSON.parse(v)}catch(e){}return k in mem?mem[k]:d},
  set(k,v){mem[k]=v;try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
};
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function walk(seed,n,start,step,lo,hi,drift=0){const r=rng(seed);let v=start;return Array.from({length:n},()=>{v+=(r()-.5)*step+drift;v=Math.max(lo,Math.min(hi,v));return +v.toFixed(2)})}
function dayLabels(n){return Array.from({length:n},(_,i)=>new Date(2026,11,3-(n-1-i)).toLocaleDateString('en-US',{month:'short',day:'numeric'}))}
function shash(s){let a=2166136261,b=5381;for(const c of String(s)){a^=c.charCodeAt(0);a=Math.imul(a,16777619);b=(b*33)^c.charCodeAt(0)}return(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0')}
const cid=()=>'cor-'+Math.random().toString(16).slice(2,8);
function download(name,text,type='text/csv'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),500)}
function csv(rows){return rows.map(r=>r.map(x=>{let s=String(x==null?'':x);if(/^[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}).join(',')).join('\n')}

/* ---------- icons ---------- */
const IC={
dash:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
insights:'<path d="M4 19V5M4 19h16"/><path d="M8 15l3-4 3 2 4-6"/>',
pulse:'<path d="M3 12h4l2-6 4 12 2-6h6"/>',
monitor:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
box:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
network:'<circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="19" r="2.2"/><circle cx="19" cy="19" r="2.2"/><path d="M12 7.2v4M12 11.2l-6 5.6M12 11.2l6 5.6"/>',
spark:'<path d="M12 3l2 5.5L19.5 10 14 12l-2 5.5L10 12 4.5 10 10 8.5z"/><path d="M19 17v4M17 19h4"/>',
coins:'<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
shield:'<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
checkc:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
trend:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
plug:'<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4"/>',
gear:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
server:'<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h.01M7 17h.01"/>',
bot:'<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V5M9 13h.01M15 13h.01M9 16.5h6"/><circle cx="12" cy="4" r="1"/>',
bell:'<path d="M6 16V11a6 6 0 1112 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
chev:'<path d="M9 6l6 6-6 6"/>',chevd:'<path d="M6 9l6 6 6-6"/>',chevl:'<path d="M15 6l-6 6 6 6"/>',
x:'<path d="M6 6l12 12M18 6L6 18"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
more:'<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
download:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
play:'<path d="M7 5l12 7-12 7z"/>',pause:'<path d="M8 5v14M16 5v14"/>',
refresh:'<path d="M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5"/>',
ext:'<path d="M7 17L17 7M9 7h8v8"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
alert:'<path d="M12 4l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
check:'<path d="M5 12.5l4.5 4.5L19 7"/>',
xc:'<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
q:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 115 .9c0 1.6-2.5 1.8-2.5 3.6M12 17h.01"/>',
dot:'<circle cx="12" cy="12" r="4"/>',
sliders:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
layout:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12"/>',
history:'<path d="M3 12a9 9 0 109-9 9 9 0 00-7 3.5M3 4v4h4M12 7v5l3 2"/>',
pr:'<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v7.6M18 15.8V10a3 3 0 00-3-3h-3M14 4l-2.5 3 2.5 3"/>',
up:'<path d="M6 15l6-6 6 6"/>',
shieldx:'<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
layers:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
star:'<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z"/>',
share:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'
};
function ico(n,s=18){return `<svg class="i" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]||''}</svg>`}

/* ---------- small components ---------- */
const PK={good:['check','good'],warn:['alert','warn'],serious:['alert','serious'],crit:['xc','crit'],info:['info','info'],unk:['q','unk'],neutral:['dot','']};
function pill(kind,text){const [ic,cl]=PK[kind]||PK.neutral;return `<span class="pill ${cl}">${ico(ic,14)}${esc(text)}</span>`}
function trust({fresh,cov,state='ok'}){
  const cls=state==='warn'?'warn':state==='crit'?'crit':'';
  const dot=state==='warn'?'warn':state==='crit'?'crit':state==='unk'?'unk':'';
  return `<span class="trust"><span class="tdot ${dot}"></span><span class="vh">${state==='ok'?'Fresh':state==='unk'?'Unknown':'Needs attention'}: </span>${esc(fresh)}${cov!=null?` <span aria-hidden="true">·</span> <span class="cov ${cls}"><i style="width:${cov}%"></i></span><span>${cov}% covered</span>`:''}</span>`;
}
function spark(vals,color='var(--series)',w=76,h=24){
  const lo=Math.min(...vals),hi=Math.max(...vals),sp=hi-lo||1;
  const pts=vals.map((v,i)=>`${(i*(w-4)/(vals.length-1)+2).toFixed(1)},${(h-3-(v-lo)/sp*(h-6)).toFixed(1)}`).join(' ');
  const last=pts.split(' ').pop().split(',');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${color}" stroke="var(--panel)" stroke-width="2"/></svg>`;
}
function hbar(rows,o={}){
  const max=o.max||Math.max(...rows.map(r=>r.value),1);
  return `<div class="hb">${rows.map(r=>{
    const inner=`<span class="nm" title="${esc(r.label)}">${esc(r.label)}</span><span class="tr"><span class="bar ${r.hatch?'hatch':''}" style="width:${Math.max(1.5,r.value/max*100)}%;${r.color?`background-color:${r.color}`:''}"></span></span><span class="val">${esc(r.text!=null?r.text:o.fmt?o.fmt(r.value):N(r.value))}</span>`;
    const drill=r.dim||o.dim;
    return drill?`<button class="hbr" data-act="drill" data-dim="${esc(drill)}" data-val="${esc(r.key!=null?r.key:r.label)}" data-lab="${esc(r.label)}" ${o.go?`data-go="${o.go}"`:''} aria-label="${esc(r.label+': '+(r.text!=null?r.text:o.fmt?o.fmt(r.value):N(r.value))+'. Show details')}">${inner}</button>`:`<div class="hbr">${inner}</div>`;
  }).join('')}</div>`;
}
function stackbar(segs,o={}){
  const tot=segs.reduce((a,s)=>a+s.value,0)||1;
  const bar=segs.map(s=>{
    const st=`width:${s.value/tot*100}%;${s.hatch?'background:var(--hatch),var(--track)':`background:${s.color}`}`;
    return o.dim?`<button data-act="drill" data-dim="${o.dim}" data-val="${esc(s.key||s.label)}" data-lab="${esc(s.label)}" ${o.go?`data-go="${o.go}"`:''} style="${st}" tabindex="-1" aria-hidden="true" title="${esc(s.label+': '+N(s.value))}"></button>`:`<span style="${st}" title="${esc(s.label)}"></span>`;
  }).join('');
  const lg=segs.map(s=>{
    const sw=`<span class="sw ${s.hatch?'hatchsw':''}" style="${s.hatch?'':`background:${s.color}`}"></span>`;
    const inner=`${sw}<span>${esc(s.label)}</span><span class="muted">${(s.value/tot*100).toFixed(1)}%</span><b>${N(s.value)}</b>`;
    return o.dim?`<button class="lg" data-act="drill" data-dim="${o.dim}" data-val="${esc(s.key||s.label)}" data-lab="${esc(s.label)}" ${o.go?`data-go="${o.go}"`:''}>${inner}</button>`:`<div class="lg">${inner}</div>`;
  }).join('');
  return `<div class="stackbar" role="img" aria-label="${esc(segs.map(s=>s.label+' '+N(s.value)).join(', '))}">${bar}</div><div class="legend">${lg}</div>`;
}
function tbl({cols,rows,label,sel,cards=true}){
  if(!rows.length)return `<div class="empty"><b>Nothing matches these filters</b>Clear a filter to see more.</div>`;
  return `<div class="tw"><table class="${cards?'cards':''}" aria-label="${esc(label||'')}"><thead><tr>${cols.map(c=>`<th scope="col" class="${c.num?'num':''}">${c.h?esc(c.h):'<span class="vh">Actions</span>'}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr ${r.attrs||''} ${r.id&&r.id===sel?'class="sel"':''} ${r.attrs?'tabindex="0"':''}>${r.cells.map((c,i)=>`<td data-l="${esc(cols[i].h)}" class="${cols[i].num?'num':''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function panel({title,q,acts,body,cls=''}){return `<section class="panel ${cls}"><div class="ph"><div><h3>${title}</h3>${q?`<p class="q">${q}</p>`:''}</div>${acts?`<div class="acts">${acts}</div>`:''}</div>${body}</section>`}
function kv(pairs){return `<dl class="kv">${pairs.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`}
function callout(kind,html,icon){return `<div class="callout ${kind}">${ico(icon||(kind==='warn'?'alert':kind==='crit'?'alert':kind==='plain'?'info':'info'),18)}<div>${html}</div></div>`}
function btn(label,{act,id,kind='',icon,dis,why,attrs='',sm}={}){
  return `<button class="btn ${kind} ${sm?'sm':''}" data-act="${act}" ${id!=null?`data-id="${esc(id)}"`:''} ${dis?`aria-disabled="true" data-why="${esc(why||'')}"`:''} ${attrs}>${icon?ico(icon,16):''}${esc(label)}</button>`;
}


/* ---------- small visuals: meter (stacked share bar with optional target tick) ---------- */
function meter(parts,label,tick){
  return `<div class="meter" role="img" aria-label="${esc(label||'')}">${parts.map(x=>`<i class="${x.h?'hatch':''}" style="width:${Math.max(0,Math.min(100,x.p)).toFixed(2)}%;${x.c?'background:'+x.c:''}"></i>`).join('')}${tick!=null?`<b class="tk" style="left:${Math.min(100,tick).toFixed(2)}%"></b>`:''}</div>`;
}
/* savings against total cost: realized (verified, solid) and potential (estimate, hatched) drawn to scale, never summed */
function savingsBar(f,o={}){
  const tot=SPEND_TOTAL*f,r=REALIZED.monthly*f*0+REALIZED.monthly,pt=potential();
  const rp=r/tot*100,pp=pt/tot*100;
  return `<div class="sv-bar ${o.h?'thin':''}" role="img" aria-label="Realized savings ${rp.toFixed(1)} percent and potential savings ${pp.toFixed(1)} percent of total monthly cost"><i class="real" style="width:${rp}%"></i><i class="pot" style="width:${pp}%"></i></div>`;
}
/* ---------- data table: sort, search, per-column filter, paginate, export ---------- */
const DT={},DTX={};
function dtState(id,size){return DT[id]||(DT[id]={q:'',sort:null,cq:{},page:0,size:size||10})}
const dtT=(c,r)=>{const v=c.t?c.t(r):c.v(r);return v==null?'':String(v)};
function relMin(s){ /* "52 min ago", "3 h ago", "in 9 h", "overdue by 37 min", "Dec 2, 23:10" -> minutes (negative = future) */
  if(s==null)return null;s=String(s);
  if(/just now/.test(s))return 0;
  let m;if((m=s.match(/overdue by (\d+)\s*min/)))return +m[1]*-1-0.5;
  if((m=s.match(/in (\d+)\s*min/)))return -(+m[1]);if((m=s.match(/in (\d+)\s*h/)))return -(+m[1])*60;
  if((m=s.match(/(\d+)\s*min/)))return +m[1];if((m=s.match(/(\d+)\s*h/)))return +m[1]*60;if((m=s.match(/(\d+)\s*days?/)))return +m[1]*1440;
  if(/^Dec|^Nov/.test(s))return 1500;return null}
function durSec(s){if(s==null)return null;let t=0,m;s=String(s);if((m=s.match(/(\d+)\s*h/)))t+=m[1]*3600;if((m=s.match(/(\d+)\s*m(?!s)/)))t+=m[1]*60;if((m=s.match(/(\d+)\s*s/)))t+=+m[1];return /\d/.test(s)?t:null}
function dtRows(id,o){
  const st=dtState(id,o.size);let rows=o.rows.slice();
  const q=st.q.trim().toLowerCase();
  if(q)rows=rows.filter(r=>o.cols.some(c=>dtT(c,r).toLowerCase().includes(q)));
  o.cols.forEach(c=>{const f=(st.cq[c.k]||'').trim().toLowerCase();if(f)rows=rows.filter(r=>dtT(c,r).toLowerCase().includes(f))});
  if(st.sort){const c=o.cols.find(x=>x.k===st.sort.k);if(c){const g=c.s||c.v,d=st.sort.dir==='desc'?-1:1;
    rows.sort((a,b)=>{const x=g(a),y=g(b),nx=x==null,ny=y==null;if(nx||ny)return nx&&ny?0:nx?1:-1;
      return(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true,sensitivity:'base'}))*d})}}
  return rows;
}
function dt(id,o){
  const st=dtState(id,o.size),all=o.rows.length,rows=dtRows(id,o);
  DTX[id]={cols:o.cols,rows,name:o.exportName||id};
  const pages=Math.max(1,Math.ceil(rows.length/st.size));if(st.page>=pages)st.page=pages-1;
  const from=rows.length?st.page*st.size:0,view=rows.slice(from,from+st.size);
  const nf=(st.q.trim()?1:0)+Object.values(st.cq).filter(v=>v&&v.trim()).length;
  const th1=o.cols.map(c=>{const s=st.sort&&st.sort.k===c.k?st.sort.dir:null;
    return `<th scope="col" class="${c.num?'num':''}" aria-sort="${s==='asc'?'ascending':s==='desc'?'descending':'none'}"><button class="thb" id="dts-${id}-${c.k}" data-act="dt-sort" data-id="${id}" data-k="${c.k}">${c.h?esc(c.h):'<span class="vh">Actions</span>'}<span class="si" aria-hidden="true">${s==='asc'?'▲':s==='desc'?'▼':'↕'}</span></button></th>`}).join('');
  const th2=o.cols.map(c=>`<th scope="col" class="${c.num?'num':''}"><label class="vh" for="dtc-${id}-${c.k}">Filter by ${esc(c.h||'actions')}</label><input id="dtc-${id}-${c.k}" type="search" data-input="dt-col" data-id="${id}" data-k="${c.k}" placeholder="Filter" value="${esc(st.cq[c.k]||'')}" autocomplete="off"></th>`).join('');
  const body=view.map(r=>`<tr ${o.attrs?o.attrs(r)+' tabindex="0"':''} class="${o.sel&&o.sel(r)?'sel':''}">${o.cols.map(c=>`<td data-l="${esc(c.h)}" class="${c.num?'num':''}">${c.r?c.r(r):esc(dtT(c,r)||'—')}</td>`).join('')}</tr>`).join('');
  const dir=st.sort?st.sort.dir:'asc';
  return `<div class="dt">
  <div class="dt-bar"><label class="vh" for="dtq-${id}">Search ${esc(o.label||'table')}</label><input id="dtq-${id}" type="search" data-input="dt-q" data-id="${id}" placeholder="${esc(o.ph||'Search every column')}" value="${esc(st.q)}" autocomplete="off">
   <span class="muted sm dt-count" role="status" aria-live="polite">${rows.length===all?`${all} ${all===1?'row':'rows'}`:`${rows.length} of ${all} rows`}</span>
   ${nf?btn('Clear search and filters',{act:'dt-clear',id,sm:1,kind:'ghost'}):''}<span class="grow"></span>${btn('Export CSV',{act:'dt-export',id,sm:1,icon:'download'})}</div>
  <div class="dt-m"><label class="vh" for="dtm-${id}">Sort by</label><select id="dtm-${id}" data-input="dt-msort" data-id="${id}"><option value="">Sort by…</option>${o.cols.map(c=>`<option value="${c.k}" ${st.sort&&st.sort.k===c.k?'selected':''}>${esc(c.h)}</option>`).join('')}</select><button class="btn sm" data-act="dt-dir" data-id="${id}" aria-label="Toggle sort direction">${dir==='desc'?'Descending ▼':'Ascending ▲'}</button></div>
  <div class="tw"><table class="cards dtable" aria-label="${esc(o.label||'')}"><thead><tr>${th1}</tr><tr class="frow">${th2}</tr></thead><tbody>${body}</tbody></table></div>
  ${view.length?'':`<div class="empty"><b>No rows match</b>Clear the search or a column filter to see more.</div>`}
  ${rows.length>10?`<div class="dt-pager"><span class="muted sm">Showing ${from+1} to ${from+view.length} of ${rows.length}</span><span class="grow"></span><label class="sm muted" for="dtz-${id}">Rows per page</label><select id="dtz-${id}" data-input="dt-size" data-id="${id}">${[10,25,50].map(n=>`<option ${n===st.size?'selected':''}>${n}</option>`).join('')}</select>${btn('Previous',{act:'dt-page',id,attrs:'data-d="-1"',sm:1,dis:st.page===0,why:'You are on the first page.'})}<span class="sm">Page ${st.page+1} of ${pages}</span>${btn('Next',{act:'dt-page',id,attrs:'data-d="1"',sm:1,dis:st.page>=pages-1,why:'You are on the last page.'})}</div>`:''}
  </div>`;
}

/* ---------- charts ---------- */
let CH={},chN=0;
const TV={}; // table view toggles
function chartReset(){CH={};chN=0}
function legendHtml(sp){
  if(sp.legend===false)return '';
  const s=sp.series||[];
  if(s.length<2&&!sp.legend)return '';
  const items=sp.legend||s.map(x=>({name:x.name,color:x.color||'var(--series)',dashed:!!x.dash}));
  return `<div class="leg">${items.map(i=>`<span><i class="lnsw ${i.dashed?'d':''}" style="border-top-color:${i.color}"></i>${esc(i.name)}</span>`).join('')}</div>`;
}
function chartTableHtml(sp){
  const head=[sp.type==='line'?'Date':'Group',...(sp.series||[]).map(s=>s.name)];
  const rows=sp.labels.map((l,i)=>[l,...sp.series.map(s=>s.values[i]==null?'—':(sp.fmt?sp.fmt(s.values[i]):s.values[i]))]);
  return `<div class="tw"><table aria-label="${esc(sp.title||'Chart data')}"><thead><tr>${head.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.slice(-31).map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function chart(sp){
  if(TV[sp.key])return chartTableHtml(sp);
  const id='c'+(chN++);CH[id]=sp;
  const kb=sp.type==='graph'?'':'tabindex="0"';
  return `<div class="ch" data-c="${id}" ${kb} ${sp.type==='graph'?`role="group" aria-label="${esc(sp.title||'Dependency graph')}"`:`role="img" aria-label="${esc((sp.title||'Chart')+'. '+(sp.summary||'')+' Use arrow keys to read values.')}"`} style="min-height:${sp.h||200}px"></div>${legendHtml(sp)}${sp.summary?`<p class="chart-sum">${esc(sp.summary)}</p>`:''}`;
}
function tableBtn(key){return `<button class="btn sm ghost" data-act="ctable" data-id="${key}" aria-pressed="${!!TV[key]}">${ico('layers',15)}${TV[key]?'Show chart':'View as table'}</button>`}
function tickVals(lo,hi,n=4){return Array.from({length:n+1},(_,k)=>lo+(hi-lo)*k/n)}
function lineSvg(sp,w){
  const HID='hat'+(++HATN);
  const H=sp.h||200,m={l:sp.yw||46,r:sp.endLabel?64:14,t:12,b:26},iw=w-m.l-m.r,ih=H-m.t-m.b,n=sp.labels.length;
  const all=sp.series.flatMap(s=>s.values.filter(v=>v!=null));
  let lo=sp.yMin!=null?sp.yMin:Math.min(...all),hi=sp.yMax!=null?sp.yMax:Math.max(...all);
  if(sp.yMin==null){const p=(hi-lo)*.18||1;lo-=p}
  if(sp.yMax==null){hi+=(hi-lo)*.08}
  const X=i=>m.l+(n===1?iw/2:iw*i/(n-1)),Y=v=>m.t+ih*(1-(v-lo)/(hi-lo)),F=sp.fmt||(v=>N(Math.round(v*100)/100));
  let g='';
  tickVals(lo,hi).forEach(v=>{g+=`<line x1="${m.l}" x2="${w-m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${m.l-8}" y="${Y(v)+4}" text-anchor="end">${esc((sp.tick||F)(v))}</text>`});
  const xs=Math.min(n,Math.max(2,Math.min(5,Math.floor(iw/92))));for(let k=0;k<xs;k++){const i=Math.round(k*(n-1)/(xs-1||1));g+=`<text x="${X(i)}" y="${H-6}" text-anchor="${k===0?'start':k===xs-1?'end':'middle'}">${esc(sp.labels[i])}</text>`}
  (sp.refs||[]).forEach(r=>{g+=`<line x1="${m.l}" x2="${w-m.r}" y1="${Y(r.y)}" y2="${Y(r.y)}" stroke="${r.color||'var(--ink2)'}" stroke-dasharray="5 4" stroke-width="1.5"/><text x="${w-m.r}" y="${Y(r.y)-5}" text-anchor="end" style="fill:var(--ink2)">${esc(r.label)}</text>`});
  (sp.marks||[]).forEach(mk=>{g+=`<line x1="${X(mk.i)}" x2="${X(mk.i)}" y1="${m.t}" y2="${m.t+ih}" stroke="var(--edge)" stroke-dasharray="2 3"/><text x="${X(mk.i)+(X(mk.i)+8+mk.label.length*6.4>w-2?-4:4)}" y="${m.t+10}" ${X(mk.i)+8+mk.label.length*6.4>w-2?'text-anchor="end" ':''}style="fill:var(--ink2)">${esc(mk.label)}</text>`});
  sp.series.forEach(s=>{
    const col=s.color||'var(--series)',pts=s.values.map((v,i)=>v==null?null:[X(i),Y(v)]);
    const split=s.dashFrom!=null?s.dashFrom:null;
    const path=(a,b)=>pts.slice(a,b).map((p,i,arr)=>p?((i&&arr[i-1]?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)):'').filter(Boolean).join(' ');
    {let a=null;pts.forEach((p,i)=>{if(!p&&a==null)a=i;if((p||i===pts.length-1)&&a!=null){const b=p?i:i+1;if(a>0&&b<=pts.length&&b>a){const x1=X(a-1),x2=p?X(b):X(b-1);g+=`<rect x="${x1.toFixed(1)}" y="${m.t}" width="${Math.max(0,x2-x1).toFixed(1)}" height="${ih}" fill="url(#${HID})" opacity=".55"/><text x="${((x1+x2)/2).toFixed(1)}" y="${m.t+14}" text-anchor="middle" font-size="12" fill="var(--muted)">Unknown</text>`}a=null}})}
    if(sp.area&&sp.series.length===1)g+=`<path d="${path(0,n)} L${X(n-1)},${m.t+ih} L${X(0)},${m.t+ih}Z" fill="${col}" opacity=".08"/>`;
    if(split==null)g+=`<path d="${path(0,n)}" fill="none" stroke="${col}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>`;
    else g+=`<path d="${path(0,split+1)}" fill="none" stroke="${col}" stroke-width="2.25" stroke-linejoin="round"/><path d="${path(split,n)}" fill="none" stroke="${col}" stroke-width="2.25" stroke-dasharray="6 5" stroke-linejoin="round"/>`;
    let li=s.values.length-1;while(li>0&&s.values[li]==null)li--;
    const lp=pts[li];if(lp){g+=`<circle cx="${lp[0]}" cy="${lp[1]}" r="4.5" fill="${col}" stroke="var(--panel)" stroke-width="2"/>`;
      if(sp.endLabel)g+=`<text x="${lp[0]+9}" y="${lp[1]+4}" style="fill:var(--ink);font-weight:600">${esc(F(s.values[li]))}</text>`}
  });
  const step=iw/Math.max(1,n-1);
  for(let i=0;i<n;i++){
    const tip=[sp.labels[i],...sp.series.filter(s=>s.values[i]!=null).map(s=>`${s.name}: ${F(s.values[i])}${s.dashFrom!=null&&i>s.dashFrom?' (forecast)':''}`)].join('\n');
    g+=`<g class="col" data-tip="${esc(tip)}" ${sp.drill?`data-act="drill" data-dim="${sp.drill}" data-val="${esc(sp.labels[i])}" data-lab="${esc(sp.labels[i])}"`:''}><line class="cross" x1="${X(i)}" x2="${X(i)}" y1="${m.t}" y2="${m.t+ih}"/>${sp.series.map(s=>s.values[i]==null?'':`<circle class="dotm" cx="${X(i)}" cy="${Y(s.values[i])}" r="4.5" fill="${s.color||'var(--series)'}" stroke="var(--panel)" stroke-width="2"/>`).join('')}<rect class="hit" x="${X(i)-step/2}" y="${m.t}" width="${step}" height="${ih}"/></g>`;
  }
  return `<svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true"><defs><pattern id="${HID}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--track2)"/><rect width="1.6" height="6" fill="var(--hatch-ink)"/></pattern></defs>${g}</svg>`;
}
function topRound(x,y,w,h,r){r=Math.min(r,w/2,h);return `M${x},${y+h}V${y+r}Q${x},${y} ${x+r},${y}H${x+w-r}Q${x+w},${y} ${x+w},${y+r}V${y+h}Z`}
function vbarSvg(sp,w){
  const H=sp.h||200,n=sp.labels.length,ns=sp.series.length,rot=Math.max(...sp.labels.map(l=>String(l).length))*6.4>(w-(sp.yw||46)-8)/n-4,m={l:sp.yw||46,r:8,t:14,b:rot?58:26},iw=w-m.l-m.r,ih=H-m.t-m.b;
  const hi=sp.yMax||Math.max(...sp.series.flatMap(s=>s.values))*1.12,lo=0,Y=v=>m.t+ih*(1-(v-lo)/(hi-lo)),F=sp.fmt||N;
  let g='';
  tickVals(lo,hi).forEach(v=>{g+=`<line x1="${m.l}" x2="${w-m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${m.l-8}" y="${Y(v)+4}" text-anchor="end">${esc((sp.tick||F)(v))}</text>`});
  const gw=iw/n,bw=Math.min(34,(gw-12)/ns-2);
  for(let i=0;i<n;i++){
    const cx=m.l+gw*(i+.5),tip=[sp.labels[i],...sp.series.map(s=>`${s.name}: ${F(s.values[i])}`)].join('\n');
    let bars='';
    sp.series.forEach((s,k)=>{const x=cx-(ns*(bw+2)-2)/2+k*(bw+2),y=Y(s.values[i]),h=m.t+ih-y;bars+=`<path d="${topRound(x,y,bw,h,4)}" fill="${s.color||'var(--series)'}"/>`;if(sp.vlabels&&ns===1)bars+=`<text x="${x+bw/2}" y="${y-5}" text-anchor="middle" style="fill:var(--ink);font-weight:600">${esc(F(s.values[i]))}</text>`});
    g+=`<g class="col" data-tip="${esc(tip)}" ${sp.drill?`data-act="drill" data-dim="${sp.drill}" data-val="${esc(sp.keys?sp.keys[i]:sp.labels[i])}" data-lab="${esc(sp.labels[i])}" ${sp.go?`data-go="${sp.go}"`:''}`:''}><rect class="hit" x="${m.l+gw*i}" y="${m.t}" width="${gw}" height="${ih}"/>${bars}${rot?`<text x="${cx+4}" y="${m.t+ih+14}" text-anchor="end" transform="rotate(-40 ${cx+4} ${m.t+ih+14})">${esc(sp.labels[i])}</text>`:`<text x="${cx}" y="${H-6}" text-anchor="middle">${esc(sp.labels[i])}</text>`}</g>`;
  }
  return `<svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true">${g}</svg>`;
}
function graphSvg(sp,w){
  const W=Math.max(w,1120),H=sp.h||470,nw=150,nh=46,P=Object.fromEntries(sp.nodes.map(n=>[n.id,{x:n.x*(W-nw-24)+12,y:n.y*(H-nh-24)+12,n}]));
  const imp=sp.impacted||new Set(),selE=sp.selEdge;
  let e='',nn='';
  sp.edges.forEach(ed=>{
    if(!sp.showInferred&&ed.kind==='inferred')return;
    const a=P[ed.from],b=P[ed.to],x1=a.x+nw,y1=a.y+nh/2,x2=b.x,y2=b.y+nh/2,dx=Math.max(30,(x2-x1)/2);
    const d=x2>x1+10?`M${x1},${y1}C${x1+dx},${y1} ${x2-dx},${y2} ${x2},${y2}`:`M${a.x+nw/2},${a.y+(y2>y1?nh:0)}L${b.x+nw/2},${b.y+(y2>y1?0:nh)}`;
    const hit=sp.sel&&imp.has(ed.from)&&(imp.has(ed.to)||ed.to===sp.sel),dim=sp.sel&&!hit;
    e+=`<g><path class="gedge ${ed.kind==='inferred'?'inf':ed.kind==='code'?'code':''} ${hit?'hit':''} ${dim?'dim':''} ${selE===ed.id?'sel':''}" d="${d}" marker-end="url(#arr)"/><path class="gedge-hit" d="${d}" data-act="gedge" data-id="${ed.id}" tabindex="0" role="button" aria-label="${esc(P[ed.from].n.name+' depends on '+P[ed.to].n.name+', '+ed.kind+' evidence, '+ed.conf+'% confidence')}"/></g>`;
  });
  sp.nodes.forEach(n=>{const p=P[n.id],isSel=sp.sel===n.id,hit=sp.sel&&imp.has(n.id),dim=sp.sel&&!isSel&&!hit;
    nn+=`<g class="gnode ${n.crit?'crit':''} ${isSel?'sel':''} ${hit?'hit':''} ${dim?'dim':''}" data-act="gnode" data-id="${n.id}" tabindex="0" role="button" aria-label="${esc(n.name+', '+n.sub+(n.crit?', critical':''))}" aria-pressed="${isSel}"><rect x="${p.x}" y="${p.y}" width="${nw}" height="${nh}" rx="9"/><text x="${p.x+12}" y="${p.y+20}">${esc(n.name.length>19?n.name.slice(0,18)+'…':n.name)}</text><text class="s" x="${p.x+12}" y="${p.y+37}">${esc(n.sub)}</text>${n.crit?`<circle cx="${p.x+nw-14}" cy="${p.y+14}" r="4" fill="var(--ink)"/>`:''}</g>`});
  return `<p class="sm muted graph-hint">This map is wider than the screen. Scroll sideways inside it, or select an asset to focus.</p><div style="overflow:auto" tabindex="0" role="region" aria-label="Dependency map, scrolls sideways"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="Dependency graph"><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9z" fill="var(--edge)"/></marker></defs>${e}${nn}</svg></div>`;
}
function drawCharts(){
  $$('.ch[data-c]').forEach(el=>{
    const sp=CH[el.dataset.c];if(!sp)return;
    const w=Math.max(220,Math.floor(el.clientWidth||el.parentNode.clientWidth||320));
    el.innerHTML=sp.type==='line'?lineSvg(sp,w):sp.type==='vbar'?vbarSvg(sp,w):sp.type==='graph'?graphSvg(sp,w):'';
    el.style.minHeight='';
  });
}

/* tooltip + chart keyboard */
const tipEl=document.createElement('div');tipEl.className='tip';tipEl.setAttribute('aria-hidden','true');document.body.appendChild(tipEl);
function showTip(text,x,y){
  const [h,...rest]=text.split('\n');
  tipEl.innerHTML=`<b>${esc(h)}</b>${rest.map(r=>'<br>'+esc(r)).join('')}`;tipEl.style.display='block';
  const r=tipEl.getBoundingClientRect();let L=x+14,T=y-r.height-12;if(L+r.width>innerWidth-8)L=x-r.width-14;if(T<8)T=y+18;tipEl.style.left=Math.max(8,L)+'px';tipEl.style.top=T+'px';
}
const hideTip=()=>{tipEl.style.display='none'};
document.addEventListener('mouseover',e=>{const t=e.target.closest&&e.target.closest('[data-tip]');if(t)showTip(t.dataset.tip,e.clientX,e.clientY)});
document.addEventListener('mousemove',e=>{if(tipEl.style.display==='block'){const t=e.target.closest&&e.target.closest('[data-tip]');if(t)showTip(t.dataset.tip,e.clientX,e.clientY);else hideTip()}});
document.addEventListener('mouseout',e=>{if(e.target.closest&&e.target.closest('[data-tip]')&&!(e.relatedTarget&&e.relatedTarget.closest&&e.relatedTarget.closest('[data-tip]')))hideTip()});
document.addEventListener('keydown',e=>{
  const ch=e.target.closest&&e.target.closest('.ch[tabindex]');if(!ch)return;
  const cols=$$('.col',ch);if(!cols.length)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'||e.key==='Home'||e.key==='End'){
    e.preventDefault();let i=ch._i==null?(e.key==='ArrowLeft'?cols.length:-1):ch._i;
    i=e.key==='Home'?0:e.key==='End'?cols.length-1:Math.max(0,Math.min(cols.length-1,i+(e.key==='ArrowRight'?1:-1)));
    ch._i=i;cols.forEach(c=>c.classList.remove('act'));cols[i].classList.add('act');
    const r=cols[i].getBoundingClientRect();showTip(cols[i].dataset.tip,r.left+r.width/2,r.top+20);
  }else if(e.key==='Enter'&&ch._i!=null&&cols[ch._i]&&cols[ch._i].dataset.act){cols[ch._i].dispatchEvent(new MouseEvent('click',{bubbles:true}))}
});
document.addEventListener('focusout',e=>{const ch=e.target.closest&&e.target.closest('.ch[tabindex]');if(ch){ch._i=null;$$('.col.act',ch).forEach(c=>c.classList.remove('act'));hideTip()}});

/* ---------- overlays ---------- */
const OV=[];
function trapKeys(root){root.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const f=$$('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])',root).filter(x=>!x.disabled&&x.offsetParent!==null);
  if(!f.length)return;const a=f[0],b=f[f.length-1];
  if(e.shiftKey&&document.activeElement===a){e.preventDefault();b.focus()}else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a.focus()}
})}
function openOverlay(kind,title,bodyFn,actions){
  const prev=document.activeElement,scrim=document.createElement('div');scrim.className='scrim';scrim.dataset.act='closeov';
  const el=document.createElement(kind==='drawer'?'aside':'div');el.className=kind==='drawer'?'drawer':'dlg';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  const tid='ovt'+OV.length;el.setAttribute('aria-labelledby',tid);
  const o={el,scrim,prev,kind,title,bodyFn,actions,tid};OV.push(o);
  document.body.appendChild(scrim);document.body.appendChild(el);paintOverlay(o);trapKeys(el);
  const f=$('[data-autofocus],textarea,input,select',el)||$('.body button,header button',el);(f||el).focus&&(f||el).focus();
  return o;
}
function paintOverlay(o){
  const {el,kind}=o;setTimeout(()=>normHeadings(el,2),0);
  if(kind==='drawer'){el.innerHTML=`<header><h2 id="${o.tid}">${esc(o.title)}</h2><button class="iconbtn" data-act="closeov" aria-label="Close">${ico('x')}</button></header><div class="body">${o.bodyFn()}</div>`}
  else{el.innerHTML=`<header><h2 id="${o.tid}">${esc(o.title)}</h2></header><div class="body">${o.bodyFn()}</div><footer>${(o.actions||[]).map((a,i)=>`<button class="btn ${a.kind||''}" data-ovact="${i}">${esc(a.label)}</button>`).join('')}</footer>`;
    $$('[data-ovact]',el).forEach(b=>b.onclick=()=>{const a=o.actions[+b.dataset.ovact];const r=a.onClick?a.onClick(el):true;if(r!==false)closeOverlay()})}
}
function closeOverlay(){const o=OV.pop();if(!o)return;o.el.remove();o.scrim.remove();if(o.prev&&document.contains(o.prev))o.prev.focus();else{const m=$('#main h1');m&&m.focus()}}
function refreshOverlays(){OV.forEach(o=>{if(o.kind==='drawer')paintOverlay(o)})}
function drawer(title,bodyFn){return openOverlay('drawer',title,bodyFn)}
function dialog(title,bodyFn,actions){return openOverlay('dialog',title,typeof bodyFn==='function'?bodyFn:()=>bodyFn,actions)}
let toastT;
/* One persistent polite live region (created once, emptied to hide) so every message is announced. Pauses while hovered or focused. */
function toast(msg,undo){
  let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';t.setAttribute('role','status');t.setAttribute('aria-live','polite');t.setAttribute('aria-atomic','true');document.body.appendChild(t);
    const stop=()=>clearTimeout(toastT),arm=()=>{clearTimeout(toastT);toastT=setTimeout(()=>{t.innerHTML=''},t.querySelector('button')?7000:4200)};
    t.addEventListener('mouseenter',stop);t.addEventListener('focusin',stop);t.addEventListener('mouseleave',arm);t.addEventListener('focusout',arm)}
  t.innerHTML=`<span>${esc(msg)}</span>${undo?'<button type="button">Undo</button>':''}`;
  if(undo)t.querySelector('button').onclick=()=>{undo();t.innerHTML=''};
  clearTimeout(toastT);toastT=setTimeout(()=>{t.innerHTML=''},undo?7000:4200);
}
