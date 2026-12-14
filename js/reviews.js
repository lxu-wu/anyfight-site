// ANY FIGHT — Reviews : files des reviewers (débutants / trials / membres), reviews notées par critère, note privée
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ reviews (journal de progression) ============ */
const isStaff = () => can("players_edit");
const isReviewerOnly = () => can("players_view") && !can("players_edit");   // fiches en lecture, niveaux et reviews
const reviewsOf = n => S.reviews.filter(r=>r.player===n);
function lastReview(n, poste){ return S.reviews.find(r=>r.player===n && (!poste || samePoste(poste, r.poste||""))) || null; }
const daysSince = iso => Math.floor((Date.now()-Date.parse(iso+"T12:00:00Z"))/864e5);
// Critères notés du poste (selon sa catégorie)
const criteriaFor = poste => (S.criteria||[]).filter(c=>c.category===(posteOf(poste||"")?.category||"autre"));
const reviewAuthor = r => r.author || shortBy(r.created_by);
const scoreTone = v => v>=4 ? "ok" : v>=3 ? "mid" : "low";

// Trois populations : Débutants (rôle « Débutant », prioritaires), Membres Trials (les nouveaux), Membres.
// Un débutant encore en essai est rangé avec les débutants (le plus prioritaire l'emporte).
const isTrialPlayer = n => isTrialRole(n);
const REV_SEGS = [["debutants","🌱 Débutants"],["trials","Membres Trials"],["membres","Membres"]];
const segOf = n => isBeginner(n) ? "debutants" : isTrialPlayer(n) ? "trials" : "membres";
// par défaut : la première population qui a des VOD en attente, dans l'ordre de priorité
function revSeg(){
  if (REV_SEGS.some(x=>x[0]===S.revSeg)) return S.revSeg;
  const pend=(S.vods||[]).filter(v=>v.status==="pending");
  return (REV_SEGS.find(([k])=>pend.some(v=>segOf(v.player)===k))||["membres"])[0];
}
const inSegment = n => segOf(n)===revSeg();

// File de priorité des membres : postes de leur fiche présents dans les compos, jamais reviewés d'abord, puis review la plus ancienne
function reviewQueue(){
  const map=new Map();
  const members=allNames().filter(n=>isMemberState(memberState(n)));
  for (const c of S.compos) for (const p of c.parties) for (const s of p.slots.flatMap(slotVars)){
    if (!s.poste) continue;
    for (const n of members){
      if (!playerPoste(n,s.poste)) continue;
      const k=n.toLowerCase()+"|"+basePoste(s.poste).toLowerCase();
      const e=map.get(k) || {player:n, poste:s.poste, compos:new Set()};
      e.compos.add(c.name); map.set(k,e);
    }
  }
  const out=[...map.values()].map(e=>{ const r=lastReview(e.player,e.poste); return {...e, last:r?.reviewed_at||null, level:playerPoste(e.player,e.poste)?.level||null}; });
  return out.sort((a,b)=>(a.last?1:0)-(b.last?1:0) || (a.last||"").localeCompare(b.last||"") || (LEVEL_RANK[b.level]??3)-(LEVEL_RANK[a.level]??3) || a.player.localeCompare(b.player));
}
// Joueurs d'une population (débutants ou trials) : VOD postées / reviewées, jamais reviewés d'abord, puis la review la plus ancienne
function segQueue(seg){
  return allNames().filter(n=>segOf(n)===seg && GUILD_STATES.includes(memberState(n))).map(n=>{
    const r=lastReview(n), m=meta(n), main=(m.positions||[])[0]?.spec || playedOf(n).list.find(e=>e.poste)?.poste || "", vs=vodsOf(n);
    return {player:n, poste:main, last:r?.reviewed_at||null, n:reviewsOf(n).length,
      posted:vs.length, reviewed:vs.filter(v=>v.status==="reviewed").length, pending:vs.filter(v=>v.status==="pending").length};
  }).sort((a,b)=>(a.last?1:0)-(b.last?1:0) || (a.last||"").localeCompare(b.last||"") || b.pending-a.pending || a.player.localeCompare(b.player));
}

