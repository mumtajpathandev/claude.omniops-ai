'use strict';
/* Release 1.1: People and Teams (PPL-001..014, TEAM-001..016 in docs/prd/_fragment-people-teams.md).
   OmniOps is meant to be the reconciled source of truth for people, teams and service health, with the source and the last sync shown
   beside every fact. Every person, team and figure here is invented SAMPLE data. Work facts only: name, email, title, manager, team,
   city and status (PPL-002). Pure rules mirror packages/domain/src/teams.ts (tested there). Names are prefixed PPL10 / TEAM10. */

/* ---------- pure rules: mirror packages/domain/src/teams.ts ---------- */
const TEAM10_FIELDS=['name','leadId','memberIds','costCentre','parentTeamId'];
const TEAM10_FIELD_L={name:'Name',leadId:'Lead',memberIds:'Members',costCentre:'Cost centre',parentTeamId:'Parent team'};
const TEAM10_KINDS=['team-without-lead','single-member-team','member-left','member-not-in-directory','duplicate-teams','person-on-many-teams','no-on-call','team-without-systems','team-missing-in-source','field-disagreement'];
const TEAM10_KIND_L={
 'team-without-lead':['No lead','A team nobody leads.'],
 'single-member-team':['One member','Nobody can cover for the only member.'],
 'member-left':['Member has left','Still on a team after leaving the directory.'],
 'member-not-in-directory':['Member not in directory','An id the identity provider does not know.'],
 'duplicate-teams':['Looks like a duplicate','Two teams share at least 80% of their members.'],
 'person-on-many-teams':['On 3 or more teams','Check the person is not over-counted.'],
 'no-on-call':['No on-call cover','The team owns systems and none has an on-call rota.'],
 'team-without-systems':['Owns no systems','A team that owns nothing is easy to forget.'],
 'team-missing-in-source':['Missing in a source','Present in one source and absent from another.'],
 'field-disagreement':['Sources disagree','Lead, members or cost centre differ between sources.']
};
const TEAM10_FIX={'team-without-lead':'Assign lead','single-member-team':'Confirm as intended','member-left':'Remove from team','member-not-in-directory':'Remove from team','duplicate-teams':'Merge teams','person-on-many-teams':'Confirm as intended','no-on-call':'Add on-call link','team-without-systems':'Confirm as intended','team-missing-in-source':'Propose merged record','field-disagreement':'Propose merged record'};
const TEAM10_PREC={name:['Service catalog','Directory group','Microsoft Teams','GitHub'],leadId:['Directory group','Service catalog','Microsoft Teams','GitHub'],memberIds:['Directory group','Microsoft Teams','GitHub','Service catalog'],costCentre:['Service catalog','Directory group'],parentTeamId:['Service catalog','Directory group']};
const t10norm=s=>String(s).trim().toLowerCase();
const t10uniq=a=>[...new Set(a)];
const t10sorted=a=>t10uniq(a).sort();
const t10same=(a,b)=>{const x=t10sorted(a),y=t10sorted(b);return x.length===y.length&&x.every((v,i)=>v===y[i])};
const t10all=t=>t10uniq(t.leadId?[t.leadId,...t.memberIds]:t.memberIds);
function team10Overlap(a,b){const x=new Set(a),y=new Set(b);if(!x.size||!y.size)return 0;let n=0;for(const v of x)if(y.has(v))n++;return n/(x.size+y.size-n)}
const t10show=v=>v==null||v===''?'Unknown':Array.isArray(v)?`${v.length} members`:String(v);
function team10Health(teams,people,systems,sources){
 const out=[],byId=new Map(people.map(p=>[p.id,p])),add=(f,key)=>out.push({...f,id:`${f.kind}:${key}`});
 for(const t of teams){
  if(!t.leadId)add({kind:'team-without-lead',teamIds:[t.id],detail:`${t.name} has no lead.`},t.id);
  if(t.memberIds.length===1)add({kind:'single-member-team',teamIds:[t.id],detail:`${t.name} has one member, so nobody can cover for them.`},t.id);
  for(const pid of t10all(t)){const p=byId.get(pid);
   if(!p)add({kind:'member-not-in-directory',teamIds:[t.id],personId:pid,detail:`${pid} is on ${t.name} but is not in the directory.`},`${t.id}:${pid}`);
   else if(p.status==='left')add({kind:'member-left',teamIds:[t.id],personId:pid,detail:`${p.name} has left the directory but is still on ${t.name}.`},`${t.id}:${pid}`)}
  const mine=systems.filter(s=>s.teamId===t.id);
  if(!mine.length)add({kind:'team-without-systems',teamIds:[t.id],detail:`${t.name} owns no systems.`},t.id);
  else if(!mine.some(s=>s.onCall===true)&&mine.some(s=>s.onCall===false))add({kind:'no-on-call',teamIds:[t.id],detail:`${t.name} owns ${mine.length} system${mine.length===1?'':'s'} and none has on-call cover.`},t.id);
 }
 const sorted=[...teams].sort((a,b)=>a.id.localeCompare(b.id));
 for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){const a=sorted[i],b=sorted[j],o=team10Overlap(t10all(a),t10all(b));
  if(o>=0.8)add({kind:'duplicate-teams',teamIds:[a.id,b.id],detail:`${a.name} and ${b.name} share ${Math.round(o*100)}% of their members.`},`${a.id}:${b.id}`)}
 const count=new Map();for(const t of teams)for(const pid of t10all(t))count.set(pid,[...(count.get(pid)||[]),t.id]);
 for(const [pid,ids] of [...count].sort((a,b)=>a[0].localeCompare(b[0])))if(ids.length>=3){const p=byId.get(pid);add({kind:'person-on-many-teams',teamIds:ids.slice().sort(),personId:pid,detail:`${p?p.name:pid} is on ${ids.length} teams.`},pid)}
 const live=sources.filter(s=>s.teams.length>0),keys=new Map();
 const keyOf=st=>{const t=teams.find(x=>(st.teamId!==undefined&&x.id===st.teamId)||t10norm(x.name)===t10norm(st.name));return t?'t:'+t.id:'n:'+t10norm(st.name)};
 for(const s of live)for(const st of s.teams){const k=keyOf(st),hit=teams.find(x=>'t:'+x.id===k),e=keys.get(k)||{label:hit?hit.name:st.name,teamId:hit?hit.id:null,seen:new Map()};e.seen.set(s.source,st);keys.set(k,e)}
 for(const [k,e] of [...keys].sort((a,b)=>a[0].localeCompare(b[0]))){
  const absent=live.filter(s=>!e.seen.has(s.source)).map(s=>s.source),present=[...e.seen.keys()];
  if(absent.length)add({kind:'team-missing-in-source',teamIds:e.teamId?[e.teamId]:[],sources:absent,detail:`${e.label} is in ${present.join(', ')} but missing from ${absent.join(', ')}.`},k);
  for(const f of ['leadId','memberIds','costCentre']){
   const v=[...e.seen].filter(([,st])=>st[f]!==undefined).map(([source,st])=>({source,value:st[f]}));
   if(v.length<2)continue;const first=v[0].value;
   if(v.some(x=>f==='memberIds'?!t10same(first,x.value):(x.value==null?null:x.value)!==(first==null?null:first)))
    add({kind:'field-disagreement',teamIds:e.teamId?[e.teamId]:[],field:f,sources:v.map(x=>x.source),detail:`${e.label}: ${f==='memberIds'?'members':f==='leadId'?'lead':'cost centre'} differs. ${v.map(x=>`${x.source} says ${t10show(x.value)}`).join('; ')}.`},`${k}:${f}`)}
 }
 const ord=new Map(TEAM10_KINDS.map((k,i)=>[k,i]));
 return out.sort((a,b)=>(ord.get(a.kind)-ord.get(b.kind))||a.id.localeCompare(b.id));
}
const t10clone=v=>Array.isArray(v)?[...v].sort():v;
const t10sameVal=(a,b)=>Array.isArray(a)&&Array.isArray(b)?t10same(a,b):(a==null?null:a)===(b==null?null:b);
function team10Propose(current,obs,prec=TEAM10_PREC){
 const record={...current,memberIds:[...current.memberIds],sources:{...current.sources}},differences=[],changedFields=[];
 for(const f of TEAM10_FIELDS){
  const seen=obs.filter(o=>o[f]!==undefined);if(!seen.length)continue;
  const rank=s=>{const i=prec[f].indexOf(s);return i<0?prec[f].length:i};
  const best=[...seen].sort((a,b)=>rank(a.source)-rank(b.source)||b.observedAt.localeCompare(a.observedAt)||a.source.localeCompare(b.source))[0];
  const chosen=t10clone(best[f]),cur=t10clone(current[f]);
  const values=[{source:'OmniOps record',value:cur},...seen.map(o=>({source:o.source,value:t10clone(o[f])}))];
  const distinct=values.some(v=>!t10sameVal(v.value,values[0].value)),changes=!t10sameVal(chosen,cur);
  if(distinct)differences.push({field:f,values,chosen,chosenFrom:best.source,changes});
  if(changes){changedFields.push(f);record[f]=chosen}
  if(changes||!current.sources[f])record.sources[f]={source:best.source,observedAt:best.observedAt};
 }
 return {record,differences,changedFields};
}
function team10Due(team,last,today,days=30){
 const dn=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?Date.parse(s+'T00:00:00Z')/864e5:NaN;
 const since=last==null?NaN:dn(today)-dn(String(last).slice(0,10));
 if(!Number.isFinite(since))return {teamId:team.id,due:true,overdue:true,daysSince:null,daysOverdue:0};
 return {teamId:team.id,due:since>=days,overdue:since>days,daysSince:since,daysOverdue:Math.max(0,since-days)};
}

