// ANY FIGHT — Navigation, bilan, joueurs, fiche joueur et fenêtres
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ rendu ============ */
// Sections et sous-onglets : chacun ne voit que ce que ses droits permettent
function navSections(){
  const S_=[
    // batailles de la guilde relevées sur l'API Albion
    {key:"combat", label:"Combat", tabs:[["batailles","Batailles", can("guild_view")||can("players_view")], ["lcompos","Compos", can("guild_view")||can("players_view")]]},
    {key:"joueurs", label:"Joueurs", tabs:[["joueurs","Liste & fiches", can("players_view")||can("bilan_view")]]},
    // tout ce dont un reviewer a besoin
    {key:"reviewer", label:"Reviewer", tabs:[["reviews","Reviews", can("players_view")], ["perfs","Perfs", can("players_view")], ["criteres","Critères", can("players_view")]]},
    {key:"pres", label:"Présences", tabs:[["bilan","Bilan de la semaine", can("bilan_view")]]},
    // à droite, sous le pseudo
    {key:"profil", label:"Profil", right:true, tabs:[["mapage","Ma page", hasMyPage()], ["moi","Mon compte", true]]},
  ];
  return S_.map(x=>({...x, tabs:x.tabs.filter(t=>t[2])})).filter(x=>x.tabs.length);
}
// Pictogrammes des sections (traits simples, couleur du texte)
const SEC_ICON = {
  joueurs:'<path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.5a3.3 3.3 0 0 1 0 6.3M18 14.6c1.9.8 3.2 2.6 3.5 5.4"/>',
  reviewer:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  pres:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  combat:'<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5L13 3h3v3l-3.5 3.5M5 14l-2 2M7 16l-3 3"/>',
  profil:'<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6.5 8-6.5s7.2 2.5 8 6.5"/>',
};
// Barre latérale : sections, et les onglets de la section ouverte en dessous
function paintSideNav(secs, sec){
  const el=document.getElementById("sidenav"); if (!el) return;
  document.body.classList.add("inapp");
  const group=list=>list.map(x=>{ const on=x===sec;
    return `<div class="sn-sec${on?" on":""}"><button type="button" class="sn-head" data-sec="${x.key}" aria-current="${on?"page":"false"}"><svg class="sn-ico" viewBox="0 0 24 24" aria-hidden="true">${SEC_ICON[x.key]||""}</svg><span>${esc(x.label)}</span></button>${on && x.tabs.length>1?`<div class="sn-tabs">${x.tabs.map(([k,l])=>`<button type="button" data-tab="${k}" aria-current="${S.tab===k&&!S.pp?"page":"false"}">${esc(l)}</button>`).join("")}</div>`:""}</div>`; }).join("");
  el.innerHTML=`<button type="button" class="sn-search" data-cmdk="1" title="Recherche rapide (Ctrl+K)"><svg class="sn-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>Rechercher</span><kbd>Ctrl K</kbd></button><div class="sn-main">${group(secs.filter(x=>!x.right))}</div><div class="sn-foot">${group(secs.filter(x=>x.right))}</div>`;
}
// En-tête de page : titre, section, et quelques chiffres clés du moment
function pageStats(tab){
  try {
    if (tab==="joueurs"){
      const names=allNames(), members=names.filter(n=>isMemberState(memberState(n)));
      return [[members.length,"membres"],[members.filter(n=>strikes(n).length).length,"avec avertissement"],[names.filter(n=>memberState(n)==="depart_a_confirmer").length,"nouveaux départs"]];
    }
    if (tab==="bilan"){
      const w=S.weeks.get(S.week); if (!w) return [];
      const att=w.roster.map(n=>w.players[n]?.att||0), avg=att.length?att.reduce((a,b)=>a+b,0)/att.length:0;
      const todo=w.roster.filter(n=>bilanCat(n,w,S.week)==="todo").length;
      return [[todo,"à traiter"],[avg.toFixed(1).replace(".",","),"présences en moyenne"],[w.battles??"–","combats"]];
    }
    if (tab==="reviews"){
      const v=(S.vods||[]).filter(x=>x.status==="pending").length;
      return [[v,"VOD à reviewer"],[S.reviews.filter(r=>daysSince(r.reviewed_at)<=7).length,"reviews cette semaine"]];
    }
    if (tab==="compos" || tab==="lcompos"){
      const c=currentCompo(); if (!c) return [];
      return [[c.parties.reduce((a,p)=>a+p.slots.length,0),"places"],[S.compos.length,"compos"]];
    }
  } catch(e){ console.warn(e); }
  return [];
}
function pageHead(sec, label){
  const st=pageStats(S.tab);
  return `<header class="phead"><div class="phead-t">${sec && sec.label!==label?`<span class="phead-sec">${esc(sec.label)}</span>`:""}<h2>${esc(label)}</h2></div>
    ${st.length?`<dl class="phead-stats">${st.map(([v,l])=>`<div><dt>${esc(l)}</dt><dd class="num">${esc(String(v))}</dd></div>`).join("")}</dl>`:""}</header>`;
}
function render(){
  RC=null; ARR=null;
  document.body.classList.remove("inapp");   // barre latérale seulement une fois dans le site
  const app=document.getElementById("app");
  const act=document.activeElement, focusId=act?.id, s0=act?.selectionStart, s1=act?.selectionEnd;
  renderWhoami();
  if (S.view==="loading"){ app.innerHTML=`<div class="statusline">Chargement…</div>`; hideExtras(); return; }
  if (S.view==="auth"){ if (!app.querySelector("#authForm")) app.innerHTML=renderAuth(); updateAuthMsg(); hideExtras(); return; }
  if (S.view==="refused"){ app.innerHTML=`<div class="auth"><h2>Accès refusé</h2><p>Ton compte <b>${esc(S.me.pseudo)}</b> n'a pas accès au suivi des présences.</p><p class="hint">Si c'est une erreur, contacte un admin du staff.</p></div>`; hideExtras(); return; }
  if (S.view==="error"){ app.innerHTML=`<div class="statusline"><p>Impossible de charger les données.</p><p class="hint">${esc(S.errorMsg)}</p><p><button type="button" class="btn" data-act="reload">Recharger</button></p></div>`; hideExtras(); return; }

  const ids=weekIds();
  if (S.week && !S.weeks.has(S.week)) S.week=null;
  if (!S.week && ids.length){ const done=doneWeekIds(); S.week=done.length ? done[done.length-1] : ids[ids.length-1]; }
  if (S.tab==="mapage" && !S.pp && hasMyPage()){ const t=S.myTab; S.myTab=null; openPlayer(S.me.player, t||undefined); }
  if (S.tab==="mapage" && !hasMyPage() && S.me) S.tab="moi";   // lien « ma page » sans personnage relié : son compte
  if (S.pp) S.tab = (S.pp.name===S.me?.player && hasMyPage()) ? "mapage" : (can("players_view")||can("bilan_view") ? "joueurs" : "mapage");
  // page joueur en cours d'édition (fiche, spé) : on ne réécrit pas la saisie
  if (S.pp && S.ppDirty && app.querySelector("#ppBody")){ document.body.classList.add("inapp"); renderOverlay(); return; }   // la barre latérale reste
  // lien vers la version modifiable sans le droit de modifier : la version en lecture
  if (S.tab==="compos" && !can("compos_edit")) S.tab="lcompos";
  if ((S.tab==="builds" && !can("builds_edit")) || S.tab==="lbuilds") S.tab="lcompos";   // les builds se voient depuis les compos
  const secs=navSections(), cur=secs.find(x=>x.tabs.some(t=>t[0]===S.tab));
  if (!cur && S.tab!=="moi") S.tab = secs[0]?.tabs[0][0] || "moi";
  const sec=secs.find(x=>x.tabs.some(t=>t[0]===S.tab));
  if (sec) (S.navLast ||= {})[sec.key]=S.tab;
  paintSideNav(secs, sec);
  // sur téléphone, les onglets de la section passent dans la page (la barre du haut ne montre que les sections)
  let html = sec && sec.tabs.length>1 ? `<nav class="subnav mob" aria-label="${esc(sec.label)}">${sec.tabs.map(([k,l])=>`<button type="button" data-tab="${k}" aria-selected="${S.tab===k&&!S.pp}">${esc(l)}</button>`).join("")}</nav>` : "";
  // en-tête de page : titre et chiffres clés (la page joueur a le sien)
  const tabLabel = sec?.tabs.find(t=>t[0]===S.tab)?.[1] || (S.tab==="moi" ? "Mon compte" : "");
  if (!S.pp && tabLabel) html += pageHead(sec, tabLabel);
  if (S.pp) html += renderPlayerPage();
  else if (S.tab==="bilan") html += ids.length ? renderBilan() : `<div class="statusline"><p>Aucune semaine relevée pour l'instant.</p><p class="hint">Les semaines se remplissent au fil des batailles relevées sur l'API Albion.</p></div>`;
  else if (S.tab==="joueurs") html += renderJoueurs();
  else if (S.tab==="criteres") html += renderCriteriaAdmin();
  else if (S.tab==="compos") html += (can("compos_edit") ? helpBox("compos") : "") + renderCompos();
  else if (S.tab==="lcompos") html += renderCompos(true);
  else if (S.tab==="reviews") html += helpBox("reviews") + renderReviews();
  else if (S.tab==="perfs") html += helpBox("perfs") + renderPerfs();
  else if (S.tab==="builds") html += (can("builds_edit") ? helpBox("builds") : "") + renderBuilds();
  else if (S.tab==="batailles") html += renderBattles();
  else html += renderMe();
  app.innerHTML=html;
  renderBulk(); renderOverlay(); syncHash();
  if (focusId){ const el=document.getElementById(focusId); if (el && el!==document.activeElement){ el.focus(); try{ if (s0!=null) el.setSelectionRange(s0,s1); }catch{} } }
}
function hideExtras(){ document.getElementById("bulk").hidden=true; if (!S.modal && !S.drawer) document.getElementById("overlay").hidden=true; }
function renderWhoami(){
  const el=document.getElementById("whoami");
  if (!S.user || S.view==="recovery"){ el.hidden=true; return; }
  el.hidden=false;
  const name = S.me?.pseudo || "";
  const role = S.me ? (isOwner() ? " · Propriétaire" : (S.myRoles||[]).length ? ` · ${S.myRoles.slice(0,2).join(", ")}${S.myRoles.length>2?"…":""}` : "") : "";
  el.innerHTML = S.view==="app"
    ? `<button type="button" class="mebtn" data-tab="moi" aria-current="${S.tab==="moi"?"page":"false"}" title="Mon profil"><b class="me">${esc(name)}</b><span>${esc(role)}</span></button><button type="button" class="linkbtn" data-act="logout">Se déconnecter</button>`
    : `<span><b class="me">${esc(name)}</b>${esc(role)}</span><button type="button" class="linkbtn" data-act="logout">Se déconnecter</button>`;
}
// Saisie d'un pseudo : à l'inscription, ou pour un compte qui n'en a pas encore
function pseudoField(value=""){
  return `<label>Pseudo<input type="text" id="aPseudo" autocomplete="nickname" minlength="3" maxlength="20" required value="${esc(value)}" placeholder="Ton pseudo en jeu, par ex."></label>
    <span class="hint" id="pseudoHint">3 à 20 caractères : lettres, chiffres, _ . ou -</span>`;
}
function renderPseudoForm(first){
  return `<div class="auth"><h2>${first?"Choisis ton pseudo":"Changer de pseudo"}</h2>
    <p class="hint">C'est ce nom qui apparaît à côté de tes décisions, et celui qui sert à te connecter.</p>
    <form class="form" id="pseudoForm">${pseudoField(S.me?.pseudo||"")}<div id="authMsg"></div><button type="submit" class="primary">Enregistrer</button></form></div>`;
}
let pseudoTimer=null, pseudoSeq=0;
function checkPseudoLive(input){
  const hint=document.getElementById("pseudoHint"); if (!hint) return;
  const v=input.value.trim(); clearTimeout(pseudoTimer);
  hint.className="hint";
  if (!v){ hint.textContent="3 à 20 caractères : lettres, chiffres, _ . ou -"; return; }
  if (!PSEUDO_RE.test(v)){ hint.className="hint bad"; hint.textContent="Format invalide : 3 à 20 caractères, lettres, chiffres, _ . ou -"; return; }
  if (S.me?.pseudo && S.me.pseudo.toLowerCase()===v.toLowerCase()){ hint.textContent="C'est ton pseudo actuel."; return; }
  hint.textContent="Vérification…";
  const seq=++pseudoSeq;
  pseudoTimer=setTimeout(async()=>{
    const {data,error}=await sb.rpc("pseudo_available",{p:v});
    if (seq!==pseudoSeq) return;
    if (error){ hint.textContent=""; return; }
    hint.className = data ? "hint good" : "hint bad";
    hint.textContent = data ? "Pseudo disponible." : "Ce pseudo est déjà pris.";
  }, 350);
}

