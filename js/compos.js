// ANY FIGHT — Compos : une place = une arme + le build choisi pour elle, stuff et sorts en icônes
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ compos (onglet Compos) ============ */
// Niveaux par poste, attribués par les reviewers
const LEVELS = { conf:{label:"Confirmé", short:"C", color:"#62B862"}, inter:{label:"Intermédiaire", short:"I", color:"#5B9BD5"}, deb:{label:"Débutant", short:"D", color:"#E0A040"} };
const LEVEL_RANK = { conf:0, inter:1, deb:2 };
// compos proposées dans les menus : non archivées, avec au moins un poste (une compo créée puis jamais remplie n'y apparaît pas) ; keep = celle déjà choisie
// Options d'une place : son arme et son build, puis une 2e option facultative (alt), comme « Galatine / Croc » du gdoc :
// le joueur placé là joue l'une ou l'autre (pick 0 ou 1 fixe l'option ; sinon les deux valent).
const slotVars = s => s ? [s, s.alt].filter(v=>v && typeof v==="object" && v.poste) : [];
const activeVars = s => { const v=slotVars(s); return v.length>1 && (s.pick===0 || s.pick===1) ? [v[s.pick]] : v; };
const slotPostes = s => activeVars(s).map(v=>v.poste);
const slotPosteText = s => slotPostes(s).join(" / ");
// compo privée : visible seulement par son créateur et le propriétaire du site (filtré par la base) ;
// seuls eux peuvent la rendre publique ou privée
const compoMine = c => !!c?.created_by && c.created_by===S.user?.id;
const canPubCompo = c => !!c && can("compos_edit") && (compoMine(c) || S.me?.role==="owner");
// postes d'un joueur pour une compo (sa liste de choix, dans l'ordre)
const compoListOf = (n, id) => (meta(n).compo_postes||{})[id]||[];
// postes d'une compo nommés par les builds de ses places + l'arme (« SOUBA · Masse du soubassement »)
function cpOptions(c){
  const names=new Map(), postes=[];
  for (const p of (c?.parties||[])) for (const s of (p.slots||[]).flatMap(slotVars)){
    if (!s.poste) continue;
    if (!names.has(s.poste)){ names.set(s.poste, []); postes.push(s.poste); }
    const b=slotBuild(s, c.id), n=String((b ? b.label : s.label)||"").trim(), l=names.get(s.poste);
    if (n && n!=="Standard" && !l.includes(n)) l.push(n);
  }
  return postes.map(p=>({poste:p, label:names.get(p).length ? `${names.get(p).join(" / ")} · ${p}` : p}));
}
const usableCompos = keep => S.compos.filter(c=>c.id===keep || (!c.archived && (c.parties||[]).some(p=>(p.slots||[]).some(s=>s.poste))));
const levelBadge = lv => lv && LEVELS[lv] ? `<span class="lvl" style="--c:${LEVELS[lv].color}">${LEVELS[lv].label}</span>` : "";
// Armes possibles d'un poste à alternative (ancien format « Galatine / Croc »)
const posteOptions = name => String(name||"").split("/").map(s=>s.trim()).filter(Boolean);
// Le poste d'une fiche correspond-il à une place de compo ? (même arme)
function samePoste(slot, spec){
  if (!slot || !spec) return false;
  const a=slot.toLowerCase(), b=spec.toLowerCase();
  if (a===b || basePoste(slot).toLowerCase()===basePoste(spec).toLowerCase()) return true;
  const oa=posteOptions(slot).map(s=>s.toLowerCase()), ob=posteOptions(spec).map(s=>s.toLowerCase());
  return (oa.length>1 && (oa.includes(b) || oa.includes(basePoste(spec).toLowerCase()))) || (ob.length>1 && ob.includes(a));
}
// Entrée de la fiche d'un joueur pour ce poste (niveau, principal ou non)
function playerPoste(n, slot){
  const pos=meta(n).positions||[];
  const i=pos.findIndex(p=>samePoste(slot, p.spec));
  return i<0 ? null : {...pos[i], principal:i===0};
}
const compoOf = id => S.compos.find(c=>c.id===id);
function currentCompo(){ if (!compoOf(S.compo)) S.compo=S.compos[0]?.id||null; return compoOf(S.compo); }
// recherche sans accents ni majuscules
const fold = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();