/* ---------- sample data: people (work facts only) ---------- */
const PPL10_SRC={idp:'Identity provider (Entra ID)',grp:'Directory group',gh:'GitHub',cat:'Service catalog',pd:'PagerDuty',omni:'OmniOps'};
const PPL10_SYNC={idp:'Dec 8, 06:00',grp:'Dec 8, 06:00',gh:'Dec 6, 22:10 (behind schedule)',cat:'Dec 8, 05:30',pd:'Dec 8, 06:15',omni:'Live'};
/* id, name, title, manager, primary team, city, status */
const PPL10=[
 ['maya','Maya Fischer','Chief technology officer',null,'Engineering','London','active'],
 ['elena','Elena Rossi','Head of governance','maya','Governance','London','active'],
 ['farid','Farid Haddad','Technology risk','elena','Governance','London','active'],
 ['dara','Dara Mensah','Engineering manager','maya','Engineering','London','active'],
 ['chen','Chen Wu','Platform engineer','dara','Platform','London','active'],
 ['aisha','Aisha Khan','Service owner, Checkout','chen','Platform','Austin','active'],
 ['ben','Ben Ortiz','SRE, Payments','dara','Payments','Berlin','active'],
 ['priya','Priya Nair','Payments engineer','ben','Payments','Berlin','active'],
 ['marco','Marco Dias','Payments engineer','ben','Payments','Lisbon','active'],
 ['ines','Ines Garcia','Billing engineer','ben','Payments','Lisbon','active'],
 ['sofia','Sofia Lindqvist','Identity lead','dara','Identity','Toronto','active'],
 ['tom','Tom Walsh','Platform engineer','chen','Platform','Austin','left'],
 ['omar','Omar Rahman','Platform engineer','chen','Platform','Toronto','active'],
 ['lena','Lena Vogel','Data lead','dara','Data','Berlin','active'],
 ['nina','Nina Okafor','Data engineer','lena','Data','Berlin','active'],
 ['kofi','Kofi Boateng','Data engineer','lena','Data','London','active'],
 ['raj','Raj Patel','Analytics lead','dara','Analytics','Leeds','active'],
 ['mei','Mei Zhang','Analytics engineer','raj','Analytics','Leeds','active'],
 ['sam','Sam Reyes','BI developer','raj','Analytics',null,'active'],
 ['yuki','Yuki Tanaka','ML lead','dara','ML','Tokyo','active'],
 ['leo','Leo Marchetti','ML engineer','yuki','ML','Berlin','active'],
 ['anya','Anya Volkov','ML engineer','yuki','ML','London','left'],
 ['hugo','Hugo Brandt','Infrastructure lead','dara','Infrastructure','Leeds','active'],
 ['jonas','Jonas Eriksen','Infrastructure engineer','hugo','Infrastructure','Lisbon','active'],
 ['fatima','Fatima Zahra','Infrastructure engineer','hugo','Infrastructure','Toronto','active'],
 ['gabe','Gabe Lewis','Platform operations engineer','hugo','Platform Ops','Leeds','active'],
 ['ruth','Ruth Adler','Platform engineer','chen','Platform','London','active'],
 ['victor','Victor Hale','SRE, Platform','chen','Platform','Austin','active'],
 ['elif','Elif Demir','QA engineer','dara','Engineering','Berlin','active'],
 ['noah','Noah Becker','Contract engineer','dara','Engineering','Leeds','left'],
 ['zoe','Zoe Park','Engineer','dara','Engineering','London','on-leave']
].map(r=>({id:r[0],name:r[1],email:r[1].toLowerCase().replace(/[^a-z ]/g,'').replace(/ /g,'.')+'@acme.example',title:r[2],managerId:r[3],team:r[4],city:r[5],status:r[6]}));
/* known gaps in the source (shown as Unknown, never as blank or zero) */
PPL10.find(p=>p.id==='ruth').title=null;
PPL10.find(p=>p.id==='victor').managerId=null;
const PPL10_PD_ON=['chen','omar','priya','marco','ben','lena','sofia','tom','victor','yuki','jonas'];   /* on a PagerDuty rota */
const PPL10_PD_IN=[...PPL10_PD_ON,'aisha','ines','nina','kofi','raj','mei','leo','hugo','fatima','gabe','ruth','dara']; /* in PagerDuty at all */
const ppl10=id=>PPL10.find(p=>p.id===id)||null;
const ppl10Name=id=>{const p=ppl10(id);return p?p.name:id+' (not in directory)'};
const ppl10Short=p=>p.name.split(' ')[0]+' '+p.name.split(' ').slice(-1)[0][0]+'.';
const ppl10Unk=()=>pill('unk','Unknown');
const PPL10_ST={active:['good','Active'],'on-leave':['info','On leave'],left:['crit','Left']};
const ppl10Pill=s=>pill(...PPL10_ST[s]);
const ppl10Level=p=>{const u=USERS.find(x=>x.id===p.id);return u?u.role:'L1'};
const ppl10Roles=p=>{const u=USERS.find(x=>x.id===p.id);return u?[...rolesOf(u)]:[]};
const ppl10Chain=p=>{const out=[],seen=new Set([p.id]);let m=p.managerId&&ppl10(p.managerId);while(m&&!seen.has(m.id)){out.push(m);seen.add(m.id);m=m.managerId&&ppl10(m.managerId)}return out};
const ppl10Owns=p=>SYSTEMS.filter(s=>s.owner===ppl10Short(p));
const ppl10Inis=p=>D.initiatives.filter(i=>i.ownerId===p.id&&i.status!=='verified'&&i.status!=='cancelled');
const ppl10TeamsOf=id=>D.teams.filter(t=>t10all(t).includes(id));