function updateAuthMsg(){ const el=document.getElementById("authMsg"); if (!el) return; el.innerHTML = S.authMsg ? `<div class="msg ${S.authMsg.kind}">${esc(S.authMsg.text)}</div>` : ""; }

function renderBilan(){
  const ids=weekIds(), wid=S.week, w=S.weeks.get(wid), prev=prevWeekOf(wid), i=ids.indexOf(wid);
  const names=[...new Set([...w.roster, ...Object.keys(w.players)])];
  const cats={todo:[],contact:[],contacte:[],traite:[],exempt:[],ok:[],hors:[]};
  for (const n of names) cats[bilanCat(n,w,wid)].push(n);
  let nWarn=0; for (const n of names){ const d=decisionOf(wid,n)?.d; if (d==="warn"||d==="second") nWarn++; }
  const members=w.roster.length, avg=members ? w.roster.reduce((a,n)=>a+(w.players[n]?.att||0),0)/members : 0;
  const zeros=w.roster.filter(n=>!w.players[n]?.att).length;

  const tile=(key,cls,label,val,sub)=>`<button type="button" class="tile ${cls}" data-filter="${key}" aria-pressed="${S.filter===key}"><span class="lbl">${label}</span><span class="val num">${val}</span><span class="sub">${sub}</span></button>`;
  let html=`<div class="toolbar" style="justify-content:space-between">
      <div class="weeknav">
        <button type="button" class="arrow" data-week="-1" aria-label="Semaine précédente" ${i<=0?'disabled':''}>‹</button>
        <select id="weekSel" aria-label="Semaine">${ids.slice().reverse().map(id=>`<option value="${id}"${id===wid?' selected':''}>Semaine ${esc(weekLabel(S.weeks.get(id)))}</option>`).join("")}</select>
        <button type="button" class="arrow" data-week="1" aria-label="Semaine suivante" ${i>=ids.length-1?'disabled':''}>›</button>
      </div>
      <span class="meta">
        <span>Seuil <b>${w.threshold}</b></span>
        <span><b>${members}</b> membres</span>
        <span>moyenne <b class="num">${avg.toFixed(1)}</b></span>
        ${w.battles!=null?`<span><b>${w.battles}</b> combats</span>`:''}
        ${w.minPlayers!==15?`<span class="tag warn">combats ≥ ${w.minPlayers} joueurs</span>`:''}
      </span>
      <span class="tb-end">${moreMenu([`<button type="button" data-act="export">Exporter pour le staff</button>`, ...(can("import_weeks")?[`<button type="button" data-rebuildweek="${w.start}">Recalculer la semaine</button>`]:[]), `<span class="hint">Calculée le ${esc(fmtDT(w.importedAt))} depuis l'onglet Combat · batailles de ${attRule().ours}+ joueurs ANY FIGHT et ${w.minPlayers}+ joueurs en tout</span>`])}</span>
    </div>${weekDone(w)?"":`<p class="msg live-week">Semaine en cours : présences provisoires, recalculées à chaque bataille relevée sur l'API Albion (10 à 15 min après sa fin). Le bilan se fait sur la semaine finie.</p>`}`;
  const counts={...Object.fromEntries(Object.entries(cats).map(([k,v])=>[k,v.length])), all:names.length};
  html+=`<div class="toolbar">
      <input class="search" id="q" type="search" placeholder="Chercher un joueur…" value="${esc(S.q)}" aria-label="Chercher un joueur">
      <div class="chipset">${Object.keys(CAT).map(k=>`<button type="button" data-filter="${k}" aria-pressed="${S.filter===k}">${CAT[k]}<span class="n">${counts[k]}</span></button>`).join("")}</div>
    </div>`;
  let list = S.filter==="all" ? names : cats[S.filter];
  const q=S.q.trim().toLowerCase(); if (q) list=list.filter(n=>n.toLowerCase().includes(q));
  list=list.slice().sort((a,b)=>(w.players[a]?.att||0)-(w.players[b]?.att||0) || a.localeCompare(b));
  const visible=new Set(list); for (const n of [...S.sel]) if (!visible.has(n)) S.sel.delete(n);
  const selectable=list;
  const allSel=selectable.length>0 && selectable.every(n=>S.sel.has(n));
  html+=`<div class="list"><div class="row head"><span class="c"><input type="checkbox" id="selAll" aria-label="Tout sélectionner" ${allSel?'checked':''} ${selectable.length?'':'disabled'}></span><span>Joueur</span><span>Présences</span><span>4 dernières sem.</span><span>Décision de la semaine</span></div>`;
  if (!list.length) html+=`<div class="empty">${S.filter==="todo" && !q ? "Plus rien à traiter cette semaine." : "Aucun joueur dans cette catégorie."}</div>`;
  for (const n of list) html+=rowHtml(n,w,wid,prev);
  return html+`</div>`;
}
function rowHtml(n,w,wid,prev){
  const m=meta(n), att=w.players[n]?.att||0, thr=thresholdFor(m,w), cat=bilanCat(n,w,wid);
  const d=decisionOf(wid,n), prior=strikes(n,wid);
  const isNew = prev && inWeek(n, w) && !inWeek(n, prev);
  const tags=[];
  if (isNew) tags.push(`<span class="tag new">Nouveau</span>`);
  if (cat==="hors") tags.push(isMemberState(memberState(n)) && w.roster.includes(n) && arrivalOf(n) ? `<span class="tag">Arrivé le ${esc(fmtD(arrivalOf(n).date))}</span>` : `<span class="tag">A quitté la guilde</span>`);
  const st=statusTag(m,w); if (st) tags.push(st);
  if (prior.length) tags.push(`<span class="tag ${prior.length>=2?'danger':'warn'}">${prior.length} avert. avant</span>`);
  if (staffNote(n)) tags.push(`<span class="tag" title="${esc(staffNote(n))}">Note</span>`);
  const pct=Math.min(100, thr ? att/thr*100 : 100);
  const needs = ["todo","contact","contacte","traite"].includes(cat);
  let act="";
  if (needs){
    const sugg = !d?.d && cat==="todo" ? (prior.length ? "conseil" : "warn") : null;
    const btn=k=>`<button type="button" class="${DEC[k].tone}${sugg===k?' sugg':''}" data-dec="${k}" data-name="${esc(n)}" aria-pressed="${d?.d===k}">${esc(DEC[k].short||DEC[k].label)}</button>`;
    // décision finale après contact : Justifié / Avertissement / Kick (2e chance gardé seulement pour l'historique)
    const contactFlow = cat==="contact" || cat==="contacte" || ["kick","second"].includes(d?.d);
    const keys = contactFlow ? ["justifie","warn","kick"] : ["justifie","warn","conseil"];
    if (d?.d==="second") keys.push("second");
    act=`<div class="seg">${keys.map(btn).join("")}</div>`;
    const undo=k=>`<button type="button" class="linkbtn" data-dec="${k}" data-name="${esc(n)}">annuler</button>`;
    if (cat==="contact") act+=`<div class="subseg">À contacter · une fois fait : <span class="seg">${btn("contacte")}</span> ${undo("conseil")}</div>`;
    else if (cat==="contacte") act+=`<div class="subseg">Contacté · ${undo("conseil")}</div>`;
    if (d?.d || d?.note || cat==="contact" || cat==="contacte")
      act+=`<label class="notel"><span>Note du staff <span class="hint">· enregistrée quand tu cliques ailleurs</span></span><input class="note" id="note-${esc(n)}" data-note="${esc(n)}" placeholder="${cat==="contact"||cat==="contacte"?"Ce qu'il a répondu, ce qui est décidé…":"Raison, contexte…"}" value="${esc(d?.note||'')}"></label>`;
    if (d?.d==="kick" && !meta(n).left_at) act+=`<button type="button" class="mini danger-link" data-leave="${esc(n)}" data-reason="kick">Enregistrer le kick dans la fiche</button>`;
  } else if (cat==="exempt") act=`<span class="subseg">${esc(staffNote(n)||"Exempté par son statut. Modifiable dans sa fiche.")}</span>`;
  else if (cat==="hors") act=`<span class="subseg">N'apparaît plus dans la liste des membres.</span>`;
  else act = d?.d ? `<span class="dec ${DEC[d.d].tone}">${esc(DEC[d.d].label)}</span>` : `<span class="subseg">Rien à faire.</span>`;
  const selectable = true;
  return `<div class="row${S.sel.has(n)?' picked':''}">
    <span class="c">${selectable?`<input type="checkbox" data-sel="${esc(n)}" aria-label="Sélectionner ${esc(n)}" ${S.sel.has(n)?'checked':''}>`:''}</span>
    <div class="who"><button type="button" class="name" data-open="${esc(n)}">${esc(n)}</button>${tags.length?`<div class="tags">${tags.join("")}</div>`:''}</div>
    <div class="att"><span class="v">${att}<small> / ${thr}</small>${w.timed?`<small class="attx" title="Attendance étendue : main timer + timers secondaires">· étendue ${w.players[n]?.attExt||0}</small>`:""}</span><span class="bar"><i class="${att>=thr?'ok':att?'':'zero'}" style="width:${pct}%"></i></span></div>
    <div class="hist" aria-label="Historique">${histCells(n,wid)}</div>
    <div class="act">${act}</div>
  </div>`;
}
function renderBulk(){
  const el=document.getElementById("bulk");
  if (S.view!=="app" || S.tab!=="bilan" || !S.sel.size){ el.hidden=true; el.innerHTML=""; return; }
  el.hidden=false;
  el.innerHTML=`<b>${S.sel.size} sélectionné${S.sel.size>1?'s':''}</b>
    <button type="button" data-bulk="justifie">Justifié / AFK</button>
    <button type="button" data-bulk="warn">Avertissement</button>
    <button type="button" data-bulk="conseil">À contacter</button>
    <button type="button" data-bulk="contacte">Contacté</button>
    <span class="sep"></span>
    <button type="button" data-bulkst="alt">Statut : reroll / alt</button>
    <button type="button" data-bulkst="jour">Statut : joue en journée</button>
    <button type="button" data-bulkst="">Statut : standard</button>
    <span class="sep"></span>
    <button type="button" data-bulk="__clear">Désélectionner</button>`;
}