function scoresView(r){
  const e=Object.entries(r.scores||{}).filter(([,v])=>v!=null);
  if (!e.length) return "";
  return `<div class="scores">${e.map(([k,v])=>`<span class="score ${scoreTone(v)}" title="${esc(k)} : ${v}/5">${esc(k)} <b>${v}</b></span>`).join("")}</div>`;
}
function reviewCard(r, withPlayer){
  const lv=r.level ? `<span class="hint">niveau</span> ${levelBadge(r.level)}` : "";
  const mine = r.created_by===S.user?.id || isAdmin();
  // toutes les VOD couvertes par la review (fil, VOD cochées, liens collés par le reviewer)
  const vurls=[...new Set([...(S.vods||[]).filter(v=>v.review_id===r.id || v.id===r.vod_id).map(v=>v.url), r.vod_url].filter(Boolean))];
  const note = can("players_view") ? S.rnotes?.get(r.id) : null;
  return `<li class="rev">
    <div class="rev-h">${withPlayer?`<button type="button" class="name small" data-open="${esc(r.player)}">${esc(r.player)}</button> · `:""}<b>${esc(r.poste||"poste non précisé")}</b> · <span class="num">${esc(fmtD(r.reviewed_at))}</span> ${lv}
      <span class="hint">par ${esc(reviewAuthor(r))}</span>
      ${vurls.map((u,i)=>`<a href="${esc(u)}" target="_blank" rel="noopener" class="tag">VOD${vurls.length>1?" "+(i+1):""} ↗</a>`).join("")}
      ${mine&&can("reviews_write")?`<button type="button" class="mini" data-revedit="${r.id}">Modifier</button><button type="button" class="mini danger-link" data-revdel="${r.id}">Supprimer</button>`:""}</div>
    ${scoresView(r)}
    ${r.positives?`<p class="rev-p"><span class="ok-t">+</span> ${esc(r.positives)}</p>`:""}
    ${r.todo?`<p class="rev-p"><span class="warn-t">→</span> ${esc(r.todo)}</p>`:""}
    ${note?`<p class="rev-p privnote" title="Visible uniquement par les reviewers et le staff">🔒 ${esc(note)}</p>`:""}
  </li>`;
}