/* ---------- sample data: teams, sources, confirmations ---------- */
const TEAM10_IDS=Object.fromEntries(['Platform','Data','Payments','Analytics','ML','Identity','Engineering','Infrastructure','Platform Ops','Governance'].map(n=>[n,'tm-'+n.toLowerCase().replace(/ /g,'-')]));
(function(){
 const prov=(f)=>({source:f==='costCentre'||f==='parentTeamId'?'Service catalog':'Directory group',observedAt:inDays(f==='costCentre'?0:-1)});
 const mk=(name,lead,members,cc,parent)=>{const t={id:TEAM10_IDS[name],name,leadId:lead,memberIds:members,costCentre:cc,parentTeamId:parent?TEAM10_IDS[parent]:null,sources:{}};
  TEAM10_FIELDS.forEach(f=>{if(f==='costCentre'&&cc==null)return;if(f==='leadId'&&lead==null)return;t.sources[f]=prov(f)});return t};
 D.teams=[
  mk('Engineering','dara',['dara','elif','noah','zoe'],'CC-1000',null),
  mk('Platform','chen',['chen','aisha','tom','omar','ruth','victor','hugo'],'CC-1010','Engineering'),
  mk('Payments','ben',['ben','priya','marco','ines'],'CC-1020','Engineering'),
  mk('Identity','sofia',['sofia'],'CC-1030','Engineering'),
  mk('Infrastructure','hugo',['hugo','jonas','fatima','gabe','chen'],'CC-1040','Engineering'),
  mk('Data','lena',['lena','nina','kofi'],'CC-2040','Engineering'),
  mk('Analytics',null,['raj','mei','sam'],'CC-2050','Data'),
  mk('ML','yuki',['yuki','leo','anya'],null,'Data'),
  mk('Platform Ops',null,['hugo','jonas','fatima','gabe'],'CC-1011','Platform'),
  mk('Governance','elena',['elena','farid'],'CC-3000',null)
 ];
 const ids=n=>TEAM10_IDS[n],S1={source:'Directory group',observedAt:inDays(0)},S2={source:'GitHub',observedAt:inDays(-2)},S3={source:'Service catalog',observedAt:inDays(0)};
 D.teamSources=[
  {...S1,teams:D.teams.map(t=>({teamId:t.id,name:t.name,leadId:t.name==='Analytics'?'raj':t.leadId,memberIds:[...t.memberIds],costCentre:t.name==='ML'?'CC-2060':t.costCentre,parentTeamId:t.parentTeamId}))},
  {...S2,teams:[
   {name:'Engineering',memberIds:['dara','elif','zoe']},
   {name:'Platform',leadId:'chen',memberIds:['chen','aisha','omar','victor','hugo','gabe']},
   {name:'Payments',leadId:'ben',memberIds:['ben','priya','marco','ines']},
   {name:'Infrastructure',leadId:'hugo',memberIds:['hugo','jonas','fatima','gabe','chen']},
   {name:'Data',leadId:'lena',memberIds:['lena','nina','kofi']},
   {name:'Analytics',leadId:'mei',memberIds:['raj','mei','sam']},
   {name:'ML',leadId:'leo',memberIds:['yuki','leo']},
   {name:'Platform Ops',memberIds:['hugo','jonas','fatima','gabe']}]},
  {...S3,teams:[
   {name:'Engineering',leadId:'dara',costCentre:'CC-1000'},
   {name:'Platform',leadId:'chen',costCentre:'CC-1010',parentTeamId:ids('Engineering')},
   {name:'Payments',leadId:'ben',costCentre:'CC-1020',parentTeamId:ids('Engineering')},
   {name:'Identity',leadId:'sofia',costCentre:'CC-1030',parentTeamId:ids('Engineering')},
   {name:'Infrastructure',leadId:'hugo',costCentre:'CC-1040',parentTeamId:ids('Engineering')},
   {name:'Data',leadId:'lena',costCentre:'CC-2040',parentTeamId:ids('Engineering')},
   {name:'Analytics',leadId:'raj',costCentre:'CC-2050',parentTeamId:ids('Data')},
   {name:'ML',leadId:'yuki',costCentre:'CC-2060',parentTeamId:ids('Data')}]}
 ];
 const c=(n,by,d,result,note)=>({id:'tc-'+n,teamId:ids(n),by,at:inDays(d),result,note:note||''});
 D.teamConfirmations=[c('Engineering','dara',-5,'confirmed'),c('Platform','chen',-12,'confirmed'),c('Data','lena',-29,'confirmed'),c('ML','yuki',-33,'corrected','Cost centre moved to CC-2060.'),c('Payments','ben',-41,'confirmed'),c('Governance','elena',-18,'confirmed')];
})();
D.teamAcks={};      /* finding id -> {by, at, note}: accepted as intended */
D.teamOncall={};    /* team id -> {url, by, at}: on-call link added */
const team10=id=>D.teams.find(t=>t.id===id)||null;
const team10Of=name=>team10(TEAM10_IDS[name]);
const team10Sys=t=>SYSTEMS.filter(s=>TEAM10_IDS[s.team]===t.id);
const team10Systems=()=>SYSTEMS.map(s=>({id:s.id,name:s.name,teamId:TEAM10_IDS[s.team],onCall:s.facts.onCall?true:!!D.teamOncall[TEAM10_IDS[s.team]]}));
const team10Findings=()=>team10Health(D.teams,PPL10,team10Systems(),D.teamSources);
const team10Open=()=>team10Findings().filter(f=>!D.teamAcks[f.id]);
const team10Sum=list=>({problems:list.length,teams:new Set(list.flatMap(f=>f.teamIds)).size});
const team10Cost=t=>team10Sys(t).reduce((a,s)=>a+s.cost,0);
const team10Last=t=>{const l=D.teamConfirmations.filter(c=>c.teamId===t.id).sort((a,b)=>b.at.localeCompare(a.at))[0];return l||null};
const team10Conf=t=>{const l=team10Last(t);return {last:l,...team10Due(t,l?l.at:null,TODAYISO)}};
const team10Depth=(t,seen=new Set())=>{if(!t.parentTeamId||seen.has(t.id))return 0;seen.add(t.id);const p=team10(t.parentTeamId);return p?1+team10Depth(p,seen):0};
function team10Tree(){ /* depth-first, parents before children, alphabetical among siblings */
 const out=[],kids=p=>D.teams.filter(t=>(t.parentTeamId||null)===p||(p===null&&t.parentTeamId&&!team10(t.parentTeamId))).sort((a,b)=>a.name.localeCompare(b.name));
 const walkT=(p,seen)=>kids(p).forEach(t=>{if(seen.has(t.id))return;seen.add(t.id);out.push(t);walkT(t.id,seen)});walkT(null,new Set());return out;
}
const team10Tier=t=>{const l=team10Sys(t).filter(s=>s.tier<=1);return {n:l.length,meets:l.filter(s=>verdict(s)==='meets').length}};
const team10Link=(tid,label)=>`<button class="rowlink" data-act="team10-open" data-id="${esc(tid)}">${esc(label)}</button>`;
const pplLink=(id,label)=>ppl10(id)?`<button class="rowlink" data-act="ppl10-open" data-id="${esc(id)}">${esc(label||ppl10(id).name)}</button>`:esc(id+' (not in directory)');
const ppl10GoAdmin=()=>btn('Open People and roles (Admin)',{act:'go',attrs:'data-go="admin"',sm:1,icon:'ext'});
const t10fact=(v,src,extra)=>`${v}<span class="ppl10-src">${esc(PPL10_SRC[src])} · synced ${esc(PPL10_SYNC[src])}${extra?' · '+extra:''}</span>`;