// Sections repliables : leur état ouvert / fermé est retenu d'un affichage à l'autre (data-keep)
S.openDet = new Map();
const keep = (key, def=false, force=false) => ` data-keep="${esc(key)}"${force || (S.openDet.has(key) ? S.openDet.get(key) : def) ? " open" : ""}`;
// Menu « ⋯ » des actions secondaires
const moreMenu = items => items.length ? `<details class="more"><summary aria-label="Plus d'actions">···</summary><div class="more-pop">${items.join("")}</div></details>` : "";
function allNames(){
  const s=new Set(roster().names); for (const w of S.weeks.values()){ w.roster.forEach(n=>s.add(n)); Object.keys(w.players).forEach(n=>s.add(n)); }
  for (const n of S.players.keys()) s.add(n); return [...s];
}
function renderAlerts(){
  const names=allNames(), by={};
  for (const n of names){ const st=memberState(n); (by[st] ||= []).push(n); }
  const newbies=newcomersWithoutSheet();
  const link=n=>`<button type="button" class="name small" data-open="${esc(n)}">${esc(n)}</button>`;
  const groups=[];
  if (by.kick_a_faire?.length) groups.push(["danger","Kicks à faire en jeu","Kick enregistré, mais le joueur est encore dans la liste des membres.",
    by.kick_a_faire.map(n=>`<span class="chip">${link(n)}</span>`).join("")]);
  if (by.depart_a_confirmer?.length) groups.push(["warn","Nouveaux départs","N'apparaissent plus dans la liste des membres : enregistre leur départ depuis leur fiche.",
    by.depart_a_confirmer.sort((a,b)=>a.localeCompare(b)).map(n=>`<span class="chip">${link(n)}</span>`).join("")]);
  if (by.retour?.length) groups.push(["warn","De retour en jeu ?","Départ enregistré, mais de nouveau dans la liste des membres.",
    by.retour.map(n=>`<span class="chip">${link(n)}<button type="button" class="mini" data-retour="${esc(n)}">Réintégrer</button></span>`).join("")]);
  // suivi renforcé : points à faire, débutants prêts à sortir, suggestions de surveillance
  const members=names.filter(n=>isMemberState(memberState(n)));
  const due=members.filter(n=>(isWatched(n)||isBeginner(n)) && (!meta(n).follow_next || meta(n).follow_next<=today()));
  if (due.length) groups.push(["warn","Points de suivi à faire","Joueurs surveillés ou débutants : pas de date de prochain point, ou date passée. Fais le point, ajoute une note dans sa fiche (Administratif) et fixe le prochain.",
    due.sort((a,b)=>(meta(a).follow_next||"").localeCompare(meta(b).follow_next||"")).map(n=>`<span class="chip">${link(n)}${followMarks(n)}<span class="hint">${meta(n).follow_next?esc(fmtD(meta(n).follow_next)):"jamais"}${meta(n).follow_ref?` · ${esc(meta(n).follow_ref)}`:""}</span></span>`).join("")]);
  const ready=members.filter(n=>isBeginner(n) && beginnerGoals(n).ready);
  if (ready.length) groups.push(["new","Débutants prêts à sortir du statut","Objectifs atteints (spé au minimum, une review). Valide pour retirer le rôle Débutant.",
    ready.map(n=>`<span class="chip">${link(n)}<button type="button" class="mini" data-begdone="${esc(n)}">Valider la sortie</button></span>`).join("")]);
  const sugg=members.map(n=>[n, watchSuggestion(n)]).filter(([,w])=>w);
  if (sugg.length) groups.push(["warn","À surveiller ?","Suggestions : le staff décide. « Ignorer » les masque 14 jours.",
    sugg.map(([n,w])=>`<span class="chip">${link(n)}<span class="hint">${esc(w)}</span><button type="button" class="mini" data-watchon="${esc(n)}" data-why="${esc(w)}">Surveiller</button><button type="button" class="mini" data-watchignore="${esc(n)}">Ignorer</button></span>`).join("")]);
  if (newbies.length) groups.push(["new","Arrivées sans fiche","Entrés dans la guilde depuis le début du suivi.",
    newbies.map(n=>`<span class="chip">${esc(n)}<button type="button" class="mini" data-addplayer="${esc(n)}">Créer la fiche</button></span>`).join("")]);
  if (!groups.length) return "";
  return `<div class="alerts">${groups.map(([tone,title,help,body])=>`<details class="alert ${tone}"${keep("alert:"+title, tone==="danger")}><summary class="alert-h"><b>${title}</b> <span class="n">${body.split('<span class="chip"').length-1}</span></summary><p class="hint">${help}</p><div class="chips">${body}</div></details>`).join("")}</div>`;
}
// Liste de l'onglet Joueurs telle qu'affichée : filtres (état, rôles, recherche) et tri
function joueursView(){
  const ids=doneWeekIds();
  const rows=allNames().map(n=>{
    const m=meta(n), st=strikes(n), state=memberState(n);
    const recent=ids.slice(-4).map(id=>S.weeks.get(id)).filter(w=>inWeek(n, w));
    const avg=recent.length ? recent.reduce((a,w)=>a+(w.players[n]?.att||0),0)/recent.length : null;
    return {n,m,st,avg,state};
  });
  const F={
    membres:["Membres", r=>isMemberState(r.state)],
    warned:["Avec avertissement", r=>r.st.length>0],
    status:["Statut particulier", r=>!!r.m.status],
    watch:["À surveiller", r=>isWatched(r.n) && isMemberState(r.state)],
    beginner:["Débutants", r=>isBeginner(r.n) && isMemberState(r.state)],
    left:["Ont quitté", r=>["kicke","parti","depart_a_confirmer"].includes(r.state)],
    all:["Tous", ()=>true],
  };
  if (!F[S.pfilter]) S.pfilter="membres";
  let list=rows.filter(F[S.pfilter][1]);
  const q=S.pq.trim().toLowerCase(); if (q) list=list.filter(r=>r.n.toLowerCase().includes(q));
  // filtre par rôles : le joueur doit avoir tous les rôles choisis
  if (S.rfilter.length) list=list.filter(r=>S.rfilter.every(x=>hasRole(r.n,x)));
  const topRole=n=>Math.min(...S.groles.filter(x=>hasRole(n,x.name)).map(x=>x.position), 999);
  const SORTS={
    alertes:(a,b)=>b.st.length-a.st.length || (a.avg??99)-(b.avg??99) || a.n.localeCompare(b.n),
    role:(a,b)=>topRole(a.n)-topRole(b.n) || (b.avg??-1)-(a.avg??-1) || a.n.localeCompare(b.n),   // puis par présences
    nom:(a,b)=>a.n.localeCompare(b.n),
    presence:(a,b)=>(b.avg??-1)-(a.avg??-1) || a.n.localeCompare(b.n),
    arrivee:(a,b)=>(b.m.joined_at||"").localeCompare(a.m.joined_at||"") || a.n.localeCompare(b.n),
  };
  list.sort(SORTS[S.psort]||SORTS.alertes);
  return {rows, F, list};
}
function renderJoueurs(){
  const ids=weekIds(), lastId=ids[ids.length-1];
  const {rows, F, list}=joueursView();
  const ra=roster().at;
  const rsel=S.rfilter[0]||"";
  let html=`<div class="toolbar">
      <input class="search" id="pq" type="search" placeholder="Chercher un joueur…" value="${esc(S.pq)}" aria-label="Chercher un joueur">
      <div class="chipset">${Object.entries(F).filter(([k])=>k!=="all").map(([k,[l,f]])=>`<button type="button" data-pfilter="${k}" aria-pressed="${S.pfilter===k}">${l}<span class="n">${rows.filter(f).length}</span></button>`).join("")}</div>
      <select id="prole" class="sel" aria-label="Rôle"><option value="">Tous les rôles</option>${S.groles.filter(r=>rows.some(x=>hasRole(x.n,r.name))).map(r=>`<option value="${esc(r.name)}"${rsel===r.name?" selected":""}>${esc(r.name)}</option>`).join("")}</select>
      <select id="psort" class="sel" aria-label="Trier par">${[["alertes","Tri : avertissements"],["presence","Tri : présences"],["role","Tri : rôle"],["arrivee","Tri : arrivée"],["nom","Tri : nom"]].map(([k,l])=>`<option value="${k}"${S.psort===k?" selected":""}>${l}</option>`).join("")}</select>
      <span class="tb-end">${isStaff()?`<button type="button" class="primary" data-addplayer="">Ajouter un joueur</button>`:""}
      ${moreMenu([`<button type="button" data-act="pexport">Exporter</button>`, `<span class="hint">${ra?`Liste du ${esc(fmtDT(ra))} · ${roster().names.size} membres`:"Liste des membres pas encore récupérée"}</span>`])}</span>
    </div>
    ${isStaff()?renderAlerts():""}
    <div class="list scroll"><table class="ptable"><thead><tr><th>Joueur</th><th>Poste principal</th><th>Présences <span class="hint">(mois précédents, puis semaines du mois en cours)</span></th><th class="r">Moy.</th><th class="r">Avert.</th></tr></thead><tbody>`;
  if (!list.length) html+=`<tr><td colspan="5" class="empty">Aucun joueur.</td></tr>`;
  for (const r of list){
    const pos=r.m.positions?.[0];
    const tags=[stateTag(r.n), lastId?statusTag(r.m,S.weeks.get(lastId)):""].filter(Boolean).join(" ");
    html+=`<tr>
      <td><button type="button" class="name" data-open="${esc(r.n)}">${esc(r.n)}</button>${followMarks(r.n)}${roleDots(r.n)}${tags?` ${tags}`:''}</td>
      <td>${pos?`<span class="pos"><b>${esc(pos.role||'')}</b>${pos.spec?` ${esc(pos.spec)}`:''}${pos.choice?` <span class="hint">(${esc(pos.choice)})</span>`:''} ${levelBadge(pos.level)}</span>${r.m.positions.length>1?` <span class="hint">+${r.m.positions.length-1}</span>`:''}`:'<span class="hint">–</span>'}</td>
      <td><div class="hist">${lastId?histCells(r.n,lastId,4,{months:true}):''}</div></td>
      <td class="r num">${r.avg==null?'–':r.avg.toFixed(1)}</td>
      <td class="r">${r.st.length?`<span class="tag ${r.st.length>=2?'danger':'warn'}">${r.st.length}</span>`:''}</td>
    </tr>`;
  }
  return html+`</tbody></table></div>`;
}

