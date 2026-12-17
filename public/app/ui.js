/* ===== ui: render, issue view, dialogs, events, connect ===== */
let ptrDown=false,issuePending=false,lastView='home',pending=false,linkForm=false,ntab='direct',gPrefix=0;
const LEGACY={team:'workload',docs:'pages',projects:'spaces',launches:'timeline',automation:'settings'};
function view(){let h=location.hash.slice(1);if(h.startsWith('i-'))return lastView;if(h.startsWith('d-')){curDash=h.slice(2);return 'dashboards'}if(LEGACY[h]){if(h==='automation')setTab='automation';h=LEGACY[h]}
  if(!V[h])h='home';if(!P().launches&&(h==='golive'||h==='weekly'))h='home';return h}
const chartRO=new ResizeObserver(es=>{for(const e of es)drawFig(e.target)});
function drawFig(el){if(!el.isConnected)return;if(el.id==='burn')drawBurn();else if(el.id==='repfig')drawReport();else if(el.classList.contains('bd'))drawBurndown(el);else if(el.dataset.gcreated!=null)drawCreated(el)}
document.addEventListener('pointerdown',()=>{ptrDown=true},true);
const ptrUp=()=>setTimeout(()=>{if(!ptrDown)return;ptrDown=false;if(pending)render();if(issuePending){issuePending=false;if(openId)renderIssue()}},0);
['pointerup','pointercancel','dragstart','dragend'].forEach(ev=>document.addEventListener(ev,ptrUp,true));
function render(){
  if(ptrDown){pending=true;return}
  const main=$('#main'),a=document.activeElement;
  if(a&&main.contains(a)&&a.matches('input:not([type=checkbox]):not([type=color]):not([type=date]),textarea')){pending=true;return}
  pending=false;if(!S.loaded.issues)return;const v=view();lastView=v;renderSide(v);
  const y=scrollY;main.innerHTML=GLOBAL.includes(v)?V[v]():spaceHead(v)+`<div class="content">${V[v]()}</div>`;scrollTo(0,y);
  chartRO.disconnect();main.querySelectorAll('.fig').forEach(el=>chartRO.observe(el));renderBell();
  document.title=(GLOBAL.includes(v)?{foryou:'My work',starred:'Starred',spaces:'Workspaces',filters:'Search',dashboards:'Dashboards',people:'People'}[v]:(TABS().find(t=>t[0]===v)?.[1]||'Workworkspace settings')+' · '+P().name)+' · LCX Helm';
}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending)render()},0));
function setProj(id){if(id!==curProj){curProj=id;ls.set('proj',id);F={...F0};ls.set('filters',F);wfDraft=null;selected.clear()}pushRecent('space',id)}

/* theme and profile */
function applyTheme(){const t=ls.get('theme','system');if(t==='system')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=t}
applyTheme();
function renderMe(){const cur=meName();$('#meAv').innerHTML=av(cur||'',30)+`<span class="mename">${esc(cur||'Choose who you are')}</span>`}
function renderMeMenu(){const cur=meName(),t=ls.get('theme','system');
  if(window.LCX){const m=LCX.me();$('#mepanel').innerHTML=`<div style="padding:14px 16px;display:flex;gap:10px;align-items:center">${av(m.name,36)}<div style="min-width:0"><b>${esc(m.name)}</b><div class="note" style="overflow:hidden;text-overflow:ellipsis">${esc(m.email)}</div><div class="note">Role: ${esc(role)}</div></div></div><div class="sep"></div>
  <div class="h">Theme</div>${[['light','Light'],['dark','Dark'],['system','Match system']].map(([k,l])=>`<button data-theme="${k}">${l}${t===k?' ✓':''}</button>`).join('')}<div class="sep"></div>
  <button data-shortcuts="1">Keyboard shortcuts <kbd style="margin-left:auto">?</kbd></button><a href="#people">People and accounts</a><button data-pw="1">Change password</button><div class="sep"></div><button data-signout="1">Sign out</button>${window.LCX_VERSION?`<div class="note" style="padding:6px 16px 4px;font-size:11px" title="Commit ${esc(LCX_VERSION.commit)}">LCX Helm v${esc(LCX_VERSION.version)} · ${esc(LCX_VERSION.commit)}</div>`:''}`;return}$('#mepanel').innerHTML=`<div style="padding:14px 16px;display:flex;gap:10px;align-items:center">${av(cur||'',36)}<div><b>${esc(cur||'Choose who you are')}</b><div class="note">Role: ${esc(role)}</div></div></div><div class="sep"></div>
  <div class="h">Switch to</div><div style="max-height:220px;overflow-y:auto">${S.team.map(m=>`<button data-me="${esc(m.name)}">${av(m.name,22)}${esc(m.name)}${m.name===cur?' ✓':''}</button>`).join('')}</div><div class="sep"></div>
  <div class="h">Theme</div>${[['light','Light'],['dark','Dark'],['system','Match system']].map(([k,l])=>`<button data-theme="${k}">${l}${t===k?' ✓':''}</button>`).join('')}<div class="sep"></div>
  <button data-shortcuts="1">Keyboard shortcuts <kbd style="margin-left:auto">?</kbd></button><a href="#people">People and roles</a>`}
$('#meBtn').onclick=e=>{e.stopPropagation();$('#npanel').classList.remove('on');renderMeMenu();$('#mepanel').classList.toggle('on')};
$('#mepanel').addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button,a');if(!b)return;
  if(b.dataset.me){const n=b.dataset.me;ls.set('me',n);if(!window.LCX&&myId&&db&&canWrite())db.doc('userlinks/'+myId).set({name:n,at:nowISO()}).catch(()=>{});renderMe();render()}
  if(b.dataset.theme){ls.set('theme',b.dataset.theme);applyTheme()}if(b.dataset.signout){LCX.signOut();return}if(b.dataset.pw){form('Change password',[['pw','New password (at least 10 characters)','text','',1],['pw2','Type it again','text','',1]],{},o=>{if(o.pw.length<10){toast('Use at least 10 characters');return false}if(o.pw!==o.pw2){toast('The two passwords are different');return false}LCX.changePassword(o.pw).then(()=>toast('Password changed'),e=>toast(e.message||String(e)))});document.querySelectorAll('#mform input[name^=pw]').forEach(i=>i.type='password')}if(b.dataset.shortcuts)showShortcuts();$('#mepanel').classList.remove('on')});

/* notifications */
function notifs(){const me=meName();if(!me)return[];let seen=ls.get('seen.'+me,null);if(seen==null){seen=nowISO();ls.set('seen.'+me,seen)}const out=[];
  for(const c of S.comments){if(c.by===myId)continue;const it=S.issues.get(c.issue);if(!it)continue;const unread=c.at>seen;
    if((c.mentions||[]).includes(me))out.push({t:c.at,it,by:c.by,txt:'mentioned you in a comment',direct:1,unread,body:c.text});else if(watching(it,me))out.push({t:c.at,it,by:c.by,txt:'commented',unread,body:c.text})}
  for(const it of all()){if(!watching(it,me))continue;for(const h of it.history||[])if(h.by!==myId&&h.t>addDays(TODAY,-30))out.push({t:h.t,it,by:h.by,txt:h.f==='owner'&&ownedBy({owners:splitOwners(h.to)},me)?'assigned this to you':`changed ${h.f} to ${h.to||'None'}`,direct:h.f==='owner'&&ownedBy({owners:splitOwners(h.to)},me),unread:h.t>seen})}
  return out.sort((a,b)=>a.t<b.t?1:-1).slice(0,60)}
function renderBell(){const n=notifs(),u=n.filter(x=>x.unread).length,b=$('#bellN');b.style.display=u?'grid':'none';b.textContent=u>9?'9+':u;
  if(!$('#npanel').classList.contains('on'))return;const list=n.filter(x=>ntab==='direct'?x.direct:!x.direct);resolveNames(n.map(x=>x.by));
  $('#npanel').innerHTML=`<header><h2>Notifications</h2>${u?'<button class="btn sub" id="nread">Mark all as read</button>':''}</header><div class="tabsx" style="padding:0 16px;margin:0"><button data-ntab="direct" class="${ntab==='direct'?'on':''}">Direct</button><button data-ntab="watching" class="${ntab==='watching'?'on':''}">Watching</button></div>
  <ul class="feed" style="padding:0 16px 8px">${!meName()?'<li class="note" style="cursor:default">Choose who you are from your avatar to get notifications.</li>':list.map(x=>`<li data-open="${esc(x.it.id)}" style="${x.unread?'':'opacity:.7'}">${av(who(x.by),32)}<div style="flex:1"><div><b>${esc(who(x.by))}</b> ${esc(x.txt)}</div><div class="note">${IC[x.it.kind]} ${esc(x.it.key)} ${esc(x.it.title)} · ${esc(ago(x.t))}</div>${x.body?`<div class="note" style="margin-top:4px;color:var(--ink)">${esc(x.body.slice(0,140))}</div>`:''}</div>${x.unread?'<i style="width:8px;height:8px;border-radius:50%;background:var(--blue);flex:none;margin-top:6px"></i>':''}</li>`).join('')||`<li class="note" style="cursor:default">${ntab==='direct'?'When someone mentions or assigns you, it shows here.':'Changes to work you watch show here.'}</li>`}</ul>`}
$('#bell').onclick=e=>{e.stopPropagation();$('#mepanel').classList.remove('on');$('#npanel').classList.toggle('on');renderBell()};
$('#npanel').addEventListener('click',e=>{e.stopPropagation();if(e.target.id==='nread'){ls.set('seen.'+meName(),nowISO());renderBell();return}if(e.target.dataset.ntab){ntab=e.target.dataset.ntab;renderBell();return}const o=e.target.closest('[data-open]');if(o){$('#npanel').classList.remove('on');openItem(o.dataset.open)}});
document.addEventListener('click',e=>{$('#npanel').classList.remove('on');$('#mepanel').classList.remove('on');if(!e.target.closest('.gsearch'))$('#sres').classList.remove('on');if(!e.target.closest('details'))document.querySelectorAll('details[open]>summary.btn').forEach(s=>s.parentElement.open=false);if(document.body.classList.contains('mopen')&&!e.target.closest('#rail,#sideBtn,#mobBtn'))document.body.classList.remove('mopen')});

/* sidebar toggle */
if(ls.get('collapsed',false))document.body.classList.add('collapsed');
function toggleSide(){if(innerWidth<=900){document.body.classList.toggle('mopen');return}document.body.classList.toggle('collapsed');ls.set('collapsed',document.body.classList.contains('collapsed'))}
$('#sideBtn').onclick=e=>{e.stopPropagation();toggleSide()};
$('#mobBtn').onclick=e=>{e.stopPropagation();toggleSide()};
$('#mobNew').onclick=()=>createDialog();
$('#side').addEventListener('click',e=>{const g=e.target.closest('[data-goproj]');if(g){setProj(g.dataset.goproj);if(location.hash==='#home')render()}if(e.target.id==='sideAddProj'){e.preventDefault();addProject()}if(innerWidth<=900&&e.target.closest('a'))document.body.classList.remove('mopen')});

/* quick search */
let sIdx=0;
function searchHits(q){q=q.trim().toLowerCase();if(!q)return [];return all().filter(i=>i.key.toLowerCase()===q).concat(all().filter(i=>i.key.toLowerCase()!==q&&(i.key.toLowerCase().startsWith(q)||i.title.toLowerCase().includes(q)))).slice(0,8)}
$('#gsearch').addEventListener('input',e=>{const hits=searchHits(e.target.value),r=$('#sres');sIdx=0;if(!e.target.value.trim()){r.classList.remove('on');return}
  r.innerHTML=`<div class="note" style="padding:4px 12px">Items</div>${hits.map((i,j)=>`<div class="it ${j===0?'sel':''}" data-open="${esc(i.id)}">${IC[i.kind]}<div style="flex:1;min-width:0"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.title)}</div><div class="note">${esc(i.key)} · ${esc(projById(projOf(i))?.name||'')}</div></div>${lz(i.status,projOf(i))}</div>`).join('')||'<div class="note" style="padding:6px 12px">No matches</div>'}<div class="it" data-allres="1" style="border-top:1px solid var(--line2);margin-top:4px">${svg(NI.filters)} View all items matching "${esc(e.target.value)}"</div>`;r.classList.add('on')});