/* ======================================================================= People directory ======================================================================= */
function ppl10Cols(){return [
 {k:'name',h:'Person',v:p=>p.name,r:p=>`<b>${esc(p.name)}</b><div class="muted sm">${esc(p.email)}</div>`},
 {k:'title',h:'Title',v:p=>p.title||'Unknown',s:p=>p.title,r:p=>p.title?esc(p.title):ppl10Unk()},
 {k:'team',h:'Team',v:p=>p.team||'Unknown',s:p=>p.team,r:p=>p.team?esc(p.team):ppl10Unk()},
 {k:'mgr',h:'Manager',v:p=>p.managerId?ppl10Name(p.managerId):'Unknown',s:p=>p.managerId&&ppl10Name(p.managerId),r:p=>p.managerId?esc(ppl10Name(p.managerId)):ppl10Unk()},
 {k:'city',h:'City',v:p=>p.city||'Unknown',s:p=>p.city,r:p=>p.city?esc(p.city):ppl10Unk()},
 {k:'level',h:'Level',v:p=>ppl10Level(p)},
 {k:'status',h:'Status',v:p=>PPL10_ST[p.status][1],r:p=>ppl10Pill(p.status)+(p.status==='left'&&ppl10TeamsOf(p.id).length?`<div class="muted sm">Still on ${ppl10TeamsOf(p.id).length} ${plural(ppl10TeamsOf(p.id).length,'team')}</div>`:'')},
 {k:'act',h:'',v:p=>'Open',r:p=>btn('Open',{act:'ppl10-open',id:p.id,sm:1})}
]}
pages.people=()=>{
  const left=PPL10.filter(p=>p.status==='left'),stuck=left.filter(p=>ppl10TeamsOf(p.id).length),gaps=PPL10.filter(p=>!p.title||!p.managerId||!p.city).length;
  return head({crumb:'People / People directory',answer:`${PPL10.length} people are in the directory${stuck.length?`, and ${stuck.length} who have left ${stuck.length===1?'is':'are'} still on a team`:''}.`,
   sub:`Work facts only: name, email, title, manager, team, city and status. Each fact shows where it came from and when it last synced. A missing fact is shown as Unknown. Everyone in the directory can read OmniOps (viewer by default); levels and named roles are managed in Admin. <b>SAMPLE data.</b>`,
   actions:ppl10GoAdmin()})
  +ledger([
   {l:'People in the directory',v:String(PPL10.length),n:`${PPL10.filter(p=>p.status==='active').length} active, ${PPL10.filter(p=>p.status==='on-leave').length} on leave, ${left.length} left`,viz:meter([{p:PPL10.filter(p=>p.status==='active').length/PPL10.length*100,c:'var(--ok)'},{p:PPL10.filter(p=>p.status==='on-leave').length/PPL10.length*100,c:'var(--series)'},{p:left.length/PPL10.length*100,c:'var(--bad)'}],'Active, on leave and left')},
   {l:'Left but still on a team',v:String(stuck.length),n:stuck.length?stuck.map(p=>p.name).join(', '):'None',go:'teamhealth'},
   {l:'Facts missing',v:String(gaps),n:'People with an unknown title, manager or city'},
   {l:'Source last synced',v:esc(PPL10_SYNC.idp),n:`${esc(PPL10_SRC.idp)}. GitHub is behind: ${esc(PPL10_SYNC.gh)}.`}])
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Everyone</h3><p class="q">Search, sort and filter. Select a person for their work facts, with the source beside each one.</p></div></div>${dt('ppl10',{label:'People',cols:ppl10Cols(),rows:PPL10,exportName:'omniops-people-sample',attrs:p=>`data-act="ppl10-open" data-id="${esc(p.id)}"`})}</section>`
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Where each fact comes from</h3><p class="q">OmniOps holds the reconciled view and always keeps the source. It does not replace these systems.</p></div><div class="acts">${btn('Export CSV',{act:'ppl10-export',id:'truth',sm:1,icon:'download'})}</div></div>${tbl({label:'Sources of truth',cols:PPL10_TRUTH_COLS.map(h=>({h})),rows:PPL10_TRUTH.map(r=>({cells:r.map(esc)}))})}</section>`;
};
const PPL10_TRUTH_COLS=['Fact','System of record','Last synced (sample)'];
const PPL10_TRUTH=[['Person, email, title, manager, status, city','Identity provider (HR system optional)',PPL10_SYNC.idp],['Team membership','Directory groups, Microsoft Teams, GitHub or GitLab teams',PPL10_SYNC.grp+'; GitHub '+PPL10_SYNC.gh],['System ownership','Service catalog, CMDB, CODEOWNERS',PPL10_SYNC.cat],['On-call','PagerDuty',PPL10_SYNC.pd],['Cost allocation','Cloud tags and the service catalog cost centre',PPL10_SYNC.cat],['Level and named roles','OmniOps (granted, audited)',PPL10_SYNC.omni]];
function ppl10Body(id){
  const p=ppl10(id);if(!p)return '<p>This person is not in the directory.</p>';
  const chain=ppl10Chain(p),teams=ppl10TeamsOf(p.id),owns=ppl10Owns(p),inis=ppl10Inis(p),roles=ppl10Roles(p),isU=USERS.some(u=>u.id===p.id);
  const oncall=PPL10_PD_ON.includes(p.id)?['Yes, on a rota',pill('good','On-call')]:PPL10_PD_IN.includes(p.id)?['No, in PagerDuty but on no rota','']:null;
  return (p.status==='left'?callout('crit',`<b>${esc(p.name)} has left the directory.</b> ${teams.length?`Still on ${teams.map(t=>esc(t.name)).join(', ')}.`:'No longer on any team.'} ${owns.length?`Still named owner of ${owns.map(s=>esc(s.name)).join(', ')}.`:''} ${PPL10_PD_ON.includes(p.id)?'Still on a PagerDuty rota.':''}`):'')
   +kv([
    ['Status',t10fact(ppl10Pill(p.status),'idp')],
    ['Title',t10fact(p.title?esc(p.title):ppl10Unk(),'idp')],
    ['Email',t10fact(esc(p.email),'idp')],
    ['City',t10fact(p.city?esc(p.city):ppl10Unk(),'idp')],
    ['Manager',t10fact(p.managerId?pplLink(p.managerId):ppl10Unk(),'idp')],
    ['Manager chain',t10fact(chain.length?chain.map(m=>pplLink(m.id)+` <span class="muted sm">${esc(m.title||'Unknown title')}</span>`).join(' <span aria-hidden="true">›</span> '):(p.managerId?'Top of the chain':ppl10Unk()),'idp')],
    ['Team',t10fact(teams.length?teams.map(t=>team10Link(t.id,t.name)+(t.leadId===p.id?' <span class="muted sm">(lead)</span>':'')).join(', '):ppl10Unk(),'grp',teams.length>2?`${teams.length} teams, check for over-counting`:'')],
    ['Level',t10fact(esc(ppl10Level(p)),'omni',isU?'':'viewer by default')],
    ['Named roles',t10fact(roles.length?roles.map(r=>`<span class="chip">${esc(ROLE_INFO[r]?ROLE_INFO[r][0]:r)}</span>`).join(' '):'None','omni')],
    ['Owned systems',t10fact(owns.length?owns.map(s=>`${esc(s.name)} ${pill(s.tier===0?'crit':s.tier===1?'warn':'neutral',TIER_NAME[s.tier])}`).join('<br>'):'None on record','cat')],
    ['On-call',oncall?t10fact(oncall[0]+' '+oncall[1],'pd'):t10fact(ppl10Unk()+' <span class="muted sm">Not in PagerDuty</span>','pd')],
    ['Open initiatives owned',t10fact(inis.length?inis.map(i=>esc(i.title)+' <span class="muted sm">'+esc(INI_STATE[i.status][1])+'</span>').join('<br>'):'None','omni')]
   ])
   +`<div class="pacts" style="margin-top:14px">${ppl10GoAdmin()}</div><p class="sm muted" style="margin:10px 0 0">Work facts only. OmniOps holds no personal data beyond name, email, title, manager, team, city and status.</p>`;
}