/* ---------- fiche joueur : champs partagés (création + panneau) ---------- */
function posRow(p={}){
  return `<div class="posrow">
    <select class="pos-role" aria-label="Rôle"><option value="">Rôle…</option>${GROUPS.map(g=>`<option${p.role===g?' selected':''}>${g}</option>`).join("")}</select>
    <input class="pos-spec" list="dl-specs" value="${esc(p.spec||'')}" placeholder="Poste précis (ex. Hallowfall, Golem…)" aria-label="Poste précis">
    <select class="pos-level" aria-label="Niveau"><option value="">Niveau…</option>${Object.entries(LEVELS).map(([k,l])=>`<option value="${k}"${p.level===k?' selected':''}>${l.label}</option>`).join("")}</select>
    <button type="button" class="mini" data-rmpos="1" aria-label="Retirer ce poste">✕</button>
    ${choiceSelect(p.spec, p.choice)}
  </div>`;
}
// Poste à alternative (« Galatine / Croc ») : le joueur est rattaché à une seule des armes
function choiceSelect(spec, choice){
  const opts=posteOptions(spec);
  if (opts.length<2) return `<select class="pos-choice" hidden aria-label="Arme jouée"></select>`;
  return `<select class="pos-choice" aria-label="Arme jouée"><option value="">Quelle arme ? (${opts.map(esc).join(" ou ")})</option>${opts.map(o=>`<option${choice===o?' selected':''}>${esc(o)}</option>`).join("")}</select>`;
}
function sheetFields(m, joinedDefault, n, opts={}){
  const pos=m.positions?.length ? m.positions : [{}];
  return `<div class="two">
      <label>Arrivée dans la guilde<input type="date" id="fJoined" value="${esc(m.joined_at||joinedDefault||'')}"></label>
      <label>Recruté par<input id="fRecruiter" list="dl-names" value="${esc(m.recruited_by||'')}" placeholder="Pseudo"></label>
    </div>
    ${S.groles.length && !opts.noRoles?`<fieldset class="checks"><legend>Rôles</legend><div class="rchecks">${S.groles.map(r=>r.is_auto
      ? `<label class="check" title="Automatique : tout joueur de la guilde qui n'est pas en essai (Membres Trials)"><input type="checkbox" disabled${n ? (isAutoMember(n)?' checked':'') : ' checked'}> <span class="rchip" style="--c:${esc(r.color)}">${esc(r.name)}</span> <span class="hint">auto</span></label>`
      : `<label class="check"><input type="checkbox" data-frole="${esc(r.name)}" data-was="${(m.roles||[]).includes(r.name)?1:0}"${(m.roles||[]).includes(r.name)?' checked':''}> <span class="rchip" style="--c:${esc(r.color)}">${esc(r.name)}</span></label>`).join("")}</div></fieldset>`:''}
    ${opts.noPostes?"":`<fieldset class="checks"><legend>Postes (le premier est le principal · 3 maximum conseillé)</legend>
      <div id="fPos">${pos.map(posRow).join("")}</div>
      <button type="button" class="mini" data-addpos="1">+ Ajouter un poste</button>
      <span class="hint" id="posHint">${pos.length>3?"Plus de 3 postes : le joueur risque de s'éparpiller.":""}</span>
    </fieldset>`}`;
}
function readSheetFields(n){
  const positions=[...document.querySelectorAll("#fPos .posrow")].map(r=>{
    const p={role:r.querySelector(".pos-role").value, spec:r.querySelector(".pos-spec").value.trim().replace(/\s+/g," ")};
    const lv=r.querySelector(".pos-level")?.value, ch=r.querySelector(".pos-choice:not([hidden])")?.value;
    if (lv) p.level=lv; if (ch) p.choice=ch;
    return p;
  }).filter(p=>p.role||p.spec);
  return {
    joined_at: document.getElementById("fJoined").value || null,
    recruited_by: document.getElementById("fRecruiter").value.trim() || null,
    ...(document.getElementById("fPos") ? {positions} : {}),
    ...(document.querySelector("[data-frole]") ? {roles:sheetRoles(n)} : {}),
  };
}
// Rôles du formulaire : seules les cases que le recruteur a changées s'appliquent, sur la fiche À JOUR
// (sinon un formulaire resté ouvert écrase un changement fait entre-temps par un autre membre du staff)
function sheetRoles(n){
  const boxes=[...document.querySelectorAll("[data-frole]")];
  const cur=new Set(n ? (meta(n).roles||[]) : boxes.filter(c=>c.dataset.was==="1").map(c=>c.dataset.frole));
  for (const c of boxes){ const was=c.dataset.was==="1"; if (c.checked && !was) cur.add(c.dataset.frole); if (!c.checked && was) cur.delete(c.dataset.frole); }
  return [...cur];
}

