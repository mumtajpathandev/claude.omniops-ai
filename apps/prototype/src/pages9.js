'use strict';
/* Release 1.1: weekly executive digest (DIG-001 to DIG-008) and board pack export (BRD-001 to BRD-006).
   Both are built in the browser from the same scorecard facts as the Executive scorecard. All data is invented SAMPLE data. */

/* ---------- weekly executive digest ---------- */
const DIG9={
  st:{enabled:false,day:'mon'},   /* personal preference, off by default (DIG-003) */
  days:[['mon','Monday'],['tue','Tuesday'],['wed','Wednesday'],['thu','Thursday'],['fri','Friday'],['sat','Saturday'],['sun','Sunday']],
  /* ISO 8601 week, for example 2026-W50, the same rule the server uses to send once per person per week (DIG-005). */
  week(ms){const d=new Date(ms),day=(d.getUTCDay()+6)%7,th=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-day+3),y=new Date(th).getUTCFullYear();
    return y+'-W'+String(Math.floor((th-Date.UTC(y,0,1))/864e5/7)+1).padStart(2,'0')},
  /* The facts the scorecard shows, limited to what the signed-in person may decide or see (DIG-003). */
  facts(){
    const roll=tierRollup(SYSTEMS),r=programRoll(),u=me(),dec=[];
    mine().forEach(a=>dec.push({title:a.title,page:'approvals'}));
    D.initiatives.filter(i=>i.status==='delivered'&&can('program.confirm',{i}).ok).forEach(i=>dec.push({title:'Confirm the saving: '+i.title,page:'programs'}));
    const open=D.initiatives.filter(i=>i.status==='proposed');
    if(open.length&&can('program.delegate').ok)dec.push({title:open.length+' cost '+(open.length===1?'initiative needs':'initiatives need')+' an owner',page:'programs'});
    return {asOf:new Date().toISOString(),spend:{total:SPEND_TOTAL,budget:BUDGET_TOTAL},saving:{verified:r.verified,target:r.target},
      tiers:roll.slice(0,2).map(x=>({tier:x.tier,systems:x.systems,meeting:x.meeting})),
      overdue:D.initiatives.filter(iniLate).map(i=>({title:i.title,dueDate:i.dueDate,owner:i.ownerId?U(i.ownerId).name:''})),
      decisions:dec,
      /* Asset changes are for L3 and above (NTF-005). */
      changes:RANK[u.role]>=3?D.audit.slice(0,5).map(a=>({at:a.t,text:`${a.actor}: ${a.action} ${a.target}`})):[]};
  },
  build(f){
    const pct=(f.spend.total-f.spend.budget)/f.spend.budget*100,wk=this.week(Date.now()),s=[];
    const add=(id,title,text,page)=>s.push({id,title,text,page});
    add('spend','Spend against budget',`${usdK(f.spend.total)} spent against a budget of ${usdK(f.spend.budget)}: ${Math.abs(pct).toFixed(1)}% ${pct<=0?'under':'over'} budget.`,'finops');
    add('saving','Verified saving against target',`${usdK(f.saving.verified)} a month is confirmed against billing, against a target of ${usdK(f.saving.target)}${f.saving.target?` (${Math.round(f.saving.verified/f.saving.target*100)}%)`:''}. Estimates are not counted.`,'programs');
    add('tiers','Tier 0 and Tier 1 compliance',f.tiers.map(t=>`Tier ${t.tier}: ${t.meeting} of ${t.systems} meet the standard`).join('. ')+'.','tiers');
    add('overdue','Overdue initiatives',f.overdue.length?`${f.overdue.length} ${f.overdue.length===1?'initiative':'initiatives'} past due: ${f.overdue.map(o=>`${o.title} (due ${o.dueDate}${o.owner?', '+o.owner:''})`).join('; ')}.`:'No initiatives are overdue.','programs');
    add('decisions','Waiting for your decision',f.decisions.length?`${f.decisions.length} ${f.decisions.length===1?'item':'items'}: ${f.decisions.map(d=>d.title).join('; ')}.`:'Nothing is waiting for you.','approvals');
    add('changes','What changed this week',f.changes.length?f.changes.map(c=>`${c.at} ${c.text}`).join('\n'):'No changes you can see.','activity');
    return {week:wk,subject:`OmniOps weekly executive digest, ${wk}`,sections:s};
  },
  /* Controls for the notification preferences page (DIG-003). Written into the existing preference lists with one call. */
  prefs(){
    const st=this.st;
    return `<div class="dig9" id="dig9-prefs"><div class="list" style="margin-top:12px"><label class="li" style="cursor:pointer"><span><b>Weekly executive digest</b><span class="muted sm" style="display:block">Spend, saving, tier compliance, overdue work and what needs you, once a week. Off unless you turn it on. Quiet hours do not hold it.</span></span><input type="checkbox" id="dig9-on" data-dig9="on" ${st.enabled?'checked':''} style="width:18px;height:18px;accent-color:var(--ink)"></label>
    <div class="li"><label for="dig9-day">Send it on</label><select id="dig9-day" data-dig9="day" ${st.enabled?'':'disabled'}>${this.days.map(([v,l])=>`<option value="${v}" ${st.day===v?'selected':''}>${l}</option>`).join('')}</select></div></div>
    <div style="margin-top:10px">${btn('Preview this week’s digest',{act:'dig9-preview',sm:1,icon:'file'})}</div></div>`;
  },
  preview(){
    const f=this.facts(),d=this.build(f),st=this.st,dn=(this.days.find(x=>x[0]===st.day)||[])[1];
    dialog('Preview this week’s digest',()=>`<p class="sm muted" style="margin:0 0 10px">${st.enabled?`You will get this every ${esc(dn)}.`:'You have not turned the weekly digest on, so this is only a preview. Nothing is sent.'} It shows only what you may decide or see.</p>
      <p style="margin:0 0 12px"><b>Subject:</b> <span id="dig9-subject">${esc(d.subject)}</span></p>
      ${d.sections.map(s=>`<section class="dig9-sec"><h3>${esc(s.title)}</h3><p>${esc(s.text).replace(/\n/g,'<br>')}</p><button type="button" class="btn ghost sm" data-act="dig9-go" data-id="${s.page}">Open ${esc(TITLES[s.page]?TITLES[s.page].l:s.page)}</button></section>`).join('')}
      <p class="sm muted" style="margin:12px 0 0">Figures as of ${esc(f.asOf.slice(0,10))}. Sample data.</p>`,
      [{label:'Close'},{label:'Download as text',onClick:()=>{download('executive-digest-'+d.week+'.txt',d.subject+'\n\n'+d.sections.map(s=>s.title+'\n  '+s.text+'\n  #'+s.page).join('\n\n'),'text/plain');toast('Downloaded.');return false}}]);
  }
};
/* Choices are kept per browser session only. This listener handles the digest controls, which do not use the shared data-input handler. */
document.addEventListener('change',e=>{
  const t=e.target,k=t.dataset&&t.dataset.dig9;if(!k)return;
  if(k==='on')DIG9.st.enabled=t.checked;else if(k==='day')DIG9.st.day=t.value;
  const d=document.getElementById('dig9-day');if(d)d.disabled=!DIG9.st.enabled;
  toast(DIG9.st.enabled?`Weekly digest on, every ${(DIG9.days.find(x=>x[0]===DIG9.st.day)||[])[1]}.`:'Weekly digest off.');
});

