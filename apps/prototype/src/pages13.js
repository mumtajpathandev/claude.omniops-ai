'use strict';
/* Commercial screens in the Operator console (COM-001.. in docs/prd/_fragment-commercial.md; decisions DEC-41 and DEC-42).
   Plans and pricing, signups and requests, subscriptions and billing, onboarding and offboarding, support, marketing content.
   Everything here is invented SAMPLE data. There is NO payment processing and no card or bank field anywhere (billing provider is planned, not built).
   Operators never see tenant data: these screens hold only commercial facts (plan, hosting choice, seats, status), never a tenant's assets or evidence (ARC-010, ARC-013).
   Names are prefixed COM13. The platform shell (platform roles, console mode, tenants list, support access, platform audit) is pages12.js; the bridge to it is the small block marked ADAPTER. */

/* ================= ADAPTER to the Operator console (pages12.js) ================= */
const COM13_ROLE_LABEL={'platform-super-admin':'Platform super administrator','platform-admin':'Platform administrator','platform-support':'Platform support'};
/* the signed-in operator, or null when a tenant user is signed in or the console is not open */
function com13Who(){return plt12On()?plt12Me():null}
const com13Admin=u=>!!u&&(u.role==='platform-admin'||u.role==='platform-super-admin');
const COM13_DENY='These screens are for OmniOps operators in the Operator console. A tenant user cannot open them, and operators never see tenant data.';
/* permission rules (the prototype's stand-in for the server-side policy service); re-checked at the moment of every action */
function com13Can(action,ctx={}){
  const pv=can('platform.view');if(!pv.ok)return pv;
  const u=com13Who();if(!u)return no(COM13_DENY);
  const adm=com13Admin(u),rl=COM13_ROLE_LABEL[u.role];
  switch(action){
    case 'view':case 'support.work':return ok();
    case 'plan.quote':return adm?ok():no(`Building a quote needs a platform administrator. You are ${rl}.`);
    case 'discount.approve':
      if(!adm)return no(`Approving a discount needs a platform administrator. You are ${rl}.`);
      if(ctx.by===u.id)return no('You asked for this discount, so a second platform administrator must approve it.');
      return ok();
    case 'signup.manage':return adm?ok():no(`Qualifying, converting or declining a request needs a platform administrator. You are ${rl}.`);
    case 'sub.view':return ok();
    case 'checklist.edit':return adm?ok():no(`Changing a checklist step needs a platform administrator. You are ${rl}.`);
    case 'erase.confirm':
      if(!adm)return no(`Confirming an erase needs a platform administrator. You are ${rl}.`);
      if(ctx.done&&ctx.done.includes(u.id))return no('You already confirmed this erase. A different platform administrator must give the second confirmation.');
      return ok();
    case 'content.edit':return adm?ok():no(`Editing site content needs a platform administrator. You are ${rl}.`);
    case 'content.approve':
      if(!adm)return no(`Publishing site content needs a platform administrator. You are ${rl}.`);
      if(ctx.by===u.id)return no('You sent this block for review, so a different platform administrator must publish it.');
      return ok();
    default:return ok();
  }
}
/* operator audit (platform audit, never a tenant's audit trail) */
const COM13_LOG=[];
function com13Log(action,target,note){
  const u=com13Who();const e={t:stamp(),actor:u?u.name+' ('+COM13_ROLE_LABEL[u.role]+')':'Unknown',action,target,note:note||'',cor:cid()};
  COM13_LOG.unshift(e);
  try{plt12Audit(action,'',target+(note?': '+note:''),'tenant')}catch(x){}
}
/* the shared PLATFORM tenants list (ADAPTER: replaced by the console's list when pages12 provides one) */
const com13Tenants=()=>PLT12.tenants.filter(t=>t.status!=='deleted');
const com13TName=id=>{const t=plt12T(id);return t?t.name:(id||'')};

/* ================= dates (the prototype's "today" is Dec 3, 2026, like the rest of the sample) ================= */
const COM13_TODAY=new Date(2026,11,3);
const com13Day=n=>{const x=new Date(COM13_TODAY);x.setDate(x.getDate()+n);return x};
const com13F=n=>com13Day(n).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const com13Age=d=>d<=0?'Today':d===1?'1 day':d+' days';

/* ================= plans, hosting choice, pricing (SAMPLE numbers, not an offer) ================= */
const COM13_PLANS={
 starter:{name:'Starter',sales:'Self-serve',salesNote:'Sign up on the site and start. No sales call.',base:490,seatsInc:5,assetsInc:1000,seat:18,per1k:60,
   ent:{assets:1000,runs:3000,spend:500,connectors:5,sso:'No',support:'Email, business days',sla:'First reply: 8 h urgent, 72 h low'},hosts:['pooled']},
 business:{name:'Business',sales:'Self-serve to 50 seats, then sales-assisted',salesNote:'Sign up on the site; above 50 seats or any hosting change a person from OmniOps helps.',base:2400,seatsInc:25,assetsInc:10000,seat:24,per1k:45,
   ent:{assets:10000,runs:30000,spend:4000,connectors:15,sso:'SSO (OIDC)',support:'Email and chat, business days',sla:'First reply: 4 h urgent, 48 h low'},hosts:['pooled','dedicated']},
 enterprise:{name:'Enterprise',sales:'Sales-led',salesNote:'Always through a quote and a contract. A person from OmniOps leads the onboarding.',base:9500,seatsInc:100,assetsInc:100000,seat:30,per1k:28,
   ent:{assets:100000,runs:300000,spend:25000,connectors:50,sso:'SSO and SCIM',support:'Named contact, extended hours',sla:'First reply: 1 h urgent, 24 h low'},hosts:['pooled','dedicated','byoc']}
};
const COM13_HOST={
 pooled:{name:'Pooled',short:'Pooled',blurb:'Shared, partitioned: many customers on the same platform, kept apart by tenant ID and row-level security (ARC-007).',fixed:0,pct:0,
   price:'No hosting fee. Included in the plan price.'},
 dedicated:{name:'Dedicated database',short:'Dedicated database',blurb:'Your data in a database of its own, run by OmniOps, on the same code (ARC-018, ARC-027).',fixed:1500,pct:.12,
   price:'Hosting fee: $1,500 per month plus 12% of the plan price.'},
 byoc:{name:'Customer-hosted (BYOC)',short:'Customer-hosted',blurb:'You run the data plane in your own infrastructure with a collector. OmniOps runs the control plane only (ARC-006, ARC-012, DEC-42).',fixed:2000,pct:-.15,
   price:'Control-plane licence: $2,000 per month, and the usage part of the plan price is 15% lower because you pay for your own hosting.'}
};
const COM13_RESP=[ /* who looks after what, per hosting choice (DEC-42). Same text in the PRD fragment. */
 ['Control plane: sign-in, tenant settings, roles, schedules, plan and quotas, platform audit','OmniOps','OmniOps','OmniOps'],
 ['Data plane: the database and storage that hold your assets, evidence, approvals and audit','OmniOps','OmniOps (a database of your own)','You'],
 ['Backups and restore tests of your data','OmniOps','OmniOps, per database','You'],
 ['Watching the health of your data','OmniOps','OmniOps','You. OmniOps does not monitor your data.'],
 ['Encryption keys for stored data','OmniOps, one key per tenant','OmniOps, one key per tenant','You (customer-managed keys)'],
 ['Licence and version heartbeat','Not needed','Not needed','OmniOps receives it: licence status and version only'],
 ['Security advisories and upgrade packages','OmniOps applies them','OmniOps applies them','OmniOps publishes them; you apply them within the supported version window'],
 ['Collector health (heartbeat, version, queue depth)','Not applicable','Not applicable','OmniOps sees it only with your consent, and you can withdraw it'],
 ['Access to your data for support','Time-boxed, approved by you, audited (ARC-010)','Time-boxed, approved by you, audited (ARC-010)','OmniOps cannot reach it. You share only what you choose.'],
 ['At the end: export and erase','OmniOps exports; crypto-erase with two people confirming','OmniOps exports; crypto-erase with two people confirming','You keep or delete your own data. OmniOps removes licence and control-plane records.']
];
const COM13_DISC={threshold:10,cap:30};  /* percent: above threshold needs a second platform administrator; above cap is refused */
function com13Price(plan,host,assets,seats,disc=0){
  const p=COM13_PLANS[plan],h=COM13_HOST[host];
  if(!p||!h)return null;
  if(!p.hosts.includes(host))return {err:`${h.name} is not offered with ${p.name}. It is offered with: ${p.hosts.map(x=>COM13_HOST[x].short).join(', ')}.`};
  assets=Math.max(0,Math.round(+assets||0));seats=Math.max(1,Math.round(+seats||1));
  const xs=Math.max(0,seats-p.seatsInc),xa=Math.ceil(Math.max(0,assets-p.assetsInc)/1000);
  const lines=[[`${p.name} plan (includes ${N(p.seatsInc)} seats and ${N(p.assetsInc)} assets)`,p.base],[`Extra seats: ${N(xs)} x ${usd(p.seat)}`,xs*p.seat],[`Extra assets: ${N(xa)} blocks of 1,000 x ${usd(p.per1k)}`,xa*p.per1k]];
  const sub=lines.reduce((a,l)=>a+l[1],0);
  const usage=xs*p.seat+xa*p.per1k,hostAmt=Math.round(h.fixed+(host==='byoc'?usage:sub)*h.pct);
  lines.push([`Hosting choice: ${h.name}`,hostAmt]);
  const list=sub+hostAmt,disAmt=Math.round(list*Math.max(0,disc)/100),total=list-disAmt;
  return {lines,list,disAmt,total,xs,xa,hostAmt,disc:Math.max(0,disc)};
}
function com13DiscRule(disc){
  if(disc>COM13_DISC.cap)return {state:'refused',text:`A discount above ${COM13_DISC.cap}% is not allowed. Change the rule first, or lower the discount.`};
  if(disc>COM13_DISC.threshold)return {state:'needs',text:`A discount above ${COM13_DISC.threshold}% needs approval from a second platform administrator, not the person who asked.`};
  return {state:'free',text:`A discount up to ${COM13_DISC.threshold}% needs no approval.`};
}
const COM13={
  calc:{plan:'business',hosting:'pooled',assets:10000,seats:25,disc:0},
  quotes:[
   {id:'Q-SAMPLE-001',org:'Slate Sample Labs',plan:'enterprise',hosting:'dedicated',assets:120000,seats:150,disc:15,months:12,by:'marcus',state:'pending',at:'Dec 2, 10:12',approver:null},
   {id:'Q-SAMPLE-002',org:'Quartz Sample Retail',plan:'business',hosting:'pooled',assets:14000,seats:40,disc:5,months:12,by:'jo',state:'approved',at:'Dec 1, 15:40',approver:null}
  ],
  qn:3,
  qf:{org:'',plan:'business',hosting:'pooled',assets:10000,seats:25,disc:0,months:12}
};

/* ================= signups and requests ================= */
const COM13_KIND={trial:'Trial signup',demo:'Demo request','plan-change':'Plan change','hosting-change':'Hosting change','tenant-request':'Tenant request'};
const COM13_LEAD=['trial','demo','tenant-request'];
const COM13_STATE={new:['info','New'],qualified:['warn','Qualified'],trial:['info','In trial'],converted:['good','Converted'],declined:['neutral','Declined'],quoted:['info','Quote started'],proposal:['info','Proposal prepared'],won:['good','Won'],lost:['neutral','Lost']};
/* Service requests from the tenant-side Licence screens (pages14.js), read defensively from the shared list D.serviceRequests.
   renewal, poc and plan-change are 'Service request'; build is a 'Build request' (sales lead, counted as Services, never as subscription revenue). */
const com13SvcAll=()=>Array.isArray(D.serviceRequests)?D.serviceRequests.filter(x=>x&&typeof x==='object'&&x.id):[];
const COM13_SVC_KIND={renewal:'Renewal',poc:'Proof of concept (paid, in-house)','plan-change':'Plan or hosting change',build:'Build request'};
const com13SvcIsBuild=x=>x.kind==='build';
const com13SvcAge=x=>{const t=typeof x.createdAt==='number'?x.createdAt:Date.parse(x.createdAt);return isFinite(t)?Math.max(0,Math.floor((Date.now()-t)/864e5)):0};
const com13Rng=x=>{const r=x.indicativeRange;if(r==null||r==='')return 'No range given';if(typeof r==='object'){const l=r.low!=null?r.low:r.min,h=r.high!=null?r.high:r.max;return (l!=null&&h!=null)?usd(l)+' to '+usd(h):JSON.stringify(r)}return String(r)};
const com13SvcOpen=x=>!['declined','lost','won','quoted'].includes(String(x.status||'new'));
function com13SvcRows(){return com13SvcAll().map(x=>({id:x.id,svc:x,kind:'svc',org:com13TName(x.tenant||'')||'Unknown tenant',who:(COM13_SVC_KIND[x.kind]||x.kind)+(x.licence?' · licence '+x.licence:''),src:'Tenant (Licence screen)',owner:x.owner||null,age:com13SvcAge(x),state:String(x.status||'new'),plan:null,host:null,reason:x.reason}))}
const COM13_REQ=[
 {id:'R-101',kind:'trial',org:'Yarrow Sample Ltd',who:'Ida Frost',src:'Website form',owner:null,age:0,state:'new',plan:'business',host:'pooled'},
 {id:'R-102',kind:'trial',org:'Lumen Sample Works',who:'Omar Beck',src:'Website form',owner:null,age:1,state:'new',plan:'starter',host:'pooled'},
 {id:'R-103',kind:'tenant-request',org:'Xenon Sample Systems',who:'Rita Soto (partner)',src:'Partner request',owner:null,age:1,state:'new',plan:'enterprise',host:'byoc'},
 {id:'R-104',kind:'trial',org:'Maple Sample Group',who:'Jun Park',src:'Website form',owner:null,age:2,state:'new',plan:'business',host:'pooled'},
 {id:'R-105',kind:'plan-change',org:'Quillfeather Media',who:'Gavin Birch (tenant admin)',src:'Existing tenant',owner:null,age:2,state:'new',plan:'business',host:'pooled',tenant:'t-quillfeather',from:'starter'},
 {id:'R-106',kind:'demo',org:'Rowan Sample Health',who:'Pia Lund',src:'Event',owner:null,age:3,state:'new',plan:'enterprise',host:'dedicated'},
 {id:'R-107',kind:'trial',org:'Quartz Sample Retail',who:'Nell Aziz',src:'Partner referral',owner:'marcus',age:4,state:'qualified',plan:'business',host:'pooled'},
 {id:'R-108',kind:'hosting-change',org:'Acme Demo',who:'Elena Rossi (tenant super administrator)',src:'Existing tenant',owner:'priya',age:5,state:'qualified',plan:'enterprise',host:'dedicated',tenant:'t-acme-demo',from:'pooled'},
 {id:'R-109',kind:'demo',org:'Slate Sample Labs',who:'Eli Haas',src:'Website form',owner:'jo',age:6,state:'qualified',plan:'enterprise',host:'dedicated'},
 {id:'R-110',kind:'trial',org:'Tidal Sample Media',who:'Zoe Marsh',src:'Website form',owner:'marcus',age:9,state:'trial',plan:'business',host:'pooled',trialEnds:5},
 {id:'R-111',kind:'trial',org:'Umber Sample Foods',who:'Ravi Menon',src:'Partner referral',owner:'jo',age:12,state:'trial',plan:'business',host:'pooled',trialEnds:2},
 {id:'R-112',kind:'trial',org:'Ember Retail',who:'Tonia Hale',src:'Website form',owner:'jo',age:14,state:'trial',plan:'business',host:'pooled',tenant:'t-ember',trialEnds:7},
 {id:'R-113',kind:'demo',org:'Bluefin Logistics',who:'Hiro Tanaka',src:'Event',owner:'marcus',age:52,state:'converted',plan:'business',host:'pooled',tenant:'t-bluefin'},
 {id:'R-114',kind:'demo',org:'Cobalt Labs',who:'Ruth Adler',src:'Partner referral',owner:'priya',age:70,state:'converted',plan:'business',host:'pooled',tenant:'t-cobalt'},
 {id:'R-115',kind:'trial',org:'Vista Sample Co',who:'Mo Adler',src:'Website form',owner:'jo',age:20,state:'declined',plan:'business',host:'pooled',reason:'No budget this year. Asked us to get back in spring.'},
 {id:'R-116',kind:'demo',org:'Willow Sample Travel',who:'Kit Brandt',src:'Event',owner:'marcus',age:25,state:'declined',plan:'enterprise',host:'pooled',reason:'Needs a product we do not offer (travel booking tools).'}
];
function com13Funnel(){
  const L=COM13_REQ.filter(r=>COM13_LEAD.includes(r.kind));
  const n=f=>L.filter(f).length;
  const total=L.length,qual=n(r=>['qualified','trial','converted'].includes(r.state)),trial=n(r=>['trial','converted'].includes(r.state)),conv=n(r=>r.state==='converted'),dec=n(r=>r.state==='declined'),open=n(r=>r.state==='new');
  return {total,qual,trial,conv,dec,open};
}
const COM13_QUEUE_OPEN=()=>COM13_REQ.filter(r=>r.state==='new'||r.state==='qualified'||r.state==='trial');

