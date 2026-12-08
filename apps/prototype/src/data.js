'use strict';
/* All data in this file is illustrative SAMPLE data. */
const ESTATE={total:18426,healthy:16982,review:1024,unknown:420,ownerPct:94.6,freshPct:91.2};
const BUS=['Platform','Data','Payments','Analytics','ML','Identity','Engineering','Infrastructure'];
const SPEND={Platform:842000,Data:618000,Payments:512000,Analytics:284000,ML:236000,Identity:148000,Engineering:132000,Infrastructure:68000};
const BUDGET={Platform:870000,Data:600000,Payments:550000,Analytics:300000,ML:255000,Identity:155000,Engineering:140000,Infrastructure:70000};
const BASIS={actual:1,amortized:.97,blended:.94,list:1.31};
const SPEND_TOTAL=Object.values(SPEND).reduce((a,b)=>a+b,0);
const BUDGET_TOTAL=Object.values(BUDGET).reduce((a,b)=>a+b,0);
const REALIZED={monthly:18400,source:'Cloud billing export, Oct–Nov 2026 (imported)',window:'Two billing cycles after decommissioning'};

const USERS=[
 {id:'aisha',name:'Aisha Khan',role:'L1',title:'Service owner, Checkout',roles:[]},
 {id:'ben',name:'Ben Ortiz',role:'L2',title:'SRE, Payments',roles:['mcp-dashboard-admin']},
 {id:'chen',name:'Chen Wu',role:'L3',title:'Platform engineer',repo:true,roles:['data-import-admin']},
 {id:'dara',name:'Dara Mensah',role:'L4',title:'Engineering manager',repo:true,deploy:true,agentAdmin:true,roles:['tenant-admin']},
 {id:'elena',name:'Elena Rossi',role:'L5',title:'Head of governance',agentAdmin:true,roles:['tenant-super-admin']},
 {id:'farid',name:'Farid Haddad',role:'L5',title:'Technology risk',deploy:true,roles:['tenant-admin','auditor']}
];
const U=id=>USERS.find(u=>u.id===id)||{id,name:id,role:''};
const uname=id=>{const u=U(id);return u.role?`${u.name} (${u.role})`:u.name};
const RANK={L1:1,L2:2,L3:3,L4:4,L5:5};
/* Named roles (ROL-012, ROL-013): a person has one level and any number of these. A role never raises the level. */
const ROLE_INFO={
 'tenant-super-admin':['Tenant super administrator','Exactly one per tenant. Gives and removes administrator roles and can hand the role to someone else.'],
 'tenant-admin':['Tenant administrator','Changes tenant settings such as email delivery. Gives the working roles. Includes MCP and data import administration.'],
 'mcp-dashboard-admin':['MCP administrator','Reviews, blocks and deprecates MCP servers.'],
 'data-import-admin':['Data import administrator','Submits bulk uploads from Excel or CSV.'],
 'agent-admin':['Agent operations administrator','Pauses, resumes and reruns agents and collectors.'],
 'auditor':['Auditor','Reads audit and decision history. Cannot change anything.'],
 'repo-reviewer':['Repository reviewer','Approves pull requests under the repository rule.'],
 'deploy-approver':['Deployment approver','Approves deployments under the CI/CD rule.']
};
const ROLE_IMPLIES={'tenant-super-admin':['tenant-admin'],'tenant-admin':['mcp-dashboard-admin','data-import-admin']};
function rolesOf(u){const all=new Set(u.roles||[]);for(let i=0;i<2;i++)[...all].forEach(r=>(ROLE_IMPLIES[r]||[]).forEach(x=>all.add(x)));return all}
const hasR=(u,r)=>rolesOf(u).has(r);
/* OmniOps operators (DEC-39). A separate list on purpose: platform roles are never granted by a tenant and never appear among tenant users.
   Exactly one platform-super-admin; any number of platform-admin; platform-support is read-mostly. All invented SAMPLE people. */
const PLATFORM_USERS=[
 {id:'priya',name:'Priya Nair',role:'platform-super-admin',title:'Head of platform operations'},
 {id:'marcus',name:'Marcus Bell',role:'platform-admin',title:'Platform engineer'},
 {id:'jo',name:'Joanna Wei',role:'platform-admin',title:'Site reliability, platform'},
 {id:'sam',name:'Sam Okoro',role:'platform-support',title:'Support engineer'},
 {id:'lena',name:'Lena Fischer',role:'platform-support',title:'Support engineer'}
];

const SOURCES=[
 {id:'aws',name:'AWS Organization',cat:'Cloud',last:'2 min ago',next:'in 58 min',obs:'2 min ago',cov:96,status:'ok',note:'',quota:41},
 {id:'azure',name:'Azure subscriptions',cat:'Cloud',last:'6 min ago',next:'in 54 min',obs:'6 min ago',cov:92,status:'ok',note:'',quota:33},
 {id:'gcp',name:'Google Cloud projects',cat:'Cloud',last:'9 min ago',next:'in 51 min',obs:'9 min ago',cov:90,status:'ok',note:'',quota:28},
 {id:'k8s',name:'Kubernetes (12 clusters)',cat:'Containers',last:'3 min ago',next:'in 57 min',obs:'3 min ago',cov:97,status:'ok',note:'',quota:22},
 {id:'github',name:'GitHub Enterprise',cat:'Source control',last:'52 min ago',next:'overdue by 37 min',obs:'52 min ago',cov:88,status:'lag',note:'Collection is behind schedule. The API secondary rate limit was reached; OmniOps is retrying with backoff. Repository findings may be out of date.',quota:96},
 {id:'datadog',name:'Datadog',cat:'Observability',last:'4 min ago',next:'in 11 min',obs:'4 min ago',cov:93,status:'ok',note:'',quota:54},
 {id:'prom',name:'Prometheus',cat:'Observability',last:'1 min ago',next:'in 4 min',obs:'1 min ago',cov:95,status:'ok',note:'',quota:18},
 {id:'kafka',name:'Kafka (orders, payments)',cat:'Messaging',last:'7 min ago',next:'in 8 min',obs:'7 min ago',cov:71,status:'partial',note:'Consumer-group metrics are unavailable for 2 of 5 clusters. Those values are shown as unknown, not zero.',quota:37},
 {id:'pagerduty',name:'PagerDuty',cat:'Incident',last:'1 min ago',next:'in 4 min',obs:'1 min ago',cov:99,status:'ok',note:'',quota:12},
 {id:'jira',name:'Jira',cat:'Ticketing',last:'11 min ago',next:'in 4 min',obs:'11 min ago',cov:94,status:'ok',note:'',quota:25},
 {id:'ci',name:'Jenkins CI/CD',cat:'CI/CD',last:'8 min ago',next:'in 7 min',obs:'8 min ago',cov:90,status:'ok',note:'',quota:31},
 {id:'billing',name:'Cloud billing exports',cat:'Finance',last:'Dec 2, 23:10',next:'in 9 h',obs:'Billing through Dec 2',cov:98,status:'ok',note:'',quota:8},
 {id:'dbs',name:'Database inventory (RDS, Cloud SQL)',cat:'Databases',last:'12 min ago',next:'in 48 min',obs:'12 min ago',cov:92,status:'ok',note:'',quota:20},
 {id:'logs',name:'Splunk logs',cat:'Observability',last:'3 h ago',next:'paused',obs:'3 h ago',cov:0,status:'error',note:'The access token expired 3 hours ago, so collection is paused. Evidence from logs is unknown until an administrator renews it.',quota:0}
];
const CATALOG=[
 ['Amazon Web Services','Cloud'],['Microsoft Azure','Cloud'],['Google Cloud','Cloud'],['Oracle Cloud','Cloud'],['Kubernetes','Containers'],['Datadog','Observability'],['Prometheus','Observability'],['Dynatrace','Observability'],['New Relic','Observability'],['GitHub','Source control'],['GitLab','Source control'],['PagerDuty','Incident'],['ServiceNow','Ticketing'],['Jira','Ticketing'],['Jenkins','CI/CD'],['Argo CD','CI/CD'],['Apache Kafka','Messaging'],['Snowflake','Data']
];
const PERMS={
 'Cloud':[['Read resource inventory','Lists accounts, regions, resources and tags so assets can be discovered.'],['Read cost and usage reports','Needed to attribute cost to assets. No billing write access is requested.'],['Read audit event stream','Detects new, changed and removed resources between scans.']],
 'Observability':[['Read metrics and traces','Shows whether an asset is still receiving traffic.'],['Read monitors and incidents','Links incidents to affected services.']],
 'Source control':[['Read repositories and pull requests','Lets reviews inspect code and configuration you authorize.'],['Create branches and pull requests','Only used after a person approves the exact change set. Never merges.']],
 'default':[['Read resources','Lists the objects this system manages.'],['Read health status','Shows whether the connection is working.']]
};