/* ---------- places ---------- */
// Catégorie d'une place : celle de son build, sinon celle copiée sur la place, sinon celle de l'arme
function slotCat(s, compoId){
  const b=slotBuild(s, compoId);
  if (b?.category && PCAT[b.category]) return b.category;
  if (s?.cat && PCAT[s.cat]) return s.cat;
  return posteOf(s?.poste)?.category || "autre";
}
const slotLabel = s => s.label || s.poste;
// choix du build d'une place : les builds de cette arme, en créer un, ou dupliquer le sien (variante)
function slotBuildSelect(pk, s, b){
  const list=(S.builds||[]).filter(x=>sameTxt(x.poste, s.poste)).sort((x,y)=>x.label.localeCompare(y.label));
  return `<select class="pc-cat pc-bsel" data-bsel="${pk}" aria-label="Build de cette place">
    <option value=""${b?"":" selected"}>— pas de build —</option>
    ${list.map(x=>`<option value="${x.id}"${b?.id===x.id?" selected":""}>${esc(x.label||"(sans nom)")}</option>`).join("")}
    <option value="new">＋ Nouveau build</option>${b?`<option value="dup">⧉ Dupliquer ce build (variante)</option>`:""}</select>`;
}
function slotCard(c, s, pk, edit, sub){
  const b=slotBuild(s, c.id), cat=slotCat(s, c.id), w=posteOf(s.poste), ref=`p:${pk}`;
  const vars=sub ? [s] : slotVars(s), bids=vars.map(v=>slotBuild(v, c.id)?.id).filter(x=>x!=null);
  const big=bids.length ? ` data-bbig="${bids[0]}"${bids.length>1?` data-bpair="${bids.join(",")}"`:""}` : "";
  const twins=edit && b ? c.parties.reduce((a,p)=>a+(p.slots||[]).reduce((n,x)=>n+slotVars(x).filter(v=>slotBuild(v, c.id)?.id===b.id).length,0),0) : 0;
  const others=edit && b ? buildTags(b).all.filter(id=>id!==c.id).map(compoName).filter(Boolean) : [];
  const mine=!edit && !sub && S.me?.player && compoListOf(S.me.player, c.id).some(p=>vars.some(v=>sameTxt(p, v.poste)));
  // lecture : carte compacte (arme(s), nom, catégorie) ; le stuff complet s'ouvre au clic (build en grand)
  if (!edit){
    // le nom du build remplace celui de l'arme quand il existe (l'arme reste dans la vue en grand et l'icône)
    const names=vars.map(v=>slotBuild(v, c.id)?.label ? null : posteOf(v.poste)?.name||v.poste).filter(Boolean);
    const blabs=vars.map(v=>slotBuild(v, c.id)?.label).filter(Boolean);
    const cat2=vars.length>1 ? slotCat(vars[1], c.id) : cat;
    return `<div class="pcard${mine?" mine":""}${bids.length?" pc-open":""}" style="--c:${PCAT[cat].color}"${bids.length?`${big} role="button" tabindex="0" title="Voir le build en grand (objets, sorts, rechange)"`:""}>
    <div class="pc-top">
      <span class="pc-w${vars.length>1?" pc-w2":""}">${vars.length ? vars.map(v=>posteOf(v.poste)?posteIcon(posteOf(v.poste).name, vars.length>1?32:40):`<span class="gempty">?</span>`).join("") : `<span class="gempty">?</span>`}</span>
      <div class="pc-name">
        ${names.length||!blabs.length?`<b title="${esc(vars.map(v=>v.poste).join(" / "))}">${mine?`<span class="pc-mine" title="Un de tes postes (Ma page › Mes postes)">★</span> `:""}${names.length?names.map(esc).join(' <span class="pc-ou">/</span> '):"place vide"}</b>`:""}
        <span class="pc-sub">${blabs.length?`<span class="pc-build pc-btitle" title="Build · arme : ${esc(vars.map(v=>posteOf(v.poste)?.name||v.poste).join(" / "))}">${mine&&!names.length?`<span class="pc-mine" title="Un de tes postes (Ma page › Mes postes)">★</span> `:""}🛠 ${blabs.map(esc).join(" / ")}</span>`:""}<span class="pc-cat-ro">${esc(PCAT[cat].label)}${cat2!==cat?` / ${esc(PCAT[cat2].label)}`:""}</span></span>
      </div>
    </div>
  </div>`;
  }
  // modification : toute la carte se glisse (avant/après une autre carte, ou dans une autre partie) ; la 2e option est une carte dans la carte
  return `<div class="pcard edit${sub?" pc-sub":""}" style="--c:${PCAT[cat].color}"${sub?"":` data-cdrop="${pk}" data-cdrag="${pk}" title="Clique-glisse la carte pour la déplacer"`}>
    <div class="pc-top">
      <span class="pc-w">${w?posteIcon(w.name, 40):`<span class="gempty">?</span>`}</span>
      <div class="pc-name">
        <b title="Arme">${sub?'<span class="pc-ou">ou</span> ':""}${esc(w?.name||s.poste||"place vide")}</b>
        <span class="pc-brow"><span class="pc-btag" title="Build de cette place">🛠 Build</span>${slotBuildSelect(pk, s, b)}
        ${b?`<input class="pc-lab" data-blab="${b.id}" value="${esc(b.label||"")}" placeholder="renommer le build" maxlength="30" aria-label="Nom du build (partout où il est utilisé)" title="Renommer ce build (partout où il est utilisé)">`:""}</span>
        ${catSelect(`data-bcatset="${ref}"`, cat)}
        ${others.length?`<span class="hint pc-origin" title="Modifier ce build le modifie aussi dans ces compos">aussi dans : ${others.map(esc).join(", ")}</span>`:""}
      </div>
      <span class="pc-act">${b?`<button type="button" class="mini pc-big" data-bbig="${b.id}" title="Voir le build en grand">⤢</button>`:""}${sub
        ?`<button type="button" class="pc-del" data-cact="delalt" data-k="${pk.replace(/-a$/,"")}" title="Retirer cette 2e option" aria-label="Retirer la 2e option">✕</button>`
        :`<button type="button" class="pc-del" data-cact="delslot" data-k="${pk}" title="Retirer cette place de la compo" aria-label="Retirer la place">✕</button>`}</span>
    </div>
    ${gearRow(ref, b, s.poste, true)}
    <input class="pc-note" data-bnoteset="${ref}" value="${esc(b?.notes||"")}" placeholder="Note du build (ex. prends invis, bottes swap…)" maxlength="200" aria-label="Note du build">
    ${twins>1?`<p class="hint pc-twin">Même build pour les ${twins} places ${esc(w?.name||s.poste)}${b.label?` · ${esc(b.label)}`:""}</p>`:""}
    ${sub ? "" : s.alt?.poste ? slotCard(c, s.alt, pk+"-a", true, true)
      : `<input class="pc-addalt" data-caddalt="${pk}" list="dl-addplace" placeholder="＋ ou… : 2e build possible pour cette place" autocomplete="off" aria-label="Ajouter une 2e option à cette place" title="Le joueur placé ici jouera l'un ou l'autre, au choix du caller (ex. Galatine / Croc)">`}
  </div>`;
}
function renderCompos(ro){
  if (!can("compos_edit") && !(S.compos||[]).length && (S.compoCat||[]).length)
    S.compos=S.compoCat.map((c,i)=>({id:c.id, name:c.name, position:i, archived:false, parties:Array.isArray(c.parties)?c.parties:[]}));
  const admin=!ro && can("compos_edit"), c=currentCompo(), edit=S.compoEdit && admin;
  let h=`<div class="toolbar" style="justify-content:space-between">
    <div class="chipset">${(()=>{ const chip=x=>`<button type="button" data-compo="${esc(x.id)}" aria-pressed="${x.id===S.compo}"${x.archived?' class="arch"':""}>${x.is_public===false?'<span title="Compo privée">🔒</span> ':""}${esc(x.name)}${x.archived||usableCompos().includes(x)?"":` <span class="hint">(vide)</span>`}</button>`, arch=S.compos.filter(x=>x.archived);
      return S.compos.filter(x=>!x.archived).map(chip).join("") + (arch.length ? `<button type="button" data-cact="showarch" aria-pressed="${!!S.showArchCompos}">Archives (${arch.length})</button>${S.showArchCompos||c?.archived?arch.map(chip).join(""):""}` : ""); })()}</div>
    <span class="inline">${admin?`<button type="button" class="primary" data-cact="new">Nouvelle compo</button>`:""}${admin&&c?`<button type="button" class="btn${edit?" primary":""}" data-cact="edit">${edit?"Terminer":"Modifier"}</button>`:""}${c?moreMenu([`<button type="button" data-cact="xp" data-kind="places">Exporter les places (CSV)</button>`, `<button type="button" data-cact="xp" data-kind="total">Exporter le total à crafter (CSV)</button>`, `<button type="button" data-cact="xp" data-kind="json">Exporter la compo (JSON)</button>`, ...(admin?[`<button type="button" data-cact="dup">Dupliquer cette compo</button>`, `<button type="button" data-cact="arch">${c.archived?"Sortir des archives":"Archiver cette compo"}</button>`]:[])]):""}</span>
  </div>`;
  if (!c) return h+`<div class="statusline"><p>Aucune compo pour l'instant.</p>${admin?`<p><button type="button" class="primary" data-cact="new">Créer une compo</button></p>`:""}</div>`;
  if (c.archived) h+=`<p class="msg">Compo archivée : elle ne sort plus dans les menus (builds, VOD). Menu ··· › Sortir des archives.</p>`;
  const all=c.parties.flatMap(p=>p.slots);
  const byCat={}; for (const s of all) if (s.poste){ const k=slotCat(s, c.id); byCat[k]=(byCat[k]||0)+1; }
  const nobuild=all.flatMap(slotVars).filter(v=>!slotBuild(v, c.id)).length;
  h+=`<div class="meta">${edit?`<span class="inline"><input id="cname" value="${esc(c.name)}" aria-label="Nom de la compo"><button type="button" class="mini danger-link" data-cact="del">Supprimer la compo</button></span>`:`<span><b>${esc(c.name)}</b></span>`}
    <span><b>${all.length}</b> place${all.length>1?"s":""}</span>
    <span class="ccount">${PCAT_ORDER.filter(k=>byCat[k]).map(k=>`<span class="pchip" style="--c:${PCAT[k].color}">${esc(PCAT[k].label)} <b>${byCat[k]}</b></span>`).join("")}</span>
    ${canPubCompo(c) && !ro ? `<label class="check cpub"><input type="checkbox" data-cact="pub"${c.is_public!==false?" checked":""}> Publique <span class="hint">${c.is_public!==false?"visible par toute la guilde":"visible par toi seul"+(S.me?.role!=="owner"?" (et l'admin)":"")}</span></label>` : c.is_public===false ? `<span class="pchip" title="Visible seulement par son créateur et l'admin">🔒 Privée</span>` : ""}
    ${edit && nobuild?`<span class="hint">${nobuild} place${nobuild>1?"s":""} sans build</span>`:""}</div>`;
  h+=`${edit?'<div class="compoedit">':""}<div class="parties">`;
  c.parties.forEach((p,pi)=>{
    h+=`<div class="party"${edit?` data-cdrop="add:${pi}"`:""}><div class="party-h">${edit?`<input data-pname="${pi}" id="pname-${pi}" value="${esc(p.name)}" aria-label="Nom de la partie"><button type="button" class="mini danger-link" data-cact="delparty" data-pi="${pi}" title="Supprimer la partie">Supprimer la partie</button>`:`<b>${esc(p.name)}</b>`}<span class="n">${p.slots.length}</span></div>`;
    p.slots.forEach((s,si)=>{ h+=slotCard(c, s, `${pi}-${si}`, edit); });
    if (edit) h+=caddBox(pi);
    h+=`</div>`;
  });
  if (edit) h+=`<button type="button" class="btn addparty" data-cact="addparty">+ Ajouter une partie</button>`;
  h+=`</div>${edit?`${posteMenu(c)}</div>`:""}`;
  return h;
}