/* ---------- board pack ---------- */
const BRD9={
  /* A self-contained, print-optimised page: A4 landscape, one sheet, no external requests (BRD-001, BRD-002). */
  html(){
    const roll=tierRollup(SYSTEMS),r=programRoll(),cov=runbookCover(SYSTEMS),t0=roll[0],t1=roll[1],bu=(SPEND_TOTAL-BUDGET_TOTAL)/BUDGET_TOTAL*100;
    const rb01=cov[0].inDate+cov[1].inDate,rbn=cov[0].systems+cov[1].systems,when=new Date().toISOString();
    const answer=`Spend is ${Math.abs(bu).toFixed(1)}% ${bu<=0?'under':'over'} budget, ${usdK(r.verified)} a month is verified as saved, and ${t0.meeting} of ${t0.systems} Tier 0 systems meet their standard.`;
    const bar=(p,c)=>`<div class="bar"><i style="width:${Math.max(0,Math.min(100,p)).toFixed(1)}%;background:${c}"></i></div>`;
    const tile=(l,v,n,b)=>`<div class="tile"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div><div class="n">${esc(n)}</div>${b||''}</div>`;
    const worst=SYSTEMS.filter(s=>s.tier<=1&&verdict(s)!=='meets').sort((a,b)=>a.tier-b.tier||evaluate(b).filter(c=>c.status==='fail').length-evaluate(a).filter(c=>c.status==='fail').length).slice(0,5);
    const dec=[];
    approvals().forEach(a=>dec.push([a.title,a.kind==='stale'?'An L5 approver':a.kind==='pr'?'A repository reviewer':'A deployment approver','Expires in '+fmtLeft(a.expiresAt)]));
    D.initiatives.filter(i=>i.status==='delivered').forEach(i=>dec.push(['Confirm the saving: '+i.title,'An L5 who is not the owner','Due '+(i.dueDate||'not set')]));
    const open=D.initiatives.filter(i=>i.status==='proposed');
    open.forEach(i=>dec.push(['Name an owner: '+i.title,'An L4 or above, or a tenant administrator','Target '+usdK(i.targetMonthly)+' a month']));
    const th=h=>`<th>${esc(h)}</th>`,td=(x,c)=>`<td${c?` class="${c}"`:''}>${x}</td>`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Board pack, ${esc(TODAYISO)} (SAMPLE)</title>
<style>
@page{size:A4 landscape;margin:8mm}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#e6e9ec;color:#14171a;font:9pt/1.35 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.bar-top{max-width:297mm;margin:10px auto 0;padding:0 8px;display:flex;gap:10px;align-items:center;justify-content:flex-end}
.bar-top button{font:inherit;font-weight:600;padding:8px 14px;border:0;border-radius:8px;background:#14171a;color:#fff;cursor:pointer}
.bar-top span{color:#555;font-size:12px;margin-right:auto}
.sheet{width:281mm;height:194mm;margin:10px auto 20px;background:#fff;padding:7mm 8mm;overflow:hidden;box-shadow:0 2px 14px rgba(0,0,0,.15);display:flex;flex-direction:column;gap:3.2mm}
header{display:flex;justify-content:space-between;align-items:flex-start;gap:8mm}
.kick{margin:0;font-size:8pt;letter-spacing:.06em;text-transform:uppercase;color:#5a6270}
h1{margin:1mm 0 0;font-size:15pt;line-height:1.25;font-weight:650;letter-spacing:-.01em;max-width:200mm}
.stamp{text-align:right;white-space:nowrap}
.sample{display:inline-block;padding:1mm 3mm;border:1.4px solid #b7791f;background:#fdf3d9;color:#7a4d00;font-weight:700;border-radius:99px;font-size:8.5pt;letter-spacing:.04em}
.stamp div{margin-top:1.2mm;color:#5a6270;font-size:8pt}
.tiles{display:grid;grid-template-columns:repeat(6,1fr);gap:2.4mm}
.tile{border:1px solid #d5dae0;border-radius:6px;padding:2.2mm 2.8mm}
.tile .l{font-size:7.5pt;color:#5a6270}.tile .v{font-size:16pt;font-weight:700;letter-spacing:-.02em;line-height:1.15}.tile .n{font-size:7.5pt;color:#3b424c;min-height:3.2em}
.bar{height:5px;background:#e8ebef;border-radius:3px;overflow:hidden;margin-top:1.2mm}.bar i{display:block;height:100%}
.cols{display:grid;grid-template-columns:1fr 1.15fr 1.15fr;gap:3mm}
section{border:1px solid #d5dae0;border-radius:6px;padding:2.4mm 3mm;min-width:0}
h2{margin:0 0 1.4mm;font-size:9.5pt}
table{width:100%;border-collapse:collapse;font-size:8pt}
th{text-align:left;font-weight:600;color:#5a6270;border-bottom:1px solid #c9ced5;padding:.8mm 1mm}
td{padding:.9mm 1mm;border-bottom:1px solid #eceff2;vertical-align:top}.num{text-align:right;white-space:nowrap}
tr:last-child td{border-bottom:0}
.dec{flex:1;min-height:0;overflow:hidden}
.foot{display:flex;justify-content:space-between;gap:6mm;color:#5a6270;font-size:7.5pt;border-top:1px solid #d5dae0;padding-top:1.6mm}
@media print{html,body{background:#fff;height:auto}.bar-top{display:none}.sheet{margin:0;box-shadow:none;width:100%;height:188mm;break-after:avoid;page-break-after:avoid}}
@media screen and (max-width:900px){.sheet{width:auto;height:auto;margin:8px;padding:14px;overflow:visible}.tiles{grid-template-columns:repeat(2,1fr)}.cols{grid-template-columns:1fr}header{flex-direction:column}.stamp{text-align:left}}
</style></head><body>
<div class="bar-top"><span>Press Print, then choose Save as PDF to keep a copy. Landscape A4, one page.</span><button type="button" onclick="window.print()">Print or save as PDF</button></div>
<div class="sheet">
<header><div><p class="kick">Board pack · Infrastructure cost and service risk</p><h1>${esc(answer)}</h1></div><div class="stamp"><span class="sample">SAMPLE DATA</span><div>${esc(TODAYISO)} · figures as of ${esc(when.slice(0,16).replace('T',' '))} UTC</div></div></header>
<div class="tiles">
${tile('Spend, last 30 days',usdK(SPEND_TOTAL),`${bu<=0?'Under':'Over'} budget of ${usdK(BUDGET_TOTAL)} by ${Math.abs(bu).toFixed(1)}%`,bar(SPEND_TOTAL/Math.max(SPEND_TOTAL,BUDGET_TOTAL)*100,'#257de0'))}
${tile('Verified saving a month',usdK(r.verified),`Against a program target of ${usdK(r.target)}. Estimates are not counted.`,bar(r.target?r.verified/r.target*100:0,'#1f8a4c'))}
${tile('Tier 0 meeting standard',`${t0.meeting}/${t0.systems}`,`${t0.failing} fail, ${t0.unproven} unproven`,bar(t0.systems?t0.meeting/t0.systems*100:0,'#1f8a4c'))}
${tile('Tier 1 meeting standard',`${t1.meeting}/${t1.systems}`,`${t1.failing} fail, ${t1.unproven} unproven`,bar(t1.systems?t1.meeting/t1.systems*100:0,'#1f8a4c'))}
${tile('Initiatives overdue',String(r.overdue),`${r.inFlight} in flight, ${r.open} without an owner`)}
${tile('Runbooks in date, Tier 0 and 1',`${rb01}/${rbn}`,`${rbn?Math.round(rb01/rbn*100):0}% reviewed in time`,bar(rbn?rb01/rbn*100:0,'#1f8a4c'))}
</div>
<div class="cols">
<section><h2>Compliance by tier</h2><table><thead><tr>${th('Tier')}${th('Meeting')}${th('Largest gap')}</tr></thead><tbody>${roll.map(x=>`<tr>${td('<b>'+TIER_NAME[x.tier]+'</b>')}${td(x.meeting+' of '+x.systems+' ('+x.pct+'%)')}${td(esc(topGap(x)))}</tr>`).join('')}</tbody></table></section>
<section><h2>Cost program by team</h2><table><thead><tr>${th('Team')}<th class="num">Target a month</th><th class="num">Verified</th><th class="num">Overdue</th></tr></thead><tbody>${r.byTeam.map(t=>`<tr>${td(esc(t.team))}${td(usdK(t.target),'num')}${td(usdK(t.verified),'num')}${td(String(t.overdue),'num')}</tr>`).join('')}</tbody></table></section>
<section><h2>Top gaps, Tier 0 and Tier 1</h2>${worst.length?`<table><thead><tr>${th('System')}${th('Tier')}${th('Gaps')}</tr></thead><tbody>${worst.map(s=>`<tr>${td('<b>'+esc(s.name)+'</b>')}${td(String(s.tier))}${td(esc(evaluate(s).filter(c=>c.status!=='pass').map(c=>CRIT_SHORT[c.id]).join(', ')))}</tr>`).join('')}</tbody></table>`:'<p>Every Tier 0 and Tier 1 system meets its standard.</p>'}</section>
</div>
<section class="dec"><h2>Decisions needed (${dec.length})</h2>${dec.length?`<table><thead><tr>${th('Decision')}${th('Waiting on')}${th('When')}</tr></thead><tbody>${dec.slice(0,5).map(x=>`<tr>${x.map(c=>td(esc(c))).join('')}</tr>`).join('')}</tbody></table>${dec.length>5?`<p style="margin:1mm 0 0">and ${dec.length-5} more in OmniOps.</p>`:''}`:'<p>Nothing is waiting for a decision.</p>'}</section>
<div class="foot"><span>Prepared from OmniOps AI. All figures on this page are invented sample data.</span><span>Saving counts only when confirmed against billing by someone other than the owner. Targets and verified savings are never added together.</span></div>
</div></body></html>`;
  },
  /* Opens the pack in a new window and also saves it as a file (BRD-003). */
  exportPack(){
    const html=this.html(),url=URL.createObjectURL(new Blob([html],{type:'text/html'})),w=window.open(url,'_blank');
    download('omniops-board-pack-'+TODAYISO+'.html',html,'text/html');
    toast(w?'Board pack opened in a new window and downloaded.':'Your browser blocked the new window. The board pack was downloaded instead.');
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
};

const A9={
  'brd9-export':()=>BRD9.exportPack(),
  'dig9-preview':()=>DIG9.preview(),
  'dig9-go':t=>{closeOverlay();go(t.dataset.id)}
};