/* ---------- stale governance cases ---------- */
const COVTYPES=['Usage','Ownership','Dependencies','Schedule','Backup / DR','Logs'];
function mkCase(o){return Object.assign({env:'Production',state:'CANDIDATE',history:[],owner:o.bu+' team'},o)}
const STALE=[
 mkCase({id:'legacy-reporting-job',name:'legacy-reporting-job',type:'Scheduled job',bu:'Analytics',cost:3210,state:'PENDING_L5_APPROVAL',cov:'PARTIAL',conf:82,initiator:'dara',expiresH:5,
  reason:'No invocations in 41 days and the owning team has been reorganized.',
  coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'PARTIAL',['Backup / DR']:'COMPLETE',Logs:'UNKNOWN'},
  ev:[['Usage','supports','Last successful run was 41 days ago. No runs since.','Airflow scheduler','41 days ago'],
      ['Schedule','contradicts','A quarterly pattern was found: runs on Mar 15, Jun 15 and Sep 15. The next run would be Dec 15, 12 days from now. Confidence was reduced from 91% to 82%.','Airflow run history','Sep 15'],
      ['Ownership','supports','Owner group "analytics-bi-legacy" was dissolved in October.','Directory sync','Oct 18'],
      ['Logs','unknown','Log evidence is unknown because the Splunk connection is paused.','Splunk','3 h ago']],
  history:[['Dec 2, 16:20','Dara Mensah (L4)','Started stale request','No invocations in 41 days and the owning team has been reorganized.']]}),
 mkCase({id:'sandbox-gpu-pool',name:'sandbox-gpu-pool',type:'GPU node pool',bu:'ML',cost:11900,state:'PENDING_L5_APPROVAL',cov:'COMPLETE',conf:94,initiator:'elena',expiresH:70,
  reason:'No scheduled jobs for 63 days; GPU utilization under 1%.',
  coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','GPU utilization under 1% for 63 days.','Prometheus','1 min ago'],['Dependencies','supports','No workloads reference this pool.','Kubernetes','3 min ago'],['Ownership','supports','Owner confirmed it can be retired.','Ticket ML-2291','Nov 28']],
  history:[['Dec 1, 10:05','Elena Rossi (L5)','Started stale request','No scheduled jobs for 63 days; GPU utilization under 1%.']]}),
 mkCase({id:'etl-staging-02',name:'etl-staging-02',type:'Kubernetes namespace',bu:'Data',cost:2750,state:'PENDING_L5_APPROVAL',cov:'COMPLETE',conf:88,initiator:'chen',expiresH:44,
  reason:'Staging pipeline replaced by etl-staging-03; no traffic in 35 days.',
  coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','No inbound traffic for 35 days.','Datadog','4 min ago'],['Dependencies','supports','Replaced by etl-staging-03 in the deploy manifest.','Git history','Oct 29'],['Schedule','supports','No cron entries reference it.','Kubernetes','3 min ago']],
  history:[['Dec 2, 09:40','Chen Wu (L3)','Started stale request','Staging pipeline replaced by etl-staging-03; no traffic in 35 days.']]}),
 mkCase({id:'old-test-runner',name:'old-test-runner',type:'VM group',bu:'Engineering',cost:1840,state:'APPROVED_STALE',cov:'COMPLETE',conf:91,initiator:'dara',expiresH:0,
  reason:'Replaced by the shared CI runners.',coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','No jobs scheduled in 52 days.','Jenkins','8 min ago'],['Dependencies','supports','No pipelines target this runner group.','Jenkins','8 min ago']],
  history:[['Nov 24, 11:12','Dara Mensah (L4)','Started stale request','Replaced by the shared CI runners.'],['Nov 25, 09:30','Farid Haddad (L5)','Approved','Evidence snapshot v3 reviewed. Coverage complete.']]}),
 mkCase({id:'reporting-db-replica-3',name:'reporting-db-replica-3',type:'Database replica',bu:'Analytics',cost:4980,state:'APPROVED_STALE',cov:'COMPLETE',conf:90,initiator:'chen',expiresH:0,
  reason:'No read queries in 47 days after dashboard migration.',coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','No read queries in 47 days.','RDS Performance Insights','12 min ago'],['Backup / DR','supports','Not part of any DR plan.','DR registry','Nov 20']],
  history:[['Nov 18, 15:02','Chen Wu (L3)','Started stale request','No read queries in 47 days after dashboard migration.'],['Nov 20, 10:44','Elena Rossi (L5)','Approved','Not part of any DR plan.']]}),
 mkCase({id:'dev-cluster-eu-old',name:'dev-cluster-eu-old',type:'Kubernetes cluster',bu:'Platform',env:'Development',cost:14300,state:'APPROVED_STALE',cov:'COMPLETE',conf:93,initiator:'dara',expiresH:0,
  reason:'Cluster superseded by dev-cluster-eu-2; no deployments in 70 days.',coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','No deployments in 70 days.','Argo CD','8 min ago'],['Dependencies','supports','No services scheduled here.','Kubernetes','3 min ago']],
  history:[['Nov 12, 13:00','Dara Mensah (L4)','Started stale request','Cluster superseded by dev-cluster-eu-2.'],['Nov 13, 09:10','Farid Haddad (L5)','Approved','Evidence snapshot v2 reviewed.']]}),
 mkCase({id:'analytics-sandbox-7',name:'analytics-sandbox-7',type:'Data warehouse',bu:'Analytics',env:'Development',cost:7640,state:'APPROVED_STALE',cov:'COMPLETE',conf:89,initiator:'elena',expiresH:0,
  reason:'No queries in 58 days; project closed.',coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','No queries in 58 days.','Warehouse audit log','12 min ago'],['Ownership','supports','Project closed per ticket ANL-884.','Jira','Oct 05']],
  history:[['Nov 08, 10:20','Elena Rossi (L5)','Started stale request','No queries in 58 days; project closed.'],['Nov 09, 14:35','Farid Haddad (L5)','Approved','Different L5 approver, as required.']]}),
 mkCase({id:'archive-worker',name:'archive-worker',type:'Worker service',bu:'Data',cost:960,state:'CANDIDATE',cov:'UNKNOWN',conf:68,
  reason:'',coverage:{Usage:'PARTIAL',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'UNKNOWN',['Backup / DR']:'COMPLETE',Logs:'UNKNOWN'},
  ev:[['Usage','unknown','Metrics show low traffic, but logs would confirm batch activity and they are unavailable.','Datadog','4 min ago'],['Schedule','unknown','Job schedule could not be read.','Scheduler','—'],['Ownership','supports','Owner team no longer exists.','Directory sync','Oct 30']],
  history:[['Dec 1, 06:00','Stale Evidence Assessment v1.5.2','Recommended as candidate','Confidence 68% with incomplete coverage.']]}),
 mkCase({id:'qa-load-generator',name:'qa-load-generator',type:'VM group',bu:'Engineering',env:'Test',cost:1320,state:'CANDIDATE',cov:'PARTIAL',conf:74,
  coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'PARTIAL',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','No load tests run in 39 days.','Jenkins','8 min ago'],['Schedule','unknown','Seasonal release-week tests may not appear in 39 days.','Calendar','—']],
  history:[['Dec 1, 06:00','Stale Evidence Assessment v1.5.2','Recommended as candidate','Confidence 74%.']]}),
 mkCase({id:'vpn-gateway-legacy',name:'vpn-gateway-legacy',type:'Network gateway',bu:'Infrastructure',cost:2210,state:'CANDIDATE',cov:'COMPLETE',conf:79,
  coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Usage','supports','2 active tunnels in 30 days, both from one retired office.','Flow logs','1 h ago'],['Dependencies','contradicts','A standby route references this gateway for failover.','Network config','Nov 30']],
  history:[['Dec 1, 06:00','Stale Evidence Assessment v1.5.2','Recommended as candidate','Confidence 79%.']]}),
 mkCase({id:'ml-notebook-shared',name:'ml-notebook-shared',type:'Notebook server',bu:'ML',cost:1760,state:'CANDIDATE',cov:'UNKNOWN',conf:61,
  coverage:{Usage:'PARTIAL',Ownership:'PARTIAL',Dependencies:'COMPLETE',Schedule:'UNKNOWN',['Backup / DR']:'COMPLETE',Logs:'UNKNOWN'},
  ev:[['Usage','unknown','Login events are not collected for this server.','—','—'],['Ownership','unknown','Owner field is blank.','Tags','—']],
  history:[['Dec 1, 06:00','Stale Evidence Assessment v1.5.2','Recommended as candidate','Confidence 61% with incomplete coverage.']]}),
 mkCase({id:'dr-replica-west',name:'dr-replica-west',type:'Database replica',bu:'Infrastructure',cost:6420,state:'PROTECTED_NOT_STALE',cov:'COMPLETE',conf:97,
  coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Backup / DR','contradicts','Listed as the standby for customer-db-primary in the DR plan.','DR registry','Nov 20']],
  protect:'Disaster-recovery standby. Low traffic is expected.',
  history:[['Nov 22, 14:03','Chen Wu (L3)','Marked Not stale / Protect','Disaster-recovery standby. Low traffic is expected.']]}),
 mkCase({id:'compliance-archive-db',name:'compliance-archive-db',type:'Database',bu:'Infrastructure',cost:8900,state:'PROTECTED_NOT_STALE',cov:'COMPLETE',conf:96,
  coverage:{Usage:'COMPLETE',Ownership:'COMPLETE',Dependencies:'COMPLETE',Schedule:'COMPLETE',['Backup / DR']:'COMPLETE',Logs:'COMPLETE'},
  ev:[['Ownership','contradicts','Legal retention hold applies until 2029.','Records register','Oct 02']],
  protect:'Legal retention hold until 2029.',
  history:[['Oct 02, 09:15','Dara Mensah (L4)','Marked Not stale / Protect','Legal retention hold until 2029.']]})
];
STALE.forEach(c=>{if(c.state==='APPROVED_STALE'){c.savings={monthly:c.cost,period:'Monthly run-rate',rate:'Cloud billing export, amortized, Nov 2026',currency:'USD',assumptions:'Full resource cost avoided. Attached storage kept 30 days.',conf:c.conf>=90?'High':'Medium'}}});
const STATE_LABEL={UNASSESSED:'Not assessed',CANDIDATE:'Candidate',PENDING_L5_APPROVAL:'Waiting for L5',APPROVED_STALE:'Approved stale',PROTECTED_NOT_STALE:'Protected'};
const STATE_KIND={UNASSESSED:'neutral',CANDIDATE:'info',PENDING_L5_APPROVAL:'warn',APPROVED_STALE:'good',PROTECTED_NOT_STALE:'neutral'};
const COV_KIND={COMPLETE:'good',PARTIAL:'warn',UNKNOWN:'unk'};
const COV_LABEL={COMPLETE:'Complete',PARTIAL:'Partial',UNKNOWN:'Unknown'};

