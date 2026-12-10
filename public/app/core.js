/* ===== core: utilities, state, data rules, JQL ===== */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const isoOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parseISO=s=>{const[y,m,d]=String(s).slice(0,10).split('-').map(Number);return new Date(y,m-1,d)};
const TODAY=isoOf(new Date());
const addDays=(s,n)=>{const d=parseISO(s);d.setDate(d.getDate()+n);return isoOf(d)};
const diff=(a,b)=>Math.round((parseISO(a)-parseISO(b))/864e5);
const dayOf=t=>t?isoOf(new Date(t)):null;
const fmtD=s=>s?parseISO(s).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'}):'';
const fmtS=s=>s?parseISO(s).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'';
const fmtL=s=>s?parseISO(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const ago=t=>{const m=Math.round((Date.now()-new Date(t))/6e4);return m<1?'just now':m<60?m+' minutes ago':m<1440?Math.round(m/60)+' hours ago':Math.round(m/1440)+' days ago'};
const nf=new Intl.NumberFormat('en-US');
const safeUrl=u=>/^https:\/\//i.test(u||'')?u:null;
const blobUrl=id=>window.LCX?LCX.blobUrl(id):'/_blob/'+encodeURIComponent(id);
const LCX_MARK='brand/lcx-mark.svg';
// every space shows the LCX logo unless an admin picks letters or uploads its own image
const spImg=p=>!p||!p.icon?LCX_MARK:p.icon==='letters'?'':p.icon.startsWith('blob:')?blobUrl(p.icon.slice(5)):p.icon;
const spIcon=p=>spImg(p)?`<span class="spav img"><img src="${esc(spImg(p))}" alt=""></span>`:`<span class="spav" style="background:${esc((p&&p.color)||'#1868DB')}">${esc(((p&&p.key)||'').slice(0,2))}</span>`;
const ls={get(k,d){try{const v=localStorage.getItem('lcx.'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('lcx.'+k,JSON.stringify(v))}catch(e){}}};
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const csv=s=>(Array.isArray(s)?s:String(s||'').split(',')).map(x=>String(x).trim()).filter(Boolean);
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const hrs=h=>{h=+h||0;const d=Math.floor(h/8),r=Math.round((h-d*8)*10)/10;return h?((d?d+'d ':'')+(r?r+'h':'')).trim():'0h'};
const parseHrs=s=>{s=String(s||'').trim().toLowerCase();if(!s)return null;let t=0,ok=false;for(const m of s.matchAll(/(\d+(?:\.\d+)?)\s*([wdhm]?)/g)){ok=true;const v=+m[1];t+=m[2]==='w'?v*40:m[2]==='d'?v*8:m[2]==='m'?v/60:v}return ok?Math.round(t*100)/100:null};

const PRI=['Critical','High','Normal','Low'];
const KINDS={epic:'Epic',story:'Story',task:'Task',bug:'Bug',gate:'Launch gate',subtask:'Subtask'};
const LINKS={blocks:['blocks','is blocked by'],relates:['relates to','relates to'],duplicates:['duplicates','is duplicated by'],clones:['clones','is cloned by']};
const DEFST=[{id:'s1',name:'Not started',cat:'todo'},{id:'s2',name:'In progress',cat:'doing'},{id:'s3',name:'Blocked',cat:'doing'},{id:'s4',name:'In review',cat:'doing'},{id:'s5',name:'Done',cat:'done'}];
const CATN={todo:'To Do',doing:'In Progress',done:'Done'};
const DMAP={'product':'Product','engineering':'Engineering','design':'Design','quality check':'QA','qa':'QA','security':'Security','compliance':'Compliance','marketing':'Marketing','bd':'BD','partnerships':'BD','liquidity':'BD','customer success':'Customer Success','operations':'Operations','program management':'Program Management','leadership':'Leadership','growth':'Growth'};
const deptsOf=t=>[...new Set((t||'').split('/').map(x=>DMAP[x.trim().toLowerCase()]||x.trim()).filter(Boolean))];

/* icons */
const sq=(c,inner,l)=>`<svg class="ic" width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="${l}"><rect width="16" height="16" rx="3" fill="${c}"/>${inner}</svg>`;
const IC={
 epic:sq('#BF63F3','<path d="M9 2.8L4.6 9h3l-.8 4.2L11.4 7h-3z" fill="#fff"/>','Epic'),
 story:sq('#82B536','<path d="M5 3.5h6v9l-3-2.2-3 2.2z" fill="#fff"/>','Story'),
 task:sq('#4688EC','<path d="M4.5 8.3l2.3 2.3 4.7-4.9" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>','Task'),
 bug:sq('#E2483D','<circle cx="8" cy="8" r="3.2" fill="#fff"/>','Bug'),
 gate:sq('#2898BD','<path d="M5.2 3.5v9.2M5.2 4h6l-1.6 2.3 1.6 2.3h-6" stroke="#fff" stroke-width="1.6" fill="none" stroke-linejoin="round"/>','Launch gate'),
 subtask:sq('#4688EC','<rect x="3.5" y="3.5" width="5" height="5" rx="1" fill="none" stroke="#fff" stroke-width="1.4"/><rect x="7.5" y="7.5" width="5" height="5" rx="1" fill="#fff"/>','Subtask'),
 Critical:'<svg class="ic" width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="Critical"><path d="M3.5 9l4.5-4 4.5 4M3.5 13l4.5-4 4.5 4" stroke="#C9372C" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
 High:'<svg class="ic" width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="High"><path d="M3.5 10.5l4.5-4.5 4.5 4.5" stroke="#E2483D" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
 Normal:'<svg class="ic" width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="Normal"><path d="M3.5 6h9M3.5 10h9" stroke="#D97008" stroke-width="2" stroke-linecap="round"/></svg>',
 Low:'<svg class="ic" width="16" height="16" viewBox="0 0 16 16" role="img" aria-label="Low"><path d="M3.5 6l4.5 4.5 4.5-4.5" stroke="#1D7AFC" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
 flag:'<svg class="ic flag" width="14" height="14" viewBox="0 0 16 16" role="img" aria-label="Flagged"><path d="M3.5 15V2M3.5 2.5h9l-2 3 2 3h-9" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
 star:'<svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="currentColor"/></svg>',
 staro:'<svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
};
const svg=(d,s=16)=>`<svg width="${s}" height="${s}" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const NI={foryou:'<circle cx="9" cy="6" r="3"/><path d="M3 16c0-3.3 2.7-5 6-5s6 1.7 6 5"/>',recent:'<circle cx="9" cy="9" r="7"/><path d="M9 5v4l3 2"/>',starred:'<path d="M9 2l2.1 4.4 4.9.7-3.5 3.4.8 4.8L9 13l-4.3 2.3.8-4.8L2 7.1l4.9-.7z"/>',
 spaces:'<rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="10" y="2" width="6" height="6" rx="1.5"/><rect x="2" y="10" width="6" height="6" rx="1.5"/><rect x="10" y="10" width="6" height="6" rx="1.5"/>',
 filters:'<path d="M2 3h14l-5.5 6.5V15l-3-1.5V9.5z"/>',dashboards:'<rect x="2" y="2" width="6" height="8" rx="1"/><rect x="10" y="2" width="6" height="5" rx="1"/><rect x="10" y="9" width="6" height="7" rx="1"/><rect x="2" y="12" width="6" height="4" rx="1"/>',
 people:'<circle cx="6" cy="6" r="3"/><path d="M1 16c0-3 2-5 5-5s5 2 5 5M12 3a3 3 0 010 6M14 11c2 .6 3 2.4 3 5"/>'};

/* state */
const S={issues:new Map(),projects:[],sprints:[],filters:[],dashboards:[],launches:[],kpis:[],okrs:[],decisions:[],docs:[],comments:[],weeknotes:{},team:[],auto:null,log:[],snaps:[],links:[],loaded:{}};
let db=null,user=null,assets=null,myId=null,role='member';
const F0={q:'',product:'',launch:'',owner:'',dept:'',priority:'',kind:'',label:'',comp:'',version:'',sprint:'',epic:'',overdue:false,mine:false,hideDone:false,flagged:false,recent:false};
let F=Object.assign({...F0},ls.get('filters',{}));
let sortBy=ls.get('sort',{k:'key',d:-1}),groupBy=ls.get('group',''),swim=ls.get('swim',''),listCols=ls.get('cols',['type','key','title','status','owner','priority','due','points','parent']);
let curProj=ls.get('proj','lib'),homeProduct=ls.get('homeProduct',''),gateProduct=ls.get('gateProduct','Wallet'),boardMode=ls.get('boardMode','sprint'),repTab=ls.get('repTab','burndown'),repSprint='',fyTab=ls.get('fyTab','worked'),setTab='details',epicPanel=ls.get('epicPanel',false),calMonth=TODAY.slice(0,7);
let extraWeeks=[],openId=null,itab='all',wfDraft=null,selected=new Set(),jqlText=ls.get('jql',''),jqlMode=ls.get('jqlMode','basic'),editDesc=false,curDash='';
const names={};
function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>t.style.display='none',3400)}

/* spaces and workflow */
const DEFPROJ={_id:'lib',key:'LIB',name:'LCX Liberty',lead:'Vikash Kumar Das',color:'#1868DB',statuses:DEFST,components:[],versions:[],launches:true};
const projs=()=>S.projects.length?S.projects:[DEFPROJ];
const projById=id=>S.projects.find(p=>p._id===id)||(id==='lib'?DEFPROJ:null);
const P=()=>projById(curProj)||projs()[0];
const projOf=it=>it.project||'lib';
const inProj=it=>projOf(it)===P()._id;
const statusesOf=pid=>{const p=projById(pid);return p?.statuses?.length?p.statuses:DEFST};
const catOf=it=>statusesOf(projOf(it)).find(s=>s.name===it.status)?.cat||(it.status==='Done'?'done':'todo');
const isDone=it=>catOf(it)==='done';
const firstOf=(pid,cat)=>statusesOf(pid).find(s=>s.cat===cat)?.name||statusesOf(pid)[0].name;
const lzc=(name,cat)=>/block/i.test(name)?'red':/review|qa|test/i.test(name)?'purple':cat;
const lz=(s,pid=curProj)=>{const c=statusesOf(pid).find(x=>x.name===s)?.cat||(s==='Done'?'done':'todo');return `<span class="lz lz-${lzc(s,c)}">${esc(s)}</span>`};
const all=()=>[...S.issues.values()];
const projItems=()=>all().filter(inProj);
const isLate=it=>!isDone(it)&&it.due&&it.due<TODAY;
const products=()=>[...new Set(projItems().map(i=>i.product).filter(Boolean))].sort();
const sprintsOf=pid=>S.sprints.filter(s=>s.project===pid).sort((a,b)=>(a.order||0)-(b.order||0)||(a.start||'').localeCompare(b.start||''));
const activeSprint=(pid=curProj)=>sprintsOf(pid).find(s=>s.state==='active');
const epicsOf=pid=>all().filter(i=>i.kind==='epic'&&projOf(i)===pid);
const childrenOf=id=>all().filter(i=>i.parent===id);
const spName=id=>S.sprints.find(s=>s._id===id)?.name||'';

/* people */
const meName=()=>ls.get('me','');
const member=tok=>{const t=(tok||'').toLowerCase();return S.team.find(m=>m.name.toLowerCase()===t||(m.aliases||[]).some(a=>a.toLowerCase()===t))};
const fullName=tok=>member(tok)?.name||tok;
const ownedBy=(it,n)=>{if(!n)return false;const m=member(n);const a=[n,...(m?.aliases||[])].map(x=>x.toLowerCase());return (it.owners||[]).some(o=>a.includes(o.toLowerCase()))};
const splitOwners=s=>(s||'').split(/[\/,]| and /).map(x=>x.trim()).filter(x=>x&&x.toLowerCase()!=='to confirm');
const COL=['#1868DB','#6E5DC6','#1F845A','#C9372C','#B65C02','#0B7A8A','#AE4787','#5B7F24','#2D5AB6','#943D73'];
const hash=s=>[...s].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7);
const ini=n=>n.split(/\s+/).filter(Boolean).map(w=>w[0]).join('').slice(0,2).toUpperCase();
const av=(n,sz=24)=>{n=n?fullName(n):'';return n?`<span class="av" style="width:${sz}px;height:${sz}px;background:${COL[hash(n)%COL.length]};font-size:${Math.round(sz*.4)}px" title="${esc(n)}">${esc(ini(n))}</span>`:`<span class="av none" style="width:${sz}px;height:${sz}px" title="Unassigned">${svg('<circle cx="9" cy="7" r="3"/><path d="M3.5 16c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5"/>',Math.round(sz*.7))}</span>`};
const whoHtml=(it,sz=24)=>{const o=it.owners||[];return o.length?`<span class="who">${av(o[0],sz)}<span>${esc(fullName(o[0]))}${o.length>1?` <span class="note">+${o.length-1}</span>`:''}</span></span>`:`<span class="who">${av('',sz)}<span class="note">${esc(it.owner||'Unassigned')}</span></span>`};
async function resolveNames(ids){ids=[...new Set(ids.filter(i=>i&&!(i in names)))];if(!ids.length||!user)return;ids.forEach(i=>names[i]='');try{const ps=await user.profiles(ids);for(const i of ids)names[i]=ps?.[i]?.name||'';if(openId)renderIssue();renderBell()}catch(e){}}
const linkName=id=>S.links.find(l=>l._id===id)?.name;
const who=id=>linkName(id)||names[id]||(id===myId&&meName())||'Someone';
const watching=(it,n)=>!!n&&((it.watchers||[]).includes(n)||ownedBy(it,n)||it.reporter===n);

/* stars and recent (per person, this browser) */
const starKey=()=>'stars.'+(meName()||'anon');
const stars=()=>ls.get(starKey(),{spaces:[],filters:[],items:[],dashboards:[]});
const isStar=(t,id)=>(stars()[t]||[]).includes(id);
function toggleStar(t,id){const s=stars();s[t]=s[t]||[];s[t]=s[t].includes(id)?s[t].filter(x=>x!==id):[...s[t],id];ls.set(starKey(),s);render()}
const starBtn=(t,id)=>`<button class="star ${isStar(t,id)?'on':''}" data-star="${t}" data-sid="${esc(id)}" aria-label="${isStar(t,id)?'Remove star':'Star'}">${isStar(t,id)?IC.star:IC.staro}</button>`;
function pushRecent(type,id){const r=ls.get('recent',[]).filter(x=>!(x.type===type&&x.id===id));r.unshift({type,id,at:nowISO()});ls.set('recent',r.slice(0,40))}

/* permissions and saving */
const canWrite=()=>role!=='viewer';const isAdmin=()=>role==='admin';
const queues={};
function put(path,data){if(!db){toast('Not connected, change not saved');return false}if(!canWrite()){toast('You have view-only access');return false}
  queues[path]=(queues[path]||Promise.resolve()).then(()=>db.doc(path).set(data)).catch(e=>toast('Could not save: '+(e?.message||e)));return true}
function remove(path){if(!db||!canWrite())return;queues[path]=(queues[path]||Promise.resolve()).then(()=>db.doc(path).delete()).catch(e=>toast('Could not delete: '+(e?.message||e)))}
const strip=o=>{const c={...o};delete c.id;delete c._id;return c};
const nowISO=()=>new Date().toISOString();
const TRACK=['status','priority','owner','due','start','title','product','launch','kind','sprint','parent','points','version','flagged','labels','project','estimate'];
const showVal=(k,v)=>k==='sprint'?(spName(v)||'Backlog'):k==='parent'?(S.issues.get(v)?.key||'None'):k==='flagged'?(v?'Flagged':'Not flagged'):k==='project'?(projById(v)?.name||v):Array.isArray(v)?v.join(', '):v??'';
function patchIssue(id,ch,quiet){
  const it=S.issues.get(id);if(!it)return;if(!canWrite())return toast('You have view-only access');
  const wasDone=isDone(it),nowDone=isDone({...it,...ch});
  if(nowDone&&!wasDone&&!it.completedOn)ch.completedOn=TODAY;if(!nowDone&&wasDone)ch.completedOn=null;
  if('owner'in ch)ch.owners=splitOwners(ch.owner);
  const hist=[...(it.history||[])];
  for(const k of TRACK)if(k in ch&&JSON.stringify(it[k]??'')!==JSON.stringify(ch[k]??''))hist.push({t:nowISO(),by:myId,f:k,from:String(showVal(k,it[k])),to:String(showVal(k,ch[k]))});
  const next={...it,...ch,history:hist.slice(-60),updated:nowISO()};
  S.issues.set(id,next);put('issues/'+id,strip(next));if(!quiet){render();if(openId===id)renderIssue()}
}
function nextKey(pid){const p=projById(pid)||DEFPROJ,K=p.key;const re=new RegExp('^'+K+'-(\\d+)$');const n=Math.max(0,...all().map(i=>+((i.key||'').match(re)?.[1]||0)))+1;return {key:K+'-'+n,id:(p._id+'-'+n).toLowerCase()}}
function createIssue(fields){
  if(!canWrite()){toast('You have view-only access');return null}const pid=fields.project||curProj;const {key,id}=nextKey(pid);
  const it={id,key,project:pid,kind:'task',title:'',product:'',launch:'',team:'',owner:'',owners:[],priority:'Normal',status:firstOf(pid,'todo'),due:null,start:null,dueNote:'',baseline:null,completedOn:null,evidence:'',signoff:'',dependency:'',notes:'',gateRefs:[],labels:[],components:[],version:'',sprint:'',parent:'',points:null,estimate:null,worklog:[],links:[],flagged:false,watchers:meName()?[meName()]:[],attachments:[],created:nowISO(),updated:nowISO(),history:[],createdBy:myId,reporter:meName(),...fields};
  it.owners=splitOwners(it.owner);if(it.due&&!it.baseline&&it.kind==='gate')it.baseline=it.due;S.issues.set(id,it);put('issues/'+id,strip(it));return it}

/* basic filters */
function pass(it){
  if(F.q){const q=F.q.toLowerCase();if(!(it.title+' '+it.key+' '+(it.notes||'')+' '+(it.owner||'')+' '+(it.labels||[]).join(' ')).toLowerCase().includes(q))return false}
  if(F.product&&it.product!==F.product)return false;if(F.launch&&it.launch!==F.launch)return false;
  if(F.owner&&!ownedBy(it,F.owner))return false;if(F.priority&&it.priority!==F.priority)return false;
  if(F.dept&&!deptsOf(it.team).includes(F.dept))return false;if(F.kind&&it.kind!==F.kind)return false;
  if(F.label&&!(it.labels||[]).includes(F.label))return false;if(F.comp&&!(it.components||[]).includes(F.comp))return false;
  if(F.version&&it.version!==F.version)return false;if(F.sprint&&(F.sprint==='none'?!!it.sprint:it.sprint!==F.sprint))return false;
  if(F.epic&&it.parent!==F.epic)return false;if(F.flagged&&!it.flagged)return false;
  if(F.recent&&!(it.updated&&it.updated>=new Date(Date.now()-864e5).toISOString()))return false;
  if(F.overdue&&!isLate(it))return false;if(F.mine&&!ownedBy(it,meName()))return false;if(F.hideDone&&isDone(it))return false;
  return true;
}
function fToJql(){const c=[`space = ${P().key}`],q=v=>/^[\w.-]+$/.test(v)?v:`"${String(v).replace(/"/g,'\\"')}"`;
  if(F.q)c.push(`text ~ ${q(F.q)}`);if(F.owner)c.push(`assignee = ${q(F.owner)}`);if(F.mine)c.push('assignee = currentUser()');if(F.priority)c.push(`priority = ${F.priority}`);
  if(F.kind)c.push(`type = ${q(KINDS[F.kind])}`);if(F.label)c.push(`labels = ${q(F.label)}`);if(F.comp)c.push(`component = ${q(F.comp)}`);if(F.version)c.push(`fixVersion = ${q(F.version)}`);
  if(F.sprint)c.push(F.sprint==='none'?'sprint is EMPTY':`sprint = ${q(spName(F.sprint))}`);if(F.epic)c.push(`parent = ${S.issues.get(F.epic)?.key}`);if(F.product)c.push(`product = ${q(F.product)}`);if(F.launch)c.push(`launch = ${F.launch}`);
  if(F.flagged)c.push('flagged = true');if(F.overdue)c.push('due < now() AND statusCategory != Done');if(F.hideDone)c.push('statusCategory != Done');if(F.recent)c.push('updated >= -1d');
  return c.join(' AND ')+' ORDER BY updated DESC'}