/* ======================================================================= Teams ======================================================================= */
function team10Rows(){const open=team10Open();return team10Tree().map(t=>({t,depth:team10Depth(t),sys:team10Sys(t),cost:team10Cost(t),tier:team10Tier(t),n:open.filter(f=>f.teamIds.includes(t.id)).length,conf:team10Conf(t)}))}
function team10Cols(){return [
 {k:'team',h:'Team',v:r=>r.t.name,r:r=>`<div class="tm10-ind" style="--d:${r.depth}">${team10Link(r.t.id,r.t.name)}${r.depth?`<span class="muted sm"> under ${esc((team10(r.t.parentTeamId)||{name:''}).name)}</span>`:''}</div>`},
 {k:'lead',h:'Lead',v:r=>r.t.leadId?ppl10Name(r.t.leadId):'None',r:r=>r.t.leadId?esc(ppl10Name(r.t.leadId)):'<span class="urgent">No lead</span>'},
 {k:'members',h:'Members',num:1,v:r=>r.t.memberIds.length},
 {k:'cc',h:'Cost centre',v:r=>r.t.costCentre||'Unknown',s:r=>r.t.costCentre,r:r=>r.t.costCentre?esc(r.t.costCentre):ppl10Unk()},
 {k:'sys',h:'Systems',num:1,v:r=>r.sys.length},
 {k:'cost',h:'System cost a month',num:1,v:r=>r.cost,r:r=>r.sys.length?usdK(r.cost):'$0'},
 {k:'tier',h:'Tier 0 and 1 meeting standard',v:r=>r.tier.n?`${r.tier.meets} of ${r.tier.n}`:'No Tier 0 or 1 systems',s:r=>r.tier.n?r.tier.meets/r.tier.n:null,r:r=>r.tier.n?`<div style="display:flex;gap:10px;align-items:center;min-width:150px"><div style="flex:1">${meter([{p:r.tier.meets/r.tier.n*100,c:'var(--ok)'},{p:(r.tier.n-r.tier.meets)/r.tier.n*100,h:1}],`${r.t.name}: ${r.tier.meets} of ${r.tier.n} Tier 0 and 1 systems meet the standard`)}</div><b>${r.tier.meets}/${r.tier.n}</b></div>`:'<span class="muted sm">No Tier 0 or 1 systems</span>'},
 {k:'prob',h:'Data problems',num:1,v:r=>r.n,r:r=>r.n?`<b class="urgent">${r.n}</b>`:'0'},
 {k:'act',h:'',v:r=>'Open',r:r=>btn('Open',{act:'team10-open',id:r.t.id,sm:1})}
]}
pages.teams=()=>{
  const rows=team10Rows(),sys=SYSTEMS,cost=sys.reduce((a,s)=>a+s.cost,0),bad=rows.filter(r=>r.n).length;
  return head({crumb:'People / Teams',answer:`${rows.length} teams own ${sys.length} systems costing ${usdK(cost)} a month, and ${bad} of the teams ${bad===1?'has':'have'} a data problem to fix.`,
   sub:`The organisation as the sources describe it, reconciled by OmniOps. Select a team to compare what the directory, GitHub and the service catalog say, and to propose one merged record. <b>SAMPLE data.</b>`,
   actions:btn('Team data health',{act:'go',attrs:'data-go="teamhealth"',sm:1,icon:'ext'})+ppl10GoAdmin()})
  +ledger([
   {l:'Teams',v:String(rows.length),n:`${rows.filter(r=>!r.t.parentTeamId).length} at the top, the rest under a parent`},
   {l:'Without a lead',v:String(rows.filter(r=>!r.t.leadId).length),n:rows.filter(r=>!r.t.leadId).map(r=>r.t.name).join(', ')||'None',go:'teamhealth'},
   {l:'System cost a month',v:usdK(cost),n:'Summed from each team’s systems. Cloud spend by business unit is on FinOps.',go:'finops'},
   {l:'Tier 0 meeting standard',v:`${tierRollup(sys)[0].meeting}/${tierRollup(sys)[0].systems}`,n:'Across all teams. Tier compliance has the detail.',go:'tiers'}])
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Organisation structure</h3><p class="q">Parents come first, children are indented. Cost is the monthly cost of the systems the team owns. Select a team to open it.</p></div></div>${dt('team10',{label:'Teams',cols:team10Cols(),rows,exportName:'omniops-teams-sample',attrs:r=>`data-act="team10-open" data-id="${esc(r.t.id)}"`,size:25})}</section>`;
};
function team10Cell(f,v,t){ /* one source value, as text */
  if(f==='leadId')return v==null?'None':ppl10Name(v);
  if(f==='memberIds')return `${v.length} members`;
  if(f==='parentTeamId')return v==null?'None':(team10(v)||{name:v}).name;
  return v==null?'None':String(v);
}
function team10SrcTable(t){
  const names=D.teamSources.map(s=>s.source),find=s=>s.teams.find(x=>(x.teamId&&x.teamId===t.id)||t10norm(x.name)===t10norm(t.name));
  const fields=['leadId','memberIds','costCentre','parentTeamId'];
  const cur=Object.fromEntries(fields.map(f=>[f,t[f]]));
  const rows=fields.map(f=>{
    const vals=D.teamSources.map(s=>{const st=find(s);return !st?{miss:'team'}:st[f]===undefined?{miss:'field'}:{v:st[f]}});
    const known=[{v:cur[f]},...vals.filter(x=>!x.miss)],differs=known.some(x=>!t10sameVal(x.v,known[0].v));
    const cellOf=x=>{if(x.miss==='team')return `<span class="muted">Not in this source</span>`;if(x.miss==='field')return ppl10Unk();
      let h=esc(team10Cell(f,x.v,t));
      if(f==='memberIds'&&!t10same(x.v,cur.memberIds)){const add=x.v.filter(i=>!cur.memberIds.includes(i)).map(i=>ppl10(i)?ppl10Short(ppl10(i)):i),miss=cur.memberIds.filter(i=>!x.v.includes(i)).map(i=>ppl10(i)?ppl10Short(ppl10(i)):i);
       h+=`<div class="muted sm">${add.length?'Not on the record: '+esc(add.join(', ')):''}${add.length&&miss.length?'. ':''}${miss.length?'Missing here: '+esc(miss.join(', ')):''}</div>`}
      return h;};
    return {f,differs,cells:[`<b>${TEAM10_FIELD_L[f]}</b>`,esc(team10Cell(f,cur[f],t)),...vals.map(cellOf),differs?pill('warn','Differs'):pill('good','Agree')],text:[TEAM10_FIELD_L[f],team10Cell(f,cur[f],t),...vals.map(x=>x.miss?(x.miss==='team'?'Not in this source':'Unknown'):team10Cell(f,x.v,t)),differs?'Differs':'Agree']};
  });
  return {head:['Field','OmniOps record',...names,'Agreement'],rows,
   html:tbl({label:`Sources compared for ${t.name}`,cols:['Field','OmniOps record',...names.map(n=>n+' (synced '+(D.teamSources.find(s=>s.source===n).observedAt)+')'),'Agreement'].map(h=>({h})),rows:rows.map(r=>({cells:r.cells}))})};
}
function team10Body(id){
  const t=team10(id);if(!t)return '<p>This team no longer exists.</p>';
  const open=team10Open().filter(f=>f.teamIds.includes(t.id)),sys=team10Sys(t),inis=D.initiatives.filter(i=>i.team===t.name),cf=team10Conf(t),ed=can('team.edit'),
   pr=team10Propose(t,team10Obs(t)),tr=team10Tier(t);
  const prov=f=>t.sources[f]?`${esc(t.sources[f].source)} · observed ${esc(t.sources[f].observedAt)}`:'No source on record';
  return callout(open.length?'warn':'good',open.length?`<b>${open.length} data ${plural(open.length,'problem')}.</b> ${open.map(f=>esc(team10Detail(f))).join(' ')}`:'<b>No data problems found</b> for this team.')
   +`<div class="pacts" style="margin:12px 0">${btn('Propose merged record',{act:'team10-propose',id:t.id,kind:'primary',icon:'refresh'})}${btn('Confirm or correct',{act:'team10-confirm',id:t.id,sm:0})}</div>`
   +kv([
    ['Lead',(t.leadId?pplLink(t.leadId):'<span class="urgent">No lead</span>')+`<span class="ppl10-src">${prov('leadId')}</span>`],
    ['Parent team',(t.parentTeamId?team10Link(t.parentTeamId,(team10(t.parentTeamId)||{name:t.parentTeamId}).name):'None (top of the organisation)')+`<span class="ppl10-src">${prov('parentTeamId')}</span>`],
    ['Cost centre',(t.costCentre?esc(t.costCentre):ppl10Unk())+`<span class="ppl10-src">${prov('costCentre')}</span>`],
    ['Members',`${t.memberIds.length}<span class="ppl10-src">${prov('memberIds')}</span>`],
    ['Systems owned',`${sys.length}${sys.length?` · ${usdK(team10Cost(t))} a month`:''}<span class="ppl10-src">${esc(PPL10_SRC.cat)} · synced ${esc(PPL10_SYNC.cat)}</span>`],
    ['Tier 0 and 1',tr.n?`${tr.meets} of ${tr.n} meet their standard`:'No Tier 0 or 1 systems'],
    ['On-call',(D.teamOncall[t.id]?`Link added by ${esc(uname(D.teamOncall[t.id].by))}: ${esc(D.teamOncall[t.id].url)}`:sys.some(s=>s.facts.onCall)?'At least one system has a rota':sys.length?'No system has a rota':'No systems')+`<span class="ppl10-src">${esc(PPL10_SRC.pd)} · synced ${esc(PPL10_SYNC.pd)}</span>`],
    ['Monthly confirmation',cf.last?`${cf.overdue?pill('crit','Overdue by '+cf.daysOverdue+' days'):cf.due?pill('warn','Due now'):pill('good','Up to date')} <span class="muted sm">${esc(cf.last.result)} by ${esc(ppl10Name(cf.last.by))} on ${esc(cf.last.at)}</span>`:pill('warn','Never confirmed')]
   ])
   +`<h3 style="margin:16px 0 6px">Members</h3>`+tbl({label:`Members of ${t.name}`,cols:[{h:'Person'},{h:'Title'},{h:'Status'}],rows:t.memberIds.map(i=>{const p=ppl10(i);return {cells:[pplLink(i)+(t.leadId===i?' <span class="muted sm">(lead)</span>':''),p?(p.title?esc(p.title):ppl10Unk()):ppl10Unk(),p?ppl10Pill(p.status):pill('unk','Not in directory')]}})})
   +`<h3 style="margin:16px 0 6px">Systems</h3>`+(sys.length?tbl({label:`Systems of ${t.name}`,cols:[{h:'System'},{h:'Tier'},{h:'On-call'},{h:'Standard'}],rows:sys.map(s=>{const v=verdict(s);return {cells:[`<b>${esc(s.name)}</b>`,esc(TIER_NAME[s.tier]),s.facts.onCall?pill('good','Has a rota'):pill('warn','No rota'),v==='meets'?pill('good','Meets'):v==='fails'?pill('crit','Fails'):pill('warn','Unproven')]}})}):'<p class="muted sm">This team owns no systems.</p>')
   +`<h3 style="margin:16px 0 6px">Initiatives</h3>`+(inis.length?tbl({label:`Cost initiatives of ${t.name}`,cols:[{h:'Initiative'},{h:'Owner'},{h:'Status'}],rows:inis.map(i=>({cells:[esc(i.title),i.ownerId?esc(ppl10Name(i.ownerId)):'<span class="muted">Not handed out</span>',pill(...INI_STATE[i.status])]}))}):'<p class="muted sm">No initiatives for this team.</p>')
   +`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:16px 0 6px"><h3 style="margin:0">Sources compared</h3>${btn('Export CSV',{act:'ppl10-export',id:'src:'+t.id,sm:1,icon:'download'})}</div><p class="sm muted" style="margin:0 0 8px">A value a source does not provide is Unknown, never a disagreement. ${pr.changedFields.length?`A merged record would change ${pr.changedFields.map(f=>TEAM10_FIELD_L[f].toLowerCase()).join(', ')}.`:'The merged record would not change anything.'}</p>`+team10SrcTable(t).html;
}
function team10Obs(t){ /* what each source says about this team, as observations for team10Propose */
  return D.teamSources.flatMap(s=>{const st=s.teams.find(x=>(x.teamId&&x.teamId===t.id)||t10norm(x.name)===t10norm(t.name));if(!st)return [];
   const o={source:s.source,observedAt:s.observedAt};['leadId','memberIds','costCentre','parentTeamId'].forEach(f=>{if(st[f]!==undefined)o[f]=st[f]});return [o]});
}

