/* ===== views ===== */
const V={};
const GLOBAL=['foryou','starred','spaces','filters','dashboards','people'];
const TABS=()=>{const p=P();return [['home','Overview'],['timeline','Timeline'],['backlog','Backlog'],['board','Board'],['kanban','Kanban'],['calendar','Calendar'],['list','List'],['reports','Reports'],['releases','Releases'],...(p.launches?[['golive','Go / No-Go'],['weekly','Weekly KPIs']]:[]),['workload','Workload'],['decisions','Decisions'],['pages','Pages']]};
const gHead=(title,right='')=>`<div class="content"><div class="head"><h1>${title}</h1><div style="display:flex;gap:8px;flex-wrap:wrap">${right}</div></div>`;
const tHead=(right='',left='')=>`<div class="head" style="${left||right?'':'display:none'}"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${left}</div><div style="display:flex;gap:8px;flex-wrap:wrap">${right}</div></div>`;

/* sidebar */
function renderSide(v){const st=stars(),recent=ls.get('recent',[]).slice(0,5);
  const nv=(k,l,ic)=>`<a class="nv ${v===k?'on':''}" href="#${k}">${svg(NI[ic||k])}${l}</a>`;
  $('#side').innerHTML=nv('foryou','My work')+
   `<details ${ls.get('recentOpen',false)?'open':''} id="recDet"><summary class="nv" style="list-style:none">${svg(NI.recent)}Recent</summary><div style="padding-left:20px">${recent.map(r=>{if(r.type==='item'){const it=S.issues.get(r.id);return it?`<a class="sp" href="#i-${esc(it.id)}" style="font-size:13px">${IC[it.kind]}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.key)} ${esc(it.title)}</span></a>`:''}const p=projById(r.id);return p?`<a class="sp" href="#home" data-goproj="${esc(p._id)}" style="font-size:13px">${spIcon(p)}${esc(p.name)}</a>`:''}).join('')||'<div class="note" style="padding:6px 8px">Nothing yet</div>'}</div></details>`+
   nv('starred','Starred')+
   `<div class="nvh"><span>Workspaces</span>${isAdmin()?'<button class="ibtn" id="sideAddProj" aria-label="New workspace" style="width:24px;height:24px">+</button>':''}</div>`+
   projs().slice().sort((a,b)=>isStar('spaces',b._id)-isStar('spaces',a._id)).map(p=>`<a class="sp ${p._id===curProj&&!GLOBAL.includes(v)?'on':''}" href="#home" data-goproj="${esc(p._id)}">${spIcon(p)}<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span>${isStar('spaces',p._id)?'<span style="color:#F5B020">'+IC.star+'</span>':''}</a>`).join('')+
   `<a class="sp muted" href="#spaces">${svg(NI.spaces)}All workspaces</a>`+
   '<div style="height:8px"></div>'+nv('filters','Search')+nv('dashboards','Dashboards')+nv('people','People','people');
  $('#recDet')?.addEventListener('toggle',e=>ls.set('recentOpen',e.target.open))}

function spaceHead(v){const p=P(),open=projItems().filter(i=>!isDone(i)).length,sp=activeSprint(p._id);return `<div class="phead"><div class="ptitle">${spIcon(p)}<div style="flex:1;min-width:0"><div style="display:flex;align-items:center;gap:8px"><h1>${esc(p.name)}</h1>${starBtn('spaces',p._id)}</div>
 <div class="note" style="font-size:13px;margin-top:2px">${[p.lead?'Led by '+esc(p.lead):'',plural(open,'open item'),sp?esc(sp.name)+' running':''].filter(Boolean).join(' · ')}</div></div><a class="btn ${v==='settings'?'sel':''}" href="#settings" title="Workspace settings"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6"/><circle cx="10" cy="4.5" r="1.6"/><circle cx="6" cy="11.5" r="1.6"/></svg><span class="hs">Settings</span></a></div>
 <nav class="ptabs">${TABS().map(([k,l])=>`<a href="#${k}" class="${k===v?'on':''}">${l}</a>`).join('')}</nav></div>`}

const velUnit=cl=>cl.some(s=>(s.committedPoints||0)+(s.completedPoints||0)>0)?'points':'items';
const velVal=(s,k,u)=>u==='points'?(s[k+'Points']||0):(s[k+'Count']||0);
/* ---------- global pages ---------- */
V.foryou=()=>{const me=meName(),A=all(),rec=ls.get('recent',[]);
  const worked=A.filter(i=>i.createdBy===myId||(i.history||[]).some(h=>h.by===myId)).sort((a,b)=>(b.updated||'')>(a.updated||'')?1:-1);
  const viewed=rec.filter(r=>r.type==='item').map(r=>S.issues.get(r.id)).filter(Boolean);
  const assigned=me?A.filter(i=>!isDone(i)&&ownedBy(i,me)).sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1):[];
  const st=stars(),starred=(st.items||[]).map(id=>S.issues.get(id)).filter(Boolean);
  const list={worked,viewed,assigned,starred}[fyTab]||[];
  const rs=[...new Set([...rec.filter(r=>r.type==='space').map(r=>r.id),...projs().map(p=>p._id)])].map(projById).filter(Boolean).slice(0,4);
  return gHead('My work')+`<h2 style="margin-bottom:10px">Recent workspaces</h2><div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr));margin-bottom:24px">${rs.map(p=>{const it=all().filter(i=>projOf(i)===p._id);return `<a class="cardx" href="#home" data-goproj="${esc(p._id)}" style="text-decoration:none;border-left:4px solid ${esc(p.color||'#2B5BFF')}"><div class="who">${spIcon(p)}<b style="color:var(--head)">${esc(p.name)}</b></div><div class="note" style="margin-top:8px">${plural(it.filter(i=>!isDone(i)).length,'open item')}${me?' · '+it.filter(i=>!isDone(i)&&ownedBy(i,me)).length+' assigned to you':''}</div></a>`}).join('')}</div>
  <div class="tabsx">${[['worked','Worked on'],['viewed','Viewed'],['assigned',`Assigned to me <span class="pts">${assigned.length}</span>`],['starred','Starred']].map(([k,l])=>`<button data-fy="${k}" class="${fyTab===k?'on':''}">${l}</button>`).join('')}</div>
  ${!me&&fyTab==='assigned'?'<div class="empty">Choose who you are from your avatar at the top right.</div>':list.length?`<ul class="feed">${list.slice(0,60).map(feedRow).join('')}</ul>`:`<div class="empty">${fyTab==='worked'?'Items you create or change show up here.':fyTab==='viewed'?'Items you open show up here.':fyTab==='starred'?'Star an item from its ••• menu to keep it here.':'Nothing assigned to you.'}</div>`}</div>`};

V.starred=()=>{const st=stars();const sp=(st.spaces||[]).map(projById).filter(Boolean),fl=(st.filters||[]).map(id=>S.filters.find(f=>f._id===id)).filter(Boolean),it=(st.items||[]).map(id=>S.issues.get(id)).filter(Boolean),ds=(st.dashboards||[]).map(id=>S.dashboards.find(d=>d._id===id)).filter(Boolean);
  return gHead('Starred')+(sp.length+fl.length+it.length+ds.length?`${sp.length?`<h2 style="margin:8px 0">Workspaces</h2><ul class="feed">${sp.map(p=>`<li data-goproj="${esc(p._id)}">${spIcon(p)}<div class="t">${esc(p.name)}</div></li>`).join('')}</ul>`:''}
  ${fl.length?`<h2 style="margin:20px 0 8px">Saved views</h2><ul class="feed">${fl.map(f=>`<li data-runfilter="${esc(f._id)}">${svg(NI.filters)}<div><div class="t">${esc(f.name)}</div><div class="note">${esc(f.jql||'')}</div></div></li>`).join('')}</ul>`:''}
  ${ds.length?`<h2 style="margin:20px 0 8px">Dashboards</h2><ul class="feed">${ds.map(d=>`<li data-dash="${esc(d._id)}">${svg(NI.dashboards)}<div class="t">${esc(d.name)}</div></li>`).join('')}</ul>`:''}
  ${it.length?`<h2 style="margin:20px 0 8px">Items</h2><ul class="feed">${it.map(feedRow).join('')}</ul>`:''}`:'<div class="empty">Star workspaces, filters, dashboards and items to find them here.</div>')+'</div>'};

V.spaces=()=>gHead('Workspaces',isAdmin()?'<button class="btn pri" id="addProj">New workspace</button>':'')+`<table class="grid stack"><thead><tr><th style="width:30px"></th><th>Name</th><th>Key</th><th>Lead</th><th class="num">Open</th><th class="num">Done</th><th>Active sprint</th></tr></thead><tbody>
  ${projs().map(p=>{const it=all().filter(i=>projOf(i)===p._id),sp=activeSprint(p._id);return `<tr class="click" data-goproj="${esc(p._id)}"><td>${starBtn('spaces',p._id)}</td><td><span class="who">${spIcon(p)}<b>${esc(p.name)}</b></span></td><td class="key">${esc(p.key)}</td><td>${p.lead?`<span class="who">${av(p.lead,22)}${esc(p.lead)}</span>`:''}</td><td class="num">${it.filter(i=>!isDone(i)).length}</td><td class="num">${it.filter(isDone).length}</td><td>${sp?esc(sp.name):'<span class="note">None</span>'}</td></tr>`}).join('')}</tbody></table></div>`;

V.filters=()=>{let res=[],err='';if(jqlMode==='jql'){try{res=jqlRun(jqlText)}catch(e){err=e.message}}else{res=all().filter(i=>inProj(i)&&pass(i)).sort((a,b)=>(b.updated||'')>(a.updated||'')?1:-1)}
  const mine=S.filters.filter(f=>f.shared||f.by===myId);
  return gHead('Search',`<button class="btn" id="saveFilter">Save view</button><button class="btn sub" id="copyCsvF">Copy as CSV</button>`)+`
  <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><div class="tabsx" style="margin:0;border:0"><button data-jm="basic" class="${jqlMode==='basic'?'on':''}">Basic</button><button data-jm="jql" class="${jqlMode==='jql'?'on':''}">Query</button></div><span class="note">${jqlMode==='jql'?'Example: space = LIB AND assignee = currentUser() AND statusCategory != Done ORDER BY due ASC':'Basic search uses the current workspace. Switch to Query to search across workspaces.'}</span></div>
  ${jqlMode==='jql'?`<div style="display:flex;gap:8px;align-items:flex-start;margin-bottom:6px"><textarea class="jql ${err?'err':''}" id="jqlIn" spellcheck="false" aria-label="Query">${esc(jqlText)}</textarea><button class="btn pri" id="jqlRun">Search</button></div>${err?`<p class="note" style="color:var(--red)">${esc(err)}</p>`:''}<details style="margin-bottom:12px"><summary class="note" style="cursor:pointer">Fields, operators and functions</summary><p class="note">Fields: ${JQL_FIELDS.join(', ')}. Operators: = != ~ !~ &lt; &lt;= &gt; &gt;= IN, NOT IN, IS EMPTY, IS NOT EMPTY. Join with AND, OR, NOT and brackets. Functions: currentUser(), openSprints(), closedSprints(), now(), startOfWeek(), startOfMonth(). Relative dates: -7d, 2w. End with ORDER BY field ASC or DESC.</p></details>`:filtersHtml()}
  <p class="note" style="margin:0 0 8px">${plural(res.length,'item')}</p>${issueTable(res.slice(0,500),{space:true})}
  <h2 style="margin:28px 0 8px">Saved views</h2><table class="grid stack"><thead><tr><th style="width:30px"></th><th>Name</th><th>Owner</th><th>Query</th><th></th></tr></thead><tbody>${mine.map(f=>`<tr class="click" data-runfilter="${esc(f._id)}"><td>${starBtn('filters',f._id)}</td><td><b>${esc(f.name)}</b>${f.shared?'':' <span class="note">(only me)</span>'}</td><td>${esc(who(f.by))}</td><td class="note" style="font-family:ui-monospace,monospace">${esc(f.jql||'Basic filter')}</td><td>${f.by===myId||isAdmin()?`<button class="btn sub" data-delfilter="${esc(f._id)}">Delete</button>`:''}</td></tr>`).join('')||'<tr><td colspan="5" class="note">No saved views yet.</td></tr>'}</tbody></table></div>`};

V.dashboards=()=>{const d=S.dashboards.find(x=>x._id===curDash)||S.dashboards.find(x=>isStar('dashboards',x._id))||S.dashboards[0]||DEFDASH();curDash=d._id;
  return gHead(esc(d.name),`<select class="sel" id="dashSel" aria-label="Dashboard">${opts([...S.dashboards.map(x=>[x._id,x.name]),...(S.dashboards.length?[]:[[d._id,d.name]])],d._id)}</select>${d._id!=='default'?starBtn('dashboards',d._id):''}${canWrite()?`<button class="btn" id="addGadget">Add widget</button><button class="btn sub" id="newDash">Create dashboard</button>`:''}`)+
  (d._id==='default'?`<p class="note" style="margin:-8px 0 14px">This is the starter dashboard. Add a widget or create a dashboard to save your own.</p>`:'')+
  `<div class="dcols">${[0,1].map(c=>`<div style="display:grid;gap:16px;align-content:start">${(d.gadgets||[]).map((g,i)=>[g,i]).filter(([g,i])=>(g.col??i%2)===c).map(([g,i])=>gadget(g,i,d)).join('')}</div>`).join('')}</div></div>`};
