// ANY FIGHT — Page joueur : un onglet par poste (reviews, critères, VOD, perfs, stuff), spé, présences, fiche ;
// vue reviewer / staff, et vue du joueur sur sa propre page (ses données seulement).
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ page joueur ============ */
async function loadVods(){
  const {data,error}=await sb.from("vods").select("*").order("recorded_on",{ascending:false}).order("id",{ascending:false}).limit(3000);
  if (error){ console.warn("VOD indisponibles :", error.message); S.vods=[]; return; }
  S.vods=data;
}
async function loadCriteria(){ const {data,error}=await sb.from("review_criteria").select("*").order("position"); S.criteria=error?[]:data; }
async function loadReviewNotes(){
  if (!can("players_view")){ S.rnotes=new Map(); return; }
  const {data,error}=await sb.from("review_notes").select("*"); S.rnotes=new Map((error?[]:data).map(r=>[r.review_id, r.note]));
}
const vodsOf = n => (S.vods||[]).filter(v=>v.player===n);
const hasMyPage = () => !!(S.me?.player && S.me.player_verified);
// Vue du joueur sur sa propre page : ses données seulement (fonctions my_weeks, my_sheet, perf_medians)
const isSelfView = n => !can("players_view") && n===S.me?.player;
async function loadMyPage(){
  if (!hasMyPage()) return;
  const n=S.me.player;
  const [w, sh, med]=await Promise.all([sb.rpc("my_weeks"), sb.rpc("my_sheet"), sb.rpc("perf_medians")]);
  S.weeks=new Map((w.data||[]).map(r=>[r.id, {start:r.id, end:r.end_date, minPlayers:r.min_players, threshold:r.threshold, roster:r.in_roster?[n]:[], players:r.me?{[n]:r.me}:{}, battles:r.battles}]));
  S.players=new Map(sh.data ? [[n, playerFromRow({...sh.data, name:n})]] : []);
  S.medians=med.data||{};
  RC=null; PERF_CACHE=null;
  await Promise.all([loadReviews(), loadVods(), loadCriteria(), loadSpecs(), loadShots(), loadDecisions(), loadWarnings(), loadFines()]);
}