/* ---------- AI engineering review ---------- */
const GATES=[
 ['Issue identified','AI explains the issue with evidence.'],
 ['Recommendation ready','A structured recommendation with tests and impact.'],
 ['PR creation approved','A person approves the exact change set. Nothing is created before this.'],
 ['Code-only PR created','AI opens a pull request with tests. Code only.'],
 ['Reviewed and merged','Your reviewers and repository rules decide. OmniOps cannot merge.'],
 ['Deployment approved','A separate human approval, never inferred from the earlier ones.'],
 ['Deployed by your CI/CD','Your pipeline deploys. OmniOps only records it.'],
 ['Verified in production','OmniOps observes health afterwards and reports the outcome.']
];
const RECS=[
 {id:'r1',title:'Kafka retention has drifted from the standard in orders-kafka',domain:'Kafka',sev:'High',asset:'orders-kafka-prod',repo:'acme/platform-iac',stage:2,conf:92,owner:'Platform',pr:'PR-0184',
  why:'Retention on 3 topics is 24 h; the platform standard is 72 h. A consumer outage over a weekend would lose messages.',impact:'Prevents message loss during consumer outages up to 72 h.',change:'Set retention.ms to 259200000 on three topics in kafka/orders.tf and kafka/payments.tf.',tests:'Terraform plan shows 3 in-place changes. 14 policy checks pass.',expires:'in 12 days'},
 {id:'r2',title:'Pin a vulnerable dependency in checkout-web',domain:'Code',sev:'High',asset:'checkout-web',repo:'acme/checkout-web',stage:2,conf:88,owner:'Checkout',pr:'PR-0185',
  why:'lodash 4.17.15 has a known prototype-pollution issue reachable from the cart merge function.',impact:'Closes a reachable vulnerability in the customer checkout path.',change:'Upgrade lodash to 4.17.21 and refresh the lockfile.',tests:'Unit tests 312 pass; no API changes.',expires:'in 2 days'},
 {id:'r3',title:'N+1 query in OrderRepository.listByCustomer',domain:'Database',sev:'Medium',asset:'orders-api',repo:'acme/orders-api',stage:2,conf:81,owner:'Orders',
  why:'Each order triggers a separate line-item query. p95 grows with order count.',impact:'Estimated 40% lower p95 on the order history endpoint.',change:'Replace per-order lookups with one joined query and add an index on line_items(order_id).',tests:'Integration test with 5,000 orders; query count drops from 5,001 to 2.',expires:'in 21 days'},
 {id:'r4',title:'Storage bucket reports-archive allows public read',domain:'Cloud',sev:'High',asset:'reports-archive',repo:'',stage:2,conf:96,owner:'Security',advisory:true,
  why:'The bucket policy grants public read. Objects include internal finance exports.',impact:'Removes public exposure of internal data.',change:'Advisory: remove the public-read statement in the console or your IaC. OmniOps cannot change live configuration.',tests:'Not applicable. Verify access logs after the change.',expires:'in 3 days'},
 {id:'r5',title:'Set CPU limits in the payments-api manifest',domain:'Kubernetes',sev:'Medium',asset:'payments-api',repo:'acme/payments-api',stage:5,conf:90,owner:'Payments',dep:'DEP-0031',
  why:'Pods have no CPU limit and caused noisy-neighbour throttling on shared nodes twice this month.',impact:'More predictable latency on shared nodes.',change:'Add requests and limits to deploy/payments-api.yaml.',tests:'Load test: p95 stable at 2× traffic.',expires:'in 9 days'},
 {id:'r6',title:'Cap retries in notification-worker',domain:'Code',sev:'Medium',asset:'notification-worker',repo:'acme/notification-worker',stage:8,conf:87,owner:'Platform',
  why:'Unbounded retries amplified a provider outage into a retry storm.',impact:'Bounded load during provider outages.',change:'Cap retries at 5 with jittered backoff.',tests:'Chaos test passed.',expires:'closed'},
 {id:'r7',title:'Narrow the IAM role used by ci-runner',domain:'Security',sev:'High',asset:'ci-runner',repo:'acme/platform-iac',stage:4,conf:85,owner:'Platform',
  why:'The role allows s3:* on all buckets; builds need two.',impact:'Limits blast radius of a compromised build.',change:'Restrict to the two required buckets and actions.',tests:'Pipeline dry run succeeds.',expires:'in 6 days'},
 {id:'r8',title:'Add pagination to GET /v1/catalog',domain:'API',sev:'Low',asset:'catalog-api',repo:'acme/catalog-api',stage:7,conf:78,owner:'Catalog',
  why:'The endpoint returns the whole catalog; responses reach 9 MB.',impact:'Smaller responses and faster client rendering.',change:'Add limit and cursor parameters with a default page size of 100.',tests:'Contract tests updated and passing.',expires:'closed'}
];