/* ---------- panneau latéral + fenêtres ---------- */
let MODAL_DRAFT_ERROR_KEY=null;
function modalDraftKey(M=S.modal){
  if (!M?.type) return null;
  const identity=[M.type, M.name||"", M.player||"", M.id??"", M.edit??"", M.week||"",
    M.type==="specedit"?(M.draftKey??M.branch??""):M.branch||"", M.reason||"", M.poste||"", M.vod??"", M.scope||""];
  return `anyfight:modal-draft:v1:${S.me?.id||"guest"}:${encodeURIComponent(JSON.stringify(identity))}`;
}
function modalDraftControls(el){
  return [...el.querySelectorAll(".modal input,.modal select,.modal textarea")].filter(x=>
    !["button","submit","reset","image","file","hidden","password"].includes((x.type||"").toLowerCase()));
}
function modalDraftControlKeys(controls){
  const counts=new Map();
  return controls.map(control=>{
    let base=control.id ? `id:${control.id}` : "";
    if (!base) for (const key of ["rvthr","rvsent","crit","i"])
      if (control.dataset[key]!==undefined){ base=`data:${key}:${control.dataset[key]}`; break; }
    if (!base) base=`class:${control.className||control.tagName}:${control.type||""}`;
    const occurrence=counts.get(base)||0;
    counts.set(base, occurrence+1);
    return control.id || ["rvthr","rvsent","crit","i"].some(key=>control.dataset[key]!==undefined)
      ? base : `${base}:${occurrence}`;
  });
}
function modalDraftStatus(el, message){
  const modal=el.querySelector(".modal"), form=modal?.querySelector("form");
  if (!form) return;
  let status=modal.querySelector("[data-modal-draft-status]");
  if (!status){ status=document.createElement("p"); status.className="hint"; status.dataset.modalDraftStatus="1"; modal.append(status); }
  status.textContent=message;
  status.hidden=!message;
}
function modalDraftError(key, message, error){
  console.error(message, error);
  if (MODAL_DRAFT_ERROR_KEY===key) return;
  MODAL_DRAFT_ERROR_KEY=key;
  toast(message);
}
function readModalDraft(key){
  if (!key) return null;
  try {
    const raw=sessionStorage.getItem(key);
    if (!raw) return null;
    const draft=JSON.parse(raw);
    if (draft && Array.isArray(draft.fields) && draft.fields.every(field=>field && typeof field.key==="string")) return draft;
    modalDraftError(key, "Le brouillon de cette fenêtre est invalide et ne peut pas être restauré.", new Error("Invalid draft format"));
    return null;
  } catch(e){
    modalDraftError(key, "Impossible de lire le brouillon de cette fenêtre dans le navigateur.", e);
    return null;
  }
}
function restoreModalDraftState(M, draft){
  if (M.type==="vod" && draft?.state){
    if (typeof draft.state.q==="string") M.q=draft.state.q;
    if (typeof draft.state.pick==="string" || draft.state.pick===null) M.pick=draft.state.pick;
  }
  if (M.type==="specedit" && draft?.state && M.picked!==true){
    if (typeof draft.state.branch==="string") M.branch=draft.state.branch;
    if (typeof draft.state.picked==="boolean") M.picked=draft.state.picked;
  }
}
function prepareModalDraftFields(el, M, draft){
  if (!draft) return;
  const keys=draft.fields.map(field=>field.key);
  if (M.type==="review"){
    const box=el.querySelector("#rvLinks"), desired=keys.filter(key=>key.startsWith("class:rv-url:")).length;
    while (box && box.querySelectorAll(".rv-url").length<desired){
      const input=document.createElement("input"); input.type="url"; input.className="rv-url";
      input.placeholder="https://… lien de la VOD"; box.append(input);
    }
  }
  if (M.type==="specedit"){
    const box=el.querySelector("#seExtras"), desired=keys.filter(key=>key.startsWith("class:se-xn:")).length;
    while (box && typeof seExtraRow==="function" && box.querySelectorAll(".se-xn").length<desired)
      box.insertAdjacentHTML("beforeend", seExtraRow("", null));
  }
}
function restoreModalDraftFields(el, draft){
  if (!draft) return false;
  const controls=modalDraftControls(el), keys=modalDraftControlKeys(controls);
  const saved=new Map(draft.fields.map(field=>[field.key,field]));
  let restored=0;
  controls.forEach((control,i)=>{
    const field=saved.get(keys[i]);
    if (!field) return;
    if (control.type==="checkbox" || control.type==="radio") control.checked=!!field.checked;
    else if (control.multiple) {
      const selected=new Set(field.values||[]);
      [...control.options].forEach(option=>{ option.selected=selected.has(option.value); });
    } else if (typeof field.value==="string") control.value=field.value;
    restored++;
  });
  return restored>0;
}
function saveModalDraft(){
  const el=document.getElementById("overlay"), key=modalDraftKey();
  if (!key || el.hidden || !el.querySelector(".modal form")) return;
  const controls=modalDraftControls(el), keys=modalDraftControlKeys(controls);
  const fields=controls.map((control,i)=>{
    const field={key:keys[i]};
    if (control.type==="checkbox" || control.type==="radio") field.checked=control.checked;
    else if (control.multiple) field.values=[...control.selectedOptions].map(option=>option.value);
    else field.value=control.value;
    return field;
  });
  const state=S.modal.type==="vod" ? {q:S.modal.q||"", pick:S.modal.pick??null}
    : S.modal.type==="specedit" ? {branch:S.modal.branch||"", picked:!!S.modal.picked} : {};
  try {
    sessionStorage.setItem(key, JSON.stringify({fields, state}));
    MODAL_DRAFT_ERROR_KEY=null;
    modalDraftStatus(el, "Brouillon sauvegardé automatiquement pour cette session.");
  } catch(e){
    modalDraftStatus(el, "Brouillon non sauvegardé.");
    modalDraftError(key, "Impossible de sauvegarder le brouillon dans le navigateur.", e);
  }
}
function clearModalDraft(){
  const key=modalDraftKey();
  if (!key) return;
  try {
    sessionStorage.removeItem(key);
    if (MODAL_DRAFT_ERROR_KEY===key) MODAL_DRAFT_ERROR_KEY=null;
  } catch(e){ modalDraftError(key, "Impossible de supprimer le brouillon de cette fenêtre.", e); }
}
function renderOverlay(){
  const el=document.getElementById("overlay");
  if (S.modal?.type) return renderModal(el);
  delete el.dataset.modal;
  if (!S.drawer || S.pp){ el.hidden=true; el.innerHTML=""; delete el.dataset.name; return; }
  const n=S.drawer;
  // Panneau déjà ouvert sur ce joueur : on ne rafraîchit que l'affichage, jamais le formulaire en cours
  if (el.dataset.name===n && !el.hidden && el.querySelector("#dHead")){
    el.querySelector("#dHead").innerHTML=drawerHead(n);
    el.querySelector("#dActions").innerHTML=isStaff()?drawerActions(n):"";
    const dr=el.querySelector("#dReviews"); if (dr) dr.innerHTML=drawerReviews(n);
    const dpr=el.querySelector("#dPostesR"); if (dpr && !dpr.contains(document.activeElement)) dpr.innerHTML=drawerPostesReviewer(n);
    const dpl=el.querySelector("#dPlayed"); if (dpl) dpl.innerHTML=drawerPlayed(n);
    const dpf=el.querySelector("#dPerfs"); if (dpf) dpf.innerHTML=drawerPerfs(n);
    const dbu=el.querySelector("#dBuilds"); if (dbu) dbu.innerHTML=drawerBuilds(n);
    const ds=el.querySelector("#dSpecs"); if (ds && !ds.contains(document.activeElement)) ds.innerHTML=drawerSpecs(n);
    const dev=el.querySelector("#dEvents"); if (dev) dev.innerHTML=drawerEvents(n);
    const dhi=el.querySelector("#dHist"); if (dhi) dhi.innerHTML=drawerHist(n);
    const dd=el.querySelector("#dDec"); if (dd && !dd.contains(document.activeElement)) dd.innerHTML=drawerSanctions(n);
    return;
  }
  const m=meta(n);
  el.dataset.name=n; el.hidden=false;
  const P=drawerPanels();
  if (!P.some(p=>p[0]===S.dtab)) S.dtab=P[0][0];
  const panel=(k, html)=>P.some(p=>p[0]===k) ? `<div class="dpanel" data-panel="${k}" role="tabpanel"${S.dtab===k?"":" hidden"}>${html}</div>` : "";
  el.innerHTML=`<div class="overlay side" data-closebg="1"><aside class="drawer" role="dialog" aria-label="Fiche ${esc(n)}">
    <button type="button" class="close" data-close="1">Fermer</button>
    <div id="dHead">${drawerHead(n)}</div>
    <div id="dActions">${isStaff()?drawerActions(n):""}</div>
    <nav class="dtabs" role="tablist" aria-label="Fiche de ${esc(n)}">${P.map(([k,l])=>`<button type="button" role="tab" data-dtab="${k}" aria-selected="${S.dtab===k}">${l}</button>`).join("")}</nav>
    ${panel("resume", `<section><h3>Joué ces ${PLAY_WEEKS} semaines</h3><div id="dPlayed">${drawerPlayed(n)}</div></section>`)}
    ${panel("postes", `${isReviewerOnly() ? `<section><h3>Postes et niveaux</h3><div id="dPostesR">${drawerPostesReviewer(n)}</div></section>` : ""}
      <section><h3>Spé</h3><div id="dSpecs">${drawerSpecs(n)}</div></section>`)}
    ${panel("perfs", `<section><h3>Perfs ces ${PLAY_WEEKS} semaines</h3><div id="dPerfs">${drawerPerfs(n)}</div></section>
      <section><h3>Builds de ses postes et stuff porté</h3><div id="dBuilds">${drawerBuilds(n)}</div></section>`)}
    ${panel("reviews", `<section><h3>Reviews</h3><div id="dReviews">${drawerReviews(n)}</div></section>`)}
    ${panel("pres", `${can("bilan_view")?`<section><h3>Avertissements</h3><div id="dDec">${drawerSanctions(n)}</div></section>`:""}
      <section><h3>Historique des présences</h3><div id="dHist">${drawerHist(n)}</div></section>
      ${isReviewerOnly() ? "" : `<section><h3>Journal de guilde</h3><div id="dEvents">${drawerEvents(n)}</div></section>`}`)}
    ${panel("fiche", `<section>
      ${sheetFormHtml(n)}
    </section>`)}
  </aside></div>`;
}
// Fiche d'un joueur (panneau et page joueur) : résumé en quelques lignes, formulaire seulement après « Modifier »
function sheetSummary(n){
  const m=meta(n), arr=m.joined_at || arrivalOf(n)?.date, st=m.status||"";
  const stl = st==="afk" && m.until ? `AFK jusqu'au ${fmtD(m.until)}` : st==="seuil" && m.threshold!=null ? `seuil perso ${m.threshold}` : STATUS[st]?.label || "Standard";
  const sm={full:"tous les postes", bm:"Battlemount seulement", none:"pas encore"}[m.small_access||"full"];
  const l1=[arr?`Arrivé le ${esc(fmtD(arr))}${m.joined_at?"":` <span class="hint">(estimé)</span>`}`:"", m.recruited_by?`recruté par ${esc(m.recruited_by)}`:"", esc(stl)].filter(Boolean).join(" · ");
  const l2=`Smalls : ${esc(sm)}`;
  const w=m.watch ? `<p class="sheet-watch">👁 <b>À surveiller</b>${m.watch_reason?` : ${esc(m.watch_reason)}`:""}${m.follow_ref||m.follow_next?` <span class="hint">(${[m.follow_ref?`référent ${esc(m.follow_ref)}`:"", m.follow_next?`prochain point ${esc(fmtD(m.follow_next))}`:""].filter(Boolean).join(", ")})</span>`:""}</p>` : "";
  const beg=isBeginner(n)?`<p class="hint">🌱 Débutant : pas de smalls. ${beginnerGoals(n).goals.map(g=>`${g.ok?"✓":"✗"} ${esc(g.label)} (${esc(g.detail)})`).join(" · ")}</p>`:"";
  return `<div class="sheet-sum"><div class="sheet-h"><h3>Fiche</h3><button type="button" class="btn" data-sheetedit="1">Modifier</button></div>
    <p>${l1}</p><p>${l2}</p>${w}${beg}
    ${m.by?`<span class="byline">Modifiée par ${esc(shortBy(m.by))}, ${esc(fmtDT(m.at))}</span>`:""}</div>`;
}
function sheetFormHtml(n){
  const m=meta(n);
  if (S.sheetEdit!==n) return sheetSummary(n);
  return `      <h3>Modifier la fiche</h3>
      <form class="form" id="dForm">
        ${sheetFields(m, isMemberState(memberState(n)) ? (arrivalOf(n)?.date || firstSeen(n)) : "", n, {noPostes:true, noRoles:true})}
        ${!m.joined_at && arrivalOf(n) ? `<p class="hint">Arrivée estimée au ${esc(fmtD(arrivalOf(n).date))} (${esc(arrivalOf(n).src)}) : enregistre la fiche pour la garder, ou corrige-la.</p>` : ""}
        <fieldset class="checks"><legend>Suivi des présences</legend>
          <label>Statut<select id="dStatus">${Object.entries(STATUS).map(([k,v])=>`<option value="${k}"${(m.status||"")===k?' selected':''}>${v.label}</option>`).join("")}</select></label>
          <div class="two">
            <label>AFK du (optionnel)<input type="date" id="dFrom" value="${esc(m.afk_from||'')}"></label>
            <label>AFK jusqu'au (optionnel)<input type="date" id="dUntil" value="${esc(m.until||'')}"></label>
          </div>
          <label>Seuil perso<input type="number" min="0" max="50" id="dThr" value="${esc(m.threshold??'')}" placeholder="5"></label>
          <p class="hint">Même période que « Justifié / AFK » du bilan : la modifier ici la change là-bas, et inversement.</p>
        </fieldset>
        <fieldset class="checks"><legend>Suivi renforcé</legend>
          <label class="check"><input type="checkbox" id="dWatch"${m.watch?" checked":""}> 👁 À surveiller <span class="hint">(invisible pour le joueur)</span>${m.watch&&m.watch_since?` <span class="hint">depuis le ${esc(fmtD(m.watch_since))}</span>`:""}</label>
          <label>Motif<input id="dWatchWhy" maxlength="200" value="${esc(m.watch_reason||"")}" placeholder="Comportement en call, absences répétées…"></label>
          <div class="two">
            <label>Référent / parrain<input id="dRef" list="dl-names" maxlength="40" value="${esc(m.follow_ref||"")}" placeholder="Qui le suit"></label>
            <label>Prochain point<input type="date" id="dNext" value="${esc(m.follow_next||"")}"></label>
          </div>
          ${isBeginner(n)?`<p class="hint">🌱 Débutant : pas de smalls. ${beginnerGoals(n).goals.map(g=>`${g.ok?"✓":"✗"} ${esc(g.label)} (${esc(g.detail)})`).join(" · ")}</p>`:""}
        </fieldset>
        <label>Accès aux smalls<select id="dSmall">${[["full","Oui, tous les postes"],["bm","Battlemount seulement"],["none","Pas encore (pas prêt)"]].map(([k,l])=>`<option value="${k}"${(m.small_access||"full")===k?" selected":""}>${l}</option>`).join("")}</select></label>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="submit" class="primary">Enregistrer la fiche</button><button type="button" class="btn" data-sheetcancel="1">Annuler</button><span class="saved" id="dSaved"></span></div>
        ${m.by?`<span class="byline">Fiche modifiée par ${esc(shortBy(m.by))}, ${esc(fmtDT(m.at))}</span>`:''}
      </form>`;
}
// Onglets de la fiche joueur selon les droits
function drawerPanels(){
  const P=[["resume","Résumé"],["postes","Postes & spé"],["perfs","Perfs & stuff"],["reviews","Reviews"]];
  P.push(["pres", can("bilan_view") ? "Présences & sanctions" : "Présences"]);
  if (!isReviewerOnly() && isStaff()) P.push(["fiche","Administratif"]);
  return P;
}
function drawerTab(k){
  S.dtab=k;
  const el=document.getElementById("overlay");
  el.querySelectorAll("[data-dtab]").forEach(b=>b.setAttribute("aria-selected", b.dataset.dtab===k));
  el.querySelectorAll(".dpanel").forEach(p=>p.hidden = p.dataset.panel!==k);
  el.querySelector(".drawer")?.scrollTo({top:0});
}
function drawerHead(n){
  const st=strikes(n), s=memberState(n);
  return `<h2>${esc(n)}</h2>
    ${roleChips(n)?`<div class="tags" style="margin-top:6px">${roleChips(n)}</div>`:''}
    <div class="tags" style="margin-top:6px">${s==="membre"?"":`<span class="tag ${MSTATE[s].cls||''}">${esc(MSTATE[s].label)}</span>`}
    ${st.length?`<span class="tag ${st.length>=2?'danger':'warn'}">${st.length} avertissement${st.length>1?'s':''}</span>`:'<span class="tag">Aucun avertissement</span>'}
    <a class="tag" href="https://europe.albionbb.com/players/${encodeURIComponent(n)}" target="_blank" rel="noopener">albionbb ↗</a></div>`;
}
function drawerActions(n){
  const s=memberState(n), m=meta(n), e=esc(n);
  const leftTxt = m.left_at ? `${m.left_reason==="kick"?"Kické":"Parti"} le ${esc(fmtD(m.left_at))}${m.left_note?` : ${esc(m.left_note)}`:''}` : "";
  const b=(attrs,label,cls="btn")=>`<button type="button" class="${cls}" ${attrs}>${label}</button>`;
  let h="";
  if (s==="membre"){
    h=b(`data-leave="${e}" data-reason="kick"`,"Kick de la guilde","btn danger-btn")+b(`data-leave="${e}" data-reason="depart"`,"Départ volontaire");
  } else if (s==="attente"){
    h=`<p class="hint">Pas encore dans la liste des membres d'Albion : une recrue peut mettre jusqu'à une heure à y apparaître. « Actualiser la liste des membres » (Joueurs › ···) la relit.</p>`;
  } else if (s==="depart_a_confirmer"){
    h=`<p class="hint">N'apparaît plus dans la liste des membres.</p>`+b(`data-leave="${e}" data-reason="depart"`,"Parti de lui-même")+b(`data-leave="${e}" data-reason="kick"`,"Kické","btn danger-btn");
  } else if (s==="kick_a_faire"){
    h=`<p class="msg err">${leftTxt}. Il est encore dans la guilde en jeu : pense à le kicker.</p>`+b(`data-retour="${e}"`,"Annuler : le garder");
  } else if (s==="retour"){
    h=`<p class="msg">${leftTxt}. Il est de nouveau dans la liste des membres.</p>`+b(`data-retour="${e}"`,"Enregistrer son retour");
  } else if (s==="kicke"||s==="parti"){
    h=`<p class="hint">${leftTxt}.</p>`+b(`data-retour="${e}"`,"Réintégrer");
  }
  return h ? `<div class="actions">${h}</div>` : "";
}
function drawerEvents(n){
  const ev=eventsOf(n).slice().reverse();
  if (!ev.length) return `<p class="hint">Aucun événement enregistré.</p>`;
  return `<ul class="timeline">${ev.map(e=>`<li><span class="dec ${EVENT[e.type].tone}">${EVENT[e.type].label}</span> <span class="num">${esc(fmtD(e.date))}</span>${e.note?`<div class="note-body">${esc(e.note).replace(/\n/g,"<br>")}</div>`:''}<div class="byline">par ${esc(shortBy(e.created_by))}</div></li>`).join("")}</ul>`;
}
function renderModal(el){
  const M=S.modal, key=M.type+"|"+(M.name||"")+"|"+(M.branch||"");   // changer de branche réécrit la fenêtre
  if (!el.hidden && el.dataset.modal===key && el.querySelector("form")){   // saisie en cours : on ne réécrit pas le formulaire
    return;
  }
  const draftKey=modalDraftKey(M), draft=readModalDraft(draftKey);
  restoreModalDraftState(M, draft);
  el.hidden=false; el.dataset.modal=key; delete el.dataset.name;
  let body="";
  if (M.type==="add"){
    const m=M.name ? meta(M.name) : {};
    body=`<h2>Ajouter un joueur</h2>
      <p class="hint">La fiche est reliée au suivi par le nom exact du personnage : vérifie-le sur Albion.</p>
      <form class="form" id="addForm">
        <label>Nom du personnage en jeu
          <span class="inline"><input id="addName" value="${esc(M.name||'')}" required autocomplete="off" placeholder="Nom exact"><button type="button" class="btn" data-act="search-player" id="btnSearch">Vérifier</button></span>
        </label>
        <div id="addResults">${M.name && roster().names.has(M.name) ? `<p class="msg ok">${esc(M.name)} est dans la liste des membres.</p>` : ''}</div>
        ${sheetFields(m, M.name ? (arrivalOf(M.name)?.date || firstSeen(M.name)) : today(), M.name||null, {noPostes:true, noRoles:true})}
        <p class="hint">Les postes, c'est le joueur qui les choisit dans son profil (une liste par compo).</p>
        <fieldset class="checks"><legend>Recrutement</legend>${recruitFields(m)}</fieldset>
        <label>Note du staff <span class="hint">(facultative, ajoutée au fil de notes)</span><textarea id="fNote" maxlength="2000" placeholder="Contexte de recrutement, infos utiles…"></textarea></label>
        <div id="addMsg"></div>
        <div class="inline"><button type="submit" class="primary" id="addGo">Créer la fiche</button><button type="button" class="btn" data-close="1">Annuler</button></div>
      </form>`;
  } else if (M.type==="leave"){
    const kick=M.reason==="kick", s=memberState(M.name);
    const date = s==="depart_a_confirmer" && roster().at ? roster().at.slice(0,10) : today();
    body=`<h2>${kick?"Kick":"Départ"} : ${esc(M.name)}</h2>
      ${kick?`<p class="hint">Enregistre le kick dans le tableau de bord. Le kick en jeu reste à faire à la main : un rappel s'affiche tant qu'il est dans la liste des membres.</p>`:''}
      <form class="form" id="leaveForm">
        <label>Date<input type="date" id="lvDate" value="${date}" required></label>
        ${kick?`<label>Raison<select id="lvReason">${KICK_REASONS.map(r=>`<option>${r}</option>`).join("")}</select></label>`:''}
        <label>Précisions<textarea id="lvNote" placeholder="${kick?"Ex. 3 semaines sans présence, averti le 14/09…":"Ex. a rejoint une autre guilde, pause du jeu…"}">${esc(M.note||'')}</textarea></label>
        <div class="inline"><button type="submit" class="primary">${kick?"Enregistrer le kick":"Enregistrer le départ"}</button><button type="button" class="btn" data-close="1">Annuler</button></div>
      </form>`;
  } else if (M.type==="review"){
    body=reviewBody();
  } else if (M.type==="shot"){
    body=shotBody();
  } else if (M.type==="vod"){
    body=vodBody();
  } else if (M.type==="buildview"){
    // builds d'un poste en bulle, sans quitter la page du joueur
    const list=buildsFor(M.poste);
    body=`<h2>Build${list.length>1?"s":""} · ${esc(M.poste)}</h2>${list.length?list.map(buildCard).join(""):'<p class="hint">Aucun build pour ce poste.</p>'}
      <div class="inline"><button type="button" class="btn" data-close="1">Fermer</button></div>`;
  } else if (M.type==="build"){
    body=buildBody();
  } else if (M.type==="specedit"){
    body=specEditBody();
  } else if (M.type==="buildbig"){
    body=buildBigBody();
  } else if (M.type==="warn"){
    body=warnModalBody();
  } else if (M.type==="justif"){
    body=justifBody();
  } else if (M.type==="pexport"){
    body=playersExportBody();
  } else if (M.type==="export"){
    body=exportBody();
  } else if (M.type==="retour"){
    body=`<h2>Retour : ${esc(M.name)}</h2>
      <form class="form" id="retourForm">
        <label>Date du retour<input type="date" id="rtDate" value="${today()}" required></label>
        <label>Précisions<textarea id="rtNote" placeholder="Ex. revenu après une pause, kick annulé…"></textarea></label>
        <div class="inline"><button type="submit" class="primary">Enregistrer</button><button type="button" class="btn" data-close="1">Annuler</button></div>
      </form>`;
  }
  el.innerHTML=`<div class="overlay center" data-closebg="1"><div class="modal${M.type==="add"||M.type==="export"||M.type==="pexport"||M.type==="review"?" wide":M.type==="shot"?" shotm":M.type==="buildbig"?" bigm":M.type==="build"||M.type==="buildview"?" buildm":M.type==="vod"?" wide":""}" role="dialog">${body}</div></div>`;
  prepareModalDraftFields(el, M, draft);
  const restored=restoreModalDraftFields(el, draft);
  if (el.querySelector(".modal form")) modalDraftStatus(el, restored ? "Brouillon restauré depuis cette session." : "");
  if (M.type==="shot") shotAfterRender();
  if (M.type==="pexport") refreshPlayersExport();
  if (M.type==="export") refreshExport();
}