/* ---------- onglet Reviews (reviewers) ---------- */
/* ---------- file des VOD : un fil par joueur et par poste ---------- */
const CAT_EMO = { caller:"📣", tank:"🛡️", support:"✨", dps:"⚔️", heal:"💚", bm:"🐘", autre:"❔" };
const vodCat = v => posteOf(v.poste||"")?.category || "autre";
const claimLive = v => v.claimed_by && v.claimed_at && Date.now()-Date.parse(v.claimed_at) < 48*3600e3;
function vodThreads(list){
  const m=new Map();
  // poste écrit autrement (« Long Bow ») : rangé avec son arme (Arc long)
  for (const v of list){ const k=v.player.toLowerCase()+"|"+(posteOf(v.poste||"")?.name||basePoste(v.poste||"")).toLowerCase(); (m.get(k)||m.set(k,[]).get(k)).push(v); }
  return [...m.entries()].map(([key, vs])=>{ vs.sort((a,b)=>a.created_at.localeCompare(b.created_at)); const c=vs.find(claimLive);
    return {key, player:vs[0].player, poste:vs[0].poste||"", cat:vodCat(vs[0]), vods:vs, since:vs[0].created_at, claim:c ? {by:c.claimed_by, name:c.claimed_name||"un reviewer"} : null}; })
    .sort((a,b)=>a.since.localeCompare(b.since));   // celui qui attend depuis le plus longtemps en premier
}
function vodQueue(pending){
  const mine=S.me?.review_cats||[], onlyMine=mine.length && S.revMine!==false, cat=S.revCat||"";
  // poste non reconnu (« autre ») : reste visible même en « Mes rôles seulement », sinon personne ne la voit
  const base=onlyMine ? pending.filter(v=>mine.includes(vodCat(v)) || vodCat(v)==="autre") : pending;
  const hiddenMine=pending.length-base.length;
  const others=REV_SEGS.filter(([k])=>k!==revSeg()).map(([k,l])=>[k,l,(S.vods||[]).filter(v=>v.status==="pending" && segOf(v.player)===k).length]).filter(x=>x[2]);
  const per=c=>base.filter(v=>vodCat(v)===c).length;
  const th=vodThreads(cat ? base.filter(v=>vodCat(v)===cat) : base);
  let h=`<div class="card"><div class="vq-h"><h3>VOD à reviewer${pending.length?` <span class="badge">${pending.length}</span>`:""}</h3>
    ${can("reviews_write")?`<span class="vq-mine">${mine.length?`<label class="check"><input type="checkbox" data-revmine="1"${onlyMine?" checked":""}> Mes rôles seulement <span class="hint">(${mine.map(c=>CAT_EMO[c]).join(" ")})</span></label>`:""}
      <button type="button" class="linkbtn" data-revcats="1">${mine.length?"changer":"Choisir mes rôles"}</button></span>`:""}</div>`;
  if (S.revCatsEdit) h+=`<div class="vq-cats"><span class="hint">Les rôles que tu reviewes (rien de coché = tout) :</span>${PCAT_ORDER.map(c=>`<label class="check"><input type="checkbox" data-revcatpick="${c}"${mine.includes(c)?" checked":""}> ${CAT_EMO[c]||""} ${esc(PCAT[c].label)}</label>`).join("")}<button type="button" class="mini primary" data-revcatsave="1">Enregistrer</button></div>`;
  h+=`<div class="chipset vq-cats-f"><button type="button" data-revcat="" aria-pressed="${!cat}">Tous <span class="n">${base.length}</span></button>${PCAT_ORDER.filter(c=>per(c)).map(c=>`<button type="button" data-revcat="${c}" aria-pressed="${cat===c}">${CAT_EMO[c]||""} ${esc(PCAT[c].label)} <span class="n">${per(c)}</span></button>`).join("")}</div>`;
  // ce qui est caché ailleurs est toujours signalé, avec de quoi l'afficher en un clic
  const hid=[hiddenMine?`${hiddenMine} VOD hors de tes rôles · <button type="button" class="linkbtn" data-revmine="0">tout voir</button>`:"",
    ...others.map(([k,l,c])=>`${c} VOD en ${esc(l)} · <button type="button" class="linkbtn" data-revseg="${k}">voir</button>`)].filter(Boolean);
  if (hid.length) h+=`<p class="hint vq-hidden">${hid.join(" — ")}</p>`;
  if (!th.length) return h+`<p class="hint">${pending.length?"Aucune VOD pour ce filtre.":"Aucune VOD en attente ici."}</p></div>`;
  h+=`<div class="vthreads">${th.map(t=>{
    const me=t.claim?.by===S.user?.id, age=Math.max(0, Math.floor((Date.now()-Date.parse(t.since))/864e5)), open=!!S.revOpen?.[t.key];
    return `<details class="vthread${t.claim?" claimed":""}${me?" mine":""}" data-vtkey="${esc(t.key)}" ontoggle="(S.revOpen||(S.revOpen={}))[this.dataset.vtkey]=this.open"${open?" open":""}>
      <summary><button type="button" class="name small" data-open="${esc(t.player)}">${esc(t.player)}</button>
        <span class="pchip" style="--c:${PCAT[t.cat]?.color||PCAT.autre.color}">${CAT_EMO[t.cat]||""} ${esc(posteOf(t.poste)?.name||t.poste||"poste non précisé")}</span>
        <span class="hint">${t.vods.length} VOD · la plus ancienne ${age?`il y a ${age} j`:"aujourd'hui"}</span>
        <span class="vt-act">${t.claim?`<span class="tag${me?" ok":""}">${me?"pris par toi":`pris par ${esc(t.claim.name)}`}</span>`:""}
          ${can("reviews_write")?(me?`<button type="button" class="mini" data-vtfree="${esc(t.key)}">Rendre</button>`:t.claim?"":`<button type="button" class="mini" data-vttake="${esc(t.key)}">Je prends</button>`):""}</span></summary>
      <ul class="vods">${t.vods.map(v=>vodCard(v,false)).join("")}</ul>
      ${can("reviews_write")?`<div class="inline"><button type="button" class="primary" data-vtrev="${esc(t.key)}">Reviewer ${t.vods.length>1?`ces ${t.vods.length} VOD`:"cette VOD"}</button></div>`:""}
    </details>`; }).join("")}</div></div>`;
  return h;
}
const threadOf = key => vodThreads((S.vods||[]).filter(v=>v.status==="pending")).find(t=>t.key===key);
async function vodQueueClick(ds, t){
  if ("revmine" in ds && t){ S.revMine=t.type==="checkbox" ? t.checked : ds.revmine!=="0"; render(); return true; }
  if ("revcat" in ds){ S.revCat=ds.revcat; render(); return true; }
  if (ds.rvaddlink){ const box=document.getElementById("rvLinks"); if (box){ const i=document.createElement("input"); i.type="url"; i.className="rv-url"; i.placeholder="https://… lien de la VOD"; box.append(i); i.focus(); } return true; }
  if (ds.revcats){ S.revCatsEdit=!S.revCatsEdit; render(); return true; }
  if (ds.revcatsave){
    const c=[...document.querySelectorAll("[data-revcatpick]:checked")].map(i=>i.dataset.revcatpick);
    const {error}=await sb.rpc("set_my_review_cats",{c}); if (error){ toast(error.message); return true; }
    S.me={...S.me, review_cats:c}; S.revCatsEdit=false; S.revMine=true; render(); toast("Tes rôles sont enregistrés.","ok"); return true;
  }
  if (ds.vttake || ds.vtfree){
    const t=threadOf(ds.vttake||ds.vtfree); if (!t) return true;
    const {error}=await sb.rpc("vod_claim",{p_player:t.player, p_poste:t.poste, p_take:!!ds.vttake}); if (error){ toast(error.message); return true; }
    await loadVods(); render(); return true;
  }
  if (ds.vtrev){ const t=threadOf(ds.vtrev); if (t){ S.modal={type:"review", player:t.player, poste:t.poste, vod:t.vods[0].id, thread:t.vods.map(v=>v.id), pick:t.vods.map(v=>v.id)}; render(); } return true; }
  return false;
}