/* ---------- menu de droite : builds (filtrables par poste), puis armes ---------- */
function posteMenu(c){
  const q=fold(S.palQ||"").trim(), cat=S.palCat||"";
  // tous les builds ; ceux qui ont le tag de cette compo d'abord
  const mine=b=>buildTags(b).all.includes(c.id);
  const builds=(S.builds||[]).filter(b=>!cat || b.category===cat)
    .sort((a,b)=>mine(b)-mine(a) || PCAT_ORDER.indexOf(a.category)-PCAT_ORDER.indexOf(b.category) || a.poste.localeCompare(b.poste) || a.label.localeCompare(b.label));
  const fams=[...new Set(S.postes.map(famOf))].sort((a,b)=>(a==="bm")-(b==="bm") || FAM_LABEL(a).localeCompare(FAM_LABEL(b)));
  const hitB=b=>!q || buildFold(b).includes(q), hitP=p=>!q || posteFold(p).includes(q);
  return `<aside class="palette"><h4>Builds et armes</h4>
    <input type="search" id="palq" placeholder="Chercher (français ou anglais, libellé, poste)…" value="${esc(S.palQ||"")}" autocomplete="off" aria-label="Chercher un build ou une arme">
    <div class="chipset">${[["","Tous"],...PCAT_ORDER.map(k=>[k,PCAT[k].label])].map(([k,l])=>`<button type="button" data-cact="palcat" data-cat="${k}" aria-pressed="${k===cat}">${esc(l)}</button>`).join("")}</div>
    <div class="palette-list" id="palList">
      <div class="palgrp"${builds.some(hitB)?"":" hidden"}><div class="palh">Builds</div>${builds.map(b=>`<div class="palitem" data-pal="${esc(b.poste)}" data-pbuild="${b.id}" data-pallab="${esc(b.label)}" data-f="${esc(buildFold(b))}" style="--c:${PCAT[b.category].color}" title="${esc(buildTags(b).all.map(compoName).filter(Boolean).join(", ")||"Aucune compo")}"${hitB(b)?"":" hidden"}>${posteIcon(b.poste, 24)}<span>${esc(b.poste)}${b.label?` <b class="pal-lab">${esc(b.label)}</b>`:""}</span></div>`).join("")}</div>
      ${cat?"":fams.map(f=>{ const l=S.postes.filter(p=>famOf(p)===f); return `<div class="palgrp"${l.some(hitP)?"":" hidden"}><div class="palh">${esc(FAM_LABEL(f))}</div>${l.map(p=>`<div class="palitem" data-pal="${esc(p.name)}" data-f="${esc(posteFold(p))}" style="--c:${PCAT[p.category].color}" title="${esc(p.en||"")}"${hitP(p)?"":" hidden"}>${posteIcon(p.name, 24)}<span>${esc(p.name)}</span></div>`).join("")}</div>`; }).join("")}
      <p class="hint" id="palNone"${!q || builds.some(hitB) || (!cat && S.postes.some(hitP))?" hidden":""}>Rien ne correspond.</p></div>
    <p class="hint">Clique-glisse un build ou une arme dans une partie : l’aperçu montre où la place s’ajoute.</p>
  </aside>`;
}
// filtre du menu sans tout réafficher (la liste garde sa position)
function palFilter(v){
  S.palQ=v; const q=fold(v).trim(), list=document.getElementById("palList"); if (!list) return;
  let any=false;
  list.querySelectorAll(".palgrp").forEach(g=>{ let n=0; g.querySelectorAll(".palitem").forEach(it=>{ const on=!q || it.dataset.f.includes(q); it.hidden=!on; if (on) n++; }); g.hidden=!n; if (n) any=true; });
  const none=document.getElementById("palNone"); if (none) none.hidden=any || !q;
}
// Ajout d'une place en écrivant : libellé d'un build (« BR ») ou arme (français ou anglais). Choisir une proposition l'ajoute tout de suite.
function caddBox(pi){
  return `<div class="cadd"><input id="cadd-${pi}" data-cadd="${pi}" list="dl-addplace" placeholder="Écris un build ou une arme, ou glisse-le ici" autocomplete="off" aria-label="Ajouter une place"></div>
    ${pi===0?`<datalist id="dl-addplace">${addChoices().map(o=>`<option value="${esc(o.v)}" label="${esc(o.l)}">`).join("")}</datalist>`:""}`;
}
// propositions : builds (libellé · arme) puis armes ; la valeur choisie est reconnue telle quelle
function addChoices(){
  const c=currentCompo(), out=[], seen=new Set();
  void c;
  for (const b of (S.builds||[]).filter(b=>b.label)){ const v=`${b.label} · ${b.poste}`; if (!seen.has(v.toLowerCase())){ seen.add(v.toLowerCase()); out.push({v, l:`build ${PCAT[b.category]?.label||""}`, poste:b.poste, label:b.label, build:b.id}); } }
  for (const p of S.postes) out.push({v:p.name, l:p.en||"", poste:p.name, label:"", build:null});
  return out;
}
function resolveAdd(text){
  const t=String(text||"").replace(/\s+/g," ").trim(); if (!t) return null;
  const ch=addChoices(), exact=ch.find(o=>sameTxt(o.v, t)); if (exact) return exact;
  // libellé seul (« BR ») : le build de ce nom, s'il n'y en a qu'un
  const byLab=ch.filter(o=>o.label && sameTxt(o.label, t)); if (byLab.length===1) return byLab[0];
  const p=posteOf(t) || S.postes.find(x=>posteFold(x).includes(fold(t))); return p ? {poste:p.name, label:"", build:null} : null;
}
// 2e option d'une place (« ou… ») : même saisie que l'ajout d'une place
async function caddAlt(pk, text){
  const c=currentCompo(); if (!c) return;
  const r=resolveAdd(text);
  if (!r){ toast(`« ${String(text).trim()} » : aucun build ni aucune arme de ce nom.`); return; }
  const {pi, si}=slotAt(c, pk), parties=cloneParties(c), sl=parties[pi]?.slots?.[si]; if (!sl) return;
  sl.alt=newSlot(r.poste, r.build);
  await saveCompo(c,{parties});
}
async function caddSubmit(pi, text){
  const c=currentCompo(); if (!c) return;
  const r=resolveAdd(text);
  if (!r){ toast(`« ${String(text).trim()} » : aucun build ni aucune arme de ce nom.`); return; }
  const parties=cloneParties(c); parties[pi].slots.push(newSlot(r.poste, r.build));
  await saveCompo(c,{parties});
  document.getElementById(`cadd-${pi}`)?.focus();   // on enchaîne les places
}
document.addEventListener("input", e=>{
  if (e.target.id==="palq") palFilter(e.target.value);
  // proposition choisie dans la liste : ajoutée tout de suite (une saisie au clavier attend Entrée)
  if (e.target.dataset?.caddalt!=null && (!e.inputType || e.inputType==="insertReplacementText") && addChoices().some(o=>sameTxt(o.v, e.target.value))) caddAlt(e.target.dataset.caddalt, e.target.value);
  if (e.target.dataset?.cadd!=null && (!e.inputType || e.inputType==="insertReplacementText") && addChoices().some(o=>sameTxt(o.v, e.target.value))) caddSubmit(+e.target.dataset.cadd, e.target.value);
});
document.addEventListener("keydown", e=>{
  if (e.key!=="Enter" || e.isComposing) return;
  if (e.target.dataset?.cadd!=null){ e.preventDefault(); caddSubmit(+e.target.dataset.cadd, e.target.value); }
  if (e.target.dataset?.caddalt!=null){ e.preventDefault(); caddAlt(e.target.dataset.caddalt, e.target.value); }
});