/* ---------- adresse de la page : #/joueur/<nom>/<onglet> ---------- */
// ouvre la page joueur tout de suite (un rendu immédiat ne doit pas remettre l'ancienne adresse), l'adresse suit
function openPlayer(n, tab){ S.modal=null; S.pp={name:n, tab: tab || (S.pp?.name===n ? S.pp.tab : "ov")}; S.drawer=n; S.ppDirty=false; location.hash=playerHash(n, tab); }
// Onglets de « Ma page » accessibles par un lien commun (#/mapage/<onglet>)
const MYTAB = { resume:"ov", ov:"ov", reviews:"rev", review:"rev", rev:"rev", vod:"rev", vods:"rev", destin:"spe", spe:"spe", spé:"spe", presences:"pres", sanctions:"pres", pres:"pres", fiche:"fiche" };
const myTabOf = x => { const k=String(x||"").toLowerCase(); if (k==="administratif") return isStaff() ? "fiche" : "pres"; if (k.startsWith("p:")) return x; return MYTAB[k] || null; };
// adresse de sa propre page, la même pour tout le monde (lien à partager) : #/mapage/reviews…
const MYTAB_NAME = { ov:"", rev:"reviews", spe:"destin", pres:"presences", fiche:"administratif" };
const myHash = tab => { const t = !tab || tab==="ov" ? "" : MYTAB_NAME[tab] ?? tab; return "#/mapage"+(t ? "/"+encodeURIComponent(t) : ""); };
const isMine = n => n===S.me?.player && hasMyPage();
const playerHash = (n, tab) => isMine(n) ? myHash(tab) : "#/joueur/"+encodeURIComponent(n)+(tab?"/"+encodeURIComponent(tab):"");
// Adresse de la page : #/joueur/Nom[/onglet] (page joueur) ou #/onglet[/détail] (bataille, compo, build, semaine du bilan)
function readHash(){
  const m=location.hash.match(/^#\/joueur\/([^/]+)(?:\/(.+))?$/);
  if (m){ const n=decodeURIComponent(m[1]); S.pp={name:n, tab: m[2] ? decodeURIComponent(m[2]) : (S.pp?.name===n ? S.pp.tab : "ov")}; S.drawer=n; }
  else {
    if (S.pp) S.drawer=null; S.pp=null;
    const r=location.hash.match(/^#\/([a-z]+)(?:\/(.+))?$/);
    if (r){
      const x=r[2] ? decodeURIComponent(r[2]) : null; S.tab=r[1]; S.modal=null;
      if (r[1]==="batailles") S.battleId = x && /^\d+$/.test(x) ? +x : null;
      else if ((r[1]==="compos" || r[1]==="lcompos") && x) S.compo=x;
      else if (r[1]==="builds" || r[1]==="lbuilds") S.bposte=x;
      else if (r[1]==="bilan" && x) S.week=x;
      else if (r[1]==="build" && x && /^\d+$/.test(x)){ S.tab="builds"; S.modal={type:"buildbig", id:+x}; }
      // lien commun à tous : #/mapage/reviews ouvre la page de celui qui clique, sur cet onglet
      else if (r[1]==="mapage") S.myTab = myTabOf(x);
    }
  }
  S.ppDirty=false; LAST_PAGE=pageKey();
}
// Page en cours, pour l'adresse : changer de page ajoute une entrée à l'historique (retour arrière), un simple choix la remplace
let LAST_PAGE=null;
const pageKey = () => S.pp ? "joueur:"+S.pp.name : S.tab;
function routeOf(){
  const x = S.tab==="batailles" ? S.battleId : S.tab==="compos" || S.tab==="lcompos" ? S.compo : S.tab==="builds" || S.tab==="lbuilds" ? S.bposte : S.tab==="bilan" ? S.week : null;
  return "#/"+S.tab+(x!=null && x!=="" ? "/"+encodeURIComponent(x) : "");
}
function syncHash(){
  if (S.pp) return;                     // la page joueur gère déjà son adresse (openPlayer, ppSetTab)
  const h=routeOf(), k=pageKey();
  if (h!==location.hash){ if (LAST_PAGE && LAST_PAGE!==k) history.pushState(null, "", h); else history.replaceState(null, "", h); }
  LAST_PAGE=k;
}
function closePlayer(){ if (S.pp){ S.pp=null; S.drawer=null; S.ppDirty=false; } }
window.addEventListener("hashchange", ()=>{ readHash(); if (S.view==="app") render(); });
function ppSetTab(tab){ S.pp.tab=tab; S.ppDirty=false; history.replaceState(null, "", playerHash(S.pp.name, tab)); render(); }

/* ---------- postes du joueur : fiche, joués, reviewés, VOD ---------- */
function ppPostes(n){
  const seen=new Map();
  const add=(p, main)=>{ if (!p) return null; const b=basePoste(p), k=b.toLowerCase(); const e=seen.get(k)||{poste:b, played:0, main:false}; if (main) e.main=true; seen.set(k,e); return e; };
  for (const p of (meta(n).positions||[])) add(p.spec, true);
  for (const e of playedOf(n).list) if (e.poste){ const x=add(e.poste, false); if (x) x.played+=e.count; }
  for (const r of reviewsOf(n)) add(r.poste, true);
  for (const v of vodsOf(n)) add(v.poste, true);
  const decl=(meta(n).positions||[]).map(p=>basePoste(p.spec||"").toLowerCase());
  const rank=p=>{ const i=decl.indexOf(p.toLowerCase()); return i<0 ? 99 : i; };
  return [...seen.values()].sort((a,b)=>rank(a.poste)-rank(b.poste) || b.played-a.played || a.poste.localeCompare(b.poste));
}
const forPoste = (list, poste) => list.filter(x=>x.poste && samePoste(x.poste, poste));
function ppTabs(n){
  // Résumé = carte d'identité du joueur ; le détail est dans chaque onglet
  const T=[["ov","Résumé"], ["rev","Reviews"]];
  T.push(["spe","Panneau du destin"]);
  // le staff retrouve fiche, suivi, présences et sanctions dans Administratif ; les autres gardent un onglet Présences
  if (isStaff()) T.push(["fiche","Administratif"]);
  else T.push(["pres", can("bilan_view")||isSelfView(n) ? "Présences & sanctions" : "Présences"]);
  for (const p of ppPostes(n)) if (p.main || S.pp?.tab==="p:"+p.poste) T.push(["p:"+p.poste, p.poste]);
  return T;
}
// Moyenne des dernières notes de chaque critère pour un poste
function critSummary(n, poste){
  const revs=forPoste(reviewsOf(n), poste).filter(r=>r.scores && Object.keys(r.scores).length).sort((x,y)=>x.reviewed_at.localeCompare(y.reviewed_at)||x.id-y.id);   // du plus ancien au plus récent
  const crits=criteriaFor(poste);
  return crits.map(c=>{
    const byDay=new Map(); for (const r of revs){ const v=r.scores[c.name]; if (v==null) continue; (byDay.get(r.reviewed_at) || byDay.set(r.reviewed_at,[]).get(r.reviewed_at)).push(+v); }
    const vals=[...byDay.entries()].map(([d,xs])=>({d, v:Math.round(xs.reduce((a,b)=>a+b,0)/xs.length*10)/10, n:xs.length}));
    return {name:c.name, vals, last:vals.at(-1)?.v ?? null, prev:vals.at(-2)?.v ?? null};
  });
}
function critTable(n, poste){
  const sum=critSummary(n, poste), dates=[...new Set(sum.flatMap(s=>s.vals.map(v=>v.d)))].sort().slice(-6);
  if (!dates.length) return `<p class="hint">Pas encore de review notée sur ce poste.</p>`;
  return `<div class="scroll"><table class="ptable crit-t"><thead><tr><th>Critère</th>${dates.map(d=>`<th class="c">${esc(fmtD(d))}</th>`).join("")}<th class="c">Évolution</th></tr></thead><tbody>${sum.map(s=>{
      const byD=new Map(s.vals.map(v=>[v.d,v.v])); const tr = s.last!=null && s.prev!=null ? (s.last>s.prev?'<span class="ok-t">▲</span>':s.last<s.prev?'<span class="warn-t">▼</span>':'<span class="hint">=</span>') : '<span class="hint">–</span>';
      return `<tr><td>${esc(s.name)}</td>${dates.map(d=>{ const v=byD.get(d); return `<td class="c">${v!=null?`<span class="score ${scoreTone(v)}"><b>${v}</b></span>`:'<span class="hint">·</span>'}</td>`; }).join("")}<td class="c">${tr}</td></tr>`; }).join("")}</tbody></table></div>`;
}
function vodCard(v, withPlayer){
  const st={pending:['warn','en attente de review'], reviewed:['ok','reviewée'], closed:['','classée']}[v.status]||['',''];
  const rev = v.status==="reviewed" ? S.reviews.find(r=>r.id===v.review_id || r.vod_id===v.id) : null;
  const canEdit = can("reviews_write") || (v.created_by===S.user?.id && v.status==="pending");
  const vb = v.build_id!=null ? buildById(v.build_id) : null;
  return `<li class="vod">
    <div class="rev-h">${withPlayer?`<button type="button" class="name small" data-open="${esc(v.player)}">${esc(v.player)}</button> · `:""}${vb?.label?`<span class="pc-build pc-btitle" title="Build · arme : ${esc(v.poste||"")}">🛠 ${esc(vb.label)}</span>`:`<b>${esc(v.poste||"poste non précisé")}</b>`} · <span class="num">${esc(fmtD(v.recorded_on))}</span>
      <a href="${esc(v.url)}" target="_blank" rel="noopener" class="tag">VOD ↗</a>${v.status!=="pending"?`<span class="tag ${st[0]}">${st[1]}</span>`:claimLive(v)?`<span class="tag">pris par ${esc(v.claimed_name||"un reviewer")}</span>`:""}
      ${v.author?`<span class="hint">par ${esc(v.author)}</span>`:""}
      <span class="tb-end">${can("reviews_write")&&v.status==="pending"?`<button type="button" class="mini" data-revvod="${v.id}">Reviewer</button>`:""}
      ${moreMenu([...(can("reviews_write")&&v.status==="pending"?[`<button type="button" data-vodclose="${v.id}">Classer sans review</button>`]:[]), ...(canEdit?[`<button type="button" class="danger-link" data-voddel="${v.id}">Supprimer</button>`]:[])])}</span></div>
    ${v.question?`<p class="rev-p">« ${esc(v.question)} »</p>`:""}
    ${rev?`<p class="hint">Reviewée le ${esc(fmtD(rev.reviewed_at))} par ${esc(reviewAuthor(rev))} : voir la review du poste.</p>`:""}
  </li>`;
}
const canAddVod = n => can("reviews_write") || isSelfView(n) || (n===S.me?.player && hasMyPage());

/* ---------- suivi : journal daté du staff sur le joueur ---------- */
// Fil des notes du staff (datées et signées), sous le formulaire de la fiche
function followupBlock(n){
  const list=(S.pnotes||[]).filter(x=>x.player===n);
  return `${list.length?`<ul class="timeline notes">${list.map(x=>`<li><div class="note-body">${esc(x.body).replace(/\n/g,"<br>")}</div><div class="byline">${esc(fmtDT(x.created_at))}${x.created_by?` · ${esc(shortBy(x.created_by))}`:""}${x.created_by===S.user?.id||isOwner()?` · <button type="button" class="linkbtn danger-link" data-pndel="${x.id}">supprimer</button>`:""}</div></li>`).join("")}</ul>`:'<p class="hint">Aucune note de suivi pour l\'instant.</p>'}`;
}
async function noteSubmit(f){
  const n=f.dataset.name, body=document.getElementById("pnBody").value.trim(); if (!body) return;
  const {error}=await sb.from("player_notes").insert({player:n, body}); if (error){ toast(error.message); return; }
  S.ppDirty=false; await loadPlayerNotes(); render(); toast("Note de suivi ajoutée.","ok");
}

/* ---------- rendu de la page ---------- */
function renderPlayerPage(){
  const n=S.pp.name, self=isSelfView(n), T=ppTabs(n);
  if (!T.some(t=>t[0]===S.pp.tab)) S.pp.tab="ov";
  const tab=S.pp.tab, posts=(meta(n).positions||[]);
  const lv=posts.filter(p=>p.spec).map(p=>`<span class="pchip" style="--c:${PCAT[posteOf(p.spec)?.category||"autre"].color}">${esc(p.spec)}${p.level?` ${levelBadge(p.level)}`:""}</span>`).join("");
  let h=`<div class="pp">
    <div class="pphead">
      ${self?"":`<button type="button" class="btn" data-ppback="1">← Joueurs</button>`}
      <div class="pptitle"><h2>${esc(n)} ${followMarks(n)}</h2>${self?'<span class="tag ok">Ma page</span>':""}
        <div class="chips">${(self?(meta(n).roles||[]):rolesOf(n)).filter(r=>!/^membres$/i.test(r)).map(r=>roleChip(r)).join("")}${self?"":` ${stateTag(n)}`}</div>
        ${lv?`<div class="chips">${lv}</div>`:""}</div>
      ${self||!isStaff()?"":`<div id="dActions">${drawerActions(n)}</div>`}
    </div>
    ${(()=>{ const btn=([k,l,on])=>{ const pend=k.startsWith("p:")?forPoste(vodsOf(n),k.slice(2)).filter(v=>v.status==="pending").length:0; return `<button type="button" role="tab" data-pptab="${esc(k)}" aria-selected="${tab===k || !!on}">${esc(l)}${pend?` <span class="vodpend" title="${pend} VOD en attente de review">🎬 ${pend}</span>`:""}</button>`; };
      const main=T.filter(t=>!t[0].startsWith("p:")), postes=T.filter(t=>t[0].startsWith("p:"));
      const inRev = tab==="rev" || tab.startsWith("p:");
      return `<nav class="pptabs" role="tablist" aria-label="Page de ${esc(n)}">${main.map(t=>btn(t[0]==="rev" && tab.startsWith("p:") ? [t[0], t[1], true] : t)).join("")}</nav>${postes.length && inRev?`<nav class="pptabs postes" role="tablist" aria-label="Postes de ${esc(n)}"><span class="hint">Postes</span>${postes.map(btn).join("")}</nav>`:""}`; })()}
    <div id="ppBody">${ppBody(n, tab, self)}</div>
  </div>`;
  return h;
}
function ppBody(n, tab, self){
  if (tab==="ov") return ppIdentity(n, self);
  if (tab==="rev") return ppOverview(n, self);
  if (tab.startsWith("p:")) return ppPoste(n, tab.slice(2), self);
  if (tab==="spe"){
    // spé du joueur : il la renseigne sur sa propre page, le staff sur toutes les fiches
    const mine = n===S.me?.player && hasMyPage();
    return `<section class="card"><div class="bhead"><h3>Panneau du destin</h3><span class="inline">${mine || can("players_edit") ? `<button type="button" class="primary" data-specedit="">＋ Ajouter une spé</button>` : ""}</span></div><div id="dSpecs">${drawerSpecs(n)}</div></section>`;
  }
  if (tab==="pres") return `${can("bilan_view")||self?`<section class="card"><h3>Avertissements et amendes</h3><div id="dDec">${drawerSanctions(n)}</div></section>`:""}
      <section class="card"><h3>Présences</h3><div id="dHist">${drawerHist(n)}</div></section>`;
  if (tab==="fiche"){
    if (!isStaff()) return "";
    const SUB=[["fiche","Fiche"],["recrut","Recrutement"],["pres","Présences & sanctions"]], sub=SUB.some(x=>x[0]===S.pp.sub)?S.pp.sub:"fiche";
    const nav=`<nav class="pptabs adm" role="tablist">${SUB.map(([k,l])=>`<button type="button" role="tab" data-ppsub="${k}" aria-selected="${sub===k}">${l}</button>`).join("")}</nav>`;
    if (sub==="recrut") return nav+`<section class="card">${recruitHtml(n)}</section>`;
    if (sub==="pres") return nav+`<section class="card"><h3>Avertissements et amendes</h3><div id="dDec">${drawerSanctions(n)}</div></section>
      <section class="card"><h3>Présences</h3><div id="dHist">${drawerHist(n)}</div></section>`;
    return nav+`<section class="card">${sheetFormHtml(n)}</section>
      <section class="card"><h3>Notes du staff</h3>
        <form class="noteadd" id="noteForm" data-name="${esc(n)}"><textarea id="pnBody" maxlength="2000" rows="2" placeholder="Ajouter une note (datée et signée) : recrutement, comportement, ce qui a été dit…"></textarea><button type="submit" class="primary">Ajouter</button></form>
        ${followupBlock(n)}</section>
      <details class="card fold"><summary><h3>Journal de guilde</h3><span class="hint">afficher</span></summary><div id="dEvents">${drawerEvents(n)}</div></details>`;
  }
  return "";
}
function ppOverview(n, self){
  const all=ppPostes(n), posts=all.filter(p=>p.main), others=all.filter(p=>!p.main && p.played);
  const cards=posts.map(p=>{
    const revs=forPoste(reviewsOf(n), p.poste), last=revs.slice().sort((x,y)=>y.reviewed_at.localeCompare(x.reviewed_at))[0], pend=forPoste(vodsOf(n), p.poste).filter(v=>v.status==="pending").length;
    const sum=critSummary(n, p.poste).filter(s=>s.last!=null), avg=sum.length ? sum.reduce((a,s)=>a+s.last,0)/sum.length : null;
    const lvl=playerPoste(n, p.poste)?.level, cmp=bestCompare(n, p.poste);
    return `<button type="button" class="ppcard" data-pptab="p:${esc(p.poste)}" style="--c:${PCAT[posteOf(p.poste)?.category||"autre"].color}">
      <span class="ppcard-h"><b>${esc(p.poste)}</b>${lvl?levelBadge(lvl):'<span class="hint">sans niveau</span>'}</span>
      <span class="hint">${p.played?`${p.played} combat${p.played>1?"s":""} (${PLAY_WEEKS} sem.)`:"pas joué récemment"} · ${revs.length} review${revs.length>1?"s":""}${last?`, dernière le ${esc(fmtD(last.reviewed_at))}`:""}</span>
      <span class="ppcard-f">${avg!=null?`<span class="score ${scoreTone(avg)}">moyenne <b>${avg.toFixed(1).replace(".",",")}</b>/5</span>`:""}${cmp&&!cmp.none&&cmp.score!=null?`<span class="cscore ${cmpTone(cmp.score)}" title="Conformité du stuff au build">stuff ${Math.round(cmp.score*100)} %</span>`:""}${pend?`<span class="tag warn">${pend} VOD en attente</span>`:""}</span>
    </button>`; }).join("");
  const pending=vodsOf(n).filter(v=>v.status==="pending");
  return `    ${canAddVod(n)?`<div class="toolbar"><button type="button" class="primary" data-vodnew="${esc(n)}">Poster une VOD</button>${can("reviews_write")?`<button type="button" class="btn" data-revnew="${esc(n)}">Nouvelle review</button>`:""}</div>`:""}
    <section class="card"><h3>Postes</h3>${cards?`<div class="ppcards">${cards}</div>`:`<p class="hint">Aucun poste pour l'instant.</p>`}
      ${others.length?`<p class="also"><span class="hint">Joue aussi</span> ${others.slice(0,8).map(p=>`<button type="button" class="pill" data-pptab="p:${esc(p.poste)}">${esc(p.poste)} <span class="n">${p.played}</span></button>`).join("")}${others.length>8?`<span class="hint">+${others.length-8}</span>`:""}</p>`:""}</section>
    ${pending.length?`<section class="card"><h3>VOD en attente de review</h3>${revAllBtns(pending)}<ul class="vods">${pending.map(v=>vodCard(v,false)).join("")}</ul></section>`:""}
`;
}
/* ---------- Résumé : la carte d'identité du joueur ---------- */
function ppIdentity(n, self){
  const m=meta(n), bg=isBeginner(n) ? beginnerGoals(n) : null, staffView=isStaff() || can("bilan_view");
  const presTab = isStaff() ? "fiche" : "pres", go=(tab, sub)=>`data-pptab="${tab}"${sub?` data-ppsubgo="${sub}"`:""}`;
  // présences : 4 dernières semaines (présences / seuil)
  const ids=weekIds().slice(-4), weeks=ids.map(id=>{ const w=S.weeks.get(id), att=w.players[n]?.att||0, thr=thresholdFor(m,w), member=inWeek(n,w), d=decisionOf(id,n)?.d;
    return {id, w, att, thr, member, d, cls: !member && !att ? "na" : isExempt(m,w) ? "ex" : att>=thr ? "ok" : d==="justifie"||d==="excuse" ? "ex" : weekDone(w) ? "ko" : "live"}; });
  const active=strikes(n), fines=finesOf(n), unpaid=fines.filter(f=>!f.paid), allW=warningsOf(n), lastW=allW.slice().sort((x,y)=>y.happened_on.localeCompare(x.happened_on))[0];
  const posts=(m.positions||[]).filter(p=>p.spec), revs=reviewsOf(n), lastR=revs.slice().sort((x,y)=>y.reviewed_at.localeCompare(x.reviewed_at))[0];
  const arr=arrivalOf(n), st=statusTag(m, S.weeks.get(weekIds().at(-1)));
  const tile=(title, body, attrs)=>`<button type="button" class="idtile" ${attrs}><span class="idt-h">${title}</span>${body}</button>`;
  const tiles=[
    staffView || self ? tile("Présences", `<span class="idweeks">${weeks.map(x=>`<span class="idw ${x.cls}" title="${esc(fmtD(x.w.start))} : ${x.att} / ${x.thr}${weekDone(x.w)?"":" · semaine en cours"}${x.d?` · ${esc(DEC[x.d]?.label||x.d)}`:""}"><b>${x.member||x.att?x.att:"–"}</b><small>${esc(fmtD(x.w.start))}</small></span>`).join("")}</span>
      <span class="hint">seuil ${weeks.at(-1)?.thr ?? "–"} / semaine</span>`, go(presTab, "pres")) : "",
    staffView || self ? tile("Avertissements", `<span class="idbig num">${active.length}<small>/3</small></span><span class="sanc-dots">${[0,1,2].map(i=>`<i class="${i<active.length?"on":""}"></i>`).join("")}</span>
      <span class="hint">${allW.length} au total${lastW?` · dernier le ${esc(fmtD(lastW.happened_on))}`:""}${unpaid.length?` · <b class="warn-t">${unpaid.length} amende${unpaid.length>1?"s":""} à payer</b>`:fines.length?` · ${fines.length} amende${fines.length>1?"s":""}`:""}</span>`, go(presTab, "pres")) : "",
    tile("Statut", `<span class="idline">${stateTag(n)||'<span class="tag ok">Membre</span>'} ${st}</span>
      <span class="hint">${arr?`Arrivé le ${esc(fmtD(arr.date))} <span title="source">(${esc(arr.src)})</span>`:"Membre depuis avant le suivi"}${m.trial_until?` · essai jusqu'au ${esc(fmtD(m.trial_until))}`:""}</span>`, isStaff()?go("fiche","fiche"):""),
    tile("Postes et reviews", posts.length?`<span class="chips">${posts.map(p=>`<span class="pchip" style="--c:${PCAT[posteOf(p.spec)?.category||"autre"].color}">${esc(p.spec)}${p.level?` ${levelBadge(p.level)}`:""}</span>`).join("")}</span>`:`<span class="hint">Aucun poste sur sa fiche.</span>`
      +`<span class="hint">${revs.length} review${revs.length>1?"s":""}${lastR?` · dernière le ${esc(fmtD(lastR.reviewed_at))}`:""}${vodsOf(n).filter(v=>v.status==="pending").length?` · ${vodsOf(n).filter(v=>v.status==="pending").length} VOD en attente`:""}</span>`, go("rev")),
  ].filter(Boolean);
  return `${bg?`<section class="card beginner"><h3>🌱 Débutant</h3>
      <p class="hint">Les smalls s'ouvrent à la fin du statut débutant${meta(n).follow_ref?`, avec ton parrain <b>${esc(meta(n).follow_ref)}</b>`:""}. Objectifs :</p>
      <ul class="goals">${bg.goals.map(g=>`<li class="${g.ok?"ok":""}">${g.ok?"✓":"○"} ${esc(g.label)} <span class="hint">${esc(g.detail)}</span></li>`).join("")}</ul>
      ${bg.ready?'<p class="msg">Objectifs atteints : le staff va valider ta sortie du statut débutant.</p>':""}</section>`:""}
    <div class="idgrid">${tiles.join("")}</div>
    <section class="card"><div class="bhead"><h3>Joué et perfs</h3>${periodSelect()}</div><div id="dPlayed">${drawerPlayed(n)}</div><div id="dPerfs">${drawerPerfs(n)}</div></section>`;
}
function ppPoste(n, poste, self){
  const lvl=playerPoste(n, poste)?.level, revs=forPoste(reviewsOf(n), poste), vods=forPoste(vodsOf(n), poste);
  const builds=buildsFor(poste), cmp=bestCompare(n, poste), pills=specPillsFor(n, poste);
  const perfRows=perfFlagsOf(n).filter(x=>[...x.weapons.keys()].some(w=>S.wmap?.get(w) && samePoste(S.wmap.get(w), poste)));
  return `<div class="toolbar">${canAddVod(n)?`<button type="button" class="primary" data-vodnew="${esc(n)}" data-vodposte="${esc(poste)}">Poster une VOD</button>`:""}${can("reviews_write")?`<button type="button" class="btn" data-revnew="${esc(n)}" data-revposte="${esc(poste)}">Nouvelle review</button>`:""}</div>
    <section class="card"><h3>${esc(poste)}</h3>
      <div class="ppmeta"><span><span class="hint">Niveau</span> ${lvl?levelBadge(lvl):'<span class="hint">pas encore évalué</span>'}</span>
        ${pills?`<span><span class="hint">Spé</span> ${pills}</span>`:""}
        <span><span class="hint">Builds</span> ${builds.length?`<button type="button" class="btn small-btn" data-bview="${esc(poste)}">Voir ${builds.length>1?`les ${builds.length} builds`:"le build"}</button>`:'<span class="hint">aucun</span>'}</span></div>
    </section>
    <section class="card"><h3>Évaluation</h3>${critTable(n, poste)}</section>
    <section class="card"><h3>Reviews (${revs.length})</h3>${revs.length?`<ul class="revs">${revs.map(r=>reviewCard(r,false)).join("")}</ul>`:'<p class="hint">Aucune review sur ce poste.</p>'}</section>
    <section class="card"><h3>VOD (${vods.length})</h3>${vods.length?`<ul class="vods">${vods.map(v=>vodCard(v,false)).join("")}</ul>`:`<p class="hint">Aucune VOD sur ce poste.${canAddVod(n)?" Poste la première avec le bouton ci-dessus.":""}</p>`}</section>
    <section class="card"><h3>Stuff porté (${PLAY_WEEKS} sem.)</h3>${cmp?compareView(cmp):'<p class="hint">Pas de build défini pour ce poste.</p>'}</section>
    ${perfRows.length?`<section class="card"><h3>Perfs avec les armes de ce poste</h3>${perfMiniTable(n, perfRows)}</section>`:""}`;
}

/* ---------- VOD : fenêtre d'ajout et actions ---------- */
// postes des compos actives, nommés comme partout (« HM · Masse lourde ») : en tête de liste des VOD
function compoRoleOptions(){
  const by=new Map();
  for (const c of usableCompos())
    for (const o of cpOptions(c)){ const k=o.poste.toLowerCase(), e=by.get(k)||{poste:o.poste, names:[]}; for (const nm of o.label.split(" · ").slice(0,-1).join(" · ").split(" / ").filter(Boolean)) if (!e.names.includes(nm)) e.names.push(nm); by.set(k, e); }
  return [...by.values()].map(e=>({poste:e.poste, label:e.names.length ? `${e.names.join(" / ")} · ${e.poste}` : e.poste})).sort((x,y)=>x.label.localeCompare(y.label));
}
// texte tapé -> poste (libellé de compo, nom du build, ou arme en français / anglais)
function vodPosteOf(t){
  const q=fold(t); if (!q) return null;
  const o=compoRoleOptions().find(x=>fold(x.label)===q || fold(x.label).split(" · ")[0].split(" / ").includes(q));
  return o ? o.poste : posteOf(t)?.name || null;
}
/* VOD : date du combat, puis la place jouée (build d'une compo, ou arme seule) */
const localDay = iso => { const d=new Date(iso); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
// places proposées : [{key, poste, b (build|null), compo, compoId, where, mine}] — une carte par build (ou arme) distinct
function vodPlaces(M){
  const out=new Map(), add=(poste, b, compo, compoId, where, mine)=>{
    const k=(compoId||"")+"|"+(b ? "b"+b.id : "p"+basePoste(poste).toLowerCase()), e=out.get(k);
    if (e){ if (where && !e.wh.includes(where)) e.wh.push(where); e.mine ||= mine; return; }
    out.set(k, {key:k, poste:basePoste(poste), b, compo, compoId, wh:where?[where]:[], mine});
  };
  // builds des compos actives + armes, filtrés par la recherche ; sans recherche, les postes du joueur
  const q=fold(M.q||""), mineP=new Set(ppPostes(M.player).map(p=>p.poste.toLowerCase()));
  for (const c of usableCompos()) for (const p of c.parties||[]) for (const s of (p.slots||[]).flatMap(slotVars)) if (s.poste) add(s.poste, slotBuild(s, c.id), c.name, c.id, "", false);
  for (const p of S.postes||[]) add(p.name, null, "", "", "", false);
  const hit=o=>q ? [o.b?.label, o.poste, posteOf(o.poste)?.en, o.compo].some(x=>fold(x).includes(q)) : mineP.has(o.poste.toLowerCase());
  return [...out.values()].filter(hit).sort((x,y)=>(!!y.b-!!x.b) || x.poste.localeCompare(y.poste)).slice(0, 24);
}
function vodPlaceCard(o, sel){
  const sub=o.compo ? `Compo « ${o.compo} »` : "Arme seule, sans build";
  return `<button type="button" class="vdplace${sel?" on":""}" aria-pressed="${sel}" data-vodpick="1" data-k="${esc(o.key)}" style="--c:${PCAT[posteOf(o.poste)?.category||"autre"].color}">
    ${posteIcon(o.poste, 40)}<span class="vdp-t">${o.b?.label?`<span class="pc-build pc-btitle">🛠 ${esc(o.b.label)}</span>`:""}<b>${esc(o.poste)}</b><span class="hint">${esc(sub)}</span></span>${o.mine?'<span class="tag ok">ta place</span>':""}</button>`;
}
function vodPlacesHtml(){
  const M=S.modal, list=vodPlaces(M);
  if (!list.some(o=>o.key===M.pick)) M.pick=(list.length===1?list[0]:null)?.key||null;
  const head=`<input id="vdQ2" type="search" placeholder="Cherche un build, une arme ou une compo…" value="${esc(M.q||"")}">`;
  return `${head}<div class="vdplaces" id="vdList">${list.map(o=>vodPlaceCard(o, o.key===M.pick)).join("") || `<p class="hint">${M.q?"Rien ne correspond.":"Tape le nom du build ou de l'arme."}</p>`}</div>`;
}
function vodBody(){
  const M=S.modal, n=M.player;
  if (M.poste && M.q===undefined) M.q=M.poste;
  return `<h2>Poster une VOD · ${esc(n)}</h2>
    <form class="form" id="vodForm">
      <label>Lien de la VOD<input id="vdUrl" type="url" required placeholder="https://youtube.com/…, twitch, medal…"></label>
      <label>Date du combat<input type="date" id="vdDate" value="${today()}"></label>
      <div class="vdpick"><span class="vdlab">Ta place</span><div id="vdPlaces">${vodPlacesHtml()}</div></div>
      <label>Question pour le reviewer (optionnelle)<textarea id="vdQ" maxlength="500" placeholder="Ex. mon timing de E est-il bon ? je meurs trop sur le 2e engage…"></textarea></label>
      <div class="inline"><button type="submit" class="primary">Envoyer</button><button type="button" class="btn" data-close="1">Annuler</button></div>
    </form>`;
}
const vodRefresh = () => { const el=document.getElementById("vdPlaces"); if (el) el.innerHTML=vodPlacesHtml(); };
function vodPick(k){ S.modal.pick=k; document.querySelectorAll("#vdList .vdplace").forEach(b=>{ const on=b.dataset.k===k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); }
function vodSearch(q){ S.modal.q=q; S.modal.pick=null; const el=document.getElementById("vdList"); if (el){ const t=document.createElement("div"); t.innerHTML=vodPlacesHtml(); el.replaceWith(t.querySelector("#vdList")); } }
async function vodSubmit(){
  const M=S.modal, v=id=>document.getElementById(id)?.value.trim()||"";
  const url=v("vdUrl"); if (!/^https?:\/\//i.test(url)){ toast("Le lien doit commencer par https://"); return; }
  const o=vodPlaces(M).find(x=>x.key===M.pick); if (!o){ toast("Choisis ta place (le build ou l'arme joué)."); return; }
  const row={player:M.player, poste:o.poste, url, recorded_on:v("vdDate")||today(), question:v("vdQ"), compo_id:o.compoId||null, build_id:o.b?.id??null};
  const {error}=await sb.from("vods").insert(row);
  if (error){ toast("VOD non envoyée : "+error.message); return; }
  await loadVods(); clearModalDraft(); S.modal=null; render(); toast(isSelfView(M.player)?"VOD envoyée aux reviewers.":"VOD ajoutée.","ok");
}
// « Reviewer les N VOD » : une review pour toutes les VOD en attente d'un même poste
const revAllBtns = pending => { if (!can("reviews_write")) return ""; const th=vodThreads(pending).filter(t=>t.vods.length>1);
  return th.length ? `<div class="toolbar">${th.map(t=>`<button type="button" class="btn" data-revall="${esc(t.key)}">Reviewer les ${t.vods.length} VOD${th.length>1?` · ${esc(t.poste||"poste non précisé")}`:""}</button>`).join("")}</div>` : ""; };
async function ppClick(t, ds){
  if (ds.pptab){ if (ds.ppsubgo) S.pp.sub=ds.ppsubgo; ppSetTab(ds.pptab); return true; }
  if (ds.ppback){ closePlayer(); S.tab="joueurs"; render(); return true; }
  if (ds.vodnew){ S.modal={type:"vod", player:ds.vodnew, poste:ds.vodposte||""}; render(); return true; }
  if (ds.revvod){ const v=(S.vods||[]).find(x=>x.id===+ds.revvod); if (v){ const t=threadOf(v.player.toLowerCase()+"|"+(posteOf(v.poste||"")?.name||basePoste(v.poste||"")).toLowerCase()); S.modal={type:"review", player:v.player, poste:v.poste||"", vod:v.id, thread:t?t.vods.map(x=>x.id):[v.id], pick:[v.id]}; render(); } return true; }
  // tout un fil (même poste) en une review, depuis la fiche du joueur
  if (ds.revall){ const t=threadOf(ds.revall); if (t){ S.modal={type:"review", player:t.player, poste:t.poste, vod:t.vods[0].id, thread:t.vods.map(x=>x.id), pick:t.vods.map(x=>x.id)}; render(); } return true; }
  if (ds.vodclose){ const {error}=await sb.from("vods").update({status:"closed"}).eq("id", +ds.vodclose); if (error){ toast(error.message); return true; } await loadVods(); render(); return true; }
  if (ds.voddel){ if (ds.confirm!=="1"){ ds.confirm="1"; t.textContent="Confirmer"; return true; } const {error}=await sb.from("vods").delete().eq("id", +ds.voddel); if (error){ toast(error.message); return true; } await loadVods(); render(); toast("VOD supprimée.","ok"); return true; }
  return false;
}

/* ---------- critères de review (Admin > Postes) ---------- */
function renderCriteriaAdmin(){
  const edit=can("postes_edit")||can("accounts_manage");
  return `<div class="card"><h3>Critères de review</h3><p class="hint">Notés de 1 à 5 à chaque review, selon la catégorie du poste reviewé.${edit?"":" Lecture seule."}</p>
    <div class="critadmin">${PCAT_ORDER.map(c=>{ const list=(S.criteria||[]).filter(x=>x.category===c); return `<div class="critcat"><span class="pchip" style="--c:${PCAT[c].color}">${esc(PCAT[c].label)}</span>
      <div class="chips">${list.map(x=>`<span class="rchip" style="--c:${PCAT[c].color}">${esc(x.name)}${edit?` <button type="button" class="rx" data-critdel="${esc(c)}|${esc(x.name)}" aria-label="Retirer ${esc(x.name)}">✕</button>`:""}</span>`).join("")}
      ${edit?`<form class="inline critadd" data-critcat="${esc(c)}"><input placeholder="Nouveau critère" maxlength="40" aria-label="Nouveau critère ${esc(PCAT[c].label)}"><button type="submit" class="mini">Ajouter</button></form>`:""}</div></div>`; }).join("")}</div></div>`;
}
async function criteriaClick(t, ds){
  if (!ds.critdel) return false;
  const [c,name]=ds.critdel.split("|");
  const {error}=await sb.from("review_criteria").delete().eq("category",c).eq("name",name);
  if (error){ toast(error.message); return true; }
  await loadCriteria(); render(); return true;
}
async function criteriaAdd(f){
  const c=f.dataset.critcat, name=f.querySelector("input").value.trim(); if (!name) return;
  const pos=(S.criteria||[]).filter(x=>x.category===c).length+1;
  const {error}=await sb.from("review_criteria").insert({category:c, name, position:pos});
  if (error){ toast(error.message); return; }
  await loadCriteria(); render();
}

// Fenêtre VOD : écouteurs délégués (la CSP interdit les onclick/oninput/onchange dans le HTML)
document.addEventListener("click", e=>{ const b=e.target.closest?.("[data-vodpick]"); if (b) vodPick(b.dataset.k); });
document.addEventListener("input", e=>{ if (e.target.id==="vdQ2") vodSearch(e.target.value); });