/* ================= subscriptions and billing (SAMPLE; no payment processing) ================= */
const COM13_SUBS=[
 {id:'S-01',t:'t-acme-demo',plan:'enterprise',host:'pooled',seats:148,assets:19000,months:12,start:-269,renew:40,status:'active',disc:8,use:{assets:18426,runs:120000,spend:9200}},
 {id:'S-02',t:'t-bluefin',plan:'business',host:'pooled',seats:410,assets:50000,months:12,start:-197,renew:168,status:'active',disc:0,use:{assets:52310,runs:21400,spend:2950}},
 {id:'S-03',t:'t-larkspur',plan:'enterprise',host:'dedicated',seats:300,assets:212000,months:24,start:-184,renew:546,status:'active',disc:12,use:{assets:211480,runs:210000,spend:15100}},
 {id:'S-04',t:'t-tidewater',plan:'business',host:'pooled',seats:95,assets:9000,months:12,start:-303,renew:12,status:'ending',disc:0,use:{assets:8800,runs:0,spend:0}},
 {id:'S-05',t:'t-cobalt',plan:'business',host:'pooled',seats:175,assets:28000,months:12,start:-100,renew:265,status:'active',disc:0,use:{assets:27600,runs:41000,spend:3500}},
 {id:'S-06',t:'t-meridian',plan:'enterprise',host:'byoc',seats:400,assets:950000,months:24,start:-142,renew:75,status:'active',disc:5,use:null,consent:true},
 {id:'S-07',t:'t-ember',plan:'business',host:'pooled',seats:22,assets:10000,months:12,start:-14,renew:351,status:'trial',disc:0,use:{assets:3120,runs:2000,spend:210}},
 {id:'S-08',t:'t-quillfeather',plan:'starter',host:'pooled',seats:9,assets:1000,months:1,start:-1,renew:29,status:'trial',disc:0,use:{assets:410,runs:900,spend:430}}
];
const COM13_SUB_ST={active:['good','Active'],ending:['warn','Ending'],trial:['info','Trial'],cancelled:['neutral','Cancelled']};
const com13Sub=s=>com13Price(s.plan,s.host,s.assets,s.seats,s.disc);
const com13Mrr=s=>(s.status==='cancelled'||s.status==='trial')?0:com13Sub(s).total;
function com13Over(s){ /* usage against what is included or billed; BYOC data is not measured by OmniOps (DEC-42) */
  if(!s.use)return {measured:false,flags:[]};
  const e=COM13_PLANS[s.plan].ent,f=[];
  if(s.use.assets>s.assets)f.push(`Assets: ${N(s.use.assets)} in use, ${N(s.assets)} billed`);
  if(s.use.runs>e.runs)f.push(`Runs: ${N(s.use.runs)} this month, ${N(e.runs)} included`);
  if(s.use.spend>e.spend)f.push(`Model spend: ${usd(s.use.spend)} this month, ${usd(e.spend)} included`);
  return {measured:true,flags:f};
}
const COM13_INV=[ /* placeholders: [sub, month label, issue offset, status] */
 ['S-01','Oct',-63,'paid'],['S-01','Nov',-32,'paid'],['S-01','Dec',-2,'due'],
 ['S-02','Oct',-63,'paid'],['S-02','Nov',-32,'paid'],['S-02','Dec',-2,'due'],
 ['S-03','Oct',-63,'paid'],['S-03','Nov',-32,'paid'],['S-03','Dec',-2,'due'],
 ['S-04','Oct',-63,'paid'],['S-04','Nov',-32,'paid'],['S-04','Dec',-2,'due'],
 ['S-05','Oct',-63,'paid'],['S-05','Nov',-32,'overdue'],['S-05','Dec',-2,'due'],
 ['S-06','Oct',-63,'paid'],['S-06','Nov',-32,'paid'],['S-06','Dec',-2,'due']
].map((r,i)=>{const s=COM13_SUBS.find(x=>x.id===r[0]);return {id:'INV-SAMPLE-'+String(1001+i),sub:r[0],t:s.t,month:r[1],issued:r[2],due:r[2]+30,status:r[3],amount:com13Mrr(s)}});
const COM13_INV_ST={paid:['good','Paid'],due:['info','Due'],overdue:['crit','Overdue']};

/* ================= onboarding and offboarding checklists ================= */
const COM13_ONB=[
 ['contract','Contract signed','Both sides have signed. The contract itself is kept by sales, not here.'],
 ['tenant','Tenant created','The tenant exists in the console with its hosting choice and quotas.'],
 ['hosting','Hosting choice made','Pooled, dedicated database or customer-hosted, agreed in writing.'],
 ['sso','SSO and SCIM set up (status only)','The customer administrator sets this up in their own Identity and directory tab. Operators see the status, never the settings.'],
 ['source','First source connected','At least one connector has run once. Operators see that it ran, not what it found.'],
 ['approval','First approval flow tried','Two different people have taken one request through the Approval Centre.'],
 ['training','Administrators trained','The tenant administrators have attended a session.'],
 ['golive','Go-live','The customer confirms it is live. The plan clock and invoices start from here.']
];
const COM13_OFF=h=>[
 ['notice','Notice received','The customer gave written notice. Record the date.'],
 ['offer','Export offered','The customer has been told what an export contains and how to ask for it.'],
 ['retention','Retention period agreed','How long OmniOps keeps the data after access ends, in writing. Shorter is better for the customer.'],
 ['export','Final export delivered','The customer confirmed they received the export and can open it.'],
 ['access','Access removed','Sign-in is switched off. Support access grants are closed.'],
 ['erase',h==='byoc'?'Control-plane records removed (your data stays with the customer)':'Data erased by crypto-erase (key destroyed)',h==='byoc'?'Customer-held: the customer keeps or deletes its own data plane. OmniOps removes the licence and its control-plane records. Two platform administrators confirm.':'The tenant key is destroyed so stored data cannot be read, on the backup schedule (ARC-020, ARC-022). Two platform administrators confirm, a deletion record stays in platform audit.'],
 ['confirm','Confirmation sent','The customer has a written confirmation of what was erased or handed over, and when.'],
 ['closed','Closed','Everything above is done. The tenant is archived.']
];
const COM13_STEP_ST={todo:['neutral','To do'],doing:['info','In progress'],done:['good','Done'],blocked:['crit','Blocked']};
const com13Step=(k,owner,due,status,note,extra)=>Object.assign({k,owner,due,status,note:note||'',confirms:[]},extra||{});
const COM13_LISTS=[
 {id:'C-ONB-1',t:'t-ember',kind:'onboarding',steps:[com13Step('contract','jo',-14,'done'),com13Step('tenant','jo',-14,'done'),com13Step('hosting','jo',-13,'done','Pooled'),com13Step('sso','customer',-5,'doing','Waiting for the customer super administrator to accept the invitation'),com13Step('source','customer',3,'todo'),com13Step('approval','jo',9,'todo'),com13Step('training','jo',12,'todo'),com13Step('golive','marcus',16,'todo')]},
 {id:'C-ONB-2',t:'t-bluefin',kind:'onboarding',steps:[com13Step('contract','marcus',-197,'done'),com13Step('tenant','marcus',-197,'done'),com13Step('hosting','marcus',-196,'done','Pooled'),com13Step('sso','customer',-190,'done','SSO and SCIM on'),com13Step('source','customer',-185,'done'),com13Step('approval','marcus',-180,'done'),com13Step('training','marcus',-178,'done'),com13Step('golive','marcus',-175,'done')]},
 {id:'C-OFF-1',t:'t-tidewater',kind:'offboarding',host:'pooled',steps:[com13Step('notice','marcus',-20,'done'),com13Step('offer','marcus',-18,'done'),com13Step('retention','marcus',-15,'done','30 days after access ends'),com13Step('export','jo',2,'doing','Export prepared; waiting for the customer to confirm receipt'),com13Step('access','jo',12,'todo'),com13Step('erase','marcus',42,'todo'),com13Step('confirm','marcus',43,'todo'),com13Step('closed','marcus',44,'todo')]},
 {id:'C-OFF-2',t:'t-meridian',kind:'offboarding',host:'byoc',steps:[com13Step('notice','priya',-8,'done','Sample only: shows the customer-hosted variant'),com13Step('offer','priya',-6,'done','Control-plane extract offered; the customer already holds its data'),com13Step('retention','priya',-4,'doing','Customer asks for 14 days'),com13Step('export','priya',8,'todo'),com13Step('access','priya',30,'todo'),com13Step('erase','priya',44,'todo'),com13Step('confirm','priya',45,'todo'),com13Step('closed','priya',46,'todo')]}
];
const com13Labels=l=>l.kind==='onboarding'?COM13_ONB:COM13_OFF(l.host||'pooled');
const com13Prog=l=>{const n=l.steps.length,d=l.steps.filter(s=>s.status==='done').length;return {n,d,p:n?d/n*100:0}};
const com13Owner=id=>id==='customer'?'Customer':(PLATFORM_USERS.find(u=>u.id===id)||{name:id}).name;
const com13OwnerOpts=()=>[['',"Nobody yet"],...PLATFORM_USERS.map(u=>[u.id,u.name+' ('+COM13_ROLE_LABEL[u.role]+')'])];

/* ================= support ================= */
const COM13_SLA_H={starter:{P1:8,P2:24,P3:48,P4:72},business:{P1:4,P2:8,P3:24,P4:48},enterprise:{P1:1,P2:4,P3:8,P4:24}};
const COM13_PRIO={P1:['crit','Urgent'],P2:['serious','High'],P3:['warn','Normal'],P4:['neutral','Low']};
const COM13_TST={new:['info','New'],working:['info','Working'],waiting:['neutral','Waiting on customer'],resolved:['good','Resolved']};
const COM13_TICKETS=[
 {id:'SUP-5001',t:'t-acme-demo',sub:'Directory sync shows three people twice',p:'P2',open:95,fr:null,st:'new',owner:'sam',data:true},
 {id:'SUP-5002',t:'t-cobalt',sub:'Dashboard is empty after the upgrade window',p:'P1',open:50,fr:null,st:'new',owner:'lena',data:true},
 {id:'SUP-5003',t:'t-ember',sub:'How do I add a teammate?',p:'P3',open:3000,fr:null,st:'new',owner:null,data:false},
 {id:'SUP-5004',t:'t-bluefin',sub:'Can we change the billing contact?',p:'P4',open:200,fr:35,st:'waiting',owner:'sam',data:false},
 {id:'SUP-5005',t:'t-meridian',sub:'Collector shows an older-version warning',p:'P2',open:180,fr:25,st:'working',owner:'lena',data:true},
 {id:'SUP-5006',t:'t-tidewater',sub:'Final export format question',p:'P3',open:700,fr:100,st:'working',owner:'sam',data:false},
 {id:'SUP-5007',t:'t-acme-demo',sub:'Feature request: a Slack digest',p:'P4',open:4000,fr:300,st:'resolved',owner:'lena',data:false},
 {id:'SUP-5008',t:'t-meridian',sub:'Hand-over steps for our own database',p:'P2',open:200,fr:null,st:'new',owner:null,data:true},
 {id:'SUP-5009',t:'t-cobalt',sub:'Invoice line question',p:'P3',open:1300,fr:600,st:'waiting',owner:'sam',data:false},
 {id:'SUP-5010',t:'t-bluefin',sub:'SSO test fails at the discovery step',p:'P2',open:120,fr:null,st:'new',owner:null,data:true}
];
const com13SubOf=t=>COM13_SUBS.find(s=>s.t===t);
const com13PlanOf=t=>{const s=com13SubOf(t);return s?s.plan:'starter'};
const com13Fmin=m=>m>=1440?Math.floor(m/1440)+' d '+Math.floor(m%1440/60)+' h':m>=60?Math.floor(m/60)+' h '+String(Math.round(m%60)).padStart(2,'0')+' m':Math.round(m)+' min';
function com13Clock(k){ /* first-reply clock, wall-clock in this sample */
  const tgt=COM13_SLA_H[com13PlanOf(k.t)][k.p]*60;
  if(k.st==='resolved'||k.fr!=null){const met=k.fr!=null&&k.fr<=tgt;return {kind:met?'good':'crit',label:k.fr==null?'Resolved without a reply record':met?'Replied in time ('+com13Fmin(k.fr)+')':'Replied late ('+com13Fmin(k.fr)+')',left:null,tgt}}
  const left=tgt-k.open;
  if(left<0)return {kind:'crit',label:'Breached by '+com13Fmin(-left),left,tgt};
  if(left<=tgt*.25)return {kind:'warn',label:'Due in '+com13Fmin(left),left,tgt};
  return {kind:'good',label:'On track, '+com13Fmin(left)+' left',left,tgt};
}