/* ---------- approvals (non-stale) ---------- */
const NOW0=Date.now();
const APPROVALS=[
 {id:'PR-0184',kind:'pr',title:'Create code PR: Kafka retention standard',rec:'r1',requestedBy:'ben',repo:'acme/platform-iac',branch:'fix/kafka-retention-drift',files:['kafka/orders.tf','kafka/payments.tf'],diff:'+14 −6',tests:'14 of 14 policy checks pass',evidence:'v7',expiresAt:NOW0+18*36e5,need:'repo',policy:'Repository-authorized reviewer. Matches the CODEOWNERS rule for platform-iac.',state:'PENDING'},
 {id:'PR-0185',kind:'pr',title:'Create code PR: Pin lodash in checkout-web',rec:'r2',requestedBy:'aisha',repo:'acme/checkout-web',branch:'fix/pin-lodash',files:['package.json','package-lock.json'],diff:'+3 −3',tests:'312 of 312 unit tests pass',evidence:'v4',expiresAt:NOW0+2*36e5,need:'repo',policy:'Repository-authorized reviewer. Matches the CODEOWNERS rule for checkout-web.',state:'PENDING'},
 {id:'DEP-0031',kind:'dep',title:'Record deployment approval: payments-api 2026.12.2',rec:'r5',requestedBy:'dara',repo:'acme/payments-api',branch:'release/2026.12.2',files:['deploy/payments-api.yaml'],diff:'+9 −0',tests:'Load test passed at 2× traffic',evidence:'v2',expiresAt:NOW0+5*36e5,need:'deploy',policy:'Deployment approver, taken from CI/CD environment rule "prod".',state:'PENDING'}
];