function renderReviews(){
  const seg=revSeg(), rq=(S.revq||"").trim().toLowerCase(), match=n=>!rq || n.toLowerCase().includes(rq);
  const pendingVods=(S.vods||[]).filter(v=>v.status==="pending");
  const countVods=k=>pendingVods.filter(v=>segOf(v.player)===k).length;
  let h=`<div class="toolbar" style="justify-content:space-between">
      <div class="chipset" role="group" aria-label="Population">
        ${REV_SEGS.map(([k,l])=>`<button type="button" data-revseg="${k}" aria-pressed="${seg===k}">${l}${countVods(k)?`<span class="n">${countVods(k)} VOD</span>`:""}</button>`).join("")}
      </div>
      <span class="inline"><input class="search" id="revq" type="search" placeholder="Chercher un joueur…" value="${esc(S.revq||"")}" aria-label="Chercher un joueur">
      ${can("reviews_write")?`<button type="button" class="primary" data-revnew="">Nouvelle review</button>`:""}</span>
    </div>`;
  if (seg==="debutants") h+=`<p class="hint">Les joueurs avec le rôle Débutant : à reviewer en priorité.</p>`;
  // VOD envoyées par les joueurs, regroupées en fils (joueur + poste), filtrables par rôle
  h+=vodQueue(pendingVods.filter(v=>inSegment(v.player) && match(v.player)));
  if (seg==="membres"){
    const q=reviewQueue().filter(e=>segOf(e.player)==="membres"), ql=q.filter(e=>match(e.player));
    h+=`<div class="card"><h3>À reviewer en priorité</h3>`;
    if (!ql.length) h+=`<p class="hint">${q.length?"Aucun résultat.":"Aucun membre n'a encore de poste de compo sur sa fiche."}</p>`;
    else h+=`<div class="scroll"><table class="ptable revq"><thead><tr><th>Joueur</th><th>Poste</th><th>Niveau</th><th>Dernière review</th><th></th></tr></thead><tbody>${ql.slice(0,15).map(e=>`<tr>
        <td><button type="button" class="name" data-open="${esc(e.player)}">${esc(e.player)}</button></td>
        <td>${esc(e.poste)}</td>
        <td>${levelBadge(e.level)||'<span class="hint">–</span>'}</td>
        <td>${e.last?`${esc(fmtD(e.last))} <span class="hint">(${daysSince(e.last)} j)</span>`:'<span class="tag warn">jamais</span>'}</td>
        <td>${can("reviews_write")?`<button type="button" class="mini" data-revnew="${esc(e.player)}" data-revposte="${esc(e.poste)}">Reviewer</button>`:""}</td></tr>`).join("")}</tbody></table></div>`;
    h+=`</div>`;
  }
  {
    // tous les joueurs de la population : VOD postées / reviewées
    const all=segQueue(seg), tq=all.filter(e=>match(e.player)), role=seg==="debutants"?"Débutant":seg==="trials"?"Membres Trials":"Membres";
    h+=`<div class="card"><h3>${seg==="debutants"?"Débutants":seg==="trials"?"Membres Trials":"Tous les membres"} <span class="badge">${all.length}</span></h3>
      ${tq.length?`<div class="scroll"><table class="ptable revq"><thead><tr><th>Joueur</th><th>Poste principal</th><th class="r">VOD postées</th><th class="r">VOD reviewées</th><th class="r">Reviews</th><th>Dernière review</th><th></th></tr></thead><tbody>${tq.map(e=>`<tr>
        <td><button type="button" class="name" data-open="${esc(e.player)}">${esc(e.player)}</button></td><td>${esc(e.poste)||'<span class="hint">–</span>'}</td>
        <td class="r num">${e.posted}${e.pending?` <span class="hint">(${e.pending} en attente)</span>`:""}</td><td class="r num">${e.reviewed}</td><td class="r num">${e.n}</td>
        <td>${e.last?`${esc(fmtD(e.last))} <span class="hint">(${daysSince(e.last)} j)</span>`:'<span class="tag warn">jamais</span>'}</td>
        <td>${can("reviews_write")?`<button type="button" class="mini" data-revnew="${esc(e.player)}" data-revposte="${esc(e.poste)}">Reviewer</button>`:""}</td></tr>`).join("")}</tbody></table></div>`
        :`<p class="hint">${all.length?"Aucun résultat.":`Personne avec le rôle « ${role} ».`}</p>`}</div>`;
  }
  h+=renderPerfQueue(inSegment);
  return `<div class="pagestack">${h}</div>`;
}
function drawerReviews(n){
  const list=reviewsOf(n);
  return `${can("reviews_write")?`<button type="button" class="mini" data-revnew="${esc(n)}">+ Nouvelle review</button>`:""}
    ${list.length?`<ul class="revs">${list.map(r=>reviewCard(r,false)).join("")}</ul>`:'<p class="hint">Aucune review pour ce joueur.</p>'}`;
}
// Postes + niveaux en lecture pour un reviewer (niveau modifiable directement)
function drawerPostesReviewer(n){
  const pos=meta(n).positions||[];
  if (!pos.length) return `<p class="hint">Aucun poste dans sa fiche. Un niveau posé lors d'une review ajoute le poste.</p>`;
  return `<div class="dposts">${pos.map(p=>`<div class="dpost"><span class="pchip" style="--c:${PCAT[posteOf(p.spec)?.category||"autre"].color}">${esc(p.spec||p.role)}</span>${p.choice?`<span class="hint">${esc(p.choice)}</span>`:""}
      ${can("reviews_write")?`<select data-lvlset="${esc(p.spec)}" id="lvl-${esc(p.spec)}" aria-label="Niveau sur ${esc(p.spec)}"><option value="">Niveau…</option>${Object.entries(LEVELS).map(([k,l])=>`<option value="${k}"${p.level===k?" selected":""}>${l.label}</option>`).join("")}</select>`:levelBadge(p.level)}</div>`).join("")}</div>`;
}