/* ---------- glisser-déposer ---------- */
// Glisser géré par le site (événements pointeur) et non par le navigateur : la molette marche pendant le glisser,
// et au doigt (appui long) sur téléphone. Une carte de la compo : aperçu en pointillés là où elle va atterrir.
// Un build / une arme du menu : même chose, l'aperçu montre où la nouvelle place s'insère.
let PD=null;     // glisser en cours : {kind:"card"|"pal", el, from|poste+label, x0, y0, x, y, t0, touch, started, float}
let CGHOST=null, CSCROLL=0;
const NO_DRAG = "input,textarea,select,button,a,label,.gcell,.gadd,option";
const cdragClear = () => document.querySelectorAll("[data-cdrop].dragover").forEach(x=>x.classList.remove("dragover"));
function ghostOf(card){
  const g=card.cloneNode(true); g.classList.add("pc-ghost");
  for (const x of [g, ...g.querySelectorAll("*")]) for (const k of ["id","data-cdrop","data-cdrag","name","list"]) x.removeAttribute?.(k);
  return g;
}
function ghostMove(y, t){
  if (!CGHOST || !t) return;
  if (!CGHOST.isConnected && t.classList.contains("pcard")) t.parentNode.insertBefore(CGHOST, t);
  if (t.classList.contains("pcard")){
    if (t===PD.el) return;
    const r=t.getBoundingClientRect(), before = y < r.top + r.height/2;
    if (before ? t.previousElementSibling!==CGHOST : t.nextElementSibling!==CGHOST) t.parentNode.insertBefore(CGHOST, before ? t : t.nextSibling);
  } else if (t.classList.contains("party") && !t.contains(CGHOST)){
    t.insertBefore(CGHOST, t.querySelector(":scope > .cadd") || null);   // dans le vide d'une autre partie : à la fin
  }
}
const dropTarget = (x, y) => document.elementFromPoint(x, y)?.closest?.("[data-cdrop]") || null;
function pdUpdate(){
  if (!PD?.started) return;
  PD.float.style.transform=`translate(${PD.x - PD.dx}px, ${PD.y - PD.dy}px)`;
  const t=dropTarget(PD.x, PD.y);
  // nouvelle place du menu : pas d'aperçu tant qu'on n'est pas au-dessus de la compo (lâcher ailleurs = annuler)
  if (PD.kind==="pal" && !t){ CGHOST?.remove(); return; }
  ghostMove(PD.y, t);
}
// défilement quand on approche du haut ou du bas de l'écran
function dragScroll(){
  if (!PD?.started) return;
  const edge=110, h=innerHeight, y=PD.y;
  const v = y<edge ? -Math.ceil(22*(1-y/edge)) : y>h-edge ? Math.ceil(22*(1-(h-y)/edge)) : 0;
  if (v){ scrollBy(0, v); pdUpdate(); }
  CSCROLL=requestAnimationFrame(dragScroll);
}
function pdStart(){
  const el=PD.el, r=el.getBoundingClientRect();
  PD.started=true; PD.dx=PD.x0-r.left; PD.dy=PD.y0-r.top;
  const f=el.cloneNode(true); f.classList.add("pd-float"); f.style.width=r.width+"px";
  for (const x of [f, ...f.querySelectorAll("*")]) for (const k of ["id","data-cdrop","data-cdrag","data-pal","name","list"]) x.removeAttribute?.(k);
  document.body.appendChild(f); PD.float=f;
  if (PD.kind==="card"){ CGHOST=ghostOf(el); el.after(CGHOST); el.classList.add("pc-hidden"); }
  else {
    // aperçu d'une nouvelle place : icône, arme et libellé, dans la couleur de son poste
    const w=posteOf(PD.poste); CGHOST=document.createElement("div"); CGHOST.className="pcard pc-ghost pc-new";
    CGHOST.style.setProperty("--c", el.style.getPropertyValue("--c"));
    CGHOST.innerHTML=`<div class="pc-top"><span class="pc-w">${w?posteIcon(w.name, 40):""}</span><div class="pc-name"><b>${esc(PD.label||w?.name||PD.poste)}</b>${""}<span class="hint">nouvelle place</span></div></div>`;
  }
  document.body.classList.add("pd-on");
  pdUpdate(); cancelAnimationFrame(CSCROLL); CSCROLL=requestAnimationFrame(dragScroll);
}
function pdEnd(){
  cancelAnimationFrame(CSCROLL);
  PD?.float?.remove(); CGHOST?.remove(); CGHOST=null;
  document.querySelectorAll(".pcard.pc-hidden").forEach(x=>x.classList.remove("pc-hidden"));
  document.body.classList.remove("pd-on"); cdragClear(); PD=null;
}
document.addEventListener("pointerdown", e=>{
  if (e.button!==0 || PD) return;
  const el=e.target.closest?.(".pcard[data-cdrag],.palitem[data-pal]"); if (!el) return;
  if (el.dataset.cdrag && e.target.closest(NO_DRAG)) return;   // champs et boutons de la carte : usage normal
  const touch=e.pointerType==="touch";
  PD = el.dataset.cdrag ? {kind:"card", el, from:el.dataset.cdrag} : {kind:"pal", el, poste:el.dataset.pal, label:el.dataset.pallab||"", build:el.dataset.pbuild ? +el.dataset.pbuild : null};
  Object.assign(PD, {x0:e.clientX, y0:e.clientY, x:e.clientX, y:e.clientY, t0:Date.now(), touch, started:false});
  if (!touch) e.preventDefault();   // pas de sélection de texte en glissant à la souris
});
document.addEventListener("pointermove", e=>{
  if (!PD) return;
  PD.x=e.clientX; PD.y=e.clientY;
  if (!PD.started){
    const moved=Math.hypot(PD.x-PD.x0, PD.y-PD.y0);
    if (PD.touch){ if (moved>8 && Date.now()-PD.t0<300){ PD=null; return; } if (Date.now()-PD.t0>=300) pdStart(); }   // au doigt : appui long, sinon la page défile
    else if (moved>5) pdStart();
    return;
  }
  pdUpdate();
});
// au doigt, une fois le glisser parti : la page ne défile plus sous le doigt
document.addEventListener("touchmove", e=>{ if (PD?.started) e.preventDefault(); }, {passive:false});
addEventListener("scroll", ()=>{ if (PD?.started) pdUpdate(); }, {passive:true});
document.addEventListener("pointercancel", ()=>{ if (PD) pdEnd(); });
document.addEventListener("keydown", e=>{ if (e.key==="Escape" && PD?.started) pdEnd(); });
document.addEventListener("pointerup", async e=>{
  if (!PD) return;
  if (!PD.started){ PD=null; return; }   // simple clic
  const d=PD, t=dropTarget(e.clientX, e.clientY), c=currentCompo();
  let dest=null;
  if (CGHOST?.isConnected){
    const party=CGHOST.closest(".party"), pi=[...document.querySelectorAll(".parties > .party")].indexOf(party);
    let at=0; for (let x=CGHOST.previousElementSibling; x; x=x.previousElementSibling) if (x.classList.contains("pcard") && x!==d.el) at++;
    if (pi>=0) dest={pi, at};
  }
  pdEnd();
  // le clic qui suit le lâcher ne doit rien ouvrir
  // (le navigateur ne l'envoie pas toujours : le blocage ne dure qu'un instant, pour ne pas avaler le clic d'après)
  const eat=ev=>{ ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener("click", eat, {capture:true, once:true});
  setTimeout(()=>document.removeEventListener("click", eat, {capture:true}), 50);
  if (!c) return;
  const parties=cloneParties(c);
  if (d.kind==="pal"){
    if (!dest || !posteOf(d.poste)) return;
    parties[dest.pi].slots.splice(dest.at, 0, newSlot(posteOf(d.poste).name, d.build));
  } else {
    if (!dest) return;
    const a=slotAt(c,d.from);
    if (a.pi===dest.pi && a.si===dest.at) return;
    const [s]=parties[a.pi].slots.splice(a.si,1);
    parties[dest.pi].slots.splice(dest.at, 0, s);
  }
  const top=document.getElementById("palList")?.scrollTop, saved=saveCompo(c,{parties});
  const list=document.getElementById("palList"); if (list) list.scrollTop=top;   // le menu reste où il était après l'affichage
  await saved;
});

/* ---------- enregistrement ---------- */
// Mise à jour immédiate de l'écran, puis base
async function saveCompo(c, patch){
  Object.assign(c, patch); render();
  const {error}=await sb.from("compos").update(patch).eq("id", c.id);
  if (error){ toast("Compo non enregistrée : "+error.message); await loadCompos(); render(); }
}
// nouvelle place : l'arme et son build (sinon pas de build : à choisir sur la carte)
const newSlot = (poste, build) => ({poste, build: build ?? null});
// clé d'une place « partie-place », ou « partie-place-a » pour sa 2e option
const slotAt = (c,k) => { const [a,b,x]=String(k).split("-"), pi=+a, si=+b, alt=x==="a", main=c?.parties[pi]?.slots[si]; return {pi, si, alt, main, slot: alt ? (main?.alt||null) : main}; };
// la place (ou sa 2e option) dans une copie des parties, pour la modifier
const slotIn = (parties, pi, si, alt) => alt ? parties[pi]?.slots?.[si]?.alt : parties[pi]?.slots?.[si];
const cloneParties = c => JSON.parse(JSON.stringify(c.parties));
async function compoClick(t, ds){
  const c=currentCompo();
  if (ds.compo){ S.compo=ds.compo; render(); return true; }
  if (!ds.cact) return false;
  const a=ds.cact;
  if (a==="xp"){ if (c) compoExport(c, ds.kind); t.closest("details")?.removeAttribute("open"); return true; }
  if (a==="edit"){ S.compoEdit=!S.compoEdit; render(); return true; }
  if (a==="showarch"){ S.showArchCompos=!S.showArchCompos; render(); return true; }
  if (a==="palcat"){ S.palCat=ds.cat; render(); return true; }
  if (a==="pub" && c){ const pub=c.is_public===false; const {error}=await sb.from("compos").update({is_public:pub}).eq("id", c.id); if (error){ toast(error.message); render(); return true; }
    await Promise.all([loadCompos(), loadCompoCatalog()]); render(); toast(pub?"Compo publique : toute la guilde la voit.":"Compo privée : visible par toi seul (et l'admin).","ok"); return true; }
  if (a==="arch" && c){ const {error}=await sb.from("compos").update({archived:!c.archived}).eq("id", c.id); if (error){ toast(error.message); return true; } await Promise.all([loadCompos(), loadCompoCatalog()]); render(); toast(c.archived?"Compo sortie des archives.":"Compo archivée : elle ne sort plus dans les menus ni dans le profil des joueurs.","ok"); return true; }
  if (a==="new" || a==="dup"){
    const base = a==="dup" && c ? c : null;
    const name = base ? `${base.name} (copie)` : "Nouvelle compo";
    const id = (name.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"compo")+"-"+Date.now().toString(36);
    const parties = base ? cloneParties(base).map(p=>({name:p.name, slots:p.slots.map(s=>({...newSlot(s.poste, slotBuild(s, base.id)?.id), ...(s.alt?.poste ? {alt:newSlot(s.alt.poste, slotBuild(s.alt, base.id)?.id)} : {})}))})) : [{name:"Party 1", slots:[]}];
    const position = Math.max(0,...S.compos.map(x=>x.position||0))+1;
    const {error}=await sb.from("compos").insert({id, name, position, parties});
    if (error){ toast(error.message); return true; }
    // la copie utilise les mêmes builds (« Dupliquer ce build » sur une place pour en faire une variante)
    await loadCompos(); S.compo=id; S.compoEdit=true; render(); toast(base?"Compo dupliquée, privée : mêmes builds. Coche « Publique » quand elle est prête.":"Compo créée, privée : ajoute ses parties et ses places, puis coche « Publique » quand elle est prête.","ok"); return true;
  }
  if (!c) return true;
  if (a==="del"){
    if (t.dataset.confirm!=="1"){ t.dataset.confirm="1"; t.textContent="Confirmer la suppression"; return true; }
    const {error}=await sb.from("compos").delete().eq("id",c.id); if (error){ toast(error.message); return true; }
    await loadCompos(); S.compo=S.compos[0]?.id||null; S.compoEdit=false; render(); toast("Compo supprimée (ses builds restent dans l'onglet Builds).","ok"); return true;
  }
  const parties=cloneParties(c);
  if (a==="addparty") parties.push({name:`Party ${parties.length+1}`, slots:[]});
  else if (a==="delparty"){
    if (t.dataset.confirm!=="1"){ t.dataset.confirm="1"; t.textContent="Confirmer"; return true; }
    parties.splice(+ds.pi,1);
  }
  else if (a==="delslot"){ const {pi,si}=slotAt(c,ds.k); parties[pi].slots.splice(si,1); }
  else if (a==="delalt"){ const {pi,si}=slotAt(c,ds.k); if (parties[pi]?.slots?.[si]) delete parties[pi].slots[si].alt; }
  else return true;
  await saveCompo(c,{parties});
  return true;
}
async function compoChange(el){
  const c=currentCompo(); if (!c) return false;
  const ds=el.dataset;
  if (el.id==="cname"){ const v=el.value.trim(); if (v && v!==c.name) await saveCompo(c,{name:v}); return true; }
  if (ds.pname!==undefined){ const parties=cloneParties(c); parties[+ds.pname].name=el.value.trim()||parties[+ds.pname].name; await saveCompo(c,{parties}); return true; }
  return false;
}

/* ---------- export d'une compo (CSV par place, CSV total à crafter, JSON) ---------- */
// Pour les outils externes (craft) : identifiants du jeu sans tier pour le stuff (le tier se choisit au craft),
// avec tier et enchantement pour la nourriture et la potion. Total : 1re option de chaque place, rechanges comprises.
const XP_SLOTS = [["weapon","Arme"],["offhand","Main gauche"],["head","Tête"],["chest","Torse"],["shoes","Bottes"],["cape","Cape"],["food","Nourriture"],["potion","Potion"],["bag","Sac"],["mount","Monture"]];
function xpItem(k, sl, id){
  if (!id) return null;
  const it=itemOf(id), ench=ENCH_SLOTS.has(k) ? (+sl?.ench||0) : null;
  return {id, name_fr:it?.name_fr||id, name_en:it?.name_en||"", ...(ench!=null ? {tier:tierOf(id)||null, ench} : {})};
}
function xpBuild(b){
  const out={};
  for (const [k] of XP_SLOTS){
    const sl=b?.slots?.[k]; if (!sl?.items?.length) continue;
    const main=xpItem(k, sl, sl.items[0]), swap=xpItem(k, sl, sl.items[1]);
    if (main || swap) out[k]={...(main||{}), ...(swap ? {swap} : {})};
  }
  return out;
}
function compoExportData(c){
  const places=[], totals=new Map();
  c.parties.forEach((p,pi)=>(p.slots||[]).forEach((s,si)=>{
    const options=slotVars(s).map((v,oi)=>{ const b=slotBuild(v, c.id);
      return {option:oi+1, poste:v.poste, poste_en:posteOf(v.poste)?.en||"", build:b ? (b.label||"(sans nom)") : null, build_id:b?.id??null, category:slotCat(v, c.id), category_label:PCAT[slotCat(v, c.id)]?.label||"", items:b ? xpBuild(b) : {}, notes:b?.notes||""}; });
    if (!options.length) return;
    places.push({party:p.name||`Party ${pi+1}`, place:si+1, options});
    // total : 1re option seulement (une place = un joueur = un set)
    for (const [k, x] of Object.entries(options[0].items)) for (const [it, swap] of [[x.id ? x : null, false], [x.swap||null, true]]){
      if (!it?.id) continue;
      const key=`${it.id}|${it.ench??""}`, t=totals.get(key) || {id:it.id, name_fr:it.name_fr, name_en:it.name_en, slot:k, ...(it.ench!=null?{tier:it.tier, ench:it.ench}:{}), qty:0, swap_qty:0};
      t.qty++; if (swap) t.swap_qty++; totals.set(key, t);
    }
  }));
  const ord=new Map(XP_SLOTS.map(([k],i)=>[k,i]));
  return {compo:c.name, compo_id:c.id, exported_at:new Date().toISOString(), places_count:places.length, places,
    totals:[...totals.values()].sort((a,b)=>ord.get(a.slot)-ord.get(b.slot) || b.qty-a.qty || a.name_fr.localeCompare(b.name_fr))};
}
const csvCell = v => { const t=String(v??""); return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g,'""')}"` : t; };
const csvOf = rows => "﻿"+rows.map(r=>r.map(csvCell).join(";")).join("\r\n")+"\r\n";   // ; et BOM : Excel français l'ouvre tel quel
const lvlTxt = x => x?.ench!=null && x.tier ? ` ${x.tier}.${x.ench}` : "";
function compoCsvPlaces(d){
  const head=["Partie","Place","Option","Catégorie","Build","Arme","Arme (id)"];
  for (const [k,l] of XP_SLOTS.slice(1)) head.push(l, `${l} (id)`);
  head.push("Rechanges","Note du build");
  const rows=[head];
  for (const p of d.places) for (const o of p.options){
    const it=o.items, r=[p.party, p.place, o.option, o.category_label, o.build||"", it.weapon?.name_fr||o.poste, it.weapon?.id||""];
    for (const [k] of XP_SLOTS.slice(1)) r.push(it[k]?.id ? it[k].name_fr+lvlTxt(it[k]) : "", it[k]?.id||"");
    r.push(XP_SLOTS.filter(([k])=>it[k]?.swap).map(([k,l])=>`${l} : ${it[k].swap.name_fr}${lvlTxt(it[k].swap)}`).join(" · "), o.notes);
    rows.push(r);
  }
  return csvOf(rows);
}
function compoCsvTotals(d){
  const lab=Object.fromEntries(XP_SLOTS);
  return csvOf([["Emplacement","Objet","Objet (anglais)","Identifiant","Tier","Enchantement","Quantité","Dont rechanges"],
    ...d.totals.map(t=>[lab[t.slot]||t.slot, t.name_fr, t.name_en, t.id, t.tier??"", t.ench??"", t.qty, t.swap_qty])]);
}
function compoExport(c, kind){
  const d=compoExportData(c), slug=fold(c.name).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"compo";
  const [txt, ext, type, suffix] = kind==="json" ? [JSON.stringify(d, null, 2), "json", "application/json", ""]
    : kind==="total" ? [compoCsvTotals(d), "csv", "text/csv", "-total"] : [compoCsvPlaces(d), "csv", "text/csv", "-places"];
  const url=URL.createObjectURL(new Blob([txt], {type:type+";charset=utf-8"}));
  const a=document.createElement("a"); a.href=url; a.download=`anyfight-compo-${slug}${suffix}.${ext}`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url), 1000);
  toast(kind==="total" ? "Total à crafter exporté (1re option de chaque place, rechanges comprises)." : "Compo exportée.", "ok");
}