/* ---------- agents ---------- */
const AGENTS=[
 {id:'discovery',name:'Discovery & Inventory',v:'3.1.0',owner:'Platform engineering',status:'active',purpose:'Finds resources across connected sources and records identifiers, owners, tags, environments and coverage. Read-only.',sources:['AWS','Azure','Google Cloud','Kubernetes','Databases'],tools:['aws:Describe*, List*','azure:read','gcp:list','k8s:get, list','rds:Describe*'],scope:'All business units, read-only',triggers:'Cloud change events · hourly incremental · daily full reconciliation',sched:'Every hour; daily 02:00 (IST)',last:['SUCCEEDED','4 min ago','2 m 10 s'],next:'in 56 min',ok:99,spark:[98,99,99,100,99,98,99],limit:'3 accounts have no read-only role yet and are not discovered.',hist:['v3.1.0 · Nov 19 · added Cloud SQL (approved by Elena Rossi)','v3.0.2 · Oct 30 · lowered concurrency for AWS quotas']},
 {id:'topology',name:'Relationship & Topology',v:'2.4.1',owner:'Platform engineering',status:'active',purpose:'Proposes service, dependency and ownership relationships with confidence and provenance. Inferred links are never treated as certain.',sources:['Datadog traces','Kubernetes','Git history'],tools:['datadog:read traces','k8s:get','git:read'],scope:'All business units, read-only',triggers:'After each discovery run · daily',sched:'After discovery; daily 03:30',last:['SUCCEEDED','21 min ago','4 m 48 s'],next:'after next discovery',ok:97,spark:[96,97,97,98,97,96,97],limit:'Links through message queues without tracing are inferred.',hist:['v2.4.1 · Nov 08 · fixed duplicate edges']},
 {id:'drift',name:'Change & Drift',v:'2.0.3',owner:'SRE',status:'active',purpose:'Records new, changed, missing or drifted resources from events, and polls where events are unavailable.',sources:['AWS events','Azure Activity Log','Kubernetes events'],tools:['events:subscribe','aws:Describe*'],scope:'All business units, read-only',triggers:'Event-driven',sched:'As events arrive',last:['SUCCEEDED','1 min ago','12 s'],next:'on next event',ok:100,spark:[100,100,100,99,100,100,100],limit:'Azure events can arrive up to 5 minutes late.',hist:['v2.0.3 · Oct 21 · replay protection']},
 {id:'health',name:'Health & Incident Investigation',v:'1.8.0',owner:'SRE',status:'active',purpose:'Correlates logs, metrics, traces, deploys and incidents to prepare investigation summaries and next steps. Does not claim a fix unless verified.',sources:['Datadog','Prometheus','PagerDuty','Splunk'],tools:['datadog:read','prom:query','pagerduty:read','splunk:search'],scope:'Production, read-only',triggers:'New incident · on demand',sched:'On events and on demand',last:['SUCCEEDED','9 min ago','1 m 33 s'],next:'on next incident',ok:96,spark:[95,96,94,97,96,95,96],limit:'Log-based hypotheses are unavailable while Splunk is paused.',hist:['v1.8.0 · Nov 27 · added deploy correlation']},
 {id:'finops',name:'FinOps Intelligence',v:'2.2.0',owner:'FinOps',status:'active',purpose:'Reads billing exports, detects anomalies and allocation gaps, prepares forecasts and savings opportunities. Keeps estimates apart from verified savings.',sources:['Cloud billing exports','Cloud usage'],tools:['billing:read','usage:read'],scope:'All business units, read-only',triggers:'Billing export arrival · daily',sched:'Daily 00:30; on export arrival',last:['SUCCEEDED','Dec 2, 23:20','6 m 02 s'],next:'in 9 h',ok:100,spark:[100,100,100,100,99,100,100],limit:'Reserved-instance amortization is estimated for Azure.',hist:['v2.2.0 · Nov 14 · FOCUS field mapping']},
 {id:'review',name:'AI Engineering Review',v:'2.3.0',owner:'Engineering',status:'active',purpose:'Reviews authorized repositories and configuration, proposes changes and prepares pull requests only after human approval.',sources:['GitHub Enterprise','Jenkins','Kubernetes manifests'],tools:['git:read','git:create-branch (after approval)','git:open-pr (after approval)'],scope:'41 authorized repositories',triggers:'Daily · on pull request · on demand',sched:'Daily 04:00; on pull request',last:['PARTIAL','38 min ago','9 m 40 s'],next:'in 23 h',ok:92,spark:[98,97,95,96,93,90,92],limit:'GitHub rate limits skipped 2 of 41 repositories this run.',hist:['v2.3.0 · Nov 22 · added Kafka rules','v2.2.4 · Nov 05 · stricter output schema']},
 {id:'stale',name:'Stale Evidence Assessment',v:'1.5.2',owner:'Governance',status:'degraded',purpose:'Collects usage, ownership, dependency, schedule, DR and telemetry-coverage evidence and recommends candidates. Cannot classify anything stale.',sources:['Datadog','Airflow','DR registry','Splunk'],tools:['datadog:read','scheduler:read','registry:read','splunk:search'],scope:'All business units, read-only',triggers:'Weekly · daily when new evidence arrives',sched:'Weekly Monday 06:00; daily refresh',last:['PARTIAL','2 h ago','14 m 20 s'],next:'in 5 days',ok:88,spark:[96,95,94,92,90,88,88],limit:'Log evidence is unknown while Splunk is paused. Affected assets are shown with unknown coverage.',hist:['v1.5.2 · Nov 26 · seasonal pattern detection']},
 {id:'security',name:'Security & Policy Review',v:'1.6.0',owner:'Security',status:'active',purpose:'Reviews findings and policy-as-code in approved scopes and proposes improvements. Cannot apply live policy.',sources:['GitHub Enterprise','Cloud configuration'],tools:['git:read','cloud:read config'],scope:'Approved repositories, read-only',triggers:'Daily',sched:'Daily 05:00',last:['SUCCEEDED','1 h ago','7 m 55 s'],next:'in 22 h',ok:98,spark:[98,98,99,98,98,97,98],limit:'',hist:['v1.6.0 · Nov 10 · added IAM breadth checks']},
 {id:'digest',name:'Reporting & Digest',v:'1.3.4',owner:'Product operations',status:'active',purpose:'Compiles daily and weekly summaries using only what each recipient is allowed to see.',sources:['All OmniOps records'],tools:['omniops:read (recipient-scoped)'],scope:'Per recipient',triggers:'Daily 08:00 · weekly Monday',sched:'Daily 08:00 (local time)',last:['SUCCEEDED','6 h ago','1 m 05 s'],next:'in 18 h',ok:100,spark:[100,100,100,100,100,100,100],limit:'',hist:['v1.3.4 · Oct 12 · quiet hours']}
];
const RUNS=[];
(function(){
  const tmpl=(a,state)=>{
    const s=[['Authorize','Policy ALLOW · service identity svc-'+a.id,'0.1 s','ok'],['Collect evidence',a.sources.join(', '),'','ok'],['Reason over evidence','Schema-constrained output, evidence references checked','','ok'],['Validate output','Tenant scope and evidence references valid','0.4 s','ok'],['Publish findings','Written as recommendations only','0.2 s','ok']];
    if(state==='PARTIAL'){s[1][3]='warn';s[1][1]=a.limit||'One source was unavailable';s[2][1]='Ran on available evidence. Unavailable evidence marked unknown.'}
    if(state==='FAILED'){s[1][3]='bad';s[1][1]='Source returned 401. Credential needs renewal.';s.length=2}
    if(state==='RUNNING'||state==='QUEUED'){s.length=state==='QUEUED'?0:2;if(s[1])s[1][3]='run'}
    return s;
  };
  const add=(n,aid,state,trigger,start,dur,extra={})=>{const a=AGENTS.find(x=>x.id===aid);RUNS.push(Object.assign({id:'run-'+n,agent:aid,state,trigger,start,dur,steps:tmpl(a,state),tokens:Math.round(8000+n%7*2300),cost:+(0.12+n%5*.09).toFixed(2),calls:12+n%9*3,retries:state==='PARTIAL'?2:0,warn:state==='PARTIAL'?[a.limit]:state==='FAILED'?['Credential needs renewal. Access errors are not retried, so the source is paused until access is renewed.']:[],cor:'cor-'+n.toString(16)+'a'},extra))};
  add(48219,'drift','SUCCEEDED','Event: security group changed','1 min ago','12 s');
  add(48218,'discovery','SUCCEEDED','Schedule: hourly','4 min ago','2 m 10 s');
  add(48217,'health','SUCCEEDED','Incident INC-2841','9 min ago','1 m 33 s');
  add(48216,'topology','SUCCEEDED','After discovery','21 min ago','4 m 48 s');
  add(48215,'review','PARTIAL','Schedule: daily','38 min ago','9 m 40 s');
  add(48214,'security','SUCCEEDED','Schedule: daily','1 h ago','7 m 55 s');
  add(48213,'stale','PARTIAL','Schedule: weekly','2 h ago','14 m 20 s');
  add(48212,'digest','SUCCEEDED','Schedule: daily 08:00','6 h ago','1 m 05 s');
  add(48211,'health','FAILED','Schedule: every 15 min','3 h ago','3 s');
  add(48210,'discovery','SUCCEEDED','Schedule: hourly','1 h ago','2 m 02 s');
  add(48209,'finops','SUCCEEDED','Billing export arrived','Dec 2, 23:20','6 m 02 s');
  add(48208,'discovery','SKIPPED','Schedule: hourly','Dec 2, 22:00','0 s',{warn:['Skipped: previous run still holding the concurrency lock.']});
  AGENTS.forEach(a=>{a.retry={max:3,gap:5,backoff:'Fixed'}});
  AGENTS.find(a=>a.id==='health').retry={max:3,gap:2,backoff:'Exponential'};
  const f=RUNS.find(r=>r.id==='run-48211');
  f.attempts=[{n:1,at:'3 h ago',res:'Failed: timeout (HTTP 504) from Splunk',wait:'2 min'},{n:2,at:'3 h ago, +2 min',res:'Failed: timeout (HTTP 504) from Splunk',wait:'4 min'},{n:3,at:'3 h ago, +6 min',res:'Failed: HTTP 401, token expired (not retried)',wait:null}];
  f.retries=2;f.lastGood='run-48205 (4 h ago)';
  /* collection mode: first run or reconciliation = full; every other successful run = incremental from the last successful watermark */
  const COLLECT=['discovery','topology','drift','stale','finops','security','review'];
  RUNS.forEach(r=>{
    if(!COLLECT.includes(r.agent)||r.state==='SKIPPED'||r.state==='QUEUED'){r.mode=null;return}
    if(r.id==='run-48210'){r.mode='Full';r.modeNote='Weekly reconciliation. Also finds assets deleted at the source, which incremental runs cannot see.'}
    else if(r.agent==='discovery'){r.mode='Incremental';r.since='Dec 3, 08:00 (run-48210, 1 h ago)';r.modeNote='Only changes since the previous successful run, with a 5 minute overlap for late-arriving data.'}
    else{r.mode='Incremental';r.since='Previous successful run';r.modeNote='Only changes since the previous successful run.'}
    if(r.state==='PARTIAL')r.modeNote+=' The watermark moves forward only for sources that completed. Sources that did not complete are re-read from their old watermark.'
  });
  RUNS.forEach(r=>{if(r.id==='run-48211')r.steps=tmpl(AGENTS.find(x=>x.id==='health'),'FAILED')});
})();