/* ---------- fenêtre de review ---------- */
// Critères du poste, notés de 1 à 5 (« – » = pas observé)
function critBlock(poste, scores={}){
  const cs=criteriaFor(poste);
  if (!cs.length) return `<p class="hint">Choisis le poste pour noter ses critères.</p>`;
  return `<div class="crits">${cs.map((c,i)=>`<div class="crit"><span class="crit-n">${esc(c.name)}</span><span class="seg" role="radiogroup" aria-label="${esc(c.name)}">
      ${[1,2,3,4,5].map(v=>`<label><input type="radio" name="crit-${i}" data-crit="${esc(c.name)}" value="${v}"${scores[c.name]==v?" checked":""}><span>${v}</span></label>`).join("")}
      <label class="na"><input type="radio" name="crit-${i}" data-crit="${esc(c.name)}" value=""${scores[c.name]==null?" checked":""}><span>–</span></label></span></div>`).join("")}</div>
    <p class="hint">1 = à revoir · 3 = correct · 5 = excellent · « – » = pas observé sur cette VOD.</p>`;
}
// VOD déjà envoyées par le joueur (en attente) : à cocher pour les couvrir avec cette review
function rvSentBlock(n){
  const vs=(S.vods||[]).filter(v=>n && v.player.toLowerCase()===n.toLowerCase() && v.status==="pending");
  if (!vs.length) return "";
  return `<fieldset class="checks"><legend>VOD envoyées par le joueur</legend>${vs.map(v=>`<label class="check"><input type="checkbox" data-rvsent="${v.id}"> ${esc(fmtD(v.recorded_on))} · ${esc(v.poste||"poste non précisé")} · <a href="${esc(v.url)}" target="_blank" rel="noopener">ouvrir ↗</a></label>`).join("")}</fieldset>`;
}
// VOD reliées à une review (fil, VOD cochées, liens collés par le reviewer)
const reviewVods = r => (S.vods||[]).filter(v=>v.review_id===r.id || v.id===r.vod_id);
// VOD proposées dans la fenêtre, avec une case chacune : cochée = couverte par cette review
// nouvelle review depuis une VOD : celles de son fil (seule la VOD choisie cochée, ou tout le fil avec « Reviewer les N VOD ») ;
// modification : celles déjà reliées (cochées ; décocher la remet en attente) et les VOD en attente du joueur
function rvVodChoices(M){
  const R=M.edit ? (S.reviews||[]).find(r=>r.id===M.edit) : null;
  if (R){
    const linked=reviewVods(R), pend=(S.vods||[]).filter(v=>v.player.toLowerCase()===R.player.toLowerCase() && v.status==="pending" && !linked.includes(v));
    return {list:[...linked, ...pend], on:new Set(linked.map(v=>v.id))};
  }
  if (!M.vod) return null;
  return {list:(M.thread||[M.vod]).map(id=>(S.vods||[]).find(x=>x.id===id)).filter(Boolean), on:new Set(M.pick||[M.vod])};
}
function reviewBody(){
  const M=S.modal, R=M.edit ? (S.reviews||[]).find(r=>r.id===M.edit) : null;
  if (M.edit && !R) return `<h2>Review introuvable</h2><p class="hint">Elle a peut-être été supprimée.</p><div class="inline"><button type="button" class="btn" data-close="1">Fermer</button></div>`;
  const n=R?.player||M.player||"", pos=n ? (meta(n).positions||[]).map(p=>p.spec).filter(Boolean) : [];
  const vod=M.vod ? (S.vods||[]).find(v=>v.id===M.vod) : null;
  const poste=R ? (R.poste||"") : M.poste||vod?.poste||pos[0]||"";
  const day=R?.reviewed_at||vod?.recorded_on||today();
  const ch=rvVodChoices(M);
  const vodBox = ch && ch.list.length ? `<fieldset class="checks rv-vods"><legend>VOD couvertes par cette review <span class="hint">(coche celles que tu as regardées${R?" ; une VOD décochée repasse en attente":""})</span></legend>
      ${ch.list.map(x=>`<label class="check vodref"><input type="checkbox" data-rvthr="${x.id}"${ch.on.has(x.id)?" checked":""}> <span><b>VOD du ${esc(fmtD(x.recorded_on))}</b> · ${esc(x.poste||"poste non précisé")}${x.status==="pending"?' <span class="tag warn">en attente</span>':""} · <a href="${esc(x.url)}" target="_blank" rel="noopener">ouvrir ↗</a>${x.question?` <span class="rev-p">« ${esc(x.question)} »</span>`:""}</span></label>`).join("")}</fieldset>` : "";
  const links = `<fieldset class="checks rv-links"><legend>${R?"Ajouter des VOD":"VOD à reviewer"} <span class="hint">(une seule review pour toutes)</span></legend>
        <div id="rvLinks"><input class="rv-url" type="url" placeholder="https://… lien de la VOD"></div>
        <button type="button" class="linkbtn" data-rvaddlink="1">＋ ajouter une VOD</button></fieldset>`;
  const lvNow = n&&poste&&playerPoste(n,poste)?.level;
  return `<h2>${R?"Modifier la review":"Nouvelle review"}</h2>
    <form class="form" id="reviewForm">
      <div class="two">
        <label>Joueur<input id="rvPlayer" list="dl-names" value="${esc(n)}" required placeholder="Nom en jeu"${R?" readonly":""}></label>
        <label>Poste<input id="rvPoste" list="dl-rvpostes" value="${esc(compoRoleOptions().find(r=>r.poste.toLowerCase()===String(poste).toLowerCase())?.label||poste)}" placeholder="Écris le build ou l'arme" onfocus="if(this.value){this.dataset.v=this.value;this.placeholder=this.value;this.value=''}" onblur="if(!this.value.trim()&&this.dataset.v)this.value=this.dataset.v"></label>
      </div>
      <datalist id="dl-rvpostes">${compoRoleOptions().map(r=>`<option value="${esc(r.label)}">`).join("")}${weaponDatalist(pos)}</datalist>
      ${vodBox}
      <div class="two">
        <label>Date<input type="date" id="rvDate" value="${esc(day)}" required></label>
      </div>
      ${R ? links : vod ? "" : `<div id="rvSent">${rvSentBlock(n)}</div>${links}`}
      <fieldset class="checks"><legend>Critères</legend><div id="rvCrit">${critBlock(poste, R?.scores||{})}</div></fieldset>
      <label>Points positifs<textarea id="rvPos" placeholder="Ce qui est bien fait, à garder">${esc(R?.positives||"")}</textarea></label>
      <label>Points à travailler<textarea id="rvTodo" placeholder="Ce qu'il doit améliorer d'ici la prochaine review">${esc(R?.todo||"")}</textarea></label>
      <label>🔒 Note privée (reviewers et staff seulement)<textarea id="rvNote" placeholder="Ce que le joueur ne verra pas : contexte, suivi, avis pour le staff…">${esc(R ? S.rnotes?.get(R.id)||"" : "")}</textarea></label>
      <label>Niveau sur ce poste après la review<select id="rvLevel"><option value="">Inchangé${lvNow?` (${LEVELS[lvNow].label.toLowerCase()})`:""}</option>${Object.entries(LEVELS).map(([k,l])=>`<option value="${k}">${l.label}</option>`).join("")}</select></label>
      <p class="hint">Le joueur voit sur sa page les critères, les points positifs et à travailler et son niveau ; jamais la note privée.</p>
      <div class="inline"><button type="submit" class="primary">${R?"Enregistrer les modifications":"Enregistrer la review"}</button><button type="button" class="btn" data-close="1">Annuler</button></div>
    </form>`;
}
async function reviewSubmit(){
  const v=id=>document.getElementById(id)?.value.trim()||"";
  const M=S.modal, R=M?.edit ? (S.reviews||[]).find(r=>r.id===M.edit) : null;
  const typed=v("rvPlayer"), player=R ? R.player : allNames().find(x=>x.toLowerCase()===typed.toLowerCase());
  if (!player){ toast("Joueur inconnu : choisis un nom de la liste."); return; }
  let poste=v("rvPoste"); poste=vodPosteOf(poste) || poste;
  const level=v("rvLevel")||null, date=v("rvDate")||today();
  // VOD couvertes : cases cochées (fil / VOD reliées / VOD envoyées par le joueur), plus les liens collés par le reviewer
  const picked=[...new Set([...document.querySelectorAll("[data-rvthr]:checked, [data-rvsent]:checked")].map(i=>+(i.dataset.rvthr||i.dataset.rvsent)))];
  const unpicked=[...document.querySelectorAll("[data-rvthr]:not(:checked)")].map(i=>+i.dataset.rvthr);
  const urls=[...new Set([...document.querySelectorAll(".rv-url")].map(i=>i.value.trim()).filter(Boolean))];
  if (urls.some(u=>!/^https?:\/\//i.test(u))){ toast("Chaque lien de VOD doit commencer par https://"); return; }
  if (M?.vod && !R && !picked.length && !urls.length){ toast("Coche au moins une VOD."); return; }
  const scores={}; document.querySelectorAll("#rvCrit input[data-crit]:checked").forEach(i=>{ if (i.value) scores[i.dataset.crit]=+i.value; });
  const vodId=(M?.vod && picked.includes(M.vod)) ? M.vod : picked[0]||null;
  const row={poste:poste||null, reviewed_at:date, vod_id:vodId, scores, positives:v("rvPos"), todo:v("rvTodo")};
  if (level) row.level=level;
  let rev;
  if (R){
    if (urls.length && !R.vod_url) row.vod_url=urls[0];
    const {data,error}=await sb.from("reviews").update(row).eq("id", R.id).select().maybeSingle();
    if (error || !data){ toast("Review non modifiée : "+(error?.message||"tu ne peux modifier que tes propres reviews.")); return; }
    rev=data;
  } else {
    const {data,error}=await sb.from("reviews").insert({player, ...row, vod_url:urls[0]||"", level}).select().maybeSingle();
    if (error){ toast("Review non enregistrée : "+error.message); return; }
    rev=data;
  }
  if (!rev) return;
  // liens collés par le reviewer : enregistrés comme VOD du joueur, déjà reviewées par cette review
  if (urls.length){ const {error:e4}=await sb.from("vods").insert(urls.map(url=>({player, poste:poste||null, url, recorded_on:date, status:"reviewed", review_id:rev.id}))); if (e4) toast("Liens VOD non enregistrés : "+e4.message); }
  const note=v("rvNote");
  if (R){ const had=S.rnotes?.get(R.id)||"";
    if (note!==had){ const {error:e1}= note ? await sb.from("review_notes").upsert({review_id:R.id, note},{onConflict:"review_id"}) : await sb.from("review_notes").delete().eq("review_id", R.id); if (e1) toast("Note privée non enregistrée : "+e1.message); } }
  else if (note){ const {error:e1}=await sb.from("review_notes").insert({review_id:rev.id, note}); if (e1) toast("Note privée non enregistrée : "+e1.message); }
  // VOD cochées : « reviewée », reliées à cette review, réservation levée ; décochées (déjà reliées) : remises en attente
  if (picked.length){ const {error:e3}=await sb.from("vods").update({status:"reviewed", review_id:rev.id, claimed_by:null, claimed_name:null, claimed_at:null}).in("id", picked); if (e3) toast("VOD non mises à jour : "+e3.message); }
  const back=R ? unpicked.filter(id=>(S.vods||[]).some(x=>x.id===id && (x.review_id===R.id || x.id===R.vod_id) && x.status==="reviewed")) : [];
  if (back.length){ const {error:e5}=await sb.from("vods").update({status:"pending", review_id:null}).in("id", back); if (e5) toast("VOD non remises en attente : "+e5.message); }
  if (level && poste){
    // niveau posé sur le poste tel qu'il est écrit dans la fiche (variante comprise)
    const spec=playerPoste(player, poste)?.spec || poste;
    const {error:e2}=await sb.rpc("set_poste_level",{p_player:player, p_poste:spec, p_level:level});
    if (e2) toast("Review enregistrée, mais niveau non mis à jour : "+e2.message);
    await loadPlayers();
  }
  await Promise.all([loadReviews(), loadReviewNotes(), loadVods()]);
  clearModalDraft();
  toast(R ? `Review de ${player} modifiée${back.length?` · ${back.length} VOD remise${back.length>1?"s":""} en attente`:""}.` : `Review de ${player} enregistrée.`,"ok");
  S.modal=null; render();
}
async function setLevelDirect(el){
  const n=S.drawer, spec=el.dataset.lvlset, level=el.value||null;
  const {error}=await sb.rpc("set_poste_level",{p_player:n, p_poste:spec, p_level:level});
  if (error){ toast(error.message); return; }
  await loadPlayers(); render(); toast(`Niveau de ${n} sur ${spec} : ${level?LEVELS[level].label.toLowerCase():"retiré"}.`,"ok");
}
async function reviewDelete(btn){
  if (btn.dataset.confirm!=="1"){ btn.dataset.confirm="1"; btn.textContent="Confirmer"; return; }
  const id=+btn.dataset.revdel, r=(S.reviews||[]).find(x=>x.id===id);
  // ses VOD repassent en attente (sinon « reviewées » sans review)
  const back=r ? reviewVods(r).filter(v=>v.status==="reviewed").map(v=>v.id) : [];
  const {error}=await sb.from("reviews").delete().eq("id", id);
  if (error){ toast(error.message); return; }
  if (back.length){ const {error:e}=await sb.from("vods").update({status:"pending", review_id:null}).in("id", back); if (e) toast("VOD non remises en attente : "+e.message); }
  await Promise.all([loadReviews(), loadVods()]); render(); toast(`Review supprimée${back.length?` · ${back.length} VOD remise${back.length>1?"s":""} en attente`:""}.`,"ok");
}