$('#gsearch').addEventListener('keydown',e=>{const r=$('#sres'),its=[...r.querySelectorAll('.it')];if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sIdx=(sIdx+(e.key==='ArrowDown'?1:-1)+its.length)%its.length;its.forEach((x,i)=>x.classList.toggle('sel',i===sIdx))}
  if(e.key==='Enter'){e.preventDefault();const s=its[sIdx];if(s)s.click()}if(e.key==='Escape'){r.classList.remove('on');e.target.blur()}});
$('#sres').addEventListener('click',e=>{const t=e.target.closest('.it');if(!t)return;const q=$('#gsearch').value;$('#sres').classList.remove('on');$('#gsearch').value='';
  if(t.dataset.open)openItem(t.dataset.open);else{jqlMode='jql';jqlText=`text ~ "${q.replace(/"/g,'\\"')}" ORDER BY updated DESC`;ls.set('jqlMode',jqlMode);ls.set('jql',jqlText);location.hash==='#filters'?render():location.hash='filters'}});

/* keyboard shortcuts */
function showShortcuts(){const rows=[['c','Create an item'],['/','Search'],['?','Show shortcuts'],['[','Collapse or expand the sidebar'],['g then h','My work'],['g then s','Title'],['g then l','Backlog'],['g then b','Board'],['g then i','List'],['g then c','Calendar'],['g then t','Timeline'],['g then r','Reports'],['g then f','Search'],['g then d','Dashboards'],['Esc','Close the open item']];
  form('Keyboard shortcuts',[],{},()=>{},null,`<table class="grid" style="margin-top:10px"><tbody>${rows.map(([k,l])=>`<tr><td style="white-space:nowrap">${k.split(' then ').map(x=>`<kbd>${esc(x)}</kbd>`).join(' then ')}</td><td>${l}</td></tr>`).join('')}</tbody></table>`,'Close')}
$('#helpBtn').onclick=e=>{e.stopPropagation();showShortcuts()};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if($('#modal').classList.contains('on'))$('#modal').classList.remove('on');else if(openId)closeIssue();return}
  if(e.target.matches('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey)return;
  if(gPrefix&&Date.now()-gPrefix<1200){const m={h:'foryou',s:'home',l:'backlog',b:'board',k:'kanban',i:'list',c:'calendar',t:'timeline',r:'reports',f:'filters',d:'dashboards'}[e.key];gPrefix=0;if(m){e.preventDefault();location.hash=m}return}
  if(e.key==='g'){gPrefix=Date.now();return}
  if(openId)return;
  if(e.key==='c'){e.preventDefault();createDialog()}else if(e.key==='/'){e.preventDefault();$('#gsearch').focus()}else if(e.key==='?'){showShortcuts()}else if(e.key==='['){toggleSide()}
  else if(e.key==='Enter'&&e.target.classList.contains('card'))openItem(e.target.dataset.open);
});

/* ===== item view ===== */
function openItem(id){if(!S.issues.has(id))return;const it=S.issues.get(id);if(projOf(it)!==curProj){setProj(projOf(it));render()}openId=id;itab='all';editDesc=false;linkForm=false;pushRecent('item',id);renderIssue();$('#scrim').classList.add('on');document.body.style.overflow='hidden';requestAnimationFrame(()=>{const ta=$('#d_title');if(ta){ta.style.height='auto';ta.style.height=ta.scrollHeight+'px'}});if(location.hash!=='#i-'+id)history.replaceState(null,'','#i-'+id)}
window.LCX_onBlob=()=>{render();if(openId)renderIssue()};
function closeIssue(){openId=null;$('#scrim').classList.remove('on');document.body.style.overflow='';if(location.hash.startsWith('#i-'))history.replaceState(null,'','#'+lastView);render()}
const logged=it=>(it.worklog||[]).reduce((t,w)=>t+(+w.hours||0),0);
function linkRows(it){const out=[];for(const l of it.links||[]){const o=S.issues.get(l.to);if(o)out.push({label:LINKS[l.type]?.[0]||l.type,o,own:true,l})}
  for(const o of all())for(const l of o.links||[])if(l.to===it.id)out.push({label:LINKS[l.type]?.[1]||l.type,o,own:false,l,from:o});return out}