/* ===== JQL ===== */
const JQL_FIELDS=['space','project','key','status','statusCategory','assignee','reporter','priority','type','issuetype','labels','component','fixVersion','sprint','parent','epic','due','duedate','start','created','updated','resolved','text','summary','description','flagged','points','storyPoints','product','launch','team','watcher'];
function jqlTokens(src){const out=[],re=/\s*(?:(\()|(\))|(,)|(!=|>=|<=|!~|=|~|>|<)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s(),=!<>~"']+))/y;let m,i=0;
  while(i<src.length){re.lastIndex=i;m=re.exec(src);if(!m||m[0]==='')break;i=re.lastIndex;
    if(m[1])out.push({t:'('});else if(m[2])out.push({t:')'});else if(m[3])out.push({t:','});else if(m[4])out.push({t:'op',v:m[4]});else if(m[5]!=null||m[6]!=null)out.push({t:'str',v:(m[5]??m[6]).replace(/\\(.)/g,'$1')});else out.push({t:'w',v:m[7]})}
  if(src.slice(i).trim())throw Error('Could not read "'+src.slice(i).trim().slice(0,20)+'"');return out}
function jqlParse(src){const T=jqlTokens(src);let i=0;const peek=()=>T[i],kw=w=>T[i]&&T[i].t==='w'&&T[i].v.toUpperCase()===w,eat=w=>{if(kw(w)){i++;return true}return false};
  const value=()=>{const t=T[i++];if(!t)throw Error('A value is missing at the end');if(t.t==='str')return {v:t.v};if(t.t!=='w')throw Error('Expected a value');if(T[i]&&T[i].t==='('){i++;const args=[];while(T[i]&&T[i].t!==')'){args.push(T[i].v);i++;if(T[i]&&T[i].t===',')i++}i++;return {fn:t.v.toLowerCase(),args}}return {v:t.v}};
  const clause=()=>{const f=T[i++];if(!f||f.t!=='w'&&f.t!=='str')throw Error('Expected a field name');const field=f.v;
    if(!JQL_FIELDS.some(x=>x.toLowerCase()===field.toLowerCase()))throw Error(`"${field}" is not a field. Try: ${JQL_FIELDS.slice(0,12).join(', ')}…`);
    if(kw('IS')){i++;const not=eat('NOT');if(!(eat('EMPTY')||eat('NULL')))throw Error('Use IS EMPTY or IS NOT EMPTY');return {field,op:not?'!empty':'empty'}}
    if(kw('NOT')&&T[i+1]&&T[i+1].t==='w'&&T[i+1].v.toUpperCase()==='IN'){i+=2;return {field,op:'!in',list:list()}}
    if(eat('IN'))return {field,op:'in',list:list()};const o=T[i++];if(!o||o.t!=='op')throw Error(`Expected an operator after ${field} (=, !=, ~, <, >, IN, IS)`);return {field,op:o.v,val:value()}};
  const list=()=>{if(T[i]&&T[i].t==='w'&&T[i+1]&&T[i+1].t==='(')return [value()];if(!T[i]||T[i].t!=='(')throw Error('IN needs a list in brackets, or a function like openSprints()');i++;const vs=[];while(T[i]&&T[i].t!==')'){vs.push(value());if(T[i]&&T[i].t===',')i++}if(!T[i])throw Error('A closing bracket is missing');i++;return vs};
  const prim=()=>{if(eat('NOT'))return {not:prim()};if(T[i]&&T[i].t==='('){i++;const e=or();if(!T[i]||T[i].t!==')')throw Error('A closing bracket is missing');i++;return e}return clause()};
  const and=()=>{let l=prim();while(eat('AND'))l={and:[l,prim()]};return l};
  const or=()=>{let l=and();while(eat('OR'))l={or:[l,and()]};return l};
  let ast=null;if(T.length&&!kw('ORDER'))ast=or();const order=[];
  if(eat('ORDER')){if(!eat('BY'))throw Error('Write ORDER BY');do{const f=T[i++];if(!f)throw Error('ORDER BY needs a field');let d=1;if(eat('DESC'))d=-1;else eat('ASC');order.push({f:f.v,d})}while(T[i]&&T[i].t===','&&++i)}
  if(i<T.length)throw Error(`Unexpected "${T[i].v||T[i].t}". Join conditions with AND or OR.`);return {ast,order}}
function jqlDate(v){if(v.fn){if(['now','today','startofday'].includes(v.fn))return addDays(TODAY,+(v.args[0]||'0').replace(/d$/,'')||0);if(v.fn==='startofweek'){const d=parseISO(TODAY);d.setDate(d.getDate()-((d.getDay()+6)%7));return isoOf(d)}if(v.fn==='startofmonth')return TODAY.slice(0,8)+'01';return TODAY}
  const s=String(v.v).trim();const m=s.match(/^([+-]?\d+)([dwmy])$/i);if(m){const n=+m[1],u=m[2].toLowerCase();return addDays(TODAY,u==='d'?n:u==='w'?n*7:u==='m'?n*30:n*365)}return s.slice(0,10)}
function jqlVals(it,f){f=f.toLowerCase();switch(f){
  case 'space':case 'project':{const p=projById(projOf(it));return [p?.key,p?.name,projOf(it)]}
  case 'key':return [it.key];case 'status':return [it.status];case 'statuscategory':return [CATN[catOf(it)],catOf(it)];
  case 'assignee':return (it.owners||[]).flatMap(o=>{const m=member(o);return m?[m.name,...(m.aliases||[])]:[o]});
  case 'reporter':return [it.reporter];case 'priority':return [it.priority];case 'type':case 'issuetype':return [KINDS[it.kind],it.kind];
  case 'labels':return it.labels||[];case 'component':return it.components||[];case 'fixversion':return [it.version];
  case 'sprint':return it.sprint?[spName(it.sprint),it.sprint]:[];case 'parent':case 'epic':{const p=S.issues.get(it.parent);return p?[p.key,p.title]:[]}
  case 'due':case 'duedate':return [it.due];case 'start':return [it.start];case 'created':return [dayOf(it.created)];case 'updated':return [dayOf(it.updated)];case 'resolved':return [it.completedOn];
  case 'text':return [it.title,it.notes,it.key,(it.labels||[]).join(' ')];case 'summary':return [it.title];case 'description':return [it.notes];
  case 'flagged':return [it.flagged?'true':'false'];case 'points':case 'storypoints':return [it.points];case 'product':return [it.product];case 'launch':return [it.launch];case 'team':return [it.team];
  case 'watcher':return it.watchers||[]}return []}
function jqlRes(v,f){if(v.fn){const fn=v.fn;if(fn==='currentuser')return [meName()];if(fn==='opensprints')return S.sprints.filter(s=>s.state!=='closed').map(s=>s._id);if(fn==='closedsprints')return S.sprints.filter(s=>s.state==='closed').map(s=>s._id);if(fn==='activesprint')return S.sprints.filter(s=>s.state==='active').map(s=>s._id);return [jqlDate(v)]}
  if(/^(due|duedate|start|created|updated|resolved)$/i.test(f))return [jqlDate(v)];return [v.v]}
function jqlTest(n,it){if(n.and)return jqlTest(n.and[0],it)&&jqlTest(n.and[1],it);if(n.or)return jqlTest(n.or[0],it)||jqlTest(n.or[1],it);if(n.not)return !jqlTest(n.not,it);
  const f=n.field,vals=jqlVals(it,f).filter(x=>x!=null&&x!=='').map(x=>String(x)),low=vals.map(x=>x.toLowerCase());
  if(n.op==='empty')return !vals.length;if(n.op==='!empty')return !!vals.length;
  const date=/^(due|duedate|start|created|updated|resolved)$/i.test(f),numF=/^(points|storypoints)$/i.test(f);
  if(n.op==='in'||n.op==='!in'){const want=n.list.flatMap(v=>jqlRes(v,f)).map(x=>String(x).toLowerCase());const hit=low.some(x=>want.includes(x));return n.op==='in'?hit:!hit}
  const want=jqlRes(n.val,f).map(x=>String(x??''));
  if(n.op==='~'||n.op==='!~'){const w=want[0].toLowerCase();const hit=low.some(x=>x.includes(w));return n.op==='~'?hit:!hit}
  if(n.op==='='){if(date)return vals.some(x=>x.slice(0,10)===want[0]);return low.some(x=>want.some(w=>w.toLowerCase()===x))}
  if(n.op==='!='){if(!vals.length)return true;return !low.some(x=>want.some(w=>w.toLowerCase()===x))}
  const cmp=(a,b)=>numF?(+a)-(+b):a<b?-1:a>b?1:0;if(!vals.length)return false;const a=vals[0],b=want[0];
  return n.op==='<'?cmp(a,b)<0:n.op==='<='?cmp(a,b)<=0:n.op==='>'?cmp(a,b)>0:cmp(a,b)>=0}
function jqlRun(src){const q=jqlParse(src||'');let items=all().filter(it=>!q.ast||jqlTest(q.ast,it));
  const ord=q.order.length?q.order:[{f:'updated',d:-1}];
  const key=(it,f)=>{f=f.toLowerCase();if(f==='priority')return PRI.indexOf(it.priority);if(f==='rank')return it.rank??1e12;if(f==='key')return (it.key.match(/^[A-Z]+/)?.[0]||'')+String(+(it.key.match(/\d+/)?.[0]||0)).padStart(6,'0');if(f==='status')return statusesOf(projOf(it)).findIndex(s=>s.name===it.status);if(f==='points')return +it.points||0;const v=jqlVals(it,f)[0];return v==null||v===''?'~':String(v).toLowerCase()};
  items.sort((a,b)=>{for(const o of ord){const x=key(a,o.f),y=key(b,o.f);if(x<y)return -o.d;if(x>y)return o.d}return 0});return items}

/* markdown-lite for descriptions and comments */
function md(t){const lines=String(t||'').split('\n');let h='',inList=false;const inline=s=>{let x=esc(s);x=x.replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g,(m,a,u)=>`<a href="${u}" target="_blank" rel="noopener">${a}</a>`);
  x=x.replace(/(^|[\s(])(https:\/\/[^\s<)]+)/g,(m,p,u)=>`${p}<a href="${u}" target="_blank" rel="noopener">${u.length>70?u.slice(0,70)+'…':u}</a>`);x=x.replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/(^|\W)_([^_]+)_(?=\W|$)/g,'$1<i>$2</i>').replace(/`([^`]+)`/g,'<code>$1</code>');
  for(const m of S.team){const n=esc('@'+m.name);x=x.split(n).join(`<span class="mention">${n}</span>`)}return x};
  for(const l of lines){if(/^\s*[-*] /.test(l)){if(!inList){h+='<ul>';inList=true}h+=`<li>${inline(l.replace(/^\s*[-*] /,''))}</li>`;continue}if(inList){h+='</ul>';inList=false}
    if(/^#{1,3} /.test(l))h+=`<h3>${inline(l.replace(/^#+ /,''))}</h3>`;else if(l.trim())h+=`<p>${inline(l)}</p>`}if(inList)h+='</ul>';return h}

/* health for launch gates */
function health(prod){
  const L=S.launches.find(l=>l.product===prod&&l.target)||S.launches.find(l=>l.product===prod)||{};
  const items=projItems().filter(i=>i.product===prod&&i.kind==='gate');const wk=addDays(TODAY,7);
  return {L,items,done:items.filter(isDone).length,late:items.filter(isLate),soon:items.filter(i=>!isDone(i)&&i.due&&i.due>=TODAY&&i.due<=wk),
    blocked:items.filter(i=>/block/i.test(i.status)),crit:items.filter(i=>i.priority==='Critical'&&!isDone(i)),slipped:items.filter(i=>i.baseline&&i.due&&i.due>i.baseline)};
}

/* small renderers */
const dueChip=it=>it.due?`<span class="chip ${isLate(it)?'late':''}" title="Due date">${isLate(it)?'Overdue · ':''}${esc(fmtS(it.due))}</span>`:(it.dueNote?`<span class="chip">${esc(it.dueNote)}</span>`:'');
const stSel=it=>{const st=statusesOf(projOf(it));return `<select class="stsel lz-${lzc(it.status,catOf(it))}" data-status="${esc(it.id)}" aria-label="Status" ${canWrite()?'':'disabled'}>${st.map(v=>`<option ${v.name===it.status?'selected':''}>${esc(v.name)}</option>`).join('')}${st.some(v=>v.name===it.status)?'':`<option selected>${esc(it.status)}</option>`}</select>`};
const opts=(arr,sel,blank)=>(blank!=null?`<option value="">${esc(blank)}</option>`:'')+arr.map(v=>Array.isArray(v)?`<option value="${esc(v[0])}" ${v[0]===sel?'selected':''}>${esc(v[1])}</option>`:`<option ${v===sel?'selected':''}>${esc(v)}</option>`).join('');
const epicChip=it=>{const e=it.parent&&S.issues.get(it.parent);return e&&e.kind==='epic'?`<span class="chip epic">${esc(e.title.length>26?e.title.slice(0,26)+'…':e.title)}</span>`:''};
const subCount=it=>{const c=childrenOf(it.id).filter(x=>x.kind==='subtask');return c.length?`<span class="chip" title="Subtasks done">${c.filter(isDone).length}/${c.length}</span>`:''};
const feedRow=it=>`<li data-open="${esc(it.id)}">${IC[it.kind]||IC.task}<div style="flex:1"><div class="t">${esc(it.title)}</div><div class="note">${esc(it.key)} · ${esc(projById(projOf(it))?.name||'')}${it.product?' · '+esc(it.product):''}</div></div>${dueChip(it)}${av(it.owners?.[0]||'',24)}</li>`;
const roBanner=()=>canWrite()?'':'<div class="banner" style="margin-bottom:14px">You have view-only access. Ask an admin to give you edit access from Share.</div>';

/* charts */
function lineChart(svgEl,labels,series,opt={}){
  const box=svgEl.parentElement,W=box.clientWidth,H=box.clientHeight,m={l:36,r:14,t:16,b:28};
  const max=Math.max(1,...series.flatMap(s=>s.pts.filter(v=>v!=null)));const n=Math.max(1,labels.length-1);
  const x=i=>m.l+(W-m.l-m.r)*(i/n),y=v=>H-m.b-(H-m.t-m.b)*v/max;
  const step=Math.max(1,Math.ceil((n+1)/(W<520?4:8)));let g='<g fill="var(--mute)" font-size="11">';
  for(let i=0;i<labels.length;i+=step)g+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle">${esc(labels[i])}</text>`;
  for(const v of [0,Math.round(max/2),max])g+=`<text x="${m.l-6}" y="${y(v)+4}" text-anchor="end">${v}</text><line x1="${m.l}" x2="${W-m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line2)"/>`;
  g+='</g>';if(opt.today!=null&&opt.today>=0)g+=`<line x1="${x(opt.today)}" x2="${x(opt.today)}" y1="${m.t}" y2="${H-m.b}" stroke="var(--amber)" stroke-width="1.5"/><text x="${x(opt.today)+4}" y="${m.t+8}" font-size="11" fill="var(--amber)">Today</text>`;
  for(const s of series){const pts=s.pts.map((v,i)=>v==null?null:[x(i),y(v)]).filter(Boolean);if(!pts.length)continue;
    if(s.area){const base=s.base||s.pts.map(()=>0);g+=`<path d="M${s.pts.map((v,i)=>x(i)+' '+y(v??0)).join('L')}L${base.map((v,i)=>x(i)+' '+y(v)).reverse().join('L')}Z" fill="${s.color}" opacity=".9"/>`;continue}
    g+=`<path d="M${pts.map(p=>p.join(' ')).join('L')}" fill="none" stroke="${s.color}" stroke-width="${s.dash?2:2.5}" ${s.dash?'stroke-dasharray="5 4"':''}/>`;
    if(s.label){const l=pts[pts.length-1];g+=`<circle cx="${l[0]}" cy="${l[1]}" r="4" fill="${s.color}"/><text x="${Math.min(l[0]+8,W-80)}" y="${l[1]-8}" font-size="12" font-weight="600" fill="${s.color}">${esc(s.label)}</text>`}}
  svgEl.innerHTML=g;
}
const PALETTE=['#1868DB','#82B536','#E2483D','#BF63F3','#D97008','#2898BD','#AE4787','#6B6E76','#5B7F24','#943D73'];
function donutSvg(rows,size=120){const tot=rows.reduce((s,r)=>s+r[1],0)||1;let a=-Math.PI/2,p='';const R=size/2-10,c=size/2;
  rows.forEach((r,i)=>{if(!r[1])return;const b=a+r[1]/tot*Math.PI*2-0.0001,l=b-a>Math.PI?1:0;p+=`<path d="M${c+R*Math.cos(a)} ${c+R*Math.sin(a)}A${R} ${R} 0 ${l} 1 ${c+R*Math.cos(b)} ${c+R*Math.sin(b)}" stroke="${r[2]||PALETTE[i%PALETTE.length]}" stroke-width="16" fill="none"/>`;a=b});
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Breakdown">${p||`<circle cx="${c}" cy="${c}" r="${R}" stroke="var(--line2)" stroke-width="16" fill="none"/>`}<text x="${c}" y="${c+6}" text-anchor="middle" font-size="18" font-weight="700" fill="currentColor">${rows.reduce((s,r)=>s+r[1],0)}</text></svg>`}
const statusColor=(name,cat)=>{const c=lzc(name,cat);return c==='done'?'#22A06B':c==='red'?'#E2483D':c==='purple'?'#8F7EE7':c==='doing'?'#1868DB':'#8C8F97'};
