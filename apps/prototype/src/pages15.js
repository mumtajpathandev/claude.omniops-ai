'use strict';
/* Support access requests, tenant side (PLT-021 to PLT-023, ARC-010). Only the tenant's own super administrator decides.
   Reads and updates the same grant list the Operator console shows (PLT12.sup), so the flow works end to end in the prototype. SAMPLE data. */
const SUP15_TID='t-acme-demo';
PLT12.sup.push({id:'SA-0010',tid:SUP15_TID,by:'lena',reason:'Customer reported a source connection that keeps failing after a token change. Need the run status and error messages.',scope:'status',durMin:60,state:'pending',at:'Dec 8, 10:12'});
const sup15Mine=()=>PLT12.sup.filter(g=>g.tid===SUP15_TID);
const sup15Dur=g=>g.durMin>=60?g.durMin/60+' h':g.durMin+' min';
const sup15Who=g=>(PLATFORM_USERS.find(u=>u.id===g.by)||{name:'An OmniOps operator'}).name;
function sup15Can(){const u=me();return hasR(u,'tenant-super-admin')?ok():no('Only the tenant super administrator decides on support access. You are '+u.role+'. Ask '+(PLT12_T_SA())+'.')}
const PLT12_T_SA=()=>plt12T(SUP15_TID).sa.name;
pages.supportaccess=()=>{
  plt12Tick();
  const all=sup15Mine(),pen=all.filter(g=>g.state==='pending'),act=all.filter(g=>g.state==='active'),his=all.filter(g=>!['pending','active'].includes(g.state));
  const p=sup15Can();
  const acts=g=>g.state==='pending'?`<div class="pacts">${btn('Approve',{act:'sup15-decide',id:g.id,attrs:'data-d="approve"',sm:1,dis:!p.ok,why:p.reason})}${btn('Decline',{act:'sup15-decide',id:g.id,attrs:'data-d="decline"',sm:1,dis:!p.ok,why:p.reason})}</div>`:g.state==='active'?btn('End access now',{act:'sup15-end',id:g.id,sm:1,dis:!p.ok,why:p.reason}):'';
  const tb=(label,list)=>list.length?tbl({label,cols:[{h:'Request'},{h:'Asked by'},{h:'Why, and for how long'},{h:'What they can see'},{h:'State'},{h:''}],rows:list.map(g=>({cells:[`<b>${esc(g.id)}</b><span class="sub2">${esc(g.at)}</span>`,`${esc(sup15Who(g))}<span class="sub2">OmniOps staff</span>`,`${esc(g.reason)}<span class="sub2">${sup15Dur(g)}${g.state==='active'?' · time left: <b data-exp="'+g.expiresAt+'">'+esc(fmtLeft(g.expiresAt))+'</b>':''}</span>`,esc(PLT12_SCOPE[g.scope]),pill(plt12SupLabel[g.state][0],plt12SupLabel[g.state][1]),acts(g)]}))}):'<p class="muted">Nothing here.</p>';
  return head({crumb:'Admin · Support access',answer:pen.length?`${pen.length} ${plural(pen.length,'support request is','support requests are')} waiting for your decision.`:'No support access requests are waiting.',sub:'OmniOps staff cannot see your data unless your super administrator allows it, for a short time, for a stated reason.'})
  +callout('plain','<b>SAMPLE.</b> The request, the staff member and the times are invented. In the product this page is how your own super administrator answers an OmniOps support request.','info')
  +callout('plain',`<b>How it works.</b> A grant lasts at most 4 hours, shows only what you allow, ends by itself, and cannot be renewed without asking you again. You can end it early. Every step is written to your audit trail. ${p.ok?'':'<b>You can read this page, but only the tenant super administrator can decide.</b>'}`,'lock')
  +panel({title:'Waiting for you',q:'Unanswered requests close after 24 hours.',body:tb('Pending support requests',pen)})
  +'<div style="height:20px"></div>'+panel({title:'Open now',q:'Each closes by itself when the time runs out.',body:tb('Active support access',act)})
  +'<div style="height:20px"></div>'+panel({title:'History',q:'Decided, ended and expired requests.',body:tb('Support access history',his)});
};
const A15={
 'sup15-decide':t=>{const p=sup15Can();if(!p.ok){toast(p.reason);return}const g=plt12Sup(t.dataset.id);if(!g||g.state!=='pending')return;const yes=t.dataset.d==='approve';
   g.decided=stamp();if(yes){g.state='active';g.expiresAt=Date.now()+g.durMin*60000}else g.state='declined';
   plt12Log(uname(S.uid),'tenant super administrator',yes?'Approved support access':'Declined support access',g.tid,`Grant ${g.id}. ${yes?g.durMin+' minutes, '+PLT12_SCOPE[g.scope]+'.':''}`,'support');
   audit(uname(S.uid),yes?'Approved support access':'Declined support access',g.id,yes?sup15Dur(g)+', '+PLT12_SCOPE[g.scope]:'Declined');
   render();toast(yes?`Approved ${g.id}. The time box has started and ends by itself.`:`Declined ${g.id}. Nothing was opened.`)},
 'sup15-end':t=>{const p=sup15Can();if(!p.ok){toast(p.reason);return}const g=plt12Sup(t.dataset.id);if(!g||g.state!=='active')return;
   g.state='ended';g.endedAt=stamp();plt12Log(uname(S.uid),'tenant super administrator','Ended support access early',g.tid,`Grant ${g.id}.`,'support');audit(uname(S.uid),'Ended support access early',g.id,'');render();toast('Support access ended.')}
};