function renderIssue(){
  if(ptrDown){issuePending=true;return}
  const it=S.issues.get(openId),d=$('#issue');if(!it){closeIssue();return}
  const a=document.activeElement;if(a&&d.contains(a)&&a.matches('input:not([type=date]),textarea')&&a.id!=='d_addsub')return;
  const pid=projOf(it),p=projById(pid)||DEFPROJ,ro=!canWrite()?'disabled':'',me=meName(),w=(it.watchers||[]).includes(me);
  const people=[...new Set([...S.team.map(t=>(t.aliases||[])[0]||t.name),...all().flatMap(i=>i.owners||[])])].sort();
  const kids=childrenOf(it.id),subs=kids.filter(k=>k.kind==='subtask'),epicKids=kids.filter(k=>k.kind!=='subtask'),childList=it.kind==='epic'?epicKids:subs;
  const supp=it.kind==='gate'?all().filter(t=>(t.gateRefs||[]).includes(it.id)):(it.gateRefs||[]).map(g=>S.issues.get(g)).filter(Boolean);
  const cm=S.comments.filter(c=>c.issue===it.id).sort((a,b)=>a.at<b.at?-1:1);const lr=linkRows(it);
  resolveNames([...cm.map(c=>c.by),...(it.history||[]).map(h=>h.by),...(it.worklog||[]).map(x=>x.by),it.createdBy]);
  const slip=it.baseline&&it.due?diff(it.due,it.baseline):0;const parentIt=it.parent&&S.issues.get(it.parent);const sts=statusesOf(pid);
  const lg=logged(it),est=+it.estimate||0,rem=Math.max(0,est-lg);
  const row=(l,h)=>`<span>${l}</span><div>${h}</div>`;
  const parentOpts=it.kind==='subtask'?all().filter(x=>projOf(x)===pid&&!['subtask','epic'].includes(x.kind)&&x.id!==it.id).map(x=>x.key):epicsOf(pid).map(x=>x.key);
  const act=[...(itab==='all'||itab==='comments'?cm.map(c=>({t:c.at,k:'c',c})):[]),...(itab==='all'||itab==='history'?(it.history||[]).map(h=>({t:h.t,k:'h',h})):[]),...(itab==='all'||itab==='worklog'?(it.worklog||[]).map(x=>({t:x.at,k:'w',x})):[])].sort((a,b)=>a.t<b.t?1:-1);
  d.innerHTML=`<div class="ihead"><span class="note who" style="gap:6px">${spIcon(p)}${esc(p.name)} /</span>${parentIt?`<a href="#" data-open="${esc(parentIt.id)}" class="who note" style="gap:4px">${IC[parentIt.kind]}${esc(parentIt.key)}</a><span class="note">/</span>`:''}<span class="who" style="gap:4px">${IC[it.kind]||IC.task}<a href="#" id="d_copy" class="key" title="Copy link">${esc(it.key)}</a></span><span style="flex:1"></span>
   ${me?`<button class="btn sub" id="d_watch" title="${w?'Stop watching':'Start watching'}">${svg('<path d="M1.5 9S4.5 3.5 9 3.5 16.5 9 16.5 9 13.5 14.5 9 14.5 1.5 9 1.5 9z"/><circle cx="9" cy="9" r="2.5"/>')} ${(it.watchers||[]).length}${w?' · Watching':''}</button>`:''}
   <details style="position:relative"><summary class="btn sub" style="list-style:none" aria-label="More actions">•••</summary><div class="pop menu on" style="position:absolute;right:0;top:36px;width:220px;padding:6px 0">
    ${canWrite()?`<button data-act="flag">${it.flagged?'Remove flag':'Add flag'}</button><button data-act="log">Log work</button><button data-act="clone">Clone</button><button data-act="move">Move to another workspace</button>`:''}<button data-act="star">${isStar('items',it.id)?'Remove star':'Star'}</button><button data-act="copy">Copy link</button>${isAdmin()?'<div class="sep"></div><button data-act="delete" style="color:var(--red)">Delete</button>':''}</div></details>
   <button class="ibtn" id="d_close" aria-label="Close">✕</button></div>
  <div class="ibody"><div>
   <textarea class="ttl" id="d_title" rows="1" ${ro}>${esc(it.title)}</textarea>
   ${canWrite()?`<div class="acts">${assets?'<button class="btn" id="d_attach">📎 Attach</button>':''}${it.kind!=='subtask'?`<button class="btn" id="d_focussub">${it.kind==='epic'?'+ Add child item':'+ Add subtask'}</button>`:''}<button class="btn" id="d_linkbtn">🔗 Link item</button></div>`:''}
   ${it.flagged?`<div class="banner" style="border-left:4px solid var(--red);margin-bottom:10px">${IC.flag} <b>Flagged</b> · this item needs attention.</div>`:''}
   ${/block/i.test(it.status)?`<div class="banner" style="border-left:4px solid var(--red);margin-bottom:10px"><b style="color:var(--red)">Blocked</b> by what, and who can unblock it?<input class="area" style="height:34px;margin-top:6px" id="d_blockedReason" value="${esc(it.blockedReason||'')}" ${ro}></div>`:''}
   <div class="lbl">Description</div>${editDesc?`<textarea class="area" id="d_notesEdit" rows="8">${esc(it.notes||'')}</textarea><div style="display:flex;gap:6px;margin-top:6px"><button class="btn pri" id="d_descSave">Save</button><button class="btn sub" id="d_descCancel">Cancel</button><span class="note" style="margin-left:auto;align-self:center">**bold**, _italic_, \`code\`, - list, # heading, [text](https://…)</span></div>`:`<div class="md" id="d_descView" tabindex="0">${it.notes?md(it.notes):'<span class="note">Add a description…</span>'}</div>`}
   ${it.kind==='bug'?`<div class="lbl">Steps to reproduce, expected and actual</div><textarea class="area" id="d_steps" rows="4" ${ro}>${esc(it.steps||'')}</textarea>`:''}
   ${it.kind==='gate'||it.evidence?`<div class="lbl">Evidence or proof</div><textarea class="area" id="d_evidence" rows="2" placeholder="Link, screenshot or confirmation" ${ro}>${esc(it.evidence||'')}</textarea>`:''}
   ${(it.attachments||[]).length?`<div class="lbl"><span>Attachments ${it.attachments.length}</span></div><div class="atts">${it.attachments.map((x,i)=>{const u=blobUrl(x.id);return `<div class="att">${/^image\//.test(x.type)?`<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${esc(x.name)}"></a>`:`<a class="pv" href="${esc(u)}" target="_blank" rel="noopener" style="text-decoration:none">${esc((x.name.split('.').pop()||'FILE').toUpperCase().slice(0,4))}</a>`}<div class="n"><a href="${esc(u)}" target="_blank" rel="noopener" title="${esc(x.name)}">${esc(x.name)}</a>${canWrite()?`<a href="#" data-delatt="${i}" class="note" aria-label="Remove">✕</a>`:''}</div></div>`}).join('')}</div>`:''}
   ${it.kind!=='subtask'?`<div class="lbl"><span>${it.kind==='epic'?'Child items':'Subtasks'}</span>${childList.length?`<span class="note">${childList.filter(isDone).length} of ${childList.length} done</span>`:''}</div>${childList.length?`<div class="bar" style="margin-bottom:8px"><i style="width:${childList.filter(isDone).length/childList.length*100}%;background:#0F9F6E"></i></div>`:''}
    ${childList.map(s=>`<div class="subrow" data-open="${esc(s.id)}">${IC[s.kind]}<span class="key">${esc(s.key)}</span><span>${esc(s.title)}</span>${IC[s.priority]||''}${av(s.owners?.[0]||'',22)}${lz(s.status,pid)}</div>`).join('')}
    ${canWrite()?`<div class="qadd"><input id="d_addsub" placeholder="${it.kind==='epic'?'What needs to be done?':'Add a subtask and press Enter'}"></div>`:''}`:''}
   ${lr.length||linkForm?`<div class="lbl"><span>Linked items</span></div>${Object.entries(lr.reduce((g,r)=>((g[r.label]??=[]).push(r),g),{})).map(([lab,rs])=>`<div class="note" style="margin:8px 0 4px">${esc(lab)}</div>${rs.map(r=>`<div class="subrow" data-open="${esc(r.o.id)}">${IC[r.o.kind]}<span class="key">${esc(r.o.key)}</span><span>${esc(r.o.title)}</span>${av(r.o.owners?.[0]||'',22)}${lz(r.o.status,projOf(r.o))}${canWrite()?`<a href="#" class="note" data-unlink="${esc(r.own?it.id:r.from.id)}" data-unlinkto="${esc(r.own?r.o.id:it.id)}" data-unlinktype="${esc(r.l.type)}" aria-label="Remove link">✕</a>`:'<span></span>'}</div>`).join('')}`).join('')}`:''}
   ${linkForm?`<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap"><select class="sel" id="lk_type">${Object.entries(LINKS).flatMap(([k,[o,i]])=>o===i?[[k,o]]:[[k,o],['~'+k,i]]).map(([v,l])=>`<option value="${v}">${esc(l)}</option>`).join('')}</select><input class="area" style="height:32px;flex:1;min-width:140px" id="lk_key" list="dl_keys" placeholder="Item key, e.g. LIB-12"><button class="btn pri" id="lk_add">Link</button><button class="btn sub" id="lk_cancel">Cancel</button></div>`:''}
   ${supp.length?`<div class="lbl">${it.kind==='gate'?'Supporting tasks':'Gate items this supports'}</div>${supp.map(l=>`<div class="subrow" data-open="${esc(l.id)}">${IC[l.kind]}<span class="key">${esc(l.key)}</span><span>${esc(l.title)}</span><span></span>${av(l.owners?.[0]||'',22)}${lz(l.status,pid)}</div>`).join('')}`:''}
   <div class="lbl">Activity</div><div class="tabsx" style="margin-bottom:8px">${[['all','All'],['comments','Comments'],['history','History'],['worklog','Work log']].map(([k,l])=>`<button data-itab="${k}" class="${itab===k?'on':''}">${l}</button>`).join('')}</div>
   ${canWrite()&&(itab==='all'||itab==='comments')?`<div class="cm">${av(me||'',32)}<div style="flex:1"><textarea class="area" id="d_comment" rows="2" placeholder="Add a comment… Type @ to mention someone"></textarea><div id="mbox"></div><div style="display:flex;gap:6px;margin-top:6px"><button class="btn pri" id="d_addc">Save</button><span class="note" style="align-self:center">Tip: press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to save</span></div></div></div>`:''}
   ${itab==='worklog'&&canWrite()?'<button class="btn" data-act="log" style="margin-bottom:8px">Log work</button>':''}
   ${act.map(x=>x.k==='c'?`<div class="cm">${av(who(x.c.by),32)}<div style="flex:1"><div><b>${esc(who(x.c.by))}</b> <span class="note">${esc(ago(x.c.at))}</span>${x.c.by===myId?` · <a href="#" data-delc="${esc(x.c._id)}" class="note">Delete</a>`:''}</div><div class="md" style="cursor:default;margin:0;padding:4px 0">${md(x.c.text)}</div></div></div>`
     :x.k==='h'?`<div class="cm">${av(who(x.h.by),32)}<div><b>${esc(who(x.h.by))}</b> changed the <b>${esc(x.h.f)}</b> <span class="note">${esc(ago(x.h.t))}</span><div style="margin-top:2px">${x.h.f==='status'?lz(x.h.from,pid)+' → '+lz(x.h.to,pid):`<span class="note">${esc(x.h.f==='due'||x.h.f==='start'?fmtS(x.h.from):x.h.from)||'None'}</span> → ${esc(x.h.f==='due'||x.h.f==='start'?fmtS(x.h.to):x.h.to)||'None'}`}</div></div></div>`
     :`<div class="cm">${av(who(x.x.by),32)}<div style="flex:1"><div><b>${esc(who(x.x.by))}</b> logged <b>${esc(hrs(x.x.hours))}</b> <span class="note">for ${esc(fmtD(x.x.day))} · ${esc(ago(x.x.at))}</span>${x.x.by===myId?` · <a href="#" data-delw="${esc(x.x.id)}" class="note">Delete</a>`:''}</div>${x.x.note?`<div>${esc(x.x.note)}</div>`:''}</div></div>`).join('')||`<p class="note">${itab==='worklog'?'No work logged yet.':itab==='history'?'No changes yet.':'No activity yet.'}</p>`}
  </div><div>
   <div style="display:flex;gap:8px;align-items:center"><select class="stbtn lz-${lzc(it.status,catOf(it))}" id="d_status" aria-label="Status" ${ro}>${sts.map(v=>`<option ${v.name===it.status?'selected':''}>${esc(v.name)}</option>`).join('')}${sts.some(v=>v.name===it.status)?'':`<option selected>${esc(it.status)}</option>`}</select>${it.flagged?`<span class="chip late">${IC.flag} Flagged</span>`:''}</div>
   <details class="det" open style="margin-top:14px"><summary>Details</summary><div class="dl">
    ${row('Assignee',`<div style="width:100%"><span class="who" style="width:100%">${av(it.owners?.[0]||'',24)}<input id="d_owner" list="dl_people" value="${esc(it.owner)}" placeholder="Unassigned" ${ro}></span>${canWrite()&&me&&!ownedBy(it,me)?`<a href="#" id="d_assignme" style="font-size:12px;margin-left:32px">Assign to me</a>`:''}</div>`)}
    ${row('Reporter',`<span class="who" style="white-space:normal">${av(it.reporter||(it.createdBy?who(it.createdBy):'Vikash Kumar Das'),24)}${esc(it.reporter||(it.createdBy?who(it.createdBy):'Vikash Kumar Das (from sheet)'))}</span>`)}
    ${row('Type',`<select id="d_kind" ${ro}>${opts(Object.entries(KINDS),it.kind)}</select>`)}
    ${row('Labels',`<input id="d_labels" list="dl_labels" value="${esc((it.labels||[]).join(', '))}" placeholder="None" ${ro}>`)}
    ${it.kind==='epic'?'':row(it.kind==='subtask'?'Parent':'Epic',`<input id="d_parent" list="dl_parent" value="${esc(parentIt?.key||'')}" placeholder="None" ${ro}>`)}
    ${['epic','subtask'].includes(it.kind)?'':row('Sprint',`<select id="d_sprint" ${ro}>${opts(sprintsOf(pid).filter(s=>s.state!=='closed'||s._id===it.sprint).map(s=>[s._id,s.name+(s.state==='active'?' (active)':'')]),it.sprint,'None')}</select>`)}
    ${row('Points',`<input id="d_points" type="number" min="0" step="0.5" value="${esc(it.points??'')}" placeholder="None" ${ro}>`)}
    ${row('Priority',`<span class="who" style="width:100%">${IC[it.priority]||''}<select id="d_priority" ${ro}>${opts(PRI,it.priority)}</select></span>`)}
    ${row('Components',`<input id="d_components" list="dl_comps" value="${esc((it.components||[]).join(', '))}" placeholder="None" ${ro}>`)}
    ${row('Release',`<select id="d_version" ${ro}>${opts((p.versions||[]).map(v=>v.name),it.version,'None')}</select>`)}
    ${row('Start date',`<input type="date" id="d_start" value="${esc(it.start||'')}" ${ro}>`)}
    ${row('Due date',`<input type="date" id="d_due" value="${esc(it.due||'')}" ${ro}>`)}
    ${it.due?'':row('If no date',`<input id="d_dueNote" value="${esc(it.dueNote||'')}" placeholder="TBC, Ongoing" ${ro}>`)}
    ${row('Original estimate',`<input id="d_estimate" value="${est?esc(hrs(est)):''}" placeholder="e.g. 2d 4h" ${ro}>`)}
    ${row('Time tracking',`<div style="width:100%;cursor:${canWrite()?'pointer':'default'}" data-act="log" title="Log work"><div class="tt"><div class="bar"><i style="width:${lg||est?Math.min(100,lg/Math.max(lg,est)*100):0}%"></i></div></div><div class="note" style="display:flex;justify-content:space-between"><span>${hrs(lg)} logged</span><span>${est?hrs(rem)+' remaining':'No estimate'}</span></div></div>`)}
    ${p.launches?row('Product',`<input id="d_product" list="dl_prod" value="${esc(it.product)}" placeholder="None" ${ro}>`)+row('Launch',`<select id="d_launch" ${ro}>${opts(S.launches.slice().sort((a,b)=>a.order-b.order).map(l=>l.code),it.launch,'None')}</select>`):''}
    ${row('Team',`<input id="d_team" list="dl_team" value="${esc(it.team)}" placeholder="None" ${ro}>`)}
    ${it.baseline||it.kind==='gate'?row(`Baseline${slip>0?` <b style="color:var(--red)">+${slip}d</b>`:''}`,`<input type="date" id="d_baseline" value="${esc(it.baseline||'')}" ${ro}>`):''}
    ${it.kind==='gate'?row('Sign-off',`<input id="d_signoff" list="dl_people" value="${esc(it.signoff||'')}" ${ro}>`)+row('Depends on',`<input id="d_dependency" value="${esc(it.dependency||'')}" ${ro}>`):''}
    ${it.kind==='task'&&(it.gateRefs||[]).length?row('Gate items',`<input id="d_gateRefs" value="${esc((it.gateRefs||[]).map(g=>S.issues.get(g)?.key||g).join(', '))}" ${ro}>`):''}
    ${it.kind==='bug'?row('Environment',`<input id="d_env" value="${esc(it.env||'')}" placeholder="Build or staging URL" ${ro}>`)+row('Found by',`<input id="d_foundBy" list="dl_people" value="${esc(it.foundBy||'')}" ${ro}>`):''}
    ${row('Completed',`<input type="date" id="d_completedOn" value="${esc(it.completedOn||'')}" ${ro}>`)}
    ${(it.watchers||[]).length?row('Watchers',`<span class="who" style="gap:2px">${it.watchers.slice(0,8).map(n=>av(n,22)).join('')}</span>`):''}
   </div></details>
   <p class="note" style="margin:10px 2px">${it.created?`Created ${esc(fmtL(dayOf(it.created)))}`:'Imported from the roadmap sheet'}${it.updated?`<br>Updated ${esc(ago(it.updated))}`:''}${it.completedOn?`<br>Resolved ${esc(fmtL(it.completedOn))}`:''}</p>
  </div></div>
  <datalist id="dl_people">${people.map(x=>`<option value="${esc(x)}">`).join('')}</datalist><datalist id="dl_prod">${products().map(x=>`<option value="${esc(x)}">`).join('')}</datalist><datalist id="dl_team">${[...new Set(all().map(i=>i.team).filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
  <datalist id="dl_parent">${parentOpts.map(x=>`<option value="${esc(x)}">`).join('')}</datalist><datalist id="dl_labels">${[...new Set(all().flatMap(i=>i.labels||[]))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist><datalist id="dl_comps">${(p.components||[]).map(x=>`<option value="${esc(x)}">`).join('')}</datalist>${linkForm?`<datalist id="dl_keys">${all().filter(x=>x.id!==it.id).slice(0,400).map(x=>`<option value="${esc(x.key)}">${esc(x.title)}</option>`).join('')}</datalist>`:''}`;
  const ta=$('#d_title');if(ta){ta.style.height='auto';ta.style.height=ta.scrollHeight+'px'}
}
const keyToId=k=>{k=(k||'').trim().toLowerCase();if(!k)return '';return all().find(i=>i.key.toLowerCase()===k||i.id===k)?.id||null};
function readField(f,v){if(['due','baseline','completedOn','start'].includes(f))return v||null;if(f==='gateRefs')return v.split(/[,\s]+/).map(keyToId).filter(Boolean);
  if(f==='labels'||f==='components')return csv(v);if(f==='points')return v===''?null:+v;if(f==='estimate'){if(!v.trim())return null;const h=parseHrs(v);if(h==null){toast('Use a time like 3d, 4h or 2d 4h');return undefined}return h}
  if(f==='parent'){const id=keyToId(v);if(id===null){toast('No item with key '+v);return undefined}return id}return v}
const I=$('#issue');
I.addEventListener('change',e=>{const id=e.target.id;if(!id.startsWith('d_')||['d_comment','d_addsub','d_notesEdit'].includes(id))return;const f=id.slice(2),v=readField(f,e.target.value);if(v===undefined)return;
  const ch={[f]:v};if(f==='kind'&&v==='subtask')ch.sprint='';patchIssue(openId,ch);if(f==='status'&&/block/i.test(v))setTimeout(()=>$('#d_blockedReason')?.focus(),50)});
I.addEventListener('input',e=>{const t=e.target;if(t.id==='d_title'){t.style.height='auto';t.style.height=t.scrollHeight+'px'}if(t.id!=='d_comment')return;const b=$('#mbox'),m=t.value.slice(0,t.selectionStart).match(/@([\w ]{0,20})$/);
  if(!m){b.innerHTML='';return}const q=m[1].toLowerCase();const hits=S.team.filter(x=>x.name.toLowerCase().startsWith(q)||(x.aliases||[]).some(a=>a.toLowerCase().startsWith(q))||x.name.toLowerCase().includes(' '+q)).slice(0,6);
  b.innerHTML=hits.length?`<div class="mbox">${hits.map(x=>`<button type="button" data-mpick="${esc(x.name)}" data-mlen="${m[0].length}">${av(x.name,22)}${esc(x.name)}</button>`).join('')}</div>`:''});
I.addEventListener('keydown',e=>{const t=e.target;
  if(e.key==='Enter'&&t.id==='d_addsub'&&t.value.trim()){const it=S.issues.get(openId);const sub=createIssue({title:t.value.trim(),kind:it.kind==='epic'?'task':'subtask',parent:it.id,project:projOf(it),product:it.product||'',launch:it.launch||'',sprint:it.kind==='epic'?'':''});if(sub){toast(sub.key+' created');t.value='';t.blur();renderIssue();setTimeout(()=>$('#d_addsub')?.focus(),30)}}
  if(e.key==='Enter'&&t.id==='d_title'){e.preventDefault();t.blur()}
  if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)&&t.id==='d_comment')$('#d_addc').click();
  if(e.key==='Enter'&&t.id==='lk_key'){e.preventDefault();$('#lk_add').click()}
  if(e.key==='Enter'&&t.id==='d_descView')t.click()});
I.addEventListener('click',e=>{
  const t=e.target,c=s=>t.closest(s),it=S.issues.get(openId);if(!it)return;const mp=c('[data-mpick]');
  if(mp){const ta=$('#d_comment'),pos=ta.selectionStart,len=+mp.dataset.mlen;ta.value=ta.value.slice(0,pos-len)+'@'+mp.dataset.mpick+' '+ta.value.slice(pos);$('#mbox').innerHTML='';ta.focus();return}
  if(c('#d_close'))return closeIssue();
  if(t.id==='d_copy'||c('[data-act="copy"]')){e.preventDefault();navigator.clipboard.writeText(location.href.split('#')[0]+'#i-'+openId).then(()=>toast('Link copied'),()=>toast('Copy was blocked by the browser'));return}
  if(c('#d_watch')){const ws=it.watchers||[],me=meName();patchIssue(openId,{watchers:ws.includes(me)?ws.filter(x=>x!==me):[...ws,me]});return}
  if(t.id==='d_assignme'){e.preventDefault();const m=member(meName());patchIssue(openId,{owner:(m?.aliases||[])[0]||meName()});return}
  if(t.id==='d_descView'||c('#d_descView')){if(!canWrite()||c('a'))return;editDesc=true;renderIssue();setTimeout(()=>$('#d_notesEdit')?.focus(),20);return}
  if(t.id==='d_descSave'){const v=$('#d_notesEdit').value;editDesc=false;patchIssue(openId,{notes:v});return}
  if(t.id==='d_descCancel'){editDesc=false;renderIssue();return}
  if(t.id==='d_focussub'){$('#d_addsub')?.focus();return}
  if(t.id==='d_linkbtn'){linkForm=true;renderIssue();setTimeout(()=>$('#lk_key')?.focus(),20);return}
  if(t.id==='lk_cancel'){linkForm=false;renderIssue();return}
  if(t.id==='lk_add'){const ty=$('#lk_type').value,to=keyToId($('#lk_key').value);if(!to||to===it.id){toast('Enter the key of another item');return}
    if(ty.startsWith('~')){const o=S.issues.get(to);patchIssue(to,{links:[...(o.links||[]),{type:ty.slice(1),to:it.id}]},true)}else patchIssue(openId,{links:[...(it.links||[]),{type:ty,to}]},true);linkForm=false;toast('Linked');renderIssue();return}
  if(t.dataset.unlink){e.preventDefault();const src=S.issues.get(t.dataset.unlink);patchIssue(src.id,{links:(src.links||[]).filter(l=>!(l.to===t.dataset.unlinkto&&l.type===t.dataset.unlinktype))},true);renderIssue();return}
  const ac=c('[data-act]');if(ac){const a=ac.dataset.act;ac.closest('details')?.removeAttribute('open');
    if(a==='flag'){patchIssue(openId,{flagged:!it.flagged});return}if(a==='star'){toggleStar('items',it.id);renderIssue();return}
    if(a==='log'){if(!canWrite())return;form('Log work',[['spent','Time spent (e.g. 3h 30m, 1d)','text','',1],['day','Date','date'],['note','Work description','area']],{day:TODAY},o=>{const h=parseHrs(o.spent);if(!h){toast('Enter time spent, like 2h or 1d 4h');return false}patchIssue(openId,{worklog:[...(it.worklog||[]),{id:uid('w'),by:myId,at:nowISO(),day:o.day||TODAY,hours:h,note:o.note}]});itab='worklog';renderIssue()});return}
    if(a==='clone'){const {id:_a,key:_b,_id,history:_h,worklog:_w,attachments:_t,created:_c,updated:_u,completedOn:_d,...rest}=it;const n=createIssue({...rest,title:'CLONE - '+it.title,status:firstOf(projOf(it),'todo'),links:[{type:'clones',to:it.id}]});if(n){toast(n.key+' created');openItem(n.id)}return}
    if(a==='move'){form('Move '+it.key,[['to','Move to workspace','select',projs().filter(x=>x._id!==projOf(it)).map(x=>[x._id,x.name])]],{},o=>{if(!o.to)return false;const {key}=nextKey(o.to);const st=statusesOf(o.to).some(s=>s.name===it.status)?it.status:firstOf(o.to,catOf(it));
      patchIssue(openId,{project:o.to,key,status:st,sprint:'',version:'',oldKeys:[...(it.oldKeys||[]),it.key]});toast(`Moved to ${projById(o.to).name} as ${key}`);setProj(o.to);renderIssue()},null,projs().length<2?'Create another workspace first.':'Sprint and fix version are cleared. The status carries over where the target workflow has it.');return}
    if(a==='delete'){form('Delete '+it.key+'?',[],{},()=>{const kids=childrenOf(it.id);S.issues.delete(it.id);remove('issues/'+it.id);for(const k of kids)patchIssue(k.id,{parent:''},true);closeIssue();toast(it.key+' deleted')},null,`You're about to permanently delete this item, its comments and attachments. ${childrenOf(it.id).length?'Its child items stay, without a parent.':''}`,'Delete');return}}
  if(t.id==='d_addc'){const tx=$('#d_comment').value.trim();if(!tx)return;const ments=S.team.filter(m=>tx.includes('@'+m.name)).map(m=>m.name);
    const cid=uid('c');const cmt={issue:openId,text:tx,by:myId,at:nowISO(),mentions:ments};if(!put('comments/'+cid,cmt))return;S.comments.push({_id:cid,...cmt});
    let ws=it.watchers||[];for(const n of [...ments,meName()])if(n&&!ws.includes(n))ws=[...ws,n];if(ws.length!==(it.watchers||[]).length)patchIssue(openId,{watchers:ws},true);$('#d_comment').value='';renderIssue();return}
  if(t.dataset.itab){itab=t.dataset.itab;renderIssue();return}
  if(t.dataset.delc){e.preventDefault();S.comments=S.comments.filter(x=>x._id!==t.dataset.delc);remove('comments/'+t.dataset.delc);renderIssue();return}
  if(t.dataset.delw){e.preventDefault();patchIssue(openId,{worklog:(it.worklog||[]).filter(x=>x.id!==t.dataset.delw)});return}
  if(t.id==='d_attach'){$('#fileIn').click();return}
  if(t.dataset.delatt!=null){e.preventDefault();const at=[...(it.attachments||[])];at.splice(+t.dataset.delatt,1);patchIssue(openId,{attachments:at});return}
  const o=c('[data-open]');if(o){e.preventDefault();openItem(o.dataset.open)}
});
$('#fileIn').addEventListener('change',async e=>{const files=[...e.target.files];e.target.value='';if(!files.length||!assets||!openId)return;
  const it=S.issues.get(openId);let at=[...(it.attachments||[])];
  for(const f of files){if(f.size>32*1024*1024){toast(f.name+' is over 32 MB');continue}toast('Uploading '+f.name+'…');
    try{const r=await assets.upload(f);at.push({id:r.id,name:f.name,type:r.contentType||f.type,size:r.sizeBytes||f.size,by:myId,at:nowISO()})}catch(err){toast('Could not upload '+f.name+': '+(err?.message||err))}}
  if(at.length!==(it.attachments||[]).length){patchIssue(openId,{attachments:at});toast('Attached')}});
$('#scrim').addEventListener('click',e=>{if(e.target.id==='scrim')closeIssue()});

/* ===== dialogs ===== */
function form(title,fields,vals,onSave,onDelete,note,okLabel='Save'){
  const f=$('#mform');
  f.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:20px;line-height:24px">${esc(title)}</h2><button type="button" class="ibtn" id="mx" aria-label="Close">✕</button></div>${note?`<div class="note" style="margin-top:6px;font-size:14px;line-height:20px;color:var(--ink)">${note}</div>`:''}
  ${fields.length?`<div class="fg">${fields.map(([k,l,type,o,req])=>type==='check'?`<label class="chk ${o==='w'?'w':''}"><input type="checkbox" name="${k}" ${vals[k]?'checked':''}> ${esc(l)}</label>`:`<label class="${type==='area'||type==='wide'?'w':''} ${req?'req':''}">${esc(l)}${type==='area'?`<textarea name="${k}" rows="3">${esc(vals[k]||'')}</textarea>`:type==='select'?`<select name="${k}">${opts(o,vals[k])}</select>`:`<input name="${k}" type="${['date','color','number'].includes(type)?type:'text'}" value="${esc(vals[k]??'')}" ${type==='list'?`list="fl_${k}"`:''} ${req?'required':''}>${type==='list'?`<datalist id="fl_${k}">${o.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`:''}`}</label>`).join('')}</div>`:''}
  <div style="display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:${fields.length?0:16}px">${onDelete?'<button type="button" class="btn danger sub" id="mdel" style="margin-right:auto">Delete</button>':''}${fields.length||okLabel!=='Close'?'<button type="button" class="btn sub" id="mcancel">Cancel</button>':''}<button class="btn ${okLabel==='Delete'?'danger':'pri'}" style="${okLabel==='Delete'?'background:var(--red);color:#fff':''}">${esc(okLabel)}</button></div>`;
  $('#modal').classList.add('on');setTimeout(()=>f.querySelector('input:not([type=checkbox]),textarea,select')?.focus(),20);
  f.onsubmit=e=>{e.preventDefault();const o={...vals};delete o._id;for(const [k,,type]of fields)o[k]=type==='check'?f.elements[k].checked:f.elements[k].value.trim();if(onSave(o)===false)return;$('#modal').classList.remove('on');render();if(openId)renderIssue()};
  $('#mx').onclick=()=>$('#modal').classList.remove('on');if($('#mcancel'))$('#mcancel').onclick=()=>$('#modal').classList.remove('on');
  if(onDelete)$('#mdel').onclick=e=>{if(e.target.dataset.sure){onDelete();$('#modal').classList.remove('on');render()}else{e.target.dataset.sure=1;e.target.textContent='Click again to delete'}};
}
function createDialog(pre={}){if(!canWrite())return toast('You have view-only access');const pid=pre.project||curProj,p=projById(pid)||DEFPROJ;
  const people=S.team.map(m=>[(m.aliases||[])[0]||m.name,m.name]);
  const fields=[['project','Workspace','select',projs().map(x=>[x._id,`${x.name} (${x.key})`]),1],['kind','Type','select',Object.entries(KINDS),1],['status','Status','select',statusesOf(pid).map(s=>s.name)],['priority','Priority','select',PRI],
    ['title','Title','wide','',1],['notes','Description','area'],['owner','Assignee','select',[['','Unassigned'],...people]],['parent',pre.kind==='subtask'?'Parent key':'Epic','select',[['','None'],...epicsOf(pid).map(e=>[e.key,e.title])]],
    ['sprint','Sprint','select',[['','None (backlog)'],...sprintsOf(pid).filter(s=>s.state!=='closed').map(s=>[s._id,s.name])]],['due','Due date','date'],['labels','Labels','list',[...new Set(all().flatMap(i=>i.labels||[]))]],['points','Points','number'],['another','Create another','check','w']];
  if(p.launches)fields.splice(10,0,['product','Product','list',products()]);
  form('Create',fields,{project:pid,kind:pre.kind||ls.get('lastKind','task'),status:firstOf(pid,'todo'),priority:'Normal',owner:'',parent:pre.parent?S.issues.get(pre.parent)?.key:'',sprint:pre.sprint||'',another:pre.another||false},o=>{
    if(!o.title){toast('Summary is required');return false}ls.set('lastKind',o.kind);
    const parent=o.parent?keyToId(o.parent):'';if(parent===null){toast('Unknown parent key');return false}
    const it=createIssue({project:o.project,kind:o.kind,status:statusesOf(o.project).some(s=>s.name===o.status)?o.status:firstOf(o.project,'todo'),priority:o.priority,title:o.title,notes:o.notes,owner:o.owner,parent:parent||'',sprint:o.kind==='epic'||o.kind==='subtask'?'':o.sprint,due:o.due||null,labels:csv(o.labels),points:o.points===''?null:+o.points,product:o.product||''});
    if(!it)return false;toast(`${it.key} created`);if(o.another){setTimeout(()=>createDialog({project:o.project,kind:o.kind,sprint:o.sprint,another:true}),30)}},null,'Required fields are marked with an asterisk','Create');
  $('#mform').elements.project.onchange=e=>{$('#modal').classList.remove('on');createDialog({...pre,project:e.target.value})}}
$('#newBtn').onclick=()=>createDialog();
const decF=[['ref','Ref'],['owner','Owner'],['question','What needs deciding','area'],['impact','What happens if it is not decided','area'],['answer','Answer (blank while open)','area']];
const docF=[['name','Page name'],['category','Category'],['owner','Owner'],['status','Status','select',['Active','Draft','Completed','Archived']],['updated','Last updated'],['link','Link (https)'],['purpose','Purpose','area']];
const lauF=[['status','Status','select',['Not yet scheduled','In Progress','Rescheduled','Delivered','On hold']],['current','Current date (text)'],['start','Start date','date'],['target','Target date','date'],['name','Name'],['goal','Goal','area']];
const perF=[['name','Full name'],['role','Role'],['email','Work email'],['aliases','Also known as (comma separated)']];
const sprF=[['name','Sprint name','text','',1],['goal','Sprint goal','area'],['start','Start date','date'],['end','End date','date']];
const verF=[['name','Version name','text','',1],['start','Start date','date'],['date','Release date','date'],['desc','Description','area'],['released','Released','check']];
const prjF=[['name','Name','text','',1],['key','Key (2 to 6 capital letters)','text','',1],['lead','Workspace lead'],['color','Colour','color'],['description','Description','area']];
const gadF=[['type','Widget','select',[['filter','List of items'],['pie','Pie chart'],['created','Created vs resolved'],['assigned','Assigned to me'],['sprint','Sprint burndown']]],['title','Title','text','',1],['jql','Query (for list, pie and created widgets)','wide'],['by','Pie: group by','select',[['status','Status'],['assignee','Assignee'],['priority','Priority'],['type','Type'],['labels','Labels'],['sprint','Sprint'],['space','Workspace']]],['col','Column','select',[['0','Left'],['1','Right']]]];
function upsert(list,coll,id,o){if(!put(coll+'/'+id,o))return;const i=S[list].findIndex(x=>x._id===id);const r={_id:id,...o};if(i>=0)S[list][i]=r;else S[list].push(r)}
function saveProject(ch){if(!isAdmin())return toast('Only admins can change workspace settings');const p={...P(),...ch};const id=p._id;delete p._id;if(put('projects/'+id,p)){const i=S.projects.findIndex(x=>x._id===id);if(i>=0)S.projects[i]={_id:id,...p};else S.projects.push({_id:id,...p});render()}}
function addProject(){if(!isAdmin())return toast('Only admins can create workspaces');form('New workspace',prjF,{color:'#6E5DC6',lead:meName()},o=>{o.key=o.key.toUpperCase();if(!o.name||!/^[A-Z]{2,6}$/.test(o.key)){toast('A name and a 2 to 6 letter key are needed');return false}
  if(projs().some(p=>p.key===o.key)){toast('That key is taken');return false}const id=o.key.toLowerCase();if(put('projects/'+id,{...o,statuses:DEFST.map(s=>({...s})),components:[],versions:[]})){S.projects.push({_id:id,...o,statuses:DEFST,components:[],versions:[]});setProj(id);location.hash='backlog';toast(o.name+' created')}})}
function startSprint(sp){form('Start sprint',sprF,{...sp,start:sp.start||TODAY,end:sp.end||addDays(TODAY,13)},o=>{
  if(!o.start||!o.end||o.end<o.start){toast('Set a start and an end date');return false}const items=all().filter(i=>i.sprint===sp._id);
  upsert('sprints','sprints',sp._id,{...strip(sp),...o,state:'active',startedAt:nowISO(),committedPoints:items.reduce((t,i)=>t+(+i.points||0),0),committedCount:items.length});toast(o.name+' started');location.hash='board'},null,`${plural(all().filter(i=>i.sprint===sp._id).length,'item')} will be included in this sprint.`,'Start')}
function completeSprint(sp){const items=all().filter(i=>i.sprint===sp._id),done=items.filter(isDone),open=items.filter(i=>!isDone(i));
  const next=sprintsOf(sp.project).filter(s=>s.state==='future'&&s._id!==sp._id);
  form('Complete '+sp.name,open.length?[['moveTo','Move open items to','select',[['','Backlog'],...next.map(s=>[s._id,s.name]),['__new','New sprint']]]]:[],{moveTo:next[0]?._id||''},o=>{
    let to=o.moveTo||'';if(to==='__new'){const id=uid('sp');const n=sprintsOf(sp.project).length+1;upsert('sprints','sprints',id,{project:sp.project,name:`${projById(sp.project)?.key||''} Sprint ${n}`,goal:'',state:'future',order:Date.now()});to=id}
    for(const i of open)patchIssue(i.id,{sprint:to},true);
    upsert('sprints','sprints',sp._id,{...strip(sp),state:'closed',completedAt:nowISO(),completedPoints:done.reduce((t,i)=>t+(+i.points||0),0),completedCount:done.length,committedPoints:sp.committedPoints??items.reduce((t,i)=>t+(+i.points||0),0),committedCount:sp.committedCount??items.length});toast(sp.name+' completed');repSprint=sp._id;repTab='sprintrep';location.hash='reports'},null,
    `This sprint contains <b>${plural(done.length,'completed item')}</b> and <b>${plural(open.length,'open item')}</b>.`,'Complete sprint')}
function saveFilterDialog(){const jql=jqlMode==='jql'&&location.hash==='#filters'?jqlText:null;form('Save view',[['name','Name','text','',1],['shared','Share with everyone','check','w'],['star','Add to starred','check','w']],{shared:true,star:true},o=>{if(!o.name)return false;const id=uid('f');upsert('filters','filters',id,{name:o.name,shared:o.shared,project:curProj,by:myId,...(jql?{jql}:{q:{...F},jql:fToJql()})});if(o.star)toggleStar('filters',id);toast('View saved')})}
function runFilter(f){if(f.q&&!f.jqlOnly&&f.project){setProj(f.project);F={...F0,...f.q};ls.set('filters',F);location.hash='list';render();return}jqlMode='jql';jqlText=f.jql||'';ls.set('jqlMode','jql');ls.set('jql',jqlText);location.hash==='#filters'?render():location.hash='filters'}
function saveDash(d){const id=d._id==='default'?uid('dash'):d._id;const o={name:d._id==='default'?'My dashboard':d.name,gadgets:d.gadgets,by:myId};upsert('dashboards','dashboards',id,o);curDash=id;return id}

/* ===== export for the move to LCX's own domain ===== */
async function exportAll(){const msg=$('#exportMsg'),say=x=>{if(msg)msg.textContent=x};say('Collecting…');
  const out=[],add=(coll,rows)=>rows.forEach(r=>{const {_id,id,...d}=r;out.push({coll,id:_id||id,data:d})});
  add('issues',all());for(const k of ['projects','sprints','filters','dashboards','snaps','links','launches','kpis','okrs','decisions','docs','comments'])add({snaps:'snapshots',links:'userlinks'}[k]||k,S[k]||[]);
  add('weeknotes',Object.values(S.weeknotes));out.push({coll:'meta',id:'team',data:{members:S.team}});if(S.auto)out.push({coll:'meta',id:'automation',data:S.auto});
  const files={};const ids=[...new Set(all().flatMap(i=>(i.attachments||[]).map(a=>a.id)))];let n=0;
  for(const id of ids){say(`Copying attached files ${++n} of ${ids.length}…`);try{const b=await (await fetch('/_blob/'+encodeURIComponent(id))).blob();files[id]={type:b.type,base64:await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.readAsDataURL(b)})}}catch(e){}}
  const names={};for(const l of S.links)names[l._id]=l.name;
  const blob=new Blob([JSON.stringify({format:'lcx-helm-export',version:1,exportedAt:nowISO(),docs:out,files,names})],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`lcx-helm-export-${TODAY}.json`;document.body.appendChild(a);a.click();a.remove();
  say(`Exported ${plural(out.length,'record')} and ${plural(Object.keys(files).length,'file')}${ids.length>Object.keys(files).length?` (${ids.length-Object.keys(files).length} could not be copied)`:''}. If no download started, your browser blocked it: open LCX Helm in its own tab and try again.`)}

/* ===== bulk and ranking ===== */
function applyBulk(field,val){const ids=[...selected];if(!ids.length)return;
  if(field==='clear'){selected.clear();render();return}if(field==='delete'){form(`Delete ${plural(ids.length,'item')}?`,[],{},()=>{for(const id of ids){S.issues.delete(id);remove('issues/'+id)}selected.clear();toast('Deleted')},null,'This cannot be undone.','Delete');return}
  for(const id of ids){const ch=field==='sprint'?{sprint:val==='__bl'?'':val}:field==='owner'?{owner:val==='__none'?'':val}:field==='parent'?{parent:val==='__none'?'':val}:field==='flag'?{flagged:true}:{[field]:val};patchIssue(id,ch,true)}
  toast(`Updated ${plural(ids.length,'item')}`);render()}
function rankBefore(dragId,targetId,sectionItems){const list=sectionItems.filter(i=>i.id!==dragId).sort(blSort),r=effRank(list),ix=list.findIndex(i=>i.id===targetId);
  if(ix<0){const last=list[list.length-1];return last?r.get(last.id)+1:1000}const prev=list[ix-1];return prev?(r.get(prev.id)+r.get(targetId))/2:r.get(targetId)-1}

/* ===== main events ===== */
const main=$('#main');
main.addEventListener('click',e=>{
  const t=e.target,c=s=>t.closest(s);
  const sb=c('[data-star]');if(sb){e.stopPropagation();toggleStar(sb.dataset.star,sb.dataset.sid);return}
  if(t.dataset.selrow!=null){e.stopPropagation();t.checked?selected.add(t.dataset.selrow):selected.delete(t.dataset.selrow);render();return}
  if(t.id==='selAll'){const ids=projItems().filter(pass).map(i=>i.id);if(t.checked)ids.forEach(i=>selected.add(i));else selected.clear();render();return}
  if(c('.bulk')){const b=c('button[data-bulk]');if(b)applyBulk(b.dataset.bulk);return}
  if(t.dataset.home){homeProduct=t.dataset.home;ls.set('homeProduct',homeProduct);render();return}
  if(t.dataset.gate){gateProduct=t.dataset.gate;ls.set('gateProduct',gateProduct);render();return}
  if(t.dataset.gp){gateProduct=t.dataset.gp;ls.set('gateProduct',gateProduct)}
  if(t.dataset.preset==='overdue'){F={...F0,overdue:true};ls.set('filters',F)}
  if(t.dataset.bmode){boardMode=t.dataset.bmode;ls.set('boardMode',boardMode);render();return}
  if(t.dataset.kq){kq={...kq,[t.dataset.kq]:!kq[t.dataset.kq]};ls.set('kq',kq);render();return}
  const kc=c('[data-kcollapse]');if(kc){const k='kcol.'+curProj,n=kc.dataset.kcollapse,cur=ls.get(k,[]);ls.set(k,cur.includes(n)?cur.filter(x=>x!==n):[...cur,n]);render();return}
  if(t.dataset.kshowall){ls.set('kcol.'+curProj,[]);render();return}
  const kl=c('[data-klanecol]');if(kl){const k='klane.'+kl.dataset.klanecol;ls.set(k,!ls.get(k,false));render();return}
  if(t.dataset.rtablink){repTab=t.dataset.rtablink;ls.set('repTab',repTab)}
  if(t.id==='kset'){kanbanSettings();return}
  if(t.dataset.rtab){repTab=t.dataset.rtab;ls.set('repTab',repTab);render();return}
  if(t.dataset.fy){fyTab=t.dataset.fy;ls.set('fyTab',fyTab);render();return}
  if(t.dataset.settab){setTab=t.dataset.settab;render();return}
  if(t.dataset.jm){jqlMode=t.dataset.jm;if(jqlMode==='jql'&&!jqlText)jqlText=fToJql();ls.set('jqlMode',jqlMode);ls.set('jql',jqlText);render();return}
  if(t.id==='jqlRun'){jqlText=$('#jqlIn').value;ls.set('jql',jqlText);render();return}
  if(t.dataset.cal!=null){const v=+t.dataset.cal;if(!v)calMonth=TODAY.slice(0,7);else{const [y,m]=calMonth.split('-').map(Number),d=new Date(y,m-1+v,1);calMonth=isoOf(d).slice(0,7)}render();return}
  if(t.dataset.dayall){F={...F0};jqlMode='jql';jqlText=`space = ${P().key} AND due = ${t.dataset.dayall}`;ls.set('jqlMode','jql');ls.set('jql',jqlText);e.preventDefault();location.hash='filters';return}
  if(t.dataset.verf){F={...F0,version:t.dataset.verf};ls.set('filters',F)}
  const cs=c('[data-colsec]');if(cs){const k='col.'+cs.dataset.colsec;ls.set(k,!ls.get(k,false));render();return}
  const lc=c('[data-lanecol]');if(lc){const k='lane.'+lc.dataset.lanecol;ls.set(k,!ls.get(k,false));render();return}
  const ef=c('[data-epicf]');if(ef){F.epic=ef.dataset.epicf;ls.set('filters',F);render();return}
  if(t.id==='toggleEpics'||c('#toggleEpics')){epicPanel=!epicPanel;ls.set('epicPanel',epicPanel);render();return}
  const gp=c('[data-goproj]');if(gp){setProj(gp.dataset.goproj);location.hash==='#home'?render():location.hash='home';return}
  const rf=c('[data-runfilter]');if(rf){runFilter(S.filters.find(f=>f._id===rf.dataset.runfilter));return}
  if(t.dataset.delfilter){e.stopPropagation();const id=t.dataset.delfilter;S.filters=S.filters.filter(f=>f._id!==id);remove('filters/'+id);render();return}
  const dl=c('[data-dash]');if(dl){curDash=dl.dataset.dash;location.hash='dashboards';render();return}
  const pf=c('[data-person-f]');if(pf){F.owner=F.owner===pf.dataset.personF?'':pf.dataset.personF;ls.set('filters',F);render();return}
  const pe=c('[data-person]'),de=c('[data-deptf]');
  if(pe&&!c('button')){F={...F0,owner:pe.dataset.person,hideDone:true};ls.set('filters',F);location.hash='list';return}
  if(de){F={...F0,dept:de.dataset.deptf,hideDone:true};ls.set('filters',F);location.hash='list';return}
  if(t.id==='fclear'){F={...F0};ls.set('filters',F);render();return}
  if(t.id==='moreDone'){ls.set('allDone',!ls.get('allDone',false));render();return}
  if(t.dataset.sort){const k=t.dataset.sort;sortBy={k,d:sortBy.k===k?-sortBy.d:1};ls.set('sort',sortBy);render();return}
  const copy=(txt,msg)=>navigator.clipboard.writeText(txt).then(()=>toast(msg),()=>toast('Copy was blocked by the browser'));
  const csvOf=items=>[['Key','Type','Title','Status','Assignee','Priority','Due date','Points','Sprint','Epic','Labels','Components','Release','Workspace','Product','Description']].concat(items.map(i=>[i.key,KINDS[i.kind],i.title,i.status,i.owner,i.priority,i.due||i.dueNote,i.points,spName(i.sprint),S.issues.get(i.parent)?.key,(i.labels||[]).join(';'),(i.components||[]).join(';'),i.version,projById(projOf(i))?.key,i.product,i.notes])).map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\n');
  if(t.id==='copyCsv'){const items=projItems().filter(pass);copy(csvOf(items),`Copied ${plural(items.length,'row')}. Paste into Google Sheets.`);return}
  if(t.id==='copyCsvF'){let items=[];try{items=jqlMode==='jql'?jqlRun(jqlText):projItems().filter(pass)}catch(err){}copy(csvOf(items),`Copied ${plural(items.length,'row')}.`);return}
  if(t.id==='copyPost'){copy(mondayPost(),'Copied. Paste it into #defi.');return}
  if(t.id==='copyStatus'){copy(statusUpdate(),'Status update copied');return}
  if(t.id==='saveFilter'){saveFilterDialog();return}
  if(t.id==='addWeek'){const ws=weeks(),n=ws.length?addDays(ws[ws.length-1],7):TODAY;if(!extraWeeks.includes(n))extraWeeks.push(n);render();return}
  if(t.id==='addSprint'){if(!canWrite())return;const n=sprintsOf(curProj).length+1;form('Create sprint',sprF,{name:`${P().key} Sprint ${n}`},o=>{if(!o.name)return false;upsert('sprints','sprints',uid('sp'),{project:curProj,...o,state:'future',order:Date.now()})},null,'','Create');return}
  if(t.dataset.start){startSprint(S.sprints.find(s=>s._id===t.dataset.start));return}
  if(t.dataset.complete){completeSprint(S.sprints.find(s=>s._id===t.dataset.complete));return}
  if(t.dataset.editsprint){const sp=S.sprints.find(s=>s._id===t.dataset.editsprint);form('Edit sprint: '+sp.name,sprF,sp,o=>upsert('sprints','sprints',sp._id,{...strip(sp),...o}),isAdmin()?()=>{for(const i of all().filter(i=>i.sprint===sp._id))patchIssue(i.id,{sprint:''},true);S.sprints=S.sprints.filter(s=>s._id!==sp._id);remove('sprints/'+sp._id)}:null);return}
  if(t.id==='addEpic'){createDialog({kind:'epic'});return}
  if(t.id==='addDec'){const n=Math.max(0,...S.decisions.map(d=>+(d.ref.match(/\d+/)?.[0]||0)))+1;form('Log a decision',decF,{ref:'D-'+n,created:TODAY,project:curProj},o=>upsert('decisions','decisions',uid('d-'),o));return}
  if(t.dataset.editdec){const d=S.decisions.find(x=>x._id===t.dataset.editdec);form('Edit '+d.ref,decF,d,o=>upsert('decisions','decisions',d._id,o),()=>{S.decisions=S.decisions.filter(x=>x._id!==d._id);remove('decisions/'+d._id)});return}
  if(t.id==='addDoc'){form('Add a page link',docF,{status:'Active',project:curProj},o=>upsert('docs','docs',uid('d'),o));return}
  if(t.dataset.editdoc){const d=S.docs.find(x=>x._id===t.dataset.editdoc);form('Edit page link',docF,d,o=>upsert('docs','docs',d._id,o),()=>{S.docs=S.docs.filter(x=>x._id!==d._id);remove('docs/'+d._id)});return}
  const el=c('[data-editlaunch]');if(el){if(!canWrite())return;const l=S.launches.find(x=>x.code===el.dataset.editlaunch);form('Edit '+l.code,lauF,l,o=>{for(const k of['target','start'])o[k]=/^\d{4}-\d\d-\d\d$/.test(o[k])?o[k]:null;upsert('launches','launches',l._id,o)});return}
  if(t.id==='exportAll'){exportAll();return}
  if(t.id==='importPick'){$('#importFile').click();return}
  if(t.id==='inviteAcct'){const have=new Set(LCX.members().map(m=>m.email.toLowerCase()));const cand=S.team.filter(m=>!m.email||!have.has(m.email.toLowerCase()));
    form('Add a person',[['name','Full name','list',cand.map(m=>m.name),1],['email','Work email','text','',1],['role','Role','select',[['member','Member'],['viewer','Viewer'],['admin','Admin']]],['how','How they get in','select',[['password','I set a temporary password'],['email','Send them an invite email']]],['password','Temporary password (at least 10 characters)','wide']],{role:'member',how:'password',password:Array.from(crypto.getRandomValues(new Uint8Array(9)),b=>'abcdefghjkmnpqrstuvwxyz23456789'[b%31]).join('').replace(/(.{3})(?=.)/g,'$1-')},o=>{
      if(!o.name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)){toast('Enter a name and a valid email');return false}
      if(o.how==='password'&&o.password.length<10){toast('The temporary password needs at least 10 characters');return false}
      LCX.invoke('invite',{name:o.name,email:o.email,role:o.role,password:o.how==='password'?o.password:''}).then(()=>{toast(o.how==='password'?`Account ready. Send ${o.email} the address and temporary password.`:'Invite sent to '+o.email);LCX.reloadMembers().then(render)},e=>toast(e.message||String(e)))},null,'With a temporary password, share it with them yourself. They choose their own password and set up a two-factor code the first time they sign in. Invite emails need an email sender set up in Supabase.','Add');
    const nm=$('#mform').elements.name;nm.addEventListener('change',()=>{const m=S.team.find(x=>x.name===nm.value);const em=$('#mform').elements.email;if(m?.email&&!em.value.trim())em.value=m.email});return}
  const ab=c('[data-acct]');if(ab){ab.closest('details')?.removeAttribute('open');const a=ab.dataset.acct,uid=ab.dataset.uid,m=LCX.members().find(x=>x.user_id===uid);if(!m)return;
    const go=()=>LCX.invoke(a,{user_id:uid,active:ab.dataset.active}).then(()=>{toast({resend:'Invite sent again',reset_mfa:'Two-factor reset. They set it up again at next sign-in.',set_active:'Saved',remove:'Account removed'}[a]);LCX.reloadMembers().then(render)},e=>toast(e.message||String(e)));
    if(a==='remove')form(`Remove ${m.name}'s account?`,[],{},()=>{go()},null,'They can no longer sign in. Their items, comments and history stay.','Delete');
    else if(a==='reset_mfa')form(`Reset two-factor for ${m.name}?`,[],{},()=>{go()},null,'Use this when someone loses their phone. They are signed out and set up a new code at their next sign-in.','Reset');
    else go();return}
  if(t.id==='addPerson'){form('Add person',perF,{},o=>{o.aliases=csv(o.aliases);if(!o.name)return false;S.team.push(o);if(put('meta/team',{members:S.team}))renderMe()});return}
  if(t.dataset.editperson){e.stopPropagation();const i=+t.dataset.editperson,m=S.team[i];form('Edit '+m.name,perF,{...m,aliases:(m.aliases||[]).join(', ')},o=>{o.aliases=csv(o.aliases);S.team[i]=o;put('meta/team',{members:S.team})},()=>{S.team.splice(i,1);put('meta/team',{members:S.team})});return}
  if(t.id==='addProj'){addProject();return}
  const si=c('[data-spicon]');if(si){const k=si.dataset.spicon;if(k==='letters')saveProject({icon:'letters'});else if(k==='lcx')saveProject({icon:LCX_MARK});else $('#spIconFile').click();return}
  if(t.id==='ps_save'){saveProject({name:$('#ps_name').value.trim()||P().name,lead:$('#ps_lead').value.trim(),color:$('#ps_color').value,description:$('#ps_desc').value.trim()});toast('Saved');return}
  if(t.id==='ps_compsSave'){saveProject({components:csv($('#ps_comps').value)});toast('Components saved');return}
  if(t.id==='addVer'){form('Create version',verF,{},o=>{if(!o.name)return false;if((P().versions||[]).some(v=>v.name===o.name)){toast('That version exists');return false}saveProject({versions:[...(P().versions||[]),o]})},null,'','Create');return}
  if(t.dataset.editver){const i=+t.dataset.editver,v=P().versions[i];form('Edit '+v.name,verF,v,o=>{const vs=[...P().versions];vs[i]=o;if(o.name!==v.name)for(const it of projItems().filter(x=>x.version===v.name))patchIssue(it.id,{version:o.name},true);saveProject({versions:vs})},()=>{const vs=[...P().versions];vs.splice(i,1);saveProject({versions:vs})});return}
  if(t.dataset.release){const i=+t.dataset.release,v=P().versions[i],open=projItems().filter(x=>x.version===v.name&&!isDone(x)),others=(P().versions||[]).filter(x=>!x.released&&x.name!==v.name);
    form('Release '+v.name,[['date','Release date','date'],...(open.length?[['moveTo','Move open items to','select',[['','Leave them in this version'],...others.map(x=>[x.name,x.name]),['__none','No version']]]]:[])],{date:v.date||TODAY},o=>{for(const it of open)if(o.moveTo)patchIssue(it.id,{version:o.moveTo==='__none'?'':o.moveTo},true);const vs=[...P().versions];vs[i]={...v,date:o.date||TODAY,released:true};saveProject({versions:vs});toast(v.name+' released')},null,open.length?`${plural(open.length,'item')} in this version ${open.length===1?'is':'are'} still open.`:'All items in this version are done.','Release');return}
  if(t.id==='wfAdd'){wfDraft.rows.push({id:uid('s'),name:'New status',cat:'doing'});render();return}
  if(t.dataset.wfup!=null||t.dataset.wfdown!=null){const i=+(t.dataset.wfup??t.dataset.wfdown),j=t.dataset.wfup!=null?i-1:i+1,r=wfDraft.rows;if(j<0||j>=r.length)return;[r[i],r[j]]=[r[j],r[i]];render();return}
  if(t.dataset.wfdel!=null){const i=+t.dataset.wfdel,s=wfDraft.rows[i],n=projItems().filter(x=>x.status===(s.orig||s.name)).length;if(n){toast(`${plural(n,'item')} ${n===1?'is':'are'} in "${s.orig||s.name}". Move them first.`);return}wfDraft.rows.splice(i,1);render();return}
  if(t.id==='wfSave'){const r=wfDraft.rows;if(!r.some(s=>s.cat==='done')||!r.some(s=>s.cat==='todo')){toast('Keep at least one To Do and one Done status');return}
    if(new Set(r.map(s=>s.name.trim())).size!==r.length){toast('Status names must be different');return}
    let moved=0;for(const s of r){if(s.orig&&s.orig!==s.name.trim()){for(const i of projItems().filter(x=>x.status===s.orig)){patchIssue(i.id,{status:s.name.trim()},true);moved++}}}
    saveProject({statuses:r.map(s=>({id:s.id||uid('s'),name:s.name.trim(),cat:s.cat,...(+s.wip?{wip:+s.wip}:{})}))});wfDraft=null;toast('Workflow saved'+(moved?`, ${plural(moved,'item')} moved`:''));return}
  if(t.id==='newDash'){form('Create dashboard',[['name','Name','text','',1]],{},o=>{if(!o.name)return false;const id=uid('dash');upsert('dashboards','dashboards',id,{name:o.name,gadgets:DEFDASH().gadgets,by:myId});curDash=id},null,'','Create');return}
  if(t.id==='addGadget'){const d=S.dashboards.find(x=>x._id===curDash)||DEFDASH();form('Add widget',gadF,{type:'filter',col:'0',jql:`space = ${P().key} AND statusCategory != Done ORDER BY priority ASC`},o=>{if(!o.title)return false;try{if(o.jql)jqlParse(o.jql)}catch(err){toast(err.message);return false}saveDash({...d,gadgets:[...(d.gadgets||[]),{...o,col:+o.col}]})},null,'','Add');return}
  if(t.dataset.editg){const d=S.dashboards.find(x=>x._id===curDash);const i=+t.dataset.editg,g=d.gadgets[i];form('Edit widget',gadF,{...g,col:String(g.col??i%2)},o=>{try{if(o.jql)jqlParse(o.jql)}catch(err){toast(err.message);return false}const gs=[...d.gadgets];gs[i]={...o,col:+o.col};saveDash({...d,gadgets:gs})},()=>{const gs=[...d.gadgets];gs.splice(i,1);saveDash({...d,gadgets:gs})});return}
  if(c('select,input,a[href^="http"],button,label,summary'))return;
  const o=c('[data-open]');if(o){e.preventDefault();openItem(o.dataset.open)}
});
main.addEventListener('input',e=>{const t=e.target;
  if(t.id==='fq'){F.q=t.value;ls.set('filters',F);clearTimeout(main.h);main.h=setTimeout(()=>{const p=t.selectionStart;t.blur();render();const q=$('#fq');if(q){q.focus();q.setSelectionRange(p,p)}},250)}
  if(t.dataset.wfname!=null)wfDraft.rows[+t.dataset.wfname].name=t.value;if(t.dataset.wfwip!=null)wfDraft.rows[+t.dataset.wfwip].wip=t.value});
main.addEventListener('keydown',e=>{const t=e.target;
  if(e.key==='Enter'&&t.id==='jqlIn'&&!e.shiftKey){e.preventDefault();jqlText=t.value;ls.set('jql',jqlText);t.blur();render()}
  if(e.key==='Enter'&&t.dataset.qadd!=null&&t.value.trim()){const it=createIssue({title:t.value.trim(),sprint:t.dataset.qadd,project:curProj});if(it){toast(it.key+' created');t.value='';t.blur();render();setTimeout(()=>document.querySelector(`[data-qadd="${CSS.escape(t.dataset.qadd)}"]`)?.focus(),30)}}});
main.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.acctrole){LCX.setRole(t.dataset.acctrole,t.value).then(()=>toast('Role changed'),e=>{toast(e.message||String(e));LCX.reloadMembers().then(render)});return}
  if(t.id==='importFile'&&t.files[0]){const say=x=>{window.__importMsg=x;const m=$('#importMsg');if(m)m.textContent=x};const f=t.files[0];t.value='';say('Reading the file…');
    f.text().then(txt=>LCX.importExport(JSON.parse(txt),say)).then(r=>{say(`Done. Imported ${plural(r.records,'record')}${r.merged?` (${r.merged} updated in place)`:''} and ${plural(r.files,'file')}${r.skipped?`; ${r.skipped} skipped because they are not here`:''}${r.missed?`; ${r.missed} files could not be copied`:''}.`);toast('Import finished')},e=>say('Import stopped: '+(e.message||e)));return}
  if(t.id==='spIconFile'&&t.files[0]){const f=t.files[0];t.value='';if(f.size>2*1024*1024){toast('Use an image under 2 MB');return}toast('Uploading…');assets.upload(f).then(r=>{saveProject({icon:'blob:'+r.id});toast('Workspace icon updated')},e=>toast('Upload failed: '+(e.message||e)));return}
  if(t.id==='groupSel'){groupBy=t.value;ls.set('group',groupBy);render();return}
  if(t.id==='swimSel'){swim=t.value;ls.set('swim',swim);render();return}
  if(t.id==='kswimSel'){kswim=t.value;ls.set('kswim',kswim);render();return}
  if(t.id==='repSprint'){repSprint=t.value;render();return}
  if(t.id==='dashSel'){curDash=t.value;render();return}
  if(t.dataset.colpick){listCols=t.checked?[...new Set([...listCols,t.dataset.colpick])].sort((a,b)=>Object.keys(LCOLS).indexOf(a)-Object.keys(LCOLS).indexOf(b)):listCols.filter(x=>x!==t.dataset.colpick);ls.set('cols',listCols);render();return}
  if(t.id==='fsaved'){const f=S.filters.find(x=>x._id===t.value);if(f){F={...F0,...f.q};ls.set('filters',F);render()}return}
  if(t.dataset.bulk){applyBulk(t.dataset.bulk,t.value);return}
  if(t.dataset.inl){const v=t.dataset.inl==='due'?(t.value||null):t.value;patchIssue(t.dataset.id,{[t.dataset.inl]:v});return}
  if(t.dataset.wfcat!=null){wfDraft.rows[+t.dataset.wfcat].cat=t.value;return}
  if(t.id&&/^f[a-z]/.test(t.id)&&t.id!=='fq'){F[t.id.slice(1)]=t.type==='checkbox'?t.checked:t.value;ls.set('filters',F);render();return}
  if(t.dataset.status){patchIssue(t.dataset.status,{status:t.value});return}
  if(t.dataset.kpi){const k=S.kpis.find(x=>x._id===t.dataset.kpi),raw=t.value.replace(/[$,\s]/g,''),vals={...(k.values||{})};
    if(raw==='')delete vals[t.dataset.week];else if(isNaN(+raw)){toast('Numbers only');t.value=kv(k,t.dataset.week)??'';return}else vals[t.dataset.week]=+raw;
    k.values=vals;put('kpis/'+k._id,strip(k));setTimeout(render,0);return}
  if(t.dataset.wnote){const w=t.dataset.wnote;S.weeknotes[w]={_id:w,week:w,text:t.value};if(t.value.trim())put('weeknotes/'+w,{week:w,text:t.value});else remove('weeknotes/'+w);return}
  if(t.dataset.okr||t.dataset.okrst){const o=S.okrs.find(x=>x._id===(t.dataset.okr||t.dataset.okrst));if(t.dataset.okr){const r=t.value.trim();o.current=r===''?null:+r}else o.status=t.value;put('okrs/'+o._id,strip(o));setTimeout(render,0)}
});
/* drag and drop: board, backlog (rank and sprint), calendar */
let dragId=null;
main.addEventListener('dragstart',e=>{const c=e.target.closest('.card,.brow,.ci');if(c){dragId=c.dataset.id;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move'}});
main.addEventListener('dragend',()=>{dragId=null;document.querySelectorAll('.over,.dropb').forEach(x=>x.classList.remove('over','dropb'))});
main.addEventListener('dragover',e=>{const row=e.target.closest('.brow'),c=e.target.closest('.col,.sprint,.cal .d');if(!c&&!row)return;e.preventDefault();
  document.querySelectorAll('.over,.dropb').forEach(x=>{if(x!==c&&x!==row)x.classList.remove('over','dropb')});if(row&&row.dataset.id!==dragId)row.classList.add('dropb');else if(c)c.classList.add('over')});
main.addEventListener('drop',e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain')||dragId,it=S.issues.get(id);document.querySelectorAll('.over,.dropb').forEach(x=>x.classList.remove('over','dropb'));if(!it)return;
  const day=e.target.closest('.cal .d');if(day){if(it.due!==day.dataset.day)patchIssue(id,{due:day.dataset.day});return}
  const kcol=e.target.closest('.kboard .col');if(kcol){kanbanDrop(e,kcol,it);return}
  const col=e.target.closest('.col');if(col){const ch={};if(it.status!==col.dataset.col)ch.status=col.dataset.col;const lane=col.dataset.lane;
    if(lane!=null&&swim){if(swim==='assignee'){const cur=fullName(it.owners?.[0]||'Unassigned');if(cur!==lane){const m=member(lane);ch.owner=lane==='Unassigned'?'':((m?.aliases||[])[0]||lane)}}
      if(swim==='priority'&&it.priority!==lane)ch.priority=lane;if(swim==='epic'){const ep=epicsOf(curProj).find(x=>x.title===lane);const pid=ep?ep.id:'';if((it.parent||'')!==pid&&!(lane==='No epic'&&S.issues.get(it.parent)?.kind!=='epic'))ch.parent=pid}}
    if(Object.keys(ch).length)patchIssue(id,ch);return}
  const sec=e.target.closest('.sprint');if(!sec)return;const to=sec.dataset.drop||'',row=e.target.closest('.brow');
  const secItems=projItems().filter(i=>i.kind!=='epic'&&i.kind!=='subtask'&&(to?i.sprint===to:!i.sprint&&!isDone(i)));
  const ch={};if((it.sprint||'')!==to)ch.sprint=to;ch.rank=row&&row.dataset.id!==id?rankBefore(id,row.dataset.id,secItems):rankBefore(id,null,secItems);patchIssue(id,ch)});

/* kanban: moving, adding and settings */
function kanbanDrop(e,col,it){
  if(!canWrite())return toast('You have view-only access');
  const K=kset(),to=col.dataset.col,st=statusesOf(curProj).find(x=>x.name===to),ch={},lane=col.dataset.lane;
  if(it.status!==to){
    if(st?.wip&&st.cat!=='done'){const n=projItems().filter(i=>i.kind!=='epic'&&i.status===to).length;
      if(n>=st.wip){if(K.strictWip)return toast(`${to} is full (limit ${st.wip}). Finish something there first.`);toast(`${to} is now over its limit of ${st.wip}`)}}
    ch.status=to}
  if(lane!=null){const w=kLanes();
    if(w==='class'){if(lane==='Expedite'&&it.priority!=='Critical'){ch.priority='Critical';toast(`${it.key} is now Critical`)}if(lane==='Standard'&&it.priority==='Critical'){ch.priority='High';toast(`${it.key} is now High priority`)}}
    if(w==='assignee'&&fullName(it.owners?.[0]||'Unassigned')!==lane){const m=member(lane);ch.owner=lane==='Unassigned'?'':((m?.aliases||[])[0]||lane)}
    if(w==='priority'&&it.priority!==lane)ch.priority=lane;
    if(w==='epic'){const ep=epicsOf(curProj).find(x=>x.title===lane);const pid=ep?ep.id:'';if((it.parent||'')!==pid&&!(lane==='No epic'&&S.issues.get(it.parent)?.kind!=='epic'))ch.parent=pid}}
  // order inside the column: drop on a card to go above it, on empty space to go last
  const target=e.target.closest('.card');
  if(!target||target.dataset.id!==it.id){const peers=projItems().filter(i=>i.kind!=='epic'&&i.status===to&&(lane==null||kLaneOf(i)===lane));ch.rank=rankBefore(it.id,target?target.dataset.id:null,peers)}
  if(Object.keys(ch).length)patchIssue(it.id,ch)}
main.addEventListener('keydown',e=>{const t=e.target;if(!t.matches('.kqa input'))return;
  if(e.key==='Escape'){t.value='';t.blur();return}
  if(e.key!=='Enter')return;e.preventDefault();const title=t.value.trim();if(!title)return;
  const lane=t.closest('.kqa').dataset.kqa,w=kLanes(),f={title,project:curProj,status:statusesOf(curProj)[0].name};
  if(lane){if(w==='class'&&lane==='Expedite')f.priority='Critical';if(w==='assignee'&&lane!=='Unassigned')f.owner=lane;if(w==='priority')f.priority=lane;if(w==='epic'){const ep=epicsOf(curProj).find(x=>x.title===lane);if(ep)f.parent=ep.id}}
  const it=createIssue(f);if(!it)return;t.value='';t.blur();render();toast(`Added ${it.key}`);
  setTimeout(()=>{const again=[...document.querySelectorAll('.kqa')].find(x=>x.dataset.kqa===lane)?.querySelector('input');again?.focus()},0)});
function kanbanSettings(){const K=kset(),sts=statusesOf(curProj);
  const f=[['doneDays','Keep done items on the board for (days)','number'],['staleDays','Mark items as aging after this many days in one status','number'],
    ...sts.filter(x=>x.cat!=='done').map((x,i)=>['wip_'+x.id,`Limit for "${x.name}" (blank for none)`,'number']),
    ['strictWip','Stop moves into a column that is full','check','w'],['expedite','Expedite lane for Critical items','check','w']];
  const v={doneDays:K.doneDays,staleDays:K.staleDays,strictWip:K.strictWip,expedite:K.expedite};for(const x of sts)v['wip_'+x.id]=x.wip||'';
  form('Kanban board settings',f,v,o=>{const dd=Math.max(1,Math.min(365,+o.doneDays||14)),sd=Math.max(1,Math.min(90,+o.staleDays||5));
    saveProject({kanban:{doneDays:dd,staleDays:sd,strictWip:!!o.strictWip,expedite:!!o.expedite},statuses:sts.map(x=>{const c={...x},n=+o['wip_'+x.id];if(n>0&&x.cat!=='done')c.wip=Math.round(n);else delete c.wip;return c})});toast('Board settings saved')},null,'Limits are shared with the sprint board. Aging and the done window only affect this board.')}

/* routing */
function route(){const h=location.hash.slice(1);if(h.startsWith('i-')){const id=h.slice(2);if(S.issues.has(id)&&openId!==id){render();openItem(id);return}}else if(openId){openId=null;$('#scrim').classList.remove('on');document.body.style.overflow=''}render()}
addEventListener('hashchange',()=>{if(!location.hash.startsWith('#i-'))scrollTo(0,0);selected.clear();route()});

/* daily snapshot for the cumulative flow diagram */
function snapshot(){if(!canWrite()||!S.loaded.snapshots||!S.loaded.issues||!S.loaded.projects)return;
  for(const p of projs()){const id=p._id+'-'+TODAY;if(S.snaps.some(s=>s._id===id))continue;const counts={};for(const i of all().filter(i=>projOf(i)===p._id))counts[i.status]=(counts[i.status]||0)+1;
    S.snaps.push({_id:id,project:p._id,date:TODAY,counts});db.doc('snapshots/'+id).set({project:p._id,date:TODAY,counts}).catch(()=>{})}}

/* ===== connect ===== */
const boot=t=>{const b=$('#boot');if(b)b.innerHTML=t};
const slow=setTimeout(()=>boot(window.LCX?'Still connecting. Check your internet connection, then reload the page.':'Still connecting. The tracker keeps its data on claude.ai, so open it there while signed in.'),10000);
(async()=>{
  try{db=await claude.use('db');user=await claude.use('user')}catch(e){}
  if(!db){clearTimeout(slow);$('#dot').style.background='var(--red)';boot(window.LCX?'The tracker could not connect. Reload the page or sign in again.':'The shared tracker could not load here. Open this page on claude.ai while signed in.');return}
  try{myId=user?await user.id():null}catch(e){}
  try{const ed=user?await user.canEdit():false;const wr=user?await user.can('data.write'):null;role=ed?'admin':wr===false?'viewer':'member'}catch(e){}
  try{assets=await claude.use('assets')}catch(e){assets=null}
  renderMe();
  const sub=(coll,fn)=>db.collection(coll).onSnapshot(snap=>{fn(snap.docs.map(d=>({_id:d.id||d.ref?.id,...d.data()})));S.loaded[coll]=true;
      if(coll==='issues'){clearTimeout(slow);$('#dot').style.background='var(--green)';route()}else render();
      if(openId)renderIssue();if(['issues','snapshots','projects'].includes(coll))snapshot()},err=>{$('#dot').style.background='var(--red)';toast('Lost connection: '+(err?.message||err))});
  sub('issues',rows=>{S.issues=new Map(rows.map(r=>[r._id,{...r,id:r._id}]))});
  sub('projects',r=>{S.projects=r.map(x=>({...x}))});sub('sprints',r=>S.sprints=r.map(x=>({...x})));sub('filters',r=>S.filters=r);sub('dashboards',r=>S.dashboards=r.map(x=>({...x})));sub('snapshots',r=>S.snaps=r);sub('userlinks',r=>S.links=r);
  sub('launches',r=>S.launches=r);sub('kpis',r=>S.kpis=r.map(x=>({...x})));sub('okrs',r=>S.okrs=r.map(x=>({...x})));sub('decisions',r=>S.decisions=r);sub('docs',r=>S.docs=r);sub('comments',r=>S.comments=r);
  sub('weeknotes',rows=>{S.weeknotes={};rows.forEach(r=>S.weeknotes[r.week||r._id]=r)});
  db.doc('meta/team').onSnapshot(s=>{S.team=s.exists?(s.data().members||[]).map(m=>({...m})):[];renderMe();render()},()=>{});
  db.doc('meta/automation').onSnapshot(s=>{S.auto=s.exists?{...s.data()}:null;render()},()=>{});
})();