/* ================= marketing content (PRN-011: no fabricated proof) ================= */
const COM13_SLOT='[[CASE STUDY SLOT]] Empty. Needs a real customer and their written approval before anything is written here.';
const COM13_BLOCKS=[
 {id:'positioning',title:'Positioning',where:'Home page, top',state:'published',pubV:1,text:'Know what you run, what it costs and who decides.\nOmniOps AI finds your cloud and engineering assets, shows the evidence behind every finding, and asks a second person before anything is marked or changed. OmniOps never stops, resizes or deletes anything in your estate.',
  versions:[{v:1,at:'Dec 1, 09:30',by:'marcus',note:'First published version',text:'Know what you run, what it costs and who decides.\nOmniOps AI finds your cloud and engineering assets, shows the evidence behind every finding, and asks a second person before anything is marked or changed. OmniOps never stops, resizes or deletes anything in your estate.'}]},
 {id:'features',title:'Feature list',where:'Home page, features section',state:'draft',pubV:0,text:'- Asset inventory with the source and freshness of every fact\n- Stale-asset decisions that need a different person to approve\n- A cost view that keeps estimates apart from savings confirmed in billing\n- An Approval Centre for every change request, with a clear reason when you cannot act\n- Pull requests created only after approval, never direct changes\n- Your choice of where your data lives: pooled, dedicated database or your own infrastructure',
  versions:[{v:1,at:'Dec 2, 11:05',by:'jo',note:'First draft',text:'- Asset inventory with the source and freshness of every fact\n- Stale-asset decisions that need a different person to approve'}]},
 {id:'pricing',title:'Pricing page copy',where:'Pricing page',state:'draft',pubV:0,text:'Choose a plan, then choose where your data lives: pooled, dedicated database or customer-hosted.\nStarter and Business can be started on the site. Enterprise is agreed with a person, through a quote.\nPrices: [[PRICES TO BE CONFIRMED BY THE PRODUCT OWNER]]',
  versions:[{v:1,at:'Dec 2, 14:20',by:'marcus',note:'Waiting for confirmed prices',text:'Choose a plan, then choose where your data lives.'}]},
 {id:'faq',title:'FAQ',where:'Help and pricing pages',state:'review',pubV:0,by:'jo',text:'Do you ever stop or delete our assets?\nNo. OmniOps records decisions and can open a pull request after approval. It does not stop, resize or delete anything.\n\nWhere does our data live?\nYou choose: pooled, a database of your own, or your own infrastructure. The choice changes who looks after the data and what it costs.\n\nDo you hold a security attestation?\nNot yet. A SOC 2 report is planned and has not been done. We will say so here only once an independent auditor has issued it.',
  versions:[{v:1,at:'Dec 2, 16:45',by:'jo',note:'Sent for review',text:'Do you ever stop or delete our assets?\nNo.'}]},
 {id:'security',title:'Security page',where:'Security page',state:'draft',pubV:0,text:'How tenants are kept apart\nEvery record carries a tenant ID. The database refuses a read that has no tenant. Each tenant has its own encryption key.\n\nWhat is planned, not done\nA SOC 2 report is planned. It has not been done, and nothing on this page claims an attestation.\n\nSupport access\nOmniOps staff have no standing access to your data. Access is time-boxed, approved by you where your contract requires it, and logged.',
  versions:[{v:1,at:'Dec 2, 17:10',by:'priya',note:'Draft from the product requirements',text:'How tenants are kept apart\nEvery record carries a tenant ID.'}]},
 {id:'case1',title:'Case-study slot 1',where:'Customers page',state:'draft',pubV:0,slot:true,text:COM13_SLOT,versions:[]},
 {id:'case2',title:'Case-study slot 2',where:'Customers page',state:'draft',pubV:0,slot:true,text:COM13_SLOT,versions:[]},
 {id:'case3',title:'Case-study slot 3',where:'Customers page',state:'draft',pubV:0,slot:true,text:COM13_SLOT,versions:[]}
];
COM13_BLOCKS.forEach(b=>{b.draft=b.text});
const COM13_BST={draft:['neutral','Draft'],review:['warn','In review'],published:['good','Published']};
/* PRN-011 claim checker: words and shapes that read as proof OmniOps cannot yet show */
const COM13_CLAIMS=[
 [/\bcertified\b|\bcertification\b|\bcertify\b/i,'Says certified. No certification has been achieved.'],
 [/\bcompliant\b|\bcompliance with\b|\bfully compliant\b/i,'Says compliant. Compliance with a standard has not been shown.'],
 [/\b\d{2,3}(\.\d+)?\s?%\s*(uptime|available|availability)?/i,'Contains a percentage figure that reads as an uptime, availability or benchmark claim. No such figure is measured.'],
 [/\buptime\b|\bavailability of\b|\bSLA of\b/i,'Mentions uptime or availability. No uptime has been measured.'],
 [/\btrusted by\b|\bcustomers include\b|\bused by\b|\bloved by\b|\bchosen by\b/i,'Names or implies customers. No customer has approved being named.'],
 [/\btestimonial\b|[“"][^"”]{12,}[”"]\s*[-—–]/i,'Looks like a quote from a person. Quotes need a real person and written approval.'],
 [/\b\d+\s?x\s+(faster|cheaper|better)\b|\bbenchmark/i,'Contains a speed, cost or benchmark claim. None has been measured.'],
 [/\b(award[- ]winning|best[- ]in[- ]class|industry[- ]leading|#1|number one|market leader)\b/i,'Contains a superlative that cannot be shown.'],
 [/\bguarantee[sd]?\b/i,'Says guaranteed. OmniOps makes no guarantee in writing here.'],
 [/\b(saves?|saved)\s+(you\s+)?\$?\d/i,'Contains a savings figure. A saving is real only after billing confirms it.']
];
const COM13_STANDARDS=/\b(SOC ?2|ISO ?27001|HIPAA|PCI[- ]DSS|FedRAMP|GDPR)\b/i;
function com13Claims(text){
  const out=[];
  COM13_CLAIMS.forEach(([re,why])=>{const m=String(text).match(re);if(m)out.push({word:m[0].trim(),why})});
  String(text).split(/(?<=[.!?\n])\s+/).forEach(s=>{const m=s.match(COM13_STANDARDS);if(m&&!/\b(planned|not yet|has not been|have not been|not done|not achieved|not a certification)\b/i.test(s))out.push({word:m[0],why:'Mentions a standard without saying it is planned and not achieved.'})});
  return out;
}
function com13Markers(text){
  const out=[],t=String(text);
  [[/\[\[[^\]]*\]\]/,'a [[ ]] marker'],[/\bTODO\b|\bTBD\b|\bFIXME\b/,'TODO, TBD or FIXME'],[/lorem ipsum/i,'lorem ipsum'],[/\{\{[^}]*\}\}/,'a {{ }} marker'],[/\bX{3,}\b/,'XXX'],[/needs a real customer/i,'the words "needs a real customer"'],[/\bplaceholder\b/i,'the word "placeholder"']]
   .forEach(([re,l])=>{if(re.test(t))out.push(l)});
  return out;
}
const com13BlockHtml=text=>{
  const lines=String(text).split('\n');let out='',ul=false;
  lines.forEach(l=>{
    if(/^\s*-\s+/.test(l)){if(!ul){out+='<ul style="margin:6px 0 10px;padding-left:20px">';ul=true}out+='<li>'+esc(l.replace(/^\s*-\s+/,''))+'</li>'}
    else{if(ul){out+='</ul>';ul=false}if(l.trim())out+='<p style="margin:0 0 8px">'+esc(l)+'</p>'}
  });
  return out+(ul?'</ul>':'');
};
const com13Block=id=>COM13_BLOCKS.find(b=>b.id===id);

/* ================= shared view helpers ================= */
const COM13_PAGES=[
 ['plt-com-plans','Plans and pricing','coins'],['plt-com-signups','Signups and requests','user'],['plt-com-subs','Subscriptions and billing','file'],
 ['plt-com-onboard','Onboarding and offboarding','checkc'],['plt-com-support','Support','bell'],['plt-com-content','Marketing content','layers']
];
/* join the console's navigation (a 'Commercial' group before 'Tenant app') and its titles; never added to the tenant app's TITLES, so tenant search cannot list these pages */
COM13_PAGES.forEach(([id,l,i])=>{PLT12_TITLES[id]={l,i}});
if(!PLT12_NAV.some(g=>g[0]==='Commercial')){const at=PLT12_NAV.findIndex(g=>g[0]==='Tenant app');PLT12_NAV.splice(at<0?PLT12_NAV.length:at,0,['Commercial',COM13_PAGES.map(x=>x.slice())])}
else{const g=PLT12_NAV.find(x=>x[0]==='Commercial');COM13_PAGES.forEach(x=>{if(!g[1].some(y=>y[0]===x[0]))g[1].push(x.slice())})}
/* keep subscriptions and checklists in step with the shared tenants list (a tenant made on Create tenant, or from a request here) */
function com13Sync(){
  com13Tenants().forEach(t=>{if(!COM13_SUBS.some(s=>s.t===t.id)){const p=COM13_PLANS[t.plan]||COM13_PLANS.business,host=t.tier==='own-cloud'?'byoc':t.tier;
    COM13_SUBS.push({id:'S-'+String(COM13_SUBS.length+1).padStart(2,'0'),t:t.id,plan:COM13_PLANS[t.plan]?t.plan:'business',host:p.hosts.includes(host)?host:'pooled',seats:p.seatsInc,assets:p.assetsInc,months:12,start:0,renew:365,status:t.status==='suspended'?'ending':t.status==='trial'?'trial':'active',disc:0,use:host==='byoc'?null:{assets:t.assets||0,runs:0,spend:0},consent:false})}});
  COM13_REQ.forEach(r=>{if(r.convertPending&&r.state!=='converted'){const t=PLT12.tenants.find(x=>x.name===plt12Shown({name:r.org}));
    if(t){r.state='converted';r.tenant=t.id;r.convertPending=false;com13Log('Converted a request to a tenant',r.id,t.name);
      if(!COM13_LISTS.some(l=>l.t===t.id&&l.kind==='onboarding')&&com13Who())COM13_LISTS.unshift({id:'C-ONB-'+(COM13_LISTS.length+1),t:t.id,kind:'onboarding',steps:COM13_ONB.map((x,i)=>com13Step(x[0],com13Who().id,[0,0,1,14,21,28,35,42][i],i<1?'done':'todo'))})}}});
}
/* Convert to tenant: open the console's own Create tenant dialog, filled from the request; the request turns Converted once the tenant exists */
function com13OpenCreateTenant(r){
  const g=can('platform.tenant.create');if(!g.ok){toast(g.reason);return true}
  A['plt-new']();
  const set=(id,v)=>{const e=$('#fd-'+id);if(e)e.value=v};
  set('name',r.org);set('slug',plt12Slug(r.org));set('plan',r.plan);set('tier',r.host==='byoc'?'own-cloud':r.host);
  r.convertPending=true;
  return true;
}
/* Ask for support access: the console's own request dialog, with the tenant chosen */
function com13OpenSupportAccess(k){
  const g=can('platform.support.request');if(!g.ok){toast(g.reason);return true}
  go('plt-support');A['plt-sup-new']({dataset:{id:k.t}});
  const e=$('#fd-why');if(e)e.value='Support ticket '+k.id+': '+k.sub;
  return true;
}
function com13Denied(title){
  return head({crumb:'Operator console',answer:'This screen is for OmniOps operators',sub:'Plans, billing, signups and site content are commercial records of the platform. They are not part of a tenant workspace.'})
   +`<section class="panel" style="margin-top:22px">${callout('plain','<b>'+esc(title)+'</b> is not available to your account. '+esc(COM13_DENY))}<div class="pacts">${btn('Back to the dashboard',{act:'go',attrs:'data-go="dashboard"',sm:1})}</div></section>`;
}
function com13Wrap(id,fn){pages[id]=()=>{const p=com13Can('view');if(!p.ok)return com13Denied(PLT12_TITLES[id].l);com13Sync();return fn()}}
const com13Sample=(extra)=>callout('plain','<b>SAMPLE.</b> Every plan, price, customer, request, invoice, ticket and content block here is invented. '+(extra||'This is not an offer or a record of any real customer.'));
const com13Csv=(name,rows)=>{download(name+'.csv',csv(rows));toast('Downloaded '+name+'.csv')};
const COM13_CSV={
 plans:()=>[['Entitlement',...Object.values(COM13_PLANS).map(p=>p.name+' (SAMPLE)')],...com13EntRows().map(r=>[r[0],...r.slice(1)])],
 hosting:()=>[['Who looks after',...Object.values(COM13_HOST).map(h=>h.name)],...COM13_RESP.map(r=>r.slice())],
 hostprice:()=>[['Hosting choice','What it is','Price rule (SAMPLE)'],...Object.values(COM13_HOST).map(h=>[h.name,h.blurb,h.price])],
 rules:()=>[['Discount','Who approves'],['Up to '+COM13_DISC.threshold+'%','Nobody'],['Above '+COM13_DISC.threshold+'% to '+COM13_DISC.cap+'%','A second platform administrator, not the requester'],['Above '+COM13_DISC.cap+'%','Not allowed']],
 funnel:()=>{const f=com13Funnel();return [['Stage','Count','Share of all signups'],['Signups, demos and tenant requests',f.total,'100%'],['Qualified or further',f.qual,pc(f.qual/f.total*100,0)],['Trial or further',f.trial,pc(f.trial/f.total*100,0)],['Converted',f.conv,pc(f.conv/f.total*100,0)],['Declined',f.dec,pc(f.dec/f.total*100,0)],['Note','Computed from sample data']]},
 renewals:()=>[['Tenant','Plan','Hosting','Renewal date','Days left','Monthly value (SAMPLE)'],...com13Renewals().map(s=>[com13TName(s.t),COM13_PLANS[s.plan].name,COM13_HOST[s.host].short,com13F(s.renew),s.renew,com13Mrr(s)])]
};
const com13EntRows=()=>{
  const P=Object.values(COM13_PLANS);
  return [
   ['Sales model',...P.map(p=>p.sales)],['Monthly base price (SAMPLE)',...P.map(p=>usd(p.base))],['Seats included',...P.map(p=>N(p.seatsInc))],['Assets included',...P.map(p=>N(p.ent.assets))],
   ['Agent runs per month',...P.map(p=>N(p.ent.runs))],['Model spend included per month',...P.map(p=>usd(p.ent.spend))],['Connectors',...P.map(p=>'Up to '+p.ent.connectors)],
   ['SSO and SCIM',...P.map(p=>p.ent.sso)],['Support level',...P.map(p=>p.ent.support)],['Support response targets (not an uptime figure)',...P.map(p=>p.ent.sla)],
   ['Hosting choices offered',...P.map(p=>p.hosts.map(h=>COM13_HOST[h].short).join(', '))],
   ['Extra seat, per month',...P.map(p=>usd(p.seat))],['Extra 1,000 assets, per month',...P.map(p=>usd(p.per1k))]
  ];
};
const com13Renewals=()=>COM13_SUBS.filter(s=>s.renew<=90&&s.status!=='cancelled').sort((a,b)=>a.renew-b.renew);
const com13RecentLog=()=>COM13_LOG.length?`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Recent commercial actions</h3><p class="q">Kept in platform audit, never in a tenant's audit trail.</p></div></div><div class="list">${COM13_LOG.slice(0,5).map(e=>`<div class="li"><div><b>${esc(e.action)}</b><div class="muted sm">${esc(e.target)}${e.note?' · '+esc(e.note):''}</div></div><span class="muted sm">${esc(e.t)} · ${esc(e.actor)}</span></div>`).join('')}</div></section>`:'';
const com13Fld=(id,label,inner,hint)=>`<label class="f" for="${id}" style="margin:0">${esc(label)}${hint?`<small>${esc(hint)}</small>`:''}${inner}</label>`;
const com13Sel=(id,key,opts,cur,scope)=>`<select id="${id}" data-input="com13-${scope}" data-id="${key}">${opts.map(([v,l])=>`<option value="${esc(v)}" ${String(cur)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
const com13Num=(id,key,cur,scope)=>`<input type="text" inputmode="numeric" id="${id}" data-input="com13-${scope}" data-id="${key}" value="${esc(cur)}" autocomplete="off">`;

/* ================= 1. Plans and pricing ================= */
function com13PlansPage(){
  const tab=S.tab['plt-com-plans']||'plans',who=com13Who();
  const tabs=[['plans','Plans'],['hosting','Hosting and who looks after the data'],['calc','Price calculator'],['quotes','Quotes and discounts']];
  const tb=`<div class="tabs" role="tablist" aria-label="Plans and pricing">${tabs.map(([k,l])=>`<button role="tab" aria-selected="${tab===k}" data-act="tab" data-id="plt-com-plans:${k}">${l}</button>`).join('')}</div>`;
  let body='';
  if(tab==='plans'){
    const P=Object.values(COM13_PLANS),rows=com13EntRows();
    body=`<section class="panel"><div class="ph"><div><h3>What each plan includes</h3><p class="q">Included amounts per month. Going over is shown on Subscriptions and billing, and priced at the extra rates.</p></div><div class="acts">${btn('Export CSV',{act:'com13-csv',id:'plans',sm:1,icon:'download'})}</div></div>`
     +tbl({label:'Plan entitlements',cols:[{h:'Entitlement'},...P.map(p=>({h:p.name}))],rows:rows.map(r=>({cells:[`<b>${esc(r[0])}</b>`,...r.slice(1).map(esc)]}))})
     +`</section><div class="cols even" style="margin-top:22px">${P.map(p=>`<section class="panel"><div class="ph"><div><h3>${esc(p.name)}</h3><p class="q">${esc(p.sales)}</p></div>${pill(p.sales==='Sales-led'?'info':'good',p.sales==='Sales-led'?'Quote needed':'Starts on the site')}</div><p class="sm" style="margin:0">${esc(p.salesNote)}</p></section>`).join('')}</div>`;
  }else if(tab==='hosting'){
    body=`<section class="panel"><div class="ph"><div><h3>Choose where the data lives. The price follows the choice.</h3><p class="q">Decision DEC-41. Three choices, three price rules (SAMPLE numbers).</p></div><div class="acts">${btn('Export CSV',{act:'com13-csv',id:'hostprice',sm:1,icon:'download'})}</div></div>`
     +tbl({label:'Hosting choices and price rules',cols:[{h:'Hosting choice'},{h:'What it is'},{h:'Price rule (SAMPLE)'}],rows:Object.values(COM13_HOST).map(h=>({cells:[`<b>${esc(h.name)}</b>`,esc(h.blurb),esc(h.price)]}))})
     +`</section><section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Who looks after the data</h3><p class="q">Decision DEC-42, shared responsibility. If you choose to own your data, you run and back it up. OmniOps still runs the control plane.</p></div><div class="acts">${btn('Export CSV',{act:'com13-csv',id:'hosting',sm:1,icon:'download'})}</div></div>`
     +callout('warn','<b>Customer-hosted means OmniOps does not monitor your data.</b> OmniOps still runs sign-in, tenant settings, plans and quotas, the licence and version heartbeat, security advisories and upgrade packages. It sees the collector’s health only if you consent (ARC-012).')
     +tbl({label:'Shared responsibility by hosting choice',cols:[{h:'Task'},{h:'Pooled'},{h:'Dedicated database'},{h:'Customer-hosted (BYOC)'}],rows:COM13_RESP.map(r=>({cells:[`<b>${esc(r[0])}</b>`,esc(r[1]),esc(r[2]),esc(r[3])]}))})
     +`</section>`;
  }else if(tab==='calc'){
    body=com13CalcPanel();
  }else{
    body=com13QuotesPanel();
  }
  return head({crumb:'Operator console · Commercial',answer:'Three plans, three hosting choices, one price you can explain',sub:'Choose a plan, choose where the data lives, and the price follows. Who looks after the data is stated next to each choice.',actions:who?'':''})
   +com13Sample('Prices and limits are placeholders for the product owner to set. Nothing here is a public price list.')+tb+body+com13RecentLog();
}
function com13CalcPanel(){
  const c=COM13.calc,r=com13Price(c.plan,c.hosting,c.assets,c.seats,c.disc),rule=com13DiscRule(c.disc);
  const hostOpts=Object.entries(COM13_HOST).map(([k,h])=>[k,h.name]);
  const out=!r?'':r.err?callout('warn',esc(r.err)):`${tbl({label:'Price build-up',cols:[{h:'Line'},{h:'Per month (SAMPLE)',num:true}],rows:[...r.lines.map(l=>({cells:[esc(l[0]),usd(l[1])]})),...(r.disAmt?[{cells:[`Discount ${r.disc}%`,'-'+usd(r.disAmt)]}]:[]),{cells:['<b>Total per month</b>',`<b>${usd(r.total)}</b>`]},{cells:['Total per year (12 months)',usd(r.total*12)]}]})}
   <p class="sm muted" style="margin:10px 0 0">${esc(rule.text)}</p>`;
  const h=COM13_HOST[c.hosting];
  return `<section class="panel"><div class="ph"><div><h3>Price calculator</h3><p class="q">Plan, hosting choice, assets and seats. The price updates when you change a field.</p></div></div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin-bottom:16px">
   ${com13Fld('c13-plan','Plan',com13Sel('c13-plan','plan',Object.entries(COM13_PLANS).map(([k,p])=>[k,p.name]),c.plan,'calc'))}
   ${com13Fld('c13-host','Hosting choice',com13Sel('c13-host','hosting',hostOpts,c.hosting,'calc'))}
   ${com13Fld('c13-assets','Assets',com13Num('c13-assets','assets',c.assets,'calc'))}
   ${com13Fld('c13-seats','Seats',com13Num('c13-seats','seats',c.seats,'calc'))}
   ${com13Fld('c13-disc','Discount, percent',com13Num('c13-disc','disc',c.disc,'calc'),'Above '+COM13_DISC.threshold+'% needs a second platform administrator.')}
  </div>${out}
  <h3 style="margin:18px 0 8px">Who looks after the data with ${esc(h.name)}</h3>
  ${tbl({label:'Who looks after what for this hosting choice',cols:[{h:'Task'},{h:'Who'}],rows:COM13_RESP.map(x=>({cells:[esc(x[0]),esc(x[1+['pooled','dedicated','byoc'].indexOf(c.hosting)])]}))})}
  <div class="pacts" style="margin-top:14px">${btn('Use these numbers in a quote',{act:'com13-to-quote',sm:1,icon:'file'})}</div></section>`;
}
const com13QState={pending:['warn','Waiting for a second administrator'],approved:['good','Approved'],refused:['crit','Refused'],draft:['neutral','Draft']};
function com13QuotesPanel(){
  const f=COM13.qf,r=com13Price(f.plan,f.hosting,f.assets,f.seats,f.disc),rule=com13DiscRule(f.disc),who=com13Who();
  const build=`<section class="panel"><div class="ph"><div><h3>Quote builder</h3><p class="q">A quote is a SAMPLE document you can download as a web page or a CSV. A discount above ${COM13_DISC.threshold}% waits for a second platform administrator.</p></div></div>
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin-bottom:12px">
   ${com13Fld('q13-org','Prospect name','<input type="text" id="q13-org" data-input="com13-qf" data-id="org" value="'+esc(f.org)+'" autocomplete="off" placeholder="An organisation name">')}
   ${com13Fld('q13-plan','Plan',com13Sel('q13-plan','plan',Object.entries(COM13_PLANS).map(([k,p])=>[k,p.name]),f.plan,'qf'))}
   ${com13Fld('q13-host','Hosting choice',com13Sel('q13-host','hosting',Object.entries(COM13_HOST).map(([k,h])=>[k,h.name]),f.hosting,'qf'))}
   ${com13Fld('q13-assets','Assets',com13Num('q13-assets','assets',f.assets,'qf'))}
   ${com13Fld('q13-seats','Seats',com13Num('q13-seats','seats',f.seats,'qf'))}
   ${com13Fld('q13-months','Term',com13Sel('q13-months','months',[[12,'12 months'],[24,'24 months'],[36,'36 months']],f.months,'qf'))}
   ${com13Fld('q13-disc','Discount, percent',com13Num('q13-disc','disc',f.disc,'qf'))}</div>
   ${r&&!r.err?`<p style="margin:0 0 6px"><b>${usd(r.total)}</b> per month, <b>${usd(r.total*f.months)}</b> over the term. <span class="muted sm">${esc(rule.text)}</span></p>`:r&&r.err?callout('warn',esc(r.err)):''}
   <div class="pacts">${btn('Save quote',{act:'com13-q-save',sm:1,icon:'check',kind:'primary',dis:!com13Can('plan.quote').ok,why:com13Can('plan.quote').reason||''})}</div></section>`;
  const rows=COM13.quotes.map(q=>({...q,calc:com13Price(q.plan,q.hosting,q.assets,q.seats,q.disc)}));
  const tb=dt('com13-quotes',{label:'Quotes',exportName:'omniops-sample-quotes',size:10,rows,cols:[
   {k:'id',h:'Quote',v:q=>q.id,r:q=>`<b>${esc(q.id)}</b>`},{k:'org',h:'Prospect',v:q=>q.org},
   {k:'plan',h:'Plan and hosting',v:q=>COM13_PLANS[q.plan].name+', '+COM13_HOST[q.hosting].short},
   {k:'disc',h:'Discount',v:q=>q.disc+'%',s:q=>q.disc},{k:'tot',h:'Per month (SAMPLE)',num:true,v:q=>q.calc&&!q.calc.err?usd(q.calc.total):'n/a',s:q=>q.calc&&!q.calc.err?q.calc.total:0},
   {k:'by',h:'Asked by',v:q=>com13Owner(q.by)},
   {k:'st',h:'Status',v:q=>com13QState[q.state][1],r:q=>pill(com13QState[q.state][0],com13QState[q.state][1])+(q.state==='approved'&&q.approver?`<div class="muted sm">Approved by ${esc(com13Owner(q.approver))}</div>`:'')},
   {k:'act',h:'Action',v:q=>'',r:q=>{
     const ap=com13Can('discount.approve',{by:q.by}),dl=q.state==='approved';
     return `<div class="pacts">${q.state==='pending'?btn('Approve discount',{act:'com13-q-approve',id:q.id,sm:1,dis:!ap.ok,why:ap.reason||''}):''}${q.state==='pending'?btn('Refuse',{act:'com13-q-refuse',id:q.id,sm:1,dis:!ap.ok,why:ap.reason||''}):''}${btn('Download web page',{act:'com13-q-html',id:q.id,sm:1,icon:'download',dis:!dl,why:'Download opens once the discount is approved.'})}${btn('CSV',{act:'com13-q-csv',id:q.id,sm:1,icon:'download',dis:!dl,why:'Download opens once the discount is approved.'})}</div>`}}
  ]});
  const rules=`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Discount rules</h3><p class="q">The rule is the same for every plan. Changing it is a product-owner decision, not a button here.</p></div><div class="acts">${btn('Export CSV',{act:'com13-csv',id:'rules',sm:1,icon:'download'})}</div></div>`
   +tbl({label:'Discount rules',cols:[{h:'Discount'},{h:'Who approves'}],rows:[{cells:['Up to '+COM13_DISC.threshold+'%','Nobody. The platform administrator who builds the quote can apply it.']},{cells:['Above '+COM13_DISC.threshold+'% up to '+COM13_DISC.cap+'%','A second platform administrator. Never the person who asked.']},{cells:['Above '+COM13_DISC.cap+'%','Not allowed.']}]})+`</section>`;
  return build+`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Saved quotes</h3><p class="q">Every quote is labelled SAMPLE and says it is not an offer.</p></div></div>${tb}</section>`+rules;
}

/* ================= 2. Signups and requests ================= */
function com13SignupsPage(){
  const f=com13Funnel(),q=[...COM13_QUEUE_OPEN(),...com13SvcAll().filter(com13SvcOpen)],pct=n=>f.total?pc(n/f.total*100,0):'0%';
  const m=(n,l,c)=>({p:f.total?n/f.total*100:0,c});
  const funnel=`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Funnel: signups, trials, converted</h3><p class="q">Counted from the ${f.total} signups, demo requests and tenant requests in the sample. Plan and hosting changes are not leads, so they are left out.</p></div><div class="acts">${btn('Export CSV',{act:'com13-csv',id:'funnel',sm:1,icon:'download'})}</div></div>
   ${[['Signups, demos and tenant requests',f.total,'var(--series)'],['Qualified or further',f.qual,'var(--series)'],['Trial or further',f.trial,'var(--series)'],['Converted',f.conv,'var(--good)']].map(([l,n,c])=>`<div class="li" style="flex-wrap:wrap"><div style="flex:1 1 220px"><b>${esc(l)}</b></div><div style="flex:2 1 220px">${meter([{p:f.total?n/f.total*100:0,c}],l+': '+n+' of '+f.total)}</div><div style="flex:0 0 90px;text-align:right"><b>${n}</b> <span class="muted sm">${pct(n)}</span></div></div>`).join('')}
   <p class="sm muted" style="margin:10px 0 0">${f.dec} declined and ${f.open} not yet looked at. Every number is computed from the table below.</p></section>`+com13Services();
  const closed=r=>['converted','declined','won','lost','quoted'].includes(r.state),rows=[...COM13_REQ.map(r=>({...r})),...com13SvcRows()].sort((x,y)=>(closed(x)-closed(y))||(y.age-x.age));
  const tb=dt('com13-req',{label:'Signups and requests',exportName:'omniops-sample-requests',size:25,rows,cols:[
   {k:'org',h:'Who',v:r=>r.org,r:r=>`<b>${esc(r.org)}</b><div class="muted sm">${esc(r.who)}</div>`},
   {k:'kind',h:'Request',v:r=>r.svc?(com13SvcIsBuild(r.svc)?'Build request':'Service request')+': '+(COM13_SVC_KIND[r.svc.kind]||r.svc.kind):COM13_KIND[r.kind]+(r.from?' ('+r.from+' to '+(r.kind==='plan-change'?r.plan:r.host)+')':'')},
   {k:'want',h:'Interested in',v:r=>r.svc?(r.svc.scope||'No scope given')+' ('+com13Rng(r.svc)+')':COM13_PLANS[r.plan].name+', '+COM13_HOST[r.host].short},
   {k:'src',h:'Source',v:r=>r.src},{k:'owner',h:'Owner',v:r=>r.owner?com13Owner(r.owner):'Nobody yet'},
   {k:'age',h:'Age',v:r=>com13Age(r.age),s:r=>r.age},
   {k:'st',h:'State',v:r=>(COM13_STATE[r.state]||['',r.state])[1],r:r=>pill((COM13_STATE[r.state]||['neutral',r.state])[0],(COM13_STATE[r.state]||['neutral',r.state])[1])+(r.state==='trial'&&r.trialEnds!=null?`<div class="muted sm">Trial ends in ${r.trialEnds} days</div>`:'')+(r.state==='declined'&&r.reason?`<div class="muted sm">${esc(r.reason)}</div>`:'')},
   {k:'act',h:'Action',v:r=>'',r:r=>com13ReqActs(r)}
  ]});
  return head({crumb:'Operator console · Commercial',answer:`${q.length} requests are open, ${f.open} not yet looked at`,sub:'Everyone who asked for a trial, a demo, a change or a tenant, and where they are. Work them from the oldest.'})
   +com13Sample()+funnel+`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Queue</h3><p class="q">Qualify first, then start a trial or convert to a tenant. Decline with a reason, so nobody asks again by mistake.</p></div></div>${tb}</section>`+com13RecentLog();
}
function com13Services(){
  const all=com13SvcAll(),b=all.filter(com13SvcIsBuild),sv=all.filter(x=>!com13SvcIsBuild(x));
  const c=(a,st)=>a.filter(x=>String(x.status||'new')===st).length;
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Services pipeline</h3><p class="q">Requests from customers' Licence screens. This is project work, counted on its own line. It is not subscription revenue and is never added to MRR.</p></div></div>`
   +(all.length?kv([['Build requests',`${b.length}: ${c(b,'new')} new, ${c(b,'qualified')} qualified, ${c(b,'proposal')} with a proposal, ${c(b,'won')} won, ${c(b,'lost')} lost`],['Service requests',`${sv.length}: ${c(sv,'new')} new, ${c(sv,'qualified')} qualified, ${c(sv,'quoted')} quote started, ${c(sv,'declined')} declined`],['Indicative ranges','Shown per request as the customer saw them. They are not summed, because a range is not a price.']]):'<p class="muted sm" style="margin:0">No service or build requests yet. They appear here when a customer submits one from their Licence screen.</p>')
   +`</section>`;
}
function com13ReqActs(r){
  if(r.svc)return com13SvcActs(r.svc);
  const p=com13Can('signup.manage'),dis=!p.ok,why=p.reason||'';const out=[];
  const isLead=COM13_LEAD.includes(r.kind);
  if(r.state==='new')out.push(btn('Qualify',{act:'com13-r-qualify',id:r.id,sm:1,dis,why}));
  if(r.state==='qualified'&&isLead&&r.kind!=='tenant-request')out.push(btn('Start trial',{act:'com13-r-trial',id:r.id,sm:1,dis,why}));
  if(r.state==='qualified'||r.state==='trial')out.push(isLead?btn('Convert to tenant',{act:'com13-r-convert',id:r.id,sm:1,kind:'primary',dis,why}):btn('Apply the change',{act:'com13-r-apply',id:r.id,sm:1,kind:'primary',dis,why}));
  if(r.state==='qualified'&&!isLead&&0)out.push('');
  if(r.state==='new'&&r.kind==='tenant-request')out.push(btn('Convert to tenant',{act:'com13-r-convert',id:r.id,sm:1,dis:true,why:'Qualify the request first, so someone has checked who is asking.'}));
  if(r.state!=='converted'&&r.state!=='declined')out.push(btn('Decline',{act:'com13-r-decline',id:r.id,sm:1,dis,why}));
  return out.length?`<div class="pacts">${out.join('')}</div>`:'<span class="muted sm">Closed</span>';
}

function com13SvcActs(x){
  const p=com13Can('signup.manage'),dis=!p.ok,why=p.reason||'',st=String(x.status||'new'),o=[];
  if(com13SvcIsBuild(x)){
    if(st==='new')o.push(btn('Qualify',{act:'com13-s-set',id:x.id,attrs:'data-to="qualified"',sm:1,dis,why}));
    if(st==='qualified')o.push(btn('Prepare proposal',{act:'com13-s-set',id:x.id,attrs:'data-to="proposal"',sm:1,kind:'primary',dis,why}));
    if(st==='proposal'){o.push(btn('Won',{act:'com13-s-set',id:x.id,attrs:'data-to="won"',sm:1,kind:'primary',dis,why}));o.push(btn('Lost',{act:'com13-s-set',id:x.id,attrs:'data-to="lost"',sm:1,dis,why}))}
    if(st==='new'||st==='qualified')o.push(btn('Lost',{act:'com13-s-set',id:x.id,attrs:'data-to="lost"',sm:1,dis,why}));
  }else{
    if(st==='new')o.push(btn('Qualify',{act:'com13-s-set',id:x.id,attrs:'data-to="qualified"',sm:1,dis,why}));
    if(st==='qualified')o.push(btn('Convert to quote',{act:'com13-s-quote',id:x.id,sm:1,kind:'primary',dis,why}));
    if(st==='new'||st==='qualified')o.push(btn('Decline',{act:'com13-s-set',id:x.id,attrs:'data-to="declined"',sm:1,dis,why}));
  }
  return o.length?`<div class="pacts">${o.join('')}</div>`:'<span class="muted sm">Closed</span>';
}

/* ================= 3. Subscriptions and billing ================= */
function com13SubsPage(){
  const act=COM13_SUBS.filter(s=>s.status!=='cancelled'),mrr=act.reduce((a,s)=>a+com13Mrr(s),0),ren=com13Renewals(),renV=ren.reduce((a,s)=>a+com13Mrr(s),0);
  const over=COM13_SUBS.map(s=>({s,o:com13Over(s)})).filter(x=>x.o.flags.length),od=COM13_INV.filter(i=>i.status==='overdue'),odV=od.reduce((a,i)=>a+i.amount,0);
  const tiles=ledger([
   {l:'Monthly recurring revenue',v:usd(mrr),n:'Computed from the '+act.length+' subscriptions below (SAMPLE).'},
   {l:'Annual run rate',v:usd(mrr*12),n:'Monthly recurring revenue times 12.'},
   {l:'Renewals in 90 days',v:String(ren.length),n:usd(renV)+' a month is up for renewal or ending.'},
   {l:'Over their entitlement',v:String(over.length),n:over.length?over.map(x=>com13TName(x.s.t)).join(', '):'Nobody is over.'},
   {l:'Overdue invoices',v:String(od.length),n:od.length?usd(odV)+' overdue (placeholder invoices).':'None overdue.'}
  ]);
  const subRows=COM13_SUBS.map(s=>({...s,calc:com13Sub(s),o:com13Over(s)}));
  const subs=dt('com13-subs',{label:'Subscriptions',exportName:'omniops-sample-subscriptions',size:10,rows:subRows,cols:[
   {k:'t',h:'Tenant',v:s=>com13TName(s.t),r:s=>`<b>${esc(com13TName(s.t))}</b>`},
   {k:'plan',h:'Plan',v:s=>COM13_PLANS[s.plan].name},{k:'host',h:'Hosting',v:s=>COM13_HOST[s.host].short},
   {k:'seats',h:'Seats',num:true,v:s=>N(s.seats),s:s=>s.seats},{k:'assets',h:'Assets billed',num:true,v:s=>N(s.assets),s:s=>s.assets},
   {k:'term',h:'Term',v:s=>s.months===1?'Monthly':s.months+' months',s:s=>s.months},
   {k:'ren',h:'Renews',v:s=>com13F(s.renew),s:s=>s.renew,r:s=>esc(com13F(s.renew))+(s.renew<=90?`<div class="muted sm">in ${s.renew} days</div>`:'')},
   {k:'mrr',h:'Per month (SAMPLE)',num:true,v:s=>usd(com13Mrr(s)),s:s=>com13Mrr(s)},
   {k:'st',h:'Status',v:s=>COM13_SUB_ST[s.status][1],r:s=>pill(COM13_SUB_ST[s.status][0],COM13_SUB_ST[s.status][1])},
   {k:'use',h:'Usage vs entitlement',v:s=>!s.o.measured?'Not measured (customer-hosted)':s.o.flags.length?'Over: '+s.o.flags.join('; '):'Within',r:s=>!s.o.measured?pill('neutral','Not measured')+`<div class="muted sm">Customer-held data</div>`:s.o.flags.length?pill('warn','Over')+`<div class="muted sm">${esc(s.o.flags.join('. '))}</div>`:pill('good','Within')},
   {k:'act',h:'Action',v:s=>'',r:s=>btn('Details',{act:'com13-sub',id:s.id,sm:1})}
  ]});
  const invRows=COM13_INV.map(i=>({...i}));
  const invs=dt('com13-inv',{label:'Invoices',exportName:'omniops-sample-invoices',size:10,rows:invRows,cols:[
   {k:'id',h:'Invoice',v:i=>i.id,r:i=>`<b>${esc(i.id)}</b>`},{k:'t',h:'Tenant',v:i=>com13TName(i.t)},{k:'m',h:'Month',v:i=>i.month+' 2026'},
   {k:'amt',h:'Amount (SAMPLE)',num:true,v:i=>usd(i.amount),s:i=>i.amount},{k:'iss',h:'Issued',v:i=>com13F(i.issued),s:i=>i.issued},{k:'due',h:'Due',v:i=>com13F(i.due),s:i=>i.due},
   {k:'st',h:'Status',v:i=>COM13_INV_ST[i.status][1],r:i=>pill(COM13_INV_ST[i.status][0],COM13_INV_ST[i.status][1])}
  ]});
  const renT=tbl({label:'Renewals due in 90 days',cols:[{h:'Tenant'},{h:'Plan and hosting'},{h:'Renews'},{h:'Days left',num:true},{h:'Per month (SAMPLE)',num:true},{h:'Status'}],rows:ren.map(s=>({cells:[`<b>${esc(com13TName(s.t))}</b>`,esc(COM13_PLANS[s.plan].name+', '+COM13_HOST[s.host].short),esc(com13F(s.renew)),String(s.renew),usd(com13Mrr(s)),pill(COM13_SUB_ST[s.status][0],s.status==='ending'?'Ending: will not renew':COM13_SUB_ST[s.status][1])]}))});
  return head({crumb:'Operator console · Commercial',answer:`The sample subscriptions bring in ${usd(mrr)} a month`,sub:'Who pays for what, when it renews, and who is over their entitlement. All figures are computed from the sample subscriptions.'})
   +com13Sample()+callout('warn','<b>The billing provider connection is planned and not built.</b> Nothing here takes a payment. There is no card or bank field anywhere, and the invoices are placeholders made from the sample prices. Tax, currency and contract terms are open questions (see the PRD fragment).')
   +tiles
   +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Subscriptions</h3><p class="q">Customer-hosted data is not measured by OmniOps, so their usage shows as not measured, by design (DEC-42).</p></div></div>${subs}</section>`
   +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Renewals due in 90 days</h3><p class="q">Start the renewal conversation early. An ending subscription needs an offboarding checklist.</p></div><div class="acts">${btn('Export CSV',{act:'com13-csv',id:'renewals',sm:1,icon:'download'})}</div></div>${renT}</section>`
   +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Invoices (placeholders)</h3><p class="q">Monthly, issued on the 1st, due after 30 days. Paying them happens outside this prototype.</p></div></div>${invs}</section>`;
}
function com13SubDrawer(id){
  const s=COM13_SUBS.find(x=>x.id===id);if(!s)return '<p>Not found.</p>';
  const c=com13Sub(s),o=com13Over(s),e=COM13_PLANS[s.plan].ent;
  const bar=(l,use,lim)=>`<div style="margin:0 0 10px"><div class="li" style="padding:0;border:0"><b>${esc(l)}</b><span class="muted sm">${N(use)} of ${N(lim)}</span></div>${meter([{p:Math.min(100,use/lim*100),c:use>lim?'var(--serious)':'var(--series)'}],l+': '+N(use)+' of '+N(lim))}</div>`;
  return `<p class="sm muted" style="margin:0 0 12px"><b>SAMPLE.</b> Commercial facts only. This view never shows a tenant's assets, evidence or approvals.</p>`
   +kv([['Tenant',esc(com13TName(s.t))],['Plan',esc(COM13_PLANS[s.plan].name)],['Hosting choice',esc(COM13_HOST[s.host].name)],['Seats',N(s.seats)],['Assets billed',N(s.assets)],['Term',s.months===1?'Monthly':s.months+' months'],['Started',esc(com13F(s.start))],['Renews or ends',esc(com13F(s.renew))],['Discount',s.disc+'%'],['Per month (SAMPLE)',usd(com13Mrr(s))],['Status',pill(COM13_SUB_ST[s.status][0],COM13_SUB_ST[s.status][1])]])
   +`<h3 style="margin:18px 0 8px">Usage against what is included</h3>`
   +(o.measured?bar('Assets in use',s.use.assets,s.assets)+bar('Agent runs this month',s.use.runs,e.runs)+bar('Model spend this month (USD)',s.use.spend,e.spend)+(o.flags.length?callout('warn',esc('Over: '+o.flags.join('. ')+'. Talk to the customer about moving up a plan before billing the extra.')):'')
    :callout('plain','<b>Not measured.</b> This customer hosts its own data, so OmniOps does not look at its usage. Billing uses the declared seats and assets. '+(s.consent?'The customer shares collector health with OmniOps (consent given).':'The customer has not shared collector health, so OmniOps cannot see it.')))
   +`<h3 style="margin:18px 0 8px">Price build-up</h3>`+tbl({label:'Price build-up',cols:[{h:'Line'},{h:'Per month (SAMPLE)',num:true}],rows:c.lines.map(l=>({cells:[esc(l[0]),usd(l[1])]}))});
}

/* ================= 4. Onboarding and offboarding ================= */
function com13OnboardPage(){
  const tab=S.tab['plt-com-onboard']||'onboarding';
  const lists=COM13_LISTS.filter(l=>l.kind===tab);
  const tabs=[['onboarding','Onboarding'],['offboarding','Offboarding']];
  const tb=`<div class="tabs" role="tablist" aria-label="Onboarding and offboarding">${tabs.map(([k,l])=>`<button role="tab" aria-selected="${tab===k}" data-act="tab" data-id="plt-com-onboard:${k}">${l} (${COM13_LISTS.filter(x=>x.kind===k).length})</button>`).join('')}</div>`;
  const p=com13Can('checklist.edit');
  const body=lists.length?lists.map(l=>com13ListPanel(l)).join(''):`<div class="empty"><b>No ${tab} checklists</b>Start one from the button above.</div>`;
  const all=COM13_LISTS.map(com13Prog),open=COM13_LISTS.filter(l=>com13Prog(l).d<com13Prog(l).n).length;
  return head({crumb:'Operator console · Commercial',answer:`${open} customers are moving in or out`,sub:'One checklist per customer, from a template. Every step has an owner, a due date and a status.',actions:btn('Start a checklist',{act:'com13-cl-new',icon:'plus',sm:1,dis:!p.ok,why:p.reason||''})})
   +com13Sample('Checklists hold status only. Operators never see a tenant’s settings, sources or data.')+tb+body+com13RecentLog();
}
function com13ListPanel(l){
  const labels=com13Labels(l),pr=com13Prog(l),hs=COM13_HOST[(com13SubOf(l.t)||{host:l.host||'pooled'}).host];
  const rows=l.steps.map((s,i)=>({...s,label:labels.find(x=>x[0]===s.k),idx:i,l}));
  const t=dt('com13-cl-'+l.id,{label:l.kind+' steps for '+com13TName(l.t),exportName:'omniops-sample-'+l.kind+'-'+l.t,size:10,rows,cols:[
   {k:'n',h:'Step',v:s=>s.label[1],r:s=>`<b>${esc(s.label[1])}</b><div class="muted sm">${esc(s.label[2])}</div>`},
   {k:'o',h:'Owner',v:s=>com13Owner(s.owner)},{k:'d',h:'Due',v:s=>com13F(s.due),s:s=>s.due,r:s=>esc(com13F(s.due))+(s.status!=='done'&&s.due<0?`<div class="muted sm" style="color:var(--crit-t)">${-s.due} days late</div>`:'')},
   {k:'st',h:'Status',v:s=>COM13_STEP_ST[s.status][1],r:s=>pill(COM13_STEP_ST[s.status][0],COM13_STEP_ST[s.status][1])+(s.k==='erase'&&s.status!=='done'?`<div class="muted sm">${s.confirms.length} of 2 confirmed</div>`:'')+(s.note?`<div class="muted sm">${esc(s.note)}</div>`:'')},
   {k:'act',h:'Action',v:s=>'',r:s=>com13StepActs(s)}
  ]});
  return `<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>${esc(com13TName(l.t))}: ${l.kind}</h3><p class="q">${pr.d} of ${pr.n} steps done. Hosting choice: ${esc(hs.name)}.</p></div></div>
   ${meter([{p:pr.p,c:pr.d===pr.n?'var(--good)':'var(--series)'}],pr.d+' of '+pr.n+' steps done')}<div style="height:14px"></div>${t}</section>`;
}
function com13StepActs(s){
  const l=s.l,p=com13Can('checklist.edit'),out=[];
  if(s.k==='erase'&&l.kind==='offboarding'){
    const pre=l.steps.filter(x=>['export','access'].includes(x.k)&&x.status!=='done');
    const c=com13Can('erase.confirm',{done:s.confirms});
    const why=s.status==='done'?'':pre.length?'Finish "'+pre.map(x=>com13Labels(l).find(y=>y[0]===x.k)[1]).join('" and "')+'" first. Nothing is erased before the export is delivered and access is removed.':!c.ok?c.reason:'';
    if(s.status!=='done')out.push(btn(s.confirms.length?'Give the second confirmation':'Confirm the erase (1 of 2)',{act:'com13-erase',id:l.id,sm:1,kind:'primary',dis:!!why,why}));
  }
  out.push(btn('Update',{act:'com13-step',id:l.id+'|'+s.k,sm:1,dis:!p.ok||s.status==='done'&&0,why:p.reason||''}));
  return `<div class="pacts">${out.join('')}</div>`;
}

/* ================= 5. Support ================= */
function com13SupportPage(){
  const rows=COM13_TICKETS.map(k=>({...k,clock:com13Clock(k)}));
  const openT=rows.filter(k=>k.st!=='resolved'),br=openT.filter(k=>k.clock.kind==='crit'&&k.clock.left!=null&&k.clock.left<0),soon=openT.filter(k=>k.clock.kind==='warn');
  const tb=dt('com13-tickets',{label:'Support tickets',exportName:'omniops-sample-support-tickets',size:10,rows,cols:[
   {k:'id',h:'Ticket',v:k=>k.id,r:k=>`<b>${esc(k.id)}</b><div class="muted sm">${esc(k.sub)}</div>`},
   {k:'t',h:'Tenant and plan',v:k=>com13TName(k.t)+', '+COM13_PLANS[com13PlanOf(k.t)].name,r:k=>`${esc(com13TName(k.t))}<div class="muted sm">${esc(COM13_PLANS[com13PlanOf(k.t)].name)}, ${esc(COM13_HOST[(com13SubOf(k.t)||{host:'pooled'}).host].short)}</div>`},
   {k:'p',h:'Priority',v:k=>COM13_PRIO[k.p][1],s:k=>k.p,r:k=>pill(COM13_PRIO[k.p][0],COM13_PRIO[k.p][1])},
   {k:'sla',h:'First-reply clock',v:k=>k.clock.label,s:k=>k.clock.left==null?1e9:k.clock.left,r:k=>pill(k.clock.kind,k.clock.label)+`<div class="muted sm">Target ${com13Fmin(k.clock.tgt)} for ${esc(COM13_PLANS[com13PlanOf(k.t)].name)}</div>`},
   {k:'st',h:'Status',v:k=>COM13_TST[k.st][1],r:k=>pill(COM13_TST[k.st][0],COM13_TST[k.st][1])},
   {k:'o',h:'Owner',v:k=>k.owner?com13Owner(k.owner):'Nobody yet'},
   {k:'act',h:'Action',v:k=>'',r:k=>com13TicketActs(k)}
  ]});
  const sla=tbl({label:'First-reply targets by plan',cols:[{h:'Plan'},{h:'Urgent'},{h:'High'},{h:'Normal'},{h:'Low'}],rows:Object.entries(COM13_SLA_H).map(([p,v])=>({cells:[`<b>${esc(COM13_PLANS[p].name)}</b>`,v.P1+' h',v.P2+' h',v.P3+' h',v.P4+' h']}))});
  return head({crumb:'Operator console · Commercial',answer:br.length?`${br.length} ${plural(br.length,'ticket is','tickets are')} past the first-reply target`:'Every open ticket is inside its first-reply target',sub:`${openT.length} open tickets, ${soon.length} due soon. The clock depends on the customer's plan and the priority.`})
   +com13Sample('Tickets are invented. Real ones will come from a help desk that is not connected yet.')
   +callout('plain','<b>Customer satisfaction is not shown.</b> No survey is connected, so there is no score, and OmniOps does not invent one.')
   +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Ticket queue</h3><p class="q">Most urgent clock first. Seeing a customer’s data needs a Support access request that the customer approves (ARC-010).</p></div></div>${tb}</section>`
   +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>First-reply targets by plan</h3><p class="q">Wall-clock hours in this sample. They are response targets, not an uptime or availability figure.</p></div><div class="acts">${btn('Export CSV',{act:'com13-csv',id:'sla',sm:1,icon:'download'})}</div></div>${sla}</section>`+com13RecentLog();
}
COM13_CSV.sla=()=>[['Plan','Urgent (h)','High (h)','Normal (h)','Low (h)'],...Object.entries(COM13_SLA_H).map(([p,v])=>[COM13_PLANS[p].name,v.P1,v.P2,v.P3,v.P4])];
function com13TicketActs(k){
  const out=[],p=com13Can('support.work'),me_=com13Who();
  const byoc=(com13SubOf(k.t)||{}).host==='byoc';
  if(k.st!=='resolved'){
    if(!k.owner)out.push(btn('Take it',{act:'com13-t-take',id:k.id,sm:1,dis:!p.ok,why:p.reason||''}));
    out.push(btn('Update',{act:'com13-t-edit',id:k.id,sm:1,dis:!p.ok,why:p.reason||''}));
    if(k.data)out.push(btn('Request support access',{act:'com13-t-access',id:k.id,sm:1,icon:'lock',dis:byoc||!p.ok,why:byoc?'This customer hosts its own data. OmniOps cannot reach it. Ask the customer to share what they choose, or to open a session themselves.':p.reason||''}));
  }
  return out.length?`<div class="pacts">${out.join('')}</div>`:'<span class="muted sm">Resolved</span>';
}

/* ================= 6. Marketing content ================= */
function com13ContentPage(){
  const sel=com13Block(S.sel['plt-com-content'])||COM13_BLOCKS[0];
  const rows=COM13_BLOCKS.map(b=>({...b}));
  const list=dt('com13-blocks',{label:'Site content blocks',exportName:'omniops-sample-site-content',size:10,rows,cols:[
   {k:'t',h:'Block',v:b=>b.title,r:b=>`<button class="rowlink" style="border:0;background:none;padding:0;text-align:left;font-weight:600;color:var(--accent);cursor:pointer" data-act="com13-b-sel" data-id="${b.id}">${esc(b.title)}</button><div class="muted sm">${esc(b.where)}</div>`},
   {k:'st',h:'State',v:b=>b.slot?'Empty slot':COM13_BST[b.state][1],r:b=>b.slot?pill('neutral','Empty slot'):pill(COM13_BST[b.state][0],COM13_BST[b.state][1])},
   {k:'pub',h:'Published version',v:b=>b.pubV?'v'+b.pubV:'None',s:b=>b.pubV},
   {k:'chk',h:'Checks',v:b=>{const m=com13Markers(b.draft).length,c=com13Claims(b.draft).length;return m?'Placeholder':c?c+' claim '+plural(c,'flag'):'Clean'},r:b=>{const m=com13Markers(b.draft).length,c=com13Claims(b.draft).length;return m?pill('crit','Placeholder'):c?pill('crit',c+' claim '+plural(c,'flag')):pill('good','Clean')}}
  ]});
  const pub=COM13_BLOCKS.filter(b=>b.state==='published').length,slots=COM13_BLOCKS.filter(b=>b.slot).length;
  return head({crumb:'Operator console · Commercial',answer:`${pub} of ${COM13_BLOCKS.length} content blocks are published, ${slots} are empty case-study slots`,sub:'The words on the public site are written and approved here. This is not the website itself, only its content, as drafts, reviewed by a second person.'})
   +com13Sample('Content is draft copy for the product owner to approve.')
   +callout('crit','<b>No fabricated proof (PRN-011).</b> No invented customers, quotes, logos, certifications, benchmarks or uptime figures. SOC 2 is planned, not achieved: never write certified or compliant. A block with a placeholder marker or a flagged claim cannot be sent for review or published.')
   +`<section class="panel" style="margin-top:22px"><div class="ph"><div><h3>Blocks</h3><p class="q">Select a block to edit it. Draft, then review, then published by a different platform administrator.</p></div></div>${list}</section>`
   +com13Editor(sel)+com13RecentLog();
}
function com13Editor(b){
  const mk=com13Markers(b.draft),cl=com13Claims(b.draft),u=com13Who();
  const pe=com13Can('content.edit'),ap=com13Can('content.approve',{by:b.by});
  const inReview=b.state==='review';
  const dirty=b.draft!==b.text;
  const submitWhy=!pe.ok?pe.reason:mk.length?'Remove the placeholder marker ('+mk.join(', ')+') first. A block with a placeholder cannot go to review.':cl.length?'Fix the flagged claims first. A block with a flagged claim cannot go to review.':b.state==='review'?'This block is already in review.':dirty?'Save the draft first.':'';
  const pubWhy=!inReview?'Send the block for review first.':!ap.ok?ap.reason:mk.length?'Remove the placeholder marker first. A block with a placeholder cannot be published.':cl.length?'Fix the flagged claims first. A block with a flagged claim cannot be published.':'';
  const issues=(mk.length?`<div class="callout crit">${ico('alert',18)}<div><b>Placeholder found:</b> ${esc(mk.join(', '))}. Publishing is refused until it is replaced.${b.slot?' This is an empty case-study slot: it needs a real customer and their written approval.':''}</div></div>`:'')
   +(cl.length?`<div class="callout crit">${ico('alert',18)}<div><b>${cl.length} claim ${plural(cl.length,'flag')}:</b><ul style="margin:6px 0 0;padding-left:18px">${cl.map(c=>`<li><b>${esc(c.word)}</b>: ${esc(c.why)}</li>`).join('')}</ul></div></div>`:'')
   +(!mk.length&&!cl.length?callout('plain','Checks are clean. A second person still has to confirm the text is true of the product today.'):'');
  const vers=b.versions.length?tbl({label:'Versions',cols:[{h:'Version'},{h:'When'},{h:'By'},{h:'Note'},{h:''}],rows:b.versions.slice().reverse().map(v=>({cells:[`<b>v${v.v}</b>${v.v===b.pubV?' '+pill('good','Published'):''}`,esc(v.at),esc(com13Owner(v.by)),esc(v.note),btn('Restore into draft',{act:'com13-b-restore',id:b.id+'|'+v.v,sm:1,dis:!pe.ok,why:pe.reason||''})]}))}):'<p class="muted sm">No versions yet. Saving the draft makes version 1.</p>';
  return `<section class="panel" style="margin-top:22px" id="com13-ed"><div class="ph"><div><h3>${esc(b.title)}</h3><p class="q">${esc(b.where)}. ${b.slot?'Empty slot.':COM13_BST[b.state][1]+(b.pubV?', published version v'+b.pubV:', nothing published yet')}${inReview?'. Sent for review by '+esc(com13Owner(b.by)):''}</p></div>${b.slot?pill('neutral','Empty slot'):pill(COM13_BST[b.state][0],COM13_BST[b.state][1])}</div>
   <div class="cols even"><div><label class="f" for="com13-text" style="margin:0 0 10px">Content<small>Plain text. Start a line with a dash for a bullet. Do not paste logos, quotes or figures you cannot show.</small><textarea id="com13-text" data-input="com13-text" data-id="${b.id}" rows="11" style="height:auto;padding:8px 10px" ${pe.ok?'':'readonly'}>${esc(b.draft)}</textarea></label>
    <div class="pacts">${btn('Save draft',{act:'com13-b-save',id:b.id,sm:1,dis:!pe.ok||!dirty,why:!pe.ok?pe.reason:'Nothing has changed since the last save.'})}${btn('Check text',{act:'com13-b-check',id:b.id,sm:1,icon:'check'})}${btn('Send for review',{act:'com13-b-review',id:b.id,sm:1,dis:!!submitWhy,why:submitWhy})}${btn('Approve and publish',{act:'com13-b-publish',id:b.id,sm:1,kind:'primary',dis:!!pubWhy,why:pubWhy})}</div>
    ${issues}</div>
   <div><h4 style="margin:0 0 8px;font-size:14px">Preview</h4><div style="border:1px solid var(--line2);border-radius:var(--r);background:var(--soft2);padding:16px" aria-label="Preview of ${esc(b.title)}" role="group"><p class="sm muted" style="margin:0 0 10px"><b>Preview only.</b> Not the public site. SAMPLE.</p><div style="background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:16px;font-size:15px">${b.draft.trim()?com13BlockHtml(b.draft):'<span class="muted">Nothing written yet.</span>'}</div></div></div></div>
   <h3 style="margin:18px 0 8px">Versions</h3>${vers}</section>`;
}

/* ================= register pages ================= */
com13Wrap('plt-com-plans',com13PlansPage);com13Wrap('plt-com-signups',com13SignupsPage);com13Wrap('plt-com-subs',com13SubsPage);
com13Wrap('plt-com-onboard',com13OnboardPage);com13Wrap('plt-com-support',com13SupportPage);com13Wrap('plt-com-content',com13ContentPage);

/* ================= actions ================= */
const com13Done=(msg,log)=>{if(log)com13Log(...log);render();toast(msg)};
const com13QOf=id=>COM13.quotes.find(q=>q.id===id);
function com13QHtml(q){
  const r=com13Price(q.plan,q.hosting,q.assets,q.seats,q.disc),h=COM13_HOST[q.hosting];
  const rows=r.lines.map(l=>`<tr><td>${esc(l[0])}</td><td style="text-align:right">${usd(l[1])}</td></tr>`).join('')+(r.disAmt?`<tr><td>Discount ${r.disc}%</td><td style="text-align:right">-${usd(r.disAmt)}</td></tr>`:'');
  const resp=COM13_RESP.map(x=>`<tr><td>${esc(x[0])}</td><td>${esc(x[1+['pooled','dedicated','byoc'].indexOf(q.hosting)])}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SAMPLE quote ${esc(q.id)}</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#14171a}table{border-collapse:collapse;width:100%;margin:10px 0 18px}td,th{border-bottom:1px solid #d8dedc;padding:7px 6px;text-align:left;vertical-align:top}.s{background:#fff2d4;color:#7a5200;padding:10px 12px;border-radius:8px;font-weight:600}</style></head><body><p class="s">SAMPLE QUOTE. Invented prices. This is not an offer and not a contract.</p><h1>Quote ${esc(q.id)} for ${esc(q.org||'a prospect')}</h1><p>${esc(COM13_PLANS[q.plan].name)} plan, ${esc(h.name)}, ${N(q.seats)} seats, ${N(q.assets)} assets, ${q.months} months.</p><table><tr><th>Line</th><th style="text-align:right">Per month</th></tr>${rows}<tr><th>Total per month</th><th style="text-align:right">${usd(r.total)}</th></tr></table><p>Over ${q.months} months: <b>${usd(r.total*q.months)}</b>. ${q.disc>COM13_DISC.threshold?'The discount was approved by a second platform administrator.':''}</p><h2>Who looks after your data with ${esc(h.name)}</h2><table><tr><th>Task</th><th>Who</th></tr>${resp}</table><p style="color:#56606a">Prepared ${esc(com13F(0))}. Tax, currency and payment terms are not set in this sample. No payment is taken.</p></body></html>`;
}
const A13={
 'com13-s-set':t=>{
  const x=com13SvcAll().find(y=>y.id===t.dataset.id),p=com13Can('signup.manage'),to=t.dataset.to;if(!x)return;if(!p.ok){toast(p.reason);return}
  const apply=why=>{const g=com13Can('signup.manage');if(!g.ok){toast(g.reason);return false}x.status=to;x.owner=x.owner||com13Who().id;if(why)x.reason=why;x.updatedAt=Date.now();com13Done((COM13_STATE[to]||['',to])[1]+': '+x.id+'.',['Set a service request to '+to,x.id,com13TName(x.tenant||'')+(why?': '+why:'')])};
  if(to==='declined'||to==='lost')return formDialog({title:(to==='lost'?'Mark lost: ':'Decline: ')+x.id,fields:[{id:'why',label:'Reason',required:true}],confirm:to==='lost'?'Mark lost':'Decline',kind:'danger',onSubmit:v=>apply(v.why)});
  apply('');
 },
 'com13-s-quote':t=>{
  const x=com13SvcAll().find(y=>y.id===t.dataset.id),p=com13Can('signup.manage');if(!x)return;if(!p.ok){toast(p.reason);return}
  x.status='quoted';x.updatedAt=Date.now();COM13.qf.org=com13TName(x.tenant||'');S.tab['plt-com-plans']='quotes';
  com13Log('Converted a service request to a quote',x.id,com13TName(x.tenant||''));go('plt-com-plans');toast('Quote builder opened for '+COM13.qf.org+'. Choose the plan and save the quote.');
 },
 'com13-csv':t=>{const f=COM13_CSV[t.dataset.id];if(f)com13Csv('omniops-sample-'+t.dataset.id,f())},
 'com13-to-quote':()=>{const c=COM13.calc;Object.assign(COM13.qf,{plan:c.plan,hosting:c.hosting,assets:c.assets,seats:c.seats,disc:c.disc});S.tab['plt-com-plans']='quotes';render();toast('Numbers copied into the quote builder.')},
 'com13-q-save':()=>{
  const p=com13Can('plan.quote');if(!p.ok){toast(p.reason);return}
  const f=COM13.qf,r=com13Price(f.plan,f.hosting,f.assets,f.seats,f.disc);
  if(!f.org.trim()){toast('Enter the prospect name first.');return}
  if(!r||r.err){toast(r?r.err:'Check the quote.');return}
  const rule=com13DiscRule(+f.disc||0);if(rule.state==='refused'){toast(rule.text);return}
  const id='Q-SAMPLE-'+String(COM13.qn++).padStart(3,'0');
  COM13.quotes.unshift({id,org:f.org.trim(),plan:f.plan,hosting:f.hosting,assets:+f.assets||0,seats:+f.seats||1,disc:+f.disc||0,months:+f.months,by:com13Who().id,state:rule.state==='needs'?'pending':'approved',at:stamp(),approver:null});
  com13Done(rule.state==='needs'?'Quote saved. The discount waits for a second platform administrator.':'Quote saved. You can download it now.',['Saved a sample quote',id,f.org.trim()+', discount '+f.disc+'%']);
 },
 'com13-q-approve':t=>{
  const q=com13QOf(t.dataset.id);if(!q)return;const p=com13Can('discount.approve',{by:q.by});if(!p.ok){toast(p.reason);return}
  dialog('Approve this discount?',()=>`<p>${esc(q.org)} would pay <b>${usd(com13Price(q.plan,q.hosting,q.assets,q.seats,q.disc).total)}</b> a month with a <b>${q.disc}%</b> discount. ${esc(com13Owner(q.by))} asked for it. You are the second platform administrator.</p>`,
   [{label:'Cancel'},{label:'Approve discount',kind:'primary',onClick:()=>{const g=com13Can('discount.approve',{by:q.by});if(!g.ok){toast(g.reason);return false}q.state='approved';q.approver=com13Who().id;com13Done('Discount approved. The quote can be downloaded.',['Approved a discount',q.id,q.disc+'% for '+q.org])}}]);
 },
 'com13-q-refuse':t=>{
  const q=com13QOf(t.dataset.id);if(!q)return;const p=com13Can('discount.approve',{by:q.by});if(!p.ok){toast(p.reason);return}
  formDialog({title:'Refuse this discount',fields:[{id:'why',label:'Reason',required:true}],confirm:'Refuse discount',kind:'danger',onSubmit:v=>{const g=com13Can('discount.approve',{by:q.by});if(!g.ok){toast(g.reason);return false}q.state='refused';com13Done('Discount refused.',['Refused a discount',q.id,v.why])}});
 },
 'com13-q-html':t=>{const q=com13QOf(t.dataset.id);if(!q||q.state!=='approved'){toast('Download opens once the discount is approved.');return}download('omniops-sample-quote-'+q.id+'.html',com13QHtml(q),'text/html');com13Log('Downloaded a sample quote',q.id,'web page');toast('Downloaded the SAMPLE quote.')},
 'com13-q-csv':t=>{const q=com13QOf(t.dataset.id);if(!q||q.state!=='approved'){toast('Download opens once the discount is approved.');return}
  const r=com13Price(q.plan,q.hosting,q.assets,q.seats,q.disc);
  download('omniops-sample-quote-'+q.id+'.csv',csv([['SAMPLE QUOTE. Invented prices. Not an offer.'],['Quote',q.id],['Prospect',q.org],['Plan',COM13_PLANS[q.plan].name],['Hosting choice',COM13_HOST[q.hosting].name],['Seats',q.seats],['Assets',q.assets],['Term months',q.months],[],['Line','Per month USD'],...r.lines,...(r.disAmt?[['Discount '+r.disc+'%',-r.disAmt]]:[]),['Total per month',r.total],['Total over term',r.total*q.months]]));
  com13Log('Downloaded a sample quote',q.id,'CSV');toast('Downloaded the SAMPLE quote.')},
 'com13-b-sel':t=>{S.sel['plt-com-content']=t.dataset.id;S._keep=1;render();const e=$('#com13-ed h3');e&&e.scrollIntoView({block:'start'})},
 'com13-b-save':t=>{
  const b=com13Block(t.dataset.id),p=com13Can('content.edit');if(!b)return;if(!p.ok){toast(p.reason);return}
  if(b.draft===b.text)return;
  b.text=b.draft;b.versions.push({v:(b.versions.length?b.versions[b.versions.length-1].v:0)+1,at:stamp(),by:com13Who().id,note:'Draft saved',text:b.text});
  if(b.state==='review'||b.state==='published')b.state='draft';
  S._keep=1;com13Done('Draft saved as version '+b.versions[b.versions.length-1].v+'.',['Saved content draft',b.title,'v'+b.versions[b.versions.length-1].v]);
 },
 'com13-b-check':t=>{
  const b=com13Block(t.dataset.id);if(!b)return;const mk=com13Markers(b.draft),cl=com13Claims(b.draft);
  dialog('Text check for '+b.title,()=>(mk.length||cl.length)?`${mk.length?`<p><b>Placeholder:</b> ${esc(mk.join(', '))}.</p>`:''}${cl.length?`<ul>${cl.map(c=>`<li><b>${esc(c.word)}</b>: ${esc(c.why)}</li>`).join('')}</ul>`:''}<p class="sm muted">The checker finds words and shapes. It cannot tell whether a sentence is true, so a second person still reads it.</p>`:`<p>No placeholder and no flagged claim found.</p><p class="sm muted">The checker finds words and shapes. It cannot tell whether a sentence is true, so a second person still reads it.</p>`,[{label:'Close',kind:'primary'}]);
 },
 'com13-b-review':t=>{
  const b=com13Block(t.dataset.id),p=com13Can('content.edit');if(!b)return;if(!p.ok){toast(p.reason);return}
  const mk=com13Markers(b.draft),cl=com13Claims(b.draft);if(mk.length){toast('Remove the placeholder marker first ('+mk.join(', ')+').');return}if(cl.length){toast('Fix the flagged claims first.');return}
  if(b.draft!==b.text){toast('Save the draft first.');return}
  b.state='review';b.by=com13Who().id;com13Done('Sent for review. A different platform administrator must publish it.',['Sent content for review',b.title,'']);
 },
 'com13-b-publish':t=>{
  const b=com13Block(t.dataset.id);if(!b)return;const p=com13Can('content.approve',{by:b.by});if(!p.ok){toast(p.reason);return}
  if(b.state!=='review'){toast('Send the block for review first.');return}
  const mk=com13Markers(b.draft),cl=com13Claims(b.draft);if(mk.length){toast('Publishing refused: placeholder marker ('+mk.join(', ')+').');return}if(cl.length){toast('Publishing refused: flagged claims.');return}
  dialog('Approve and publish '+b.title+'?',()=>`<p>You confirm that every statement is true of the running product today, and that it names no customer, quote, logo, certification, benchmark or uptime figure.</p><label class="chk"><input type="checkbox" id="com13-ack1"><span>Every statement is true of the product today.</span></label><label class="chk"><input type="checkbox" id="com13-ack2"><span>It contains no invented customer, quote, logo, certification, benchmark or uptime.</span></label><span class="err" id="com13-ackerr" role="alert"></span>`,
   [{label:'Cancel'},{label:'Publish',kind:'primary',onClick:root=>{
     const g=com13Can('content.approve',{by:b.by});if(!g.ok){toast(g.reason);return false}
     if(!$('#com13-ack1',root).checked||!$('#com13-ack2',root).checked){$('#com13-ackerr',root).textContent='Tick both boxes to publish.';return false}
     const m2=com13Markers(b.text),c2=com13Claims(b.text);if(m2.length||c2.length){toast('Publishing refused: the text no longer passes the checks.');return false}
     const v=b.versions[b.versions.length-1];b.pubV=v?v.v:1;b.state='published';
     if(v)v.note=(v.note&&v.note!=='Draft saved'?v.note+'. ':'')+'Published, approved by '+com13Owner(com13Who().id);
     com13Done('Published as version '+b.pubV+'. The public site itself is not built here.',['Published site content',b.title,'v'+b.pubV+', sent by '+com13Owner(b.by)+', approved by '+com13Owner(com13Who().id)]);
   }}]);
 },
 'com13-b-restore':t=>{
  const [id,ver]=t.dataset.id.split('|'),b=com13Block(id),p=com13Can('content.edit');if(!b)return;if(!p.ok){toast(p.reason);return}
  const v=b.versions.find(x=>String(x.v)===ver);if(!v)return;b.draft=v.text;S._keep=1;com13Done('Version '+ver+' is in the draft. Save it to make a new version.');
 },
 'com13-r-qualify':t=>{
  const r=COM13_REQ.find(x=>x.id===t.dataset.id),p=com13Can('signup.manage');if(!r)return;if(!p.ok){toast(p.reason);return}
  formDialog({title:'Qualify '+r.org,intro:`<p class="sm muted" style="margin:0 0 14px">Qualified means someone has checked who is asking, that they fit a plan, and that we can serve their hosting choice.</p>`,fields:[
   {id:'owner',label:'Owner',type:'select',val:r.owner||com13Who().id,options:com13OwnerOpts().slice(1)},
   {id:'plan',label:'Plan',type:'select',val:r.plan,options:Object.entries(COM13_PLANS).map(([k,x])=>[k,x.name])},
   {id:'host',label:'Hosting choice',type:'select',val:r.host,options:Object.entries(COM13_HOST).map(([k,x])=>[k,x.name])}],confirm:'Mark qualified',
   onSubmit:v=>{const g=com13Can('signup.manage');if(!g.ok){toast(g.reason);return false}
    if(!COM13_PLANS[v.plan].hosts.includes(v.host)){toast(COM13_HOST[v.host].name+' is not offered with '+COM13_PLANS[v.plan].name+'.');return false}
    Object.assign(r,{owner:v.owner,plan:v.plan,host:v.host,state:'qualified'});com13Done(r.org+' is qualified.',['Qualified a request',r.id,r.org+', '+COM13_PLANS[v.plan].name+', '+COM13_HOST[v.host].short])}});
 },
 'com13-r-trial':t=>{
  const r=COM13_REQ.find(x=>x.id===t.dataset.id),p=com13Can('signup.manage');if(!r)return;if(!p.ok){toast(p.reason);return}
  dialog('Start a 14-day trial for '+r.org+'?',()=>`<p>The trial runs on the Pooled hosting choice with sample data only. It ends on <b>${esc(com13F(14))}</b> unless you convert it.</p>`,
   [{label:'Cancel'},{label:'Start trial',kind:'primary',onClick:()=>{const g=com13Can('signup.manage');if(!g.ok){toast(g.reason);return false}r.state='trial';r.trialEnds=14;com13Done('Trial started for '+r.org+'.',['Started a trial',r.id,r.org])}}]);
 },
 'com13-r-decline':t=>{
  const r=COM13_REQ.find(x=>x.id===t.dataset.id),p=com13Can('signup.manage');if(!r)return;if(!p.ok){toast(p.reason);return}
  formDialog({title:'Decline '+r.org,intro:`<p class="sm muted" style="margin:0 0 14px">The reason is kept and shown in the queue, so the next person knows why.</p>`,fields:[{id:'why',label:'Reason for declining',required:'Enter a reason so nobody asks them again by mistake.'}],confirm:'Decline request',kind:'danger',
   onSubmit:v=>{const g=com13Can('signup.manage');if(!g.ok){toast(g.reason);return false}r.state='declined';r.reason=v.why;com13Done('Declined. The reason is kept.',['Declined a request',r.id,r.org+': '+v.why])}});
 },
 'com13-r-apply':t=>{
  const r=COM13_REQ.find(x=>x.id===t.dataset.id),p=com13Can('signup.manage');if(!r)return;if(!p.ok){toast(p.reason);return}
  const s=com13SubOf(r.tenant);if(!s){toast('No subscription found for this tenant.');return}
  if(!COM13_PLANS[r.plan].hosts.includes(r.host)){toast(COM13_HOST[r.host].name+' is not offered with '+COM13_PLANS[r.plan].name+'.');return}
  const was=COM13_PLANS[s.plan].name+', '+COM13_HOST[s.host].short,will=COM13_PLANS[r.plan].name+', '+COM13_HOST[r.host].short;
  const move=r.host!==s.host;
  dialog('Apply the change for '+r.org+'?',()=>`<p>From <b>${esc(was)}</b> to <b>${esc(will)}</b>. The price goes from ${usd(com13Mrr(s))} to ${usd(com13Price(r.plan,r.host,s.assets,s.seats,s.disc).total)} a month.</p>${move?`<p class="sm muted">A hosting move is an exported-and-imported move that keeps ledgers, approvals and audit unchanged (ARC-018). It is scheduled with the customer, not done by this button. Who looks after the data changes with the choice, so the customer must have read the shared-responsibility table.</p>`:''}`,
   [{label:'Cancel'},{label:'Apply the change',kind:'primary',onClick:()=>{const g=com13Can('signup.manage');if(!g.ok){toast(g.reason);return false}
     s.plan=r.plan;s.host=r.host;r.state='converted';com13Done('Subscription changed for '+r.org+'.',['Applied a plan or hosting change',r.id,r.org+': '+was+' to '+will])}}]);
 },
 'com13-r-convert':t=>{
  const r=COM13_REQ.find(x=>x.id===t.dataset.id),p=com13Can('signup.manage');if(!r)return;if(!p.ok){toast(p.reason);return}
  if(typeof com13OpenCreateTenant==='function'&&com13OpenCreateTenant(r))return;
  toast('Create tenant did not open.');
 },
 'com13-sub':t=>{drawer('Subscription',()=>com13SubDrawer(t.dataset.id))},
 'com13-cl-new':()=>{
  const p=com13Can('checklist.edit');if(!p.ok){toast(p.reason);return}
  formDialog({title:'Start a checklist',fields:[{id:'t',label:'Customer',type:'select',options:com13Tenants().map(x=>[x.id,x.name])},{id:'k',label:'Which checklist',type:'select',options:[['onboarding','Onboarding'],['offboarding','Offboarding']]}],confirm:'Start checklist',
   onSubmit:v=>{const g=com13Can('checklist.edit');if(!g.ok){toast(g.reason);return false}
    if(COM13_LISTS.some(l=>l.t===v.t&&l.kind===v.k&&com13Prog(l).d<com13Prog(l).n)){toast('That customer already has an open '+v.k+' checklist.');return false}
    const s=com13SubOf(v.t),host=s?s.host:'pooled',me_=com13Who().id,offs=[0,2,4,10,12,42,43,44];
    const steps=(v.k==='onboarding'?COM13_ONB:COM13_OFF(host)).map((x,i)=>com13Step(x[0],me_,v.k==='onboarding'?[0,0,1,14,21,28,35,42][i]:offs[i],'todo'));
    COM13_LISTS.unshift({id:'C-'+(v.k==='onboarding'?'ONB':'OFF')+'-'+(COM13_LISTS.length+1),t:v.t,kind:v.k,host,steps});S.tab['plt-com-onboard']=v.k;
    com13Done('Checklist started.',['Started a '+v.k+' checklist',com13TName(v.t),''])}});
 },
 'com13-step':t=>{
  const [lid,k]=t.dataset.id.split('|'),l=COM13_LISTS.find(x=>x.id===lid);if(!l)return;const s=l.steps.find(x=>x.k===k),p=com13Can('checklist.edit');if(!s)return;if(!p.ok){toast(p.reason);return}
  const lab=com13Labels(l).find(x=>x[0]===k);
  formDialog({title:lab[1],intro:`<p class="sm muted" style="margin:0 0 14px">${esc(lab[2])}</p>`,fields:[
   {id:'st',label:'Status',type:'select',val:s.status,options:Object.entries(COM13_STEP_ST).map(([a,b])=>[a,b[1]])},
   {id:'owner',label:'Owner',type:'select',val:s.owner,options:[['customer','Customer'],...PLATFORM_USERS.map(u=>[u.id,u.name])]},
   {id:'note',label:'Note',type:'text',val:s.note}],confirm:'Save step',
   onSubmit:v=>{const g=com13Can('checklist.edit');if(!g.ok){toast(g.reason);return false}
    if(k==='erase'&&v.st==='done'&&s.confirms.length<2){toast('The erase is done only when two different platform administrators confirm it. Use the confirm button.');return false}
    if(l.kind==='offboarding'&&k==='erase'&&v.st==='doing'&&l.steps.filter(x=>['export','access'].includes(x.k)&&x.status!=='done').length){toast('Finish the export and the access removal first.');return false}
    if(k==='closed'&&v.st==='done'&&l.steps.some(x=>x.k!=='closed'&&x.status!=='done')){toast('Close only when every other step is done.');return false}
    s.status=v.st;s.owner=v.owner;s.note=v.note;com13Done('Step saved.',['Changed a '+l.kind+' step',com13TName(l.t)+': '+lab[1],COM13_STEP_ST[v.st][1]])}});
 },
 'com13-erase':t=>{
  const l=COM13_LISTS.find(x=>x.id===t.dataset.id);if(!l)return;const s=l.steps.find(x=>x.k==='erase');
  const c=com13Can('erase.confirm',{done:s.confirms});if(!c.ok){toast(c.reason);return}
  const pre=l.steps.filter(x=>['export','access'].includes(x.k)&&x.status!=='done');if(pre.length){toast('Finish the export and the access removal first.');return}
  const byoc=l.host==='byoc',first=s.confirms.length===0;
  dialog(first?'Confirm the erase (1 of 2)':'Give the second confirmation (2 of 2)',()=>`<p>${byoc?'Remove the licence and the control-plane records for':'Destroy the tenant key, so stored data cannot be read, for'} <b>${esc(com13TName(l.t))}</b>. ${byoc?'The customer keeps or deletes its own data. OmniOps cannot see it.':'This cannot be undone. The audit hash and a deletion record stay in platform audit.'}</p><p class="sm muted">${first?'A different platform administrator must give the second confirmation before anything happens.':'The first confirmation came from '+esc(com13Owner(s.confirms[0]))+'.'}</p>`,
   [{label:'Cancel'},{label:first?'Confirm (1 of 2)':'Confirm and complete',kind:'danger',onClick:()=>{
     const g=com13Can('erase.confirm',{done:s.confirms});if(!g.ok){toast(g.reason);return false}
     s.confirms.push(com13Who().id);
     if(s.confirms.length>=2){s.status='done';s.note=(byoc?'Control-plane records removed':'Tenant key destroyed')+'; confirmed by '+s.confirms.map(com13Owner).join(' and ');com13Done('Second confirmation given. The erase step is done.',['Completed an erase',com13TName(l.t),s.note])}
     else{s.status='doing';com13Done('First confirmation recorded. A different platform administrator must give the second.',['First erase confirmation',com13TName(l.t),''])}
   }}]);
 },
 'com13-t-take':t=>{const k=COM13_TICKETS.find(x=>x.id===t.dataset.id),p=com13Can('support.work');if(!k)return;if(!p.ok){toast(p.reason);return}k.owner=com13Who().id;com13Done('You own '+k.id+'.',['Took a ticket',k.id,''])},
 'com13-t-edit':t=>{
  const k=COM13_TICKETS.find(x=>x.id===t.dataset.id),p=com13Can('support.work');if(!k)return;if(!p.ok){toast(p.reason);return}
  formDialog({title:'Update '+k.id,intro:`<p class="sm muted" style="margin:0 0 14px">${esc(k.sub)}. Do not paste a customer's data into a note.</p>`,fields:[
   {id:'st',label:'Status',type:'select',val:k.st,options:Object.entries(COM13_TST).map(([a,b])=>[a,b[1]])},
   {id:'owner',label:'Owner',type:'select',val:k.owner||'',options:com13OwnerOpts()},
   {id:'reply',label:'First reply sent?',type:'select',val:k.fr==null?'no':'yes',options:[['no','Not yet'],['yes','Yes, the customer has had a first reply']]}],confirm:'Save',
   onSubmit:v=>{const g=com13Can('support.work');if(!g.ok){toast(g.reason);return false}
    k.st=v.st;k.owner=v.owner||null;if(v.reply==='yes'&&k.fr==null)k.fr=k.open;if(v.reply==='no'&&v.st==='resolved'){toast('Send a first reply before resolving the ticket.');return false}
    com13Done('Ticket updated.',['Updated a ticket',k.id,COM13_TST[v.st][1]])}});
 },
 'com13-t-access':t=>{
  const k=COM13_TICKETS.find(x=>x.id===t.dataset.id);if(!k)return;
  if((com13SubOf(k.t)||{}).host==='byoc'){toast('This customer hosts its own data. OmniOps cannot reach it.');return}
  if(typeof com13OpenSupportAccess==='function'&&com13OpenSupportAccess(k))return;
  dialog('Request support access for '+k.id,()=>`<p>A Support access request goes to <b>${esc(com13TName(k.t))}</b>'s administrators. It is time-boxed, scoped, and nothing is visible until they approve it (ARC-010).</p><p class="sm muted">The Support access screen of the console is where requests are made and tracked. Reason recorded: ticket ${esc(k.id)}.</p>`,
   [{label:'Cancel'},{label:'Open Support access',kind:'primary',onClick:()=>{com13Log('Asked for support access',k.id,com13TName(k.t));toast('The Support access screen is not connected to this ticket yet.')}}]);
 }
};

/* inputs on these screens (calculator, quote builder, content editor). app.js ignores unknown input keys, so these listeners own them. */
document.addEventListener('change',e=>{
  const t=e.target,k=t.dataset&&t.dataset.input;if(!k||k.indexOf('com13-')!==0)return;
  const key=t.dataset.id,num=v=>Math.max(0,Math.round(Number(String(v).replace(/[^0-9.]/g,''))||0));
  if(k==='com13-calc'){COM13.calc[key]=(key==='plan'||key==='hosting')?t.value:num(t.value);
    if(key==='plan'){const p=COM13_PLANS[t.value];if(!p.hosts.includes(COM13.calc.hosting))COM13.calc.hosting='pooled';COM13.calc.assets=p.assetsInc;COM13.calc.seats=p.seatsInc}}
  else if(k==='com13-qf'){COM13.qf[key]=(key==='org'||key==='plan'||key==='hosting')?t.value:num(t.value);
    if(key==='plan'){const p=COM13_PLANS[t.value];if(!p.hosts.includes(COM13.qf.hosting))COM13.qf.hosting='pooled';COM13.qf.assets=p.assetsInc;COM13.qf.seats=p.seatsInc}}
  else if(k==='com13-text'){const b=com13Block(key);if(b)b.draft=t.value}
  else return;
  S._keep=1;render();
});
document.addEventListener('input',e=>{
  const t=e.target;if(t.dataset&&t.dataset.input==='com13-text'){const b=com13Block(t.dataset.id);if(b)b.draft=t.value}
});