/* ---------- inventory ---------- */
const ASSETS=[
 ['payments-api','Kubernetes service','Payments','Production','Critical','healthy',18420,'3 min ago',97,'AWS'],
 ['orders-kafka-prod','Kafka cluster','Platform','Production','Critical','review',12880,'7 min ago',71,'AWS'],
 ['customer-db-primary','Database','Data','Production','Critical','healthy',9640,'12 min ago',92,'AWS'],
 ['checkout-web','Kubernetes service','Payments','Production','Critical','healthy',7210,'3 min ago',97,'AWS'],
 ['orders-api','Kubernetes service','Platform','Production','High','healthy',6480,'3 min ago',97,'AWS'],
 ['catalog-api','Kubernetes service','Platform','Production','High','healthy',5120,'3 min ago',97,'Azure'],
 ['identity-svc','Kubernetes service','Identity','Production','Critical','healthy',4310,'3 min ago',97,'Azure'],
 ['notification-worker','Worker service','Platform','Production','Medium','healthy',2180,'3 min ago',97,'AWS'],
 ['search-svc','Search cluster','Platform','Production','High','review',8760,'9 min ago',90,'Google Cloud'],
 ['legacy-reporting-job','Scheduled job','Analytics','Production','Low','unknown',3210,'41 days ago',60,'AWS'],
 ['reporting-db-replica-3','Database replica','Analytics','Production','Low','healthy',4980,'12 min ago',92,'AWS'],
 ['sandbox-gpu-pool','GPU node pool','ML','Production','Low','healthy',11900,'1 min ago',95,'Google Cloud'],
 ['etl-staging-02','Kubernetes namespace','Data','Development','Low','healthy',2750,'4 min ago',93,'AWS'],
 ['dr-replica-west','Database replica','Infrastructure','Production','Critical','healthy',6420,'12 min ago',92,'AWS'],
 ['archive-worker','Worker service','Data','Production','Low','unknown',960,'4 min ago',55,'AWS'],
 ['ml-notebook-shared','Notebook server','ML','Development','Low','unknown',1760,'unknown',40,'Google Cloud'],
 ['ci-runner','VM group','Engineering','Production','High','review',3340,'8 min ago',90,'AWS'],
 ['data-lake-raw','Object storage','Data','Production','High','healthy',9120,'12 min ago',92,'AWS'],
 ['edge-gateway','Load balancer','Platform','Production','Critical','healthy',3890,'2 min ago',96,'AWS'],
 ['reports-archive','Object storage','Analytics','Production','Medium','review',1450,'12 min ago',92,'AWS']
].map(a=>({id:a[0],name:a[0],type:a[1],bu:a[2],env:a[3],crit:a[4],health:a[5],cost:a[6],fresh:a[7],cov:a[8],cloud:a[9],owner:a[2]+' team'}));