const DEFDASH=()=>({_id:'default',name:'My dashboard',gadgets:[{type:'assigned',title:'Assigned to me',col:0},{type:'pie',title:'Open work by status',jql:'statusCategory != Done',by:'status',col:1},{type:'created',title:'Created vs resolved (30 days)',jql:'',col:1},{type:'filter',title:'Overdue',jql:'due < now() AND statusCategory != Done ORDER BY due ASC',col:0}]});
function gadget(g,i,d){let body='',items=[];try{items=g.type==='assigned'?all().filter(x=>!isDone(x)&&ownedBy(x,meName())):jqlRun(g.jql||'')}catch(e){body=`<p class="note" style="color:var(--red)">${esc(e.message)}</p>`}
  if(!body){if(g.type==='assigned'||g.type==='filter')body=items.length?issueTable(items.slice(0,10),{compact:true})+(items.length>10?`<p class="note">${items.length-10} more</p>`:''):`<div class="empty" style="padding:16px">${g.type==='assigned'&&!meName()?'Choose who you are from your avatar.':'No items.'}</div>`;
   if(g.type==='pie'){const by=g.by||'status',cnt={};for(const x of items){const ks=by==='assignee'?[fullName(x.owners?.[0]||'Unassigned')]:by==='labels'?((x.labels||[]).length?x.labels:['No label']):[by==='priority'?x.priority:by==='type'?KINDS[x.kind]:by==='sprint'?(spName(x.sprint)||'Backlog'):by==='space'?projById(projOf(x))?.name:x.status];for(const k of ks)cnt[k]=(cnt[k]||0)+1}
     const rows=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,9).map(([k,n],j)=>[k,n,by==='status'?statusColor(k,statusesOf(curProj).find(s=>s.name===k)?.cat):PALETTE[j%PALETTE.length]]);
     body=`<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${donutSvg(rows)}<div style="flex:1">${rows.map(([k,n,c])=>`<div style="display:flex;gap:8px;align-items:center;margin:4px 0;font-size:13px"><i style="width:10px;height:10px;border-radius:2px;background:${c}"></i><span style="flex:1">${esc(k)}</span><b>${n}</b></div>`).join('')}</div></div>`}
   if(g.type==='created')body=`<div class="fig" data-gcreated="${esc(g.jql||'')}" style="height:200px"><svg></svg></div><div class="legend"><span><i style="background:#D7264F"></i>Created</span><span><i style="background:#0F9F6E"></i>Resolved</span></div>`;
   if(g.type==='sprint'){const sp=activeSprint(g.space||curProj);body=sp?`<div class="fig bd" data-sprint="${esc(sp._id)}" style="height:200px"><svg></svg></div>`:'<div class="empty" style="padding:16px">No active sprint in this space.</div>'}}
  return `<section class="gad"><header><h2>${esc(g.title)}</h2>${canWrite()&&d._id!=='default'?`<span><button class="btn sub" data-editg="${i}">Edit</button></span>`:''}</header><div>${body}</div></section>`}

V.people=()=>{const ad=isAdmin(),H=!!window.LCX;if(!H)resolveNames(S.links.map(l=>l._id));
  const RL={admin:['lz-purple','Admin','Everything, plus workspace settings, workflows, accounts, sprints and deleting items.'],member:['lz-doing','Member','Create and edit items, comment, attach files, log work, run sprints.'],viewer:['lz-todo','Viewer','Read only.']};
  const accts=H?LCX.members().slice().sort((a,b)=>a.name.localeCompare(b.name)):[];
  return gHead('People',ad?`${H?'<button class="btn pri" id="inviteAcct">Invite people</button>':''}<button class="btn ${H?'':'pri'}" id="addPerson">Add team member</button>`:'')+`
  <div class="cards" style="margin-bottom:20px">
   <section class="cardx"><h2>Roles</h2><p class="note">${H?'Admins set each person\'s role below.':'Roles follow the access you give on claude.ai when you share this tracker.'}</p>
    <table class="grid"><tbody>${Object.values(RL).map(([c,l,d])=>`<tr><td><span class="lz ${c}">${l}</span></td><td>${d}</td></tr>`).join('')}</tbody></table>
    <p class="note" style="margin-top:10px">Your role: <b>${esc(role[0].toUpperCase()+role.slice(1))}</b></p></section>
   ${H?'':`<section class="cardx"><h2>Who has signed in</h2><p class="note">Accounts that chose their name from the avatar menu.</p><ul class="feed">${S.links.map(l=>`<li style="cursor:default">${av(l.name,24)}<div><b>${esc(l.name)}</b><div class="note">claude.ai account: ${esc(names[l._id]||'…')}</div></div></li>`).join('')||'<li class="note">Nobody yet.</li>'}</ul></section>`}
  </div>
  ${H?`<h2 style="margin:8px 0">Accounts <span class="note">${plural(accts.filter(a=>a.active).length,'active account')}</span></h2><p class="note" style="margin-bottom:8px">People who can sign in. Everyone sets a password and two-factor code from their invite email, or signs in with their LCX Google account.</p>
  <table class="grid stack" style="margin-bottom:24px"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
  ${accts.map(a=>`<tr><td><span class="who">${av(a.name,28)}<b>${esc(a.name)}</b>${a.user_id===myId?' <span class="note">(you)</span>':''}</span></td><td>${esc(a.email)}</td>
   <td>${ad&&a.user_id!==myId?`<select class="sel" data-acctrole="${esc(a.user_id)}" aria-label="Role for ${esc(a.name)}">${opts([['admin','Admin'],['member','Member'],['viewer','Viewer']],a.role)}</select>`:`<span class="lz ${RL[a.role][0]}">${RL[a.role][1]}</span>`}</td>
   <td>${a.active?'<span class="lz lz-done">Active</span>':'<span class="lz lz-red">Disabled</span>'}</td>
   <td>${ad&&a.user_id!==myId?`<details style="position:relative"><summary class="btn sub" style="list-style:none" aria-label="More">•••</summary><div class="pop menu on" style="position:absolute;right:0;top:36px;width:210px;padding:6px 0;z-index:5"><button data-acct="resend" data-uid="${esc(a.user_id)}">Resend invite</button><button data-acct="reset_mfa" data-uid="${esc(a.user_id)}">Reset two-factor</button><button data-acct="set_active" data-active="${!a.active}" data-uid="${esc(a.user_id)}">${a.active?'Disable sign-in':'Enable sign-in'}</button><div class="sep"></div><button data-acct="remove" data-uid="${esc(a.user_id)}" style="color:var(--red)">Remove account</button></div></details>`:''}</td></tr>`).join('')||'<tr><td colspan="5" class="note">No accounts yet.</td></tr>'}</tbody></table>
  <h2 style="margin:8px 0">Team list</h2><p class="note" style="margin-bottom:8px">Everyone work can be assigned to, including people without an account.</p>`:''}
  <table class="grid stack"><thead><tr><th>Name</th><th>Role in team</th><th>Email</th><th>Also known as</th><th class="num">Open items</th><th></th></tr></thead><tbody>
  ${S.team.map((m,i)=>`<tr class="click" data-person="${esc(m.name)}"><td><span class="who">${av(m.name,28)}<b>${esc(m.name)}</b></span></td><td class="note">${esc(m.role)}</td><td>${m.email?esc(m.email):'<span class="lz lz-amber">Missing</span>'}</td><td class="note">${esc((m.aliases||[]).join(', '))}</td><td class="num">${all().filter(it=>!isDone(it)&&ownedBy(it,m.name)).length}</td><td>${ad?`<button class="btn sub" data-editperson="${i}">Edit</button>`:''}</td></tr>`).join('')}</tbody></table></div>`};

/* shared issue table (filters, dashboards) */
function issueTable(items,o={}){if(!items.length)return '<div class="empty">No items match.</div>';
  return `<div class="scroll"><table class="grid stack"><thead><tr><th style="width:24px"></th><th>Key</th><th>Title</th>${o.compact?'':'<th>Status</th>'}<th>Assignee</th>${o.compact?'':'<th>P</th><th>Due</th>'}${o.space?'<th>Workspace</th>':''}</tr></thead><tbody>
  ${items.map(it=>`<tr class="click" data-open="${esc(it.id)}"><td>${IC[it.kind]||IC.task}</td><td class="key">${esc(it.key)}</td><td>${it.flagged?IC.flag+' ':''}${esc(it.title)}</td>${o.compact?'':`<td>${lz(it.status,projOf(it))}</td>`}<td>${o.compact?av(it.owners?.[0]||'',22):whoHtml(it,22)}</td>${o.compact?'':`<td>${IC[it.priority]||''}</td><td>${dueChip(it)}</td>`}${o.space?`<td class="note">${esc(projById(projOf(it))?.key||'')}</td>`:''}</tr>`).join('')}</tbody></table></div>`}

/* ---------- filter bar (board, backlog, list) ---------- */
function filtersHtml(opt={}){
  const A=projItems(),ppl=S.team.filter(m=>A.some(i=>!isDone(i)&&ownedBy(i,m.name))).slice(0,10),p=P();
  const labels=[...new Set(A.flatMap(i=>i.labels||[]))].sort(),comps=[...new Set([...(p.components||[]),...A.flatMap(i=>i.components||[])])].sort(),vers=(p.versions||[]).map(v=>v.name);
  const sf=S.filters.filter(f=>(f.project||curProj)===curProj&&(f.shared||f.by===myId)&&!f.jql);
  return `<div class="filters">
   <input type="search" id="fq" placeholder="Search ${opt.where||'list'}" value="${esc(F.q)}" aria-label="Search">
   <div class="avstack">${ppl.map(m=>`<button class="${F.owner===m.name?'on':''}" data-person-f="${esc(m.name)}" aria-label="Filter by ${esc(m.name)}" title="${esc(m.name)}">${av(m.name,32)}</button>`).join('')}</div>
   ${opt.epic!==false&&epicsOf(curProj).length?`<select id="fepic" aria-label="Epic">${opts(epicsOf(curProj).map(e=>[e.id,e.title]),F.epic,'Epic')}</select>`:''}
   <select id="fkind" aria-label="Type">${opts(Object.entries(KINDS),F.kind,'Type')}</select>
   <select id="fpriority" aria-label="Priority">${opts(PRI,F.priority,'Priority')}</select>
   ${labels.length?`<select id="flabel" aria-label="Label">${opts(labels,F.label,'Label')}</select>`:''}
   ${comps.length?`<select id="fcomp" aria-label="Component">${opts(comps,F.comp,'Component')}</select>`:''}
   ${vers.length?`<select id="fversion" aria-label="Release">${opts(vers,F.version,'Release')}</select>`:''}
   ${opt.sprint!==false&&sprintsOf(p._id).length?`<select id="fsprint" aria-label="Sprint">${opts([['none','Backlog (no sprint)'],...sprintsOf(p._id).map(s=>[s._id,s.name])],F.sprint,'Sprint')}</select>`:''}
   ${p.launches?`<select id="fproduct" aria-label="Product">${opts(products(),F.product,'Product')}</select><select id="fdept" aria-label="Department">${opts([...new Set(A.flatMap(i=>deptsOf(i.team)))].sort(),F.dept,'Department')}</select>`:''}
   <label><input type="checkbox" id="fmine" ${F.mine?'checked':''}>Only my items</label>
   <label><input type="checkbox" id="frecent" ${F.recent?'checked':''}>Recently updated</label>
   <label><input type="checkbox" id="fflagged" ${F.flagged?'checked':''}>Flagged</label>
   <label><input type="checkbox" id="foverdue" ${F.overdue?'checked':''}>Overdue</label>
   <label><input type="checkbox" id="fhideDone" ${F.hideDone?'checked':''}>Hide done</label>
   ${Object.keys(F0).some(k=>F[k]!==F0[k])?'<button class="btn sub" id="fclear">Clear filters</button>':''}
   ${sf.length?`<select id="fsaved" aria-label="Saved views"><option value="">Saved views</option>${sf.map(f=>`<option value="${esc(f._id)}">${esc(f.name)}</option>`).join('')}</select>`:''}
  </div>`;
}