/* ======================================================================= Team data health ======================================================================= */
const TEAM10S={kind:'all'};
function team10FixBtn(f){
  const label=TEAM10_FIX[f.kind],ed=can('team.edit'),t=team10(f.teamIds[0]);
  const accept=['single-member-team','person-on-many-teams','team-without-systems'].includes(f.kind);
  let dis=false,why='';
  if(accept){const c=can('team.confirm',{t});if(!c.ok){dis=true;why=c.reason}}
  else if(!ed.ok){dis=true;why=ed.reason}
  else if(!t){dis=true;why='This team is not in OmniOps yet. Add it from the directory group first.'}
  else if(f.kind==='duplicate-teams'){const b=team10(f.teamIds[1]);if(team10Sys(t).length&&b&&team10Sys(b).length){dis=true;why='Both teams own systems. Move the systems in the service catalog first, then merge.'}}
  return btn(label,{act:'ppl10-fix',id:f.id,sm:1,kind:dis?'':'primary',dis,why});
}
const team10Detail=f=>f.field==='leadId'?f.detail.replace(/says ([a-z]+)/g,(m,i)=>'says '+(ppl10(i)?ppl10(i).name:i)):f.detail;
function team10FindCols(){return [
 {k:'type',h:'Problem',v:f=>TEAM10_KIND_L[f.kind][0],r:f=>`<b>${esc(TEAM10_KIND_L[f.kind][0])}</b>`},
 {k:'team',h:'Team',v:f=>f.teamIds.map(i=>(team10(i)||{name:i}).name).join(', ')||'Not in OmniOps',r:f=>f.teamIds.length?f.teamIds.map(i=>team10Link(i,(team10(i)||{name:i}).name)).join(', '):'<span class="muted">Not in OmniOps</span>'},
 {k:'what',h:'What we found',v:f=>team10Detail(f)},
 {k:'status',h:'Status',v:f=>D.teamAcks[f.id]?'Confirmed as intended':'Open',r:f=>D.teamAcks[f.id]?pill('good','Confirmed as intended')+`<div class="muted sm">${esc(uname(D.teamAcks[f.id].by))}, ${esc(D.teamAcks[f.id].at)}</div>`:pill('warn','Open')},
 {k:'fix',h:'Fix',v:f=>TEAM10_FIX[f.kind],r:f=>D.teamAcks[f.id]?'<span class="muted sm">Done</span>':team10FixBtn(f)}
]}
function team10ConfCols(){return [
 {k:'team',h:'Team',v:r=>r.t.name,r:r=>team10Link(r.t.id,r.t.name)},
 {k:'lead',h:'Lead',v:r=>r.t.leadId?ppl10Name(r.t.leadId):'None',r:r=>r.t.leadId?esc(ppl10Name(r.t.leadId)):'<span class="urgent">No lead</span>'},
 {k:'last',h:'Last confirmed',v:r=>r.conf.last?r.conf.last.at:'Never',s:r=>r.conf.last&&r.conf.last.at,r:r=>r.conf.last?`${esc(r.conf.last.at)}<div class="muted sm">${esc(r.conf.last.result)} by ${esc(ppl10Name(r.conf.last.by))}</div>`:'<span class="muted">Never</span>'},
 {k:'state',h:'State',v:r=>r.conf.overdue?'Overdue':r.conf.due?'Due now':'Up to date',s:r=>r.conf.daysSince==null?9999:r.conf.daysSince,r:r=>r.conf.overdue?pill('crit',r.conf.daysSince==null?'Overdue, never confirmed':`Overdue by ${r.conf.daysOverdue} ${plural(r.conf.daysOverdue,'day')}`):r.conf.due?pill('warn','Due now'):pill('good',`Up to date, ${30-r.conf.daysSince} ${plural(30-r.conf.daysSince,'day')} left`)},
 {k:'act',h:'Action',v:r=>'Confirm',r:r=>{const c=can('team.confirm',{t:r.t});return `<div style="display:flex;gap:6px;flex-wrap:wrap">${btn('Confirm',{act:'team10-confirm',id:r.t.id,sm:1,kind:c.ok&&r.conf.due?'primary':'',dis:!c.ok,why:c.reason,attrs:'data-mode="confirm"'})}${btn('Correct',{act:'team10-confirm',id:r.t.id,sm:1,dis:!c.ok,why:c.reason,attrs:'data-mode="correct"'})}</div>`}}
]}
pages.teamhealth=()=>{
  const all=team10Findings(),open=all.filter(f=>!D.teamAcks[f.id]),sm=team10Sum(open),acc=all.length-open.length;
  const byKind=TEAM10_KINDS.map(k=>({k,n:open.filter(f=>f.kind===k).length,done:all.filter(f=>f.kind===k&&D.teamAcks[f.id]).length}));
  const rows=D.teams.map(t=>({t,conf:team10Conf(t)})),due=rows.filter(r=>r.conf.due),over=rows.filter(r=>r.conf.overdue);
  const mineT=rows.filter(r=>r.t.leadId===S.uid),shown=TEAM10S.kind==='all'?all:all.filter(f=>f.kind===TEAM10S.kind);
  return head({crumb:'People / Team data health',answer:sm.problems?`${sm.problems} ${plural(sm.problems,'problem')} across ${sm.teams} ${plural(sm.teams,'team')}.`:'No team data problems found.',
   sub:`OmniOps checks every team against the directory, GitHub and the service catalog. A source that has not reported is unknown, not a problem. Each problem has one fix; changes need L4 or above or a tenant administrator and are audited. <b>SAMPLE data.</b>`,
   actions:btn('Export CSV',{act:'ppl10-export',id:'types',sm:1,icon:'download'})+ppl10GoAdmin()})
  +ledger([
   {l:'Open problems',v:String(sm.problems),n:`${sm.teams} of ${D.teams.length} teams affected${acc?`, ${acc} accepted as intended`:''}`,viz:meter([{p:D.teams.length?sm.teams/D.teams.length*100:0,c:'var(--bad)'}],`${sm.teams} of ${D.teams.length} teams affected`)},
   {l:'People who left, still on a team',v:String(open.filter(f=>f.kind==='member-left').length),n:'Remove them so counts and rotas are true'},
   {l:'Confirmations due',v:String(due.length),n:`${over.length} overdue, ${D.teams.length-due.length} up to date`,viz:meter([{p:rows.length?(rows.length-due.length)/rows.length*100:0,c:'var(--ok)'},{p:rows.length?(due.length-over.length)/rows.length*100:0,c:'var(--warn-fill)'},{p:rows.length?over.length/rows.length*100:0,c:'var(--bad)'}],'Teams up to date, due and overdue')},
   {l:'Sources',v:String(D.teamSources.length),n:D.teamSources.map(s=>s.source).join(', ')}])
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Problems by type</h3><p class="q">Select a type to filter the list below.</p></div></div>${tbl({label:'Team problems by type',cols:[{h:'Type'},{h:'What it means'},{h:'Open',num:1},{h:'Share'},{h:''}],rows:byKind.map(b=>({cells:[`<b>${esc(TEAM10_KIND_L[b.k][0])}</b>`,esc(TEAM10_KIND_L[b.k][1]),String(b.n),`<div style="min-width:90px">${meter([{p:sm.problems?b.n/sm.problems*100:0,c:b.n?'var(--bad)':'var(--neutral-fill)'}],`${b.n} of ${sm.problems} open problems`)}</div>`,btn(TEAM10S.kind===b.k?'Showing':'Show',{act:'ppl10-kind',id:b.k,sm:1})]}))})}</section>`
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Problems and fixes</h3><p class="q">${TEAM10S.kind==='all'?'All types.':`Only “${esc(TEAM10_KIND_L[TEAM10S.kind][0])}”.`} ${TEAM10S.kind==='all'?'':btn('Show all types',{act:'ppl10-kind',id:'all',sm:1,kind:'ghost'})}</p></div></div>${dt('team10f',{label:'Team data problems',cols:team10FindCols(),rows:shown,exportName:'omniops-team-problems-sample'})}</section>`
  +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Confirm your team</h3><p class="q">Once a month each team lead confirms the team is right: who leads it, who is on it and its cost centre. A team not confirmed for more than 30 days is overdue.</p></div></div>`
  +(mineT.length?mineT.map(r=>`<div class="li" style="align-items:flex-start"><div><b>${esc(r.t.name)}</b><div class="muted sm">${r.conf.last?`Last ${esc(r.conf.last.result)} on ${esc(r.conf.last.at)}`:'Never confirmed'} · ${r.t.memberIds.length} members · ${esc(r.t.costCentre||'cost centre unknown')}</div></div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${r.conf.overdue?pill('crit','Overdue'):r.conf.due?pill('warn','Due now'):pill('good','Up to date')}${btn('Confirm',{act:'team10-confirm',id:r.t.id,sm:1,kind:r.conf.due?'primary':'',attrs:'data-mode="confirm"'})}${btn('Correct',{act:'team10-confirm',id:r.t.id,sm:1,attrs:'data-mode="correct"'})}</div></div>`).join(''):callout('plain',`${esc(me().name)} does not lead a team, so nothing is waiting for you. L4 and above can confirm any team below.`))
  +`<div style="height:12px"></div>${dt('team10c',{label:'Team confirmations',cols:team10ConfCols(),rows,exportName:'omniops-team-confirmations-sample'})}</section>`;
};

/* ---------- actions ---------- */
const ppl10Audit=(action,target,note)=>audit(uname(S.uid),action,target,note);
const ppl10TeamOpts=t=>t.memberIds.filter(i=>ppl10(i)&&ppl10(i).status!=='left').map(i=>[i,ppl10(i).name]);
function team10ProposeDialog(t){
  const pr=team10Propose(t,team10Obs(t)),ed=can('team.edit');
  const body=()=>(pr.differences.length?callout(pr.changedFields.length?'warn':'plain',pr.changedFields.length?`<b>Approving changes ${pr.changedFields.length} ${plural(pr.changedFields.length,'field')}:</b> ${pr.changedFields.map(f=>TEAM10_FIELD_L[f].toLowerCase()).join(', ')}. Nothing is applied until you approve.`:'<b>The merged record would not change anything.</b> The sources differ from each other, but the record already holds the preferred value.'):callout('good','<b>The sources agree with the record.</b> There is nothing to merge.'))
   +(pr.differences.length?tbl({label:'Differences between sources',cols:[{h:'Field'},{h:'What each says'},{h:'Proposed'},{h:'Why'},{h:'Change'}],rows:pr.differences.map(d=>({cells:[`<b>${esc(TEAM10_FIELD_L[d.field])}</b>`,d.values.map(v=>`${esc(v.source)}: ${esc(team10Cell(d.field,v.value,t))}`).join('<br>'),`<b>${esc(team10Cell(d.field,d.chosen,t))}</b>`,`${esc(d.chosenFrom)} is the preferred source for this field.`,d.changes?pill('warn','Changes'):pill('neutral','No change')]}))}):'')
   +`<p class="sm muted" style="margin:12px 0 0">${ed.ok?'You can approve this. The change is audited and the source is recorded on each field.':esc(ed.reason)}</p>`;
  dialog(`Propose merged record: ${t.name}`,body,[{label:'Close'},{label:'Approve merged record',kind:'primary',onClick:()=>{
    const p=can('team.edit');if(!p.ok){toast(p.reason);return false}
    const live=team10(t.id),np=team10Propose(live,team10Obs(live));
    if(!np.changedFields.length){toast('Nothing to apply: the record already holds the preferred values.');return false}
    D.teams[D.teams.indexOf(live)]=np.record;
    ppl10Audit('Team record merged from sources',live.name,np.changedFields.map(f=>TEAM10_FIELD_L[f]).join(', '));
    render();toast(`${live.name} updated: ${np.changedFields.map(f=>TEAM10_FIELD_L[f].toLowerCase()).join(', ')}.`)}}]);
}
function team10ConfirmDialog(t,mode){
  const c=can('team.confirm',{t});if(!c.ok){toast(c.reason);return}
  const today=TODAYISO,log=(result,note)=>{D.teamConfirmations.push({id:'tc-'+Date.now().toString(36),teamId:t.id,by:S.uid,at:today,result,note:note||''});ppl10Audit(result==='confirmed'?'Team confirmed':'Team corrected',t.name,note||'')};
  if(mode==='correct')return formDialog({title:`Correct ${t.name}`,intro:`<p class="sm muted" style="margin:0 0 14px">Change what is wrong. The correction is applied, audited and recorded as your monthly confirmation. To add or remove members, say so below: membership is changed in the directory group.</p>`,
   fields:[{id:'l',label:'Lead',type:'select',options:[['',t.leadId?'Keep '+ppl10Name(t.leadId):'No lead (unknown)'],...ppl10TeamOpts(t)]},{id:'c',label:'Cost centre',type:'text',val:t.costCentre||'',hint:'Leave as it is if it is right.'},{id:'n',label:'What was wrong',required:'Say what you corrected so the change can be traced.',ph:'For example: Tom has left; Gabe Lewis joined as lead of ops.'}],confirm:'Save correction',
   onSubmit:v=>{const live=team10(t.id),ch=[];
    if(v.l&&v.l!==live.leadId){live.leadId=v.l;live.sources.leadId={source:'Team lead correction',observedAt:today};ch.push('lead '+ppl10Name(v.l))}
    if(v.c&&v.c!==(live.costCentre||'')){live.costCentre=v.c;live.sources.costCentre={source:'Team lead correction',observedAt:today};ch.push('cost centre '+v.c)}
    log('corrected',`${ch.length?ch.join(', ')+'. ':'No field changed. '}${v.n}`);render();toast(`${live.name}: correction saved${ch.length?' ('+ch.join(', ')+')':''}.`)}});
  dialog(`Confirm ${t.name}`,()=>`<p class="sm muted" style="margin:0 0 12px">Confirm this is right today. It counts for 30 days.</p>${kv([['Lead',t.leadId?esc(ppl10Name(t.leadId)):'No lead'],['Members',String(t.memberIds.length)],['Cost centre',t.costCentre?esc(t.costCentre):'Unknown'],['Systems',String(team10Sys(t).length)]])}${team10Open().filter(f=>f.teamIds.includes(t.id)).length?callout('warn','This team still has open data problems. Confirm it anyway only if the record is right.'):''}`,
   [{label:'Cancel'},{label:'Confirm team',kind:'primary',onClick:()=>{const p=can('team.confirm',{t});if(!p.ok){toast(p.reason);return false}log('confirmed','');render();toast(`${t.name} confirmed for 30 days.`)}}]);
}
function ppl10Fix(f){
  const t=team10(f.teamIds[0]);
  if(['single-member-team','person-on-many-teams','team-without-systems'].includes(f.kind)){
    const c=can('team.confirm',{t});if(!c.ok){toast(c.reason);return}
    return formDialog({title:`Confirm as intended: ${TEAM10_KIND_L[f.kind][0]}`,intro:`<p class="sm muted" style="margin:0 0 14px">${esc(f.detail)} Confirming records that this is on purpose. It is audited and the problem leaves the open count.</p>`,fields:[{id:'n',label:'Why is this right?',required:'Say why this is intended.'}],confirm:'Confirm as intended',
     onSubmit:v=>{D.teamAcks[f.id]={by:S.uid,at:TODAYISO,note:v.n};ppl10Audit('Team problem confirmed as intended',(t||{name:f.id}).name,`${TEAM10_KIND_L[f.kind][0]}: ${v.n}`);render();toast('Confirmed as intended.')}});
  }
  const ed=can('team.edit');if(!ed.ok){toast(ed.reason);return}
  if(f.kind==='team-missing-in-source'||f.kind==='field-disagreement'){if(!t){toast('This team is not in OmniOps yet.');return}return team10ProposeDialog(t)}
  if(f.kind==='team-without-lead'){
    const dirLead=(D.teamSources[0].teams.find(x=>x.teamId===t.id)||{}).leadId,opts=ppl10TeamOpts(t);
    if(!opts.length){toast('This team has no active member to lead it. Add a member in the directory group first.');return}
    return formDialog({title:`Assign a lead for ${t.name}`,intro:`<p class="sm muted" style="margin:0 0 14px">Pick an active member. ${dirLead?`The directory group says ${esc(ppl10Name(dirLead))}.`:'No source names a lead.'}</p>`,fields:[{id:'l',label:'Lead',type:'select',options:opts,val:dirLead||''}],confirm:'Assign lead',
     onSubmit:v=>{t.leadId=v.l;t.sources.leadId={source:'OmniOps (assigned)',observedAt:TODAYISO};ppl10Audit('Team lead assigned',t.name,ppl10Name(v.l));render();toast(`${ppl10Name(v.l)} now leads ${t.name}.`)}});
  }
  if(f.kind==='member-left'||f.kind==='member-not-in-directory'){
    const who=ppl10Name(f.personId);
    return dialog(`Remove ${who} from ${t.name}?`,()=>`<p>${esc(f.detail)} They are removed from this team's member list only. ${t.leadId===f.personId?'<b>They are also the lead, so the team will have no lead until you assign one.</b>':''} Directory access is already handled by the identity provider.</p>`,[{label:'Keep'},{label:'Remove from team',kind:'primary',onClick:()=>{const p=can('team.edit');if(!p.ok){toast(p.reason);return false}
     t.memberIds=t.memberIds.filter(i=>i!==f.personId);if(t.leadId===f.personId)t.leadId=null;t.sources.memberIds={source:'OmniOps (edited)',observedAt:TODAYISO};ppl10Audit('Removed from team',t.name,who);render();toast(`${who} removed from ${t.name}.`)}}]);
  }
  if(f.kind==='duplicate-teams'){
    const a=team10(f.teamIds[0]),b=team10(f.teamIds[1]);if(!a||!b){toast('One of these teams no longer exists.');return}
    const sa=team10Sys(a).length,sb=team10Sys(b).length;if(sa&&sb){toast('Both teams own systems. Move the systems in the service catalog first.');return}
    const opts=sa?[[a.id,a.name]]:sb?[[b.id,b.name]]:[[a.id,a.name],[b.id,b.name]];
    return formDialog({title:`Merge ${a.name} and ${b.name}`,intro:`<p class="sm muted" style="margin:0 0 14px">${esc(f.detail)} Members are combined into the team you keep, children move under it, and the other record is removed. ${sa||sb?'Only the team that owns systems can be kept.':''}</p>`,fields:[{id:'k',label:'Team to keep',type:'select',options:opts}],confirm:'Merge teams',
     onSubmit:v=>{const keep=team10(v.k),gone=keep===a?b:a;keep.memberIds=t10uniq([...keep.memberIds,...gone.memberIds]);if(!keep.leadId&&gone.leadId)keep.leadId=gone.leadId;keep.sources.memberIds={source:'OmniOps (merged)',observedAt:TODAYISO};
      D.teams.forEach(x=>{if(x.parentTeamId===gone.id)x.parentTeamId=keep.id});D.teams=D.teams.filter(x=>x!==gone);
      ppl10Audit('Teams merged',keep.name,`${gone.name} merged into ${keep.name}`);render();toast(`${gone.name} merged into ${keep.name}.`)}});
  }
  if(f.kind==='no-on-call'){
    return formDialog({title:`Add an on-call link for ${t.name}`,intro:`<p class="sm muted" style="margin:0 0 14px">Paste the PagerDuty schedule for this team. OmniOps records the link and treats the team as covered. Tier compliance updates when the service catalog next syncs.</p>`,fields:[{id:'u',label:'PagerDuty schedule link',type:'text',ph:'https://acme.pagerduty.example/schedules/...',required:'Enter the schedule link.'}],confirm:'Add link',
     onSubmit:v=>{if(!/^https:\/\/\S+$/.test(v.u)){toast('Enter a link that starts with https://');return false}D.teamOncall[t.id]={url:v.u,by:S.uid,at:TODAYISO};ppl10Audit('On-call link added',t.name,v.u);render();toast(`On-call link added for ${t.name}.`)}});
  }
}
const ppl10Csv=(name,rows)=>{download(name+'.csv',csv([['Note','SAMPLE data. Invented for the prototype.'],...rows]));ppl10Audit('Exported CSV',name,'Sample data');toast('Downloaded '+name+'.csv')};
const A10={
 'ppl10-open':t=>drawer('Person: '+(ppl10(t.dataset.id)||{name:'Unknown'}).name,()=>ppl10Body(t.dataset.id)),
 'team10-open':t=>drawer('Team: '+(team10(t.dataset.id)||{name:'Unknown'}).name,()=>team10Body(t.dataset.id)),
 'team10-propose':t=>{const x=team10(t.dataset.id);if(x)team10ProposeDialog(x)},
 'team10-confirm':t=>{const x=team10(t.dataset.id);if(x)team10ConfirmDialog(x,t.dataset.mode||'confirm')},
 'ppl10-kind':t=>{TEAM10S.kind=t.dataset.id;S._keep=1;render()},
 'ppl10-fix':t=>{const f=team10Findings().find(x=>x.id===t.dataset.id);if(!f){toast('That problem is already fixed.');render();return}ppl10Fix(f)},
 'ppl10-export':t=>{const id=t.dataset.id;
  if(id==='truth')return ppl10Csv('omniops-sources-of-truth-sample',[PPL10_TRUTH_COLS,...PPL10_TRUTH]);
  if(id==='types'){const o=team10Open();return ppl10Csv('omniops-team-problems-by-type-sample',[['Type','What it means','Open problems'],...TEAM10_KINDS.map(k=>[TEAM10_KIND_L[k][0],TEAM10_KIND_L[k][1],o.filter(f=>f.kind===k).length])])}
  if(id.startsWith('src:')){const x=team10(id.slice(4));if(!x)return;const s=team10SrcTable(x);return ppl10Csv('omniops-team-sources-'+x.name.toLowerCase().replace(/ /g,'-')+'-sample',[s.head,...s.rows.map(r=>r.text)])}}
};