/* ---------- asset families (inventory tabs) and type-specific attributes ---------- */
const CUSTOM_ATYPES=[];
const famOf0=t=>/^Git/.test(t)?'repo':/Kubernetes|Worker service/.test(t)?'k8s':/Database/.test(t)?'db':/Kafka/.test(t)?'kafka':/Cache/.test(t)?'cache':/Object/.test(t)?'storage':/Load|CDN|Gateway/.test(t)?'network':/job/i.test(t)?'jobs':'compute';
const famOf=t=>{const c=CUSTOM_ATYPES.find(c=>c.label===t);return c?c.fam:famOf0(t)};
(function(){
  const X={
   'payments-api':{cluster:'prod-eu-1',ns:'payments',pods:24,cpu:61},'checkout-web':{cluster:'prod-eu-1',ns:'payments',pods:12,cpu:44},'orders-api':{cluster:'prod-eu-1',ns:'orders',pods:18,cpu:58},
   'catalog-api':{cluster:'prod-us-1',ns:'catalog',pods:10,cpu:37},'identity-svc':{cluster:'prod-us-1',ns:'identity',pods:8,cpu:29},'notification-worker':{cluster:'prod-eu-1',ns:'notifications',pods:6,cpu:22},'etl-staging-02':{cluster:'stg-eu-1',ns:'etl',pods:4,cpu:18},
   'customer-db-primary':{engine:'PostgreSQL',ver:'15.4',gb:2100,role:'Primary',reps:2},'reporting-db-replica-3':{engine:'PostgreSQL',ver:'15.4',gb:2100,role:'Replica',reps:0},'dr-replica-west':{engine:'PostgreSQL',ver:'15.4',gb:2100,role:'Replica',reps:0},
   'orders-kafka-prod':{brokers:6,parts:240,lag:null,ver:'3.6'},
   'data-lake-raw':{tb:412,objs:3800,ver:'On',pub:'Blocked',acc:'12 min ago'},'reports-archive':{tb:18,objs:92,ver:'Off',pub:'Blocked',acc:'2 days ago'},
   'search-svc':{n:9,itype:'r6g.2xlarge',cpu:47},'sandbox-gpu-pool':{n:4,itype:'a2-highgpu-1g',cpu:8},'ml-notebook-shared':{n:1,itype:'n2-standard-8',cpu:null},'ci-runner':{n:14,itype:'c5.2xlarge',cpu:66},
   'edge-gateway':{rps:4200,certD:74},'legacy-reporting-job':{sched:'Daily 02:00',last:'41 days ago',out:'No runs',avg:null},'archive-worker':{cluster:'prod-eu-1',ns:'data',pods:2,cpu:4}
  };
  ASSETS.forEach(a=>{a.x=X[a.name]||{}});
  const mk=(name,type,bu,env,crit,health,cost,fresh,cov,cloud,x)=>ASSETS.push({id:name,name,type,bu,env,crit,health,cost,fresh,cov,cloud,owner:bu+' team',x});
  const days=n=>n===0?'today':n+' days ago';
  // Git repositories
  [['payments-api','Payments','Go','2 h ago',0.1,6,14,'Yes','healthy'],['orders-api','Platform','Java','5 h ago',0.2,4,11,'Yes','healthy'],['checkout-web','Payments','TypeScript','1 h ago',0.1,9,18,'Yes','healthy'],['catalog-api','Platform','Kotlin','1 day ago',1,3,8,'Yes','healthy'],
   ['identity-svc','Identity','Go','3 days ago',3,2,6,'Yes','healthy'],['notification-worker','Platform','Python','2 days ago',2,1,5,'Yes','healthy'],['search-svc','Platform','Java','6 h ago',0.3,5,9,'Yes','healthy'],['platform-infra','Infrastructure','Terraform','4 h ago',0.2,7,12,'Yes','healthy'],
   ['terraform-modules','Infrastructure','Terraform','9 days ago',9,2,7,'Yes','healthy'],['data-pipelines','Data','Python','1 day ago',1,5,10,'Yes','healthy'],['ml-training','ML','Python','41 days ago',41,0,4,'Yes','review'],['reporting-jobs','Analytics','Python','212 days ago',212,0,3,'No','review'],
   ['mobile-app','Engineering','Swift','3 h ago',0.1,12,16,'Yes','healthy'],['design-system','Engineering','TypeScript','5 days ago',5,3,9,'No','review']
  ].forEach(r=>mk('acme/'+r[0],'Git repository',r[1],'Production',r[8]==='review'?'Low':'High',r[8],Math.round(180+r[5]*37),r[3],r[8]==='review'?82:94,'GitHub',{lang:r[2],commit:r[3],cd:r[4],prs:r[5],con:r[6],prot:r[7]}));
  // Kubernetes
  [['inventory-svc','Platform','Production','High','healthy',3920,'prod-eu-1','inventory',10,41],['pricing-svc','Payments','Production','High','healthy',3310,'prod-eu-1','pricing',8,36],['cart-svc','Payments','Production','Critical','healthy',4880,'prod-eu-1','cart',14,52],['recommendations-api','ML','Production','Medium','review',5240,'prod-us-1','recs',12,81],['checkout-bff','Payments','Production','High','healthy',2610,'prod-eu-1','payments',6,33]]
   .forEach(r=>mk(r[0],'Kubernetes service',r[1],r[2],r[3],r[4],r[5],'3 min ago',97,'AWS',{cluster:r[6],ns:r[7],pods:r[8],cpu:r[9]}));
  [['prod-eu-1','Production',22400,412,52],['prod-us-1','Production',17900,336,47],['stg-eu-1','Development',6100,96,21]].forEach(r=>mk(r[0],'Kubernetes cluster','Infrastructure',r[1],r[1]==='Production'?'Critical':'Low','healthy',r[2],'3 min ago',97,'AWS',{cluster:r[0],ns:'all',pods:r[3],cpu:r[4]}));
  // Databases
  [['orders-db-primary','Platform','Aurora PostgreSQL','15.3',1400,'Primary',2,'healthy',8920],['identity-db','Identity','Aurora MySQL','8.0',320,'Primary',1,'healthy',3140],['payments-db-primary','Payments','PostgreSQL','15.4',980,'Primary',2,'healthy',7210],['catalog-mongo','Platform','MongoDB','6.0',760,'Primary',2,'healthy',4390],
   ['analytics-warehouse','Analytics','Redshift','1.0',48000,'Primary',0,'review',21800],['billing-db','Data','SQL Server','2019',410,'Primary',1,'healthy',3660],['reporting-db-replica-1','Analytics','PostgreSQL','15.4',2100,'Replica',0,'healthy',4980],['reporting-db-replica-2','Analytics','PostgreSQL','15.4',2100,'Replica',0,'healthy',4980]]
   .forEach(r=>mk(r[0],r[5]==='Replica'?'Database replica':'Database',r[1],'Production',r[5]==='Replica'?'Low':'Critical',r[7],r[8],'12 min ago',92,'AWS',{engine:r[2],ver:r[3],gb:r[4],role:r[5],reps:r[6]}));
  // Kafka
  [['payments-events-prod','Payments',6,180,1240,'3.6','healthy',9800],['notifications-kafka','Platform',3,60,85,'3.5','healthy',2900],['audit-stream','Infrastructure',3,48,0,'3.6','healthy',2400],['clickstream-kafka','Analytics',9,512,null,'3.4','review',14200]]
   .forEach(r=>mk(r[0],'Kafka cluster',r[1],'Production',r[0]==='payments-events-prod'?'Critical':'Medium',r[6],r[7],r[4]==null?'7 min ago':'2 min ago',r[4]==null?71:95,'AWS',{brokers:r[2],parts:r[3],lag:r[4],ver:r[5]}));
  // Caches
  [['payments-redis','Payments','Redis 7.2',3,58,97,0,'healthy',2100],['session-cache','Identity','Redis 7.2',6,71,94,12,'healthy',3800],['catalog-cache','Platform','Redis 7.0',3,64,88,3,'healthy',1900],['orders-redis','Platform','Redis 7.2',3,49,95,0,'healthy',1900],['rate-limit-redis','Platform','Redis 7.2',2,33,99,0,'healthy',920],['search-cache','Platform','Memcached 1.6',4,82,81,140,'review',1600]]
   .forEach(r=>mk(r[0],'Cache',r[1],'Production','High',r[7],r[8],'3 min ago',96,'AWS',{engine:r[2],nodes:r[3],mem:r[4],hit:r[5],evict:r[6]}));
  // Object storage
  [['logs-archive','Infrastructure',260,5200,'On','Blocked','1 h ago','healthy',5900],['backups-prod','Infrastructure',95,41,'On','Blocked','6 h ago','healthy',2100],['ml-datasets','ML',130,860,'Off','Blocked','3 days ago','review',3100],['customer-uploads','Engineering',24,310,'On','Public read via CDN','1 min ago','healthy',900]]
   .forEach(r=>mk(r[0],'Object storage',r[1],'Production','Medium',r[7],r[8],'12 min ago',92,'AWS',{tb:r[2],objs:r[3],ver:r[4],pub:r[5],acc:r[6]}));
  // Compute
  [['build-agents-arm','VM group','Engineering',10,'c7g.xlarge',58,'healthy',4100],['batch-workers','VM group','Data',24,'m5.xlarge',72,'healthy',6900],['bastion-hosts','VM group','Infrastructure',2,'t3.small',3,'healthy',210],['ml-training-pool','GPU node pool','ML',6,'a2-ultragpu-8g',81,'review',18600]]
   .forEach(r=>mk(r[0],r[1],r[2],'Production','Medium',r[6],r[7],'8 min ago',92,r[1]==='GPU node pool'?'Google Cloud':'AWS',{n:r[3],itype:r[4],cpu:r[5]}));
  // Network
  [['cdn-edge','CDN','Platform',18000,31,'healthy',6200],['payments-alb','Load balancer','Payments',1100,12,'review',1800],['internal-lb-orders','Load balancer','Platform',2600,88,'healthy',1400],['vpn-gateway','VPN gateway','Infrastructure',null,null,'healthy',760]]
   .forEach(r=>mk(r[0],r[1],r[2],'Production',r[0]==='cdn-edge'?'Critical':'High',r[5],r[6],'2 min ago',96,'AWS',{rps:r[3],certD:r[4]}));
  // Jobs
  [['nightly-etl','Data','Daily 01:00','6 h ago','Succeeded','42 min','healthy',3900],['invoice-run','Data','Monthly, 1st','Dec 1','Succeeded','2 h 10 m','healthy',1500],['backup-verify','Infrastructure','Weekly, Sunday','Dec 1','Succeeded','28 min','healthy',420],['retention-sweeper','Infrastructure','Daily 03:30','5 h ago','Failed','4 min','review',380],['report-export','Analytics','Hourly','12 min ago','Succeeded','1 min','healthy',640]]
   .forEach(r=>mk(r[0],'Scheduled job',r[1],'Production','Medium',r[6],r[7],'4 min ago',93,'AWS',{sched:r[2],last:r[3],out:r[4],avg:r[5]}));
})();