/* ---------- space: summary ---------- */
V.home=()=>{
  const p=P(),A=projItems(),open=A.filter(i=>!isDone(i)),late=A.filter(isLate).sort((a,b)=>a.due<b.due?-1:1),wk=addDays(TODAY,-7);
  const sts=statusesOf(p._id),byS=sts.map(s=>[s.name,A.filter(i=>i.status===s.name).length,statusColor(s.name,s.cat)]);
  const byP=PRI.map(x=>[x,open.filter(i=>i.priority===x).length]),maxP=Math.max(1,...byP.map(x=>x[1]));
  const kinds=Object.keys(KINDS).map(k=>[k,A.filter(i=>i.kind===k).length]).filter(x=>x[1]);
  const load=S.team.map(m=>[m.name,open.filter(i=>ownedBy(i,m.name)).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,7),maxL=Math.max(1,...load.map(x=>x[1])),unas=open.filter(i=>!(i.owners||[]).length).length;
  const acts=A.flatMap(i=>(i.history||[]).map(h=>({...h,it:i}))).sort((a,b)=>a.t<b.t?1:-1).slice(0,8);resolveNames(acts.map(a=>a.by));
  const epics=epicsOf(p._id).map(e=>{const c=childrenOf(e.id);return {e,c,d:c.filter(isDone).length}}).slice(0,6);
  let top=`<div class="kpis"><div class="kpi"><b>${A.filter(i=>i.completedOn&&i.completedOn>=wk).length} done</b><span>in the last 7 days</span></div><div class="kpi"><b>${A.filter(i=>i.updated&&dayOf(i.updated)>=wk).length} updated</b><span>in the last 7 days</span></div><div class="kpi"><b>${A.filter(i=>i.created&&dayOf(i.created)>=wk).length} created</b><span>in the last 7 days</span></div><div class="kpi ${A.filter(i=>!isDone(i)&&i.due&&i.due>=TODAY&&i.due<=addDays(TODAY,7)).length?'':'good'}"><b>${A.filter(i=>!isDone(i)&&i.due&&i.due>=TODAY&&i.due<=addDays(TODAY,7)).length} due soon</b><span>in the next 7 days</span></div></div>`;
  let launch='';
  if(p.launches){const prods=S.launches.filter(l=>l.target&&l.product).map(l=>l.product).filter((v,i,a)=>a.indexOf(v)===i);
    if(!homeProduct||!prods.includes(homeProduct)){const up=S.launches.find(l=>l.product&&l.target&&l.target>=TODAY);homeProduct=up?.product||prods[0]||'Wallet'}
    const h=health(homeProduct),L=h.L,pct=h.items.length?Math.round(h.done/h.items.length*100):0,days=L.target?diff(L.target,TODAY):null;
    launch=`<section class="cardx wide"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><h2>Launch: ${esc(L.name||homeProduct)}</h2><p class="note">${days==null?'No target date':days>=0?`${plural(days,'day')} to go · target ${esc(fmtD(L.target))}`:'Target date passed'} · ${h.done} of ${h.items.length} gate items done · <span style="color:${h.late.length?'var(--red)':'inherit'}">${h.late.length} overdue</span> · ${h.crit.length} Critical open · <a href="#golive" data-gp="${esc(homeProduct)}">readiness</a></p></div>
      <div style="display:flex;gap:4px;flex-wrap:wrap">${prods.map(x=>`<button class="btn ${x===homeProduct?'sel':'sub'}" data-home="${esc(x)}">${esc(x)}</button>`).join('')}</div></div><div class="bar" style="margin:8px 0 12px"><i style="width:${pct}%"></i></div><div class="fig" id="burn" style="height:220px"><svg></svg></div><div class="legend"><span><i style="background:var(--mute)"></i>Plan from baseline dates</span><span><i style="background:var(--blue)"></i>Done</span></div></section>`}
  const sp=activeSprint();
  const spCard=sp?`<section class="cardx wide"><h2>${esc(sp.name)}</h2><p class="note">Ends ${esc(fmtD(sp.end))}${sp.goal?' · Goal: '+esc(sp.goal):''}</p><div class="fig bd" data-sprint="${esc(sp._id)}" style="height:220px"><svg></svg></div></section>`:'';
  return tHead(`<button class="btn" id="copyStatus">Copy status update</button>`)+top+`<div class="cards">${launch}${spCard}
   <section class="cardx"><h2>Status overview</h2><p class="note">Snapshot of the status of your items. <a href="#list">View all</a></p><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${donutSvg(byS,140)}<div style="flex:1">${byS.map(([s,n,c])=>`<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><i style="width:10px;height:10px;border-radius:2px;background:${c}"></i><span style="flex:1">${esc(s)}</span><b>${n}</b></div>`).join('')}</div></div></section>
   <section class="cardx"><h2>Recent activity</h2><p class="note">Stay up to date with what's happening across the workspace.</p><ul class="feed">${acts.map(a=>`<li data-open="${esc(a.it.id)}">${av(who(a.by),24)}<div><div><b>${esc(who(a.by))}</b> changed the ${esc(a.f)} to <b>${esc(a.f==='due'?fmtS(a.to):a.to)||'None'}</b> on <span class="t">${esc(a.it.key)}: ${esc(a.it.title)}</span></div><div class="note">${esc(ago(a.t))}</div></div></li>`).join('')||'<li class="note" style="cursor:default">No activity yet. Changes appear here as the team works.</li>'}</ul></section>
   <section class="cardx"><h2>Priority breakdown</h2><p class="note">A holistic view of how work is being prioritized.</p>${byP.map(([x,n])=>`<div class="hrow"><span class="who">${IC[x]}${x}</span><div class="bar"><i style="width:${n/maxP*100}%;background:${x==='Critical'?'#C9372C':x==='High'?'#D7264F':x==='Normal'?'#D97008':'#1D7AFC'}"></i></div><span class="num">${n}</span></div>`).join('')}</section>
   <section class="cardx"><h2>Types of work</h2><p class="note">A breakdown of items by their types.</p>${kinds.map(([k,n])=>`<div class="hrow"><span class="who">${IC[k]}${KINDS[k]}</span><div class="bar"><i style="width:${n/Math.max(1,A.length)*100}%;background:var(--mute)"></i></div><span class="num">${Math.round(n/Math.max(1,A.length)*100)}%</span></div>`).join('')||'<p class="note">No items yet.</p>'}</section>
   <section class="cardx"><h2>Team workload</h2><p class="note">Monitor the capacity of your team. <a href="#workload">Details</a></p>${load.map(([n,c])=>`<div class="hrow" style="grid-template-columns:160px minmax(0,1fr) 36px"><span class="who">${av(n,22)}<span style="overflow:hidden;text-overflow:ellipsis">${esc(n)}</span></span><div class="bar"><i style="width:${c/maxL*100}%"></i></div><span class="num">${c}</span></div>`).join('')}${unas?`<div class="hrow" style="grid-template-columns:160px minmax(0,1fr) 36px"><span class="who">${av('',22)}Unassigned</span><div class="bar"><i style="width:${unas/maxL*100}%;background:var(--mute)"></i></div><span class="num">${unas}</span></div>`:''}</section>
   <section class="cardx"><h2>Epic progress</h2><p class="note">See how your epics are progressing. <a href="#timeline">Timeline</a></p>${epics.map(x=>`<div style="margin:10px 0;cursor:pointer" data-open="${esc(x.e.id)}"><div class="who" style="margin-bottom:4px">${IC.epic}<span>${esc(x.e.title)}</span><span class="note">${x.d}/${x.c.length}</span></div><div class="bar"><i style="width:${x.c.length?x.d/x.c.length*100:0}%;background:#0F9F6E"></i></div></div>`).join('')||'<p class="note">No epics yet. Create one from the Timeline.</p>'}</section>
   <section class="cardx"><h2>Overdue · ${late.length}</h2><p class="note">Past their due date.</p><ul class="feed">${late.slice(0,6).map(feedRow).join('')||'<li class="note">Nothing overdue.</li>'}</ul>${late.length>6?`<a href="#list" data-preset="overdue">View all ${late.length}</a>`:''}</section>
  </div>`;
};
function drawBurn(){const box=$('#burn');if(!box)return;const s=box.querySelector('svg');const h=health(homeProduct),L=h.L;
  const start=L.start||h.items.map(i=>i.baseline||i.due).filter(Boolean).sort()[0],end=L.target||h.items.map(i=>i.due).filter(Boolean).sort().pop();
  if(!start||!end||end<start){s.innerHTML=`<text x="10" y="30" fill="currentColor" font-size="13">No dates set for this launch yet.</text>`;return}
  const n=diff(end,start),days=[...Array(n+1)].map((_,i)=>addDays(start,i));
  const plan=days.map(d=>h.items.filter(i=>((i.baseline||i.due)&&(i.baseline||i.due)<=d)||(isDone(i)&&!i.baseline&&!i.due)).length);
  const act=days.map(d=>d<=TODAY?h.items.filter(i=>isDone(i)&&((i.completedOn||i.due||start)<=d)).length:null);const a=act.filter(v=>v!=null);
  lineChart(s,days.map(fmtS),[{pts:plan,color:'var(--mute)',dash:1},{pts:act,color:'var(--blue)',label:'Done '+(a[a.length-1]??0)}],{today:days.indexOf(TODAY)})}
function drawBurndown(el){const s=el.querySelector('svg'),sp=S.sprints.find(x=>x._id===el.dataset.sprint);if(!sp||!sp.start||!sp.end){s.innerHTML='<text x="10" y="30" font-size="13" fill="currentColor">Start the sprint to see its burndown.</text>';return}
  const items=all().filter(i=>i.sprint===sp._id),usePts=items.some(i=>+i.points),w=i=>usePts?(+i.points||0):1,total=items.reduce((t,i)=>t+w(i),0);
  const n=Math.max(1,diff(sp.end,sp.start)),days=[...Array(n+1)].map((_,i)=>addDays(sp.start,i)),stop=sp.state==='closed'?dayOf(sp.completedAt)||sp.end:TODAY;
  const ideal=days.map((_,i)=>Math.round((total*(1-i/n))*10)/10);
  const act=days.map(d=>d<=stop?total-items.filter(i=>isDone(i)&&i.completedOn&&i.completedOn<=d).reduce((t,i)=>t+w(i),0):null);const a=act.filter(v=>v!=null);
  lineChart(s,days.map(fmtS),[{pts:ideal,color:'var(--mute)',dash:1},{pts:act,color:'#D7264F',label:(a[a.length-1]??total)+(usePts?' pts left':' left')}],{today:days.indexOf(TODAY)})}
function drawCreated(el){const s=el.querySelector('svg');let A;try{A=el.dataset.gcreated?jqlRun(el.dataset.gcreated):(el.dataset.proj?all().filter(i=>projOf(i)===el.dataset.proj):all())}catch(e){A=[]}
  const days=[...Array(31)].map((_,i)=>addDays(TODAY,i-30));const cr=days.map(d=>A.filter(i=>i.created&&dayOf(i.created)<=d&&dayOf(i.created)>=days[0]).length),rs=days.map(d=>A.filter(i=>i.completedOn&&i.completedOn<=d&&i.completedOn>=days[0]).length);
  lineChart(s,days.map(fmtS),[{pts:cr,color:'#D7264F',label:'Created '+cr[30]},{pts:rs,color:'#0F9F6E',label:'Resolved '+rs[30]}])}

/* ---------- timeline ---------- */
V.timeline=()=>{
  const p=P(),t0=addDays(TODAY.slice(0,8)+'01',-150).slice(0,8)+'01';const months=[];for(let d=parseISO(t0),i=0;i<9;i++,d.setMonth(d.getMonth()+1))months.push(new Date(d));
  const t1=isoOf(new Date(months[8].getFullYear(),months[8].getMonth()+1,1)),span=diff(t1,t0),pos=s=>Math.max(0,Math.min(100,diff(s,t0)/span*100));
  const colr=s=>/deliver|done/i.test(s)?'#0F9F6E':/progress|active/i.test(s)?'#2B5BFF':/resched/i.test(s)?'#D97008':'#94A3B8';
  const hdr=l=>`<div class="tlh"><div>${l}</div><div class="months">${months.map((m,i)=>`<span>${m.toLocaleDateString('en-GB',{month:'short'})}${m.getMonth()===0||i===0?' '+m.getFullYear():''}</span>`).join('')}</div></div>`;
  const lane=mark=>`<div class="lane2">${months.map((m,i)=>`<i class="gl" style="left:${i/months.length*100}%"></i>`).join('')}${TODAY>=t0&&TODAY<t1?`<i class="today" style="left:${pos(TODAY)}%"></i>`:''}${mark}</div>`;
  const bar=(a,b,c,txt)=>a&&b?`<div class="b" style="left:${pos(a)}%;width:max(${pos(b)-pos(a)}%,6px);background:${c}">${esc(txt||'')}</div>`:b?`<div class="m" style="left:calc(${pos(b)}% - 7px);background:${c}"></div>`:'';
  const epics=epicsOf(p._id).map(e=>{const ch=childrenOf(e.id),dn=ch.filter(isDone).length,ds=ch.map(c=>c.due).filter(Boolean).sort();return {e,ch,dn,start:e.start||ds[0]||null,end:e.due||ds[ds.length-1]||null}});
  let html=tHead(canWrite()?'<button class="btn pri" id="addEpic">Create epic</button>':'');
  html+=(epics.length?`<div class="tl">${hdr('Work')}${epics.map(x=>`<div class="tlr" data-open="${esc(x.e.id)}"><div><div class="who">${IC.epic}<span class="key">${esc(x.e.key)}</span><span style="white-space:normal">${esc(x.e.title)}</span></div><div class="bar" style="margin-top:6px"><i style="width:${x.ch.length?x.dn/x.ch.length*100:0}%;background:#0F9F6E"></i></div><div class="note">${x.dn}/${x.ch.length} done</div></div>${lane(x.start||x.end?bar(x.start,x.end,'#BF63F3',x.ch.length?Math.round(x.dn/x.ch.length*100)+'%':''):'<span class="tbd">Add start and due dates</span>')}</div>`).join('')}</div>`:`<div class="banner">No epics yet. Epics group related stories, tasks and bugs into a bigger piece of work, like "Agentic wallet launch". ${canWrite()?'Create one above, then set the Epic field on items.':''}</div>`);
  if(p.launches){const ls_=[...S.launches].sort((a,b)=>a.order-b.order);
    html+=`<h2 style="margin:28px 0 10px">Launches</h2><div class="tl">${hdr('Launch')}${ls_.map(l=>{const it=l.product&&['L2','L5','L6','L7','L13'].includes(l.code)?projItems().filter(i=>i.product===l.product&&i.kind==='gate'):[];const dn=it.filter(isDone).length;
     return `<div class="tlr" data-editlaunch="${esc(l.code)}"><div><div><b>${esc(l.code)}</b> ${esc(l.name)}</div><div class="note">${esc(l.status||'')}${it.length?` · ${dn}/${it.length} gate items`:''}</div></div>${lane(l.start||l.target?bar(l.start,l.target,colr(l.status),it.length&&l.start?Math.round(dn/it.length*100)+'%':''):`<span class="tbd">${esc(l.current||'Date to be set')}</span>`)}</div>`}).join('')}</div>`}
  return html};

/* ---------- backlog ---------- */
function effRank(list){return new Map(list.map((it,i)=>[it.id,it.rank??(1e9+i)]))}
const blSort=(a,b)=>(a.rank??1e12)-(b.rank??1e12)||(PRI.indexOf(a.priority)-PRI.indexOf(b.priority))||((a.due||'9')<(b.due||'9')?-1:1);
V.backlog=()=>{
  const p=P(),A=projItems().filter(i=>i.kind!=='epic'&&i.kind!=='subtask'),sps=sprintsOf(p._id).filter(s=>s.state!=='closed');
  const ptsBy=arr=>['todo','doing','done'].map(c=>arr.filter(i=>catOf(i)===c).reduce((t,i)=>t+(+i.points||0),0));
  const row=it=>`<div class="brow ${selected.has(it.id)?'picked':''} ${it.flagged?'flagged':''}" draggable="${canWrite()}" data-open="${esc(it.id)}" data-id="${esc(it.id)}"><input type="checkbox" data-selrow="${esc(it.id)}" ${selected.has(it.id)?'checked':''} aria-label="Select ${esc(it.key)}">${IC[it.kind]||IC.task}<span class="key">${esc(it.key)}</span><span style="display:flex;gap:8px;align-items:center;min-width:0">${it.flagged?IC.flag:''}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.title)}</span>${epicChip(it)}<span class="hs">${(it.labels||[]).slice(0,2).map(l=>`<span class="chip lbl">${esc(l)}</span>`).join(' ')}</span></span><span class="hs">${dueChip(it)}</span>${stSel(it)}<span class="hs">${IC[it.priority]||''}</span><span class="pts" title="Points">${it.points??'-'}</span>${av(it.owners?.[0]||'',24)}</div>`;
  const sec=sp=>{const base=A.filter(i=>sp?i.sprint===sp._id:!i.sprint&&!isDone(i)),items=base.filter(pass).sort(blSort),[a,b,c]=ptsBy(base),col=ls.get('col.'+(sp?sp._id:'bl'),false);
    return `<section class="sprint" data-drop="${sp?esc(sp._id):''}"><header><button class="ibtn" data-colsec="${sp?esc(sp._id):'bl'}" style="width:24px;height:24px" aria-label="Collapse">${col?'▸':'▾'}</button><b>${sp?esc(sp.name):'Backlog'}</b>${sp?`<span class="note">${sp.start?esc(fmtS(sp.start))+' – '+esc(fmtS(sp.end)):'Add dates'}</span>`:''}<span class="note">(${plural(base.length,'item')})</span>
     <span style="margin-left:auto;display:flex;gap:6px;align-items:center"><span class="pts" title="To do">${a}</span><span class="pts ip" title="In progress">${b}</span><span class="pts dn" title="Done">${c}</span>
     ${!canWrite()?'':sp?(sp.state==='active'?`<button class="btn" data-complete="${esc(sp._id)}">Complete sprint</button>`:`<button class="btn ${activeSprint()?'':'pri'}" data-start="${esc(sp._id)}" ${activeSprint()?'disabled title="Complete the active sprint first"':''}>Start sprint</button>`)+`<button class="btn sub" data-editsprint="${esc(sp._id)}" aria-label="Edit sprint">•••</button>`:`<button class="btn" id="addSprint">Create sprint</button>`}</span></header>
     ${sp&&sp.goal&&!col?`<p class="note" style="margin:-4px 4px 8px">${esc(sp.goal)}</p>`:''}
     ${col?'':(items.slice(0,sp?500:300).map(row).join('')||`<div class="empty" style="padding:20px;border:2px dashed var(--line2);border-radius:4px">${sp?'Plan a sprint by dragging items into it, or by dragging the sprint footer.':'Your backlog is empty.'}</div>`)+(!sp&&items.length>300?`<div class="note" style="padding:8px">Showing 300 of ${items.length}. Filter to narrow.</div>`:'')+(canWrite()?`<div class="qadd"><input data-qadd="${sp?esc(sp._id):''}" placeholder="+ Create" aria-label="Create item"></div>`:'')}</section>`};
  const bulk=selected.size?bulkBar():'';
  return tHead(`<button class="btn ${epicPanel?'sel':'sub'}" id="toggleEpics">Epics</button>`)+roBanner()+filtersHtml({sprint:false,where:'backlog'})+`<div class="bl-wrap ${epicPanel?'epics':''}">${epicPanel?epicPanelHtml():''}<div>${sps.map(sec).join('')}${sec(null)}${bulk}</div></div>`;
};
function epicPanelHtml(){const es=epicsOf(curProj);return `<aside class="epanel"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>Epic</b><button class="ibtn" id="toggleEpics" aria-label="Close epics">✕</button></div>
  <div class="ep ${!F.epic?'on':''}" data-epicf="">All items</div>${es.map(e=>{const c=childrenOf(e.id),d=c.filter(isDone).length;return `<div class="ep ${F.epic===e.id?'on':''}" data-epicf="${esc(e.id)}"><div class="who">${IC.epic}<b style="white-space:normal">${esc(e.title)}</b></div><div class="bar" style="margin:6px 0 2px"><i style="width:${c.length?d/c.length*100:0}%;background:#0F9F6E"></i></div><div class="note">${d}/${c.length} done${e.due?' · due '+esc(fmtS(e.due)):''}</div></div>`}).join('')}
  ${canWrite()?'<button class="btn sub" id="addEpic" style="width:100%;margin-top:4px">+ Create epic</button>':''}</aside>`}
function bulkBar(){const sps=sprintsOf(curProj).filter(s=>s.state!=='closed');return `<div class="bulk"><b>${selected.size} selected</b>
  <select data-bulk="sprint" aria-label="Move to sprint"><option value="">Move to…</option><option value="__bl">Backlog</option>${sps.map(s=>`<option value="${esc(s._id)}">${esc(s.name)}</option>`).join('')}</select>
  <select data-bulk="status" aria-label="Change status"><option value="">Status…</option>${statusesOf(curProj).map(s=>`<option>${esc(s.name)}</option>`).join('')}</select>
  <select data-bulk="owner" aria-label="Assign"><option value="">Assign…</option><option value="__none">Unassigned</option>${S.team.map(m=>`<option>${esc((m.aliases||[])[0]||m.name)}</option>`).join('')}</select>
  <select data-bulk="priority" aria-label="Priority"><option value="">Priority…</option>${PRI.map(x=>`<option>${x}</option>`).join('')}</select>
  <select data-bulk="parent" aria-label="Epic"><option value="">Epic…</option><option value="__none">No epic</option>${epicsOf(curProj).map(e=>`<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')}</select>
  <button data-bulk="flag">Flag</button>${isAdmin()?'<button data-bulk="delete">Delete</button>':''}<button data-bulk="clear">Clear</button></div>`}

/* ---------- kanban: continuous flow, no sprints ---------- */
let kswim=ls.get('kswim','class'),kq=ls.get('kq',{blocked:false,aging:false});
const kset=()=>({doneDays:14,staleDays:5,strictWip:false,expedite:true,...(P().kanban||{})});
const statusSince=it=>{const h=[...(it.history||[])].reverse().find(x=>x.f==='status');return dayOf(h?h.t:(it.created||nowISO()))};
const ageOf=it=>Math.max(0,diff(TODAY,statusSince(it)));
const kStarted=it=>{const h=(it.history||[]).find(x=>x.f==='status'&&statusesOf(projOf(it)).find(s=>s.name===x.to)?.cat==='doing');return h?dayOf(h.t):null};
const kBlocked=it=>!!it.flagged||/block/i.test(it.status||'');
const kStale=it=>catOf(it)==='doing'&&ageOf(it)>=kset().staleDays;
const kLanes=()=>kswim==='class'&&!kset().expedite?'':kswim;
function kLaneOf(it){const w=kLanes();return w==='class'?(it.priority==='Critical'?'Expedite':'Standard'):w==='assignee'?fullName(it.owners?.[0]||'Unassigned'):w==='epic'?(S.issues.get(it.parent)?.kind==='epic'?S.issues.get(it.parent).title:'No epic'):w==='priority'?(it.priority||'Normal'):''}
V.kanban=()=>{
  const p=P(),sts=statusesOf(p._id),K=kset(),me=meName(),lanes=kLanes();
  const cutoff=addDays(TODAY,-K.doneDays);
  const work=projItems().filter(i=>i.kind!=='epic');
  const recent=it=>!isDone(it)||(it.completedOn||dayOf(it.updated||it.created||nowISO()))>=cutoff;
  const items=work.filter(i=>pass(i)&&recent(i)&&(!kq.blocked||kBlocked(i))&&(!kq.aging||kStale(i)));
  const hiddenDone=work.filter(i=>isDone(i)&&!recent(i)&&pass(i)).length;
  // flow numbers for the whole workspace, not just what the quick filters show
  const wip=work.filter(i=>catOf(i)==='doing').length;
  const done7=work.filter(i=>i.completedOn&&i.completedOn>=addDays(TODAY,-7)).length;
  const cyc=work.filter(i=>i.completedOn&&i.completedOn>=addDays(TODAY,-30)).map(i=>{const s=kStarted(i);return s?Math.max(0,diff(i.completedOn,s)):null}).filter(x=>x!=null);
  const avgC=cyc.length?(cyc.reduce((a,b)=>a+b,0)/cyc.length).toFixed(1):'—';
  const agingN=work.filter(kStale).length,blockedN=work.filter(i=>!isDone(i)&&kBlocked(i)).length;
  const overCols=sts.filter(st=>st.wip&&st.cat!=='done'&&work.filter(i=>i.status===st.name).length>st.wip);
  const collapsed=ls.get('kcol.'+p._id,[]);
  const card=it=>{const n=ageOf(it),old=kStale(it);return `<div class="card kcard ${it.flagged?'flagged':''} ${old?'stale':''}" draggable="${canWrite()}" tabindex="0" data-open="${esc(it.id)}" data-id="${esc(it.id)}">
    <div class="t">${esc(it.title)}</div>${/block/i.test(it.status)&&it.blockedReason?`<div class="blk">Blocked: ${esc(it.blockedReason)}</div>`:''}
    <div class="row" style="margin-bottom:8px">${epicChip(it)}${(it.labels||[]).slice(0,2).map(l=>`<span class="chip lbl">${esc(l)}</span>`).join('')}${dueChip(it)}${subCount(it)}</div>
    <div class="row">${IC[it.kind]||IC.task}<span class="key" style="${isDone(it)?'text-decoration:line-through':''}">${esc(it.key)}</span>${it.flagged?IC.flag:''}${IC[it.priority]||''}${it.points!=null&&it.points!==''?`<span class="pts">${esc(it.points)}</span>`:''}<span class="kmeta">${isDone(it)||!n?'':`<span class="age ${old?'old':''}" title="${plural(n,'day')} in ${esc(it.status)}">${n}d</span>`}${av(it.owners?.[0]||'',24)}</span></div></div>`};
  const cols=(list,laneKey,isFirstLane)=>`<div class="board kboard" style="grid-template-columns:${sts.map(st=>collapsed.includes(st.name)?'46px':'minmax(210px,1fr)').join(' ')}">${sts.map((st,ci)=>{
     const here=list.filter(i=>i.status===st.name).sort(blSort),n=work.filter(i=>i.status===st.name).length;
     const over=st.wip&&st.cat!=='done'&&n>st.wip,at=st.wip&&st.cat!=='done'&&n===st.wip,lane=laneKey!=null?`data-lane="${esc(laneKey)}"`:'';
     if(collapsed.includes(st.name))return `<div class="col kcol collapsed ${over?'wipx':''}" data-col="${esc(st.name)}" ${lane}><button class="kcolh" data-kcollapse="${esc(st.name)}" aria-label="Show ${esc(st.name)}"><b>${here.length}</b><span>${esc(st.name)}</span></button></div>`;
     const add=ci===0&&canWrite()?`<div class="kqa" data-kqa="${esc(laneKey??'')}"><input placeholder="+ Add an item" aria-label="Add an item to ${esc(st.name)}" maxlength="300"></div>`:'';
     return `<div class="col kcol ${over?'wipx':''}" data-col="${esc(st.name)}" ${lane}><div class="colh"><button class="kfold" data-kcollapse="${esc(st.name)}" aria-label="Hide ${esc(st.name)}" title="Hide column">‹</button><span>${esc(st.name)}</span><span class="kcount">${here.length}${st.wip&&st.cat!=='done'?` · max ${st.wip}`:''}</span>${over?'<span class="lz lz-red">Over limit</span>':at?'<span class="lz lz-todo">Full</span>':''}${st.cat==='done'?' ✓':''}</div>${add}${here.map(card).join('')}${st.cat==='done'&&hiddenDone&&(laneKey==null||isFirstLane)?`<p class="note kold">${plural(hiddenDone,'item')} done more than ${K.doneDays} days ago ${hiddenDone===1?'is':'are'} hidden.</p>`:''}</div>`}).join('')}</div>`;
  let body;
  if(lanes){const groups=new Map(lanes==='class'?[['Expedite',[]],['Standard',[]]]:[]);for(const it of items){const k=kLaneOf(it);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(it)}
    const order=[...groups.keys()].sort((a,b)=>lanes==='class'?(a==='Expedite'?-1:1):lanes==='priority'?PRI.indexOf(a)-PRI.indexOf(b):(a==='Unassigned'||a==='No epic')-(b==='Unassigned'||b==='No epic')||a.localeCompare(b));
    body=order.map((k,li)=>{const g=groups.get(k),cl=ls.get('klane.'+k,false);return `<div class="lane ${k==='Expedite'?'klane-x':''}"><div class="laneh" data-klanecol="${esc(k)}">${cl?'▸':'▾'} ${lanes==='assignee'?av(k==='Unassigned'?'':k,24):lanes==='epic'?IC.epic:lanes==='class'?(k==='Expedite'?IC.Critical||'':''):IC[k]||''} ${esc(k)} <span class="note">${plural(g.length,'item')}${k==='Expedite'?' · Critical items go first':''}</span></div>${cl?'':cols(g,k,li===0)}</div>`}).join('')}
  else body=cols(items,null,true);
  const flow=`<div class="kflow">
    <div class="${overCols.length?'bad':''}"><b>${wip}</b><span>in progress${overCols.length?` · ${overCols.map(s=>esc(s.name)).join(', ')} over limit`:''}</span></div>
    <div><b>${done7}</b><span>done in the last 7 days</span></div>
    <div><b>${avgC}${cyc.length?' days':''}</b><span>average cycle time (30 days)</span></div>
    <div class="${agingN?'warn':''}"><b>${agingN}</b><span>aging (${K.staleDays}+ days in one status)</span></div>
    <div class="${blockedN?'bad':''}"><b>${blockedN}</b><span>blocked or flagged</span></div></div>`;
  const qf=(k,l)=>`<button class="qf ${kq[k]?'on':''}" data-kq="${k}" aria-pressed="${!!kq[k]}">${l}</button>`;
  return tHead(`<select class="sel" id="kswimSel" aria-label="Lanes">${opts([['','Lanes: None'],...(K.expedite?[['class','Lanes: Expedite']]:[]),['assignee','Lanes: Assignee'],['epic','Lanes: Epic'],['priority','Lanes: Priority']],lanes)}</select><a class="btn" href="#reports" data-rtablink="cfd">Flow report</a>${isAdmin()?'<button class="btn" id="kset">Board settings</button>':''}`,
    `${qf('blocked','Blocked or flagged')}${qf('aging','Aging')}${collapsed.length?`<button class="qf" data-kshowall="1">Show ${plural(collapsed.length,'hidden column')}</button>`:''}`)
    +roBanner()+flow+filtersHtml({sprint:true,where:'kanban'})+(items.length||lanes?body:`<div class="empty">No items match. ${kq.blocked||kq.aging?'Turn off a quick filter to see more.':''}</div>`+body);
};

/* ---------- board ---------- */
V.board=()=>{
  const p=P(),sp=activeSprint(),useSprint=sp&&boardMode==='sprint',sts=statusesOf(p._id);
  const items=projItems().filter(i=>i.kind!=='epic'&&pass(i)&&(!useSprint||i.sprint===sp._id));
  const card=it=>`<div class="card ${it.flagged?'flagged':''}" draggable="${canWrite()}" tabindex="0" data-open="${esc(it.id)}" data-id="${esc(it.id)}">
    <div class="t">${esc(it.title)}</div>${/block/i.test(it.status)&&it.blockedReason?`<div class="blk">Blocked: ${esc(it.blockedReason)}</div>`:''}
    <div class="row" style="margin-bottom:8px">${epicChip(it)}${(it.labels||[]).slice(0,2).map(l=>`<span class="chip lbl">${esc(l)}</span>`).join('')}${dueChip(it)}${subCount(it)}</div>
    <div class="row">${IC[it.kind]||IC.task}<span class="key" style="${isDone(it)?'text-decoration:line-through':''}">${esc(it.key)}</span>${it.flagged?IC.flag:''}${IC[it.priority]||''}${it.points!=null&&it.points!==''?`<span class="pts">${esc(it.points)}</span>`:''}${(it.attachments||[]).length?`<span class="note">📎${it.attachments.length}</span>`:''}${av(it.owners?.[0]||'',24)}</div></div>`;
  const cols=(list,laneKey)=>`<div class="board">${sts.map(st=>{let col=list.filter(i=>i.status===st.name).sort(blSort);const tot=list.filter(i=>i.status===st.name).length,all_=items.filter(i=>i.status===st.name).length;
     const cap=st.cat==='done'&&!ls.get('allDone',false)?25:9999;const over=st.wip&&all_>st.wip;
     return `<div class="col ${over?'wipx':''}" data-col="${esc(st.name)}" ${laneKey?`data-lane="${esc(laneKey)}"`:''}><div class="colh"><span>${esc(st.name)}</span><span>${tot}</span>${st.wip?`<span class="lz ${over?'lz-red':'lz-todo'}" title="Work in progress limit">Max ${st.wip}</span>`:''}${st.cat==='done'?' ✓':''}</div>${col.slice(0,cap).map(card).join('')}${tot>cap?`<button class="btn sub" id="moreDone" style="width:100%">Show all ${tot}</button>`:''}</div>`}).join('')}</div>`;
  let body;
  if(swim){const groups=new Map();const keyOf=it=>swim==='assignee'?fullName(it.owners?.[0]||'Unassigned'):swim==='epic'?(S.issues.get(it.parent)?.kind==='epic'?S.issues.get(it.parent).title:'No epic'):swim==='priority'?it.priority:'';
    for(const it of items){const k=keyOf(it);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(it)}
    const order=[...groups.keys()].sort((a,b)=>swim==='priority'?PRI.indexOf(a)-PRI.indexOf(b):(a==='Unassigned'||a==='No epic')-(b==='Unassigned'||b==='No epic')||a.localeCompare(b));
    body=order.map(k=>{const g=groups.get(k),cl=ls.get('lane.'+k,false);return `<div class="lane"><div class="laneh" data-lanecol="${esc(k)}">${cl?'▸':'▾'} ${swim==='assignee'?av(k==='Unassigned'?'':k,24):swim==='epic'?IC.epic:IC[k]||''} ${esc(k)} <span class="note">${plural(g.length,'item')}</span></div>${cl?'':cols(g,k)}</div>`}).join('')||'<div class="empty">No items match.</div>'}
  else body=cols(items);
  return tHead(`<select class="sel" id="swimSel" aria-label="Group by">${opts([['','Group: None'],['assignee','Group: Assignee'],['epic','Group: Epic'],['priority','Group: Priority']],swim)}</select>${useSprint&&canWrite()?`<button class="btn" data-complete="${esc(sp._id)}">Complete sprint</button>`:''}`,sp?`<div class="tabsx" style="margin:0;border:0"><button class="${useSprint?'on':''}" data-bmode="sprint">${esc(sp.name)}</button><button class="${useSprint?'':'on'}" data-bmode="all">All work</button></div>${useSprint?`<span class="note">${sp.end?plural(Math.max(0,diff(sp.end,TODAY)),'day')+' left':''}${sp.goal?' · '+esc(sp.goal):''}</span>`:''}`:'')+roBanner()+filtersHtml({sprint:!useSprint,where:'board'})+body;
};

/* ---------- calendar ---------- */
V.calendar=()=>{const [y,m]=calMonth.split('-').map(Number),first=new Date(y,m-1,1),start=new Date(first);start.setDate(1-((first.getDay()+6)%7));
  const items=projItems().filter(i=>i.due&&pass(i)),noDue=projItems().filter(i=>!i.due&&!isDone(i)).length;const cells=[];
  for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);cells.push(isoOf(d))}
  const rows=cells[35].slice(0,7)===calMonth?6:5;
  return tHead(`<button class="btn sub" data-cal="-1" aria-label="Previous month">‹</button><button class="btn" data-cal="0">Today</button><button class="btn sub" data-cal="1" aria-label="Next month">›</button>`,`<h2 style="font-size:20px">${first.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h2><span class="note">${noDue} open items have no due date</span>`)+filtersHtml({where:'calendar'})+
  `<div class="cal">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="dh">${d}</div>`).join('')}${cells.slice(0,rows*7).map(d=>{const its=items.filter(i=>i.due===d).sort((a,b)=>PRI.indexOf(a.priority)-PRI.indexOf(b.priority));
   return `<div class="d ${d.slice(0,7)!==calMonth?'out':''} ${d===TODAY?'today':''}" data-day="${d}"><div class="dn">${+d.slice(8)}</div>${its.slice(0,3).map(i=>`<div class="ci" draggable="${canWrite()}" data-open="${esc(i.id)}" data-id="${esc(i.id)}" title="${esc(i.key+' '+i.title)}">${IC[i.kind]}<span class="t" style="${isDone(i)?'text-decoration:line-through;color:var(--mute)':''}">${esc(i.title)}</span></div>`).join('')}${its.length>3?`<a href="#list" class="note" data-dayall="${d}">+${its.length-3} more</a>`:''}</div>`}).join('')}</div><p class="note" style="margin-top:8px">Drag an item to another day to change its due date.</p>`};

/* ---------- list ---------- */
const LCOLS={type:'Type',key:'Key',title:'Title',status:'Status',owner:'Assignee',priority:'Priority',due:'Due date',points:'Points',parent:'Epic',sprint:'Sprint',labels:'Labels',version:'Release',created:'Created',updated:'Updated',product:'Product',reporter:'Reporter'};
V.list=()=>{
  const items=projItems().filter(pass),k=sortBy.k,d=sortBy.d,sts=statusesOf(curProj).map(s=>s.name),cols=listCols.filter(c=>LCOLS[c]);
  const val=i=>k==='priority'?PRI.indexOf(i.priority):k==='status'?sts.indexOf(i.status):k==='key'?((i.key.match(/^[A-Z]+/)?.[0]||'')+(i.key.match(/\d+/)?.[0]||'').padStart(6,'0')):k==='owner'?fullName(i.owners?.[0]||'~').toLowerCase():k==='points'?(+i.points||0):k==='parent'?(S.issues.get(i.parent)?.title||'~'):k==='sprint'?(spName(i.sprint)||'~'):(i[k]||(k==='due'?'9999':'~')).toString().toLowerCase();
  items.sort((a,b)=>{const x=val(a),y=val(b);return x<y?-d:x>y?d:0});
  const people=[...new Set(S.team.map(m=>(m.aliases||[])[0]||m.name))];
  const cell=(c,it)=>{switch(c){case 'type':return IC[it.kind]||IC.task;case 'key':return `<span class="key">${esc(it.key)}</span>`;case 'title':return `${it.flagged?IC.flag+' ':''}${esc(it.title)}`;case 'status':return stSel(it);
    case 'owner':return canWrite()?`<span class="who">${av(it.owners?.[0]||'',22)}<select class="inl" data-inl="owner" data-id="${esc(it.id)}" aria-label="Assignee">${opts(people,(it.owners||[])[0]&&people.find(x=>ownedBy(it,x))||'','Unassigned')}${it.owner&&!people.some(x=>ownedBy(it,x))?`<option selected>${esc(it.owner)}</option>`:''}</select></span>`:whoHtml(it,22);
    case 'priority':return canWrite()?`<span class="who">${IC[it.priority]||''}<select class="inl" data-inl="priority" data-id="${esc(it.id)}" aria-label="Priority">${opts(PRI,it.priority)}</select></span>`:IC[it.priority]||'';
    case 'due':return canWrite()?`<input class="inl" type="date" data-inl="due" data-id="${esc(it.id)}" value="${esc(it.due||'')}" aria-label="Due date" style="${isLate(it)?'color:var(--red)':''}">`:dueChip(it);
    case 'points':return `<span class="num">${it.points??''}</span>`;case 'parent':return epicChip(it);case 'sprint':return esc(spName(it.sprint));case 'labels':return (it.labels||[]).map(l=>`<span class="chip lbl">${esc(l)}</span>`).join(' ');
    case 'version':return esc(it.version||'');case 'created':return `<span class="note">${esc(fmtS(dayOf(it.created)))}</span>`;case 'updated':return `<span class="note">${esc(it.updated?ago(it.updated):'')}</span>`;case 'product':return esc(it.product||'');case 'reporter':return esc(it.reporter||'')}};
  const row=it=>`<tr class="click ${selected.has(it.id)?'selrow':''}" data-open="${esc(it.id)}"><td><input type="checkbox" data-selrow="${esc(it.id)}" ${selected.has(it.id)?'checked':''} aria-label="Select ${esc(it.key)}"></td>${cols.map(c=>`<td>${cell(c,it)}</td>`).join('')}</tr>`;
  let body='';
  if(groupBy){const g={};const keyOf=it=>groupBy==='owner'?fullName(it.owners?.[0]||'Unassigned'):groupBy==='sprint'?(spName(it.sprint)||'Backlog'):groupBy==='parent'?(S.issues.get(it.parent)?.title||'No epic'):it[groupBy]||'None';
    for(const it of items)(g[keyOf(it)]??=[]).push(it);
    body=Object.entries(g).sort((a,b)=>groupBy==='status'?sts.indexOf(a[0])-sts.indexOf(b[0]):a[0].localeCompare(b[0])).map(([n,a])=>`<tr class="grp"><td colspan="${cols.length+1}">${groupBy==='status'?lz(n):esc(n)} <span class="note">${a.length}</span></td></tr>`+a.map(row).join('')).join('')}
  else body=items.slice(0,600).map(row).join('');
  return tHead(`<select class="sel" id="groupSel" aria-label="Group by"><option value="">Group: None</option>${[['status','Status'],['owner','Assignee'],['sprint','Sprint'],['parent','Epic'],['priority','Priority'],...(P().launches?[['product','Product']]:[])].map(([v,l])=>`<option value="${v}" ${groupBy===v?'selected':''}>Group: ${l}</option>`).join('')}</select><details style="position:relative"><summary class="btn" style="list-style:none">Columns</summary><div class="pop menu on" style="position:absolute;top:36px;right:0;width:220px;padding:6px 0">${Object.entries(LCOLS).map(([c,l])=>`<label style="display:flex;gap:8px;padding:6px 14px;cursor:pointer"><input type="checkbox" data-colpick="${c}" ${listCols.includes(c)?'checked':''}>${l}</label>`).join('')}</div></details><button class="btn" id="copyCsv">Copy as CSV</button>`)+filtersHtml({where:'list'})+
  `<p class="note" style="margin:-6px 0 8px">${items.length} of ${plural(projItems().length,'item')}</p><div class="scroll"><table class="grid stack"><thead><tr><th style="width:28px"><input type="checkbox" id="selAll" aria-label="Select all"></th>${cols.map(c=>`<th data-sort="${c}">${LCOLS[c]}${k===c?(d>0?' ↑':' ↓'):''}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${selected.size?bulkBar():''}`;
};

/* ---------- reports ---------- */
V.reports=()=>{
  const p=P(),sps=sprintsOf(p._id).filter(s=>s.state!=='future');if(!repSprint||!sps.some(s=>s._id===repSprint))repSprint=(sps.find(s=>s.state==='active')||sps[sps.length-1])?._id||'';
  const tabs=[['burndown','Burndown chart'],['velocity','Velocity report'],['cfd','Cumulative flow diagram'],['cycle','Control chart'],['created','Created vs resolved'],['sprintrep','Sprint report']];
  let body='';
  if(repTab==='burndown')body=sps.length?`<div style="margin-bottom:12px"><select id="repSprint" class="sel">${opts(sps.map(s=>[s._id,s.name+(s.state==='active'?' (active)':'')]),repSprint)}</select></div><div class="cardx"><div class="fig bd" data-sprint="${esc(repSprint)}"><svg></svg></div><div class="legend"><span><i style="background:var(--mute)"></i>Guideline</span><span><i style="background:#D7264F"></i>Remaining values</span></div></div>`:'<div class="empty">Start a sprint from the Backlog to see a burndown chart.</div>';
  if(repTab==='velocity'){const cl=sprintsOf(p._id).filter(s=>s.state==='closed').slice(-8);
    body=cl.length?`<div class="cardx"><div class="fig" id="repfig" data-kind="velocity"><svg></svg></div><div class="legend"><span><i style="background:#94A3B8"></i>Commitment</span><span><i style="background:#0F9F6E"></i>Completed</span></div></div>
    <table class="grid" style="margin-top:14px"><thead><tr><th>Sprint</th><th class="num">Commitment</th><th class="num">Completed</th><th class="num">Items done</th></tr></thead><tbody>${cl.map(s=>`<tr><td>${esc(s.name)}</td><td class="num">${velVal(s,'committed',velUnit(cl))}</td><td class="num">${velVal(s,'completed',velUnit(cl))}</td><td class="num">${s.completedCount??0}/${s.committedCount??0}</td></tr>`).join('')}</tbody></table>
    <p class="note">Average velocity: <b>${Math.round(cl.reduce((t,s)=>t+velVal(s,'completed',velUnit(cl)),0)/cl.length)}</b> ${velUnit(cl)} per sprint.${velUnit(cl)==='items'?' Counting items, because these sprints have no point estimates.':''}</p>`:'<div class="empty">The velocity report appears once the first sprint is completed.</div>'}
  if(repTab==='cfd'){const sn=S.snaps.filter(s=>s.project===p._id).sort((a,b)=>a.date<b.date?-1:1);
    body=sn.length>1?`<div class="cardx"><div class="fig" id="repfig" data-kind="cfd" style="height:320px"><svg></svg></div><div class="legend">${statusesOf(p._id).slice().reverse().map(s=>`<span><i style="background:${statusColor(s.name,s.cat)}"></i>${esc(s.name)}</span>`).join('')}</div></div>`:`<div class="empty">The tracker records a daily snapshot of each status from ${esc(fmtD(sn[0]?.date||TODAY))}. The diagram appears from the second day.</div>`}
  if(repTab==='cycle'){const dn=projItems().filter(i=>isDone(i)&&i.completedOn&&i.created);
    const rows=dn.map(i=>{const st=(i.history||[]).find(h=>h.f==='status'&&statusesOf(projOf(i)).find(s=>s.name===h.to)?.cat==='doing');return {i,lead:Math.max(0,diff(i.completedOn,dayOf(i.created))),cycle:st?Math.max(0,diff(i.completedOn,dayOf(st.t))):null}}).sort((a,b)=>a.i.completedOn<b.i.completedOn?1:-1);
    const avg=a=>a.length?(a.reduce((t,x)=>t+x,0)/a.length).toFixed(1):'—';
    body=`<div class="kpis"><div class="kpi"><b>${avg(rows.filter(r=>r.cycle!=null).map(r=>r.cycle))} days</b><span>Average cycle time (started to done)</span></div><div class="kpi"><b>${avg(rows.map(r=>r.lead))} days</b><span>Average lead time (created to done)</span></div><div class="kpi"><b>${rows.length}</b><span>Items measured</span></div></div>
    ${rows.length?`<div class="cardx" style="margin-bottom:14px"><div class="fig" id="repfig" data-kind="control"><svg></svg></div></div><table class="grid stack"><thead><tr><th></th><th>Key</th><th>Title</th><th>Done</th><th class="num">Lead time</th><th class="num">Cycle time</th></tr></thead><tbody>${rows.slice(0,50).map(r=>`<tr class="click" data-open="${esc(r.i.id)}"><td>${IC[r.i.kind]}</td><td class="key">${esc(r.i.key)}</td><td>${esc(r.i.title)}</td><td>${esc(fmtS(r.i.completedOn))}</td><td class="num">${r.lead} d</td><td class="num">${r.cycle??'—'}${r.cycle!=null?' d':''}</td></tr>`).join('')}</tbody></table>`:''}
    <p class="note">Measured for items created in this tracker. Items imported from the sheets have no created date.</p>`}
  if(repTab==='created')body=`<div class="cardx"><div class="fig" data-gcreated="" data-proj="${esc(p._id)}"><svg></svg></div><div class="legend"><span><i style="background:#D7264F"></i>Created</span><span><i style="background:#0F9F6E"></i>Resolved</span></div><p class="note">Last 30 days, running totals.</p></div>`;
  if(repTab==='sprintrep'){const s=S.sprints.find(x=>x._id===repSprint);if(!s)body='<div class="empty">No started sprints yet.</div>';else{const it=all().filter(i=>i.sprint===s._id||(s.state==='closed'&&(i.history||[]).some(h=>h.f==='sprint'&&h.from===s.name)));const dn=it.filter(i=>isDone(i)&&i.sprint===s._id),nd=it.filter(i=>!dn.includes(i));
    body=`<div style="margin-bottom:12px"><select id="repSprint" class="sel">${opts(sps.map(x=>[x._id,x.name]),repSprint)}</select></div><div class="cardx" style="margin-bottom:14px"><div class="fig bd" data-sprint="${esc(s._id)}" style="height:220px"><svg></svg></div></div><h2 style="margin:10px 0">Completed items</h2>${issueTable(dn)}<h2 style="margin:20px 0 10px">Items not completed</h2>${issueTable(nd)}`}}
  return `<div class="tabsx">${tabs.map(([k,l])=>`<button data-rtab="${k}" class="${repTab===k?'on':''}">${l}</button>`).join('')}</div>`+body;
};
function drawReport(){const el=$('#repfig');if(!el)return;const s=el.querySelector('svg'),k=el.dataset.kind,p=P();
  if(k==='velocity'){const cl=sprintsOf(p._id).filter(x=>x.state==='closed').slice(-8),W=el.clientWidth,H=el.clientHeight,m={l:36,r:10,t:14,b:30},u=velUnit(cl),max=Math.max(1,...cl.flatMap(x=>[velVal(x,'committed',u),velVal(x,'completed',u)]));
    const bw=Math.min(180,(W-m.l-m.r)/cl.length),y=v=>H-m.b-(H-m.t-m.b)*v/max;let g='';for(const v of [0,Math.round(max/2),max])g+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line2)"/><text x="${m.l-6}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="var(--mute)">${v}</text>`;
    cl.forEach((x,i)=>{const x0=m.l+i*bw+bw*.15,w=bw*.33;g+=`<rect x="${x0}" y="${y(velVal(x,'committed',u))}" width="${w}" height="${H-m.b-y(velVal(x,'committed',u))}" fill="#94A3B8" rx="2"/><rect x="${x0+w+2}" y="${y(velVal(x,'completed',u))}" width="${w}" height="${H-m.b-y(velVal(x,'completed',u))}" fill="#0F9F6E" rx="2"/><text x="${m.l+i*bw+bw/2}" y="${H-10}" text-anchor="middle" font-size="11" fill="var(--mute)">${esc(x.name.length>12?x.name.slice(0,12)+'…':x.name)}</text>`});s.innerHTML=g;return}
  if(k==='cfd'){const sn=S.snaps.filter(x=>x.project===p._id).sort((a,b)=>a.date<b.date?-1:1),sts=statusesOf(p._id).slice().reverse();let base=sn.map(()=>0);const series=[];
    sts.forEach(st=>{const top=sn.map((x,j)=>base[j]+(x.counts?.[st.name]||0));series.push({pts:top,base:[...base],area:1,color:statusColor(st.name,st.cat)});base=top});lineChart(s,sn.map(x=>fmtS(x.date)),series);return}
  if(k==='control'){const dn=projItems().filter(i=>isDone(i)&&i.completedOn&&i.created).sort((a,b)=>a.completedOn<b.completedOn?-1:1);const W=el.clientWidth,H=el.clientHeight,m={l:36,r:10,t:14,b:28};
    const pts=dn.map(i=>[i.completedOn,Math.max(0,diff(i.completedOn,dayOf(i.created))),i]);const max=Math.max(1,...pts.map(p=>p[1]));const d0=pts[0]?.[0]||TODAY,span=Math.max(1,diff(TODAY,d0));
    const x=d=>m.l+(W-m.l-m.r)*diff(d,d0)/span,y=v=>H-m.b-(H-m.t-m.b)*v/max;let g='';for(const v of [0,Math.round(max/2),max])g+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line2)"/><text x="${m.l-6}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="var(--mute)">${v}d</text>`;
    g+=pts.map(p=>`<circle cx="${x(p[0])}" cy="${y(p[1])}" r="5" fill="#2B5BFF" opacity=".8"><title>${esc(p[2].key)}: ${p[1]} days</title></circle>`).join('');s.innerHTML=g}}

/* ---------- releases ---------- */
V.releases=()=>{const p=P(),vs=(p.versions||[]).map((v,i)=>({...v,i,items:projItems().filter(x=>x.version===v.name)}));
  return tHead(isAdmin()?'<button class="btn pri" id="addVer">Create version</button>':'')+`<table class="grid stack"><thead><tr><th>Version</th><th>Status</th><th>Progress</th><th>Start date</th><th>Release date</th><th>Description</th><th></th></tr></thead><tbody>
  ${vs.map(v=>{const t=v.items.length,c=['todo','doing','done'].map(k=>v.items.filter(x=>catOf(x)===k).length),late=!v.released&&v.date&&v.date<TODAY;
   return `<tr><td><a href="#list" data-verf="${esc(v.name)}"><b>${esc(v.name)}</b></a></td><td>${v.released?'<span class="lz lz-done">Released</span>':late?'<span class="lz lz-red">Overdue</span>':'<span class="lz lz-doing">Unreleased</span>'}</td>
   <td style="min-width:160px"><div class="bar" title="${c[2]} done, ${c[1]} in progress, ${c[0]} to do">${t?`<i style="width:${c[2]/t*100}%;background:#0F9F6E"></i><i style="width:${c[1]/t*100}%;background:#2B5BFF"></i>`:''}</div><span class="note">${c[2]} of ${plural(t,'item')} done</span></td>
   <td>${esc(fmtS(v.start))}</td><td>${esc(fmtS(v.date))}</td><td class="note">${esc(v.desc||'')}</td><td>${isAdmin()?`${v.released?'':`<button class="btn" data-release="${v.i}">Release</button>`}<button class="btn sub" data-editver="${v.i}">•••</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="7"><div class="empty">Versions help you package and schedule releases. Create a version, then set Release on items.</div></td></tr>'}</tbody></table>`};

/* ---------- launch views (LCX Liberty) ---------- */
V.golive=()=>{
  const prods=products().filter(x=>projItems().some(i=>i.product===x&&i.kind==='gate'));const h=health(gateProduct);
  const groups={};for(const i of h.items)(groups[i.team||'Other']??=[]).push(i);
  const noProof=h.items.filter(i=>isDone(i)&&!(i.evidence||'').trim()&&!(i.attachments||[]).length);const ready=!h.crit.length;
  return tHead('',`<div style="display:flex;gap:4px;flex-wrap:wrap">${prods.map(x=>`<button class="btn ${x===gateProduct?'sel':'sub'}" data-gate="${esc(x)}">${esc(x)}</button>`).join('')}</div>`)+`
  <div class="banner" style="border-left:4px solid ${ready?'var(--green)':'var(--red)'};margin-bottom:16px"><h2 style="color:${ready?'var(--green)':'var(--red)'}">${ready?'Ready for Go / No-Go':`Not ready: ${h.crit.length} Critical item${h.crit.length===1?'':'s'} open`}</h2>
  <p class="note" style="margin:4px 0 0">One open Critical gate item means no launch. Status means proof: a link, a screenshot or a confirmation number.${noProof.length?` ${noProof.length} done item${noProof.length===1?' has':'s have'} no evidence recorded.`:''}</p></div>
  ${Object.entries(groups).map(([g,arr])=>`<h3 style="margin:20px 0 6px">${esc(g)} <span class="note">${arr.filter(isDone).length} of ${arr.length} done</span></h3>
  <table class="grid stack"><thead><tr><th style="width:24px"></th><th>Key</th><th>Gate item</th><th>Status</th><th>Owner</th><th>P</th><th>Due</th><th>Evidence</th><th>Sign-off</th></tr></thead><tbody>
  ${arr.map(i=>`<tr class="click" data-open="${esc(i.id)}"><td>${IC.gate}</td><td class="key">${esc(i.key)}</td><td>${esc(i.title)}</td><td>${lz(i.status)}</td><td>${whoHtml(i,22)}</td><td>${IC[i.priority]||''}</td><td>${dueChip(i)}</td>
  <td>${safeUrl(i.evidence)?`<a href="${esc(i.evidence)}" target="_blank" rel="noopener">Link</a>`:(i.evidence||(i.attachments||[]).length?'<span class="note">Recorded</span>':'<span class="note">None</span>')}</td><td>${esc(i.signoff||'')}</td></tr>`).join('')}</tbody></table>`).join('')||'<div class="empty">No launch gate items in this space.</div>'}`;
};
V.workload=()=>{
  const open=projItems().filter(i=>!isDone(i)),wk=addDays(TODAY,7);
  const cnt=arr=>({open:arr.length,late:arr.filter(isLate).length,soon:arr.filter(i=>i.due&&i.due>=TODAY&&i.due<=wk).length,blocked:arr.filter(i=>/block/i.test(i.status)||i.flagged).length,crit:arr.filter(i=>i.priority==='Critical').length,pts:arr.reduce((t,i)=>t+(+i.points||0),0),est:arr.reduce((t,i)=>t+Math.max(0,(+i.estimate||0)-((i.worklog||[]).reduce((s,w)=>s+(+w.hours||0),0))),0),nodate:arr.filter(i=>!i.due).length});
  const people=S.team.map(t=>({name:t.name,role:t.role,...cnt(open.filter(i=>ownedBy(i,t.name)))})).filter(x=>x.open).sort((a,b)=>b.late-a.late||b.open-a.open);
  const depts=[...new Set(open.flatMap(i=>deptsOf(i.team)))].map(d=>({name:d,...cnt(open.filter(i=>deptsOf(i.team).includes(d)))})).sort((a,b)=>b.late-a.late||b.open-a.open);
  const th=n=>`<thead><tr><th>${n}</th><th class="num">Open</th><th class="num">Overdue</th><th class="num">Due in 7 days</th><th class="num">Blocked or flagged</th><th class="num">Critical</th><th class="num">Points</th><th class="num">Remaining estimate</th><th class="num">No date</th><th>Load</th></tr></thead>`;
  const mx=Math.max(1,...people.map(x=>x.open));
  const row=(x,a,pic)=>`<tr class="click" ${a}="${esc(x.name)}"><td><span class="who">${pic?av(x.name,28):''}<span><b>${esc(x.name)}</b>${x.role?`<br><span class="note">${esc(x.role)}</span>`:''}</span></span></td><td class="num">${x.open}</td><td class="num" style="${x.late?'color:var(--red);font-weight:600':''}">${x.late}</td><td class="num">${x.soon}</td><td class="num">${x.blocked}</td><td class="num">${x.crit}</td><td class="num">${x.pts}</td><td class="num">${x.est?hrs(x.est):'—'}</td><td class="num">${x.nodate}</td><td style="width:140px"><div class="bar"><i style="width:${x.open/mx*100}%;background:${x.late?'var(--red)':'var(--blue)'}"></i></div></td></tr>`;
  return `<div class="scroll"><table class="grid stack">${th('Person')}<tbody>${people.map(x=>row(x,'data-person',1)).join('')||'<tr><td colspan="10" class="note">No open work assigned.</td></tr>'}</tbody></table></div>
  ${depts.length?`<h2 style="margin:28px 0 8px">By department</h2><div class="scroll"><table class="grid stack">${th('Department')}<tbody>${depts.map(x=>row(x,'data-deptf',0)).join('')}</tbody></table></div>`:''}`};

const kv=(k,w)=>k.values?.[w];
function weeks(){const s=new Set(extraWeeks);for(const k of S.kpis)Object.keys(k.values||{}).forEach(w=>s.add(w));Object.keys(S.weeknotes).forEach(w=>s.add(w));return [...s].sort()}
function latest(k){const ws=Object.keys(k.values||{}).sort();const w=ws[ws.length-1];return {w,v:w?k.values[w]:null}}
const ragOf=x=>x==null?'':x>=95?'G':x>=70?'A':'R';const ragName={G:'Green',A:'Amber',R:'Red'};
const fmtV=(k,v)=>v==null?'':(k.money?'$':'')+nf.format(v);
function spark(k,ws){const v=ws.map(w=>kv(k,w)).filter(x=>x!=null);if(v.length<2)return'';const mx=Math.max(...v,k.target||0)||1,W=90,H=24;
  return `<svg width="${W}" height="${H}" aria-hidden="true">${k.target?`<line x1="0" x2="${W}" y1="${H-H*k.target/mx}" y2="${H-H*k.target/mx}" stroke="var(--line2)" stroke-dasharray="2 2"/>`:''}<polyline fill="none" stroke="var(--blue)" stroke-width="1.6" points="${v.map((x,i)=>(i*W/(v.length-1)).toFixed(1)+','+(H-1-(H-2)*x/mx).toFixed(1)).join(' ')}"/></svg>`}
V.weekly=()=>{const ws=weeks();
  const table=sec=>{const ks=S.kpis.filter(k=>k.section===sec).sort((a,b)=>a.order-b.order);
    return `<div class="scroll"><table class="grid"><thead><tr><th>What we track</th><th>Owner</th><th class="num">Baseline</th><th class="num">Target</th><th class="num">Latest</th><th class="num">%</th><th>RAG</th><th>Trend</th>${ws.map(w=>`<th class="num">${esc(fmtS(w))}</th>`).join('')}</tr></thead><tbody>
    ${ks.map(k=>{const l=latest(k),x=k.target&&l.v!=null?Math.round(l.v/k.target*100):null,r=ragOf(x);
    return `<tr><td><b>${esc(k.name)}</b><br><span class="note">${esc(k.source)}</span></td><td>${esc(k.owner)}</td><td class="num">${fmtV(k,k.baseline)}</td><td class="num">${fmtV(k,k.target)}</td><td class="num"><b>${fmtV(k,l.v)}</b></td><td class="num">${x==null?'':x+'%'}</td><td>${r?`<span class="rag ${r}">${ragName[r]}</span>`:''}</td><td>${spark(k,ws)}</td>
    ${ws.map(w=>`<td class="num"><input class="cell" data-kpi="${esc(k._id)}" data-week="${esc(w)}" value="${kv(k,w)??''}" inputmode="decimal" aria-label="${esc(k.name)} week of ${esc(fmtS(w))}" ${canWrite()?'':'disabled'}></td>`).join('')}</tr>`}).join('')}</tbody></table></div>`};
  const okr=S.okrs.slice().sort((a,b)=>a.ref.localeCompare(b.ref,undefined,{numeric:true}));
  return tHead(`<button class="btn" id="addWeek">Add next week</button><button class="btn pri" id="copyPost">Copy Monday post</button>`,`<h2>LCX Liberty DEX</h2>`)+
  `<p class="note" style="margin:-8px 0 14px">Click a cell to type. Leave it blank if a number is missing. Green 95% of target or better, amber 70 to 95%, red below 70%.</p>
  <h2 style="margin:8px 0">Results against the 14 December target</h2>${table('result')}<h2 style="margin:28px 0 8px">Work done each week</h2>${table('work')}
  <h2 style="margin:28px 0 8px">Notes on the week</h2><div class="fg">${ws.slice(-4).reverse().map(w=>`<label class="w">Week of ${esc(fmtD(w))}<textarea rows="2" data-wnote="${esc(w)}">${esc(S.weeknotes[w]?.text||'')}</textarea></label>`).join('')}</div>
  <h2 style="margin:28px 0 8px">Quarter OKRs</h2><table class="grid stack"><thead><tr><th>Ref</th><th>Key result</th><th>Owner</th><th class="num">12 Oct</th><th class="num">14 Dec</th><th class="num">Current</th><th class="num">%</th><th>RAG</th><th>Status</th></tr></thead><tbody>
  ${okr.map(o=>{const t=o.t2??o.t1,x=t&&o.current!=null?Math.round(o.current/t*100):null,r=ragOf(x);return `<tr><td class="key">${esc(o.ref)}</td><td>${esc(o.kr)}${o.note?`<br><span class="note">${esc(o.note)}</span>`:''}</td><td>${esc(o.owner)}</td><td class="num">${o.t1??''}</td><td class="num">${o.t2??''}</td>
  <td class="num"><input class="cell" style="width:70px" data-okr="${esc(o._id)}" value="${o.current??''}" inputmode="decimal" aria-label="Current for ${esc(o.ref)}"></td><td class="num">${x==null?'':x+'%'}</td><td>${r?`<span class="rag ${r}">${ragName[r]}</span>`:''}</td>
  <td><select class="stsel lz-${o.status==='Done'?'done':o.status==='In progress'?'doing':'todo'}" data-okrst="${esc(o._id)}" aria-label="Status">${opts(['Not started','In progress','Done'],o.status)}</select></td></tr>`}).join('')}</tbody></table>`};
function mondayPost(){const ws=weeks(),lw=ws.filter(w=>S.kpis.some(k=>kv(k,w)!=null)).pop();let t=`LCX Liberty DEX · week of ${fmtD(lw)}\n`;
  for(const k of S.kpis.filter(k=>k.section==='result'&&k.target).sort((a,b)=>a.order-b.order)){const v=kv(k,lw),ix=ws.indexOf(lw),pv=ix>0?kv(k,ws[ix-1]):null;
    if(v==null){t+=`${k.name}: blank\n`;continue}const x=Math.round(v/k.target*100),ch=pv!=null?v-pv:null;
    t+=`${k.name}: ${fmtV(k,v)} (target ${fmtV(k,k.target)}, ${x}%, ${ragName[ragOf(x)]})${ch!=null?` ${ch>=0?'▲ +':'▼ '}${fmtV(k,ch)} vs last week`:''}\n`}
  if(S.weeknotes[lw]?.text)t+=`\nNotes: ${S.weeknotes[lw].text}\n`;return t}
function statusUpdate(){const p=P();let t=`${p.name} status · ${fmtD(TODAY)}\n`;
  if(p.launches)for(const l of S.launches.filter(l=>l.product&&l.target&&l.target>=TODAY).sort((a,b)=>a.target<b.target?-1:1)){const h=health(l.product);
    t+=`\n${l.name} (${l.code}), target ${fmtD(l.target)}, ${diff(l.target,TODAY)} days left\n${h.done} of ${h.items.length} gate items done. ${h.late.length} overdue, ${h.soon.length} due this week, ${h.crit.length} Critical open, ${h.blocked.length} blocked.\n`;
    if(h.late.length)t+=`Overdue: ${h.late.map(i=>`${i.key} ${i.title} (${i.owner})`).join('; ')}\n`}
  const sp=activeSprint();if(sp){const si=projItems().filter(i=>i.sprint===sp._id);t+=`\n${sp.name}: ${si.filter(isDone).length} of ${si.length} items done, ends ${fmtD(sp.end)}.${sp.goal?' Goal: '+sp.goal:''}\n`}
  const bl=projItems().filter(i=>(/block/i.test(i.status)||i.flagged)&&!isDone(i));if(bl.length)t+=`\nBlocked or flagged: ${bl.map(i=>`${i.key} ${i.title} (${i.owner})${i.blockedReason?' by '+i.blockedReason:''}`).join('; ')}\n`;
  const od=S.decisions.filter(d=>(d.project||'lib')===p._id&&!d.answer);if(od.length)t+=`\nDecisions needed: ${od.map(d=>`${d.ref} ${d.question} (${d.owner})`).join('; ')}\n`;return t}

V.decisions=()=>tHead(canWrite()?`<button class="btn pri" id="addDec">Log a decision</button>`:'')+`<table class="grid stack"><thead><tr><th>Ref</th><th>What needs deciding</th><th>If not decided</th><th>Owner</th><th>Answer</th><th></th></tr></thead><tbody>
  ${S.decisions.filter(d=>(d.project||'lib')===curProj).sort((a,b)=>(!!a.answer-!!b.answer)||a.ref.localeCompare(b.ref,undefined,{numeric:true})).map(d=>`<tr><td class="key">${esc(d.ref)}</td><td>${esc(d.question)}</td><td class="note">${esc(d.impact)}</td><td>${esc(d.owner)}</td><td>${d.answer?esc(d.answer):'<span class="lz lz-red">Open</span>'}</td><td>${canWrite()?`<button class="btn sub" data-editdec="${esc(d._id)}">Edit</button>`:''}</td></tr>`).join('')||'<tr><td colspan="6"><div class="empty">No decisions logged.</div></td></tr>'}</tbody></table>`;
V.pages=()=>{const cats={};for(const d of S.docs.filter(d=>(d.project||'lib')===curProj))(cats[d.category||'Other']??=[]).push(d);
  return tHead(canWrite()?`<button class="btn pri" id="addDoc">Add a page link</button>`:'')+(Object.entries(cats).sort().map(([c,a])=>`<h3 style="margin:18px 0 6px">${esc(c)}</h3><table class="grid stack"><thead><tr><th>Page</th><th>Owner</th><th>Updated</th><th>Status</th><th>Purpose</th><th></th></tr></thead><tbody>
  ${a.map(d=>`<tr><td>${safeUrl(d.link)?`<a href="${esc(d.link)}" target="_blank" rel="noopener">${esc(d.name)}</a>`:esc(d.name)}</td><td>${esc(d.owner)}</td><td>${esc(d.updated)}</td><td><span class="lz lz-${d.status==='Active'?'doing':d.status==='Completed'?'done':'todo'}">${esc(d.status||'—')}</span></td><td class="note">${esc(d.purpose)}</td><td>${canWrite()?`<button class="btn sub" data-editdoc="${esc(d._id)}">Edit</button>`:''}</td></tr>`).join('')}</tbody></table>`).join('')||'<div class="empty">No pages yet. Link your specs, plans and reviews here.</div>')};

/* ---------- workspace settings ---------- */
const AUTO0={testMode:true,testTo:'vikash@lcx.com',digestOn:false,intakeOn:false,inbox:'vikash@lcx.com',admins:['vikash@lcx.com','anurag@lcx.com']};
const auto=()=>({...AUTO0,...(S.auto||{})});
V.settings=()=>{const p=P(),ad=isAdmin();if(!wfDraft||wfDraft.pid!==p._id)wfDraft={pid:p._id,rows:statusesOf(p._id).map(s=>({...s,orig:s.name}))};
  const used=n=>projItems().filter(i=>i.status===n).length,a=auto();
  const tabs=[['details','Details'],['workflow','Workflow and board'],['components','Components'],['access','Access'],['automation','Automation']];if(ad)tabs.push(['data',window.LCX?'Import data':'Export data']);
  let body='';
  if(setTab==='details')body=`<section class="cardx" style="max-width:640px"><div class="fg"><label class="req">Name<input id="ps_name" value="${esc(p.name)}" ${ad?'':'disabled'}></label><label>Key<input value="${esc(p.key)}" disabled></label><label>Workspace lead<input id="ps_lead" list="dl_team" value="${esc(p.lead||'')}" ${ad?'':'disabled'}></label><label>Colour<input id="ps_color" type="color" value="${esc(p.color||'#2B5BFF')}" ${ad?'':'disabled'}></label><label class="w">Workspace icon<span style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-weight:400"><span class="ptitle" style="margin:0">${spIcon(p)}</span>${ad?`<button type="button" class="btn ${p.icon==='letters'?'sel':''}" data-spicon="letters">Letters</button><button type="button" class="btn ${!p.icon||p.icon===LCX_MARK?'sel':''}" data-spicon="lcx"><img src="${LCX_MARK}" alt="" style="width:16px;height:16px"> LCX logo</button>${window.LCX||typeof assets!=='undefined'&&assets?`<button type="button" class="btn ${p.icon&&p.icon.startsWith('blob:')?'sel':''}" data-spicon="upload">Upload image</button><input type="file" id="spIconFile" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden>`:''}`:''}</span></label><label class="w">Description<textarea id="ps_desc" rows="3" ${ad?'':'disabled'}>${esc(p.description||'')}</textarea></label></div>${ad?'<button class="btn pri" id="ps_save">Save</button>':''}</section>`;
  if(setTab==='workflow')body=`<section class="cardx" style="max-width:820px"><p class="note">Statuses in board order. Category decides what counts as started and done. A column limit turns the board column red when it holds more items.</p>
   <div class="wf">${wfDraft.rows.map((s,i)=>`<div style="display:grid;grid-template-columns:minmax(0,1fr) 130px 90px auto auto auto;gap:6px;margin-bottom:6px;align-items:center"><input data-wfname="${i}" value="${esc(s.name)}" aria-label="Status name" ${ad?'':'disabled'}><select data-wfcat="${i}" aria-label="Category" ${ad?'':'disabled'}>${opts([['todo','To Do'],['doing','In Progress'],['done','Done']],s.cat)}</select><input data-wfwip="${i}" type="number" min="0" placeholder="No limit" value="${esc(s.wip||'')}" aria-label="Column limit" ${ad?'':'disabled'}>
   ${ad?`<button class="btn sub" data-wfup="${i}" aria-label="Move up">↑</button><button class="btn sub" data-wfdown="${i}" aria-label="Move down">↓</button><button class="btn sub danger" data-wfdel="${i}" aria-label="Remove" title="${used(s.orig||s.name)} items">✕</button>`:''}</div>`).join('')}</div>
   ${ad?`<div style="display:flex;gap:8px;margin-top:8px"><button class="btn" id="wfAdd">Add status</button><button class="btn pri" id="wfSave">Save workflow</button></div><p class="note">Renaming a status moves its items with it. A status still holding items cannot be removed.</p>`:''}</section>`;
  if(setTab==='components')body=`<section class="cardx" style="max-width:640px"><p class="note">Parts of the product, such as Frontend, Smart contracts or Landing page.</p><textarea class="area" id="ps_comps" rows="3" placeholder="Comma separated" ${ad?'':'disabled'}>${esc((p.components||[]).join(', '))}</textarea>${ad?'<button class="btn pri" id="ps_compsSave" style="margin-top:8px">Save components</button>':''}</section>`;
  if(setTab==='data'&&window.LCX)body=`<section class="cardx" style="max-width:720px"><h2>Import from the claude.ai version</h2><p>Choose the export file you downloaded from LCX Helm on claude.ai (Workworkspace settings → Export data). Every workspace, item, sprint, comment, filter, dashboard and attached file is copied in. Records that already exist here are replaced, not duplicated, so it's safe to import again.</p><div style="display:flex;gap:8px;margin-top:12px"><button class="btn pri" id="importPick">Choose export file</button><input type="file" id="importFile" accept=".json,application/json" hidden></div><p class="note" id="importMsg" style="margin-top:8px">${esc(window.__importMsg||'')}</p></section>`;
  else if(setTab==='data')body=`<section class="cardx" style="max-width:720px"><h2>Export everything</h2><p>Downloads one file with every workspace, item, sprint, comment, filter, dashboard, report snapshot and attached file. Use it to move LCX Helm to its own LCX web address. The import script in the LCX Helm project reads this file.</p><p class="note">Export on the day you switch over, so nothing made after the export is left behind.</p><div style="display:flex;gap:8px;margin-top:12px"><button class="btn pri" id="exportAll">Download export</button></div><p class="note" id="exportMsg" style="margin-top:8px"></p></section>`;
  if(setTab==='access'&&window.LCX)body=`<section class="cardx" style="max-width:720px"><p>Everyone signs in with their own account. Admins invite people and set their roles on the <a href="#people">People</a> page. Every sign-in needs a password and a two-factor code, or an LCX Google account plus the code.</p></section>`;
  else if(setTab==='access')body=`<section class="cardx" style="max-width:720px"><p>Access follows the Share settings on claude.ai: <b>Can edit</b> is Admin, <b>Can contribute</b> is Member, <b>Can view</b> is Viewer. <a href="#people">See people and roles</a>.</p><p class="note">Your role: ${esc(role)}</p></section>`;
  if(setTab==='automation')body=`<div class="banner" style="margin-bottom:16px;border-left:4px solid var(--amber)"><b>Paused.</b> No scheduled jobs are running. These rules are ready to switch on later.</div><div class="cards">
   <section class="rule"><div style="display:flex;justify-content:space-between"><h2>Daily email reminder</h2><span class="lz lz-todo">Off</span></div><div class="step"><i style="background:#6E5DC6">⏱</i><div><b>When</b><br><span class="note">Every day, about 10:00 AM IST</span></div></div><div class="step"><i style="background:#2B5BFF">?</i><div><b>If</b><br><span class="note">A person owns items that are overdue, due today or tomorrow</span></div></div><div class="step"><i style="background:#0F9F6E">✉</i><div><b>Then</b><br><span class="note">Email that person one list${a.testMode?` (test mode: only to ${esc(a.testTo)})`:''}</span></div></div></section>
   <section class="rule"><div style="display:flex;justify-content:space-between"><h2>Create item from email</h2><span class="lz lz-todo">Off</span></div><div class="step"><i style="background:#6E5DC6">✉</i><div><b>When</b><br><span class="note">An email reaches ${esc(a.inbox)} with a subject starting Task:</span></div></div><div class="step"><i style="background:#2B5BFF">?</i><div><b>If</b><br><span class="note">It comes from an admin: ${esc(a.admins.join(', '))}</span></div></div><div class="step"><i style="background:#0F9F6E">+</i><div><b>Then</b><br><span class="note">Create an item with owner, due date, priority and product read from the email</span></div></div></section>
   <section class="rule"><div style="display:flex;justify-content:space-between"><h2>In-app notifications</h2><span class="lz lz-done">On</span></div><div class="step"><i style="background:#6E5DC6">@</i><div><b>When</b><br><span class="note">Someone mentions you, or changes or comments on work you're watching</span></div></div><div class="step"><i style="background:#0F9F6E">🔔</i><div><b>Then</b><br><span class="note">It appears under the bell</span></div></div></section></div>`;
  return (ad?'':'<div class="banner" style="margin-bottom:14px">Only admins can change workspace settings.</div>')+`<div class="tabsx">${tabs.map(([k,l])=>`<button data-settab="${k}" class="${setTab===k?'on':''}">${l}</button>`).join('')}</div>${body}<datalist id="dl_team">${S.team.map(t=>`<option value="${esc(t.name)}">`).join('')}</datalist>`};