// mois ouverts ou fermés à la main : gardés quand la page se redessine
const HMONTH={};
function drawerHist(n){
  const ids=weekIds().slice().reverse().filter(id=>{ const w=S.weeks.get(id); return inWeek(n, w) || w.players[n]?.att || decisionOf(id,n); });
  if (!ids.length) return `<p class="hint">Aucune donnée.</p>`;
  const m=meta(n), attOf=id=>S.weeks.get(id).players[n]?.att||0, thrOf=id=>thresholdFor(m, S.weeks.get(id));
  const row=id=>{
    const w=S.weeks.get(id), p=w.players[n]||{}, member=inWeek(n, w), att=p.att||0, thr=thrOf(id), d=decisionOf(id,n);
    const main=`<span class="hp-main ${att>=thr?"ok":att?"low":"zero"}">${att}<small>/${thr}</small></span>`;
    const ext=w.timed?`<span class="num">${p.attExt||0}</span>`:`<span class="hint">–</span>`;
    return `<tr class="hp-row"><td>${esc(fmtD(w.start))}${member?'':' <span class="tag">hors</span>'}</td><td>${main}</td><td>${ext}</td><td>${d?.d?`<span class="dec ${DEC[d.d].tone}">${esc(DEC[d.d].label)}</span>`:'–'}${d?.by&&d?.d?`<div class="byline">${esc(shortBy(d.by))}</div>`:''}${d?.note?`<div class="hm-note-m">${esc(d.note)}</div>`:""}</td><td class="hm-note">${esc(d?.note||'')}</td></tr>`;
  };
  const head=`<thead><tr><th>Sem.</th><th title="Attendance sur le main timer, comparée au seuil">Attendance</th><th title="Main timer + timers secondaires"><span class="hm-full">Attendance étendue</span><span class="hm-short">Étendue</span></th><th>Décision</th><th class="hm-note">Note</th></tr></thead>`;
  // un bloc par mois (mois de début de la semaine) : totaux sur la ligne, semaines au dépliage ; le mois le plus récent ouvert
  const months=new Map();
  for (const id of ids){ const k=S.weeks.get(id).start.slice(0,7); (months.get(k)||months.set(k,[]).get(k)).push(id); }
  return [...months].map(([k,l], i)=>{
    const tot=l.reduce((a,id)=>a+attOf(id),0), low=l.filter(id=>attOf(id)<thrOf(id)).length, allTimed=l.every(id=>S.weeks.get(id).timed), ext=l.reduce((a,id)=>a+(S.weeks.get(id).players[n]?.attExt||0),0);
    const decs=l.map(id=>decisionOf(id,n)?.d).filter(Boolean), dl=[...new Set(decs)].map(d=>`<span class="dec ${DEC[d].tone}">${esc(DEC[d].label)}${decs.filter(x=>x===d).length>1?` ×${decs.filter(x=>x===d).length}`:""}</span>`).join(" ");
    const key=n+"|"+k, open=HMONTH[key] ?? i===0;
    return `<details class="hmonth" data-k="${esc(key)}" ontoggle="HMONTH[this.dataset.k]=this.open"${open?" open":""}><summary><b>${esc(new Date(k+"-15").toLocaleDateString("fr-FR",{month:"long", year:"numeric"}))}</b>
      <span class="hm-stats"><span class="num">${tot}</span> attendance${tot>1?"s":""}${allTimed?` · <span class="num">${ext}</span> étendue`:""} · ${l.length} sem.${low?` · <span class="warn-t">${low} sous le seuil</span>`:""}</span>${dl?`<span class="hm-dec">${dl}</span>`:""}</summary>
      <table class="htable hmtab"><colgroup><col class="h-w"><col class="h-a"><col class="h-e"><col class="h-d"><col class="hm-note"></colgroup>${head}<tbody>${l.map(row).join("")}</tbody></table></details>`;
  }).join("");
}
// Clics propres aux fiches joueurs ; renvoie true si le clic est traité
async function sheetClick(t, ds){
  if (ds.addplayer!==undefined){ S.modal={type:"add", name:ds.addplayer}; render(); return true; }
  if (ds.leave){ S.modal={type:"leave", name:ds.leave, reason:ds.reason, note: S.tab==="bilan" ? (decisionOf(S.week,ds.leave)?.note||"") : ""}; render(); return true; }
  if (ds.retour){ S.modal={type:"retour", name:ds.retour}; render(); return true; }
  if (ds.addpos){ document.getElementById("fPos").insertAdjacentHTML("beforeend", posRow()); document.querySelector("#fPos .posrow:last-child .pos-role").focus(); return true; }
  if (ds.rmpos){
    const rows=document.querySelectorAll("#fPos .posrow"), row=t.closest(".posrow");
    if (rows.length>1) row.remove(); else { row.querySelector(".pos-role").value=""; row.querySelector(".pos-spec").value=""; }
    return true;
  }
  if (ds.act==="search-player"){
    const q=document.getElementById("addName").value.trim(), out=document.getElementById("addResults");
    if (q.length<3){ out.innerHTML=`<p class="msg err">Tape au moins 3 caractères.</p>`; return true; }
    t.disabled=true; out.innerHTML=`<p class="hint">Recherche…</p>`;
    let r; try { r=await (await fetch("api/albion/check?name="+encodeURIComponent(q))).json(); } catch(e){ r={found:false, error:"API Albion injoignable."}; }
    t.disabled=false;
    if (r.error){ out.innerHTML=`<p class="msg err">${esc(r.error)}</p>`; return true; }
    r.players = r.found ? [{name:r.name, id:r.id, guild:r.guild}] : [];
    if (!r.players.length){ out.innerHTML=`<p class="msg err">Aucun personnage trouvé pour « ${esc(q)} » sur le serveur Europe.</p>`; return true; }
    out.innerHTML=`<div class="picks">${r.players.map(p=>`<button type="button" class="pick" data-pick="${esc(p.name)}" data-pickid="${esc(p.id)}"><b>${esc(p.name)}</b> <span class="hint">${p.guild?esc(p.guild):"sans guilde"}${p.alliance?` [${esc(p.alliance)}]`:''}</span>${p.inGuild?' <span class="tag new">ANY FIGHT</span>':''}</button>`).join("")}</div>`;
    return true;
  }
  if (ds.pick){
    document.getElementById("addName").value=ds.pick;
    S.modal.verified={name:ds.pick, id:ds.pickid};
    document.getElementById("addResults").innerHTML=`<p class="msg ok">Personnage vérifié : ${esc(ds.pick)}.</p>`;
    return true;
  }
  return false;
}
// champs du recrutement (fiche joueur et fenêtre « Ajouter un joueur »)
function recruitFields(m){
  return `          <div class="two">
            <label>Ancienne guilde<input id="dPrevGuild" maxlength="60" value="${esc(m.prev_guild||"")}"></label>
            <label>Vouché par<input id="dVouch" list="dl-names" maxlength="40" value="${esc(m.vouched_by||"")}" placeholder="Pseudo (vide = pas de vouch)"></label>
          </div>
          <label>Arrivé avec<input id="dWith" list="dl-names" maxlength="200" value="${esc(m.arrived_with||"")}" placeholder="Pseudos séparés par des virgules (vide = arrivé seul)"></label>
          <label>Expérience en small, rôle joué<input id="dSmallExp" maxlength="200" value="${esc(m.small_exp||"")}" placeholder="Ex. 2 saisons en hellgate, heal / tank"></label>
          <label>Spé : sur quoi il est spé, ce qu'il doit spé<input id="dSpecTodo" maxlength="200" value="${esc(m.spec_todo||"")}" placeholder="Ex. spé masse lourde 900, doit monter l'arcane"></label>`;
}
// valeurs saisies
function readRecruitFields(){
  const val=id=>document.getElementById(id)?.value.trim()||null;
  return {prev_guild:val("dPrevGuild"), vouched_by:val("dVouch"), arrived_with:val("dWith"), small_exp:val("dSmallExp"), spec_todo:val("dSpecTodo")};
}
// Recrutement : ancienne guilde, vouch, arrivé avec, expérience small, spé
function recruitHtml(n){
  const m=meta(n);
  if (S.recruitEdit===n) return `<h3>Recrutement</h3>
    <form class="form" id="recruitForm">
${recruitFields(m)}
      <div class="inline"><button type="submit" class="primary">Enregistrer</button><button type="button" class="btn" data-recruitcancel="1">Annuler</button></div>
    </form>`;
  const who=x=>{ const t=String(x||"").trim(), k=allNames().find(y=>y.toLowerCase()===t.toLowerCase()); return k ? `<button type="button" class="linkbtn" data-open="${esc(k)}">${esc(k)}</button>` : esc(t); };
  const prof=[
    m.prev_guild ? `<span class="hint">Ancienne guilde</span> ${esc(m.prev_guild)}` : "",
    m.vouched_by ? `<span class="hint">Vouché par</span> ${who(m.vouched_by)}` : "",
    m.arrived_with ? `<span class="hint">Arrivé avec</span> ${String(m.arrived_with).split(/[,;]/).map(x=>x.trim()).filter(Boolean).map(who).join(", ")}` : "",
    m.small_exp ? `<span class="hint">Small</span> ${esc(m.small_exp)}` : "",
    m.spec_todo ? `<span class="hint">Spé</span> ${esc(m.spec_todo)}` : "",
  ].filter(Boolean);
  return `<div class="sheet-h"><h3>Recrutement</h3><button type="button" class="btn" data-recruitedit="1">Modifier</button></div>
    ${prof.length?`<ul class="sheet-prof">${prof.map(x=>`<li>${x}</li>`).join("")}</ul>`:`<p class="hint">Rien de renseigné : ancienne guilde, vouch, arrivé avec, expérience en small, spé.</p>`}`;
}
async function recruitSubmit(){
  const n=S.drawer;
    const profile=readRecruitFields(); if (!profile) return;
  const ok=await savePlayers([n], profile);
  if (ok){ S.recruitEdit=null; S.ppDirty=false; render(); toast("Recrutement enregistré.","ok"); }
}
// Formulaires propres aux fiches joueurs ; renvoie true si traité
async function sheetSubmit(f){
  if (f.id==="recruitForm"){ await recruitSubmit(); return true; }
  if (f.id==="dForm"){
    const status=document.getElementById("dStatus").value, until=document.getElementById("dUntil").value, afkFrom=document.getElementById("dFrom")?.value||"", thr=document.getElementById("dThr").value, newNote=document.getElementById("dNote")?.value.trim()||"";
    if (status==="seuil" && thr===""){ toast("Indique un seuil perso pour ce statut."); return true; }
    if (afkFrom && until && until<afkFrom){ toast("La fin de l'AFK est avant son début."); return true; }
    const sheet=readSheetFields(S.drawer);
    const small_access=document.getElementById("dSmall")?.value||"full", n=S.drawer, prev=meta(n);
    const watch=!!document.getElementById("dWatch")?.checked, watch_reason=document.getElementById("dWatchWhy")?.value.trim()||null;
    const follow={watch, watch_reason, watch_since: watch ? (prev.watch ? prev.watch_since||today() : today()) : null,
      follow_ref: document.getElementById("dRef")?.value.trim()||null, follow_next: document.getElementById("dNext")?.value||null};
    const ok=await savePlayers([n],{...sheet, status, until:until||null, afk_from:afkFrom||null, threshold:thr===""?null:+thr, small_access, ...follow});
    if (ok && newNote){
      const {error}=await sb.from("player_notes").insert({player:n, body:newNote});
      if (error) toast("Note non ajoutée : "+error.message); else { const t=document.getElementById("dNote"); if (t) t.value=""; await loadPlayerNotes(); S.ppDirty=false; render(); }
    }
    // mise sous surveillance / levée : gardée dans le Suivi
    if (ok && watch!==!!prev.watch){ await sb.from("player_notes").insert({player:n, body: watch ? `👁 Mis sous surveillance${watch_reason?` : ${watch_reason}`:""}.` : "👁 Surveillance levée."}); await loadPlayerNotes(); }
    if (ok && sheet.positions) learnSpecs(sheet.positions);
    if (ok){ S.sheetEdit=null; S.ppDirty=false; render(); toast("Fiche enregistrée.","ok"); }
    return true;
  }
  if (f.id==="addForm"){
    const msg=document.getElementById("addMsg"), go=document.getElementById("addGo");
    let name=document.getElementById("addName").value.trim(), id=null;
    if (S.modal.verified?.name===name) id=S.modal.verified.id;
    else {
      // Nom présent dans la liste des membres : on reprend l'orthographe exacte
      const hit=[...roster().names].find(x=>x.toLowerCase()===name.toLowerCase());
      if (hit){ name=hit; id=roster().ids.get(hit)||null; }
      else if (go.dataset.confirm!=="1"){
        go.dataset.confirm="1"; go.textContent="Créer quand même";
        msg.innerHTML=`<p class="msg err">« ${esc(name)} » n'a pas été vérifié et n'est pas dans la liste des membres. Clique « Vérifier » pour éviter une faute de frappe, sinon la fiche ne sera pas reliée au suivi.</p>`;
        return true;
      }
    }
    if (meta(name).joined_at && !confirmOnce(go, "Une fiche existe déjà : remplacer ?")) { msg.innerHTML=`<p class="msg err">${esc(name)} a déjà une fiche. Clique à nouveau pour la remplacer, ou ouvre sa fiche depuis l'onglet Joueurs.</p>`; return true; }
    const sheet=readSheetFields(name), note=document.getElementById("fNote").value.trim(), profile=readRecruitFields();
    if (!profile) return true;
    go.disabled=true;
    const data={...sheet, ...profile, left_at:null, left_reason:null, left_note:""};
    if (id) data.albion_id=id;
    const ok=await savePlayers([name], data);
    go.disabled=false;
    if (!ok) return true;
    await addEvent(name, "arrivee", sheet.joined_at||today(), "");
    if (note){ await sb.from("player_notes").insert({player:name, body:note}); await loadPlayerNotes(); }
    if (sheet.positions) learnSpecs(sheet.positions);
    clearModalDraft(); S.modal=null; render();   // on reste sur la page (ex. liste « Arrivées sans fiche ») pour enchaîner les fiches
    toast(`Fiche de ${name} créée.`,"ok");
    return true;
  }
  if (f.id==="leaveForm"){
    const M=S.modal, kick=M.reason==="kick", date=document.getElementById("lvDate").value;
    const why=kick ? document.getElementById("lvReason").value : "";
    const detail=document.getElementById("lvNote").value.trim();
    const note=[why, detail].filter(Boolean).join(" : ");
    const ok=await savePlayers([M.name],{left_at:date, left_reason:M.reason, left_note:note});
    if (!ok) return true;
    await addEvent(M.name, M.reason, date, note);
    const inG=roster().names.has(M.name);
    clearModalDraft(); S.modal=null; render();
    toast(kick ? (inG ? `Kick de ${M.name} enregistré. Pense à le kicker en jeu.` : `Kick de ${M.name} enregistré.`) : `Départ de ${M.name} enregistré.`, "ok");
    return true;
  }
  if (f.id==="retourForm"){
    const M=S.modal, date=document.getElementById("rtDate").value, note=document.getElementById("rtNote").value.trim();
    const ok=await savePlayers([M.name],{left_at:null, left_reason:null, left_note:"", joined_at:date});
    if (!ok) return true;
    await addEvent(M.name, "retour", date, note);
    clearModalDraft(); S.modal=null; render(); toast(`Retour de ${M.name} enregistré.`,"ok");
    return true;
  }
  return false;
}
// Bouton à double clic de confirmation, dans le style du site plutôt qu'un confirm() natif
function confirmOnce(btn, label){
  if (btn.dataset.confirmReplace==="1") return true;
  btn.dataset.confirmReplace="1"; btn.textContent=label; return false;
}