const ASSET_TYPES=[['Kubernetes service',5240],['Database',2310],['Object storage',2020],['VM group',1840],['Scheduled job',1560],['Queue / Kafka',980],['Load balancer',760],['Other',3716]];

/* ---------- topology ---------- */
const TOPO={
 nodes:[
  {id:'cdn',name:'cdn-edge',sub:'CDN',x:0,y:.42,crit:true},{id:'gw',name:'edge-gateway',sub:'Load balancer',x:.17,y:.42,crit:true},
  {id:'web',name:'checkout-web',sub:'Service · Payments',x:.34,y:.12,crit:true},{id:'cat',name:'catalog-api',sub:'Service · Platform',x:.34,y:.42},
  {id:'ident',name:'identity-svc',sub:'Service · Identity',x:.34,y:.72,crit:true},
  {id:'pay',name:'payments-api',sub:'Service · Payments',x:.55,y:.12,crit:true},{id:'ord',name:'orders-api',sub:'Service · Platform',x:.55,y:.42},
  {id:'search',name:'search-svc',sub:'Cluster · Platform',x:.55,y:.72},
  {id:'kafka',name:'orders-kafka-prod',sub:'Kafka · Platform',x:.77,y:.27,crit:true},{id:'paydb',name:'customer-db-primary',sub:'Database · Data',x:.77,y:.07,crit:true},
  {id:'notif',name:'notification-worker',sub:'Worker · Platform',x:.77,y:.5},{id:'rep',name:'legacy-reporting-job',sub:'Job · Analytics',x:.77,y:.78}
 ],
 edges:[
  {id:'e1',from:'cdn',to:'gw',kind:'runtime',conf:99,seen:'1 min ago',src:'Datadog traces'},{id:'e2',from:'gw',to:'web',kind:'runtime',conf:99,seen:'1 min ago',src:'Datadog traces'},
  {id:'e3',from:'gw',to:'cat',kind:'runtime',conf:98,seen:'1 min ago',src:'Datadog traces'},{id:'e4',from:'gw',to:'ident',kind:'runtime',conf:97,seen:'2 min ago',src:'Datadog traces'},
  {id:'e5',from:'web',to:'pay',kind:'runtime',conf:99,seen:'1 min ago',src:'Datadog traces'},{id:'e6',from:'web',to:'ord',kind:'runtime',conf:96,seen:'1 min ago',src:'Datadog traces'},
  {id:'e7',from:'cat',to:'search',kind:'runtime',conf:94,seen:'3 min ago',src:'Datadog traces'},{id:'e8',from:'pay',to:'paydb',kind:'runtime',conf:99,seen:'1 min ago',src:'Datadog traces'},
  {id:'e9',from:'ord',to:'kafka',kind:'code',conf:90,seen:'Nov 29',src:'Code reference: orders-api/config.yaml'},{id:'e10',from:'pay',to:'kafka',kind:'runtime',conf:95,seen:'2 min ago',src:'Kafka client metrics'},
  {id:'e11',from:'ord',to:'paydb',kind:'runtime',conf:92,seen:'1 min ago',src:'Datadog traces'},{id:'e12',from:'kafka',to:'notif',kind:'inferred',conf:64,seen:'Never observed',src:'Inferred from topic subscription naming'},
  {id:'e13',from:'search',to:'rep',kind:'inferred',conf:41,seen:'Never observed',src:'Inferred from shared service account'},{id:'e14',from:'ident',to:'paydb',kind:'code',conf:84,seen:'Nov 22',src:'Code reference: identity-svc/db.go'}
 ]
};

/* ---------- mutable state ---------- */
const D={audit:[],decided:[],extraSources:[],notif:[
 {id:'n1',type:'approval',t:'12 min ago',title:'Stale request waiting: legacy-reporting-job',go:'approvals',sel:'legacy-reporting-job'},
 {id:'n2',type:'run',t:'38 min ago',title:'AI Engineering Review finished with partial coverage',body:'2 of 41 repositories were skipped because of GitHub rate limits.',go:'agents'},
 {id:'n3',type:'source',t:'3 h ago',title:'Splunk logs paused: access token expired',body:'Log evidence is unknown until renewed.',go:'integrations'},
 {id:'n4',type:'finding',t:'5 h ago',title:'New high-severity finding: public read on reports-archive',go:'ai-review',sel:'r4'},
 {id:'n5',type:'digest',t:'6 h ago',title:'Your daily digest',body:'3 decisions need you, 1 source is behind, spend is 3% under budget.',go:'activity'},
 {id:'n6',type:'run',t:'Yesterday',title:'FinOps Intelligence refreshed from the billing export',go:'finops'}
]};
function stamp(){return 'Dec 3, '+new Date().toTimeString().slice(0,5)}
function audit(actor,action,target,note){D.audit.unshift({t:stamp(),actor,action,target,note:note||'',cor:cid()})}
